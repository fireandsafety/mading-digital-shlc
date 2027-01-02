/* sw.js — Service worker Mading Digital SHLC.
 * Tujuan: aplikasi tetap terbuka saat sinyal buruk/offline (kerangka aplikasi di-cache); data tetap dari cache SWR di aplikasi.
 * TIDAK PERNAH menyentuh: panggilan API (POST / Apps Script / /exec), halaman bertoken (tv.html, dokter.html), maupun sumber lintas-situs selain font.
 * Strategi: jaringan dulu (selalu versi terbaru bila online), jatuh ke cache bila gagal/lambat (> 3,5 dtk). Naikkan VERSI untuk membersihkan cache lama. */
const VERSI = 'v8';
const CACHE = 'mading-shell-' + VERSI, CACHE_FONT = 'mading-font-' + VERSI;
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'css/app.css', 'js/config.js', 'js/ai-setup.js', 'js/core.js', 'js/parsers.js', 'js/tvview.js', 'js/views/dashboard.js', 'js/views/jadwal.js', 'js/views/jadwal-input.js', 'js/views/konten.js', 'js/views/referensi.js', 'js/views/admin.js', 'js/views/tvkiosk.js', 'js/app.js', 'js/pwa.js', 'js/reveal.js', 'js/ux.js', 'img/icon-32.png', 'img/icon-180.png', 'img/icon-192.png', 'img/icon-512.png', 'img/logo-siloam.png'];
const LEWATI = /(^|\/)(tv|dokter)\.html$|\/exec$|\/macros\//;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(SHELL.map((u) => c.add(new Request(u, { cache: 'reload' }))))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE && k !== CACHE_FONT).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

function jaringanDulu(req, cadangan) {
  return new Promise((selesai) => {
    let tuntas = false; const beres = (r) => { if (!tuntas) { tuntas = true; selesai(r); } };
    const pakaiCache = () => caches.match(req, { ignoreSearch: !!cadangan }).then((c) => c || (cadangan ? caches.match(cadangan) : null)).then((c) => { if (c) beres(c); });
    const t = setTimeout(pakaiCache, 3500);
    fetch(req).then((r) => { clearTimeout(t); if (r && r.ok && r.type === 'basic') { const salin = r.clone(); caches.open(CACHE).then((c) => c.put(req, salin)); } beres(r); }).catch(() => { clearTimeout(t); pakaiCache().then(() => beres(Response.error())); });
  });
}
function font(req) {
  return caches.open(CACHE_FONT).then((c) => c.match(req).then((ada) => { const ambil = fetch(req).then((r) => { if (r && (r.ok || r.type === 'opaque')) c.put(req, r.clone()); return r; }).catch(() => ada); return ada || ambil; }));
}
self.addEventListener('fetch', (e) => {
  const req = e.request; if (req.method !== 'GET') return;
  const u = new URL(req.url);
  if (u.origin !== self.location.origin) { if (u.hostname === 'fonts.googleapis.com' || u.hostname === 'fonts.gstatic.com') e.respondWith(font(req)); return; }
  if (LEWATI.test(u.pathname)) return;
  e.respondWith(jaringanDulu(req, req.mode === 'navigate' ? 'index.html' : ''));
});
