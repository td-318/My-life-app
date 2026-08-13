/* ===== 今日待办模块 =====
 * 待办按日期分配，只显示在对应日期的首页「今日待办」卡片里。
 * - todo_items：{ id, date('YYYY-MM-DD'), title, done(bool), note?, createdAt }
 * 操作：新增（默认当天）/ 勾选完成 / 取消完成 / 删除。
 */

const Todo = {
  getItems() {
    return Store.get('todo_items', []);
  },

  /** 某一天的待办（未完成在前，已完成在后，各按创建时间）。 */
  getByDate(dateStr) {
    return this.getItems()
      .filter((t) => t.date === dateStr)
      .sort((a, b) => (a.done === b.done ? (a.createdAt || 0) - (b.createdAt || 0) : a.done ? 1 : -1));
  },

  /** 某一天未完成的待办数量（供首页小字提示）。 */
  undoneCount(dateStr) {
    return this.getByDate(dateStr).filter((t) => !t.done).length;
  },

  add(date, title, note) {
    Store.updateList('todo_items', (list) => [
      ...list,
      { id: 'td_' + Utils.uid(), date, title, done: false, note: note || '', createdAt: Date.now() },
    ]);
  },

  toggle(id) {
    Store.updateList('todo_items', (list) =>
      list.map((t) => (t.id === id ? { ...t, done: !t.done } : t))
    );
  },

  remove(id) {
    Store.updateList('todo_items', (list) => list.filter((t) => t.id !== id));
  },
};

/* ---------- 首页卡片渲染 ---------- */
/**
 * 渲染首页的「今日待办」卡片。返回 { html, bind(body) }。
 * body 需来自 renderHome 注入的容器，用于绑定事件。
 */
function renderHomeTodoCard() {
  const today = Utils.today();
  const list = Todo.getByDate(today);
  const undone = Todo.undoneCount(today);

  let inner;
  if (list.length === 0) {
    inner = `<div class="empty-hint">今天还没有待办，点 + 添加。</div>`;
  } else {
    inner = `<div class="todo-list">`;
    list.forEach((t) => {
      inner += `
        <div class="todo-item ${t.done ? 'done' : ''}" data-id="${t.id}">
          <label class="todo-check" title="${t.done ? '标记为未完成' : '标记为已完成'}">
            <input type="checkbox" data-act="todo-toggle" ${t.done ? 'checked' : ''}>
          </label>
          <div class="todo-title">${t.title}</div>
          <button class="btn ghost small" data-act="todo-del" title="删除">×</button>
        </div>`;
    });
    inner += `</div>`;
  }

  return {
    html: `
      <div class="card">
        <div class="card-title">
          <span>今日待办</span>
          <span class="sub">${undone > 0 ? `还有 ${undone} 项未完成` : list.length ? '全部完成 🎉' : '—'}</span>
        </div>
        ${inner}
        <button class="btn small" id="todo-add" style="margin-top:8px">+ 添加待办</button>
      </div>`,
    bind(body) {
      // 勾选完成/取消
      body.querySelectorAll('[data-act="todo-toggle"]').forEach((chk) => {
        chk.addEventListener('change', () => {
          const itemEl = chk.closest('.todo-item');
          Todo.toggle(itemEl.getAttribute('data-id'));
          renderHome();
        });
      });
      // 删除
      body.querySelectorAll('[data-act="todo-del"]').forEach((btn) => {
        btn.addEventListener('click', (e) => {
          e.stopPropagation();
          const id = btn.closest('.todo-item').getAttribute('data-id');
          const item = Todo.getItems().find((t) => t.id === id);
          if (!item) return;
          Modal.confirm({
            title: '删除待办',
            message: `确定删除「${item.title}」吗？`,
            onOk: () => {
              Todo.remove(id);
              renderHome();
            },
          });
        });
      });
      // 新增
      const addBtn = body.querySelector('#todo-add');
      if (addBtn) addBtn.addEventListener('click', () => openTodoAddModal());
    },
  };
}

function openTodoAddModal() {
  const today = Utils.today();
  Modal.open({
    title: '添加今日待办',
    body: `
      <div class="field"><label>日期</label><input type="date" id="todo-date" value="${today}"></div>
      <div class="field"><label>待办内容</label><input type="text" id="todo-title" placeholder="如 交作业"></div>
      <div class="field"><label>备注（可选）</label><input type="text" id="todo-note"></div>
    `,
    confirmText: '添加',
    onConfirm() {
      const title = document.getElementById('todo-title').value.trim();
      if (!title) { alert('请输入待办内容'); return false; }
      const date = document.getElementById('todo-date').value || today;
      Todo.add(date, title, document.getElementById('todo-note').value.trim());
      renderHome();
    },
  });
}