/* ===== 页面主题切换 =====
 * 三套风格：apple-light 苹果白色备忘录 / apple-dark 苹果夜间黑 / notion Notion 笔记风。
 * 实现：<html data-theme="key"> + style.css 中三套 CSS 变量；JS 侧全部使用 var(--xxx) 字符串，无颜色判断。
 * 持久化：localStorage 'app_theme'（Store 格式，JSON 字符串）；index.html <head> 有防闪白内联脚本先挂属性。
 */

const THEMES = [
  { key: 'apple-light', label: '苹果白 · 备忘录', dot: '#6b7984' },
  { key: 'apple-dark', label: '苹果黑 · 夜间', dot: '#0a84ff' },
  { key: 'notion', label: 'Notion · 笔记', dot: '#2383e2' },
];

const Theme = {
  key: 'apple-light',

  init() {
    this.apply(Store.get('app_theme', 'apple-light'));
  },

  /** 切换主题：校验 key → 挂 data-theme → 持久化。 */
  apply(key) {
    if (!THEMES.some((t) => t.key === key)) key = 'apple-light';
    this.key = key;
    document.documentElement.setAttribute('data-theme', key);
    try {
      Store.set('app_theme', key);
    } catch (e) { /* 存储失败不影响本次切换 */ }
  },

  /** 主题菜单项 HTML（色点 + 名称 + 当前项 ✓）。 */
  menuHtml() {
    return THEMES.map((t) => `
      <div class="theme-item" data-theme-key="${t.key}">
        <span class="theme-dot" style="background:${t.dot}"></span>
        <span>${t.label}</span>
        ${t.key === this.key ? '<span class="theme-check">✓</span>' : ''}
      </div>`).join('');
  },
};

Theme.init();
