/* LC 资产管家 Service Worker (Instant Cache-First + Silent Update · V7.0.2-fast)
 * 策略：HTML 主文档走 Stale-While-Revalidate（本地秒开 + 后台静默拉新版）
 * - 点开 App 直接读本机缓存，0 毫秒秒开，彻底告别白屏等网。
 * - 同时后台静默向 GitHub Pages 拉最新 index.html 写入缓存，下次打开即新版；
 *   想立刻拉新版也可在「系统设置 → 线上程序更新」点一键更新。
 * - 绝不拦截 GitHub Gist API，也绝不触碰 localStorage / sessionStorage / IndexedDB。
 */
const CACHE_NAME = 'lc-ledger-shell-v7.0.2-fast';

function getShellUrl() {
  return new URL('./index.html', self.registration.scope).href;
}

self.addEventListener('install', event => {
  const shellUrl = getShellUrl();
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.add(new Request(shellUrl, { cache: 'no-cache' })))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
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

  // 带显式检查更新 / 强制刷新参数时直连网络
  if (url.searchParams.has('_t') || url.searchParams.has('_v')) return;

  const isHtmlNav = req.mode === 'navigate'
    || (req.headers.get('accept') || '').includes('text/html')
    || url.pathname.endsWith('/')
    || url.pathname.endsWith('.html');

  if (isHtmlNav) {
    // Stale-While-Revalidate：有本机缓存直接秒返（零白屏），同时后台静默刷新缓存
    const shellUrl = getShellUrl();
    event.respondWith(
      caches.open(CACHE_NAME).then(cache =>
        cache.match(shellUrl).then(cached => {
          const bgUpdate = fetch(new Request(shellUrl, { cache: 'no-cache' }))
            .then(resp => {
              if (resp && resp.ok && resp.type === 'basic') {
                return cache.put(shellUrl, resp.clone()).then(() => resp);
              }
              return resp;
            })
            .catch(() => cached);

          if (cached) {
            event.waitUntil(bgUpdate.catch(() => {}));
            return cached;
          }
          return bgUpdate;
        })
      )
    );
    return;
  }

  // 同源静态资源（manifest / 图标）：同样秒读缓存 + 后台静默更新
  event.respondWith(
    caches.open(CACHE_NAME).then(cache =>
      cache.match(req).then(cached => {
        const bgUpdate = fetch(req).then(resp => {
          if (resp && resp.ok && resp.type === 'basic') {
            cache.put(req, resp.clone()).catch(() => {});
          }
          return resp;
        }).catch(() => cached);

        if (cached) {
          event.waitUntil(bgUpdate.catch(() => {}));
          return cached;
        }
        return bgUpdate;
      })
    )
  );
});
