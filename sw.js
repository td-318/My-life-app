// Service Worker —— 预缓存应用外壳，让「我的生活」可离线打开、可安装。
// 部署改版后递增 CACHE 版本号，旧缓存会在 activate 阶段自动清掉。
const CACHE = 'my-life-v1';

const PRECACHE = [
  './',
  './index.html',
  './css/style.css',
  './manifest.json',
  './js/storage.js',
  './js/utils.js',
  './js/theme.js',
  './js/modal.js',
  './js/router.js',
  './js/app.js',
  './js/sw-register.js',
  './js/modules/schedule.js',
  './js/modules/fitness.js',
  './js/modules/diet.js',
  './js/modules/anime.js',
  './js/modules/finance.js',
  './js/modules/todo.js',
  './js/modules/mood.js',
  './js/modules/home.js',
  './icons/icon.svg',
  './icons/icon-180.png',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))
    )).then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // 只处理同源请求，跨域（如记账模块的汇率 API）一律放行，不缓存。
  if (url.origin !== self.location.origin) return;

  // 导航请求：网络优先，离线时回退到缓存首页（保证部署更新能传播）。
  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req).then((res) => {
        const copy = res.clone();
        caches.open(CACHE).then((cache) => cache.put('./index.html', copy));
        return res;
      }).catch(() => caches.match('./index.html'))
    );
    return;
  }

  // 静态资源：缓存优先，未命中则联网并回填。
  e.respondWith(
    caches.match(req).then((cached) => cached || fetch(req).then((res) => {
      if (res && res.status === 200) {
        const copy = res.clone();
        caches.open(CACHE).then((cache) => cache.put(req, copy));
      }
      return res;
    }))
  );
});
