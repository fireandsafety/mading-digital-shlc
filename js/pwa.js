/* pwa.js — pendaftaran service worker, notifikasi versi baru, dan tombol "Pasang aplikasi". */
(function () {
  'use strict';
  const aman = location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1';
  let tunda = null; const ios = /iphone|ipad|ipod/i.test(navigator.userAgent) && !window.MSStream, mandiri = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); tunda = e; if (window.M) window.M.Bus.emit('pwa', true); });
  window.addEventListener('appinstalled', () => { tunda = null; if (window.M) window.M.Bus.emit('pwa', false); });
  window.MadingPWA = {
    mandiri,
    bisaPasang: () => !!tunda && !mandiri(),
    petunjukIOS: () => ios && !mandiri(),
    pasang: async () => { if (!tunda) return false; tunda.prompt(); const h = await tunda.userChoice; tunda = null; return h.outcome === 'accepted'; },
  };
  function spanduk() {
    if (document.getElementById('pwa-baru')) return;
    const d = document.createElement('div'); d.id = 'pwa-baru'; d.setAttribute('role', 'status');
    d.style.cssText = 'position:fixed;left:50%;transform:translateX(-50%);bottom:calc(env(safe-area-inset-bottom,0px) + 84px);z-index:9999;background:#0f2a82;color:#fff;padding:10px 14px;border-radius:12px;box-shadow:0 6px 24px rgba(0,0,0,.25);font:600 14px system-ui,sans-serif;display:flex;gap:12px;align-items:center;max-width:92vw';
    d.innerHTML = '<span>Versi baru aplikasi tersedia.</span>'; const b = document.createElement('button'); b.textContent = 'Muat ulang'; b.style.cssText = 'background:#f5b324;color:#0a1e5e;border:0;border-radius:8px;padding:6px 12px;font:700 14px system-ui,sans-serif;cursor:pointer'; b.onclick = () => location.reload();
    const x = document.createElement('button'); x.textContent = '×'; x.setAttribute('aria-label', 'Tutup'); x.style.cssText = 'background:none;border:0;color:#fff;font-size:20px;cursor:pointer'; x.onclick = () => d.remove(); d.append(b, x); document.body.appendChild(d);
  }
  if ('serviceWorker' in navigator && aman) {
    window.addEventListener('load', () => {
      const adaPengendali = !!navigator.serviceWorker.controller;
      navigator.serviceWorker.register('sw.js').then((reg) => {
        window.MadingPWA.reg = reg;
        reg.addEventListener('updatefound', () => { const w = reg.installing; if (w) w.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) spanduk(); }); });
        setInterval(() => reg.update().catch(() => { }), 3600e3);   // cek versi baru tiap jam bila aplikasi dibiarkan terbuka
      }).catch((e) => console.warn('SW gagal didaftarkan', e));
      navigator.serviceWorker.addEventListener('controllerchange', () => { if (adaPengendali) spanduk(); });
    });
  }
})();
