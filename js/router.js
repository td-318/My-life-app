/* ===== 路由：左侧导航切换右侧内容区 =====
 * 每个模块暴露一个全局函数 render 到 Router.views，切换时调用。
 * 切换为局部刷新，无整页跳转。
 */

const Router = {
  main: null,
  current: null,
  views: {}, // { moduleName: renderFn }

  init() {
    this.main = document.getElementById('main');
    this.sidebarDate = document.getElementById('sidebarDate');

    // 导航点击绑定
    document.querySelectorAll('.nav-item').forEach((el) => {
      el.addEventListener('click', () => {
        this.go(el.getAttribute('data-module'));
        this.closeDrawer();
      });
    });

    // 移动端抽屉：菜单按钮切换、点遮罩收起（桌面端这些元素 display:none，逻辑无副作用）
    const menuBtn = document.getElementById('menu-btn');
    const drawerMask = document.getElementById('drawerMask');
    if (menuBtn) menuBtn.addEventListener('click', () => this.toggleDrawer());
    if (drawerMask) drawerMask.addEventListener('click', () => this.closeDrawer());

    // 默认进入首页
    this.go('home');
  },

  /** 打开/收起移动端抽屉。 */
  toggleDrawer() {
    const sidebar = document.getElementById('sidebar');
    const mask = document.getElementById('drawerMask');
    if (!sidebar) return;
    const open = sidebar.classList.toggle('open');
    if (mask) mask.classList.toggle('open', open);
  },

  /** 收起移动端抽屉（导航跳转后 / 点遮罩时）。 */
  closeDrawer() {
    const sidebar = document.getElementById('sidebar');
    const mask = document.getElementById('drawerMask');
    if (sidebar) sidebar.classList.remove('open');
    if (mask) mask.classList.remove('open');
  },

  /** 注册某模块的渲染函数。 */
  register(name, renderFn) {
    this.views[name] = renderFn;
  },

  /** 切换到指定模块。 */
  go(name) {
    if (!this.views[name]) {
      console.warn('未知模块', name);
      return;
    }
    this.current = name;
    // 追番 FAB 只属于追番模块：切到其它模块时移除，避免残留在 #app 遮挡记账/日程的 FAB 或出现在无关页面右下角
    if (name !== 'anime') {
      const animeFab = document.getElementById('anime-add');
      if (animeFab) animeFab.remove();
    }
    // 更新导航高亮
    document.querySelectorAll('.nav-item').forEach((el) => {
      el.classList.toggle('active', el.getAttribute('data-module') === name);
    });
    // 更新侧边栏日期
    if (this.sidebarDate) this.sidebarDate.textContent = Utils.dateTitle(Utils.today());
    // 渲染模块内容
    this.views[name]();
  },
};