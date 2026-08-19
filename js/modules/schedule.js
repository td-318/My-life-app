/* ===== 日程课表模块 =====
 * - 每周固定课表 schedule_weekly：{ id, weekday(1-7), startTime, endTime, title, note }
 * - 临时事项 schedule_temp：{ id, date, startTime, endTime, title, note, createdAt }
 * - 单日调整 schedule_overrides：{ id, weeklyId, date, action:'cancel', note }
 * - 今日日程 = 当天周课表项（扣单日调整）+ 当天临时事项 + 当天健身计划项，按时间排序
 */

/* ---------- 数据读写 ---------- */
const Schedule = {
  getWeekly() {
    return Store.get('schedule_weekly', []);
  },
  getTemp() {
    return Store.get('schedule_temp', []);
  },
  getOverrides() {
    return Store.get('schedule_overrides', []);
  },
};

/**
 * 计算某一天的完整日程（供今日日程视图与首页共用）。
 * 返回按 startTime 排序的条目数组，每条含：
 *   { type: 'course'|'temp'|'workout', id, startTime, endTime, title, note,
 *     weekday?, done?(workout 完成态), weeklyId?, source? }
 */
function getTodaySchedule(dateStr) {
  const weekday = Utils.weekdayOf(dateStr);
  const items = [];

  // 1) 固定课表（按 weekday，扣除当日 cancel 的）
  // 注意：weekday 可能以数字或字符串形式存储，统一用 Number() 比较，避免课表漏掉
  const weekly = Schedule.getWeekly().filter((c) => +c.weekday === +weekday);
  const overrides = Schedule.getOverrides().filter(
    (o) => o.date === dateStr && o.action === 'cancel'
  );
  const canceledWeeklyIds = new Set(overrides.map((o) => o.weeklyId));
  weekly.forEach((c) => {
    if (canceledWeeklyIds.has(c.id)) return;
    items.push({
      type: 'course',
      id: 'course_' + c.id,
      weeklyId: c.id,
      startTime: c.startTime,
      endTime: c.endTime,
      title: c.title,
      note: c.note || '',
    });
  });

  // 2) 临时事项
  Schedule.getTemp()
    .filter((t) => t.date === dateStr)
    .forEach((t) => {
      items.push({
        type: 'temp',
        id: 'temp_' + t.id,
        startTime: t.startTime || '00:00',
        endTime: t.endTime || '',
        title: t.title,
        note: t.note || '',
      });
    });

  // 3) 健身计划项（当天 weekday，带完成态）
  if (typeof Fitness !== 'undefined') {
    Fitness.getPlanItemsForDay(dateStr).forEach((p) => {
      items.push({
        type: 'workout',
        id: 'workout_' + p.id,
        planId: p.id,
        startTime: p.startTime,
        endTime: p.endTime,
        title: '训练：' + p.parts.join(' + '),
        note: p.note || '',
        parts: p.parts,
        duration: p.duration,
        done: p.done,
        weekday,
      });
    });
  }

  // 按开始时间排序
  items.sort((a, b) => (a.startTime || '').localeCompare(b.startTime || ''));
  return items;
}

/* ---------- 视图状态 ---------- */
let scheduleView = 'today'; // 'today' | 'calendar' | 'week'
let scheduleDate = Utils.today();
let calYear = 0; // 月历当前年
let calMonth = 0; // 月历当前月（0-11）

function renderSchedule() {
  const main = document.getElementById('main');
  const sub = scheduleView === 'calendar' ? '月历' : (scheduleView === 'week' ? '每周课表' : '今日日程');
  const viewTitles = { calendar: '月历', today: '今日日程', week: '每周课表' };
  main.innerHTML = `
    <div class="page-head">
      <div class="page-title">日程课表</div>
      <div class="tabs">
        ${Object.keys(viewTitles)
          .map(
            (v) =>
              `<span class="tab ${scheduleView === v ? 'active' : ''}" data-view="${v}">${viewTitles[v]}</span>`
          )
          .join('')}
      </div>
    </div>
    <div id="schedule-body"></div>
  `;
  main.querySelectorAll('.tab').forEach((el) => {
    el.addEventListener('click', () => {
      scheduleView = el.getAttribute('data-view');
      renderSchedule();
    });
  });
  renderScheduleBody();
}

function renderScheduleBody() {
  const body = document.getElementById('schedule-body');
  if (!body) return;
  if (scheduleView === 'week') {
    body.innerHTML = renderWeekGrid();
    bindWeekGrid(body);
  } else if (scheduleView === 'calendar') {
    body.innerHTML = renderCalendarView();
    bindCalendarView(body);
  } else {
    body.innerHTML = renderTodayView();
    bindTodayView(body);
  }
}

/* ================= 每周课表（网格视图） ================= */
const WEEK_HOURS = [8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];

function renderWeekGrid() {
  const weekly = Schedule.getWeekly();
  // 按 weekday+startTime 分组便于定位格子
  const bySlot = {};
  weekly.forEach((c) => {
    const hour = parseInt((c.startTime || '00').split(':')[0], 10);
    const key = c.weekday + '_' + hour;
    (bySlot[key] = bySlot[key] || []).push(c);
  });

  let html = `<div class="week-scroll"><div class="week-grid">`;
  // 表头（星期）
  html += `<div class="wg-head"></div>`;
  Utils.weekNames().forEach((name, i) => {
    html += `<div class="wg-head">${name}</div>`;
  });
  // 每个时间段一行
  WEEK_HOURS.forEach((hour) => {
    html += `<div class="wg-hour">${hour}:00</div>`;
    for (let wd = 1; wd <= 7; wd++) {
      const list = bySlot[wd + '_' + hour] || [];
      let inner = '';
      list.forEach((c) => {
        inner += `<div class="wg-item" data-wid="${c.id}" title="${c.note || ''}">${c.startTime} ${c.title}</div>`;
      });
      if (inner === '') inner = '<span style="color:transparent">+</span>';
      html += `<div class="wg-cell" data-wd="${wd}" data-hour="${hour}">${inner}</div>`;
    }
  });
  html += `</div></div>`;
  html += `<p class="hint" style="margin-top:12px">点击空格新增课程；点击已有课程可编辑或删除。</p>`;
  return html;
}

function bindWeekGrid(body) {
  // 点击空格 → 新增
  body.querySelectorAll('.wg-cell').forEach((cell) => {
    cell.addEventListener('click', () => {
      const wd = +cell.getAttribute('data-wd');
      const hour = +cell.getAttribute('data-hour');
      openCourseModal(null, wd, hour);
    });
  });
  // 点击已有课程 → 编辑/删除（阻止冒泡，避免触发空格新增）
  body.querySelectorAll('.wg-item').forEach((item) => {
    item.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = item.getAttribute('data-wid');
      const course = Schedule.getWeekly().find((c) => c.id === id);
      if (course) openCourseModal(course);
    });
  });
}

function openCourseModal(course, presetWd, presetHour) {
  const weekly = Schedule.getWeekly();
  const isEdit = !!course;
  const startTime = course ? course.startTime : `${String(presetHour).padStart(2, '0')}:00`;
  const weekday = course ? course.weekday : presetWd;

  const body = `
    <div class="field">
      <label>星期几</label>
      <select id="cf-weekday">
        ${Utils.weekNames()
          .map(
            (n, i) =>
              `<option value="${i + 1}" ${weekday === i + 1 ? 'selected' : ''}>${n}</option>`
          )
          .join('')}
      </select>
    </div>
    <div class="field-row">
      <div class="field"><label>开始时间</label><input type="time" id="cf-start" value="${startTime}"></div>
      <div class="field"><label>结束时间</label><input type="time" id="cf-end" value="${course ? course.endTime : ''}"></div>
    </div>
    <div class="field">
      <label>课程 / 事项名称</label>
      <input type="text" id="cf-title" value="${course ? course.title : ''}" placeholder="如 高等数学">
    </div>
    <div class="field">
      <label>地点 / 备注</label>
      <input type="text" id="cf-note" value="${course ? course.note : ''}">
    </div>
  `;

  Modal.open({
    title: isEdit ? '编辑固定课程' : '新增固定课程',
    body,
    confirmText: '保存',
    onConfirm() {
      const title = document.getElementById('cf-title').value.trim();
      if (!title) {
        alert('请填写名称');
        return false;
      }
      const data = {
        weekday: +document.getElementById('cf-weekday').value,
        startTime: document.getElementById('cf-start').value || '00:00',
        endTime: document.getElementById('cf-end').value || '',
        title,
        note: document.getElementById('cf-note').value.trim(),
      };
      if (isEdit) {
        data.id = course.id;
        Store.updateList('schedule_weekly', (list) =>
          list.map((c) => (c.id === course.id ? data : c))
        );
      } else {
        data.id = 'w_' + Utils.uid();
        Store.updateList('schedule_weekly', (list) => [...list, data]);
      }
      renderSchedule();
    },
  });

  if (isEdit) {
    const delBtn = document.createElement('button');
    delBtn.className = 'btn danger';
    delBtn.textContent = '删除';
    const foot = Modal.box.querySelector('.modal-foot');
    foot.insertBefore(delBtn, foot.firstChild);
    delBtn.addEventListener('click', () => {
      Modal.hide();
      Modal.confirm({
        title: '删除固定课程',
        message: `确定删除「${course.title}」吗？这将影响每周重复的该节课。`,
        onOk: () => {
          Store.updateList('schedule_weekly', (list) =>
            list.filter((c) => c.id !== course.id)
          );
          // 同时清理关联的单日调整记录
          Store.updateList('schedule_overrides', (list) =>
            list.filter((o) => o.weeklyId !== course.id)
          );
          renderSchedule();
        },
      });
    });
  }
}

/* ================= 月历视图 ================= */
function renderCalendarView() {
  const today = Utils.today();
  // 计算网格起点：该月 1 号所在周，周一为起点，连续 42 格
  if (calYear === 0 || calMonth === 0) {
    const now = new Date();
    calYear = now.getFullYear();
    calMonth = now.getMonth();
  }
  const firstOfMonth = `${calYear}-${String(calMonth + 1).padStart(2, '0')}-01`;
  const leading = Utils.weekdayOf(firstOfMonth) - 1; // 周一为第一天
  const gridStart = Utils.addDays(firstOfMonth, -leading);

  let html = `
    <div class="card">
      <div class="card-title" style="justify-content:space-between">
        <span style="font-size:16px;font-weight:700">${calYear}年${calMonth + 1}月</span>
        <span class="date-nav">
          <button class="btn small" id="cal-prev">← 上一月</button>
          <button class="btn small" id="cal-today" style="min-width:70px">回今天</button>
          <button class="btn small" id="cal-next">下一月 →</button>
        </span>
      </div>
    </div>
    <div class="cal-grid">
      <div class="cal-head"></div>`;
  Utils.weekNames().forEach((name) => {
    html += `<div class="cal-head">${name}</div>`;
  });
  // 42 格
  for (let i = 0; i < 42; i++) {
    const d = Utils.addDays(gridStart, i);
    const dNum = +d.slice(8);
    const inMonth = d.slice(0, 7) === `${calYear}-${String(calMonth + 1).padStart(2, '0')}`;
    const isToday = d === today;
    const items = getTodaySchedule(d);
    // 按类型分组 → 彩色小条
    const byType = { course: [], temp: [], workout: [] };
    items.forEach((it) => {
      if (byType[it.type] !== undefined) byType[it.type].push(it);
    });
    let bars = '';
    const order = ['course', 'temp', 'workout'];
    let shown = 0;
    for (const t of order) {
      if (byType[t].length) {
        shown++;
        bars += `<span class="cal-bar ${t}" title="${byType[t].map((x) => x.startTime + ' ' + x.title).join('\n')}"></span>`;
        if (shown === 3) break;
      }
    }
    if (shown === 0 && items.length > 0) {
      // 没有类型能对应时兜底显示一条
    }
    const extra = items.length - shown > 0 ? `<span class="cal-more">+${items.length - shown} 更多</span>` : '';
    html += `
      <div class="cal-cell ${inMonth ? '' : 'dim'} ${isToday ? 'today' : ''}" data-date="${d}">
        <div class="cal-date">${dNum}</div>
        <div class="cal-bars">${bars}${extra}</div>
      </div>`;
  }
  html += `</div>`;
  return html;
}

function bindCalendarView(body) {
  body.querySelector('#cal-prev').addEventListener('click', () => {
    // 上一月
    calMonth--;
    if (calMonth < 0) {
      calMonth = 11;
      calYear--;
    }
    renderSchedule();
  });
  body.querySelector('#cal-next').addEventListener('click', () => {
    calMonth++;
    if (calMonth > 11) {
      calMonth = 0;
      calYear++;
    }
    renderSchedule();
  });
  body.querySelector('#cal-today').addEventListener('click', () => {
    const now = new Date();
    calYear = now.getFullYear();
    calMonth = now.getMonth();
    renderSchedule();
  });
  // 点击某天 → 进入该天的"今日日程"
  body.querySelectorAll('.cal-cell').forEach((cell) => {
    cell.addEventListener('click', () => {
      const date = cell.getAttribute('data-date');
      scheduleDate = date;
      scheduleView = 'today';
      renderSchedule();
    });
  });
}

/* ================= 今日日程视图 ================= */
function renderTodayView() {
  const items = getTodaySchedule(scheduleDate);
  const today = Utils.today();
  const nowTime = Utils.nowTime();
  const dateTitle = Utils.dateTitle(scheduleDate);

  let html = `
    <div class="card">
      <div class="card-title">
        <span>${dateTitle}</span>
        <span class="date-nav">
          <button class="btn small" id="prev-day">← 前一天</button>
          <span id="dateLabel">${scheduleDate}</span>
          <button class="btn small" id="next-day">后一天 →</button>
        </span>
      </div>
    </div>
  `;

  if (items.length === 0) {
    html += `<div class="card"><div class="empty-hint big">这一天没有安排。</div></div>`;
  } else {
    let timeline = `<div class="card"><div class="card-title"><span>时间轴</span></div><div class="timeline">`;
    items.forEach((it) => {
      const past = scheduleDate < today || (scheduleDate === today && it.endTime && it.endTime <= nowTime);
      const isNow = scheduleDate === today && it.startTime <= nowTime && (it.endTime ? it.endTime > nowTime : true);
      const cls = (isNow ? ' now' : '') + (past ? ' past' : '');
      const tagMap = { course: '课程', temp: '临时', workout: '训练' };
      const tagCls = { course: 'course', temp: 'temp', workout: 'workout' };
      const keyAttr = it.type === 'course' ? `data-weeklyid="${it.weeklyId || ''}"` : (it.type === 'workout' ? `data-planid="${it.planId || ''}"` : '');
      timeline += `
        <div class="ts-item ${cls}" data-id="${it.id}" data-type="${it.type}" ${keyAttr}>
          <span class="ts-bar ${it.type}"></span>
          <div class="ts-body">
            <span class="ts-time">${it.startTime}${it.endTime ? ' - ' + it.endTime : ''}<span class="ts-tag ${tagCls[it.type]}">${tagMap[it.type]}</span></span>
            <div class="ts-title">${it.title}</div>
            ${it.note ? `<div class="ts-note">${it.note}</div>` : ''}
            <div class="ts-meta">
              ${
                it.type === 'workout'
                  ? `<label class="ts-done">
                       <input type="checkbox" data-act="workout-done" ${it.done ? 'checked' : ''}> 已完成
                     </label>`
                  : ''
              }
              <button class="btn ghost small ts-edit" data-act="edit">编辑</button>
            </div>
          </div>
        </div>`;
    });
    timeline += `</div></div>`;
    html += timeline;
  }

  // 悬浮 + 按钮：新增临时事项
  html += `<button class="fab" id="add-temp">+</button>`;
  return html;
}

function bindTodayView(body) {
  body.querySelector('#prev-day').addEventListener('click', () => {
    scheduleDate = Utils.addDays(scheduleDate, -1);
    renderSchedule();
  });
  body.querySelector('#next-day').addEventListener('click', () => {
    scheduleDate = Utils.addDays(scheduleDate, 1);
    renderSchedule();
  });
  body.querySelector('#add-temp').addEventListener('click', () => openTempModal(null));

  // 编辑条目
  body.querySelectorAll('[data-act="edit"]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      const itemEl = e.target.closest('.ts-item');
      const type = itemEl.getAttribute('data-type');
      const id = itemEl.getAttribute('data-id');
      if (type === 'course') {
        // 课程：提示单日调整
        promptSingleDayAdjust(itemEl.getAttribute('data-weeklyid'), id);
      } else if (type === 'temp') {
        const temp = Schedule.getTemp().find((t) => 'temp_' + t.id === id);
        if (temp) openTempModal(temp);
      } else if (type === 'workout') {
        // 训练：跳转健身模块
        Router.go('fitness');
      }
    });
  });

  // 训练完成勾选 → 委托健身模块处理
  body.querySelectorAll('[data-act="workout-done"]').forEach((chk) => {
    chk.addEventListener('change', (e) => {
      const itemEl = e.target.closest('.ts-item');
      const planId = itemEl.getAttribute('data-planid');
      const done = e.target.checked;
      if (planId && typeof Fitness !== 'undefined') {
        Fitness.setPlanDone(planId, scheduleDate, done);
      }
      renderSchedule();
    });
  });
}

/**
 * 点击固定课表项时的"单日调整"提示。
 * 可选：仅取消今天的这节课（写 schedule_overrides）。
 */
function promptSingleDayAdjust(weeklyId, idStr) {
  const course = Schedule.getWeekly().find((c) => 'course_' + c.id === idStr);
  if (!course) return;
  // 已取消则提示可恢复
  const alreadyCanceled = Schedule.getOverrides().some(
    (o) => o.weeklyId === weeklyId && o.date === scheduleDate && o.action === 'cancel'
  );
  if (alreadyCanceled) {
    Modal.confirm({
      title: '恢复今天的课程',
      message: `「${course.title}」今天已被取消，要恢复吗？`,
      okText: '恢复',
      danger: false,
      onOk: () => {
        Store.updateList('schedule_overrides', (list) =>
          list.filter(
            (o) => !(o.weeklyId === weeklyId && o.date === scheduleDate)
          )
        );
        renderSchedule();
      },
    });
    return;
  }
  Modal.confirm({
    title: '单日调整',
    message: `「${course.title}」是每周固定课程。今天想怎么处理？`,
    okText: '仅取消今天',
    onOk: () => {
      Store.updateList('schedule_overrides', (list) => [
        ...list,
        { id: 'o_' + Utils.uid(), weeklyId, date: scheduleDate, action: 'cancel' },
      ]);
      renderSchedule();
    },
  });
}

/* ================= 临时事项 ================= */
function openTempModal(temp) {
  const isEdit = !!temp;
  const dateVal = temp ? temp.date : Utils.today();
  const body = `
    <div class="field"><label>日期</label><input type="date" id="tf-date" value="${dateVal}"></div>
    <div class="field-row">
      <div class="field"><label>开始时间</label><input type="time" id="tf-start" value="${temp ? temp.startTime : ''}"></div>
      <div class="field"><label>结束时间（可选）</label><input type="time" id="tf-end" value="${temp ? temp.endTime : ''}"></div>
    </div>
    <div class="field"><label>标题</label><input type="text" id="tf-title" value="${temp ? temp.title : ''}" placeholder="如 组会"></div>
    <div class="field"><label>备注</label><input type="text" id="tf-note" value="${temp ? temp.note : ''}"></div>
  `;

  Modal.open({
    title: isEdit ? '编辑临时事项' : '新增临时事项',
    body,
    confirmText: '保存',
    onConfirm() {
      const title = document.getElementById('tf-title').value.trim();
      if (!title) {
        alert('请填写标题');
        return false;
      }
      const data = {
        date: document.getElementById('tf-date').value,
        startTime: document.getElementById('tf-start').value || '00:00',
        endTime: document.getElementById('tf-end').value || '',
        title,
        note: document.getElementById('tf-note').value.trim(),
      };
      if (isEdit) {
        data.id = temp.id;
        Store.updateList('schedule_temp', (list) =>
          list.map((t) => (t.id === temp.id ? data : t))
        );
      } else {
        data.id = 't_' + Utils.uid();
        data.createdAt = Date.now();
        Store.updateList('schedule_temp', (list) => [...list, data]);
      }
      // 若新增在其他日期，跳回该日期查看
      if (!isEdit) scheduleDate = data.date;
      renderSchedule();
    },
  });

  if (isEdit) {
    const delBtn = document.createElement('button');
    delBtn.className = 'btn danger';
    delBtn.textContent = '删除';
    // 追加到 modal-foot
    const foot = Modal.box.querySelector('.modal-foot');
    foot.insertBefore(delBtn, foot.firstChild);
    delBtn.addEventListener('click', () => {
      Modal.hide();
      Modal.confirm({
        title: '删除临时事项',
        message: `确定删除「${temp.title}」吗？`,
        onOk: () => {
          Store.updateList('schedule_temp', (list) =>
            list.filter((t) => t.id !== temp.id)
          );
          renderSchedule();
        },
      });
    });
  }
}