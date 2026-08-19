/* ===== 记账模块 =====
 * - 账户 finance_accounts：{ id, name, balance, accountNumber?, password? }
 * - 分类 finance_categories：{ id, name, type('收入'|'支出') }
 * - 流水 finance_records：{ id, date, type, amount, currency('CNY'|'USD'), categoryId, accountId, note, image(base64), createdAt }
 * - 预算 finance_budgets：{ id, categoryId, monthlyLimit }
 *
 * 余额维护：新增/编辑/删除流水时，同步修正对应账户余额。
 *   income: +amount；expense: -amount
 */

/** 汇率：自动从网络获取，缓存到 localStorage */
let financeRate = 7.2; // 默认值

async function loadFinanceRate() {
  const cached = Store.get('finance_rate', null);
  if (cached && cached.time > Date.now() - 3600000) { financeRate = cached.rate; return; } // 1小时内用缓存
  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 3000);
    const resp = await fetch('https://api.exchangerate-api.com/v4/latest/USD', { signal: controller.signal });
    clearTimeout(timeout);
    const data = await resp.json();
    if (data && data.rates && data.rates.CNY) {
      financeRate = data.rates.CNY;
      Store.set('finance_rate', { rate: financeRate, time: Date.now() });
    }
  } catch (e) {
    if (cached) financeRate = cached.rate;
  }
}

const Finance = {
  getAccounts() { return Store.get('finance_accounts', []); },
  getCategories() { return Store.get('finance_categories', []); },
  getRecords() { return Store.get('finance_records', []); },
  getBudgets() { return Store.get('finance_budgets', []); },

  updateAccounts(fn) { const next = fn(this.getAccounts()); Store.set('finance_accounts', next); return next; },
  updateCategories(fn) { const next = fn(this.getCategories()); Store.set('finance_categories', next); return next; },
  updateRecords(fn) { const next = fn(this.getRecords()); Store.set('finance_records', next); return next; },
  updateBudgets(fn) { const next = fn(this.getBudgets()); Store.set('finance_budgets', next); return next; },

  /** 记录对账户余额的增量。 */
  delta(rec) {
    return rec.type === '收入' ? +rec.amount : -Math.abs(+rec.amount);
  },

  /** 对某账户应用一条记录的增减。 */
  applyDelta(accountId, d, accounts) {
    return accounts.map((a) =>
      a.id === accountId ? { ...a, balance: Math.round((a.balance + d) * 100) / 100 } : a
    );
  },

  /** 换算为人民币 */
  toCNY(amount, currency) {
    return currency === 'USD' ? amount * financeRate : amount;
  },

  /** 本月某账户/分类的统计（按人民币统一计算） */
  getMonthly(dateStr) {
    const month = dateStr.slice(0, 7);
    const recs = this.getRecords().filter((r) => r.date.slice(0, 7) === month);
    let income = 0, expense = 0;
    const byCat = {}; // categoryId -> 支出额(CNY)
    recs.forEach((r) => {
      const cny = this.toCNY(+r.amount, r.currency || 'CNY');
      if (r.type === '收入') income += cny;
      else {
        expense += cny;
        byCat[r.categoryId] = (byCat[r.categoryId] || 0) + cny;
      }
    });
    return { month, income, expense, balance: income - expense, byCat };
  },

  /** 供首页调用。 */
  getMonthlyFinanceSummary() {
    const today = Utils.today();
    const stat = this.getMonthly(today);
    return { month: stat.month, income: stat.income, expense: stat.expense, balance: stat.balance };
  },
};

/* ---------- 视图状态 ---------- */
let financeMonthOffset = 0; // 0=当月，-1=上月，1=下月
let finView = 'home'; // 'home' | 'day'（当日消费页）
let finDayDate = ''; // 当日消费页的日期 'YYYY-MM-DD'

function renderFinance() {
  loadFinanceRate().then(() => {
    finView = 'home'; // 进入/返回记账首页
    const main = document.getElementById('main');
    main.innerHTML = `
    <div class="page-head">
      <div class="page-title">记账</div>
      <div>
        <button class="btn small" id="fin-settings" style="font-size:15px;padding:8px 16px">设置</button>
      </div>
    </div>
    <div id="finance-body"></div>
  `;
  main.querySelector('#fin-settings').addEventListener('click', openFinanceSettings);
  renderFinanceBody();
  });
}

function getFinanceMonth(dateStr) {
  const d = new Date();
  d.setMonth(d.getMonth() + financeMonthOffset);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

/** 分类支出饼图 + 图例（首页统计卡 / 当日消费页共用）。catRows 为 [categoryId, 支出额] 已排序数组；size 为 SVG 边长（首页 240，当日页 340） */
function buildPieHtml(catRows, totalExpense, categories, size = 240) {
  const colors = ['var(--accent)', 'var(--green)', 'var(--amber)', 'var(--red)', 'var(--purple)', '#c9a36b', '#a98f77', '#b89f73', '#b98c8c']; /* 后 4 个为暖米低饱和分类色（阶段 21/22） */
  const legendFs = size > 280 ? 14 : 13;
  const cx = 120, cy = 120, r = 90;
  let pieSlices = '';
  let cumulative = 0;
  catRows.forEach(([catId, amount], idx) => {
    const pct = amount / (totalExpense || 1);
    const angle = cumulative * 360;
    const endAngle = (cumulative + pct) * 360;
    cumulative += pct;
    const startRad = (angle - 90) * Math.PI / 180;
    const endRad = (endAngle - 90) * Math.PI / 180;
    const x1 = cx + r * Math.cos(startRad);
    const y1 = cy + r * Math.sin(startRad);
    const x2 = cx + r * Math.cos(endRad);
    const y2 = cy + r * Math.sin(endRad);
    const largeArc = pct > 0.5 ? 1 : 0;
    const color = colors[idx % colors.length];
    pieSlices += `<path d="M${cx},${cy} L${x1.toFixed(1)},${y1.toFixed(1)} A${r},${r} 0 ${largeArc},1 ${x2.toFixed(1)},${y2.toFixed(1)} Z" fill="${color}" stroke="var(--panel)" stroke-width="1.5"/>`;
  });
  let html = `<div style="display:flex;align-items:center;justify-content:center;gap:24px;margin-top:12px;flex-wrap:wrap">`;
  html += `<svg class="pie" width="${size}" height="${size}" viewBox="0 0 240 240">${pieSlices}</svg>`;
  html += `<div style="flex:1;min-width:140px">`;
  catRows.forEach(([catId, amount], idx) => {
    const cat = categories.find((c) => c.id === catId);
    const name = cat ? cat.name : '未分类';
    const pct = Math.round((amount / (totalExpense || 1)) * 100);
    const color = colors[idx % colors.length];
    html += `<div style="display:flex;align-items:center;gap:8px;font-size:${legendFs}px;margin:4px 0"><span style="width:12px;height:12px;border-radius:3px;background:${color};display:inline-block"></span><span>${name}</span><span style="color:var(--text-dim)">¥${amount.toFixed(2)} (${pct}%)</span></div>`;
  });
  html += `</div></div>`;
  return html;
}

function renderFinanceBody() {
  const body = document.getElementById('finance-body');
  const accounts = Finance.getAccounts();
  const categories = Finance.getCategories();
  const monthKey = getFinanceMonth();
  const stat = Finance.getMonthly(monthKey + '-01');

  // ===== 账户总览 =====
  let accountsHtml = `<div class="account-grid">`;
  if (accounts.length === 0) {
    accountsHtml += `<div class="empty-hint">还没有账户，点击右上角"设置"添加。</div>`;
  } else {
    accounts.forEach((a) => {
      accountsHtml += `
        <div class="card account-card" data-accid="${a.id}">
          <div class="card-title" style="font-size:18px;font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${a.name}</div>
          <div style="font-size:11px;color:var(--text-dim);margin-top:2px">点击查看详情</div>
        </div>`;
    });
  }
  accountsHtml += `</div>`;
  accountsHtml = `<div class="card"><div class="card-title"><span>账户总览</span></div>${accountsHtml}</div>`;

  // 账户详情页
  let accountDetailHtml = '';
  let viewingAccount = null;
  // 在渲染后绑定点击事件

  // ===== 本月统计 =====
  let statHtml = `<div class="card"><div class="card-title" style="justify-content:space-between"><span>${monthKey} 支出</span><span class="date-nav"><button class="btn small" data-act="fin-prev">← 上月</button><button class="btn small" data-act="fin-today">本月</button><button class="btn small" data-act="fin-next">下月 →</button></span></div>`;
  statHtml += `<div class="money-total" style="font-size:28px;font-weight:700">¥${stat.expense.toFixed(2)}</div>`;

  // 饼状图：分类消费占比
  const catRows = Object.entries(stat.byCat).sort((a, b) => b[1] - a[1]);
  if (catRows.length > 0) {
    statHtml += buildPieHtml(catRows, stat.expense, categories);
  } else {
    statHtml += `<div class="empty-hint" style="margin-top:8px">本月暂无支出</div>`;
  }
  statHtml += `</div>`;

  // ===== 当月消费月历 =====
  const [calY, calM] = [+monthKey.slice(0, 4), +monthKey.slice(5, 7)];
  const firstOfMonth = `${monthKey}-01`;
  const leading = Utils.weekdayOf(firstOfMonth) - 1; // 周一为第一天
  const gridStart = Utils.addDays(firstOfMonth, -leading);
  // 当月每日支出（人民币口径）
  const byDate = {};
  Finance.getRecords().forEach((r) => {
    if (r.type === '支出' && r.date && r.date.slice(0, 7) === monthKey) {
      const cny = Finance.toCNY(+r.amount, r.currency || 'CNY');
      byDate[r.date] = (byDate[r.date] || 0) + cny;
    }
  });
  let calendarHtml = `<div class="card"><div class="card-title" style="justify-content:space-between"><span style="font-size:16px;font-weight:700">${calY}年${calM}月 消费日历</span><span class="date-nav"><button class="btn small" data-act="fin-prev">← 上月</button><button class="btn small" data-act="fin-today">本月</button><button class="btn small" data-act="fin-next">下月 →</button></span></div>`;
  calendarHtml += `<div class="cal-grid"><div class="cal-head"></div>${Utils.weekNames().map((n) => `<div class="cal-head">${n}</div>`).join('')}`;
  const todayStr = Utils.today();
  for (let i = 0; i < 42; i++) {
    const d = Utils.addDays(gridStart, i);
    const inMonth = d.slice(0, 7) === monthKey;
    const isToday = d === todayStr;
    const exp = byDate[d];
    calendarHtml += `<div class="cal-cell ${inMonth ? '' : 'dim'} ${isToday ? 'today' : ''}" data-date="${d}"><div class="cal-date">${+d.slice(8, 10)}</div><div class="cal-bars">${exp ? `<span class="cal-exp">¥${exp.toFixed(2)}</span>` : ''}</div></div>`;
  }
  calendarHtml += `</div></div>`;

  // ===== 流水列表（仅当前所选月份） =====
  const records = Finance.getRecords()
    .filter((r) => r.date && r.date.slice(0, 7) === monthKey)
    .sort((a, b) => b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0));
  let recordsHtml = `<div class="card"><div class="card-title"><span>流水明细（${monthKey}）</span></div>`;
  if (records.length === 0) {
    recordsHtml += `<div class="empty-hint big">本月暂无流水记录，点击右下角 + 记一笔。</div>`;
  } else {
    recordsHtml += `<div class="list">`;
    records.forEach((r) => {
      const cat = categories.find((c) => c.id === r.categoryId);
      const acc = accounts.find((a) => a.id === r.accountId);
      const catName = cat ? cat.name : '未分类';
      const accName = acc ? acc.name : '';
      const cls = r.type === '收入' ? 'money-in' : 'money-out';
      const sign = r.type === '收入' ? '+' : '-';
      const curSym = r.currency === 'USD' ? '$' : '¥';
      recordsHtml += `
        <div class="row" data-id="${r.id}">
          ${r.image ? `<img src="${r.image}" class="rec-thumb" alt="">` : ''}
          <div class="row-main">
            <div class="row-title">${catName} <span style="font-size:12px;color:var(--text-dim)">${r.date}${accName ? ' · ' + accName : ''}</span></div>
            ${r.note ? `<div class="row-sub">${r.note}</div>` : ''}
          </div>
          <div style="font-weight:700" class="${cls}">${sign}${curSym}${r.amount.toFixed(2)}</div>
          <div class="row-actions">
            <button class="btn ghost small" data-act="edit">编辑</button>
            <button class="btn ghost small" data-act="del">删除</button>
          </div>
        </div>`;
    });
    recordsHtml += `</div>`;
  }
  recordsHtml += `</div>`;

  body.innerHTML =
    statHtml + calendarHtml + recordsHtml +
    `<button class="fab" id="fin-add">+</button>`;

  // 绑定
  body.querySelector('#fin-add').addEventListener('click', () => openRecordModal(null));
  // 翻月按钮
  body.querySelectorAll('[data-act="fin-prev"]').forEach((btn) => {
    btn.addEventListener('click', () => { financeMonthOffset--; renderFinance(); });
  });
  body.querySelectorAll('[data-act="fin-next"]').forEach((btn) => {
    btn.addEventListener('click', () => { financeMonthOffset++; renderFinance(); });
  });
  body.querySelectorAll('[data-act="fin-today"]').forEach((btn) => {
    btn.addEventListener('click', () => { financeMonthOffset = 0; renderFinance(); });
  });

  // 月历格子点击 → 当日消费页
  body.querySelectorAll('.cal-cell').forEach((cell) => {
    cell.addEventListener('click', () => {
      renderFinanceDayPage(cell.getAttribute('data-date'));
    });
  });

  // 缩略图点击 → 放大查看
  body.querySelectorAll('.rec-thumb').forEach((img) => {
    img.addEventListener('click', (e) => {
      e.stopPropagation();
      openImagePreview(img.src);
    });
  });

  // 支出趋势折线图（近12个月各月总支出）
  renderTrendChart(body);

  // 账户总览（放在趋势图之后）
  body.insertAdjacentHTML('beforeend', accountsHtml);

  // 账户卡片点击 → 内联详情页
  body.querySelectorAll('.account-card').forEach((card) => {
    card.addEventListener('click', () => {
      const id = card.getAttribute('data-accid');
      const acc = Finance.getAccounts().find((a) => a.id === id);
      if (acc) renderAccountDetail(acc);
    });
  });
  body.querySelectorAll('[data-act="edit"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const id = e.target.closest('.row').getAttribute('data-id');
      const rec = Finance.getRecords().find((r) => r.id === id);
      if (rec) openRecordModal(rec);
    });
  });
  body.querySelectorAll('[data-act="del"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const id = e.target.closest('.row').getAttribute('data-id');
      const rec = Finance.getRecords().find((r) => r.id === id);
      if (rec) deleteRecord(rec);
    });
  });
}

/** 保存/删除流水后按当前视图刷新（当日页留在当日页，否则回首页） */
function refreshFinanceView() {
  if (finView === 'day' && finDayDate) {
    renderFinanceDayPage(finDayDate);
  } else {
    renderFinance();
  }
}

/** 点击缩略图放大查看 */
function openImagePreview(src) {
  Modal.open({
    title: '流水图片',
    body: `<img src="${src}" style="max-width:100%;border-radius:8px;display:block" alt="">`,
    confirmText: '关闭',
    onConfirm() {},
  });
}

/* ================= 当日消费页 ================= */
function renderFinanceDayPage(dateStr) {
  loadFinanceRate().then(() => {
    finView = 'day';
    finDayDate = dateStr;
    const main = document.getElementById('main');
    main.innerHTML = `
    <div class="page-head">
      <div class="page-title" style="cursor:pointer" id="fin-day-back">← 返回</div>
      <div class="page-title">${Utils.dateTitle(dateStr)}</div>
    </div>
    <div id="finance-body"></div>
  `;
    main.querySelector('#fin-day-back').addEventListener('click', renderFinance);
    renderFinanceDayBody(dateStr);
  });
}

function renderFinanceDayBody(dateStr) {
  const body = document.getElementById('finance-body');
  const accounts = Finance.getAccounts();
  const categories = Finance.getCategories();
  const dayRecs = Finance.getRecords()
    .filter((r) => r.date === dateStr)
    .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0));

  // 当日支出分类统计（收入不计入饼图）
  const byCat = {};
  let dayExpense = 0;
  dayRecs.forEach((r) => {
    if (r.type === '支出') {
      const cny = Finance.toCNY(+r.amount, r.currency || 'CNY');
      dayExpense += cny;
      byCat[r.categoryId] = (byCat[r.categoryId] || 0) + cny;
    }
  });
  const catRows = Object.entries(byCat).sort((a, b) => b[1] - a[1]);

  // 左：当日支出饼图
  let pieHtml = `<div class="card"><div class="card-title"><span>当日支出 ¥${dayExpense.toFixed(2)}</span></div>`;
  pieHtml += dayExpense > 0
    ? buildPieHtml(catRows, dayExpense, categories, 340)
    : `<div class="empty-hint">当日暂无支出</div>`;
  pieHtml += `</div>`;

  // 右：当日流水列表（收入+支出）
  let listHtml = `<div class="card"><div class="card-title"><span>当日明细</span></div>`;
  if (dayRecs.length === 0) {
    listHtml += `<div class="empty-hint big">这一天还没有流水，点击右下角 + 记一笔。</div>`;
  } else {
    listHtml += `<div class="list">`;
    dayRecs.forEach((r) => {
      const cat = categories.find((c) => c.id === r.categoryId);
      const acc = accounts.find((a) => a.id === r.accountId);
      const catName = cat ? cat.name : '未分类';
      const accName = acc ? acc.name : '';
      const cls = r.type === '收入' ? 'money-in' : 'money-out';
      const sign = r.type === '收入' ? '+' : '-';
      const curSym = r.currency === 'USD' ? '$' : '¥';
      listHtml += `
        <div class="row" data-id="${r.id}">
          ${r.image ? `<img src="${r.image}" class="rec-thumb" alt="">` : ''}
          <div class="row-main">
            <div class="row-title">${catName} <span style="font-size:12px;color:var(--text-dim)">${accName ? accName : ''}</span></div>
            ${r.note ? `<div class="row-sub">${r.note}</div>` : ''}
          </div>
          <div style="font-weight:700" class="${cls}">${sign}${curSym}${r.amount.toFixed(2)}</div>
          <div class="row-actions">
            <button class="btn ghost small" data-act="edit">编辑</button>
            <button class="btn ghost small" data-act="del">删除</button>
          </div>
        </div>`;
    });
    listHtml += `</div>`;
  }
  listHtml += `</div>`;

  body.innerHTML = `<div class="fin-day-grid">${pieHtml}${listHtml}</div>` +
    `<button class="fab" id="fin-add">+</button>`;

  body.querySelector('#fin-add').addEventListener('click', () => openRecordModal(null, dateStr));
  body.querySelectorAll('.rec-thumb').forEach((img) => {
    img.addEventListener('click', (e) => {
      e.stopPropagation();
      openImagePreview(img.src);
    });
  });
  body.querySelectorAll('[data-act="edit"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const id = e.target.closest('.row').getAttribute('data-id');
      const rec = Finance.getRecords().find((r) => r.id === id);
      if (rec) openRecordModal(rec);
    });
  });
  body.querySelectorAll('[data-act="del"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const id = e.target.closest('.row').getAttribute('data-id');
      const rec = Finance.getRecords().find((r) => r.id === id);
      if (rec) deleteRecord(rec);
    });
  });
}

/* ================= 流水弹窗 ================= */
/** 图片压缩：最长边>800px 时 canvas 缩放转 JPEG(0.75)，否则保留原 dataURL */
function compressImage(file) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = reader.result;
      const img = new Image();
      img.onload = () => {
        const maxSide = Math.max(img.width, img.height);
        if (maxSide <= 800) {
          resolve(dataUrl);
          return;
        }
        const scale = 800 / maxSide;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.75));
      };
      img.onerror = () => resolve(dataUrl);
      img.src = dataUrl;
    };
    reader.onerror = () => resolve('');
    reader.readAsDataURL(file);
  });
}

/** 新增流水的默认日期：预设日期优先；否则当前月→今天，其他月→同号钳制到该月末 */
function defaultRecordDate(presetDate) {
  if (presetDate) return presetDate;
  const today = Utils.today();
  const monthKey = getFinanceMonth();
  if (today.slice(0, 7) === monthKey) return today;
  const lastDay = new Date(+monthKey.slice(0, 4), +monthKey.slice(5, 7), 0).getDate();
  const d = Math.min(+today.slice(8, 10), lastDay);
  return `${monthKey}-${String(d).padStart(2, '0')}`;
}

function openRecordModal(rec, presetDate) {
  const isEdit = !!rec;
  const accounts = Finance.getAccounts();
  const categories = Finance.getCategories();
  const type = rec ? rec.type : '支出';
  let pendingImage = rec ? rec.image || '' : '';

  const body = `
    <div class="field">
      <label>类型</label>
      <div class="radio-group">
        ${['支出', '收入'].map((t) => `<span class="chip ${type === t ? 'selected' : ''}" data-rtype="${t}">${t === '收入' ? '收入 +' : '支出 -'}</span>`).join('')}
      </div>
    </div>
    <div class="field-row">
      <div class="field"><label>金额</label><input type="number" id="r-amount" value="${rec ? rec.amount : ''}" step="0.01" min="0" placeholder="0.00"></div>
      <div class="field"><label>币种</label>
        <select id="r-currency">
          <option value="CNY" ${rec && rec.currency === 'USD' ? '' : 'selected'}>¥ 人民币</option>
          <option value="USD" ${rec && rec.currency === 'USD' ? 'selected' : ''}>$ 美金</option>
        </select>
      </div>
    </div>
    <div class="field-row">
      <div class="field"><label>日期</label><input type="date" id="r-date" value="${rec ? rec.date : defaultRecordDate(presetDate)}"></div>
    </div>
    <div class="field"><label>分类</label><select id="r-cat"></select></div>
    <div class="field"><label>账户</label><select id="r-acc"></select></div>
    <div class="field"><label>备注</label><input type="text" id="r-note" value="${rec ? rec.note : ''}"></div>
    <div class="field">
      <label>图片（可选）</label>
      <input type="file" id="r-image-input" accept="image/*" style="margin-bottom:8px">
      <div id="r-image-preview">${rec && rec.image ? `<img src="${rec.image}" style="max-width:100%;max-height:200px;border-radius:8px;display:block">` : ''}</div>
      <button class="btn ghost small" id="r-image-remove" style="${rec && rec.image ? '' : 'display:none'}">移除图片</button>
      <div class="hint">选图后自动压缩（最长边 800px），base64 存本地</div>
    </div>
  `;

  Modal.open({
    title: isEdit ? '编辑流水' : '记一笔',
    body,
    confirmText: '保存',
    onConfirm() {
      const amount = +document.getElementById('r-amount').value;
      const date = document.getElementById('r-date').value;
      const catId = document.getElementById('r-cat').value;
      const accId = document.getElementById('r-acc').value;
      if (!amount || amount <= 0) { alert('请输入正确的金额'); return false; }
      if (!catId || !accId) { alert('请选择分类和账户'); return false; }
      const data = {
        type: selectedRType() || '支出',
        amount: Math.round(amount * 100) / 100,
        currency: document.getElementById('r-currency').value,
        date,
        categoryId: catId,
        accountId: accId,
        note: document.getElementById('r-note').value.trim(),
        image: pendingImage,
      };
      try {
        if (isEdit) {
          // 先写流水（image 可能较大，配额不足会抛错），成功后再同步余额
          data.id = rec.id;
          Finance.updateRecords((list) => list.map((r) => (r.id === rec.id ? data : r)));
          // 回滚旧记录的余额影响，再应用新记录
          Finance.updateAccounts((accs) => Finance.applyDelta(rec.accountId, -Finance.delta(rec), accs));
          Finance.updateAccounts((accs) => Finance.applyDelta(data.accountId, Finance.delta(data), accs));
        } else {
          data.id = 'r_' + Utils.uid();
          data.createdAt = Date.now();
          Finance.updateRecords((list) => [data, ...list]);
          Finance.updateAccounts((accs) => Finance.applyDelta(data.accountId, Finance.delta(data), accs));
        }
      } catch (e) {
        alert('保存失败：本地存储空间不足（图片可能太大），请移除图片或清理数据后重试');
        return false;
      }
      refreshFinanceView();
    },
  });

  // 图片选择：压缩后预览；移除按钮清空
  const imgInput = document.getElementById('r-image-input');
  const imgPreview = document.getElementById('r-image-preview');
  const imgRemove = document.getElementById('r-image-remove');
  imgInput.addEventListener('change', async () => {
    const file = imgInput.files[0];
    if (!file) return;
    if (file.size > 8 * 1024 * 1024) {
      alert('图片不能超过 8MB');
      imgInput.value = '';
      return;
    }
    pendingImage = await compressImage(file);
    imgPreview.innerHTML = `<img src="${pendingImage}" style="max-width:100%;max-height:200px;border-radius:8px;display:block">`;
    imgRemove.style.display = '';
  });
  imgRemove.addEventListener('click', () => {
    pendingImage = '';
    imgPreview.innerHTML = '';
    imgRemove.style.display = 'none';
    imgInput.value = '';
  });

  // 填充分类（按当前选中类型过滤）与账户
  const fillCats = () => {
    const t = selectedRType() || '支出';
    const sel = document.getElementById('r-cat');
    sel.innerHTML = categories
      .filter((c) => c.type === t)
      .map(
        (c) =>
          `<option value="${c.id}" ${rec && rec.type === t && rec.categoryId === c.id ? 'selected' : ''}>${c.name}</option>`
      )
      .join('');
  };
  fillCats();
  const accSel = document.getElementById('r-acc');
  accSel.innerHTML = accounts
    .map((a) => `<option value="${a.id}" ${rec && rec.accountId === a.id ? 'selected' : ''}>${a.name}</option>`)
    .join('');

  // 类型切换 → 刷新分类
  Modal.box.querySelectorAll('[data-rtype]').forEach((el) => {
    el.addEventListener('click', () => {
      Modal.box.querySelectorAll('[data-rtype]').forEach((x) => x.classList.remove('selected'));
      el.classList.add('selected');
      fillCats();
    });
  });
}

function selectedRType() {
  const el = Modal.box.querySelector('[data-rtype].selected');
  return el ? el.getAttribute('data-rtype') : null;
}

function deleteRecord(rec) {
  Modal.confirm({
    title: '删除流水',
    message: `确定删除这笔 ${rec.type} ¥${rec.amount.toFixed(2)} 吗？余额会同步回退。`,
    onOk: () => {
      Finance.updateRecords((list) => list.filter((r) => r.id !== rec.id));
      Finance.updateAccounts((accs) => Finance.applyDelta(rec.accountId, -Finance.delta(rec), accs));
      refreshFinanceView();
    },
  });
}

/* ================= 账户详情页（内联） ================= */
function renderAccountDetail(acc) {
  const main = document.getElementById('main');
  main.innerHTML = `
    <div class="page-head">
      <div class="page-title" style="cursor:pointer" id="fin-acc-back">← 返回</div>
      <div class="page-title">${acc.name}</div>
    </div>
    <div id="finance-body"></div>
  `;
  main.querySelector('#fin-acc-back').addEventListener('click', renderFinance);
  const body = document.getElementById('finance-body');
  body.innerHTML = `
    <div class="card">
      <div class="card-title"><span>账户信息</span></div>
      <div style="display:grid;gap:12px;grid-template-columns:1fr 1fr">
        <div><div style="font-size:12px;color:var(--text-dim)">余额</div><div style="font-size:22px;font-weight:700">¥${acc.balance.toFixed(2)}</div></div>
        <div><div style="font-size:12px;color:var(--text-dim)">账号</div><div style="font-size:16px;font-weight:600">${acc.accountNumber || '未设置'}</div></div>
        <div><div style="font-size:12px;color:var(--text-dim)">密码</div><div style="font-size:16px;font-weight:600" class="acc-pwd" data-pwd="${acc.password || ''}">${acc.password ? '••••••' : '未设置'}</div></div>
      </div>
      <div style="margin-top:14px;display:flex;gap:8px">
        <button class="btn small" id="acc-edit">编辑</button>
        <button class="btn small danger" id="acc-del">删除</button>
      </div>
    </div>`;
  document.getElementById('acc-edit').addEventListener('click', () => editAccountPrompt(acc));
  document.getElementById('acc-del').addEventListener('click', () => deleteAccount(acc));
}

/* ================= 设置弹窗：账户/分类/预算 ================= */
function openFinanceSettings() {
  const accounts = Finance.getAccounts();
  const categories = Finance.getCategories();
  const budgets = Finance.getBudgets();

  let accHtml = accounts.length
    ? accounts
        .map(
          (a) => `
          <div class="row" data-accid="${a.id}">
            <div class="row-main"><div class="row-title">${a.name}</div><div class="row-sub">余额 ¥${a.balance.toFixed(2)}</div></div>
            <div class="row-actions">
              <button class="btn ghost small" data-act="edit-acc">编辑</button>
              <button class="btn ghost small" data-act="del-acc">删除</button>
            </div>
          </div>`
        )
        .join('')
    : `<div class="empty-hint">暂无账户</div>`;

  let catHtml = categories.length
    ? categories
        .map(
          (c) => `
          <div class="row" data-catid="${c.id}">
            <div class="row-main"><div class="row-title">${c.name} <span style="font-size:12px;color:var(--text-dim)">(${c.type})</span></div></div>
            <div class="row-actions">
              <button class="btn ghost small" data-act="edit-cat">编辑</button>
              <button class="btn ghost small" data-act="del-cat">删除</button>
            </div>
          </div>`
        )
        .join('')
    : `<div class="empty-hint">暂无分类</div>`;

  let budgetHtml = categories.length
    ? categories
        .filter((c) => c.type === '支出')
        .map((c) => {
          const b = budgets.find((x) => x.categoryId === c.id);
          return `
          <div class="row" data-budget-cat="${c.id}">
            <div class="row-main"><div class="row-title">${c.name}</div></div>
            <div class="row-actions">
              <input type="number" class="budget-input" value="${b ? b.monthlyLimit : ''}" placeholder="预算¥" min="0" style="width:110px;padding:5px 8px;border:1px solid var(--border);border-radius:6px">
              <button class="btn primary small" data-act="save-budget">保存</button>
            </div>
          </div>`;
        })
        .join('')
    : `<div class="empty-hint">暂无支出分类</div>`;

  Modal.open({
    title: '记账设置',
    body: `
      <h4 style="margin:6px 0 8px">账户</h4>
      <div class="list" id="set-accounts">${accHtml}</div>
      <button class="btn small" id="add-account">+ 添加账户</button>
      <hr style="margin:18px 0;border:none;border-top:1px solid var(--border)">
      <h4 style="margin:6px 0 8px">分类</h4>
      <div class="list" id="set-cats">${catHtml}</div>
      <button class="btn small" id="add-cat">+ 添加分类</button>
      <hr style="margin:18px 0;border:none;border-top:1px solid var(--border)">
      <h4 style="margin:6px 0 8px">分类月度预算</h4>
      <div class="list" id="set-budgets">${budgetHtml}</div>
    `,
    confirmText: '完成',
    onConfirm() { renderFinance(); },
  });

  // 账户
  document.getElementById('add-account').addEventListener('click', addAccountPrompt);
  Modal.box.querySelectorAll('[data-act="edit-acc"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const id = e.target.closest('.row').getAttribute('data-accid');
      const acc = Finance.getAccounts().find((a) => a.id === id);
      if (acc) editAccountPrompt(acc);
    });
  });
  Modal.box.querySelectorAll('[data-act="del-acc"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const id = e.target.closest('.row').getAttribute('data-accid');
      const acc = Finance.getAccounts().find((a) => a.id === id);
      if (acc) deleteAccount(acc);
    });
  });

  // 分类
  document.getElementById('add-cat').addEventListener('click', addCategoryPrompt);
  Modal.box.querySelectorAll('[data-act="edit-cat"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const id = e.target.closest('.row').getAttribute('data-catid');
      const cat = Finance.getCategories().find((c) => c.id === id);
      if (cat) editCategoryPrompt(cat);
    });
  });
  Modal.box.querySelectorAll('[data-act="del-cat"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const id = e.target.closest('.row').getAttribute('data-catid');
      const cat = Finance.getCategories().find((c) => c.id === id);
      if (cat) deleteCategory(cat);
    });
  });

  // 预算保存
  Modal.box.querySelectorAll('[data-act="save-budget"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const catId = e.target.closest('.row').getAttribute('data-budget-cat');
      const val = +e.target.closest('.row').querySelector('.budget-input').value;
      const list = Finance.getBudgets();
      const exist = list.find((b) => b.categoryId === catId);
      if (val > 0) {
        if (exist) {
          Finance.updateBudgets((arr) => arr.map((b) => (b.categoryId === catId ? { ...b, monthlyLimit: val } : b)));
        } else {
          Finance.updateBudgets((arr) => [...arr, { id: 'b_' + Utils.uid(), categoryId: catId, monthlyLimit: val }]);
        }
      } else if (exist) {
        Finance.updateBudgets((arr) => arr.filter((b) => b.categoryId !== catId));
      }
      renderFinance();
    });
  });
}

function addAccountPrompt() {
  Modal.open({
    title: '添加账户',
    body: `
      <div class="field"><label>账户名称</label><input type="text" id="acc-name" placeholder="如 支付宝"></div>
      <div class="field"><label>账号（银行卡号/手机号等）</label><input type="text" id="acc-number" placeholder="可选"></div>
      <div class="field"><label>密码（仅本地存储）</label><input type="text" id="acc-password" placeholder="可选"></div>
      <div class="field"><label>当前余额 (¥)</label><input type="number" id="acc-balance" step="0.01" value="0"></div>
    `,
    confirmText: '添加',
    onConfirm() {
      const name = document.getElementById('acc-name').value.trim();
      if (!name) { alert('请输入账户名称'); return false; }
      Finance.updateAccounts((list) => [...list, {
        id: 'acc_' + Utils.uid(),
        name,
        accountNumber: document.getElementById('acc-number').value.trim(),
        password: document.getElementById('acc-password').value.trim(),
        balance: +document.getElementById('acc-balance').value || 0,
      }]);
      renderFinance();
    },
  });
}

function editAccountPrompt(acc) {
  Modal.open({
    title: '编辑账户',
    body: `
      <div class="field"><label>账户名称</label><input type="text" id="acc-name" value="${acc.name}"></div>
      <div class="field"><label>账号（银行卡号/手机号等）</label><input type="text" id="acc-number" value="${acc.accountNumber || ''}"></div>
      <div class="field"><label>密码（仅本地存储）</label><input type="text" id="acc-password" value="${acc.password || ''}"></div>
      <div class="field"><label>当前余额 (¥)</label><input type="number" id="acc-balance" step="0.01" value="${acc.balance}"></div>
    `,
    confirmText: '保存',
    onConfirm() {
      const name = document.getElementById('acc-name').value.trim();
      if (!name) { alert('请输入账户名称'); return false; }
      Finance.updateAccounts((list) => list.map((a) => (a.id === acc.id ? {
        ...a,
        name,
        accountNumber: document.getElementById('acc-number').value.trim(),
        password: document.getElementById('acc-password').value.trim(),
        balance: +document.getElementById('acc-balance').value || 0,
      } : a)));
      renderFinance();
    },
  });
}

function deleteAccount(acc) {
  Modal.confirm({
    title: '删除账户',
    message: `确定删除账户「${acc.name}」吗？该账户名下的流水记录不会被删除，但会失去账户归属。`,
    onOk: () => {
      Finance.updateAccounts((list) => list.filter((a) => a.id !== acc.id));
      openFinanceSettings();
    },
  });
}

function addCategoryPrompt() {
  Modal.open({
    title: '添加分类',
    body: `
      <div class="field"><label>分类名称</label><input type="text" id="cat-name" placeholder="如 房租"></div>
      <div class="field"><label>类型</label>
        <select id="cat-type">
          <option value="支出">支出</option>
          <option value="收入">收入</option>
        </select>
      </div>
    `,
    confirmText: '添加',
    onConfirm() {
      const name = document.getElementById('cat-name').value.trim();
      if (!name) { alert('请输入分类名称'); return false; }
      Finance.updateCategories((list) => [...list, { id: 'c_' + Utils.uid(), name, type: document.getElementById('cat-type').value }]);
      openFinanceSettings();
    },
  });
}

function editCategoryPrompt(cat) {
  Modal.open({
    title: '编辑分类',
    body: `
      <div class="field"><label>分类名称</label><input type="text" id="cat-name" value="${cat.name}"></div>
      <div class="field"><label>类型</label>
        <select id="cat-type">
          <option value="支出" ${cat.type === '支出' ? 'selected' : ''}>支出</option>
          <option value="收入" ${cat.type === '收入' ? 'selected' : ''}>收入</option>
        </select>
      </div>
    `,
    confirmText: '保存',
    onConfirm() {
      const name = document.getElementById('cat-name').value.trim();
      if (!name) { alert('请输入分类名称'); return false; }
      Finance.updateCategories((list) => list.map((c) => (c.id === cat.id ? { ...c, name, type: document.getElementById('cat-type').value } : c)));
      openFinanceSettings();
    },
  });
}

function deleteCategory(cat) {
  Modal.confirm({
    title: '删除分类',
    message: `确定删除分类「${cat.name}」吗？已有流水会显示为"未分类"。`,
    onOk: () => {
      Finance.updateCategories((list) => list.filter((c) => c.id !== cat.id));
      Finance.updateBudgets((list) => list.filter((b) => b.categoryId !== cat.id));
      openFinanceSettings();
    },
  });
}

/* ================= 支出趋势折线图（以翻月月份为中心，可拖拽左右滑动） ================= */
function renderTrendChart(body) {
  const records = Finance.getRecords();
  const centerMonth = getFinanceMonth(); // 跟随翻月
  const centerDate = new Date(+centerMonth.slice(0, 4), +centerMonth.slice(5, 7) - 1, 1);
  const PAST = 24, FUTURE = 12;
  const data = [];
  for (let i = -PAST; i <= FUTURE; i++) {
    const d = new Date(centerDate.getFullYear(), centerDate.getMonth() + i, 1);
    const monthKey = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const monthExpense = records
      .filter((r) => r.date && r.date.slice(0, 7) === monthKey && r.type === '支出')
      .reduce((t, r) => t + Finance.toCNY(+r.amount, r.currency || 'CNY'), 0);
    data.push({ date: monthKey, cal: monthExpense });
  }
  const maxVal = Math.max(...data.map((d) => d.cal), 1);
  if (data.every((d) => d.cal === 0)) {
    body.insertAdjacentHTML('beforeend', `<div class="card"><div class="card-title"><span>支出趋势</span></div><div class="empty-hint">暂无支出数据</div></div>`);
    return;
  }

  const w = data.length * 56 + 40, h = 220, pad = { top: 24, right: 20, bottom: 40, left: 50 };
  const chartW = w - pad.left - pad.right;
  const chartH = h - pad.top - pad.bottom;
  const stepX = chartW / Math.max(data.length - 1, 1);
  const points = data.map((d, i) => ({
    x: pad.left + i * stepX,
    y: pad.top + chartH - (d.cal / maxVal) * chartH,
    cal: d.cal,
    date: d.date,
  }));

  const lineD = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
  const areaD = `M${points[0].x},${pad.top + chartH} ${points.map((p) => `L${p.x},${p.y}`).join(' ')} L${points[points.length - 1].x},${pad.top + chartH} Z`;

  let yTicks = '';
  for (let i = 0; i <= 4; i++) {
    const val = Math.round((maxVal / 4) * i);
    const y = pad.top + chartH - (val / maxVal) * chartH;
    yTicks += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--text-dim)">${val}</text>`;
    yTicks += `<line x1="${pad.left}" y1="${y}" x2="${w - pad.right}" y2="${y}" stroke="var(--border)" stroke-width="1" stroke-dasharray="3,3"/>`;
  }

  let xLabels = '';
  points.forEach((p, i) => {
    const label = p.date.slice(5, 7) + '月';
    xLabels += `<text x="${p.x}" y="${pad.top + chartH + 18}" text-anchor="${i === 0 ? 'start' : (i === points.length - 1 ? 'end' : 'middle')}" font-size="10" fill="var(--text-dim)">${label}</text>`;
  });

  let dots = '';
  points.forEach((p) => {
    const isCenter = p.date === centerMonth;
    if (p.cal > 0) {
      const label = p.date.slice(0, 7) + ' ¥' + Math.round(p.cal);
      dots += `<g class="trend-point">
        <circle cx="${p.x}" cy="${p.y}" r="${isCenter ? 5 : 4}" fill="${isCenter ? 'var(--accent)' : 'var(--red)'}" stroke="var(--panel)" stroke-width="2" style="cursor:pointer"/>
        <rect x="${p.x - 60}" y="${p.y - 34}" width="120" height="28" rx="6" fill="var(--panel)" stroke="var(--border)" stroke-width="1" style="opacity:0;pointer-events:none" class="tip-bg"/>
        <text x="${p.x}" y="${p.y - 16}" text-anchor="middle" font-size="12" fill="var(--text)" font-weight="600" style="opacity:0;pointer-events:none" class="tip-text">${label}</text>
        <title>${label}</title>
      </g>`;
    } else if (isCenter) {
      // 中心月无支出也画空心圈标记
      dots += `<g class="trend-point">
        <circle cx="${p.x}" cy="${p.y}" r="5" fill="var(--panel)" stroke="var(--accent)" stroke-width="2"/>
      </g>`;
    }
  });

  // 中心月虚线竖线
  const centerX = points[PAST].x;
  const centerLine = `<line x1="${centerX}" y1="${pad.top}" x2="${centerX}" y2="${pad.top + chartH}" stroke="var(--accent)" stroke-width="1" stroke-dasharray="3,3" opacity="0.4"/>`;

  body.insertAdjacentHTML('beforeend', `
    <div class="card">
      <div class="card-title"><span>支出趋势（以 ${centerMonth} 为中心，可左右拖动）</span></div>
      <div class="trend-scroll" id="trend-scroll">
        <svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="min-width:${w}px">
          <path d="${areaD}" fill="var(--red-soft)" opacity=".4"/>
          <path d="${lineD}" fill="none" stroke="var(--red)" stroke-width="2" stroke-linejoin="round"/>
          ${centerLine}
          ${yTicks}
          ${xLabels}
          ${dots}
        </svg>
      </div>
    </div>`);

  // 渲染后自动滚动到中心月
  const sc = body.querySelector('#trend-scroll');
  sc.scrollLeft = centerX - sc.clientWidth / 2;

  // 鼠标拖拽平移（指针捕获 + 监听器随节点销毁，不泄漏）
  let drag = null;
  sc.addEventListener('mousedown', (e) => {
    e.preventDefault(); // 防止拖拽时选中文字
    drag = { x: e.clientX, scroll: sc.scrollLeft };
    if (e.pointerId !== undefined) sc.setPointerCapture(e.pointerId);
    sc.style.cursor = 'grabbing';
  });
  sc.addEventListener('mousemove', (e) => {
    if (!drag) return;
    sc.scrollLeft = drag.scroll - (e.clientX - drag.x);
  });
  const endDrag = () => {
    drag = null;
    sc.style.cursor = '';
  };
  sc.addEventListener('mouseup', endDrag);
  sc.addEventListener('mouseleave', endDrag);
}