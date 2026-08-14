/* ===== 通用工具函数：日期、id、格式化 ===== */

const Utils = {
  /** 生成唯一 id（时间戳 + 随机数）。 */
  uid() {
    return (
      Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
    );
  },

  /** 把 Date 或 date 字符串补全为 'YYYY-MM-DD' 完整日期串。 */
  toDateStr(d) {
    if (d instanceof Date) {
      const y = d.getFullYear();
      const m = String(d.getMonth() + 1).padStart(2, '0');
      const day = String(d.getDate()).padStart(2, '0');
      return `${y}-${m}-${day}`;
    }
    if (typeof d === 'string') {
      // 已含日期部分则取前 10 位
      if (d.length >= 10) return d.slice(0, 10);
      const date = new Date(d);
      if (!isNaN(date.getTime())) return this.toDateStr(date);
    }
    return this.toDateStr(new Date());
  },

  /** 今天的 'YYYY-MM-DD'。 */
  today() {
    return this.toDateStr(new Date());
  },

  /** 在 dateStr（YYYY-MM-DD）基础上加 offset 天。 */
  addDays(dateStr, offset) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    date.setDate(date.getDate() + offset);
    return this.toDateStr(date);
  },

  /** 根据日期串计算星期几，1-7（周一到周日）。 */
  weekdayOf(dateStr) {
    const [y, m, d] = dateStr.split('-').map(Number);
    const date = new Date(y, m - 1, d);
    const jsDay = date.getDay(); // 0=周日
    return jsDay === 0 ? 7 : jsDay;
  },

  /** 星期中文名。 */
  weekNames() {
    return ['周一', '周二', '周三', '周四', '周五', '周六', '周日'];
  },
  weekName(weekday) {
    return this.weekNames()[weekday - 1];
  },

  /** 当前时间 'HH:MM'。 */
  nowTime() {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  },

  /** 转义 HTML 特殊字符（用于把用户文本安全地拼进 innerHTML / textarea）。 */
  esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  },

  /** 用于展示的日期标题，如 '周三 · 2026-08-13'。 */
  dateTitle(dateStr) {
    const w = this.weekdayOf(dateStr);
    return `${this.weekName(w)} · ${dateStr}`;
  },

  /** 简单的归一化 id（保留原 id 的字符串唯一性，防止与数字冲突）。 */
  normId(id) {
    return String(id);
  },

  /**
   * 生成一个空心圆环（SVG）。用于"摄入热量 / 限额"这类环形进度。
   * @param opts { size(px), thickness(px), pct(0-100), over(bool 是否超限), color, trackColor }
   *   空心：圆环中间不写字，调用方可在外面叠加文字。
   */
  ringSVG(opts = {}) {
    const size = opts.size || 140;
    const t = opts.thickness || 14;
    const r = (size - t) / 2;
    const c = 2 * Math.PI * r; // 周长
    const pct = Math.max(0, Math.min(100, opts.pct || 0));
    const filled = (c * pct) / 100;
    const color = opts.color || (opts.over ? 'var(--red)' : 'var(--accent)');
    const track = opts.trackColor || 'var(--border)';
    return `
      <svg class="ring" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}" style="transform:rotate(-90deg)">
        <circle cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none" stroke="${track}" stroke-width="${t}"/>
        <circle class="ring-fill" cx="${size / 2}" cy="${size / 2}" r="${r}" fill="none"
          stroke="${color}" stroke-width="${t}" stroke-linecap="round"
          stroke-dasharray="${filled} ${c}" stroke-dashoffset="0"/>
      </svg>`;
  },
};
