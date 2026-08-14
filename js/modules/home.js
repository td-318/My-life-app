/* ===== 首页总览（纯聚合展示层，不做数据编辑） =====
 * - 横向今日日程时间轴（来自 getTodaySchedule，含课程/临时/训练，训练可勾选完成）
 * - 今日心情卡（整行，来自 Mood 模块）
 * - 四张小卡片：今日待办 / 今日摄入(热量圆环) / 今日开销(与记账同步) / 今日运动
 */

function renderHome() {
  const main = document.getElementById('main');
  main.innerHTML = `
    <div class="page-head">
      <div class="page-title page-title-home">首页总览</div>
      <div class="home-settings">
        <button class="btn small" id="theme-btn">⚙️ 主题</button>
        <div class="theme-menu" id="theme-menu" style="display:none;">${Theme.menuHtml()}</div>
      </div>
    </div>
    ${renderTodayCard()}
    ${renderMoodQuickCard()}
    <div class="home-quick-grid">
      ${renderHomeTodoCard().html}
      ${renderDietQuickCard()}
      ${renderFitnessQuickCard()}
      ${renderExpenseQuickCard()}
    </div>
  `;

  // 卡片跳转
  document.querySelectorAll('.summary-card[data-module]').forEach((card) => {
    card.addEventListener('click', () => Router.go(card.getAttribute('data-module')));
  });
  // "查看完整日程"链接
  const link = document.getElementById('home-schedule-link');
  if (link) link.addEventListener('click', () => Router.go('schedule'));

  // 训练完成勾选（委托健身模块）
  document.querySelectorAll('[data-act="home-workout-done"]').forEach((chk) => {
    chk.addEventListener('change', (e) => {
      const planId = e.target.getAttribute('data-planid');
      const done = e.target.checked;
      if (planId) Fitness.setPlanDone(planId, Utils.today(), done);
      renderHome();
    });
  });

  // 今日待办卡片事件
  renderHomeTodoCard().bind(main);
}

/* ---------- 右上角主题切换（事件在脚本加载时挂一次，委托处理，renderHome 重建 DOM 后仍有效） ---------- */
(function bindThemeMenu() {
  document.addEventListener('click', (e) => {
    // 开合菜单
    if (e.target.closest('#theme-btn')) {
      const menu = document.getElementById('theme-menu');
      if (menu) menu.style.display = menu.style.display === 'none' ? '' : 'none';
      return;
    }
    // 打开自定义主题编辑器 → 收起菜单
    if (e.target.closest('[data-act="theme-custom"]')) {
      const menu = document.getElementById('theme-menu');
      if (menu) menu.style.display = 'none';
      Theme.openEditor();
      return;
    }
    // 选主题 → 应用（apply 内部会刷新菜单）+ 收起
    const item = e.target.closest('.theme-item');
    if (item) {
      Theme.apply(item.getAttribute('data-theme-key'));
      const menu = document.getElementById('theme-menu');
      if (menu) menu.style.display = 'none';
      return;
    }
    // 点菜单外收起
    if (!e.target.closest('.home-settings')) {
      const menu = document.getElementById('theme-menu');
      if (menu) menu.style.display = 'none';
    }
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      const menu = document.getElementById('theme-menu');
      if (menu) menu.style.display = 'none';
    }
  });
})();

/* ---------- 首页四张小卡片 ---------- */
/* 今日摄入（圆环） */
function renderDietQuickCard() {
  const diet = Diet.getTodayDietSummary();
  const dietCal = diet.sum.calories;
  const dietGoal = diet.goal && diet.goal.calories ? diet.goal.calories : 0;
  const dietOver = dietGoal > 0 && dietCal > dietGoal;
  const dietPct = dietGoal > 0 ? (dietCal / dietGoal) * 100 : 0;
  let dietSub;
  if (diet.hasRecords) {
    dietSub = dietGoal
      ? `${dietCal}/${dietGoal} kcal${dietOver ? ' · 已超限' : ''}`
      : `今日 ${dietCal} kcal · ${diet.sum.protein}g 蛋白`;
  } else {
    dietSub = dietGoal
      ? `今天还没记录饮食，已达 0 kcal`
      : `今天还没记录饮食`;
  }
  const dietRing = dietGoal > 0
    ? `<div class="diet-ring-wrap quick-ring">
        ${Utils.ringSVG({ size: 104, thickness: 11, pct: dietPct, over: dietOver })}
        <div class="diet-ring-center">
          <div class="diet-ring-num ${dietOver ? 'over' : ''}">${dietCal}</div>
          <div class="diet-ring-lbl">/ ${dietGoal} kcal</div>
        </div>
      </div>`
    : `<div class="empty-hint" style="padding:22px 0">未设置热量上限，<br>去饮食记录里设一下</div>`;

  return `
    <div class="card summary-card summary-card-ring" data-module="diet">
      <div class="sc-head"><span class="sc-dot" style="background:var(--amber)"></span>今日摄入</div>
      ${dietRing}
      <div class="sc-sub" style="margin-top:8px">${dietSub}</div>
    </div>`;
}

/* 今日开销 */
function renderExpenseQuickCard() {
  const today = Utils.today();
  const todayRecords = Finance.getRecords().filter((r) => r.date === today);
  const todayExpense = todayRecords
    .filter((r) => r.type === '支出')
    .reduce((t, r) => t + +r.amount, 0);
  const todayIncome = todayRecords
    .filter((r) => r.type === '收入')
    .reduce((t, r) => t + +r.amount, 0);
  const hasRec = todayRecords.length > 0;
  const sub = hasRec
    ? `今日收入 ¥${todayIncome.toFixed(2)} · 支出 ${todayRecords.filter(r => r.type === '支出').length} 笔`
    : `今天还没有记账，点击记一笔`;

  return `
    <div class="card summary-card" data-module="finance">
      <div class="sc-head"><span class="sc-dot" style="background:var(--accent)"></span>今日开销</div>
      <div class="sc-main ${todayExpense > 0 ? 'money-out' : ''}">¥${todayExpense.toFixed(2)}</div>
      <div class="sc-sub">${sub}</div>
    </div>`;
}

/* 今日运动（当日消耗量圆环） */
function renderFitnessQuickCard() {
  const today = Utils.today();
  const dayCal = Fitness.getDayCalories(today);
  const goals = Store.get('fitness_goals', {});
  const goalCal = goals[today] || 0;
  const over = goalCal > 0 && dayCal > goalCal;
  const pct = goalCal > 0 ? Math.min(100, (dayCal / goalCal) * 100) : 0;

  let ring;
  if (goalCal > 0 || dayCal > 0) {
    ring = `
      <div class="diet-ring-wrap quick-ring">
        ${Utils.ringSVG({ size: 104, thickness: 11, pct, over, color: over ? 'var(--green)' : 'var(--accent)' })}
        <div class="diet-ring-center">
          <div class="diet-ring-num" style="${over ? 'color:var(--green)' : ''}">${dayCal}</div>
          <div class="diet-ring-lbl">${goalCal > 0 ? '/ ' + goalCal + ' kcal' : 'kcal'}</div>
        </div>
      </div>`;
  } else {
    ring = `<div class="empty-hint" style="padding:22px 0">今天还没训练，<br>点击去记录</div>`;
  }

  let sub = '';
  if (goalCal > 0) {
    sub = over
      ? `已达成，超出 ${dayCal - goalCal} kcal`
      : (dayCal > 0 ? `距目标还差 ${goalCal - dayCal} kcal` : `今天还没训练`);
  } else if (dayCal > 0) {
    sub = `今日消耗 ${dayCal} kcal`;
  }

  return `
    <div class="card summary-card summary-card-ring" data-module="fitness">
      <div class="sc-head"><span class="sc-dot" style="background:var(--green)"></span>今日运动</div>
      ${ring}
      ${sub ? `<div class="sc-sub" style="margin-top:8px">${sub}</div>` : ''}
    </div>`;
}

/* ---------- 今日心情卡（整行，时间轴与四卡之间） ---------- */
function renderMoodQuickCard() {
  const rec = Mood.getByDate(Utils.today());
  const info = rec ? Mood.moodInfo(rec.mood) : null;
  const noteLine = (rec && rec.note ? rec.note : '').trim().split('\n')[0];
  return `
    <div class="card summary-card home-mood-card" data-module="mood">
      <div class="sc-head"><span class="sc-dot" style="background:var(--purple)"></span>今日心情</div>
      ${
        info
          ? `<div class="home-mood-main">
               <span class="home-mood-emoji">${info.emoji}</span>
               <div class="home-mood-text">
                 <div class="home-mood-label">今日心情：${info.label}</div>
                 <div class="home-mood-note">${noteLine ? Utils.esc(noteLine) : '今天没有写想法'}</div>
               </div>
             </div>`
          : `<div class="empty-hint">今天心情怎么样？点击记录</div>`
      }
    </div>`;
}

/* ---------- 今日日程卡片（苹果风格横向时间轴） ---------- */
function renderTodayCard() {
  const items = getTodaySchedule(Utils.today());
  const nowTime = Utils.nowTime();
  const today = Utils.today();

  let inner;
  if (items.length === 0) {
    inner = `<div class="empty-hint">今天暂无安排，好好休息。</div>`;
  } else {
    inner = `<div class="h-timeline">`;
    items.forEach((it) => {
      const past = it.endTime && it.endTime <= nowTime;
      const isNow = it.startTime <= nowTime && (it.endTime ? it.endTime > nowTime : true);
      const cls = (isNow ? ' now' : '') + (past ? ' past' : '');
      const tagMap = { course: '课程', temp: '临时', workout: '训练' };
      inner += `
        <div class="ht-chip ${cls}" data-module="${it.type === 'workout' ? 'fitness' : 'schedule'}">
          <span class="ht-bar ${it.type}"></span>
          <div class="ht-chip-body">
            <div class="ht-time">${it.startTime}${it.endTime ? ' - ' + it.endTime : ''}<span class="ht-tag ${it.type}">${tagMap[it.type]}</span></div>
            <div class="ht-title">${it.title}</div>
            ${it.note ? `<div class="ht-note">${it.note}</div>` : ''}
            ${
              it.type === 'workout'
                ? `<label class="ht-done">
                     <input type="checkbox" data-act="home-workout-done" data-planid="${it.planId}" ${it.done ? 'checked' : ''}> 已完成
                   </label>`
                : ''
            }
          </div>
        </div>`;
    });
    inner += `</div>`;
  }

  return `
    <div class="card">
      <div class="card-title">
        <span>今日日程 · ${Utils.dateTitle(today)}</span>
        <a href="javascript:void(0)" id="home-schedule-link" style="font-size:13px;color:var(--accent)">查看完整日程 →</a>
      </div>
      ${inner}
    </div>`;
}