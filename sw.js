/* LC 资产管家 Service Worker (Network-First HTML Shell · V7.0.2)
 * 说明：直接覆盖 GitHub Pages 仓库根目录的原 sw.js 即可，后续只需更新 index.html 就会自动拿到新版。
 * 绝不拦截 GitHub Gist API，也绝不触碰 localStorage / sessionStorage / IndexedDB。
 */
const CACHE_NAME = 'lc-ledger-shell-v7.0.2';

self.addEventListener('install', event => {
  self.skipWaiting();
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // 放行跨域请求（如 GitHub Gist 云同步 API）
  if (url.origin !== self.location.origin) return;

  // 带显式检查更新 / 防缓存参数时直连网络
  if (url.searchParams.has('_t') || url.searchParams.has('_v')) return;

  const isHtmlNav = req.mode === 'navigate'
    || (req.headers.get('accept') || '').includes('text/html')
    || url.pathname.endsWith('/')
    || url.pathname.endsWith('.html');

  if (isHtmlNav) {
    // Network-First：联网优先拿最新 index.html，断网再回退离线缓存
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then(resp => {
          if (resp && resp.ok && resp.type === 'basic') {
            const copy = resp.clone();
            caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
          }
          return resp;
        })
        .catch(() => caches.match(req).then(cached => cached || caches.match('./index.html') || caches.match('./')))
    );
    return;
  }

  // 同源静态资源（图标、manifest）：Stale-While-Revalidate
  event.respondWith(
    caches.match(req).then(cached => {
      const netFetch = fetch(req).then(resp => {
        if (resp && resp.ok && resp.type === 'basic') {
          const copy = resp.clone();
          caches.open(CACHE_NAME).then(c => c.put(req, copy)).catch(() => {});
        }
        return resp;
      }).catch(() => cached);
      return cached || netFetch;
    })
  );
});
