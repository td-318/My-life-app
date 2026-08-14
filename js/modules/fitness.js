/* ===== 健身模块 =====
 * - 训练计划 fitness_plan：{ id, date(YYYY-MM-DD), startTime, endTime, parts[], note }
 * - 训练计划完成记录 fitness_plan_done：{ id, planId, date, createdAt }
 * - 打卡记录 fitness_records：
 *     { id, date, startTime, parts[], duration, intensity('轻松'|'适中'|'力竭'), note, source('manual'|'auto'), planId?, planDoneId?, createdAt }
 * - 部位标签 fitness_parts：string[]
 * - 每日运动目标 fitness_goals：{ 'YYYY-MM-DD': number }（每日期可独立设置）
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

  /** 某一天的总消耗卡路里（该日所有打卡记录 calories 之和）。 */
  getDayCalories(dateStr) {
    return this.getRecords()
      .filter((r) => r.date === dateStr)
      .reduce((t, r) => t + (r.calories || 0), 0);
  },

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
let fitnessActiveView = 'records'; // 记住当前活跃的 tab
let fitRingDate = ''; // 卡路里圆环当前显示的日期，空=今天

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
      <span class="tab" data-view="trend">运动趋势</span>
    </div>
    <div id="fitness-body"></div>
  `;

  renderFitnessStats();
  bindFitnessStats();

  const tabs = main.querySelectorAll('#fitness-tabs .tab');
  const body = document.getElementById('fitness-body');

  const show = (view) => {
    fitnessActiveView = view;
    tabs.forEach((t) =>
      t.classList.toggle('active', t.getAttribute('data-view') === view)
    );
    if (view === 'week') body.innerHTML = renderFitnessWeek();
    else if (view === 'trend') body.innerHTML = renderFitnessTrend();
    else body.innerHTML = renderFitnessRecords();
    bindFitnessBody(view);
  };

  tabs.forEach((t) => t.addEventListener('click', () => show(t.getAttribute('data-view'))));
  show(fitnessActiveView);
}

/* ---------- 顶部统计（运动消耗卡路里圆环，可滚动日期） ---------- */
function renderFitnessStats() {
  const today = Utils.today();
  if (!fitRingDate) fitRingDate = today;
  const dayRecords = Fitness.getRecords().filter((r) => r.date === fitRingDate);
  const dayCal = dayRecords.reduce((t, r) => t + (r.calories || 0), 0);
  // 每日目标（fitness_goals: 按日期存储）
  const goals = Store.get('fitness_goals', {});
  const goalCal = goals[fitRingDate] || 0;
  const over = goalCal > 0 && dayCal > goalCal;
  const pct = goalCal > 0 ? Math.min(100, (dayCal / goalCal) * 100) : 0;

  const calHtml = fitnessTodayBar(today);

  document.getElementById('fitness-stats').innerHTML = `
    <div class="card">
      <div class="card-title"><span>运动消耗卡路里</span><span class="sub">${Utils.dateTitle(fitRingDate)}</span></div>
      <div style="display:flex;align-items:center;gap:24px;flex-wrap:wrap">
        ${
          goalCal > 0
            ? `
              <div class="diet-ring-wrap">
                ${Utils.ringSVG({ size: 150, thickness: 13, pct, over, color: over ? 'var(--green)' : 'var(--accent)' })}
                <div class="diet-ring-center">
                  <div class="diet-ring-num" style="${over ? 'color:var(--green)' : ''}">${dayCal}</div>
                  <div class="diet-ring-lbl">/ ${goalCal} kcal</div>
                </div>
              </div>
              ${
                over
                  ? `<div class="hint" style="color:var(--green);font-weight:600">已达成并超出目标 ${dayCal - goalCal} kcal 🎉</div>`
                  : `<div class="hint">${fitRingDate === today ? '达成目标圆环填满，超出会变绿' : ''}</div>`
              }
              <div style="flex:1;min-width:180px">
                <div class="progress" style="max-width:280px">
                  <div style="width:${pct}%;background:${over ? 'var(--green)' : 'var(--accent)'}"></div>
                </div>
                <button class="btn small" id="fit-set-goal" style="margin-top:10px">调整该日目标</button>
              </div>
            `
            : `
              <div style="flex:1;min-width:180px">
                <div class="empty-hint" style="padding:6px 0">${Utils.dateTitle(fitRingDate)} 还没设置运动目标。<br>设定后圆环会显示该日消耗进度。</div>
                <button class="btn small primary" id="fit-set-goal" style="margin-top:10px">设置该日目标</button>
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
  // 点击日期卡跳转，刷新整个模块（保持当前 tab）
  document.querySelectorAll('[data-fit-day]').forEach((el) => {
    el.addEventListener('click', () => {
      fitRingDate = el.getAttribute('data-fit-day');
      renderFitness();
    });
  });
}

function openFitnessGoalModal() {
  if (!fitRingDate) fitRingDate = Utils.today();
  const goals = Store.get('fitness_goals', {});
  const currentGoal = goals[fitRingDate] || 0;
  const body = `
    <div class="field"><label>${Utils.dateTitle(fitRingDate)} 运动目标（kcal）</label>
      <input type="number" id="fit-goal" value="${currentGoal || ''}" min="0" placeholder="如 300"></div>
    <div class="hint">设定后该日圆环会显示消耗进度，达成填满，超出变绿。留空或0=不设目标。</div>`;
  Modal.open({
    title: '设置运动目标',
    body,
    confirmText: '保存',
    onConfirm() {
      const v = document.getElementById('fit-goal').value.trim();
      const calories = v === '' ? 0 : +v;
      if (v !== '' && (!calories || calories < 0)) { alert('请输入有效的卡路里'); return false; }
      const g = Store.get('fitness_goals', {});
      if (calories > 0) g[fitRingDate] = calories;
      else delete g[fitRingDate];
      Store.set('fitness_goals', g);
      renderFitness();
    },
  });
}

/* 本周 7 天打卡日历条（可点击切换，圆环随之变化） */
function fitnessTodayBar(today) {
  const wd = Utils.weekdayOf(today);
  const monday = Utils.addDays(today, -(wd - 1));
  const recordDates = new Set(Fitness.getRecords().map((r) => r.date));
  let calHtml = `<div style="display:flex;gap:4px;margin-top:14px;cursor:pointer">`;
  for (let i = 0; i < 7; i++) {
    const d = Utils.addDays(monday, i);
    const trained = recordDates.has(d);
    const isSelected = d === fitRingDate;
    const isToday = d === today;
    calHtml += `
      <div data-fit-day="${d}" style="flex:1;text-align:center;border-radius:8px;padding:6px 0;
        background:${isSelected ? 'var(--accent)' : (trained ? 'var(--green)' : (isToday ? 'var(--border)' : 'transparent'))};
        color:${isSelected ? 'var(--on-accent)' : (trained ? 'var(--fit-trained-text)' : 'inherit')};font-size:12px">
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
  // 只显示选中日期（fitRingDate）的记录
  const selectedDate = fitRingDate || Utils.today();
  let records = Fitness.getRecords().filter((r) => r.date === selectedDate);
  // 按创建时间倒序
  records = records.sort(
    (a, b) =>
      b.date.localeCompare(a.date) || (b.createdAt || 0) - (a.createdAt || 0)
  );

  let filterHtml = `
    <div style="margin-bottom:12px;display:flex;align-items:center;gap:14px">
      <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;flex:1;min-width:0">
        <span style="font-size:13px;color:var(--text-dim)">部位筛选：</span>
        <span class="chip ${filter === '全部' ? 'selected' : ''}" data-filter="全部">全部</span>
        ${parts.map((p) => `<span class="chip ${filter === p ? 'selected' : ''}" data-filter="${p}">${p}</span>`).join('')}
      </div>
      <div style="display:flex;gap:8px;flex-shrink:0">
        <button class="btn small" id="add-part">+ 新增部位</button>
        <button class="btn small primary" id="add-checkin">+ 记录训练</button>
      </div>
    </div>`;

  let listHtml = '';
  if (records.length === 0) {
    listHtml = `<div class="empty-hint big">${Utils.dateTitle(selectedDate)} 还没有打卡记录。<br>点击上方「+ 记录训练」开始记录，或切换到「训练计划」在日历上提前规划。</div>`;
  } else {
    listHtml = `<div class="list">`;
    records
      .filter((r) => filter === '全部' || r.parts.includes(filter))
      .forEach((r) => {
        listHtml += `
          <div class="row" data-id="${r.id}">
            <div class="row-main">
              <div class="row-title">${r.exerciseName || r.parts.join(' + ')}</div>
              <div class="row-sub">${r.date}${r.startTime ? ' ' + r.startTime : ''} · ${r.duration}分钟 · ${r.calories ? r.calories + 'kcal' : ''}${r.intensity ? ' · ' + r.intensity : ''}${r.source === 'auto' ? ' · <em style="color:var(--green)">由计划自动生成</em>' : ''}${r.note ? ' · ' + r.note : ''}</div>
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
  if (!body) return;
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
    if (addCheckin) addCheckin.addEventListener('click', () => openFitnessRecordModal(null));

    // 编辑/删除
    body.querySelectorAll('[data-act="edit"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const id = e.target.closest('.row').getAttribute('data-id');
        const rec = Fitness.getRecords().find((r) => r.id === id);
        if (rec) openFitnessRecordModal(rec);
      });
    });
    body.querySelectorAll('[data-act="del"]').forEach((btn) => {
      btn.addEventListener('click', (e) => {
        const id = e.target.closest('.row').getAttribute('data-id');
        const rec = Fitness.getRecords().find((r) => r.id === id);
        if (rec) deleteFitnessRecord(rec);
      });
    });
  } else if (view === 'trend') {
    bindFitnessTrend();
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

function deleteFitnessRecord(rec) {
  Modal.confirm({
    title: '删除打卡记录',
    message: `确定删除 ${rec.date} 的「${rec.parts.join(' + ')}」打卡吗？`,
    onOk: () => {
      Fitness.updateRecords((list) => list.filter((r) => r.id !== rec.id));
      renderFitness();
    },
  });
}

function openFitnessRecordModal(rec) {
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
    <div class="field"><label>日期</label><input type="date" id="rec-date" value="${rec ? rec.date : (fitRingDate || Utils.today())}"></div>
    <div class="field-row">
      <div class="field"><label>开始时间</label><input type="time" id="rec-start" value="${rec ? rec.startTime : ''}"></div>
      <div class="field"><label>时长（分钟）</label><input type="number" id="rec-duration" value="${rec ? rec.duration : 60}" min="1"></div>
    </div>
    <div class="field"><label>运动名称</label><input type="text" id="rec-exercise" value="${rec ? rec.exerciseName || '' : ''}" placeholder="如 卧推、跑步"></div>
    ${partsHtml}
    <div class="field-row">
      <div class="field"><label>消耗卡路里</label><input type="number" id="rec-calories" value="${rec ? rec.calories || '' : ''}" min="0" placeholder="如 300"></div>
      <div class="field">
        <label>强度</label>
        <div class="radio-group">
          ${['轻松', '适中', '力竭'].map((l) => `<span class="chip ${rec && rec.intensity === l ? 'selected' : (l === '适中' && !rec ? 'selected' : '')}" data-intensity="${l}">${l}</span>`).join('')}
        </div>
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
        exerciseName: document.getElementById('rec-exercise').value.trim() || '',
        parts: selParts,
        duration: +document.getElementById('rec-duration').value || 60,
        calories: +document.getElementById('rec-calories').value || 0,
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

/* ================= 运动趋势视图 ================= */
let fitTrendView = 'monthly'; // 'monthly' | 'yearly'
let fitTrendOffset = 0; // 月视图:0=当前月; 年视图:0=今年

function renderFitnessTrend() {
  const today = Utils.today();
  const records = Fitness.getRecords();
  let html = '';

  if (fitTrendView === 'monthly') {
    // 月视图：按天显示该月每日消耗
    const currentMonth = new Date();
    currentMonth.setMonth(currentMonth.getMonth() + fitTrendOffset);
    const year = currentMonth.getFullYear();
    const month = currentMonth.getMonth() + 1;
    const monthKey = `${year}-${String(month).padStart(2, '0')}`;
    const daysInMonth = new Date(year, month, 0).getDate();
    const data = [];
    for (let d = 1; d <= daysInMonth; d++) {
      const dateStr = `${monthKey}-${String(d).padStart(2, '0')}`;
      const dayCal = records.filter((r) => r.date === dateStr).reduce((t, r) => t + (r.calories || 0), 0);
      data.push({ date: dateStr, cal: dayCal });
    }
    const maxCal = Math.max(...data.map((d) => d.cal), 1);
    html = `
      <div class="card">
        <div class="card-title" style="justify-content:space-between">
          <span style="font-size:16px;font-weight:700">${year}年${month}月</span>
          <span class="date-nav">
            <button class="btn small" data-act="trend-prev">← 上月</button>
            <button class="btn small" data-act="trend-today">本月</button>
            <button class="btn small" data-act="trend-next">下月 →</button>
          </span>
        </div>
      </div>`;
    html += renderFitTrendChart(data, maxCal, `${year}年${month}月每日消耗`, 'daily');
  } else {
    // 年视图：按月份显示全年各月总消耗对比
    const currentYear = new Date().getFullYear() + fitTrendOffset;
    const data = [];
    for (let m = 1; m <= 12; m++) {
      const monthKey = `${currentYear}-${String(m).padStart(2, '0')}`;
      const monthCal = records
        .filter((r) => r.date && r.date.slice(0, 7) === monthKey)
        .reduce((t, r) => t + (r.calories || 0), 0);
      data.push({ date: monthKey, cal: monthCal });
    }
    const maxCal = Math.max(...data.map((d) => d.cal), 1);
    html = `
      <div class="card">
        <div class="card-title" style="justify-content:space-between">
          <span style="font-size:16px;font-weight:700">${currentYear}年</span>
          <span class="date-nav">
            <button class="btn small" data-act="trend-prev">← 上年</button>
            <button class="btn small" data-act="trend-today">今年</button>
            <button class="btn small" data-act="trend-next">下年 →</button>
          </span>
        </div>
      </div>`;
    html += renderFitTrendChart(data, maxCal, `${currentYear}年各月总消耗对比`, 'monthly');
  }

  return `
    <div style="margin-bottom:12px;display:flex;gap:8px;align-items:center">
      <span class="chip ${fitTrendView === 'monthly' ? 'selected' : ''}" data-act="trend-monthly">每日</span>
      <span class="chip ${fitTrendView === 'yearly' ? 'selected' : ''}" data-act="trend-yearly">每月</span>
    </div>
    ${html}`;
}

function renderFitTrendChart(data, maxCal, title, granularity) {
  if (data.length === 0) return `<div class="card"><div class="empty-hint">暂无运动数据</div></div>`;
  const goals = Store.get('fitness_goals', {});
  const w = 700, h = 240, pad = { top: 40, right: 20, bottom: 40, left: 50 };
  const chartW = w - pad.left - pad.right;
  const chartH = h - pad.top - pad.bottom;
  const stepX = chartW / Math.max(data.length - 1, 1);
  const points = data.map((d, i) => ({
    x: pad.left + i * stepX,
    y: pad.top + chartH - (d.cal / maxCal) * chartH,
    cal: d.cal,
    date: d.date,
    goal: goals[d.date] || 0,
  }));

  // 折线路径
  const lineD = points.map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x},${p.y}`).join(' ');
  // 面积填充
  const areaD = `M${points[0].x},${pad.top + chartH} ${points.map((p) => `L${p.x},${p.y}`).join(' ')} L${points[points.length - 1].x},${pad.top + chartH} Z`;

  // Y轴刻度（5等分）
  let yTicks = '';
  for (let i = 0; i <= 4; i++) {
    const val = Math.round((maxCal / 4) * i);
    const y = pad.top + chartH - (val / maxCal) * chartH;
    yTicks += `<text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" font-size="11" fill="var(--text-dim)">${val}</text>`;
    yTicks += `<line x1="${pad.left}" y1="${y}" x2="${w - pad.right}" y2="${y}" stroke="var(--border)" stroke-width="1" stroke-dasharray="3,3"/>`;
  }

  // X轴标签（每隔一定数量显示一个）
  let xLabels = '';
  const labelStep = granularity === 'monthly' ? 1 : Math.max(1, Math.floor(data.length / 8));
  points.forEach((p, i) => {
    if (i % labelStep === 0 || i === points.length - 1) {
      let label;
      if (granularity === 'monthly') {
        const m = +p.date.slice(5, 7);
        label = m + '月';
      } else {
        label = String(+p.date.slice(8)); // 日
      }
      xLabels += `<text x="${p.x}" y="${pad.top + chartH + 18}" text-anchor="${i === 0 ? 'start' : (i === points.length - 1 ? 'end' : 'middle')}" font-size="10" fill="var(--text-dim)">${label}</text>`;
    }
  });

  // 圆点 + hover tooltip（去掉数值标签，改用 SVG title 和 tooltip 框）
  let dots = '';
  points.forEach((p) => {
    if (p.cal > 0) {
      // 月视图：显示月份名；日视图：显示日期
      let dateLabel = granularity === 'monthly' ? `${+p.date.slice(5,7)}月` : p.date;
      dots += `<g class="trend-point">
        <circle cx="${p.x}" cy="${p.y}" r="4" fill="var(--green)" stroke="var(--panel)" stroke-width="2" style="cursor:pointer"/>
        <rect x="${p.x - 60}" y="${p.y - 34}" width="120" height="28" rx="6" fill="var(--panel)" stroke="var(--border)" stroke-width="1" style="opacity:0;pointer-events:none;box-shadow:var(--shadow)" class="tip-bg"/>
        <text x="${p.x}" y="${p.y - 16}" text-anchor="middle" font-size="12" fill="var(--text)" font-weight="600" style="opacity:0;pointer-events:none" class="tip-text">${dateLabel} ${p.cal} kcal</text>
        <title>${dateLabel} ${p.cal} kcal</title>
      </g>`;
    }
  });

  // 目标虚线（如果有目标的日子占比 > 20% 才画）
  let goalLine = '';
  const goalPoints = points.filter((p) => p.goal > 0);
  if (goalPoints.length > data.length * 0.2) {
    goalPoints.forEach((p) => {
      const goalY = pad.top + chartH - (p.goal / maxCal) * chartH;
      goalLine += `<circle cx="${p.x}" cy="${goalY}" r="2" fill="var(--amber)" stroke="none" opacity=".5"/>`;
    });
  }

  return `
    <div class="card">
      <div class="card-title"><span>${title}</span></div>
      <div style="overflow-x:auto;padding:6px 0">
        <svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" style="min-width:${w}px">
          <path d="${areaD}" fill="var(--green-soft)" opacity=".4"/>
          <path d="${lineD}" fill="none" stroke="var(--green)" stroke-width="2" stroke-linejoin="round"/>
          ${goalLine}
          ${yTicks}
          ${xLabels}
          ${dots}
        </svg>
      </div>
      <div class="sub" style="margin-top:6px">总消耗：${data.reduce((t, d) => t + d.cal, 0)} kcal</div>
    </div>`;
}

function bindFitnessTrend() {
  const body = document.getElementById('fitness-body');
  if (!body) return;
  // 视图切换
  body.querySelectorAll('[data-act="trend-monthly"], [data-act="trend-yearly"]').forEach((el) => {
    el.addEventListener('click', () => {
      fitTrendView = el.getAttribute('data-act') === 'trend-yearly' ? 'yearly' : 'monthly';
      renderFitness();
    });
  });
  // 月/年视图翻页
  body.querySelectorAll('[data-act="trend-prev"]').forEach((btn) => {
    btn.addEventListener('click', () => { fitTrendOffset--; renderFitness(); });
  });
  body.querySelectorAll('[data-act="trend-next"]').forEach((btn) => {
    btn.addEventListener('click', () => { fitTrendOffset++; renderFitness(); });
  });
  body.querySelectorAll('[data-act="trend-today"]').forEach((btn) => {
    btn.addEventListener('click', () => { fitTrendOffset = 0; renderFitness(); });
  });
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

  // 按日期聚合计划 + 打卡记录
  const byDate = {};
  Fitness.getPlan().forEach((p) => {
    (byDate[p.date] = byDate[p.date] || []).push({ type: 'plan', label: p.parts.join('+'), time: p.startTime || '' });
  });
  Fitness.getRecords().forEach((r) => {
    if (r.date && (r.exerciseName || r.parts.length)) {
      (byDate[r.date] = byDate[r.date] || []).push({ type: 'record', label: r.exerciseName || r.parts.join('+'), time: r.startTime || '' });
    }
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
    // 训练计划显示：计划+打卡记录，最多2条，超出显示 +N 更多
    let bars = '';
    if (dayPlans.length) {
      const shown = dayPlans.slice(0, 2);
      shown.forEach((item) => {
        const cls = item.type === 'plan' ? 'fit-label' : 'fit-label rec';
        bars += `<div class="cal-bar ${cls}" title="${item.time} ${item.label}">${item.label}${item.time ? ' ' + item.time : ''}</div>`;
      });
      if (dayPlans.length > 2) bars += `<span class="cal-more">+${dayPlans.length - 2} 更多</span>`;
    }
    html += `
      <div class="cal-cell ${inMonth ? '' : 'dim'} ${isToday ? 'today' : ''}" data-date="${d}">
        <div class="cal-date">${dNum}</div>
        <div class="cal-bars">${bars}</div>
      </div>`;
  }
  html += `</div>`;

  // 下方列出本月已有的训练计划 + 打卡记录，便于查看
  const monthKey = `${fitCalYear}-${String(fitCalMonth + 1).padStart(2, '0')}`;
  const monthItems = [];
  Fitness.getPlan()
    .filter((p) => p.date && p.date.slice(0, 7) === monthKey)
    .forEach((p) => {
      monthItems.push({ type: 'plan', id: p.id, date: p.date, title: p.parts.join(' + '), sub: (p.startTime ? p.startTime + (p.endTime ? ' - ' + p.endTime : '') : '') + ' · 约' + Fitness.planDuration(p) + '分钟' + (p.note ? ' · ' + p.note : ''), plan: p });
    });
  Fitness.getRecords()
    .filter((r) => r.date && r.date.slice(0, 7) === monthKey && (r.exerciseName || r.parts.length))
    .forEach((r) => {
      monthItems.push({ type: 'record', id: r.id, date: r.date, title: r.exerciseName || r.parts.join(' + '), sub: r.duration + '分钟' + (r.calories ? ' · ' + r.calories + 'kcal' : '') + (r.note ? ' · ' + r.note : ''), plan: null });
    });
  monthItems.sort((a, b) => a.date.localeCompare(b.date) || a.title.localeCompare(b.title));

  html += `<div class="card"><div class="card-title"><span>本月训练计划与记录</span></div>`;
  if (monthItems.length === 0) {
    html += `<div class="empty-hint">本月还没有训练。<br>在上方日历里点击某天添加计划，或在打卡记录页记录训练。</div>`;
  } else {
    html += `<div class="list">`;
    monthItems.forEach((item) => {
      const tag = item.type === 'plan' ? '<span style="color:var(--green);font-size:11px">📋 计划</span>' : '<span style="color:var(--accent);font-size:11px">✅ 记录</span>';
      html += `
        <div class="row" data-planid="${item.plan ? item.plan.id : ''}">
          <div class="row-main">
            <div class="row-title">${item.date} · ${item.title} ${tag}</div>
            <div class="row-sub">${item.sub}</div>
          </div>
          ${item.plan ? `<div class="row-actions"><button class="btn ghost small" data-act="edit-plan">编辑</button><button class="btn ghost small" data-act="del-plan">删除</button></div>` : ''}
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