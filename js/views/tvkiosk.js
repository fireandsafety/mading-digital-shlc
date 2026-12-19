/* tvkiosk.js — "Mode TV Kiosk": layar TV on-call layar penuh DI DALAM aplikasi, memakai sesi login (tanpa membuka token TV).
 * Untuk TV permanen tetap pakai tautan token (tv.html). Keluar: tombol, Esc, atau keluar dari layar penuh. */
(function () {
  'use strict';
  const M = window.M, { Api } = M;
  M.views.tv = {
    mount(el, ctx) {
      el.innerHTML = '';
      const ov = document.createElement('div'); ov.id = 'tv-kiosk'; ov.style.cssText = 'position:fixed;inset:0;z-index:200;background:#0a1e5e';
      document.body.appendChild(ov);
      const tv = TVView.mount(ov, { tombolTutup: true, logo: 'img/logo-siloam.png' });
      let terakhirOk = 0, basiMenit = 180, gagal = 0, masukLayarPenuh = false, selesai = false;
      const detak = () => tv.jam({ terakhirOk, basiMenit, gagal });
      const keluar = () => { if (!selesai) location.hash = '#/dashboard'; };
      async function segarkan() {
        const r = await Api.call('tv.hari', {});
        if (selesai) return;
        if (r.success) { terakhirOk = Date.now(); gagal = 0; basiMenit = r.data.basiMenit || 180; tv.render(r.data); } else { gagal++; if (!terakhirOk) tv.pesan('Tidak dapat memuat jadwal', r.message); }
        detak();
      }
      const onKey = (e) => { if (e.key === 'Escape') keluar(); };
      const onFs = () => { if (masukLayarPenuh && !document.fullscreenElement) keluar(); };
      document.addEventListener('keydown', onKey); document.addEventListener('fullscreenchange', onFs);
      ov.querySelector('#tvv-tutup').onclick = keluar;
      try { if (ov.requestFullscreen) ov.requestFullscreen().then(() => { masukLayarPenuh = true; }).catch(() => { }); } catch (e) { }
      detak(); segarkan();
      const t1 = setInterval(detak, 1000), t2 = setInterval(segarkan, 60000);
      return () => {
        selesai = true; clearInterval(t1); clearInterval(t2); document.removeEventListener('keydown', onKey); document.removeEventListener('fullscreenchange', onFs);
        tv.tutup(); if (document.fullscreenElement) { try { document.exitFullscreen(); } catch (e) { } } ov.remove();
      };
    }
  };
})();
