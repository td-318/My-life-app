/* ===== 首页总览（纯聚合展示层，不做数据编辑） =====
 * - 今日日程时间轴（来自 getTodaySchedule，含训练项勾选）
 * - 四张摘要卡片（健身/饮食/追番/记账），点击跳转对应模块
 */

function renderHome() {
  const main = document.getElementById('main');
  main.innerHTML = `
    <div class="page-head">
      <div class="page-title">首页总览</div>
    </div>
    <div class="home-top">
      <div class="home-col home-col-main">${renderTodayCard()}</div>
      <div class="home-col home-col-todo">${renderHomeTodoCard().html}</div>
    </div>
    ${renderTodayFinanceCard()}
    ${renderSummaryCards()}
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

/* ---------- 今日日程卡片 ---------- */
function renderTodayCard() {
  const items = getTodaySchedule(Utils.today());
  const nowTime = Utils.nowTime();
  const today = Utils.today();

  let inner;
  if (items.length === 0) {
    inner = `<div class="empty-hint">今天暂无安排，好好休息。</div>`;
  } else {
    inner = `<div class="timeline">`;
    items.forEach((it) => {
      const past = it.endTime && it.endTime <= nowTime;
      const isNow = it.startTime <= nowTime && (it.endTime ? it.endTime > nowTime : true);
      const cls = (isNow ? ' now' : '') + (past ? ' past' : '');
      const tagMap = { course: '课程', temp: '临时', workout: '训练' };
      const tagCls = { course: 'course', temp: 'temp', workout: 'workout' };
      inner += `
        <div class="ts-item ${cls}" data-module="${it.type === 'workout' ? 'fitness' : 'schedule'}">
          <span class="ts-time">${it.startTime}${it.endTime ? ' - ' + it.endTime : ''}</span>
          <span class="ts-tag ${tagCls[it.type]}">${tagMap[it.type]}</span>
          <div class="ts-title">${it.title}</div>
          ${it.note ? `<div class="ts-note">${it.note}</div>` : ''}
          ${
            it.type === 'workout'
              ? `<div class="ts-meta">
                   <label style="display:flex;align-items:center;gap:5px;cursor:pointer">
                     <input type="checkbox" data-act="home-workout-done" data-planid="${it.planId}" ${it.done ? 'checked' : ''}> 已完成
                   </label>
                 </div>`
              : ''
          }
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

/* ---------- 今日总开销卡片 ---------- */
function renderTodayFinanceCard() {
  const today = Utils.today();
  // 今日支出合计（记账模块数据）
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
    : `<span class="empty-hint">今天还没有记账，点击记一笔</span>`;

  return `
    <div class="card summary-card home-finance-card" data-module="finance">
      <div class="card-title">
        <span style="display:flex;align-items:center;gap:8px"><span class="sc-dot" style="background:var(--accent)"></span>今日总开销</span>
        <span class="sub">${today}</span>
      </div>
      <div class="home-finance-main">
        <span class="home-finance-num ${todayExpense > 0 ? 'money-out' : ''}">¥${todayExpense.toFixed(2)}</span>
        <span class="home-finance-sub">${sub}</span>
      </div>
    </div>`;
}

/* ---------- 四模块摘要卡片 ---------- */
function renderSummaryCards() {
  // 健身
  const fit = Fitness.getWeeklyFitnessSummary();
  let fitSub;
  if (fit.weekDays > 0) {
    fitSub = fit.last
      ? `最近训练 ${fit.last.date.slice(5)} · ${fit.last.parts.join('+')}`
      : `本周已训练 ${fit.weekDays} 天`;
  } else {
    fitSub = `<span class="empty-hint">今天还没训练，点击记录</span>`;
  }

  // 饮食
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
      : `<span class="empty-hint">今天还没记录饮食</span>`;
  }
  // 圆环：只要设置了预算上限就始终显示（0 kcal 也显示空环），否则引导设置目标
  const dietRing = dietGoal > 0
    ? `<div class="diet-ring-wrap">
        ${Utils.ringSVG({ size: 104, thickness: 11, pct: dietPct, over: dietOver })}
        <div class="diet-ring-center">
          <div class="diet-ring-num ${dietOver ? 'over' : ''}">${dietCal}</div>
          <div class="diet-ring-lbl">/ ${dietGoal} kcal</div>
        </div>
      </div>`
    : `<div class="empty-hint" style="padding:22px 0">未设置热量上限，<br>去饮食记录里设一下</div>`;

  // 追番
  const updateCount = Anime.getAnimeUpdateCount();
  const recentWatching = Anime.getRecentWatching();
  let animeSub;
  if (updateCount > 0) {
    animeSub = `有 ${updateCount} 部更新可看`;
  } else if (recentWatching.length > 0) {
    animeSub = recentWatching
      .map((w) => `${w.name} ${w.progress}${w.total ? '/' + w.total : ''}`)
      .join(' · ');
  } else {
    animeSub = `<span class="empty-hint">没有在追的作品</span>`;
  }

  // 记账
  const fin = Finance.getMonthlyFinanceSummary();
  let finSub;
  if (fin.expense > 0 || fin.income > 0) {
    finSub = `${fin.month} 支出 ¥${fin.expense.toFixed(2)} · 结余 ¥${fin.balance.toFixed(2)}`;
  } else {
    finSub = `<span class="empty-hint">本月还没有记账</span>`;
  }

  const card = (color, module, name, main, sub) => `
    <div class="card summary-card" data-module="${module}">
      <div class="sc-head"><span class="sc-dot" style="background:${color}"></span>${name}</div>
      <div class="sc-main">${main}</div>
      <div class="sc-sub">${sub}</div>
    </div>`;

  return `
    <div class="summary-grid" style="margin-top:16px">
      ${card('var(--green)', 'fitness', '健身打卡', fit.weekDays ? fit.weekDays + ' 天' : '—', fitSub)}
      <div class="card summary-card summary-card-ring" data-module="diet">
        <div class="sc-head"><span class="sc-dot" style="background:var(--amber)"></span>今日摄入</div>
        ${dietRing}
        <div class="sc-sub" style="margin-top:8px">${dietSub}</div>
      </div>
      ${card('var(--purple)', 'anime', '追番记录', updateCount > 0 ? updateCount + ' 部更新' : (recentWatching.length ? '在追' : '—'), animeSub)}
      ${card('var(--accent)', 'finance', '记账', fin.expense > 0 || fin.income > 0 ? '¥' + fin.expense.toFixed(0) : '—', finSub)}
    </div>`;
}