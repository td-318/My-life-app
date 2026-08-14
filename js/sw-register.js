// 注册 Service Worker：仅在安全上下文（https 或 localhost）下注册，
// 本地 file:// 双击打开时自动跳过，不报错。
(function () {
  if ('serviceWorker' in navigator &&
      (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    window.addEventListener('load', function () {
      navigator.serviceWorker.register('./sw.js');
    });
  }
})();
