/* ===== 页面主题切换 =====
 * 三套风格：apple-light 暖米色 / apple-dark 苹果夜间黑 / notion 苹果白。
 * 实现：<html data-theme="key"> + style.css 中三套 CSS 变量；JS 侧全部使用 var(--xxx) 字符串，无颜色判断。
 * 持久化：localStorage 'app_theme'（Store 格式，JSON 字符串）；index.html <head> 有防闪白内联脚本先挂属性。
 *
 * 阶段 30：自定义主题编辑器。
 * 「我的主题」= 一个底色主题 base（未编辑的次级变量全取自 base 块）+ 一组核心变量覆盖 colors（内联 setProperty）。
 * colors 在保存时一次性算好（含 accent 的派生色），应用侧（防闪白脚本 / apply）只照抄，无运行时颜色计算。
 * 注意（阶段 20 教训）：颜色工具函数全部挂在 Theme 对象上，不新增顶层全局名。
 */

const THEMES = [
  { key: 'apple-light', label: '暖米色', dot: '#8c7448' },
  { key: 'apple-dark', label: '苹果黑 · 夜间', dot: '#0a84ff' },
  { key: 'notion', label: '苹果白', dot: '#2383e2' },
];

/* 可自定义的主色（编辑器按组分列展示；22 项，均为三底色主题中 hex 的「主色」） */
const THEME_EDITABLE_GROUPS = [
  {
    title: '基础与卡片',
    fields: [
      { key: '--bg', label: '页面背景' },
      { key: '--panel', label: '卡片底色' },
      { key: '--border', label: '描边' },
      { key: '--text', label: '正文字' },
      { key: '--text-dim', label: '次级文字' },
      { key: '--field-bg', label: '输入框底' },
      { key: '--chip-bg', label: '标签底' },
    ],
  },
  {
    title: '强调色',
    fields: [{ key: '--accent', label: '强调色' }],
  },
  {
    title: '语义色',
    fields: [
      { key: '--green', label: '成功·训练' },
      { key: '--red', label: '警示·超支' },
      { key: '--amber', label: '星级·今日圈' },
      { key: '--purple', label: '分类·心情' },
    ],
  },
  {
    title: '侧栏',
    fields: [
      { key: '--sidebar-bg', label: '侧栏底色' },
      { key: '--sidebar-text', label: '侧栏文字' },
      { key: '--sidebar-dim', label: '侧栏次级文字' },
    ],
  },
  {
    title: '心情纸面与日历',
    fields: [
      { key: '--paper-bg', label: '纸面底' },
      { key: '--paper-border', label: '纸面描边' },
      { key: '--paper-focus-bg', label: '聚焦底' },
      { key: '--paper-focus-border', label: '聚焦描边' },
      { key: '--mood-card-bg', label: '心情卡底' },
      { key: '--mood-card-border', label: '心情卡描边' },
      { key: '--cal-cell-bg', label: '日历格底' },
    ],
  },
];

/* 编辑器可编辑主色的扁平 key 列表（供取初值/读值） */
const THEME_EDITABLE_KEYS = THEME_EDITABLE_GROUPS.reduce((acc, g) => acc.concat(g.fields.map((f) => f.key)), []);

/* 派生色 key（保存时由 computeColors 生成，与主色一起写入 colors） */
const THEME_DERIVED_KEYS = [
  '--accent-hover', '--accent-soft', '--on-accent', '--nav-active-text',
  '--green-soft', '--red-soft', '--amber-soft', '--amber-text',
];

/* 自定义主题可能写入的全部内联变量（主色 + 派生色；用于清除覆盖时精确移除） */
const THEME_CUSTOM_VARS = THEME_EDITABLE_KEYS.concat(THEME_DERIVED_KEYS);

const Theme = {
  key: 'apple-light',

  init() {
    this.apply(Store.get('app_theme', 'apple-light'));
  },

  /* ---------- 颜色工具（纯函数，不依赖 DOM） ---------- */
  hexToRgb(hex) {
    let h = String(hex || '').replace('#', '');
    if (h.length === 3) h = h.split('').map((c) => c + c).join('');
    const n = parseInt(h, 16);
    if (isNaN(n)) return [0, 0, 0];
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
  },

  rgbToHex(rgb) {
    return '#' + rgb.map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  },

  /** 相对亮度（WCAG），0-1，用于判定该色上压白字还是深字。 */
  luminance(hex) {
    const lin = this.hexToRgb(hex).map((v) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  },

  /** 把 hex 按比例变暗（factor<1）或变亮（factor>1）。 */
  darken(hex, factor) {
    return this.rgbToHex(this.hexToRgb(hex).map((v) => v * factor));
  },

  /** 该 hex 色作为底色时应压上的文字色（浅底深字 / 深底白字）。 */
  contrastOn(hex) {
    return this.luminance(hex) >= 0.5 ? '#1d1d1f' : '#ffffff';
  },

  /** 把任意 CSS 颜色值归一化为 #rrggbb。 */
  toHex(value) {
    const v = String(value || '').trim();
    if (/^#[0-9a-fA-F]{6}$/.test(v)) return v.toLowerCase();
    if (/^#[0-9a-fA-F]{3}$/.test(v)) return v.toLowerCase().replace(/[0-9a-f]/g, (c) => c + c);
    const m = v.match(/rgba?\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)/);
    if (m) return this.rgbToHex([+m[1], +m[2], +m[3]]);
    return '#000000';
  },

  /* ---------- 应用与覆盖 ---------- */
  /** 读已保存的自定义主题；未保存返回 null。 */
  getCustom() {
    return Store.get('app_custom_theme', null);
  },

  /** 清除 html 上的全部自定义内联变量覆盖。 */
  clearCustomOverrides() {
    THEME_CUSTOM_VARS.forEach((v) => document.documentElement.style.removeProperty(v));
  },

  /** 把一组 CSS 变量（name→value）以内联方式写到 <html> 上。 */
  applyOverrides(colors) {
    if (!colors) return;
    Object.keys(colors).forEach((k) => document.documentElement.style.setProperty(k, colors[k]));
  },

  /** 由 base + 主色对象（22 键）算出完整 colors 对象（主色 + 8 个派生色）。 */
  computeColors(base, edited) {
    const accent = edited['--accent'];
    const soft = (hex) => 'rgba(' + this.hexToRgb(hex).join(',') + ',0.14)';
    const colors = Object.assign({}, edited, {
      '--accent-hover': this.darken(accent, 0.82),
      '--accent-soft': soft(accent),
      '--on-accent': this.contrastOn(accent),
      '--green-soft': soft(edited['--green']),
      '--red-soft': soft(edited['--red']),
      '--amber-soft': soft(edited['--amber']),
      '--amber-text': edited['--amber'],
    });
    // apple-light / apple-dark 的导航激活底色 = var(--accent)，文字需跟随；notion 是浅灰底不跟 accent，不覆盖。
    if (base !== 'notion') colors['--nav-active-text'] = colors['--on-accent'];
    return colors;
  },

  /** 实时预览：只改 data-theme + 内联覆盖，不改 Theme.key、不写 localStorage。 */
  previewCustom(base, edited) {
    const colors = this.computeColors(base, edited);
    document.documentElement.setAttribute('data-theme', base);
    this.clearCustomOverrides();
    this.applyOverrides(colors);
  },

  /** 切换主题：校验 key → 挂 data-theme（custom 再叠内联覆盖）→ 持久化 → 刷新菜单。 */
  apply(key) {
    if (key !== 'custom' && !THEMES.some((t) => t.key === key)) key = 'apple-light';
    this.key = key;
    if (key === 'custom') {
      const c = this.getCustom();
      document.documentElement.setAttribute('data-theme', c ? c.base : 'apple-light');
      this.clearCustomOverrides();
      this.applyOverrides(c ? c.colors : null);
    } else {
      this.clearCustomOverrides();
      document.documentElement.setAttribute('data-theme', key);
    }
    try {
      Store.set('app_theme', key);
    } catch (e) { /* 存储失败不影响本次切换 */ }
    this.refreshMenu();
  },

  /** 若首页主题菜单已渲染，刷新其内容（勾选/「我的主题」项随当前主题更新）。 */
  refreshMenu() {
    const menu = document.getElementById('theme-menu');
    if (menu) menu.innerHTML = this.menuHtml();
  },

  /** 主题菜单项 HTML（三套底色 + 已保存的「我的主题」+ 分隔线 + 编辑器入口）。 */
  menuHtml() {
    const base = THEMES.map((t) => `
      <div class="theme-item" data-theme-key="${t.key}">
        <span class="theme-dot" style="background:${t.dot}"></span>
        <span>${t.label}</span>
        ${t.key === this.key ? '<span class="theme-check">✓</span>' : ''}
      </div>`).join('');

    const custom = this.getCustom();
    let customHtml = '';
    if (custom) {
      const dot = (custom.colors && custom.colors['--accent']) || '#8c7448';
      customHtml = `
        <div class="theme-item" data-theme-key="custom">
          <span class="theme-dot" style="background:${dot}"></span>
          <span>我的主题</span>
          ${this.key === 'custom' ? '<span class="theme-check">✓</span>' : ''}
        </div>`;
    }

    return base + customHtml + `
      <div class="theme-sep"></div>
      <div class="theme-item theme-custom-edit" data-act="theme-custom">
        <span class="theme-dot theme-dot-rainbow"></span>
        <span>🎨 自定义主题…</span>
      </div>`;
  },

  /** 打开自定义主题编辑器弹窗。 */
  openEditor() {
    const custom = this.getCustom();

    // 初始底色：正在用自定义主题则取其 base；否则用当前主题 key
    let base = 'apple-light';
    if (this.key === 'custom' && custom) base = custom.base;
    else if (THEMES.some((t) => t.key === this.key)) base = this.key;

    // 初始主色：优先取已存自定义色；否则读当前主题的计算值
    const initial = {};
    THEME_EDITABLE_KEYS.forEach((key) => {
      const saved = custom && custom.colors && custom.colors[key];
      const computed = getComputedStyle(document.documentElement).getPropertyValue(key);
      initial[key] = this.toHex(saved || computed);
    });

    const prevKey = this.key;
    let curBase = base;
    const self = this;

    const body = `
      <div class="theme-editor">
        <div class="theme-editor-label">底色主题（决定未编辑的次级配色）</div>
        <div class="theme-editor-base">
          ${THEMES.map((t) => `
            <button type="button" class="theme-base-chip ${t.key === base ? 'on' : ''}" data-base="${t.key}">
              <span class="theme-dot" style="background:${t.dot}"></span>${t.label}
            </button>`).join('')}
        </div>
        ${THEME_EDITABLE_GROUPS.map((g) => `
          <div class="theme-editor-group-title">${g.title}</div>
          ${g.fields.map((e) => `
            <div class="theme-editor-row" data-var="${e.key}">
              <label>${e.label}</label>
              <input type="color" class="theme-color-input" data-var="${e.key}" value="${initial[e.key]}">
              <input type="text" class="theme-hex-input" data-var="${e.key}" value="${initial[e.key]}">
            </div>`).join('')}
        `).join('')}
        <button type="button" class="btn ghost theme-reset" id="theme-reset">恢复默认</button>
      </div>`;

    Modal.open({
      title: '自定义主题',
      body,
      confirmText: '保存',
      onConfirm() {
        const edited = readEdited();
        for (const k in edited) {
          if (!/^#[0-9a-fA-F]{6}$/.test(edited[k])) {
            alert('请填写合法的 #RRGGBB 颜色');
            return false;
          }
        }
        const colors = self.computeColors(curBase, edited);
        try { Store.set('app_custom_theme', { base: curBase, colors }); } catch (e) {}
        self.apply('custom');
        return true;
      },
      onCancel() {
        self.apply(prevKey);
      },
    });

    const box = Modal.box;

    const readEdited = () => {
      const edited = {};
      box.querySelectorAll('.theme-editor-row').forEach((row) => {
        const v = row.getAttribute('data-var');
        edited[v] = row.querySelector('.theme-color-input').value;
      });
      return edited;
    };

    // 底色 chip 切换
    box.querySelectorAll('.theme-base-chip').forEach((chip) => {
      chip.onclick = () => {
        curBase = chip.getAttribute('data-base');
        box.querySelectorAll('.theme-base-chip').forEach((c) => c.classList.toggle('on', c === chip));
        self.previewCustom(curBase, readEdited());
      };
    });

    // 颜色 input（取色器）→ 回写 hex 文本框 + 实时预览
    box.querySelectorAll('.theme-color-input').forEach((inp) => {
      inp.addEventListener('input', () => {
        inp.closest('.theme-editor-row').querySelector('.theme-hex-input').value = inp.value;
        self.previewCustom(curBase, readEdited());
      });
    });

    // hex 文本框（手输）→ 校验合法回写取色器 + 实时预览
    box.querySelectorAll('.theme-hex-input').forEach((inp) => {
      inp.addEventListener('input', () => {
        const val = inp.value.trim();
        if (/^#[0-9a-fA-F]{6}$/.test(val)) {
          inp.closest('.theme-editor-row').querySelector('.theme-color-input').value = val;
          self.previewCustom(curBase, readEdited());
        }
      });
    });

    // 恢复默认：清除自定义主题，回到当前底色标准主题
    box.querySelector('#theme-reset').onclick = () => {
      try { Store.remove('app_custom_theme'); } catch (e) {}
      self.apply(curBase);
      Modal.hide();
    };
  },
};

Theme.init();
