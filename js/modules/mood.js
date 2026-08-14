/* ===== 每日心情记录模块 =====
 * 数据：mood_records = [{ id, date('YYYY-MM-DD'), mood(六选一 key), note, createdAt }]
 * 规则：每个日期最多一条记录（upsert，点选覆盖）；一天一种情绪 + 一天一个想法文本；
 *       未来日期不可记录；心情日历格内显示当天情绪 emoji（遍历全部记录，不过滤月份）。
 */

const MOODS = [
  { key: 'happy', label: '开心', emoji: '😄' },
  { key: 'sad', label: '伤心', emoji: '😢' },
  { key: 'anxious', label: '焦虑', emoji: '😰' },
  { key: 'bored', label: '无聊', emoji: '😑' },
  { key: 'busy', label: '繁忙', emoji: '😫' },
  { key: 'angry', label: '愤怒', emoji: '😡' },
];

const Mood = {
  getRecords() {
    return Store.get('mood_records', []);
  },
  /** 某天的记录（无则 null）。 */
  getByDate(date) {
    return this.getRecords().find((r) => r.date === date) || null;
  },
  /** 情绪 key → { key, label, emoji }，未知 key 返回 null。 */
  moodInfo(key) {
    return MOODS.find((m) => m.key === key) || null;
  },
  /** 按日期 upsert：已有则覆盖 mood/note，无则新建。quota 失败返回 false。 */
  upsert(date, mood, note) {
    try {
      Store.updateList('mood_records', (list) => {
        const exist = list.find((r) => r.date === date);
        if (exist) {
          exist.mood = mood;
          exist.note = note;
        } else {
          list.push({ id: 'm_' + Utils.uid(), date, mood, note, createdAt: Date.now() });
        }
        return list;
      });
      return true;
    } catch (e) {
      alert('保存失败：本地存储空间不足，请清理数据后重试');
      return false;
    }
  },
  /** 删除某天的记录。 */
  removeDate(date) {
    try {
      Store.updateList('mood_records', (list) => list.filter((r) => r.date !== date));
      return true;
    } catch (e) {
      alert('保存失败：本地存储空间不足，请清理数据后重试');
      return false;
    }
  },
};

/* ---------- 模块视图状态 ---------- */
let moodView = 'home'; // 'home' | 'day'（某天详情）
let moodDate = '';     // 详情页日期 'YYYY-MM-DD'
let moodCalYear = 0;   // 月历当前年
let moodCalMonth = 0;  // 月历当前月（0-11）

function renderMood() {
  moodView = 'home';
  const main = document.getElementById('main');
  main.innerHTML = `
    <div class="page-head">
      <div class="page-title">每日心情</div>
    </div>
    <div id="mood-body"></div>
  `;
  renderMoodBody();
}

/** 六选一情绪选择器（selectedKey 为空时无选中项）。 */
function moodPickerHtml(selectedKey) {
  return `<div class="mood-picker">
    ${MOODS.map((m) => `
      <div class="mood-item ${m.key === selectedKey ? 'selected' : ''}" data-mood="${m.key}">
        <div class="mood-emoji">${m.emoji}</div>
        <div class="mood-label">${m.label}</div>
      </div>`).join('')}
  </div>`;
}

function renderMoodBody() {
  const body = document.getElementById('mood-body');
  const today = Utils.today();
  const todayRec = Mood.getByDate(today);
  const todayInfo = todayRec ? Mood.moodInfo(todayRec.mood) : null;

  // ===== 今天的心情（右栏，苹果备忘录纸面） =====
  const todayHtml = `
    <div class="card mood-note-card">
      <div class="card-title"><span>今天的心情</span><span class="sub">${Utils.dateTitle(today)}</span></div>
      ${todayInfo ? '' : `<div class="empty-hint" style="margin-bottom:10px">今天心情怎么样？选一个吧</div>`}
      ${moodPickerHtml(todayInfo ? todayRec.mood : '')}
      <label class="mood-paper-label">今天的想法 · 碎碎念</label>
      <textarea class="mood-paper" id="mood-note" placeholder="写点什么吧…">${Utils.esc(todayRec ? todayRec.note : '')}</textarea>
      <button class="btn" id="mood-note-save">保存想法</button>
    </div>`;

  // ===== 心情日历 =====
  if (moodCalYear === 0) {
    const now = new Date();
    moodCalYear = now.getFullYear();
    moodCalMonth = now.getMonth();
  }
  const monthKey = `${moodCalYear}-${String(moodCalMonth + 1).padStart(2, '0')}`;
  const firstOfMonth = `${monthKey}-01`;
  const leading = Utils.weekdayOf(firstOfMonth) - 1; // 周一为第一天
  const gridStart = Utils.addDays(firstOfMonth, -leading);
  // 遍历全部记录（不过滤月份）：非本月置灰格也显示其 emoji
  const byDate = {};
  Mood.getRecords().forEach((r) => {
    const info = Mood.moodInfo(r.mood);
    if (r.date && info) byDate[r.date] = info.emoji;
  });

  let calHtml = `<div class="card"><div class="card-title" style="justify-content:space-between"><span style="font-size:16px;font-weight:700">${moodCalYear}年${moodCalMonth + 1}月 心情日历</span><span class="date-nav"><button class="btn small" data-act="mood-prev">← 上月</button><button class="btn small" data-act="mood-today">本月</button><button class="btn small" data-act="mood-next">下月 →</button></span></div>`;
  calHtml += `<div class="cal-grid"><div class="cal-head"></div>${Utils.weekNames().map((n) => `<div class="cal-head">${n}</div>`).join('')}`;
  for (let i = 0; i < 42; i++) {
    const d = Utils.addDays(gridStart, i);
    const inMonth = d.slice(0, 7) === monthKey;
    const isToday = d === today;
    const emoji = byDate[d] || '';
    calHtml += `<div class="cal-cell ${inMonth ? '' : 'dim'} ${isToday ? 'today' : ''}" data-date="${d}"><div class="cal-date">${+d.slice(8, 10)}</div><div class="cal-bars">${emoji ? `<span class="cal-mood">${emoji}</span>` : ''}</div></div>`;
  }
  calHtml += `</div></div>`;

  // 双栏：左心情日历 / 右今天的心情
  body.innerHTML = `<div class="mood-split">${calHtml}${todayHtml}</div>`;

  // 点选情绪 → 立即覆盖保存当天（保留已有想法）
  body.querySelectorAll('.mood-picker .mood-item').forEach((item) => {
    item.addEventListener('click', () => {
      const key = item.getAttribute('data-mood');
      const cur = Mood.getByDate(today);
      if (Mood.upsert(today, key, cur ? cur.note : '')) renderMood();
    });
  });
  // 保存想法（保留已选情绪）
  body.querySelector('#mood-note-save').addEventListener('click', () => {
    const note = body.querySelector('#mood-note').value.trim();
    const cur = Mood.getByDate(today);
    Mood.upsert(today, cur ? cur.mood : '', note);
    renderMood();
  });
  // 翻月
  body.querySelectorAll('[data-act="mood-prev"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      moodCalMonth--;
      if (moodCalMonth < 0) { moodCalMonth = 11; moodCalYear--; }
      renderMood();
    });
  });
  body.querySelectorAll('[data-act="mood-next"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      moodCalMonth++;
      if (moodCalMonth > 11) { moodCalMonth = 0; moodCalYear++; }
      renderMood();
    });
  });
  body.querySelectorAll('[data-act="mood-today"]').forEach((btn) => {
    btn.addEventListener('click', () => {
      const now = new Date();
      moodCalYear = now.getFullYear();
      moodCalMonth = now.getMonth();
      renderMood();
    });
  });
  // 点格子 → 该天详情
  body.querySelectorAll('.cal-cell').forEach((cell) => {
    cell.addEventListener('click', () => {
      renderMoodDayPage(cell.getAttribute('data-date'));
    });
  });
}

/* ---------- 某天详情页（整页替换，← 返回保留翻月位置） ---------- */
function renderMoodDayPage(dateStr) {
  moodView = 'day';
  moodDate = dateStr;
  const main = document.getElementById('main');
  main.innerHTML = `
    <div class="page-head">
      <div class="page-title" style="cursor:pointer" id="mood-day-back">← 返回</div>
      <div class="page-title">${Utils.dateTitle(dateStr)}</div>
    </div>
    <div id="mood-body"></div>
  `;
  main.querySelector('#mood-day-back').addEventListener('click', renderMood);
  renderMoodDayBody(dateStr);
}

function renderMoodDayBody(dateStr) {
  const body = document.getElementById('mood-body');
  const today = Utils.today();

  // 未来日期不可记录
  if (dateStr > today) {
    body.innerHTML = `<div class="card"><div class="empty-hint big">未来的心情，等那天再来记录吧～</div></div>`;
    return;
  }

  const rec = Mood.getByDate(dateStr);
  const info = rec ? Mood.moodInfo(rec.mood) : null;
  body.innerHTML = `
    <div class="card">
      <div class="card-title"><span>${dateStr === today ? '今天' : dateStr} 的心情</span>${info ? `<span class="sub">已选：${info.label}</span>` : ''}</div>
      ${info ? '' : `<div class="empty-hint" style="margin-bottom:10px">这一天还没有记录，点选一个情绪吧</div>`}
      ${moodPickerHtml(info ? rec.mood : '')}
      <label class="mood-paper-label">这天的想法 · 碎碎念</label>
      <textarea class="mood-paper" id="mood-day-note" placeholder="写点什么吧…">${Utils.esc(rec ? rec.note : '')}</textarea>
      <div style="display:flex;gap:10px;align-items:center">
        <button class="btn" id="mood-day-save">保存想法</button>
        ${rec ? `<button class="btn danger" id="mood-day-clear">清除该日记录</button>` : ''}
      </div>
    </div>`;

  body.querySelectorAll('.mood-picker .mood-item').forEach((item) => {
    item.addEventListener('click', () => {
      const key = item.getAttribute('data-mood');
      const cur = Mood.getByDate(dateStr);
      if (Mood.upsert(dateStr, key, cur ? cur.note : '')) refreshMoodView();
    });
  });
  body.querySelector('#mood-day-save').addEventListener('click', () => {
    const note = body.querySelector('#mood-day-note').value.trim();
    const cur = Mood.getByDate(dateStr);
    Mood.upsert(dateStr, cur ? cur.mood : '', note);
    refreshMoodView();
  });
  const clearBtn = body.querySelector('#mood-day-clear');
  if (clearBtn) {
    clearBtn.addEventListener('click', () => {
      Modal.confirm({
        title: '清除该日心情',
        message: '确定清除这一天的记录吗？',
        okText: '清除',
        onOk: () => {
          Mood.removeDate(dateStr);
          refreshMoodView();
        },
      });
    });
  }
}

/** 保存/清除后刷新：详情页留在详情页，否则回首页。 */
function refreshMoodView() {
  if (moodView === 'day' && moodDate) renderMoodDayPage(moodDate);
  else renderMood();
}
