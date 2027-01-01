/* views/dashboard.js — helper tampilan bersama, Dashboard, Menu (ponsel), Pencarian, Notifikasi. */
(function () {
  'use strict';
  const M = window.M, { $, $$, esc, ic, UI, Api, S, Bus, can, LS } = M;

  // ==========================================================================
  // HELPER TAMPILAN BERSAMA
  // ==========================================================================
  const H = (M.H = {});
  H.page = (judul, desk, aksi, isi, lebar) => `<div class="${lebar || 'max-w-[1280px]'} mx-auto px-4 sm:px-6 py-5">
    <div class="flex flex-wrap items-start justify-between gap-3 mb-5"><div class="min-w-0"><h1 class="font-headline-md text-headline-md text-primary">${esc(judul)}</h1>${desk ? `<p class="text-body-md text-on-surface-variant mt-1">${desk}</p>` : ''}</div><div class="flex flex-wrap gap-2 items-center no-print">${aksi || ''}</div></div>${isi || ''}</div>`;
  H.kartuJudul = (judul, ikon, kanan) => `<div class="flex items-center justify-between gap-2 mb-3"><h2 class="font-title-md text-title-md text-primary flex items-center gap-2">${ikon ? ic(ikon, 'text-[22px] text-primary-container') : ''}${esc(judul)}</h2>${kanan || ''}</div>`;
  /** Muat data dengan cache SWR + render ulang otomatis saat versi sinkron berubah. Mengembalikan fungsi pembersih. */
  H.muat = (ctx, o) => {
    const el = o.target;
    const ada = M.Cache.get(Api.key(o.action, o.data));
    if (!ada || ada.s) el.innerHTML = o.skeleton || `<div class="grid gap-3">${UI.skeleton(3, 'h-24')}</div>`;
    const tampil = (d, info) => {
      if (!ctx.hidup()) return;
      if (d == null) { el.innerHTML = UI.galat(info && info.galat, true); const b = $('[data-ulang]', el); if (b) b.onclick = () => { el.innerHTML = UI.skeleton(3); jalan(true); }; return; }
      o.render(d, info || {});
    };
    const jalan = (paksa) => Api.swr(o.action, o.data, o.scopes || [], tampil, { paksa });
    jalan();
    return Bus.on('sync', (ch) => { if (!ctx.hidup()) return; if (o.hari && ch.indexOf('hari') > -1) return jalan(true); if ((o.scopes || []).some((s) => ch.indexOf(s) > -1)) jalan(); });   // o.hari: tampilan yang bergantung tanggal ikut dimuat ulang saat hari / jadwal on-call berganti
  };
  H.bersih = (...fs) => () => fs.forEach((f) => { try { f && f(); } catch (e) { } });
  H.ubahCache = (action, data, fn) => { const k = Api.key(action, data), c = M.Cache.get(k); if (c && c.d) { try { fn(c.d); M.Cache.set(k, c); } catch (e) { } } };
  /** Sparkline SVG dari [[tanggal, nilai], …]; tooltip & keyboard ditangani js/ux.js. */
  function spark(t) {
    const data = t.data;
    if (!data || data.length < 2) return '';
    const maks = Math.max(1, ...data.map((x) => x[1]));
    const titik = data.map((x, i) => `${(i * 100 / (data.length - 1)).toFixed(1)},${(22 - x[1] * 20 / maks).toFixed(1)}`).join(' ');
    const isi = data.map((x) => [M.tgl(x[0]), x[1] + (t.satuan || '')]);
    return `<div class="spark text-primary-container" tabindex="0" role="img" data-spark="${esc(JSON.stringify(isi))}" aria-label="${esc(t.judul + ': ' + isi.map((x) => x[0] + ' ' + x[1]).join(', '))}"><svg viewBox="0 0 100 24" preserveAspectRatio="none" aria-hidden="true"><polyline points="${titik}"/></svg><div class="text-[10px] text-on-surface-variant">${esc(t.judul)}</div></div>`;
  }
  H.kpi = (label, nilai, ikon, sub, warna, tren) => `<div class="card p-4 relative flex items-center gap-3"><div class="w-8 h-8 sm:w-11 sm:h-11 absolute top-3 right-3 sm:static rounded-full ${warna || 'bg-primary-fixed text-primary-container'} flex items-center justify-center shrink-0">${ic(ikon, 'text-[18px] sm:text-[24px]')}</div><div class="min-w-0 flex-1"><div class="text-label-md text-on-surface-variant pr-9 sm:pr-0 sm:truncate leading-tight">${esc(label)}</div><div class="font-headline-md text-headline-md text-primary leading-tight tabular-nums" data-hitung="${esc(label)}">${esc(nilai)}</div>${sub ? `<div class="text-label-sm text-on-surface-variant leading-tight">${sub}</div>` : ''}${tren ? spark(tren) : ''}</div></div>`;
  H.badgeBaca = (k) => (k.dibaca ? `<span class="pill bg-[#dcfce7] text-[#166534]">${ic('check_circle', 'text-[14px]')}Sudah dibaca</span>` : k.wajib_baca ? `<span class="pill bg-secondary-fixed text-on-secondary-fixed-variant">${ic('mark_email_unread', 'text-[14px]')}Wajib baca</span>` : '');
  H.tipeLabel = { MorningMeeting: 'Morning Meeting', RMOMeeting: 'RMO Meeting', Memo: 'Memo', Instruksi: 'Arahan Direktur', Pengumuman: 'Pengumuman' };
  H.tipeIkon = { MorningMeeting: 'wb_twilight', RMOMeeting: 'groups', Memo: 'mark_email_unread', Instruksi: 'gavel', Pengumuman: 'campaign' };
  H.kartuKonten = (k) => `<a href="#/konten/${esc(k.id)}" class="card p-4 block hover:shadow-md transition-shadow ${k.prioritas === 'Critical' ? 'border-l-4 border-l-error' : k.prioritas === 'High' ? 'border-l-4 border-l-secondary-container' : ''}">
    <div class="flex flex-wrap items-center gap-2 mb-2"><span class="pill bg-surface-container text-primary-container">${ic(H.tipeIkon[k.tipe] || 'article', 'text-[14px]')}${esc(H.tipeLabel[k.tipe] || k.tipe)}</span>${UI.prio(k.prioritas)}${k.status_tampil && k.status_tampil !== 'Published' ? UI.status(k.status_tampil) : ''}${H.badgeBaca(k)}</div>
    <div class="font-title-md text-title-md text-on-surface line-clamp-2">${esc(k.judul)}</div>${k.ringkasan ? `<p class="text-body-md text-on-surface-variant line-clamp-2 mt-1">${esc(k.ringkasan)}</p>` : ''}
    <div class="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-label-sm text-on-surface-variant">${k.nomor ? `<span>${esc(k.nomor)}</span>` : ''}<span>${ic('event', 'text-[14px] align-[-2px]')} ${esc(M.tgl(k.tanggal || (k.published_at || '').slice(0, 10)))}</span><span>${ic('person', 'text-[14px] align-[-2px]')} ${esc(k.pic_nama || '')}</span>${k.jumlah_file ? `<span>${ic('attach_file', 'text-[14px] align-[-2px]')} ${k.jumlah_file}</span>` : ''}${k.direvisi ? `<span class="text-primary-container">Revisi v${k.version}</span>` : ''}</div></a>`;

  /** Konfirmasi baca dengan pembaruan instan (optimistik); dibatalkan bila gagal. */
  H.konfirmasiBaca = async (id, tombol, saat) => {
    const html = tombol ? tombol.innerHTML : ''; if (tombol) { tombol.disabled = true; tombol.innerHTML = `${ic('check_circle', 'text-[18px]')} Sudah dibaca`; }
    const r = await Api.call('read.konfirmasi', { content_id: id });
    if (!r.success) { if (tombol) { tombol.disabled = false; tombol.innerHTML = html; } UI.toast(r.message, 'bad'); return false; }
    H.ubahCache('boot', {}, (b) => { const lst = b.konten.prioritas || []; lst.forEach((k) => { if (k.id === id && !k.dibaca) { k.dibaca = true; b.konten.perluKonfirmasi = Math.max(0, b.konten.perluKonfirmasi - (k.wajib_baca ? 1 : 0)); } }); });
    if (!r.data.sudah) UI.toast('Konfirmasi baca tercatat.', 'ok'); if (saat) saat(r.data); return true;
  };

  // ==========================================================================
  // DASHBOARD
  // ==========================================================================
  const sapa = () => { const h = +(new Date(Date.now() + 7 * 3600e3).toISOString().slice(11, 13)); return h < 11 ? 'Selamat pagi' : h < 15 ? 'Selamat siang' : h < 18 ? 'Selamat sore' : 'Selamat malam'; };
  function kartuOnCall(g) {
    return `<div class="card p-4"><div class="flex items-center justify-between mb-1"><span class="pill bg-primary-fixed text-on-primary-fixed-variant">${ic('stethoscope', 'text-[14px]')}${esc(g.spesialisasi)}</span><span class="text-label-sm text-on-surface-variant">${g.slots.length} dokter</span></div>
      ${g.slots.map((s) => `<div class="flex items-center gap-3 py-2 border-t border-outline-variant/40 first:border-t-0">${UI.avatar(M.namaSlot(s))}<div class="min-w-0 flex-1"><div class="font-title-md text-title-md leading-tight line-clamp-2 break-words" title="${esc(M.namaSlot(s))}">${esc(M.namaSlot(s))}</div>
        <div class="text-label-sm text-on-surface-variant truncate">On-call ${esc(s.slot)}${s.pengganti ? ` · pengganti ${esc(s.dokter_nama || s.dokter)}` : ''}${s.jam_mulai ? ` · ${esc(s.jam_mulai)}–${esc(s.jam_selesai)}` : ''}</div>
        ${s.cuti && !s.pengganti ? `<div class="text-label-sm text-error flex items-center gap-1">${ic('warning', 'text-[14px]')}Tercatat cuti hari ini</div>` : ''}</div>
        ${(s.pengganti ? s.kontak_pengganti : s.kontak) ? `<a class="btn-ghost btn-sm shrink-0" ${M.telHref(s.pengganti ? s.kontak_pengganti : s.kontak) ? `href="${esc(M.telHref(s.pengganti ? s.kontak_pengganti : s.kontak))}"` : ''} aria-label="Hubungi ${esc(M.namaSlot(s))}">${ic('call', 'text-[18px]')}<span class="hidden sm:inline">${esc(s.pengganti ? s.kontak_pengganti : s.kontak)}</span></a>` : ''}</div>`).join('')}</div>`;
  }
  H.kartuOnCall = kartuOnCall;
  function renderDashboard(el, b) {
    if (b.sync) Object.assign(S.sync, b.sync); S.unread = b.unread; M.Shell.badgeNotif(); const k = b.konten, oc = b.oncall, cu = b.cuti, pic = b.pic;
    const prio = k.prioritas || [], tr = b.tren || {};
    const picSaya = pic && (pic.saya || []).filter((x) => x.bisa_konfirmasi);
    const isi = `
      <div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">
        ${H.kpi('Dokter on-call hari ini', oc.jumlahDokter, 'perm_phone_msg', `${oc.daftar.length} spesialisasi${oc.jumlahPengganti ? ` · ${oc.jumlahPengganti} pengganti` : ''}`)}
        ${H.kpi('Dokter cuti hari ini', cu.cuti.length, 'event_busy', cu.info.length ? `${cu.info.length} info praktik` : 'sesuai jadwal cuti', 'bg-secondary-fixed text-on-secondary-fixed-variant', tr.cuti && { judul: 'Cuti, 7 hari', data: tr.cuti })}
        ${H.kpi('Memo & arahan aktif', k.jumlahMemoAktif, 'mark_email_unread', k.jumlahCritical ? `<span class="text-error font-semibold">${k.jumlahCritical} Critical</span>` : 'tidak ada Critical', '', tr.memo && { judul: 'Memo terbit, 7 hari', data: tr.memo })}
        ${pic && pic.ringkas ? H.kpi('Kepatuhan PIC upload', pic.ringkas.persen + '%', 'verified_user', pic.ringkas.total ? `${pic.ringkas.patuh} dari ${pic.ringkas.total} modul terverifikasi${pic.ringkas.pending ? ` · <span class="text-error font-semibold">${pic.ringkas.pending} pending</span>` : ''}` : 'tidak ada tugas hari ini', pic.ringkas.persen >= 100 ? 'bg-[#dcfce7] text-[#166534]' : 'bg-secondary-fixed text-on-secondary-fixed-variant', tr.pic && { judul: 'Kepatuhan, 7 hari', data: tr.pic, satuan: '%' }) : H.kpi('Perlu konfirmasi baca', k.perluKonfirmasi, 'task_alt', k.perluKonfirmasi ? 'segera dibaca' : 'semua sudah dibaca', k.perluKonfirmasi ? 'bg-error-container text-on-error-container' : 'bg-[#dcfce7] text-[#166534]')}</div>
      ${k.menungguPersetujuan ? `<a href="#/memo?status=pending" class="card mb-4 p-4 flex items-center gap-3 border-l-4 border-l-secondary-container hover:shadow-md">${ic('approval_delegation', 'text-[28px] text-primary-container')}<div class="flex-1"><div class="font-title-md text-primary">${k.menungguPersetujuan} konten menunggu persetujuan Anda</div><div class="text-body-md text-on-surface-variant">Tinjau lalu setujui atau tolak dengan catatan.</div></div>${ic('chevron_right')}</a>` : ''}
      ${picSaya && picSaya.length ? `<div class="card mb-4 p-4 border-l-4 border-l-secondary-container bg-secondary-fixed/30"><div class="flex items-center gap-2 font-title-md text-primary mb-2">${ic('assignment_late', 'text-[22px]')}Konfirmasi tugas PIC hari ini</div><div class="space-y-2">${picSaya.map((p) => `<div class="flex flex-wrap items-center justify-between gap-2"><div><div class="font-label-lg">${esc(p.jenis_informasi)}</div><div class="text-label-sm text-on-surface-variant">Belum ada pembaruan hari ini</div></div><div class="flex flex-wrap gap-2"><a class="btn-gold btn-sm" href="${{ morning: '#/konten/baru?tipe=MorningMeeting', rmo: '#/konten/baru?tipe=RMOMeeting', oncall: '#/jadwal-on-call/input', cuti: '#/jadwal-cuti/input', memo: '#/konten/baru?tipe=Memo' }[p.sumber] || '#/monitoring-pic'}">Perbarui sekarang</a><button class="btn-ghost btn-sm" data-pic="${esc(p.duty_id)}" data-st="NoNewInfo">Tidak ada informasi baru</button>${p.boleh_tanpa_meeting ? `<button class="btn-ghost btn-sm" data-pic="${esc(p.duty_id)}" data-st="NoMeeting">Tidak ada meeting</button>` : ''}</div></div>`).join('')}</div></div>` : ''}
      ${prio.length ? `<section class="mb-5" aria-label="Informasi prioritas">${H.kartuJudul('Informasi prioritas', 'priority_high', '<a href="#/memo" class="text-label-md text-primary-container hover:underline">Semua memo</a>')}<div class="grid gap-3">${prio.map((x) => `<div class="card p-4 ${x.prioritas === 'Critical' ? 'border-l-4 border-l-error' : 'border-l-4 border-l-secondary-container'}"><div class="flex flex-wrap items-center gap-2 mb-1">${UI.prio(x.prioritas)}<span class="pill bg-surface-container text-primary-container">${esc(H.tipeLabel[x.tipe] || x.tipe)}</span>${H.badgeBaca(x)}</div><a href="#/konten/${esc(x.id)}" class="font-title-md text-primary hover:underline line-clamp-2">${esc(x.judul)}</a>${x.ringkasan ? `<p class="text-body-md text-on-surface-variant line-clamp-2 mt-1">${esc(x.ringkasan)}</p>` : ''}<div class="flex items-center justify-between gap-2 mt-3"><span class="text-label-sm text-on-surface-variant">${esc(x.pic_nama)} · ${esc(M.tgl((x.published_at || '').slice(0, 10)))}</span>${can('read.confirm') && !x.dibaca ? `<button class="btn-gold btn-sm" data-baca="${esc(x.id)}">${ic('check_circle', 'text-[18px]')} Saya Sudah Membaca</button>` : ''}</div></div>`).join('')}</div></section>` : ''}
      <div class="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <section class="lg:col-span-2" aria-label="Jadwal on-call hari ini">${H.kartuJudul('Jadwal on-call hari ini', 'perm_phone_msg', `<a href="#/jadwal-on-call" class="text-label-md text-primary-container hover:underline">Lihat jadwal lengkap</a>`)}
          <p class="text-label-sm text-on-surface-variant -mt-2 mb-3">Berlaku ${esc(M.tglPanjang(oc.tanggal))} pukul 08.00 s/d ${esc((() => { const n = M.tambahHari(oc.tanggal, 1); return +n.slice(8) + ' ' + M.BLN[+n.slice(5, 7) - 1]; })())} pukul 07.59</p>
          ${oc.daftar.length ? `<div class="grid grid-cols-1 gap-3 sm:grid-cols-2">${oc.daftar.slice(0, 12).map(kartuOnCall).join('')}</div>${oc.daftar.length > 12 ? `<div class="mt-3 text-center"><a class="btn-ghost" href="#/jadwal-on-call">+ ${oc.daftar.length - 12} spesialisasi lainnya</a></div>` : ''}` : `<div class="card">${UI.kosong('event_note', 'Belum diunggah', 'Jadwal on-call untuk hari ini belum tersedia.', can('oncall.write') ? '<a href="#/jadwal-on-call/input" class="btn-gold mt-4">Unggah jadwal</a>' : '')}</div>`}</section>
        <div class="space-y-5">
          <section aria-label="Dokter cuti hari ini">${H.kartuJudul('Dokter cuti hari ini', 'event_busy', '<a href="#/jadwal-cuti" class="text-label-md text-primary-container hover:underline">Detail</a>')}<div class="card p-2">${cu.cuti.length ? cu.cuti.map((c) => `<div class="flex items-center gap-3 p-2 rounded-lg hover:bg-surface-container-low">${UI.avatar(c.nama_dokter)}<div class="min-w-0 flex-1"><div class="font-label-lg truncate">${esc(c.nama_dokter)}</div><div class="text-label-sm text-on-surface-variant">${esc(M.tgl(c.tgl_mulai))}${c.tgl_selesai !== c.tgl_mulai ? ' – ' + esc(M.tgl(c.tgl_selesai)) : ''}</div></div></div>`).join('') : `<div class="p-4 text-body-md text-on-surface-variant text-center">Tidak ada dokter cuti hari ini.</div>`}
            ${cu.info.length ? `<div class="border-t border-outline-variant/40 mt-1 pt-2 px-2"><div class="text-label-sm uppercase tracking-wider text-on-surface-variant mb-1">Info praktik</div>${cu.info.map((c) => `<div class="py-1 text-body-md"><span class="font-semibold">${esc(c.nama_dokter)}</span> — ${esc(c.keterangan)}</div>`).join('')}</div>` : ''}</div></section>
          ${[['Morning Meeting terbaru', k.morning, 'wb_twilight', '#/meeting?tab=morning'], ['RMO Meeting terbaru', k.rmo, 'groups', '#/meeting?tab=rmo']].map((x) => `<section>${H.kartuJudul(x[0], x[2], `<a href="${x[3]}" class="text-label-md text-primary-container hover:underline">Arsip</a>`)}${x[1] ? H.kartuKonten(x[1]) : `<div class="card p-4 text-body-md text-on-surface-variant text-center">Belum ada laporan yang terbit.</div>`}</section>`).join('')}
          ${(k.pengumuman || []).length ? `<section>${H.kartuJudul('Pengumuman', 'campaign', '<a href="#/pengumuman" class="text-label-md text-primary-container hover:underline">Semua</a>')}<div class="space-y-2">${k.pengumuman.slice(0, 3).map(H.kartuKonten).join('')}</div></section>` : ''}
        </div></div>
      <p class="text-label-sm text-on-surface-variant mt-5 text-right">Diperbarui ${esc(M.relatif(oc.diperbarui) || 'baru saja')} · data selalu disegarkan otomatis</p>`;
    el.innerHTML = H.page(`${sapa()}, ${(S.me.nama || '').replace(/^dr\.?\s+/i, '')}`, `${esc(M.tglPanjang(b.hariIni))} · ${esc(S.me.roleLabel)}`, `<div class="flex flex-wrap gap-2">${can('oncall.write') ? '<a class="btn-ghost" href="#/jadwal-on-call/input">Unggah on-call</a>' : ''}<button type="button" id="d-refresh" class="btn-ghost">${ic('sync', 'text-[18px]')}Refresh Data</button><span class="hidden md:inline-flex"><a class="btn-primary" href="#/tv">${ic('tv', 'text-[18px]')}Mode TV Kiosk</a></span></div>`, isi);   // Mode TV Kiosk hanya di layar lebar (dihapus di tampilan mobile)
    const rf = $('#d-refresh', el);
    if (rf) rf.onclick = async () => {
      rf.disabled = true; rf.innerHTML = `${ic('sync', 'text-[18px] animate-spin')}Menyegarkan…`;
      const r = await Api.swr('boot', {}, ['oncall', 'cuti', 'konten', 'pic', 'notif'], (dd, info) => { if (dd && info && !info.cache) renderDashboard(el, dd); }, { paksa: true });
      UI.toast(r && r.success ? 'Data diperbarui.' : 'Gagal menyegarkan data. Coba lagi.', r && r.success ? 'ok' : 'bad');
      if (rf.isConnected) { rf.disabled = false; rf.innerHTML = `${ic('sync', 'text-[18px]')}Refresh Data`; }
    };
    $$('[data-baca]', el).forEach((b2) => { b2.onclick = async () => { const ok = await H.konfirmasiBaca(b2.dataset.baca, b2); if (ok) { const c = b2.closest('.card'); b2.remove(); if (c) c.insertAdjacentHTML('beforeend', ''); } }; });
    $$('[data-pic]', el).forEach((b2) => { b2.onclick = async () => { b2.disabled = true; const r = await Api.call('pic.konfirmasi', { duty_id: b2.dataset.pic, status: b2.dataset.st }); if (UI.hasil(r)) { Api.setelahTulis(); const c = b2.closest('.card'); const row = b2.closest('.flex.flex-wrap.items-center.justify-between'); if (row) row.remove(); if (c && !$('[data-pic]', c)) c.remove(); } else b2.disabled = false; }; });
  }
  M.views.dashboard = {
    mount(el, ctx) {
      const off = H.muat(ctx, { target: el, hari: true, action: 'boot', data: {}, scopes: ['oncall', 'cuti', 'konten', 'pic', 'notif'], render: (b, info) => { if (!info.cache) { S.unread = b.unread; } renderDashboard(el, b); }, skeleton: H.page('Memuat…', '', '', `<div class="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-5">${UI.skeleton(4, 'h-20')}</div><div class="grid grid-cols-1 gap-3 lg:grid-cols-3">${UI.skeleton(3, 'h-48')}</div>`) });
      return off;
    }
  };

  // ==========================================================================
  // MENU (ponsel)
  // ==========================================================================
  M.views.menu = {
    mount(el) {
      const item = [['meeting', 'Morning & RMO Meeting', 'clinical_notes', '#/meeting'], ['jadwal-cuti', 'Jadwal Cuti Dokter', 'event_busy', '#/jadwal-cuti'], ['pengumuman', 'Pengumuman', 'campaign', '#/pengumuman'], ['kalender', 'Kalender Event', 'calendar_month', '#/kalender'], ['sop', 'Perpustakaan SOP', 'menu_book', '#/sop'], ['direktori', 'Direktori Dokter', 'contacts', '#/direktori'], ['monitoring-pic', 'Monitoring PIC', 'verified_user', '#/monitoring-pic', 'pic.view'], ['laporan', 'Laporan & Analitik', 'monitoring', '#/laporan', 'laporan.view'], ['pengguna', 'Pengguna', 'manage_accounts', '#/pengguna', 'users.manage'], ['pengaturan', 'Pengaturan Sistem', 'settings', '#/pengaturan', 'settings.manage']].filter((x) => !x[4] || can(x[4]));
      el.innerHTML = H.page('Menu', '', '', `<div class="grid grid-cols-2 gap-3">${item.map((x) => `<a href="${x[3]}" class="card p-4 flex flex-col items-center gap-2 text-center hover:shadow-md"><div class="w-12 h-12 rounded-full bg-primary-fixed text-primary-container flex items-center justify-center">${ic(x[2], 'text-[26px]')}</div><span class="font-label-lg">${esc(x[1])}</span></a>`).join('')}</div>
        <div id="m-pwa"></div>
        <div class="card p-4 mt-4 flex items-center gap-3">${UI.avatar(S.me.nama)}<div class="flex-1 min-w-0"><div class="font-label-lg truncate">${esc(S.me.nama)}</div><div class="text-label-sm text-on-surface-variant truncate">${esc(S.me.email)} · ${esc(S.me.roleLabel)}</div></div><button id="m-keluar" class="btn-ghost btn-sm">${ic('logout', 'text-[18px]')} Keluar</button></div>`);
      const P = window.MadingPWA, gambarPwa = () => { const b = $('#m-pwa'); if (!b || !P) return; if (P.bisaPasang()) { b.innerHTML = `<div class="card p-4 mt-4 flex items-center gap-3"><div class="w-10 h-10 rounded-full bg-secondary-fixed flex items-center justify-center">${ic('install_mobile', 'text-[22px]')}</div><div class="flex-1"><div class="font-label-lg">Pasang aplikasi</div><div class="text-label-sm text-on-surface-variant">Buka dari layar utama, tampil penuh, tetap bisa dibuka saat sinyal buruk.</div></div><button class="btn-primary btn-sm" id="m-pasang">Pasang</button></div>`; $('#m-pasang').onclick = async () => { if (await P.pasang()) UI.toast('Aplikasi terpasang.', 'ok'); gambarPwa(); }; } else if (P.petunjukIOS()) b.innerHTML = `<div class="card p-4 mt-4 flex items-start gap-3">${ic('ios_share', 'text-[22px] text-primary-container')}<div class="text-body-md"><strong>Pasang di iPhone/iPad:</strong> ketuk ikon Bagikan di Safari, lalu pilih <em>Tambah ke Layar Utama</em>.</div></div>`; else b.innerHTML = ''; };
      gambarPwa(); const offPwa = Bus.on('pwa', gambarPwa);
      $('#m-keluar').onclick = async () => { if (await UI.konfirmasi('Keluar dari Mading Digital?', { ok: 'Keluar' })) M.Session.keluar('Anda telah keluar.'); };
      return offPwa;
    }
  };

  // ==========================================================================
  // PENCARIAN GLOBAL
  // ==========================================================================
  M.views.cari = {
    mount(el, ctx) {
      const q = ctx.params.q || ''; el.innerHTML = H.page(`Hasil pencarian`, `Kata kunci: <strong>${esc(q)}</strong>`, '', `<div id="hasil" class="grid grid-cols-1 gap-3 md:grid-cols-2">${UI.skeleton(4, 'h-28')}</div>`);
      Api.call('konten.list', { q, limit: 40 }).then((r) => { if (!ctx.hidup()) return; const h = $('#hasil'); if (!r.success) { h.innerHTML = UI.galat(r); return; } h.innerHTML = r.data.rows.length ? r.data.rows.map(H.kartuKonten).join('') : `<div class="md:col-span-2 card">${UI.kosong('search_off', 'Tidak ada hasil', 'Coba kata kunci lain atau periksa ejaan.')}</div>`; });
    }
  };

  // ==========================================================================
  // NOTIFIKASI
  // ==========================================================================
  const NOTIF_IKON = { konten: 'campaign', approval: 'approval_delegation', jadwal: 'event_note', pic: 'assignment_late', info: 'info' };
  M.views.notifikasi = {
    mount(el, ctx) {
      let hanyaBaru = false, data = null;
      const gambar = () => {
        const rows = data.rows.filter((n) => !hanyaBaru || !n.dibaca);
        el.innerHTML = H.page('Notifikasi', `${data.unread ? `<strong>${data.unread}</strong> belum dibaca` : 'Semua notifikasi sudah dibaca'}`, `<div class="flex rounded-lg border border-outline-variant overflow-hidden" role="tablist"><button class="px-3 h-9 text-label-md ${!hanyaBaru ? 'bg-primary-container text-on-primary' : 'bg-surface-container-lowest'}" data-f="0">Semua</button><button class="px-3 h-9 text-label-md ${hanyaBaru ? 'bg-primary-container text-on-primary' : 'bg-surface-container-lowest'}" data-f="1">Belum dibaca</button></div><button class="btn-ghost" id="semua" ${data.unread ? '' : 'disabled'}>${ic('done_all', 'text-[18px]')} Tandai semua dibaca</button>`,
          `<div class="card divide-y divide-outline-variant/40">${rows.length ? rows.map((n) => `<a href="${esc(n.tautan || '#/notifikasi')}" data-n="${esc(n.id)}" class="flex gap-3 p-4 hover:bg-surface-container-low ${n.dibaca ? '' : 'bg-primary-fixed/30'}"><div class="w-10 h-10 rounded-full ${n.prioritas === 'Critical' ? 'bg-error-container text-error' : 'bg-primary-fixed text-primary-container'} flex items-center justify-center shrink-0">${ic(NOTIF_IKON[n.jenis] || 'notifications', 'text-[22px]')}</div><div class="min-w-0 flex-1"><div class="flex items-center gap-2"><span class="font-label-lg ${n.dibaca ? '' : 'text-primary'}">${esc(n.judul)}</span>${n.dibaca ? '' : '<span class="w-2 h-2 rounded-full bg-secondary-container shrink-0"></span>'}</div><div class="text-body-md text-on-surface-variant line-clamp-2">${esc(n.pesan)}</div><div class="text-label-sm text-outline mt-0.5">${esc(M.relatif(n.waktu))}</div></div></a>`).join('') : UI.kosong('notifications_off', hanyaBaru ? 'Tidak ada notifikasi baru' : 'Belum ada notifikasi', 'Pemberitahuan memo, persetujuan, dan pembaruan jadwal akan muncul di sini.')}</div>`, 'max-w-3xl');
        $$('[data-f]', el).forEach((b) => { b.onclick = () => { hanyaBaru = b.dataset.f === '1'; gambar(); }; });
        const s = $('#semua', el); if (s) s.onclick = async () => { const r = await Api.call('notif.baca', { semua: true }); if (r.success) { data.rows.forEach((n) => { n.dibaca = true; }); data.unread = 0; S.unread = 0; M.Shell.badgeNotif(); gambar(); Api.bersihkanCache && H.ubahCache('notif.list', { limit: 60 }, (d) => { d.rows.forEach((n) => { n.dibaca = true; }); d.unread = 0; }); } };
        $$('[data-n]', el).forEach((a) => { a.addEventListener('click', () => { const n = data.rows.find((x) => x.id === a.dataset.n); if (n && !n.dibaca) { n.dibaca = true; data.unread = Math.max(0, data.unread - 1); S.unread = data.unread; M.Shell.badgeNotif(); Api.call('notif.baca', { id: n.id }); } }); });
      };
      return H.muat(ctx, { target: el, action: 'notif.list', data: { limit: 60 }, scopes: ['notif'], render: (d) => { data = d; S.unread = d.unread; M.Shell.badgeNotif(); gambar(); } });
    }
  };
})();
