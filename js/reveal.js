/* Scroll reveal: hanya kartu yang masih di BAWAH layar yang disembunyikan lalu dimunculkan saat digulir,
   sehingga konten yang sudah terlihat tidak pernah berkedip saat data disegarkan.
   Tanpa IntersectionObserver atau bila pengguna memilih "kurangi gerakan", tidak ada yang berubah. */
(function (W, D) {
  'use strict';
  if (!W.IntersectionObserver || !W.MutationObserver || (W.matchMedia && W.matchMedia('(prefers-reduced-motion: reduce)').matches)) return;
  const PILIH = '.card';
  const lepas = (el) => { el.classList.remove('sr', 'sr-in'); el.style.transitionDelay = ''; };
  const io = new W.IntersectionObserver((entri) => {
    let i = 0;
    entri.forEach((e) => {
      if (!e.isIntersecting) return;
      const el = e.target, jeda = Math.min(i++, 4) * 60;
      io.unobserve(el);
      el.style.transitionDelay = jeda + 'ms';
      el.classList.add('sr-in');
      setTimeout(() => lepas(el), 600 + jeda);
    });
  }, { rootMargin: '0px 0px -24px 0px' });
  const siapkan = (el) => {
    if (el.classList.contains('sr') || (el.parentElement && el.parentElement.closest('.sr'))) return;
    const r = el.getBoundingClientRect();
    if (!r.height || r.top < W.innerHeight) return;
    el.classList.add('sr');
    io.observe(el);
  };
  const pindai = (n) => { if (n.nodeType !== 1) return; if (n.matches(PILIH)) siapkan(n); n.querySelectorAll(PILIH).forEach(siapkan); };
  new W.MutationObserver((daftar) => daftar.forEach((m) => m.addedNodes.forEach(pindai))).observe(D.body, { childList: true, subtree: true });
  pindai(D.body);
})(window, document);
