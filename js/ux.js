/* Sentuhan antarmuka tanpa pustaka: angka KPI berhitung, tooltip sparkline, sidebar ringkas.
   Semua animasi mati bila pengguna memilih "kurangi gerakan"; angka akhir selalu sudah ada di HTML. */
(function (W, D) {
  'use strict';
  const diam = () => D.hidden || (W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches);

  // ---------- angka berhitung: hanya saat nilainya berubah, agar penyegaran data tidak memicu ulang ----------
  const terakhir = {}, sudah = new W.WeakSet();   // satu elemen hanya dianimasikan sekali
  function hitung(el) {
    // Pengamat bisa melaporkan elemen yang sama dua kali (induk & anak baru sekaligus). Putaran kedua akan membaca
    // angka awal "0" sebagai tujuan sehingga kartu berhenti di 0.
    if (sudah.has(el)) return;
    sudah.add(el);
    const m = /^(\d+)(%?)$/.exec(el.textContent.trim());
    if (!m) return;
    const k = el.dataset.hitung, akhir = +m[1], awal = terakhir[k] || 0;
    terakhir[k] = akhir;
    if (awal === akhir || diam()) return;
    const mulai = W.performance.now();
    el.textContent = awal + m[2];
    (function langkah(t) {
      const p = Math.min(1, Math.max(0, (t - mulai) / 500));
      el.textContent = Math.round(awal + (akhir - awal) * (1 - Math.pow(1 - p, 3))) + m[2];
      if (p < 1 && el.isConnected) W.requestAnimationFrame(langkah);
    })(mulai);
  }
  new W.MutationObserver((daftar) => daftar.forEach((m) => m.addedNodes.forEach((n) => { if (n.nodeType === 1) n.querySelectorAll('[data-hitung]').forEach(hitung); })))
    .observe(D.body, { childList: true, subtree: true });

  // ---------- tooltip sparkline (tetikus, sentuh, keyboard) ----------
  let tip = null, aktif = null, posisi = 0;
  const sembunyi = () => { if (tip) tip.hidden = true; aktif = null; };
  function tunjuk(el, i) {
    let data; try { data = JSON.parse(el.dataset.spark); } catch (e) { return; }
    posisi = Math.max(0, Math.min(data.length - 1, i)); aktif = el;
    if (!tip || !tip.isConnected) { tip = D.createElement('div'); tip.className = 'spark-tip'; tip.setAttribute('role', 'status'); D.body.appendChild(tip); }
    tip.textContent = data[posisi][0] + ': ' + data[posisi][1];
    tip.hidden = false;
    const r = el.querySelector('svg').getBoundingClientRect(), x = r.left + r.width * posisi / (data.length - 1), l = tip.offsetWidth;
    tip.style.left = Math.max(4, Math.min(W.innerWidth - l - 4, x - l / 2)) + 'px';
    tip.style.top = Math.max(4, r.top - tip.offsetHeight - 6) + 'px';
  }
  const dariPenunjuk = (e) => {
    const el = e.target.closest && e.target.closest('[data-spark]');
    if (!el) { sembunyi(); return; }
    const r = el.querySelector('svg').getBoundingClientRect(), n = JSON.parse(el.dataset.spark).length;
    tunjuk(el, Math.round((e.clientX - r.left) / r.width * (n - 1)));
  };
  D.addEventListener('pointermove', dariPenunjuk, { passive: true });
  D.addEventListener('pointerdown', dariPenunjuk, { passive: true });
  D.addEventListener('focusin', (e) => { if (e.target.matches && e.target.matches('[data-spark]')) tunjuk(e.target, 99); });
  D.addEventListener('focusout', sembunyi);
  D.addEventListener('keydown', (e) => {
    if (!aktif) return;
    if (e.key === 'Escape') sembunyi();
    else if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') { e.preventDefault(); tunjuk(aktif, posisi + (e.key === 'ArrowLeft' ? -1 : 1)); }
  });
  W.addEventListener('scroll', sembunyi, { passive: true });
  W.addEventListener('hashchange', sembunyi);

  // ---------- sidebar ringkas (desktop). Hanya preferensi tampilan, bukan data: boleh menetap di localStorage ----------
  const KUNCI = 'mading.ui.rail', akar = D.documentElement;
  try { akar.classList.toggle('rail', W.localStorage.getItem(KUNCI) === '1'); } catch (e) { }
  const tandai = () => { const b = D.getElementById('btn-rail'); if (b) b.setAttribute('aria-pressed', String(akar.classList.contains('rail'))); };
  D.addEventListener('click', (e) => {
    if (!e.target.closest || !e.target.closest('#btn-rail')) return;
    const on = akar.classList.toggle('rail');
    try { W.localStorage.setItem(KUNCI, on ? '1' : '0'); } catch (err) { }
    tandai();
  });
  new W.MutationObserver(tandai).observe(D.body, { childList: true });
})(window, document);
