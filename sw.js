/* Keeps the app's own files on the phone so it opens without internet.
   Only app files are cached here; the salary entries live in the phone's storage (localStorage) and are never touched by this file.
   Online: the newest files are fetched first, always checked with the server (so an update arrives, also on a refresh); offline: the kept copy is used. */
const VER = 'salrec-2.7.1';
const CORE = ['./', 'index.html', 'manifest.webmanifest', 'css/fonts.css', 'css/style.css',
  'js/i18n.js', 'js/calc.js', 'js/personal.js', 'js/store.js', 'js/pdf.js', 'js/orderread.js', 'lib/pdfjs/pdf.min.js', 'lib/pdfjs/pdf.worker.min.js', 'js/face.js', 'js/xlimport.js', 'js/ui.js',
  'lib/xlsx.full.min.js', 'lib/qrcode.js', 'lib/html2canvas.min.js', 'lib/jspdf.umd.min.js',
  'fonts/noto-sans-kannada-kannada-400-normal.woff2', 'fonts/noto-sans-kannada-kannada-600-normal.woff2', 'fonts/noto-sans-kannada-kannada-700-normal.woff2',
  'fonts/noto-sans-latin-400-normal.woff2', 'fonts/noto-sans-latin-600-normal.woff2', 'fonts/noto-sans-latin-700-normal.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png'];
/* the face files are large (about 10 MB); they are kept the first time attendance with face check is used */
self.addEventListener('install', e => { e.waitUntil(caches.open(VER).then(c => c.addAll(CORE)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('salrec-') && k !== VER).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const r = e.request; if (r.method !== 'GET' || new URL(r.url).origin !== location.origin) return;
  /* sw.js itself always goes to the server, so "check for a new version" never answers from the kept copy */
  if (new URL(r.url).pathname.slice(-6) === '/sw.js') return;
  e.respondWith(fetch(r, { cache: 'no-cache' }).then(res => { if (res && res.ok) { const cp = res.clone(); caches.open(VER).then(c => c.put(r, cp)); } return res; })
    .catch(() => caches.match(r, { ignoreSearch: true }).then(m => m || (r.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
});
