/* tv.js — Layar TV on-call (tanpa login, token acak di URL, hanya-baca). Menyegarkan diri tiap 60 dtk. Tampilan: js/tvview.js */
(function () {
  'use strict';
  const API = (window.MADING_CONFIG || {}).API_URL, TOKEN = new URLSearchParams(location.search).get('t') || '';
  const tv = TVView.mount(document.getElementById('root'));
  let ip = '', terakhirOk = 0, basiMenit = 180, gagal = 0;
  const wib = () => new Date(Date.now() + 7 * 3600e3);
  const detak = () => tv.jam({ terakhirOk, basiMenit, gagal });
  async function panggil() {
    const kirim = () => fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'tv.get', data: { token: TOKEN }, ip }), redirect: 'follow' }).then((r) => r.json());
    let j = await kirim();
    if (j && j.code === 'NETWORK') { try { const r = await fetch('https://api.ipify.org?format=json', { cache: 'no-store' }); ip = (await r.json()).ip || ''; } catch (e) { } j = await kirim(); }
    return j;
  }
  async function segarkan() {
    if (!TOKEN) { tv.pesan('Tautan layar TV tidak lengkap', 'Buka tautan lengkap dari menu Pengaturan Sistem → Layar TV.'); return; }
    if (!API) { tv.pesan('Alamat API belum diatur', 'Isi API_URL di js/config.js'); return; }
    try {
      const j = await panggil();
      if (j.success) { terakhirOk = Date.now(); gagal = 0; basiMenit = j.data.basiMenit || 180; tv.render(j.data); }
      else if (j.code === 'TV_AUTH') { tv.pesan('Tautan layar TV tidak valid', j.message); gagal++; }
      else if (j.code === 'NETWORK') { tv.pesan('Akses hanya dari jaringan RS', j.message); gagal++; }
      else gagal++;
    } catch (e) { gagal++; }
    detak();
  }
  detak(); setInterval(detak, 1000); segarkan(); setInterval(segarkan, 60000);
  addEventListener('online', segarkan);
  // pulihkan layar bila dibuka berhari-hari: muat ulang halaman sekali sehari menjelang tengah malam WIB
  setInterval(() => { const d = wib(); if (d.getUTCHours() === 3 && d.getUTCMinutes() === 0) location.reload(); }, 60000);
})();
