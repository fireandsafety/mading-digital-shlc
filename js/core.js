/* core.js — Inti aplikasi Mading Digital SHLC (tanpa framework).
   Isi: util & format, klien API (dedupe + cache SWR), sesi Google OAuth, polling sinkronisasi,
        router hash, cangkang aplikasi (sidebar/header/navigasi bawah), komponen UI (toast, modal, badge). */
(function (W) {
  'use strict';
  const CFG = W.MADING_CONFIG || {};
  const M = (W.M = W.M || {});

  // ==========================================================================
  // UTIL
  // ==========================================================================
  const $ = (s, r) => (r || document).querySelector(s);
  const $$ = (s, r) => Array.from((r || document).querySelectorAll(s));
  const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
  // CSP melarang handler inline di atribut HTML: tombol umum ditangani lewat atribut data-.
  if (W.document) W.document.addEventListener('click', (e) => {
    const t = e.target.closest && e.target.closest('[data-muat-ulang],[data-kembali],[data-cetak]');
    if (!t) return;
    e.preventDefault();
    if (t.hasAttribute('data-kembali')) W.history.back(); else if (t.hasAttribute('data-cetak')) W.print(); else W.location.reload();
  });
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ESC[c]);
  const ic = (n, cls) => `<span class="material-symbols-outlined ${cls || ''}" aria-hidden="true">${n}</span>`;
  const BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const BLN_P = BLN.map((b) => b.slice(0, 3));
  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const wibSekarang = () => new Date(Date.now() + 7 * 3600e3);
  const hariIni = () => (S.hariIni && S.hariOffset !== undefined ? new Date(Date.now() + S.hariOffset + 7 * 3600e3).toISOString().slice(0, 10) : wibSekarang().toISOString().slice(0, 10));
  const dow = (t) => new Date(t + 'T00:00:00Z').getUTCDay();
  const tambahHari = (t, n) => { const d = new Date(t + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
  const tgl = (t) => (t && /^\d{4}-\d{2}-\d{2}/.test(t) ? `${+t.slice(8, 10)} ${BLN_P[+t.slice(5, 7) - 1]} ${t.slice(0, 4)}` : t || '');
  /** Tanggal jadwal on-call yang berlaku sekarang: tanggal tertera berlaku 08.00 s/d 07.59 esok hari (bukan pindah jam 00.00). */
  const tanggalOnCall = () => new Date((S.hariIni && S.hariOffset !== undefined ? Date.now() + S.hariOffset + 7 * 3600e3 : wibSekarang().getTime()) - 8 * 3600e3).toISOString().slice(0, 10);
  const tglPanjang = (t) => (t ? `${HARI[dow(t.slice(0, 10))]}, ${+t.slice(8, 10)} ${BLN[+t.slice(5, 7) - 1]} ${t.slice(0, 4)}` : '');
  const bulanNama = (b) => (b ? `${BLN[+b.slice(5, 7) - 1]} ${b.slice(0, 4)}` : '');
  const geserBulan = (b, n) => { let y = +b.slice(0, 4), m = +b.slice(5, 7) - 1 + n; y += Math.floor(m / 12); m = ((m % 12) + 12) % 12; return y + '-' + String(m + 1).padStart(2, '0'); };
  const jam = (w) => (w && w.length >= 16 ? w.slice(11, 16).replace(':', '.') : '');
  const waktuLengkap = (w) => (w ? `${tgl(w.slice(0, 10))} ${jam(w)}` : '');
  const relatif = (w) => {
    if (!w) return '';
    const t = Date.parse(w + '+07:00'); if (isNaN(t)) return w;
    const s = Math.max(0, (Date.now() - t) / 1000);
    if (s < 60) return 'baru saja'; if (s < 3600) return Math.floor(s / 60) + ' mnt lalu'; if (s < 86400) return Math.floor(s / 3600) + ' jam lalu';
    if (s < 86400 * 7) return Math.floor(s / 86400) + ' hari lalu'; return tgl(w.slice(0, 10));
  };
  const inisial = (n) => String(n || '?').replace(/[()]/g, ' ').replace(/^\s*(dr|drg|bu|ns)\.?\s+/i, '').split(/[\s,]+/).filter(Boolean).slice(0, 2).map((x) => x[0].toUpperCase()).join('') || '?';
  const debounce = (fn, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; };
  const uid = () => Math.random().toString(36).slice(2, 9);
  const ukuran = (b) => (b > 1048576 ? (b / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(b / 1024)) + ' KB');
  const namaSlot = (s) => (s.pengganti ? (s.pengganti_nama || s.pengganti) : (s.dokter_nama || s.dokter)) || '';   // nama TAMPILAN: nama lengkap + gelar bila ada di direktori, selain itu alias dari jadwal
  const telHref = (k) => { const d = String(k || '').replace(/[^\d+]/g, ''); return /^\+?\d{8,}$/.test(d) ? 'tel:' + d : ''; };
  const muatSkrip = (() => { const p = {}; return (url) => p[url] || (p[url] = new Promise((ok, no) => { const s = document.createElement('script'); s.src = url; s.onload = ok; s.onerror = () => { delete p[url]; no(new Error('Gagal memuat ' + url)); }; document.head.appendChild(s); })); })();
  const unduh = (nama, blob) => { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = nama; document.body.appendChild(a); a.click(); setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500); };
  const fileKeB64 = (f) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] || ''); r.onerror = () => no(new Error('Gagal membaca berkas')); r.readAsDataURL(f); });

  // ==========================================================================
  // STATE
  // ==========================================================================
  const S = { token: '', me: null, perms: {}, sync: {}, hariIni: '', hariOnCall: '', settings: {}, unread: 0, konfig: null, online: true, bulanLihat: '' };
  M.S = S;
  const can = (p) => !!S.perms[p];
  const canAny = (...ps) => ps.some(can);

  const Bus = (() => { const h = {}; return { on(e, f) { (h[e] = h[e] || []).push(f); return () => { h[e] = (h[e] || []).filter((x) => x !== f); }; }, emit(e, d) { (h[e] || []).slice().forEach((f) => { try { f(d); } catch (x) { console.error(x); } }); } }; })();

  // ==========================================================================
  // API + CACHE SWR
  // ==========================================================================
  const LS = { get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (e) { return null; } }, set(k, v, o) { try { sessionStorage.setItem(k, JSON.stringify(v)); return true; } catch (e) { if (o && o.tanpaPrune) return false; LS.prune(); try { sessionStorage.setItem(k, JSON.stringify(v)); return true; } catch (x) { return false; } } }, del(k) { try { sessionStorage.removeItem(k); } catch (e) { } },
    prune() { try { const ks = Object.keys(sessionStorage).filter((k) => k.indexOf('mc:') === 0).map((k) => [k, (LS.get(k) || {}).t || 0]).sort((a, b) => a[1] - b[1]); ks.slice(0, Math.ceil(ks.length / 2) + 1).forEach((x) => sessionStorage.removeItem(x[0])); } catch (e) { } } };
  // Nomor kontak dokter (data pribadi) TIDAK PERNAH ditulis ke penyimpanan peramban: versi lengkap hanya di memori.
  // Salinan tersimpan bertanda `s` (tanpa kontak) dan hanya ditampilkan saat luring.
  const KONTAK = /^kontak(_pengganti)?$/, mem = {};
  const Cache = {
    get(k) { const m = mem[k], l = LS.get(k); return m && (!l || m.t >= l.t) ? m : l; },
    set(k, v, o) {
      let dibuang = false;
      const salin = JSON.parse(JSON.stringify(v, (n, x) => { if (KONTAK.test(n) && typeof x !== 'boolean') { if (x) dibuang = true; return undefined; } return x; }));
      if (dibuang) salin.s = 1;
      if (!v.s) mem[k] = v;
      return LS.set(k, salin, o);
    },
    bersih() { Object.keys(mem).forEach((k) => delete mem[k]); Object.keys(sessionStorage).filter((k) => k.indexOf('mc:') === 0).forEach((k) => sessionStorage.removeItem(k)); }
  };
  M.Cache = Cache;
  // Token dan data hanya hidup selama tab (sessionStorage). Sisa versi lama di localStorage (bertahan permanen)
  // dicabut sesinya di server lalu dihapus.
  try {
    const lama = JSON.parse(localStorage.getItem('mading.sesi') || 'null'), url = (W.MADING_CONFIG || {}).API_URL;
    if (lama && lama.token && url) fetch(url, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'auth.keluarSesi', data: { token: lama.token }, token: lama.token }) }).catch(() => { });
  } catch (e) { }
  try { Object.keys(localStorage).filter((k) => /^(mc:|mading\.(sesi|draft\.|cv))/.test(k)).forEach((k) => localStorage.removeItem(k)); } catch (e) { }
  const inflight = {};
  const Api = {
    ip: '',
    async call(action, data, opt) {
      opt = opt || {}; data = data || {};
      const url = CFG.API_URL;
      if (!url) return { success: false, code: 'CONFIG', message: 'Alamat API belum diatur (js/config.js).' };
      const key = opt.dedupe === false ? '' : action + '|' + JSON.stringify(data);
      if (key && inflight[key]) return inflight[key];
      const p = (async () => {
        const ctrl = new AbortController(), to = setTimeout(() => ctrl.abort(), opt.timeout || 30000);
        try {
          const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action, data, token: S.token, ip: Api.ip }), signal: ctrl.signal, redirect: 'follow' });
          const j = await res.json();
          if (!S.online) { S.online = true; Bus.emit('online', true); }
          if (j.code === 'AUTH' && S.token) Session.habis(j.message);
          if (j.code === 'NETWORK') Session.diblokirJaringan(j.message);
          return j;
        } catch (e) {
          if (S.online) { S.online = false; Bus.emit('online', false); }
          return { success: false, code: 'NETWORK_FAIL', message: e.name === 'AbortError' ? 'Server terlalu lama merespons. Coba lagi.' : 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.' };
        } finally { clearTimeout(to); }
      })();
      if (key) { inflight[key] = p; p.finally(() => { delete inflight[key]; }); }
      return p;
    },
    key(action, data) { return 'mc:' + (S.me ? S.me.email : '-') + ':' + action + ':' + JSON.stringify(data || {}); },
    /** Stale-while-revalidate: tampilkan cache seketika, ambil ulang hanya bila versi sinkron berubah / cache tua. cb(data, {cache}) */
    async swr(action, data, scopes, cb, opt) {
      opt = opt || {}; const k = Api.key(action, data), c = Cache.get(k), maxAge = opt.maxAge || 10 * 60e3;
      const ada = !!c && c.d !== undefined, utuh = ada && !c.s;
      if (utuh) cb(c.d, { cache: true });
      const segar = utuh && Date.now() - c.t < maxAge && scopes.every((s) => c.v && c.v[s] === S.sync[s]);
      if (segar && !opt.paksa) return { success: true, data: c.d, dariCache: true };
      const v = {}; scopes.forEach((s) => { v[s] = S.sync[s]; });
      const r = await Api.call(action, data);
      if (r.success) {
        if (!utuh || JSON.stringify(c.d) !== JSON.stringify(r.data)) cb(r.data, { cache: false, berubah: true });
        Cache.set(k, { t: Date.now(), v, d: r.data });
      } else if (!utuh) {
        if (ada && r.code === 'NETWORK_FAIL') cb(c.d, { cache: true, tanpaKontak: true }); else cb(null, { galat: r });
      }
      return r;
    },
    /** Daftar aksi baca yang di-prefetch untuk peran ini: menu sidebar/nav-bawah (bulan berjalan, tab pertama). Bentuk `data` HARUS identik dengan yang dipakai view (kunci cache); dijaga oleh tes kinerja. */
    daftarPrefetch() {
      const hi = hariIni(), konten = (tipe) => ({ action: 'konten.list', data: { tipe, status: 'aktif', limit: 30, q: '' }, scopes: ['konten'] });
      const peta = {
        'jadwal-on-call': () => ({ action: 'oncall.bulan', data: { bulan: tanggalOnCall().slice(0, 7) }, scopes: ['oncall', 'dokter', 'cuti'] }),
        'jadwal-cuti': () => ({ action: 'cuti.list', data: { bulan: hi.slice(0, 7) }, scopes: ['cuti'] }),
        'meeting': () => konten('MorningMeeting'),
        'memo': () => konten('Memo,Instruksi'),
        'pengumuman': () => konten('Pengumuman'),
        'kalender': () => ({ action: 'event.bulan', data: { bulan: hi.slice(0, 7) }, scopes: ['event'] }),
        'sop': () => ({ action: 'sop.list', data: {}, scopes: ['sop'] }),
        'direktori': () => ({ action: 'dokter.direktori', data: {}, scopes: ['dokter', 'oncall', 'cuti'] }),
        'monitoring-pic': () => ({ action: 'pic.hari', data: { tanggal: hi }, scopes: ['pic', 'users'] }),
        'laporan': () => ({ action: 'laporan.ringkas', data: { dari: tambahHari(hi, -29), sampai: hi, pic: '', kategori: '' }, scopes: ['pic', 'konten'] })
      };
      const out = NAV.filter((n) => (!n.perm || can(n.perm)) && peta[n.id]).map((n) => peta[n.id]());
      out.push({ action: 'notif.list', data: { limit: 60 }, scopes: ['notif'] });
      return out.slice(0, 10);   // batas server: 10 aksi per batch
    },
    /** Isi cache SWR beberapa menu sekaligus lewat SATU panggilan `batch`. Entri yang masih segar / sedang diminta dilewati; kegagalan satu aksi tidak membatalkan yang lain. Mengembalikan statistik. */
    async prefetch(daftar) {
      const st = { diminta: 0, segar: 0, berjalan: 0, batch: 0, simpan: 0, gagal: 0, dilewati: 0, gagalSimpan: 0 };
      daftar = (daftar || Api.daftarPrefetch()).slice(0, 10); st.diminta = daftar.length;
      const perlu = daftar.filter((it) => {
        const c = Cache.get(Api.key(it.action, it.data));
        if (c && c.d !== undefined && !c.s && Date.now() - c.t < 10 * 60e3 && it.scopes.every((s) => c.v && c.v[s] === S.sync[s])) { st.segar++; return false; }
        if (inflight[it.action + '|' + JSON.stringify(it.data)]) { st.berjalan++; return false; }
        return true;
      });
      if (!perlu.length) return st;
      const email = S.me && S.me.email, t0 = Date.now();
      const v0 = perlu.map((it) => { const v = {}; it.scopes.forEach((s) => { v[s] = S.sync[s]; }); return v; });   // versi dicatat SEBELUM permintaan: data yang kembali tidak mungkin lebih lama dari versi ini
      const r = await Api.call('batch', { calls: perlu.map((it) => ({ action: it.action, data: it.data })) });
      st.batch = 1;
      if (!r.success || !S.token || !S.me || S.me.email !== email) { st.gagal = perlu.length; return st; }   // gagal total / keluar saat menunggu: jangan menulis apa pun
      const hasil = (r.data && r.data.hasil) || [];
      perlu.forEach((it, i) => {
        const h = hasil[i]; if (!h || !h.success) { st.gagal++; return; }
        const k = Api.key(it.action, it.data), ada = Cache.get(k);
        if (ada && ada.t >= t0) { st.dilewati++; return; }   // view sudah menulis entri yang lebih baru selama kita menunggu
        if (Cache.set(k, { t: Date.now(), v: v0[i], d: h.data }, { tanpaPrune: true })) st.simpan++; else st.gagalSimpan++;
      });
      return st;
    },
    /** Jadwalkan prefetch sekali per sesi: ±1,5 dtk setelah tampil, saat idle, tidak bila hemat data, menunggu tab terlihat. */
    jadwalkanPrefetch() {
      if (Api._pf) return; Api._pf = 1; Api.prefetchStat = null;
      try { if (navigator.connection && navigator.connection.saveData) return; } catch (e) { }
      const jalan = () => { if (!S.token) return; Api.prefetch().then((st) => { Api.prefetchStat = st; Bus.emit('prefetch', st); }).catch((e) => { console.error(e); }); };
      const idle = () => { if (W.requestIdleCallback) W.requestIdleCallback(jalan, { timeout: 3000 }); else jalan(); };
      setTimeout(() => { if (!document.hidden) return idle(); const f = () => { if (!document.hidden) { document.removeEventListener('visibilitychange', f); idle(); } }; document.addEventListener('visibilitychange', f); }, 1500);
    },
    bersihkanCache() { Cache.bersih(); },
    /** Setelah menulis: segera ping agar versi sinkron & tampilan lain ikut segar. */
    async setelahTulis() { await Sync.ping(true); }
  };
  M.Api = Api;

  // ==========================================================================
  // SESI (Google OAuth 2.0)
  // ==========================================================================
  const SKEY = 'mading.sesi';
  const Session = {
    muat() { const s = LS.get(SKEY); if (s && s.token) { S.token = s.token; S.me = s.me; S.perms = {}; ((s.me && s.me.perms) || []).forEach((p) => { S.perms[p] = 1; }); return true; } return false; },
    simpan(token, me) { S.token = token; S.me = me; S.perms = {}; (me.perms || []).forEach((p) => { S.perms[p] = 1; }); LS.set(SKEY, { token, me }); },
    keluar(pesan) { if (S.token) { try { fetch(W.MADING_CONFIG.API_URL, { method: 'POST', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'auth.keluarSesi', data: { token: S.token }, token: S.token, ip: Api.ip }) }).catch(() => { }); } catch (e) { } } S.token = ''; S.me = null; S.perms = {}; Api._pf = 0; LS.del(SKEY); Api.bersihkanCache(); Sync.berhenti(); try { W.google && google.accounts.id.disableAutoSelect(); } catch (e) { } Login.tampil(pesan); },
    habis(pesan) { if (!S.token) return; Session.keluar(pesan || 'Sesi berakhir. Silakan masuk lagi.'); },
    diblokirJaringan(pesan) { Sync.berhenti(); document.body.innerHTML = `<div class="min-h-screen flex items-center justify-center p-6 bg-surface"><div class="card max-w-md p-8 text-center"><div class="mx-auto mb-4 w-14 h-14 rounded-full bg-error-container text-error flex items-center justify-center">${ic('wifi_off', 'text-[32px]')}</div><h1 class="font-headline-sm text-headline-sm text-primary mb-2">Akses di luar jaringan RS</h1><p class="text-body-md text-on-surface-variant mb-5">${esc(pesan || 'Akses hanya dari jaringan internet Rumah Sakit.')}</p><button class="btn-primary" data-muat-ulang>Coba lagi</button></div></div>`; }
  };
  M.Session = Session;

  // ==========================================================================
  // SINKRONISASI (polling hemat: hanya membaca versi dari cache server)
  // ==========================================================================
  const Sync = {
    timer: null, terakhirAktif: Date.now(), gagal: 0,
    mulai() {
      Sync.berhenti();
      const tick = () => { if (document.hidden || !S.token) return; Sync.ping(); };
      const jadwal = () => { const idle = Date.now() - Sync.terakhirAktif > 10 * 60e3; Sync.timer = setTimeout(() => { tick(); jadwal(); }, (idle ? 120 : 45) * 1000 * (1 + Math.min(Sync.gagal, 4) * 0.5)); };
      jadwal();
      if (!Sync._v) { Sync._v = 1; document.addEventListener('visibilitychange', () => { if (!document.hidden && S.token) Sync.ping(true); }); ['pointerdown', 'keydown'].forEach((e) => addEventListener(e, () => { Sync.terakhirAktif = Date.now(); }, { passive: true })); addEventListener('online', () => S.token && Sync.ping(true)); }
    },
    berhenti() { clearTimeout(Sync.timer); Sync.timer = null; },
    async ping(paksa) {
      if (!S.token) return;
      if (!paksa && Date.now() - (Sync._t || 0) < 4000) return; Sync._t = Date.now();
      const r = await Api.call('sync.ping', {}, { dedupe: true });
      if (!r.success) { Sync.gagal++; return; }
      Sync.gagal = 0;
      const baru = r.data.sync || {}, berubah = [];
      Object.keys(baru).forEach((k) => { if (S.sync[k] !== undefined && S.sync[k] !== baru[k]) berubah.push(k); S.sync[k] = baru[k]; });
      if (r.data.hariIni && r.data.hariIni !== S.hariIni) { S.hariIni = r.data.hariIni; berubah.push('hari'); }
      if (r.data.hariOnCall && r.data.hariOnCall !== S.hariOnCall) { const awal = !!S.hariOnCall; S.hariOnCall = r.data.hariOnCall; if (awal && berubah.indexOf('hari') < 0) berubah.push('hari'); }   // jadwal on-call berganti jam 08.00
      if (r.data.waktuServer) S.hariOffset = Date.parse(r.data.waktuServer + '+07:00') - Date.now();
      if (r.data.unread !== S.unread) { S.unread = r.data.unread; Shell.badgeNotif(); berubah.push('notif'); }
      if (berubah.length) Bus.emit('sync', berubah);
    }
  };
  M.Sync = Sync;

  // ==========================================================================
  // UI: toast, modal, konfirmasi, badge, skeleton
  // ==========================================================================
  const UI = {
    toast(pesan, tipe) {
      let w = $('#toasts'); if (!w) { w = document.createElement('div'); w.id = 'toasts'; w.className = 'fixed z-[200] left-1/2 -translate-x-1/2 bottom-24 lg:bottom-6 flex flex-col gap-2 items-center pointer-events-none w-[92vw] max-w-md'; w.setAttribute('role', 'status'); w.setAttribute('aria-live', 'polite'); document.body.appendChild(w); }
      const t = document.createElement('div'); const c = { ok: 'bg-[#166534] text-white', bad: 'bg-error text-on-error', warn: 'bg-secondary-container text-primary', info: 'bg-primary-container text-on-primary' }[tipe || 'info'] || 'bg-primary-container text-on-primary';
      const i = { ok: 'check_circle', bad: 'error', warn: 'warning', info: 'info' }[tipe || 'info'];
      t.className = `pointer-events-auto flex items-start gap-2 rounded-lg px-4 py-3 shadow-lg text-body-md ${c}`; t.innerHTML = `${ic(i, 'text-[20px] shrink-0')}<span>${esc(pesan)}</span>`;
      w.appendChild(t); setTimeout(() => { t.style.transition = 'opacity .3s'; t.style.opacity = '0'; setTimeout(() => t.remove(), 320); }, tipe === 'bad' ? 6000 : 3500);
    },
    hasil(r, okMsg) { if (r && r.success) { UI.toast(r.message || okMsg || 'Berhasil.', 'ok'); return true; } UI.toast((r && r.message) || 'Gagal.', 'bad'); return false; },
    modal(o) {
      return new Promise((resolve) => {
        const prev = document.activeElement, el = document.createElement('div');
        el.className = 'fixed inset-0 z-[150] flex items-end sm:items-center justify-center bg-black/40 p-0 sm:p-4';
        el.innerHTML = `<div class="bg-surface-container-lowest w-full ${o.lebar || 'sm:max-w-lg'} rounded-t-2xl sm:rounded-xl shadow-2xl max-h-[92vh] flex flex-col" role="dialog" aria-modal="true" aria-label="${esc(o.judul || '')}">
          <div class="flex items-center justify-between px-5 pt-4 pb-2"><h2 class="font-title-lg text-title-lg text-primary">${esc(o.judul || '')}</h2><button class="p-1 rounded-lg hover:bg-surface-container" data-x aria-label="Tutup">${ic('close')}</button></div>
          <div class="px-5 py-2 overflow-y-auto text-body-md" data-body>${o.isi || ''}</div>
          <div class="px-5 py-4 flex gap-2 justify-end border-t border-outline-variant/40">${(o.tombol || [{ id: 'ok', label: 'Tutup', gaya: 'btn-primary' }]).map((b) => `<button class="${b.gaya || 'btn-ghost'}" data-b="${b.id}">${esc(b.label)}</button>`).join('')}</div></div>`;
        document.body.appendChild(el);
        const tutup = (v) => { el.remove(); document.removeEventListener('keydown', esk); if (prev && prev.focus) prev.focus(); resolve(v); };
        const esk = (e) => { if (e.key === 'Escape') tutup(null); }; document.addEventListener('keydown', esk);
        el.addEventListener('click', (e) => { if (e.target === el) tutup(null); });
        $('[data-x]', el).onclick = () => tutup(null);
        $$('[data-b]', el).forEach((b) => { b.onclick = () => { if (o.saatKlik) { const v = o.saatKlik(b.dataset.b, el); if (v === false) return; } tutup(b.dataset.b); }; });
        const f = $('[data-fokus]', el) || $$('[data-b]', el).pop(); if (f) f.focus();
        if (o.saatBuka) o.saatBuka(el);
      });
    },
    async konfirmasi(html, o) { o = o || {}; const r = await UI.modal({ judul: o.judul || 'Konfirmasi', isi: `<div class="text-on-surface">${html}</div>`, tombol: [{ id: 'batal', label: 'Batal', gaya: 'btn-ghost' }, { id: 'ya', label: o.ok || 'Ya, lanjutkan', gaya: o.bahaya ? 'btn-danger' : 'btn-primary' }] }); return r === 'ya'; },
    skeleton(n, h) { return Array.from({ length: n || 3 }, () => `<div class="skel ${h || 'h-16'} w-full"></div>`).join(''); },
    kosong(ikon, judul, teks, aksi) { return `<div class="flex flex-col items-center text-center py-10 px-4"><div class="w-14 h-14 rounded-full bg-surface-container flex items-center justify-center text-primary-container mb-3">${ic(ikon || 'inbox', 'text-[30px]')}</div><div class="font-title-md text-title-md text-primary">${esc(judul)}</div>${teks ? `<p class="text-body-md text-on-surface-variant mt-1 max-w-sm">${esc(teks)}</p>` : ''}${aksi || ''}</div>`; },
    galat(r, ulang) { return `<div class="card p-6 text-center">${ic('cloud_off', 'text-[36px] text-error')}<div class="font-title-md mt-2">${esc((r && r.message) || 'Gagal memuat data.')}</div>${ulang ? `<button class="btn-primary mt-3" data-ulang>Coba lagi</button>` : ''}</div>`; },
    prio(p) { const m = { Critical: ['bg-error-container text-on-error-container', 'priority_high'], High: ['bg-secondary-fixed text-on-secondary-fixed-variant', 'arrow_upward'], Normal: ['bg-primary-fixed text-on-primary-fixed-variant', 'remove'], Low: ['bg-surface-container-high text-on-surface-variant', 'arrow_downward'] }[p] || ['bg-surface-container-high text-on-surface-variant', 'remove']; return `<span class="pill ${m[0]}">${ic(m[1], 'text-[14px]')}${esc(p || 'Normal')}</span>`; },
    status(s) { const m = { Published: ['bg-[#dcfce7] text-[#166534]', 'Terbit'], Pending: ['bg-[#fef9c3] text-[#854d0e]', 'Pending'], 'Pending Approval': ['bg-[#fef9c3] text-[#854d0e]', 'Menunggu persetujuan'], Rejected: ['bg-error-container text-on-error-container', 'Ditolak'], Draft: ['bg-surface-container-high text-on-surface-variant', 'Draft'], Expired: ['bg-surface-variant text-on-surface-variant', 'Kedaluwarsa'], Archived: ['bg-surface-variant text-on-surface-variant', 'Diarsipkan'], Updated: ['bg-[#dcfce7] text-[#166534]', 'Diperbarui'], Revised: ['bg-primary-fixed text-on-primary-fixed-variant', 'Direvisi'], NoNewInfo: ['bg-surface-container-high text-on-surface-variant', 'Tidak ada info baru'], NoMeeting: ['bg-surface-container-high text-on-surface-variant', 'Tidak ada meeting'], Terlewat: ['bg-error-container text-on-error-container', 'Terlewat'], Active: ['bg-[#dcfce7] text-[#166534]', 'Aktif'] }[s] || ['bg-surface-container-high text-on-surface-variant', s]; return `<span class="pill ${m[0]}">${esc(m[1])}</span>`; },
    avatar(nama, kelas) { return `<div class="w-10 h-10 rounded-full bg-primary-fixed text-primary-container font-title-md flex items-center justify-center shrink-0 ${kelas || ''}">${esc(inisial(nama))}</div>`; },
    tel(k, label) { const h = telHref(k); return k ? (h ? `<a href="${esc(h)}" class="text-primary-container hover:underline">${esc(label || k)}</a>` : `<span>${esc(label || k)}</span>`) : '<span class="text-outline">—</span>'; }
  };
  M.UI = UI;

  // ==========================================================================
  // CANGKANG APLIKASI
  // ==========================================================================
  const NAV = [
    { id: 'dashboard', label: 'Dashboard', icon: 'dashboard', hash: '#/dashboard' },
    { id: 'jadwal-on-call', label: 'Jadwal On-call', icon: 'perm_phone_msg', hash: '#/jadwal-on-call' },
    { id: 'jadwal-cuti', label: 'Jadwal Cuti Dokter', icon: 'event_busy', hash: '#/jadwal-cuti' },
    { id: 'meeting', label: 'Morning & RMO Meeting', icon: 'clinical_notes', hash: '#/meeting' },
    { id: 'memo', label: 'Memo & Arahan Direktur', icon: 'mark_email_unread', hash: '#/memo' },
    { id: 'pengumuman', label: 'Pengumuman', icon: 'campaign', hash: '#/pengumuman' },
    { id: 'kalender', label: 'Kalender Event', icon: 'calendar_month', hash: '#/kalender' },
    { id: 'sop', label: 'Perpustakaan SOP', icon: 'menu_book', hash: '#/sop' },
    { id: 'direktori', label: 'Direktori Dokter', icon: 'contacts', hash: '#/direktori' },
    { id: 'monitoring-pic', label: 'Monitoring PIC', icon: 'verified_user', hash: '#/monitoring-pic', perm: 'pic.view' },
    { id: 'laporan', label: 'Laporan & Analitik', icon: 'monitoring', hash: '#/laporan', perm: 'laporan.view' },
    { id: 'pengguna', label: 'Pengguna', icon: 'manage_accounts', hash: '#/pengguna', perm: 'users.manage' },
    { id: 'pengaturan', label: 'Pengaturan Sistem', icon: 'settings', hash: '#/pengaturan', perm: 'settings.manage' }
  ];
  const NAV_MOBILE = ['dashboard', 'jadwal-on-call', 'memo', 'notifikasi', 'menu'];
  const Shell = {
    render() {
      const me = S.me, nav = NAV.filter((n) => !n.perm || can(n.perm));
      document.body.className = 'bg-surface font-body-md text-on-surface antialiased';
      document.body.innerHTML = `
      <a href="#view" class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-[300] btn-gold">Lewati ke konten</a>
      <aside id="sidebar" class="hidden lg:flex fixed left-0 top-0 h-full w-60 bg-primary text-on-primary z-40 flex-col select-none">
        <div class="h-16 px-4 flex items-center gap-3 shrink-0 shadow-[0_1px_4px_rgba(0,0,0,0.25)]"><div class="bg-white rounded-lg p-1.5 shrink-0"><img src="img/logo-siloam.png" alt="Siloam" class="h-6 w-auto block"></div>
          <div class="min-w-0 sb-teks"><div class="text-[15px] font-bold leading-tight truncate">Mading Digital</div><div class="font-label-sm text-label-sm text-secondary-fixed tracking-wider uppercase">SHLC Portal</div></div></div>
        <div class="sb-teks px-5 pt-4 pb-2 font-label-sm text-label-sm tracking-wider text-primary-fixed-dim/70 uppercase">Menu Klinis &amp; Operasional</div>
        <nav class="flex flex-col gap-1 px-3 overflow-y-auto flex-1" aria-label="Menu utama">${nav.map((n) => `<a href="${n.hash}" data-nav="${n.id}" title="${esc(n.label)}" aria-label="${esc(n.label)}" class="flex items-center gap-3 h-10 px-3 rounded-lg text-primary-fixed hover:bg-primary-container hover:text-on-primary font-label-md text-label-md transition-colors">${ic(n.icon, 'text-[20px]')}<span class="truncate sb-teks">${esc(n.label)}</span></a>`).join('')}</nav>
        <button type="button" id="btn-rail" class="mx-3 mb-2 h-9 flex items-center justify-center gap-2 rounded-lg text-primary-fixed hover:bg-primary-container text-label-md" aria-pressed="false" title="Ciutkan atau lebarkan menu">${ic('menu_open', 'text-[20px]')}<span class="sb-teks">Ciutkan menu</span></button>
        <div class="p-3 border-t border-white/10"><div class="flex items-center gap-2 px-2 py-2 rounded-lg bg-primary-container/60"><div class="w-8 h-8 rounded-full bg-secondary-container text-primary font-bold flex items-center justify-center text-label-md sb-teks">${esc(inisial(me.nama))}</div><div class="min-w-0 flex-1 sb-teks"><div class="text-label-md leading-tight line-clamp-2 break-words" title="${esc(me.nama)}">${esc(me.nama)}</div><div class="text-label-sm text-primary-fixed-dim leading-tight line-clamp-2 break-words" title="${esc(me.jabatan)}">${esc(me.jabatan)}</div></div><button id="btn-keluar" class="p-1 rounded hover:bg-white/10" title="Keluar" aria-label="Keluar">${ic('logout', 'text-[20px]')}</button></div></div>
      </aside>
      <header class="fixed top-0 right-0 left-0 lg:left-60 h-16 z-30 bg-surface-container-lowest/95 backdrop-blur border-b border-outline-variant/60 flex items-center gap-3 px-3 sm:px-6">
        <div class="lg:hidden flex items-center gap-2 shrink-0"><img src="img/logo-siloam.png" alt="Siloam" class="h-7 w-auto"></div>
        <form id="cari-global" class="hidden sm:flex items-center flex-1 max-w-md relative" role="search"><span class="absolute left-3 text-outline">${ic('search', 'text-[20px]')}</span><input id="q-global" class="field pl-10 bg-surface-container-low" placeholder="Cari memo, laporan, pengumuman…" aria-label="Pencarian global" autocomplete="off"></form>
        <div class="flex-1 sm:hidden min-w-0"><div class="font-title-md text-primary truncate">Mading Digital</div><div class="text-label-sm text-on-surface-variant truncate">Siloam Hospitals Lippo Cikarang</div></div>
        <span id="chip-sync" class="hidden md:inline-flex pill bg-[#dcfce7] text-[#166534]"><span class="w-2 h-2 rounded-full bg-[#16a34a]"></span>Live Sync: Terhubung</span>
        <div class="ml-auto flex items-center gap-1 sm:gap-2"><a href="#/notifikasi" id="btn-notif" class="relative p-2 rounded-lg hover:bg-surface-container" aria-label="Notifikasi">${ic('notifications', 'text-[24px]')}<span id="badge-notif" class="hidden absolute top-0.5 right-0.5 min-w-[18px] h-[18px] px-1 rounded-full bg-error text-on-error text-[10px] font-bold items-center justify-center"></span></a>
          <div class="hidden sm:block text-right leading-tight pl-2 border-l border-outline-variant/60"><div class="text-label-lg font-semibold text-primary truncate max-w-[180px]">${esc(me.nama)}</div><div id="hdr-jabatan" class="text-label-sm text-on-surface-variant truncate max-w-[180px]" title="${esc(me.jabatan)}">${esc(me.jabatan)}</div></div></div>
      </header>
      <main id="view" tabindex="-1" class="lg:ml-60 pt-16 pb-24 lg:pb-8 min-h-screen outline-none"></main>
      <nav id="nav-bawah" class="lg:hidden fixed bottom-0 inset-x-0 z-40 bg-surface-container-lowest border-t border-outline-variant/60 grid grid-cols-5" aria-label="Navigasi bawah">
        ${[['dashboard', 'Dashboard', 'dashboard', '#/dashboard'], ['jadwal-on-call', 'Jadwal', 'perm_phone_msg', '#/jadwal-on-call'], ['memo', 'Memo', 'mark_email_unread', '#/memo'], ['notifikasi', 'Notifikasi', 'notifications', '#/notifikasi'], ['menu', 'Menu', 'apps', '#/menu']].map((x) => `<a href="${x[3]}" data-nav="${x[0]}" class="relative flex flex-col items-center justify-center gap-0.5 h-16 text-on-surface-variant">${ic(x[2], 'text-[24px]')}<span class="text-[11px] font-semibold">${x[1]}</span></a>`).join('')}</nav>`;
      $('#btn-keluar').onclick = async () => { if (await UI.konfirmasi('Keluar dari Mading Digital?', { ok: 'Keluar' })) Session.keluar('Anda telah keluar.'); };
      $('#cari-global').onsubmit = (e) => { e.preventDefault(); const q = $('#q-global').value.trim(); if (q) location.hash = '#/cari?q=' + encodeURIComponent(q); };
      Shell.badgeNotif(); Bus.on('online', (on) => Shell.chipSync(on));
    },
    aktif(id) {
      const peta = { 'jadwal-on-call-input': 'jadwal-on-call', 'jadwal-cuti-input': 'jadwal-cuti', 'konten': 'memo', cari: 'dashboard', dokter: 'pengaturan' };
      id = peta[id] || id;
      $$('#sidebar [data-nav]').forEach((a) => { const on = a.dataset.nav === id; a.className = `flex items-center gap-3 h-10 px-3 rounded-lg font-label-md text-label-md transition-colors ${on ? 'bg-primary-container text-on-primary font-semibold shadow-inner border-l-4 border-secondary-container' : 'text-primary-fixed hover:bg-primary-container hover:text-on-primary'}`; if (on) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
      const mm = { dashboard: 'dashboard', 'jadwal-on-call': 'jadwal-on-call', 'jadwal-cuti': 'jadwal-on-call', memo: 'memo', meeting: 'menu', pengumuman: 'menu', notifikasi: 'notifikasi', menu: 'menu', laporan: 'menu', 'monitoring-pic': 'menu', pengguna: 'menu', pengaturan: 'menu' }[id] || 'menu';
      $$('#nav-bawah [data-nav]').forEach((a) => { const on = a.dataset.nav === mm; a.className = `relative flex flex-col items-center justify-center gap-0.5 h-16 ${on ? 'text-primary-container' : 'text-on-surface-variant'}`; const i = $('.material-symbols-outlined', a); if (i) i.classList.toggle('icon-fill', on); });
    },
    badgeNotif() { const b = $('#badge-notif'); if (!b) return; if (S.unread > 0) { b.textContent = S.unread > 99 ? '99+' : S.unread; b.classList.remove('hidden'); b.classList.add('inline-flex'); } else { b.classList.add('hidden'); b.classList.remove('inline-flex'); } },
    chipSync(on) { const c = $('#chip-sync'); if (!c) return; c.className = `hidden md:inline-flex pill ${on ? 'bg-[#dcfce7] text-[#166534]' : 'bg-secondary-fixed text-on-secondary-fixed-variant'}`; c.innerHTML = `<span class="w-2 h-2 rounded-full ${on ? 'bg-[#16a34a]' : 'bg-[#d97706]'}"></span>${on ? 'Live Sync: Terhubung' : 'Terputus — mencoba lagi'}`; }
  };
  M.Shell = Shell;

  // ==========================================================================
  // ROUTER
  // ==========================================================================
  const Router = {
    rutes: [], aktif: null, token: 0, destroy: null,
    daftar(pola, nama, o) { const kunci = []; const re = new RegExp('^' + pola.replace(/:([a-z]+)/g, (m, k) => { kunci.push(k); return '([^/]+)'; }) + '$'); Router.rutes.push({ re, kunci, nama, o: o || {} }); },
    parse() { const h = location.hash.replace(/^#/, '') || '/dashboard'; const [p, q] = h.split('?'); const params = {}; (q || '').split('&').filter(Boolean).forEach((kv) => { const i = kv.indexOf('='); params[decodeURIComponent(kv.slice(0, i < 0 ? undefined : i))] = i < 0 ? '' : decodeURIComponent(kv.slice(i + 1)); }); return { path: p, params }; },
    async jalan() {
      if (!S.token) return;
      const { path, params } = Router.parse();
      for (const r of Router.rutes) {
        const m = r.re.exec(path); if (!m) continue;
        r.kunci.forEach((k, i) => { params[k] = decodeURIComponent(m[i + 1]); });
        if (r.o.perm && !canAny(...[].concat(r.o.perm))) { $('#view').innerHTML = `<div class="p-6 max-w-xl mx-auto">${UI.kosong('lock', 'Anda tidak memiliki akses', 'Halaman ini hanya untuk peran tertentu. Hubungi Admin bila Anda memerlukannya.', '<a href="#/dashboard" class="btn-primary mt-4">Kembali ke Dashboard</a>')}</div>`; Shell.aktif('dashboard'); return; }
        const tok = ++Router.token; if (Router.destroy) { try { Router.destroy(); } catch (e) { } Router.destroy = null; }
        Shell.aktif(r.o.nav || r.nama); Router.aktif = r.nama;
        const el = $('#view'); el.scrollTop = 0; W.scrollTo(0, 0);
        const ctx = { params, token: tok, el, hidup: () => Router.token === tok };
        const v = M.views[r.nama]; if (!v) { el.innerHTML = UI.kosong('construction', 'Halaman belum tersedia'); return; }
        try { const d = await v.mount(el, ctx); if (typeof d === 'function') Router.destroy = d; if (Router.token === tok) { const h = el.querySelector('h1'); if (h && document.activeElement === document.body) el.focus({ preventScroll: true }); } } catch (e) { console.error(e); el.innerHTML = `<div class="p-6">${UI.galat({ message: 'Terjadi kesalahan menampilkan halaman.' }, false)}</div>`; }
        return;
      }
      $('#view').innerHTML = `<div class="p-6 max-w-xl mx-auto">${UI.kosong('search_off', 'Halaman tidak ditemukan', '', '<a href="#/dashboard" class="btn-primary mt-4">Ke Dashboard</a>')}</div>`;
    },
    mulai() { if (!Router._m) { Router._m = 1; addEventListener('hashchange', () => Router.jalan()); } Router.jalan(); }
  };
  M.Router = Router; M.views = M.views || {};

  // ==========================================================================
  // LOGIN
  // ==========================================================================
  const Login = {
    async tampil(pesan) {
      document.body.className = 'bg-surface font-body-md text-on-surface antialiased';
      document.body.innerHTML = `<div class="min-h-screen flex items-center justify-center p-4 bg-gradient-to-b from-primary-fixed/60 to-surface">
        <div class="card w-full max-w-md p-6 sm:p-8 text-center shadow-xl" style="border-radius:16px">
          <img src="img/logo-siloam.png" alt="Siloam" class="h-12 mx-auto mb-4">
          <h1 class="font-headline-md text-headline-md text-primary">Mading Digital SHLC</h1>
          <p class="text-body-md text-on-surface-variant mt-1">One Portal, One Information Center, Better Coordination</p>
          <div id="login-pesan" class="${pesan ? '' : 'hidden'} mt-5 text-left text-body-md rounded-lg p-3 bg-error-container text-on-error-container flex gap-2">${ic('error', 'text-[20px] shrink-0')}<span>${esc(pesan || '')}</span></div>
          <div class="mt-6 min-h-[44px] flex justify-center" id="gbtn"><div class="skel h-11 w-60"></div></div>
          <p class="mt-3 text-label-md text-on-surface-variant text-center">Di komputer bersama, gunakan jendela tamu atau penyamaran, lalu tutup setelah selesai.</p>
          <p class="text-label-sm text-on-surface-variant mt-5">Hanya untuk internal Siloam Hospitals Lippo Cikarang.<br>Gunakan akun Google yang didaftarkan Admin.</p>
        </div></div>`;
      const tampilPesan = (m) => { const p = $('#login-pesan'); p.classList.remove('hidden'); p.lastElementChild.textContent = m; };
      const cfg = await Api.call('auth.config', {}, { dedupe: false });
      if (!cfg.success) { $('#gbtn').innerHTML = `<button class="btn-primary" data-muat-ulang>Coba lagi</button>`; tampilPesan(cfg.message); return; }
      S.konfig = cfg.data;
      if (cfg.data.jaringan) await Net.cari();
      if (!cfg.data.googleClientId) { $('#gbtn').innerHTML = ''; tampilPesan('Google Client ID belum diisi di server. Ikuti langkah di panduan instalasi.'); return; }
      try { await muatSkrip('https://accounts.google.com/gsi/client'); } catch (e) { $('#gbtn').innerHTML = `<button class="btn-primary" data-muat-ulang>Coba lagi</button>`; tampilPesan('Tidak dapat memuat Google Sign-In. Periksa koneksi internet.'); return; }
      google.accounts.id.initialize({ client_id: cfg.data.googleClientId, callback: Login.balik, auto_select: false, ux_mode: 'popup', use_fedcm_for_prompt: true });
      $('#gbtn').innerHTML = ''; google.accounts.id.renderButton($('#gbtn'), { theme: 'outline', size: 'large', shape: 'pill', text: 'continue_with', locale: 'id', width: 300 });
    },
    async balik(resp) {
      const p = $('#login-pesan'), g = $('#gbtn'); if (g) g.style.opacity = '.5';
      const r = await Api.call('auth.google', { credential: resp.credential }, { dedupe: false });
      if (g) g.style.opacity = '1';
      if (!r.success) { if (p) { p.classList.remove('hidden'); p.lastElementChild.textContent = r.message; } return; }
      Session.simpan(r.data.token, r.data.me); await App.masuk();
    }
  };
  M.Login = Login;

  // IP publik (hanya bila pembatasan jaringan RS aktif) — pemeriksaan lunak, IP dilaporkan peramban
  const Net = { async cari() { try { const c = sessionStorage.getItem('mading.ip'); if (c) { Api.ip = c; return c; } const r = await fetch('https://api.ipify.org?format=json', { cache: 'no-store' }); const j = await r.json(); Api.ip = j.ip || ''; if (Api.ip) sessionStorage.setItem('mading.ip', Api.ip); } catch (e) { Api.ip = ''; } return Api.ip; } };
  M.Net = Net;

  // ==========================================================================
  // APLIKASI
  // ==========================================================================
  const App = {
    async mulai() {
      if (!CFG.API_URL) { document.body.innerHTML = `<div class="p-8 max-w-xl mx-auto"><div class="card p-6"><h1 class="font-headline-sm text-primary mb-2">Alamat API belum diatur</h1><p class="text-on-surface-variant">Isi <code>API_URL</code> di <code>js/config.js</code> dengan URL Web App Apps Script (…/exec), lalu muat ulang halaman.</p></div></div>`; return; }
      if (Session.muat()) { const ok = await App.masuk(true); if (ok) return; if (!S.token) return; /* token ditolak server: Session.habis sudah menampilkan login + pesan, jangan ditimpa */ }
      Login.tampil();
    },
    async masuk(senyap) {
      if (CFG.PAKAI_IP !== false && !Api.ip) { try { const c = sessionStorage.getItem('mading.ip'); if (c) Api.ip = c; } catch (e) { } }
      const cache = Cache.get(Api.key('boot', {}));
      const r = await Api.call('boot', {}, { dedupe: false });
      if (!r.success) {
        if (r.code === 'NETWORK') return false;
        if (r.code === 'NETWORK_FAIL' && cache && cache.d && senyap) { App.terapkanBoot(cache.d); App.tampilkan(); UI.toast('Mode luring: menampilkan data terakhir.', 'warn'); Sync.mulai(); return true; }
        if (!senyap) UI.toast(r.message, 'bad'); return false;
      }
      App.terapkanBoot(r.data); Cache.set(Api.key('boot', {}), { t: Date.now(), v: {}, d: r.data });
      App.tampilkan(); Sync.mulai(); Api.jadwalkanPrefetch(); return true;
    },
    terapkanBoot(b) {
      S.me = b.me; S.perms = {}; (b.me.perms || []).forEach((p) => { S.perms[p] = 1; }); S.sync = b.sync || {}; S.hariIni = b.hariIni; S.hariOnCall = b.hariOnCall || b.hariIni; S.hariOffset = Date.parse(b.waktuServer + '+07:00') - Date.now(); S.settings = b.settings || {}; S.unread = b.unread || 0; S.boot = b;
      LS.set(SKEY, { token: S.token, me: b.me });
    },
    tampilkan() { Shell.render(); Router.mulai(); }
  };
  M.App = App;

  Object.assign(M, { $, $$, esc, ic, BLN, BLN_P, HARI, hariIni, tanggalOnCall, dow, tambahHari, tgl, tglPanjang, bulanNama, geserBulan, jam, waktuLengkap, relatif, inisial, debounce, uid, ukuran, telHref, namaSlot, muatSkrip, unduh, fileKeB64, can, canAny, Bus, LS });
})(window);
