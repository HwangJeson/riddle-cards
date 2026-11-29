/* 콩콩 오목: 한 번 열면 인터넷 없이도 열리게 저장해 두는 일꾼.
   같은 저장소의 다른 게임 화면은 건드리지 않고, 오목 화면과 아이콘만 저장해요. */
const CACHE = 'kongkong-omok-7a46dab7';
const FONTS = 'kongkong-omok-fonts';
const BASE = new URL('./', self.location).pathname;          // 예: /riddle-cards/ 또는 /riddle-cards/omok/
const PAGE = new Set([BASE, BASE + 'index.html']);            // 오목 화면 주소
const ASSETS = ['manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
const ASSET_PATHS = new Set(ASSETS.map(a => BASE + a));

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE)
    .then(c => c.addAll(['./index.html'].concat(ASSETS.map(a => './' + a))))
    .then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k.startsWith('kongkong-omok-') && k !== CACHE && k !== FONTS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))]);
const isOmokClient = async id => {
  if (!id) return false;
  const c = await self.clients.get(id);
  return !!c && PAGE.has(new URL(c.url).pathname);
};

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === self.location.origin) {
    if (PAGE.has(url.pathname) && req.mode === 'navigate') {
      // 오목 화면: 인터넷이 되면 새 버전, 안 되면 저장본
      e.respondWith(withTimeout(fetch(req), 4000)
        .then(res => {
          if (res.ok) { const copy = res.clone(); caches.open(CACHE).then(c => c.put('./index.html', copy)); }
          return res;
        })
        .catch(() => caches.open(CACHE).then(c => c.match('./index.html')).then(r => r || Response.error())));
    } else if (ASSET_PATHS.has(url.pathname)) {
      e.respondWith(caches.open(CACHE).then(c => c.match(req).then(r => r || fetch(req))));
    }
    // 그 밖의 주소(다른 게임)는 손대지 않음
  } else if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(isOmokClient(e.clientId).then(mine => {
      if (!mine) return fetch(req);
      return caches.open(FONTS).then(c => c.match(req).then(hit => {
        const net = fetch(req).then(res => { if (res.ok) c.put(req, res.clone()); return res; }).catch(() => hit || Response.error());
        return hit || net;
      }));
    }));
  }
});
