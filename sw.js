// 오프라인에서도 혼자 하기·둘이 하기가 되도록 캐시. 온라인이면 항상 새 버전을 먼저 받는다.
const VERSION = '1.13.2';
const CACHE = 'omok-' + VERSION;
const CORE = ['./', 'index.html', 'css/style.css', 'fonts/jua/jua.css', 'manifest.webmanifest', 'icons/icon-192-1225.png',
  'js/main.js', 'js/version.js', 'js/store.js', 'js/data.js', 'js/audio.js', 'js/musicbtn.js', 'js/scenes.js', 'js/fx.js', 'js/boardview.js', 'js/boardfx.js', 'js/game.js',
  'js/aiclient.js', 'js/ai-worker.js', 'js/online.js', 'js/cloud.js', 'js/sync.js', 'js/fbconfig.js', 'vendor/firebase.js', 'js/art.js', 'js/photo.js', 'js/lessons.js', 'js/engine/table.js', 'js/account.js', 'js/engine/core.js', 'js/engine/ai.js', 'js/engine/levels.js', 'js/engine/rules.js', 'js/engine/magic.js', 'js/rulecards.js'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(CORE)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k.startsWith('omok-') && k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== location.origin) return;
  e.respondWith(
    fetch(req).then(res => {
      if (res.ok && res.type === 'basic') { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
      return res;
    }).catch(() => caches.match(req, { ignoreSearch: true }).then(r => r || caches.match('index.html')))
  );
});
