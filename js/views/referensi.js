/* views/referensi.js — Kalender event, Perpustakaan SOP, Direktori dokter. */
(function () {
  'use strict';
  const M = window.M, { $, $$, esc, ic, UI, Api, S, can } = M, H = M.H;
  const br = (s) => esc(s).replace(/\n/g, '<br>');
  const ROLES = [['RMO', 'Dokter RMO'], ['HEAD_RMO', 'Head RMO'], ['HEAD_OPD', 'Head OPD'], ['AMA', 'AMA'], ['MANAJEMEN', 'Direktur / Manajemen'], ['ADMIN', 'Admin']];
  const HARI_S = ['Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab', 'Min'];
  const jamPendek = (j) => (j ? j.replace(':', '.') : '');
  const tutupModal = (el) => { const x = $('[data-x]', el); if (x) x.click(); };
  const debounce = (f, ms) => { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => f(...a), ms); }; };

  // ==========================================================================
  // KALENDER EVENT
  // ==========================================================================
  const KAT = { 'Rapat': ['bg-[#dbeafe] text-[#1e3a8a]', 'groups'], 'Pelatihan': ['bg-[#dcfce7] text-[#166534]', 'school'], 'Simulasi / Drill': ['bg-[#fef3c7] text-[#92400e]', 'emergency'], 'Akreditasi / Audit': ['bg-[#ede9fe] text-[#5b21b6]', 'verified'], 'Sosialisasi': ['bg-[#ccfbf1] text-[#115e59]', 'campaign'], 'Lainnya': ['bg-surface-container text-on-surface-variant', 'event'] };
  const kat = (k) => KAT[k] || KAT.Lainnya;
  const rentang = (e) => (e.selesai && e.selesai !== e.mulai ? `${M.tgl(e.mulai)} – ${M.tgl(e.selesai)}` : M.tglPanjang(e.mulai)) + (e.jam_mulai ? ` · ${jamPendek(e.jam_mulai)}${e.jam_selesai ? '–' + jamPendek(e.jam_selesai) : ''} WIB` : '');
  const lihatTarget = (t) => (!t || t === 'ALL' ? 'Semua pengguna' : t.split(',').map((r) => (ROLES.find((x) => x[0] === r) || [r, r])[1]).join(', '));

  M.views.kalender = {
    mount(el, ctx) {
      const hi = M.hariIni(), st = { bulan: /^\d{4}-(0[1-9]|1[0-2])$/.test(ctx.params.bulan || '') ? ctx.params.bulan : hi.slice(0, 7), data: null, f: '' }; let off = null;
      const tulis = can('event.write');
      const kerangka = () => {
        el.innerHTML = H.page('Kalender Event', 'Rapat, pelatihan, simulasi, dan agenda penting rumah sakit.', tulis ? `<button class="btn-primary" id="ev-baru">${ic('add', 'text-[20px]')} Tambah event</button>` : '',
          `<div class="flex flex-wrap items-center gap-2 mb-4"><div class="flex items-center gap-1"><button class="btn-ghost !px-2" id="ev-prev" aria-label="Bulan sebelumnya">${ic('chevron_left')}</button><h2 class="font-title-md text-primary min-w-[9.5rem] text-center" id="ev-judul" aria-live="polite"></h2><button class="btn-ghost !px-2" id="ev-next" aria-label="Bulan berikutnya">${ic('chevron_right')}</button></div><button class="btn-ghost" id="ev-hari">Bulan ini</button>
            <select id="ev-f" class="field !w-auto ml-auto" aria-label="Filter kategori"><option value="">Semua kategori</option>${Object.keys(KAT).map((k) => `<option>${esc(k)}</option>`).join('')}</select></div><div id="ev-isi"></div>`);
        $('#ev-prev').onclick = () => ganti(-1); $('#ev-next').onclick = () => ganti(1); $('#ev-hari').onclick = () => { st.bulan = hi.slice(0, 7); muat(); };
        $('#ev-f').onchange = (e) => { st.f = e.target.value; gambar(); }; if (tulis) $('#ev-baru').onclick = () => form(null, st.bulan === hi.slice(0, 7) ? hi : st.bulan + '-01');
      };
      const ganti = (n) => { st.bulan = M.geserBulan(st.bulan, n); muat(); };
      const muat = () => {
        if (off) off(); $('#ev-judul').textContent = M.bulanNama(st.bulan); st.data = null;
        off = H.muat(ctx, { target: $('#ev-isi'), action: 'event.bulan', data: { bulan: st.bulan }, scopes: ['event'], hari: true, skeleton: UI.skeleton(5, 'h-16'), render: (d) => { if (d.bulan !== st.bulan) return; st.data = d; gambar(); } });
      };
      const saring = () => (st.data ? st.data.rows.filter((e) => !st.f || e.kategori === st.f) : []);
      const chip = (e) => `<span class="block truncate rounded px-1 py-0.5 text-[11px] leading-tight ${kat(e.kategori)[0]} ${e.status === 'Batal' ? 'line-through opacity-60' : ''}">${e.jam_mulai ? jamPendek(e.jam_mulai) + ' ' : ''}${esc(e.judul)}</span>`;
      const gambar = () => {
        const box = $('#ev-isi'); if (!box || !st.data) return; const rows = saring(), hiBln = st.bulan;
        const awal = st.bulan + '-01', pad = (M.dow(awal) + 6) % 7, jml = new Date(Date.UTC(+hiBln.slice(0, 4), +hiBln.slice(5, 7), 0)).getUTCDate();
        const sel = []; for (let i = 0; i < pad; i++) sel.push('<div class="hidden md:block bg-surface-container-low/50 min-h-[5.5rem]"></div>');
        for (let d = 1; d <= jml; d++) {
          const t = st.bulan + '-' + String(d).padStart(2, '0'), ev = rows.filter((e) => e.mulai <= t && e.selesai >= t), ini = t === hi;
          sel.push(`<button type="button" class="flex flex-col items-stretch justify-start text-left bg-surface-container-lowest min-h-[5.5rem] p-1.5 hover:bg-primary-fixed/30 focus:outline-none focus-visible:ring-2 ring-primary-container ${ini ? 'ring-2 ring-inset ring-secondary-container' : ''}" data-tgl="${t}" aria-label="${esc(M.tglPanjang(t))}, ${ev.length} event"><span class="self-start text-label-md ${ini ? 'bg-primary-container text-on-primary rounded-full px-1.5' : 'text-on-surface-variant'}">${d}</span><span class="mt-1 block space-y-0.5">${ev.slice(0, 3).map(chip).join('')}${ev.length > 3 ? `<span class="block text-[11px] text-on-surface-variant">+${ev.length - 3} lagi</span>` : ''}</span></button>`);
        }
        const grid = `<div class="hidden md:block card overflow-hidden"><div class="grid grid-cols-7 bg-primary-container text-on-primary text-label-md text-center">${HARI_S.map((h) => `<div class="py-1.5">${h}</div>`).join('')}</div><div class="grid grid-cols-7 gap-px bg-outline-variant/50">${sel.join('')}</div></div>`;
        const agenda = rows.length ? rows.map((e) => `<button type="button" class="card p-3 w-full text-left flex gap-3 items-start hover:shadow-md" data-ev="${esc(e.event_id)}"><span class="pill ${kat(e.kategori)[0]} shrink-0">${ic(kat(e.kategori)[1], 'text-[14px]')}${esc(e.kategori)}</span><span class="min-w-0"><span class="block font-title-md text-primary ${e.status === 'Batal' ? 'line-through' : ''}">${esc(e.judul)}${e.status === 'Batal' ? ' <span class="pill bg-error-container text-on-error-container no-underline">Dibatalkan</span>' : ''}</span><span class="block text-body-md text-on-surface-variant">${esc(rentang(e))}${e.lokasi ? ' · ' + esc(e.lokasi) : ''}</span></span></button>`).join('') : UI.kosong('event_available', 'Belum ada event bulan ini', tulis ? 'Tekan "Tambah event" untuk membuat agenda.' : 'Agenda akan muncul di sini setelah dibuat.');
        box.innerHTML = `${grid}<h3 class="font-title-md text-primary mt-4 mb-2 flex items-center gap-2">${ic('list', 'text-[22px]')}Agenda ${esc(M.bulanNama(st.bulan))} (${rows.length})</h3><div class="space-y-2" id="ev-agenda">${agenda}</div>`;
        $$('[data-ev]', box).forEach((b) => { b.onclick = () => detail(rows.find((e) => e.event_id === b.dataset.ev)); });
        $$('[data-tgl]', box).forEach((b) => { b.onclick = () => hariModal(b.dataset.tgl, rows); });
      };
      const hariModal = (t, rows) => {
        const ev = rows.filter((e) => e.mulai <= t && e.selesai >= t);
        UI.modal({ judul: M.tglPanjang(t), isi: ev.length ? `<div class="space-y-2">${ev.map((e) => `<button type="button" class="card p-3 w-full text-left" data-ev="${esc(e.event_id)}"><span class="pill ${kat(e.kategori)[0]}">${esc(e.kategori)}</span> <span class="font-title-md text-primary ${e.status === 'Batal' ? 'line-through' : ''}">${esc(e.judul)}</span><span class="block text-body-md text-on-surface-variant">${esc(rentang(e))}</span></button>`).join('')}</div>` : '<p class="text-on-surface-variant">Tidak ada event pada tanggal ini.</p>',
          tombol: [{ id: 'x', label: 'Tutup', gaya: 'btn-ghost' }].concat(tulis ? [{ id: 'baru', label: 'Tambah event di tanggal ini', gaya: 'btn-primary' }] : []),
          saatBuka: (m) => { $$('[data-ev]', m).forEach((b) => { b.onclick = () => { tutupModal(m); detail(ev.find((e) => e.event_id === b.dataset.ev)); }; }); } }).then((v) => { if (v === 'baru') form(null, t); });
      };
      const detail = (e) => {
        if (!e) return;
        UI.modal({ judul: e.judul, isi: `<div class="space-y-3"><div class="flex flex-wrap gap-2"><span class="pill ${kat(e.kategori)[0]}">${ic(kat(e.kategori)[1], 'text-[14px]')}${esc(e.kategori)}</span>${e.status === 'Batal' ? '<span class="pill bg-error-container text-on-error-container">Dibatalkan</span>' : ''}</div>
          <div class="flex gap-2">${ic('schedule', 'text-[20px] text-on-surface-variant')}<span>${esc(rentang(e))}</span></div>${e.lokasi ? `<div class="flex gap-2">${ic('location_on', 'text-[20px] text-on-surface-variant')}<span>${esc(e.lokasi)}</span></div>` : ''}
          ${e.deskripsi ? `<p class="text-body-lg leading-relaxed">${br(e.deskripsi)}</p>` : ''}${e.tautan ? `<a class="btn-ghost inline-flex" target="_blank" rel="noopener noreferrer" href="${esc(e.tautan)}">${ic('open_in_new', 'text-[20px]')} Buka tautan</a>` : ''}
          <div class="text-label-sm text-on-surface-variant">Untuk: ${esc(lihatTarget(e.target_role))}</div></div>`,
          tombol: [{ id: 'x', label: 'Tutup', gaya: 'btn-ghost' }].concat(tulis ? [{ id: 'batal', label: e.status === 'Batal' ? 'Aktifkan kembali' : 'Batalkan event', gaya: 'btn-ghost' }, { id: 'ubah', label: 'Ubah', gaya: 'btn-primary' }] : []) }).then(async (v) => {
          if (v === 'ubah') form(e);
          if (v === 'batal') { const batal = e.status !== 'Batal'; if (batal && !(await UI.konfirmasi(`Batalkan event <strong>${esc(e.judul)}</strong>? Peserta akan mendapat notifikasi.`, { ok: 'Batalkan event', bahaya: true }))) return; if (UI.hasil(await Api.call('event.batal', { event_id: e.event_id, batal }))) { await Api.setelahTulis(); muat(); } }
        });
      };
      const form = (e, tglAwal) => {
        const v = e || { judul: '', kategori: 'Rapat', mulai: tglAwal || hi, selesai: '', jam_mulai: '', jam_selesai: '', lokasi: '', deskripsi: '', tautan: '', target_role: 'ALL' }, pilih = v.target_role === 'ALL' ? ROLES.map((r) => r[0]) : v.target_role.split(',');
        const f = (id, lbl, isi, kls) => `<div class="${kls || ''}"><label class="lbl" for="${id}">${lbl}</label>${isi}</div>`;
        UI.modal({ judul: e ? 'Ubah event' : 'Tambah event', lebar: 'sm:max-w-2xl', isi: `<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          ${f('fe-judul', 'Judul', `<input id="fe-judul" class="field" maxlength="150" value="${esc(v.judul)}" data-fokus>`, 'sm:col-span-2')}
          ${f('fe-kat', 'Kategori', `<select id="fe-kat" class="field">${Object.keys(KAT).map((k) => `<option ${k === v.kategori ? 'selected' : ''}>${esc(k)}</option>`).join('')}</select>`)}${f('fe-lok', 'Lokasi', `<input id="fe-lok" class="field" maxlength="120" value="${esc(v.lokasi)}" placeholder="Aula, Ruang Rapat Lt. 3, Zoom…">`)}
          ${f('fe-mulai', 'Tanggal mulai', `<input id="fe-mulai" type="date" class="field" value="${esc(v.mulai)}">`)}${f('fe-selesai', 'Tanggal selesai (kosong = sehari)', `<input id="fe-selesai" type="date" class="field" value="${esc(v.selesai && v.selesai !== v.mulai ? v.selesai : '')}">`)}
          ${f('fe-jm', 'Jam mulai (WIB)', `<input id="fe-jm" type="time" class="field" value="${esc(v.jam_mulai)}">`)}${f('fe-js', 'Jam selesai (WIB)', `<input id="fe-js" type="time" class="field" value="${esc(v.jam_selesai)}">`)}
          ${f('fe-desk', 'Deskripsi', `<textarea id="fe-desk" class="field" rows="3" maxlength="1000">${esc(v.deskripsi)}</textarea>`, 'sm:col-span-2')}${f('fe-url', 'Tautan (https://…, opsional)', `<input id="fe-url" class="field" maxlength="300" value="${esc(v.tautan)}" placeholder="https://zoom.us/j/…">`, 'sm:col-span-2')}
          <fieldset class="sm:col-span-2"><legend class="lbl">Untuk siapa</legend><div class="flex flex-wrap gap-x-4 gap-y-1">${ROLES.map(([k, l]) => `<label class="flex items-center gap-1.5 text-body-md"><input type="checkbox" class="rounded" data-role="${k}" ${pilih.includes(k) ? 'checked' : ''}> ${esc(l)}</label>`).join('')}</div><p class="text-label-sm text-on-surface-variant mt-1">Semua dicentang = tampil untuk semua pengguna.</p></fieldset></div><p id="fe-err" class="text-error text-body-md mt-3" role="alert"></p>`,
          tombol: [{ id: 'x', label: 'Batal', gaya: 'btn-ghost' }, { id: 'simpan', label: 'Simpan', gaya: 'btn-primary' }],
          saatKlik: (id, m) => {
            if (id !== 'simpan') return true; const b = $('[data-b="simpan"]', m), err = $('#fe-err', m); err.textContent = ''; b.disabled = true;
            const dipilih = $$('[data-role]', m).filter((c) => c.checked).map((c) => c.dataset.role); if (!dipilih.length) { err.textContent = 'Pilih minimal satu peran penerima.'; b.disabled = false; return false; }
            Api.call('event.simpan', { event_id: e ? e.event_id : '', judul: $('#fe-judul', m).value, kategori: $('#fe-kat', m).value, lokasi: $('#fe-lok', m).value, mulai: $('#fe-mulai', m).value, selesai: $('#fe-selesai', m).value, jam_mulai: $('#fe-jm', m).value, jam_selesai: $('#fe-js', m).value, deskripsi: $('#fe-desk', m).value, tautan: $('#fe-url', m).value, target_role: dipilih.length === ROLES.length ? 'ALL' : dipilih.join(',') }).then(async (r) => {
              b.disabled = false; if (!r.success) { err.textContent = r.message; return; } UI.toast(r.message, 'ok'); tutupModal(m); await Api.setelahTulis(); const mb = $('#fe-mulai', m).value.slice(0, 7); if (mb && mb !== st.bulan) st.bulan = mb; muat();
            }); return false;
          } });
      };
      kerangka(); muat();
      return () => { if (off) off(); };
    }
  };

  // ==========================================================================
  // PERPUSTAKAAN SOP
  // ==========================================================================
  M.views.sop = {
    mount(el, ctx) {
      const hi = M.hariIni(), tulis = can('sop.write'), st = { q: '', kat: '', status: 'Aktif', data: null }; let off = null; const sorot = ctx.params.id || '';
      el.innerHTML = H.page('Perpustakaan SOP', 'Standar Prosedur Operasional terkini: cari, buka dokumen, dan lihat jadwal tinjau ulangnya.', tulis ? `<button class="btn-primary" id="sp-baru">${ic('add', 'text-[20px]')} Tambah SOP</button>` : '',
        `<div class="card p-3 mb-4 flex flex-wrap gap-2 items-center"><div class="relative grow min-w-[12rem]">${ic('search', 'absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px]')}<input id="sp-q" class="field !pl-10" type="search" placeholder="Cari judul, nomor, unit…" aria-label="Cari SOP"></div>
          <select id="sp-k" class="field !w-auto" aria-label="Kategori"><option value="">Semua kategori</option></select>${tulis ? `<div class="flex rounded-lg border border-outline-variant overflow-hidden" role="group" aria-label="Status"><button class="px-3 py-2 text-label-md" data-st="Aktif">Aktif</button><button class="px-3 py-2 text-label-md" data-st="Arsip">Arsip</button></div>` : ''}</div><div id="sp-isi"></div>`);
      const q = $('#sp-q'); q.oninput = debounce(() => { st.q = q.value; gambar(); }, 120); $('#sp-k').onchange = (e) => { st.kat = e.target.value; gambar(); };
      $$('[data-st]', el).forEach((b) => { b.onclick = () => { st.status = b.dataset.st; gambar(); }; }); if (tulis) $('#sp-baru').onclick = () => form(null);
      const tinjau = (s) => { if (!s.tinjau_ulang) return ''; if (s.tinjau_ulang < hi) return `<span class="pill bg-error-container text-on-error-container">${ic('history', 'text-[14px]')}Perlu ditinjau (${esc(M.tgl(s.tinjau_ulang))})</span>`; if (s.tinjau_ulang <= M.tambahHari(hi, 60)) return `<span class="pill bg-secondary-fixed text-on-secondary-fixed">${ic('schedule', 'text-[14px]')}Tinjau ulang ${esc(M.tgl(s.tinjau_ulang))}</span>`; return `<span class="text-label-sm text-on-surface-variant">Tinjau ulang ${esc(M.tgl(s.tinjau_ulang))}</span>`; };
      const gambar = () => {
        const box = $('#sp-isi'); if (!box || !st.data) return; $$('[data-st]', el).forEach((b) => { const a = b.dataset.st === st.status; b.className = 'px-3 py-2 text-label-md ' + (a ? 'bg-primary-container text-on-primary' : 'bg-surface-container-lowest'); b.setAttribute('aria-pressed', a); });
        const kata = st.q.trim().toLowerCase().split(/\s+/).filter(Boolean);
        const rows = st.data.rows.filter((s) => (tulis ? s.status === st.status : s.status === 'Aktif') && (!st.kat || s.kategori === st.kat) && kata.every((w) => [s.nomor, s.judul, s.unit, s.kategori, s.ringkasan].join(' ').toLowerCase().includes(w)));
        box.innerHTML = rows.length ? `<p class="text-label-md text-on-surface-variant mb-2" aria-live="polite">${rows.length} SOP</p><div class="space-y-3">${rows.map((s) => `<article class="card p-4 ${s.sop_id === sorot ? 'ring-2 ring-secondary-container' : ''}" id="sop-${esc(s.sop_id)}"><div class="flex flex-wrap items-start gap-3 justify-between"><div class="min-w-0"><div class="flex flex-wrap gap-2 items-center mb-1">${s.nomor ? `<span class="pill bg-primary-fixed text-primary-container">${esc(s.nomor)}</span>` : ''}<span class="pill bg-surface-container text-on-surface-variant">${esc(s.kategori || 'Lainnya')}</span><span class="text-label-sm text-on-surface-variant">Versi ${esc(s.versi)}</span>${s.status === 'Arsip' ? '<span class="pill bg-error-container text-on-error-container">Diarsipkan</span>' : ''}</div><h3 class="font-title-md text-primary">${esc(s.judul)}</h3>${s.unit ? `<div class="text-body-md text-on-surface-variant">${esc(s.unit)}</div>` : ''}</div>
          <div class="flex flex-wrap gap-2">${s.file_id ? `<button class="btn-primary" data-buka="${esc(s.sop_id)}">${ic('description', 'text-[20px]')} Buka dokumen</button>` : ''}${s.tautan ? `<a class="btn-ghost" target="_blank" rel="noopener noreferrer" href="${esc(s.tautan)}">${ic('open_in_new', 'text-[20px]')} Tautan</a>` : ''}${tulis ? `<button class="btn-ghost" data-ubah="${esc(s.sop_id)}" aria-label="Ubah ${esc(s.judul)}">${ic('edit', 'text-[20px]')}</button><button class="btn-ghost" data-arsip="${esc(s.sop_id)}" aria-label="${s.status === 'Arsip' ? 'Aktifkan' : 'Arsipkan'} ${esc(s.judul)}">${ic(s.status === 'Arsip' ? 'unarchive' : 'archive', 'text-[20px]')}</button>` : ''}</div></div>
          ${s.ringkasan ? `<p class="mt-2 text-body-md">${br(s.ringkasan)}</p>` : ''}<div class="mt-2 flex flex-wrap gap-3 items-center text-label-sm text-on-surface-variant">${s.berlaku_sejak ? `<span>Berlaku sejak ${esc(M.tgl(s.berlaku_sejak))}</span>` : ''}${tinjau(s)}</div></article>`).join('')}</div>` : UI.kosong('menu_book', st.data.rows.length ? 'Tidak ada SOP yang cocok' : 'Belum ada SOP', st.data.rows.length ? 'Ubah kata kunci atau filter kategori.' : tulis ? 'Tekan "Tambah SOP" untuk mengunggah SOP pertama.' : 'SOP akan muncul di sini setelah diunggah.');
        $$('[data-buka]', box).forEach((b) => { b.onclick = () => M.bukaBerkas({ id: st.data.rows.find((s) => s.sop_id === b.dataset.buka).file_id }, b); });
        $$('[data-ubah]', box).forEach((b) => { b.onclick = () => form(st.data.rows.find((s) => s.sop_id === b.dataset.ubah)); });
        $$('[data-arsip]', box).forEach((b) => { b.onclick = async () => { const s = st.data.rows.find((x) => x.sop_id === b.dataset.arsip), arsip = s.status !== 'Arsip'; if (arsip && !(await UI.konfirmasi(`Arsipkan <strong>${esc(s.judul)}</strong>? SOP tidak lagi tampil bagi pengguna biasa.`, { ok: 'Arsipkan' }))) return; if (UI.hasil(await Api.call('sop.arsip', { sop_id: s.sop_id, arsip }))) Api.setelahTulis(); }; });
        const t = sorot && $('#sop-' + sorot, box); if (t && !st.sudahSorot) { st.sudahSorot = true; t.scrollIntoView({ block: 'center' }); }
      };
      const form = (s) => {
        const v = s || { nomor: '', judul: '', kategori: 'Klinis', unit: '', versi: '1', berlaku_sejak: '', tinjau_ulang: '', ringkasan: '', file_id: '', tautan: '' };
        const f = (id, lbl, isi, kls) => `<div class="${kls || ''}"><label class="lbl" for="${id}">${lbl}</label>${isi}</div>`;
        UI.modal({ judul: s ? 'Ubah SOP' : 'Tambah SOP', lebar: 'sm:max-w-2xl', isi: `<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">
          ${f('fs-judul', 'Judul SOP', `<input id="fs-judul" class="field" maxlength="200" value="${esc(v.judul)}" data-fokus>`, 'sm:col-span-2')}${f('fs-nomor', 'Nomor dokumen', `<input id="fs-nomor" class="field" maxlength="60" value="${esc(v.nomor)}" placeholder="PAN-SHG-K3RS-002">`)}${f('fs-versi', 'Versi', `<input id="fs-versi" class="field" maxlength="20" value="${esc(v.versi)}">`)}
          ${f('fs-kat', 'Kategori', `<input id="fs-kat" class="field" maxlength="60" list="fs-kat-l" value="${esc(v.kategori)}"><datalist id="fs-kat-l">${((st.data && st.data.kategori) || []).map((k) => `<option value="${esc(k)}">`).join('')}</datalist>`)}${f('fs-unit', 'Unit / pemilik dokumen', `<input id="fs-unit" class="field" maxlength="80" value="${esc(v.unit)}" placeholder="Komite K3RS">`)}
          ${f('fs-bs', 'Berlaku sejak', `<input id="fs-bs" type="date" class="field" value="${esc(v.berlaku_sejak)}">`)}${f('fs-tu', 'Tinjau ulang pada', `<input id="fs-tu" type="date" class="field" value="${esc(v.tinjau_ulang)}">`)}
          ${f('fs-ring', 'Ringkasan (opsional)', `<textarea id="fs-ring" class="field" rows="3" maxlength="600">${esc(v.ringkasan)}</textarea>`, 'sm:col-span-2')}
          ${f('fs-file', 'Berkas SOP (PDF/Word/Excel/gambar, maks. 10 MB)' + (v.file_id ? ' — kosongkan untuk tetap memakai berkas saat ini' : ''), `<input id="fs-file" type="file" class="field" accept=".pdf,.doc,.docx,.xls,.xlsx,.png,.jpg,.jpeg">`, 'sm:col-span-2')}${f('fs-url', 'Atau tautan dokumen (https://…)', `<input id="fs-url" class="field" maxlength="300" value="${esc(v.tautan)}">`, 'sm:col-span-2')}</div><p id="fs-err" class="text-error text-body-md mt-3" role="alert"></p>`,
          tombol: [{ id: 'x', label: 'Batal', gaya: 'btn-ghost' }, { id: 'simpan', label: 'Simpan', gaya: 'btn-primary' }],
          saatKlik: (id, m) => {
            if (id !== 'simpan') return true; const b = $('[data-b="simpan"]', m), err = $('#fs-err', m); err.textContent = ''; b.disabled = true; b.textContent = 'Menyimpan…';
            (async () => {
              const pulih = () => { b.disabled = false; b.textContent = 'Simpan'; }; let fid = v.file_id; const berkas = $('#fs-file', m).files[0];
              if (berkas) { if (berkas.size > 10 * 1024 * 1024) { err.textContent = 'Ukuran berkas maksimal 10 MB.'; return pulih(); } const u = await Api.call('file.upload', { nama: berkas.name, b64: await M.fileKeB64(berkas), konteks: 'sop' }, { timeout: 90000, dedupe: false }); if (!u.success) { err.textContent = u.message; return pulih(); } fid = u.data.id; }
              const r = await Api.call('sop.simpan', { sop_id: s ? s.sop_id : '', judul: $('#fs-judul', m).value, nomor: $('#fs-nomor', m).value, versi: $('#fs-versi', m).value, kategori: $('#fs-kat', m).value, unit: $('#fs-unit', m).value, berlaku_sejak: $('#fs-bs', m).value, tinjau_ulang: $('#fs-tu', m).value, ringkasan: $('#fs-ring', m).value, file_id: fid, tautan: $('#fs-url', m).value });
              if (!r.success) { err.textContent = r.message; return pulih(); } UI.toast(r.message, 'ok'); tutupModal(m); Api.setelahTulis();
            })(); return false;
          } });
      };
      // muat DI AKHIR: dengan cache (mis. hasil prefetch) `render` dipanggil sinkron, jadi semua fungsi harus sudah dideklarasikan
      off = H.muat(ctx, { target: $('#sp-isi'), action: 'sop.list', data: {}, scopes: ['sop'], hari: true, skeleton: UI.skeleton(4, 'h-28'), render: (d) => { st.data = d; const k = $('#sp-k'), cur = k.value; k.innerHTML = '<option value="">Semua kategori</option>' + d.kategori.map((x) => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join(''); gambar(); } });
      return () => { if (off) off(); };
    }
  };

  // ==========================================================================
  // DIREKTORI DOKTER (dalam aplikasi)
  // ==========================================================================
  M.views.direktori = {
    mount(el, ctx) {
      const st = { q: '', sp: '', data: null }; let off = null;
      el.innerHTML = H.page('Direktori Dokter', 'Cari dokter spesialis, lihat siapa yang sedang on-call, dan hubungi langsung.', (can('doctors.manage') ? '<a class="btn-ghost" href="#/dokter">' + ic('edit', 'text-[20px]') + ' Kelola data dokter</a>' : '') + (can('settings.manage') ? '<a class="btn-ghost" href="#/pengaturan">' + ic('share', 'text-[20px]') + ' Tautan publik</a>' : ''),
        `<div class="card p-3 mb-4 flex flex-wrap gap-2 items-center"><div class="relative grow min-w-[12rem]">${ic('search', 'absolute left-3 top-1/2 -translate-y-1/2 text-on-surface-variant text-[20px]')}<input id="dr-q" class="field !pl-10" type="search" placeholder="Cari nama atau spesialisasi…" aria-label="Cari dokter"></div><select id="dr-sp" class="field !w-auto" aria-label="Spesialisasi"><option value="">Semua spesialisasi</option></select><label class="flex items-center gap-2 text-body-md"><input type="checkbox" id="dr-oc" class="rounded"> Hanya yang on-call</label></div><div id="dr-isi"></div>`);
      const q = $('#dr-q'); q.oninput = debounce(() => { st.q = q.value; gambar(); }, 120); $('#dr-sp').onchange = (e) => { st.sp = e.target.value; gambar(); }; $('#dr-oc').onchange = () => gambar();
      const gambar = () => {
        const box = $('#dr-isi'); if (!box || !st.data) return; const kata = st.q.trim().toLowerCase().split(/\s+/).filter(Boolean), oc = $('#dr-oc').checked;
        const rows = st.data.rows.filter((r) => (!st.sp || r.spesialisasi === st.sp) && (!oc || r.oncall.length) && kata.every((w) => (r.nama + ' ' + r.spesialisasi).toLowerCase().includes(w)));
        box.innerHTML = rows.length ? `<p class="text-label-md text-on-surface-variant mb-2" aria-live="polite">${rows.length} dokter · status on-call menurut jadwal yang berlaku ${esc(M.tgl(st.data.tanggalOnCall))} pukul 08.00</p><div class="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">${rows.map((r) => `<div class="card p-4 flex gap-3 items-start">${UI.avatar(r.nama)}<div class="min-w-0"><div class="font-title-md text-primary break-words">${esc(r.nama)}</div><div class="text-body-md text-on-surface-variant">${esc(r.spesialisasi)}</div><div class="mt-1 flex flex-wrap gap-1.5">${r.oncall.length ? `<span class="pill bg-[#dcfce7] text-[#166534]">${ic('perm_phone_msg', 'text-[14px]')}On-call: ${esc(r.oncall.join(', '))}</span>` : ''}${r.cuti ? '<span class="pill bg-secondary-fixed text-on-secondary-fixed">Cuti hari ini</span>' : ''}</div>${r.kontak ? `<div class="mt-1 text-body-md">${ic('call', 'text-[16px] text-on-surface-variant')} ${UI.tel(r.kontak)}</div>` : ''}</div></div>`).join('')}</div>` : (st.data.rows.length ? UI.kosong('badge', 'Dokter tidak ditemukan', 'Ubah kata kunci atau filter.') : UI.kosong('badge', 'Direktori dokter belum diisi', can('doctors.manage') ? 'Buka "Kelola data dokter" lalu tekan "Ambil dari jadwal" untuk mengisinya.' : 'Admin belum mengisi data dokter.'));
      };
      // muat DI AKHIR: dengan cache (mis. hasil prefetch) `render` dipanggil sinkron, jadi semua fungsi harus sudah dideklarasikan
      off = H.muat(ctx, { target: $('#dr-isi'), action: 'dokter.direktori', data: {}, scopes: ['dokter', 'oncall', 'cuti'], hari: true, skeleton: UI.skeleton(5, 'h-16'), render: (d) => { st.data = d; const k = $('#dr-sp'), cur = k.value; k.innerHTML = '<option value="">Semua spesialisasi</option>' + d.spesialisasi.map((x) => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join(''); gambar(); } });
      return () => { if (off) off(); };
    }
  };
})();
