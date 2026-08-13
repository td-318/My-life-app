/* ===== 健身模块 =====
 * - 训练计划 fitness_plan：{ id, date(YYYY-MM-DD), startTime, endTime, parts[], note }
 * - 训练计划完成记录 fitness_plan_done：{ id, planId, date, createdAt }
 * - 打卡记录 fitness_records：
 *     { id, date, startTime, parts[], duration, intensity('轻松'|'适中'|'力竭'), note, source('manual'|'auto'), planId?, planDoneId?, createdAt }
 * - 部位标签 fitness_parts：string[]
 *
 * 联动：今日日程/首页的训练项勾选"完成"→ setPlanDone()。
 *   勾选完成 = 写 plan_done + 自动生成打卡（source:'auto'）；取消 = 删除 plan_done + 对应自动打卡。
 *   以 (planId, date) 幂等，避免重复。
 */

const Fitness = {
  getPlan() { return Store.get('fitness_plan', []); },
  getDone() { return Store.get('fitness_plan_done', []); },
  getRecords() { return Store.get('fitness_records', []); },
  getParts() { return Store.get('fitness_parts', []); },

  /** 计算计划的时长（分钟）：从 endTime - startTime。 */
  planDuration(plan) {
    if (plan.endTime && plan.startTime) {
      const [sh, sm] = plan.startTime.split(':').map(Number);
      const [eh, em] = plan.endTime.split(':').map(Number);
      const mins = (eh * 60 + em) - (sh * 60 + sm);
      if (mins > 0) return mins;
    }
    return 60;
  },

  /**
   * 返回某一天（按具体 date）的健身计划项，合并完成态。
   * 供 getTodaySchedule() / 首页 / 健身月历调用。
   */
  getPlanItemsForDay(dateStr) {
    const doneSet = new Set(
      this.getDone().filter((d) => d.date === dateStr).map((d) => d.planId)
    );
    return this.getPlan()
      .filter((p) => p.date === dateStr)
      .map((p) => ({
        ...p,
        duration: this.planDuration(p),
        done: doneSet.has(p.id),
      }));
  },

  /** 某训练计划在某天是否已完成。 */
  isDone(planId, dateStr) {
    return this.getDone().some((d) => d.planId === planId && d.date === dateStr);
  },

  /** 按计划生成打卡记录（不重复插入，幂等）。 */
  _ensureAutoRecord(plan, dateStr, doneId) {
    this.updateRecords((list) => {
      const exists = list.some(
        (r) => r.planId === plan.id && r.date === dateStr
      );
      if (exists) return list;
      return [
        {
          id: 'f_' + Utils.uid(),
          date: dateStr,
          startTime: plan.startTime || '',
          parts: [...plan.parts],
          duration: this.planDuration(plan),
          intensity: '适中',
          note: plan.note || '',
          source: 'auto',
          planId: plan.id,
          planDoneId: doneId,
          createdAt: Date.now(),
        },
        ...list,
      ];
    });
  },

  /** 删除某个 (planId,date) 自动生成的打卡。 */
  _removeAutoRecord(planId, dateStr) {
    this.updateRecords((list) =>
      list.filter(
        (r) => !(r.planId === planId && r.date === dateStr && r.source === 'auto')
      )
    );
  },

  updatePlan(fn) {
    const next = fn(this.getPlan());
    Store.set('fitness_plan', next);
    return next;
  },
  updateDone(fn) {
    const next = fn(this.getDone());
    Store.set('fitness_plan_done', next);
    return next;
  },
  updateRecords(fn) {
    const next = fn(this.getRecords());
    Store.set('fitness_records', next);
    return next;
  },

  /**
   * 核心联动：设置/取消某个训练计划在某天的完成。
   * done=true  → 写 plan_done + 自动生成打卡（幂等）
   * done=false → 删除 plan_done + 删除对应自动打卡
   */
  setPlanDone(planId, dateStr, done) {
    const plan = this.getPlan().find((p) => p.id === planId);
    if (!plan) return;
    const already = this.isDone(planId, dateStr);

    if (done && !already) {
      const doneId = 'fd_' + Utils.uid();
      this.updateDone((list) => [
        ...list,
        { id: doneId, planId, date: dateStr, createdAt: Date.now() },
      ]);
      this._ensureAutoRecord(plan, dateStr, doneId);
    } else if (!done && already) {
      this.updateDone((list) =>
        list.filter((d) => !(d.planId === planId && d.date === dateStr))
      );
      this._removeAutoRecord(planId, dateStr);
    }
  },

  /** 供首页调用：本周训练汇总。 */
  getWeeklyFitnessSummary() {
    const records = this.getRecords();
    const today = Utils.today();
    // 本周（周一为起点）
    const wd = Utils.weekdayOf(today); // 1-7
    const monday = Utils.addDays(today, -(wd - 1));
    const weekStart = monday;
    const weekEnd = Utils.addDays(monday, 6);
    const thisWeek = records.filter(
      (r) => r.date >= weekStart && r.date <= weekEnd
    );
    // 本月
    const thisMonth = records.filter((r) => r.date.slice(0, 7) === today.slice(0, 7));

    const weekDays = new Set(thisWeek.map((r) => r.date)).size;
    const monthDays = new Set(thisMonth.map((r) => r.date)).size;

    // 最近一次训练
    let last = null;
    const sorted = [...records].sort((a, b) => b.date.localeCompare(a.date));
    if (sorted[0]) {
      last = { date: sorted[0].date, parts: sorted[0].parts };
    }

    return { weekDays, monthDays, last, records: sorted };
  },
};

/* ---------- 视图状态 ---------- */
let fitnessFilter = '全部';

function renderFitness() {
  const main = document.getElementById('main');

  main.innerHTML = `
    <div class="page-head">
      <div class="page-title">健身打卡</div>
    </div>
    <div id="fitness-stats"></div>
    <div class="tabs" id="fitness-tabs">
      <span class="tab active" data-view="records">打卡记录</span>
      <span class="tab" data-view="week">训练计划</span>
    </div>
    <div id="fitness-body"></div>
  `;

  renderFitnessStats();
  bindFitnessStats();

  const tabs = main.querySelectorAll('#fitness-tabs .tab');
  const body = document.getElementById('fitness-body');

  const show = (view) => {
    tabs.forEach((t) =>
      t.classList.toggle('active', t.getAttribute('data-view') === view)
    );
    if (view === 'week') body.innerHTML = renderFitnessWeek();
    else body.innerHTML = renderFitnessRecords();
    bindFitnessBody(view);
  };

  tabs.forEach((t) => t.addEventListener('click', () => show(t.getAttribute('data-view'))));
  show('records');
}

/* ---------- 顶部统计（运动消耗卡路里圆环） ---------- */
function renderFitnessStats() {
  const today = Utils.today();
  // 计算今日运动卡路里（手记打卡 + 勾选完成自动生成的部分）
  const todayRecords = Fitness.getRecords().filter((r) => r.date === today);
  const todayCal = todayRecords.reduce((t, r) => t + (r.calories || 0), 0);
  // 今日运动目标（fitness_goal）
  const goal = Store.get('fitness_goal', {});
  const goalCal = goal.calories || 0;
  const over = goalCal > 0 && todayCal > goalCal;
  const pct = goalCal > 0 ? Math.min(100, (todayCal / goalCal) * 100) : 0;

  const calHtml = fitnessTodayBar();

  document.getElementById('fitness-stats').innerHTML = `
    <div class="card">
      <div class="card-title"><span>运动消耗卡路里</span><span class="sub">${Utils.dateTitle(today)}</span></div>
      <div style="display:flex;align-items:center;gap:24px;flex-wrap:wrap">
        ${
          goalCal > 0
            ? `
              <div class="diet-ring-wrap">
                ${Utils.ringSVG({ size: 150, thickness: 13, pct, over, color: over ? 'var(--green)' : 'var(--accent)' })}
                <div class="diet-ring-center">
                  <div class="diet-ring-num" style="${over ? 'color:var(--green)' : ''}">${todayCal}</div>
                  <div class="diet-ring-lbl">/ ${goalCal} kcal</div>
                </div>
              </div>
              ${
                over
                  ? `<div class="hint" style="color:var(--green);font-weight:600">已达成并超出目标 ${todayCal - goalCal} kcal 🎉</div>`
                  : `<div class="hint">达成目标圆环填满，超出会变绿</div>`
              }
              <div style="flex:1;min-width:180px">
                <div class="progress" style="max-width:280px">
                  <div style="width:${pct}%;background:${over ? 'var(--green)' : 'var(--accent)'}"></div>
                </div>
                <button class="btn small" id="fit-set-goal" style="margin-top:10px">调整今日目标</button>
              </div>
            `
            : `
              <div style="flex:1;min-width:180px">
                <div class="empty-hint" style="padding:6px 0">还没设置今日运动目标。<br>设定后圆环会显示今日消耗进度。</div>
                <button class="btn small primary" id="fit-set-goal" style="margin-top:10px">设置今日运动目标</button>
              </div>
            `
        }
      </div>
      ${calHtml}
    </div>`;
}

function bindFitnessStats() {
  const btn = document.getElementById('fit-set-goal');
  if (btn) btn.addEventListener('click', openFitnessGoalModal);
}

function openFitnessGoalModal() {
  const goal = Store.get('fitness_goal', {});
  const body = `
    <div class="field"><label>今日运动目标（kcal）</label>
      <input type="number" id="fit-goal" value="${goal.calories || ''}" min="0" placeholder="如 300"></div>
    <div class="hint">达成目标圆环填满；超出会变绿，表示完成得很棒。</div>`;
  Modal.open({
    title: '设置今日运动目标',
    body,
    confirmText: '保存',
    onConfirm() {
      const v = document.getElementById('fit-goal').value.trim();
      const calories = v === '' ? 0 : +v;
      if (v !== '' && (!calories || calories < 0)) { alert('请输入有效的卡路里'); return false; }
      Store.set('fitness_goal', { calories });
      renderFitness();
    },
  });
}

/* 本周 7 天打卡日历条（原统计的周概览） */
function fitnessTodayBar() {
  const today = Utils.today();
  const wd = Utils.weekdayOf(today);
  const monday = Utils.addDays(today, -(wd - 1));
  const recordDates = new Set(Fitness.getRecords().map((r) => r.date));
  let calHtml = `<div style="display:flex;gap:4px;margin-top:14px">`;
  for (let i = 0; i < 7; i++) {
    const d = Utils.addDays(monday, i);
    const trained = recordDates.has(d);
    const isToday = d === today;
    calHtml += `
      <div style="flex:1;text-align:center;border-radius:8px;padding:6px 0;
        background:${trained ? 'var(--green)' : (isToday ? 'var(--border)' : 'transparent')};
        ${trained ? 'color:#fff' : ''};font-size:12px">
        ${Utils.weekName(i + 1)}<br>${d.slice(8)}
      </div>`;
  }
  calHtml += `</div>`;
  return calHtml;
}

/* ================= 打卡记录视图 ================= */
function renderFitnessRecords() {
  const parts = Fitness.getParts();
  const filter = fitnessFilter;
  let records = Fitness.getRecords();
  // 按日期倒序，同日按创建时间倒序
  records = records.sort(
    (a, b) =>
      b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0)
  );

  let filterHtml = `
    <div style="margin-bottom:12px;display:flex;align-items:center;gap:8px;flex-wrap:wrap">
      <span style="font-size:13px;color:var(--text-dim)">部位筛选：</span>
      <span class="chip ${filter === '全部' ? 'selected' : ''}" data-filter="全部">全部</span>
      ${parts.map((p) => `<span class="chip ${filter === p ? 'selected' : ''}" data-filter="${p}">${p}</span>`).join('')}
      <button class="btn small" id="add-part">+ 新增部位</button>
      <button class="btn small primary" id="add-checkin" style="margin-left:auto">+ 记录训练</button>
    </div>`;

  let listHtml = '';
  if (records.length === 0) {
    listHtml = `<div class="empty-hint big">还没有打卡记录。<br>点击上方「+ 记录训练」开始记录，或切换到「训练计划」在日历上提前规划。</div>`;
  } else {
    listHtml = `<div class="list">`;
    records
      .filter((r) => filter === '全部' || r.parts.includes(filter))
      .forEach((r) => {
        listHtml += `
          <div class="row" data-id="${r.id}">
            <div class="row-main">
              <div class="row-title">${r.parts.join(' + ')}</div>
              <div class="row-sub">${r.date}${r.startTime ? ' ' + r.startTime : ''} · ${r.duration}分钟 · ${r.intensity}${r.source === 'auto' ? ' · <em style="color:var(--green)">由计划自动生成</em>' : ''}${r.note ? ' · ' + r.note : ''}</div>
            </div>
            <div class="row-actions">
              <button class="btn ghost small" data-act="edit">编辑</button>
              <button class="btn ghost small" data-act="del">删除</button>
            </div>
          </div>`;
      });
    listHtml += `</div>`;
  }

  return filterHtml + `<div class="card">${listHtml}</div>`;
}

function bindFitnessBody(view) {
  const body = document.getElementById('fitness-body');
  if (view === 'records') {
    // 部位筛选
    body.querySelectorAll('[data-filter]').forEach((el) => {
      el.addEventListener('click', () => {
        fitnessFilter = el.getAttribute('data-filter');
        renderFitness();
      });
    });
    // 新增部位
    const addPart = document.getElementById('add-part');
    if (addPart) addPart.addEventListener('click', addPartPrompt);

    // 新增打卡（顶部按钮，不用右下角 FAB）
    const addCheckin = document.getElementById('add-checkin');
    if (addCheckin) addCheckin.addEventListener('click', () => openRecordModal(null));

    // 编辑/删除
    body.querySelectorAll('[data-act="edit"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const id = e.target.closest('.row').getAttribute('data-id');
        const rec = Fitness.getRecords().find((r) => r.id === id);
        if (rec) openRecordModal(rec);
      });
    });
    body.querySelectorAll('[data-act="del"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const id = e.target.closest('.row').getAttribute('data-id');
        const rec = Fitness.getRecords().find((r) => r.id === id);
        if (rec) deleteRecord(rec);
      });
    });
  } else {
    // 健身月历视图
    body.querySelector('button[data-act="cal-prev"]').addEventListener('click', () => {
      fitCalMonth--;
      if (fitCalMonth < 0) { fitCalMonth = 11; fitCalYear--; }
      renderFitness();
    });
    body.querySelector('button[data-act="cal-next"]').addEventListener('click', () => {
      fitCalMonth++;
      if (fitCalMonth > 11) { fitCalMonth = 0; fitCalYear++; }
      renderFitness();
    });
    body.querySelector('button[data-act="cal-today"]').addEventListener('click', () => {
      const n = new Date();
      fitCalYear = n.getFullYear();
      fitCalMonth = n.getMonth();
      renderFitness();
    });
    // 点击某天 → 打开该天的新增计划弹窗
    body.querySelectorAll('.cal-cell').forEach((cell) => {
      cell.addEventListener('click', () => {
        openPlanModal(null, cell.getAttribute('data-date'));
      });
    });
    // 下方列出本月计划，便于编辑/删除
    body.querySelectorAll('[data-act="edit-plan"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const id = e.target.closest('.row').getAttribute('data-planid');
        const plan = Fitness.getPlan().find((p) => p.id === id);
        if (plan) openPlanModal(plan);
      });
    });
    body.querySelectorAll('[data-act="del-plan"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const id = e.target.closest('.row').getAttribute('data-planid');
        const plan = Fitness.getPlan().find((p) => p.id === id);
        if (plan) deletePlan(plan);
      });
    });
  }
}

function addPartPrompt() {
  const parts = Fitness.getParts();
  Modal.open({
    title: '新增部位标签',
    body: `<div class="field"><label>部位名称</label><input type="text" id="new-part" placeholder="如 上肢"></div>
           <div class="hint">已存在：${parts.join(' / ') || '（无）'}</div>`,
    confirmText: '添加',
    onConfirm() {
      const name = document.getElementById('new-part').value.trim();
      if (!name) { alert('请输入部位名称'); return false; }
      if (parts.includes(name)) { alert('该部位已存在'); return false; }
      Store.set('fitness_parts', [...parts, name]);
      renderFitness();
    },
  });
}

function deleteRecord(rec) {
  Modal.confirm({
    title: '删除打卡记录',
    message: `确定删除 ${rec.date} 的「${rec.parts.join(' + ')}」打卡吗？`,
    onOk: () => {
      Fitness.updateRecords((list) => list.filter((r) => r.id !== rec.id));
      renderFitness();
    },
  });
}

function openRecordModal(rec) {
  const isEdit = !!rec;
  const parts = Fitness.getParts();
  const checked = rec ? rec.parts : [];

  const partsHtml = `
    <div class="field">
      <label>训练部位（可多选）</label>
      <div class="chip-group" id="rec-parts">
        ${parts.map((p) => `<span class="chip ${checked.includes(p) ? 'selected' : ''}" data-part="${p}">${p}</span>`).join('')}
      </div>
    </div>`;

  const body = `
    <div class="field"><label>日期</label><input type="date" id="rec-date" value="${rec ? rec.date : Utils.today()}"></div>
    <div class="field-row">
      <div class="field"><label>开始时间</label><input type="time" id="rec-start" value="${rec ? rec.startTime : ''}"></div>
      <div class="field"><label>时长（分钟）</label><input type="number" id="rec-duration" value="${rec ? rec.duration : 60}" min="1"></div>
    </div>
    ${partsHtml}
    <div class="field">
      <label>强度</label>
      <div class="radio-group">
        ${['轻松', '适中', '力竭'].map((l) => `<span class="chip ${rec && rec.intensity === l ? 'selected' : (l === '适中' && !rec ? 'selected' : '')}" data-intensity="${l}">${l}</span>`).join('')}
      </div>
    </div>
    <div class="field"><label>备注</label><input type="text" id="rec-note" value="${rec ? rec.note : ''}"></div>
  `;

  Modal.open({
    title: isEdit ? '编辑打卡' : '新增打卡',
    body,
    confirmText: '保存',
    onConfirm() {
      const date = document.getElementById('rec-date').value;
      const selParts = selectedChips('rec-parts');
      if (selParts.length === 0) { alert('请至少选择一个部位'); return false; }
      const data = {
        date,
        startTime: document.getElementById('rec-start').value || '',
        parts: selParts,
        duration: +document.getElementById('rec-duration').value || 60,
        intensity: selectedRadio('rec-intensity') || '适中',
        note: document.getElementById('rec-note').value.trim(),
      };
      if (isEdit) {
        data.id = rec.id;
        if (rec.source === 'auto' && rec.planId) data.planId = rec.planId;
        data.source = rec.source || 'manual';
        Fitness.updateRecords((list) => list.map((r) => (r.id === rec.id ? data : r)));
      } else {
        data.id = 'f_' + Utils.uid();
        data.source = 'manual';
        data.createdAt = Date.now();
        Fitness.updateRecords((list) => [data, ...list]);
      }
      renderFitness();
    },
  });

  // 部位多选切换
  Modal.box.querySelectorAll('#rec-parts .chip').forEach((el) => {
    el.addEventListener('click', () => el.classList.toggle('selected'));
  });
  // 强度单选逻辑（通过 data-intensity 分组）
  Modal.box.querySelectorAll('[data-intensity]').forEach((el) => {
    el.addEventListener('click', () => {
      Modal.box.querySelectorAll('[data-intensity]').forEach((x) => x.classList.remove('selected'));
      el.classList.add('selected');
    });
  });
}

// 读取 .chip-group#id 内选中项
function selectedChips(groupId) {
  return Array.from(Modal.box.querySelectorAll('#' + groupId + ' .chip.selected')).map(
    (el) => el.getAttribute('data-part')
  );
}
// 读取强度选中
function selectedRadio(group) {
  const el = Modal.box.querySelector('[data-intensity].selected');
  return el ? el.getAttribute('data-intensity') : null;
}

/* ================= 健身月历视图 ================= */
let fitCalYear = 0; // 健身月历当前年
let fitCalMonth = 0; // 健身月历当前月（0-11）

function renderFitnessWeek() {
  const today = Utils.today();
  if (fitCalYear === 0 || fitCalMonth === 0) {
    const now = new Date();
    fitCalYear = now.getFullYear();
    fitCalMonth = now.getMonth();
  }
  const firstOfMonth = `${fitCalYear}-${String(fitCalMonth + 1).padStart(2, '0')}-01`;
  const leading = Utils.weekdayOf(firstOfMonth) - 1; // 周一为第一天
  const gridStart = Utils.addDays(firstOfMonth, -leading);

  // 按日期聚合计划
  const byDate = {};
  Fitness.getPlan().forEach((p) => {
    (byDate[p.date] = byDate[p.date] || []).push(p);
  });

  let html = `
    <div class="card">
      <div class="card-title" style="justify-content:space-between">
        <span style="font-size:16px;font-weight:700">${fitCalYear}年${fitCalMonth + 1}月 · 训练计划</span>
        <span class="date-nav">
          <button class="btn small" data-act="cal-prev">← 上一月</button>
          <button class="btn small" data-act="cal-today" style="min-width:70px">回今天</button>
          <button class="btn small" data-act="cal-next">下一月 →</button>
        </span>
      </div>
      <div class="hint">点击某天即可添加那天的训练计划，计划会自动出现在对应日期的「今日日程」里。</div>
    </div>
    <div class="cal-grid">
      <div class="cal-head"></div>`;
  Utils.weekNames().forEach((name) => {
    html += `<div class="cal-head">${name}</div>`;
  });
  for (let i = 0; i < 42; i++) {
    const d = Utils.addDays(gridStart, i);
    const dNum = +d.slice(8);
    const inMonth = d.slice(0, 7) === `${fitCalYear}-${String(fitCalMonth + 1).padStart(2, '0')}`;
    const isToday = d === today;
    const dayPlans = byDate[d] || [];
    // 彩色小条：有训练计划的日子显示绿条
    let bars = '';
    if (dayPlans.length) {
      bars = `<span class="cal-bar workout" title="${dayPlans.map((p) => (p.startTime || '') + ' ' + p.parts.join('+')).join('\n')}"></span>`;
      if (dayPlans.length > 1) bars += `<span class="cal-more">+${dayPlans.length - 1}</span>`;
    }
    html += `
      <div class="cal-cell ${inMonth ? '' : 'dim'} ${isToday ? 'today' : ''}" data-date="${d}">
        <div class="cal-date">${dNum}</div>
        <div class="cal-bars">${bars}</div>
      </div>`;
  }
  html += `</div>`;

  // 下方列出本月已有的训练计划，便于编辑/删除
  const monthKey = `${fitCalYear}-${String(fitCalMonth + 1).padStart(2, '0')}`;
  const monthPlans = Fitness.getPlan()
    .filter((p) => p.date && p.date.slice(0, 7) === monthKey)
    .sort((a, b) => a.date.localeCompare(b.date) || (a.startTime || '').localeCompare(b.startTime || ''));

  html += `<div class="card"><div class="card-title"><span>本月训练计划</span></div>`;
  if (monthPlans.length === 0) {
    html += `<div class="empty-hint">本月还没有训练计划。<br>在上方日历里点击某天，即可添加那天的训练。</div>`;
  } else {
    html += `<div class="list">`;
    monthPlans.forEach((p) => {
      html += `
        <div class="row" data-planid="${p.id}">
          <div class="row-main">
            <div class="row-title">${p.date} · ${p.parts.join(' + ')}</div>
            <div class="row-sub">${p.startTime ? p.startTime + (p.endTime ? ' - ' + p.endTime : '') : ''} · 约${Fitness.planDuration(p)}分钟${p.note ? ' · ' + p.note : ''}</div>
          </div>
          <div class="row-actions">
            <button class="btn ghost small" data-act="edit-plan">编辑</button>
            <button class="btn ghost small" data-act="del-plan">删除</button>
          </div>
        </div>`;
    });
    html += `</div>`;
  }
  html += `</div>`;
  return html;
}

function openPlanModal(plan, dateStr) {
  const isEdit = !!plan;
  const parts = Fitness.getParts();
  const date = plan ? plan.date : (dateStr || Utils.today());
  const checked = plan ? plan.parts : [];

  const body = `
    <div class="field">
      <label>训练日期</label>
      <input type="date" id="plan-date" value="${date}">
    </div>
    <div class="field-row">
      <div class="field"><label>开始时间</label><input type="time" id="plan-start" value="${plan ? plan.startTime : '18:00'}"></div>
      <div class="field"><label>结束时间</label><input type="time" id="plan-end" value="${plan ? plan.endTime : ''}"></div>
    </div>
    <div class="field">
      <label>训练部位</label>
      <div class="chip-group" id="plan-parts">
        ${parts.map((p) => `<span class="chip ${checked.includes(p) ? 'selected' : ''}" data-planpart="${p}">${p}</span>`).join('')}
      </div>
    </div>
    <div class="field"><label>备注</label><input type="text" id="plan-note" value="${plan ? plan.note : ''}"></div>
  `;

  Modal.open({
    title: isEdit ? '编辑训练计划' : '新增训练计划',
    body,
    confirmText: '保存',
    onConfirm() {
      const selParts = selectedPlanParts();
      if (selParts.length === 0) { alert('请至少选择一个部位'); return false; }
      const data = {
        date: document.getElementById('plan-date').value,
        startTime: document.getElementById('plan-start').value || '18:00',
        endTime: document.getElementById('plan-end').value || '',
        parts: selParts,
        note: document.getElementById('plan-note').value.trim(),
      };
      if (isEdit) {
        data.id = plan.id;
        Fitness.updatePlan((list) => list.map((p) => (p.id === plan.id ? data : p)));
      } else {
        data.id = 'fp_' + Utils.uid();
        Fitness.updatePlan((list) => [...list, data]);
      }
      renderFitness();
    },
  });

  // 部位多选
  Modal.box.querySelectorAll('#plan-parts .chip').forEach((el) => {
    el.addEventListener('click', () => el.classList.toggle('selected'));
  });

  if (isEdit) {
    const delBtn = document.createElement('button');
    delBtn.className = 'btn danger';
    delBtn.textContent = '删除';
    Modal.box.querySelector('.modal-foot').insertBefore(delBtn, Modal.box.querySelector('.modal-foot').firstChild);
    delBtn.addEventListener('click', () => {
      Modal.hide();
      deletePlan(plan);
    });
  }
}

function selectedPlanParts() {
  return Array.from(Modal.box.querySelectorAll('#plan-parts .chip.selected')).map(
    (el) => el.getAttribute('data-planpart')
  );
}

function deletePlan(plan) {
  Modal.confirm({
    title: '删除训练计划',
    message: `确定删除 ${plan.date} 的「${plan.parts.join(' + ')}」训练计划吗？已完成的打卡记录会保留。`,
    onOk: () => {
      Fitness.updatePlan((list) => list.filter((p) => p.id !== plan.id));
      renderFitness();
    },
  });
}