/* ===== 饮食记录模块 =====
 * - 食物记录 diet_records：{ id, date, meal('早餐'|'午餐'|'晚餐'|'加餐'), foodName, amount, calories, protein, carbs, fat, createdAt }
 * - 常用食物 diet_common_foods：{ id, foodName, amount, calories, protein, carbs, fat }
 * - 体重记录 diet_weight：{ id, date, weight }
 * - 每日目标 diet_goal：{ calories, protein, carbs, fat }
 */

const Diet = {
  getRecords() { return Store.get('diet_records', []); },
  getCommon() { return Store.get('diet_common_foods', []); },
  getWeight() { return Store.get('diet_weight', []); },
  getGoal() { return Store.get('diet_goal', null); },

  getRecordsOfDate(date) {
    return this.getRecords().filter((r) => r.date === date);
  },
  /** 某天的营养汇总。 */
  summarize(date) {
    const recs = this.getRecordsOfDate(date);
    const sum = { calories: 0, protein: 0, carbs: 0, fat: 0, meals: {} };
    ['早餐', '午餐', '晚餐', '加餐'].forEach((m) => (sum.meals[m] = []));
    recs.forEach((r) => {
      sum.calories += r.calories || 0;
      sum.protein += r.protein || 0;
      sum.carbs += r.carbs || 0;
      sum.fat += r.fat || 0;
      if (sum.meals[r.meal]) sum.meals[r.meal].push(r);
    });
    return sum;
  },

  /** 供首页调用。 */
  getTodayDietSummary() {
    const today = Utils.today();
    const sum = this.summarize(today);
    const goal = this.getGoal();
    return { date: today, sum, goal, hasRecords: this.getRecordsOfDate(today).length > 0 };
  },
};

/* ---------- 视图状态 ---------- */
let dietDate = Utils.today();
const DIET_MEALS = ['早餐', '午餐', '晚餐', '加餐'];

function renderDiet() {
  const main = document.getElementById('main');
  main.innerHTML = `
    <div class="page-head">
      <div class="page-title">饮食记录</div>
      <div class="date-nav">
        <button class="btn small" id="diet-prev">← 前一天</button>
        <span id="diet-label">${Utils.dateTitle(dietDate)}</span>
        <button class="btn small" id="diet-next">后一天 →</button>
        <button class="btn small" id="diet-goal-btn">目标设置</button>
      </div>
    </div>
    <div id="diet-body"></div>
  `;
  main.querySelector('#diet-prev').addEventListener('click', () => {
    dietDate = Utils.addDays(dietDate, -1); renderDiet();
  });
  main.querySelector('#diet-next').addEventListener('click', () => {
    dietDate = Utils.addDays(dietDate, 1); renderDiet();
  });
  main.querySelector('#diet-goal-btn').addEventListener('click', openGoalModal);
  renderDietBody();
}

function renderDietBody() {
  const body = document.getElementById('diet-body');
  const sum = Diet.summarize(dietDate);
  const goal = Diet.getGoal();

  // ===== 顶部汇总 =====
  const calGoal = goal && goal.calories ? goal.calories : 0;
  const calOver = calGoal > 0 && sum.calories > calGoal;
  const calPct = calGoal > 0 ? (sum.calories / calGoal) * 100 : 0;
  const ring = `
    <div class="diet-ring-wrap">
      ${Utils.ringSVG({ size: 168, thickness: 16, pct: calPct, over: calOver })}
      <div class="diet-ring-center">
        <div class="diet-ring-num ${calOver ? 'over' : ''}">${sum.calories}</div>
        <div class="diet-ring-lbl">${calGoal ? ' / ' + calGoal + ' kcal' : ' kcal'}</div>
        ${calOver ? `<div class="diet-ring-warn">已超限 ${sum.calories - calGoal} kcal</div>` : ''}
      </div>
    </div>`;
  let summaryHtml = `
    <div class="card">
      <div class="card-title"><span>今日营养汇总</span><span class="sub">${dietDate === Utils.today() ? '今天' : dietDate}</span></div>
      <div class="diet-summary-top">
        ${calGoal ? ring : `<div class="empty-hint" style="padding:20px 0;text-align:center">未设置每日热量上限，点右上角「目标设置」。</div>`}
        <div class="diet-macros">
          <div class="macro-item"><div class="macro-name">蛋白质</div><div class="macro-val ${goal && sum.protein > goal.protein ? 'over' : ''}">${sum.protein}g</div><div class="macro-lbl">${goal ? '/' + goal.protein + 'g' : ''}</div></div>
          <div class="macro-item"><div class="macro-name">碳水</div><div class="macro-val ${goal && sum.carbs > goal.carbs ? 'over' : ''}">${sum.carbs}g</div><div class="macro-lbl">${goal ? '/' + goal.carbs + 'g' : ''}</div></div>
          <div class="macro-item"><div class="macro-name">脂肪</div><div class="macro-val ${goal && sum.fat > goal.fat ? 'over' : ''}">${sum.fat}g</div><div class="macro-lbl">${goal ? '/' + goal.fat + 'g' : ''}</div></div>
        </div>
      </div>
    </div>`;

  // ===== 分餐次记录 =====
  let mealsHtml = ``;
  DIET_MEALS.forEach((meal) => {
    const items = sum.meals[meal];
    const mealCal = items.reduce((t, r) => t + (r.calories || 0), 0);
    let listHtml = '';
    if (items.length === 0) {
      listHtml = `<div class="hint" style="padding:6px 0">暂无记录</div>`;
    } else {
      listHtml = `<div class="list">`;
      items.forEach((r) => {
        listHtml += `
          <div class="row" data-id="${r.id}">
            <div class="row-main">
              <div class="row-title">${r.foodName}${r.amount ? ' <span style="font-size:12px;color:var(--text-dim)">' + r.amount + '</span>' : ''}</div>
              <div class="row-sub">${r.calories || 0} kcal · 蛋白${r.protein || 0}g 碳${r.carbs || 0}g 脂${r.fat || 0}g</div>
            </div>
            <div class="row-actions">
              <button class="btn ghost small" data-act="edit" data-meal="${meal}">编辑</button>
              <button class="btn ghost small" data-act="del" data-meal="${meal}">删除</button>
            </div>
          </div>`;
      });
      listHtml += `</div>`;
    }
    mealsHtml += `
      <div class="card diet-meal-card" data-meal="${meal}">
        <div class="card-title meal-card-head"><span>${meal}</span><span class="sub">小计 ${mealCal} kcal</span></div>
        ${listHtml}
      </div>`;
  });

  // ===== 体重趋势 =====
  const weightHtml = renderWeightCard();

  body.innerHTML =
    summaryHtml +
    mealsHtml +
    weightHtml;

  // 绑定事件
  body.querySelectorAll('[data-act="edit"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const id = e.target.closest('.row').getAttribute('data-id');
      const rec = Diet.getRecords().find((r) => r.id === id);
      if (rec) openFoodModal(rec);
    });
  });
  body.querySelectorAll('[data-act="del"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const id = e.target.closest('.row').getAttribute('data-id');
      const rec = Diet.getRecords().find((r) => r.id === id);
      if (rec) deleteFood(rec);
    });
  });
  // 点击餐次卡片 → 添加食物（点击卡片任意位置，但排除编辑/删除按钮）
  body.querySelectorAll('.diet-meal-card').forEach((card) => {
    card.addEventListener('click', (e) => {
      if (e.target.closest('[data-act]') || e.target.closest('.row-actions')) return;
      openFoodModal(null, card.getAttribute('data-meal'));
    });
  });
}

/* ================= 体重趋势 ================= */
function renderWeightCard() {
  const weights = Diet.getWeight().sort((a, b) => a.date.localeCompare(b.date));
  let chart = '';
  if (weights.length >= 2) {
    chart = drawWeightLine(weights);
  } else if (weights.length === 1) {
    chart = `<div class="empty-hint" style="padding:10px 0">最近一次：${weights[0].date} · ${weights[0].weight} kg</div>`;
  } else {
    chart = `<div class="empty-hint" style="padding:10px 0">还没有体重记录，点击"+记录体重"。</div>`;
  }
  let recent = '';
  const last = weights[weights.length - 1];
  if (last) recent = `最近 ${last.weight} kg（${last.date}）`;
  return `
    <div class="card">
      <div class="card-title"><span>体重趋势</span><span class="sub">${recent}</span>
        <button class="btn small" id="add-weight">+ 记录体重</button>
      </div>
      <svg class="svg-chart" viewBox="0 0 600 200" preserveAspectRatio="xMidYMid meet">${chart}</svg>
    </div>`;
}

function drawWeightLine(weights) {
  const W = 600, H = 200, pad = { top: 24, right: 20, bottom: 30, left: 50 };
  const vals = weights.map((w) => w.weight);
  const min = Math.min(...vals) - 1;
  const max = Math.max(...vals) + 1;
  const range = max - min || 1;
  const chartW = W - pad.left - pad.right;
  const chartH = H - pad.top - pad.bottom;
  const stepX = chartW / (weights.length - 1 || 1);
  const pt = (i) => {
    const x = pad.left + i * stepX;
    const y = pad.top + chartH - ((vals[i] - min) / range) * chartH;
    return { x: x.toFixed(1), y: y.toFixed(1) };
  };
  // 贝塞尔平滑曲线路径
  let pathD = '';
  weights.forEach((_, i) => {
    const p = pt(i);
    if (i === 0) {
      pathD = `M${p.x},${p.y}`;
    } else {
      const prev = pt(i - 1);
      const cx1 = (+prev.x + +p.x) / 2;
      const cy1 = prev.y;
      const cx2 = (+prev.x + +p.x) / 2;
      const cy2 = p.y;
      pathD += ` C${cx1},${cy1} ${cx2},${cy2} ${p.x},${p.y}`;
    }
  });
  // Y轴刻度（5等分）
  let yTicks = '';
  for (let i = 0; i <= 4; i++) {
    const val = (min + (range / 4) * i).toFixed(1);
    const y = pad.top + chartH - ((+val - min) / range) * chartH;
    yTicks += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--text-dim)">${val}</text>`;
    yTicks += `<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="var(--border)" stroke-width="1" stroke-dasharray="3,3"/>`;
  }
  // X轴标签
  let xLabels = '';
  weights.forEach((w, i) => {
    if (i === 0 || i === weights.length - 1 || i % Math.max(1, Math.floor(weights.length / 6)) === 0) {
      const p = pt(i);
      xLabels += `<text x="${p.x}" y="${pad.top + chartH + 18}" text-anchor="${i === 0 ? 'start' : (i === weights.length - 1 ? 'end' : 'middle')}" font-size="10" fill="var(--text-dim)">${w.date.slice(5)}</text>`;
    }
  });
  // 圆点 + hover tooltip
  let circles = '';
  weights.forEach((w, i) => {
    const p = pt(i);
    circles += `<g class="trend-point">
      <circle cx="${p.x}" cy="${p.y}" r="4" fill="var(--accent)" stroke="var(--panel)" stroke-width="2" style="cursor:pointer"/>
      <rect x="${p.x - 60}" y="${p.y - 34}" width="120" height="28" rx="6" fill="var(--panel)" stroke="var(--border)" stroke-width="1" style="opacity:0;pointer-events:none" class="tip-bg"/>
      <text x="${p.x}" y="${p.y - 16}" text-anchor="middle" font-size="12" fill="var(--text)" font-weight="600" style="opacity:0;pointer-events:none" class="tip-text">${w.date} ${w.weight} kg</text>
      <title>${w.date} ${w.weight} kg</title>
    </g>`;
  });
  return `
    <path d="${pathD}" fill="none" stroke="var(--accent)" stroke-width="2.5" stroke-linecap="round"/>
    ${yTicks}
    ${xLabels}
    ${circles}`;
}

/* ================= 食物弹窗 ================= */
function openFoodModal(rec, presetMeal) {
  const isEdit = !!rec;
  const common = Diet.getCommon();
  const meal = rec ? rec.meal : (presetMeal || '早餐');

  const commonPicker = common.length
    ? `
      <div class="field">
        <label>从常用食物选择（快速填充）</label>
        <select id="food-common">
          <option value="">— 选择 —</option>
          ${common
            .map(
              (c) =>
                `<option value="${c.id}">${c.foodName}${c.amount ? ' ' + c.amount : ''} (${c.calories}kcal)</option>`
            )
            .join('')}
        </select>
      </div>`
    : '';

  const body = `
    <div class="field">
      <label>餐次</label>
      <select id="food-meal">
        ${DIET_MEALS.map((m) => `<option value="${m}" ${m === meal ? 'selected' : ''}>${m}</option>`).join('')}
      </select>
    </div>
    ${commonPicker}
    <div class="field"><label>食物名称</label><input type="text" id="food-name" value="${rec ? rec.foodName : ''}" placeholder="如 鸡胸肉"></div>
    <div class="field"><label>份量</label><input type="text" id="food-amount" value="${rec ? rec.amount : ''}" placeholder="如 200g"></div>
    <div class="field-row">
      <div class="field"><label>热量 (kcal)</label><input type="number" id="food-cal" value="${rec ? rec.calories : ''}" min="0"></div>
      <div class="field"><label>蛋白质 (g)</label><input type="number" id="food-protein" value="${rec ? rec.protein : ''}" min="0"></div>
    </div>
    <div class="field-row">
      <div class="field"><label>碳水 (g)</label><input type="number" id="food-carbs" value="${rec ? rec.carbs : ''}" min="0"></div>
      <div class="field"><label>脂肪 (g)</label><input type="number" id="food-fat" value="${rec ? rec.fat : ''}" min="0"></div>
    </div>
    ${isEdit ? '' : `<label style="display:flex;align-items:center;gap:6px;font-size:13px;color:var(--text-dim)"><input type="checkbox" id="food-save-common"> 同时保存为常用食物</label>`}
  `;

  Modal.open({
    title: isEdit ? '编辑食物记录' : '添加食物',
    body,
    confirmText: '保存',
    onConfirm() {
      const name = document.getElementById('food-name').value.trim();
      if (!name) { alert('请输入食物名称'); return false; }
      const data = {
        meal: document.getElementById('food-meal').value,
        foodName: name,
        amount: document.getElementById('food-amount').value.trim(),
        calories: +document.getElementById('food-cal').value || 0,
        protein: +document.getElementById('food-protein').value || 0,
        carbs: +document.getElementById('food-carbs').value || 0,
        fat: +document.getElementById('food-fat').value || 0,
      };
      if (isEdit) {
        data.id = rec.id;
        Store.updateList('diet_records', (list) => list.map((r) => (r.id === rec.id ? data : r)));
      } else {
        data.id = 'd_' + Utils.uid();
        data.date = dietDate;
        data.createdAt = Date.now();
        Store.updateList('diet_records', (list) => [data, ...list]);
        // 保存为常用食物
        const saveCb = document.getElementById('food-save-common');
        if (saveCb && saveCb.checked) {
          Store.updateList('diet_common_foods', (list) => {
            if (list.some((c) => c.foodName === data.foodName)) return list;
            return [
              ...list,
              {
                id: 'cf_' + Utils.uid(),
                foodName: data.foodName,
                amount: data.amount,
                calories: data.calories,
                protein: data.protein,
                carbs: data.carbs,
                fat: data.fat,
              },
            ];
          });
        }
      }
      renderDiet();
    },
  });

  // 常用食物选择 → 自动填充
  const commonSel = document.getElementById('food-common');
  if (commonSel) {
    commonSel.addEventListener('change', () => {
      const id = commonSel.value;
      if (!id) return;
      const c = common.find((x) => x.id === id);
      if (!c) return;
      document.getElementById('food-name').value = c.foodName;
      document.getElementById('food-amount').value = c.amount || '';
      document.getElementById('food-cal').value = c.calories;
      document.getElementById('food-protein').value = c.protein;
      document.getElementById('food-carbs').value = c.carbs;
      document.getElementById('food-fat').value = c.fat;
    });
  }
}

function deleteFood(rec) {
  Modal.confirm({
    title: '删除食物记录',
    message: `确定删除「${rec.foodName}」吗？`,
    onOk: () => {
      Store.updateList('diet_records', (list) => list.filter((r) => r.id !== rec.id));
      renderDiet();
    },
  });
}

/* ================= 目标设置 ================= */
function openGoalModal() {
  const goal = Diet.getGoal() || {};
  const body = `
    <div class="hint" style="margin-bottom:10px">设置每日热量与营养素目标，用于汇总对比。</div>
    <div class="field"><label>目标热量 (kcal)</label><input type="number" id="g-cal" value="${goal.calories || ''}" min="0"></div>
    <div class="field-row">
      <div class="field"><label>蛋白质 (g)</label><input type="number" id="g-protein" value="${goal.protein || ''}" min="0"></div>
      <div class="field"><label>碳水 (g)</label><input type="number" id="g-carbs" value="${goal.carbs || ''}" min="0"></div>
    </div>
    <div class="field"><label>脂肪 (g)</label><input type="number" id="g-fat" value="${goal.fat || ''}" min="0"></div>
  `;
  Modal.open({
    title: '每日目标设置',
    body,
    confirmText: '保存',
    onConfirm() {
      const data = {
        calories: +document.getElementById('g-cal').value || 0,
        protein: +document.getElementById('g-protein').value || 0,
        carbs: +document.getElementById('g-carbs').value || 0,
        fat: +document.getElementById('g-fat').value || 0,
      };
      Store.set('diet_goal', data);
      renderDiet();
    },
  });
}

// 体重记录：挂在 renderWeightCard 的按钮上
document.addEventListener('click', (e) => {
  if (e.target && e.target.id === 'add-weight') {
    openWeightModal();
  }
});

function openWeightModal() {
  const today = Utils.today();
  const existing = Diet.getWeight().find((w) => w.date === today);
  Modal.open({
    title: existing ? '更新今日体重' : '记录体重',
    body: `
      <div class="field"><label>日期</label><input type="date" id="w-date" value="${today}"></div>
      <div class="field"><label>体重 (kg)</label><input type="number" id="w-weight" step="0.1" value="${existing ? existing.weight : ''}" placeholder="如 68.5"></div>
    `,
    confirmText: '保存',
    onConfirm() {
      const date = document.getElementById('w-date').value;
      const weight = +document.getElementById('w-weight').value;
      if (!weight) { alert('请输入体重'); return false; }
      const list = Store.get('diet_weight', []);
      const exist = list.find((w) => w.date === date);
      if (exist) {
        Store.updateList('diet_weight', (arr) => arr.map((w) => (w.date === date ? { ...w, weight } : w)));
      } else {
        Store.updateList('diet_weight', (arr) => [...arr, { id: 'wt_' + Utils.uid(), date, weight }]);
      }
      renderDiet();
    },
  });
}