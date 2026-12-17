// Novelist Workshop (NW) — service worker: makes the app work offline after the first visit.
// When you publish a new version, change VERSION so browsers pick up the update.
const VERSION = 'inkfold-v1.10.3';
const FONTS = 'inkfold-fonts';
const SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png', './icons/icon-maskable-512.png', './dict/th_TH.dic', './sample/map-london-1872.jpg', './sample/dore-over-london-by-rail-1872.jpg', './sample/portrait-thomas.jpg', './sample/portrait-arthur.jpg', './sample/portrait-eleanor.jpg', './sample/portrait-ollie.jpg', './sample/shop-elwood.jpg', './sample/map-southwark-illustrated.jpg'];
// 1.7.0: fonts used by the app and by PDF export are cached at install time, so every feature works offline after the first visit
const FONT_CSS = [
  'https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+Thai:wght@400;500;600&family=Noto+Serif+Thai:wght@400;600;700&family=Cormorant+Garamond:ital,wght@0,600;0,700;1,500&display=swap',
  'https://fonts.googleapis.com/css2?family=Sarabun:ital,wght@0,400;0,700;1,400&display=swap'
];
async function cacheFonts() {
  const c = await caches.open(FONTS);
  for (const u of FONT_CSS) {
    try {
      const r = await fetch(u);
      if (!r.ok) continue;
      const css = await r.clone().text();
      await c.put(u, r);
      const files = [...css.matchAll(/url\((https:\/\/fonts\.gstatic\.com\/[^)]+)\)/g)].map(m => m[1]);
      await Promise.all(files.map(f => c.match(f).then(hit => hit || fetch(f).then(x => { if (x.ok) return c.put(f, x); }))));
    } catch (err) { /* offline during install: fonts are cached later on first use */ }
  }
}

self.addEventListener('install', e => {
  e.waitUntil(Promise.all([caches.open(VERSION).then(c => c.addAll(SHELL)), cacheFonts()]).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== FONTS).map(k => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // Google Fonts: serve from cache, refresh in the background
  if (url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com') {
    e.respondWith(caches.open(FONTS).then(async c => {
      const hit = await c.match(req, { ignoreVary: true }) || await c.match(req.url, { ignoreVary: true });
      const net = fetch(req).then(r => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
      return hit || net;
    }));
    return;
  }
  if (url.origin !== location.origin) return;

  // The page itself: try the network first so updates arrive, fall back to the cached copy offline
  if (req.mode === 'navigate') {
    e.respondWith(fetch(req)
      .then(r => { const copy = r.clone(); caches.open(VERSION).then(c => c.put('./index.html', copy)); return r; })
      .catch(() => caches.match('./index.html')));
    return;
  }

  e.respondWith(caches.match(req).then(hit => hit || fetch(req)));
});
