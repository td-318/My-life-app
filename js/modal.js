/* ===== 通用弹窗组件 =====
 * 1) open({ title, bodyHTML, onSubmit }) —— 普通弹窗：body 用 HTML，底部有"取消/确定"。
 *    点确定时调用 onSubmit()，返回 true 表示已处理关闭；返回 false 或 Promise<false> 表示校验失败不关闭。
 * 2) confirm(title, message, { onOk, onCancel, okText, danger }) —— 二次确认弹窗。
 * 3) promptCard(...) 在 modal.js 中作为辅助：用于渲染通用表单，见 buildFormHelpers。
 */

const Modal = {
  mask: null,
  box: null,

  init() {
    this.mask = document.getElementById('modalMask');
    this.box = document.getElementById('modalBox');
  },

  show() {
    this.mask.style.display = 'flex';
  },
  hide() {
    this.mask.style.display = 'none';
    this.box.innerHTML = '';
  },

  /**
   * 打开一个普通弹窗。
   * @param opts { title, body(html string), confirmText, onConfirm(fn), onCancel(fn), footerBare }
   */
  open(opts) {
    const confirmText = opts.confirmText || '保存';
    let newHtml = `
      <div class="modal-head">
        <h3>${opts.title}</h3>
        <button class="modal-close" data-act="cancel">&times;</button>
      </div>
      <div class="modal-body">${opts.body}</div>
      <div class="modal-foot">
        <button class="btn" data-act="cancel">取消</button>
        <button class="btn primary" data-act="confirm">${confirmText}</button>
      </div>`;
    this.box.innerHTML = newHtml;
    this.show();

    const close = () => this.hide();
    this.box.querySelector('[data-act="cancel"]').onclick = () => {
      if (opts.onCancel) opts.onCancel();
      close();
    };
    this.box.querySelector('[data-act="confirm"]').onclick = async () => {
      // 支持同步或异步 onConfirm；返回 false 则不关闭
      const result = opts.onConfirm ? await opts.onConfirm() : true;
      if (result === false) return;
      close();
    };
  },

  /**
   * 二次确认删除/危险操作弹窗。
   */
  confirm(opts) {
    const { title, message, onOk, okText } = opts;
    const btnClass = opts.danger === false ? '' : ' danger';
    this.box.innerHTML = `
      <div class="modal-head">
        <h3>${title || '确认'}</h3>
        <button class="modal-close" data-act="cancel">&times;</button>
      </div>
      <div class="modal-body">${message}</div>
      <div class="modal-foot">
        <button class="btn" data-act="cancel">取消</button>
        <button class="btn${btnClass}" data-act="ok">${okText || '删除'}</button>
      </div>`;
    this.show();
    const close = () => this.hide();
    this.box.querySelector('[data-act="cancel"]').onclick = () => {
      if (opts.onCancel) opts.onCancel();
      close();
    };
    this.box.querySelector('[data-act="ok"]').onclick = () => {
      if (onOk) onOk();
      close();
    };
  },
};

/* 初始化 */
Modal.init();
