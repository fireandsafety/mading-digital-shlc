/* views/jadwal-input.js — Input & koreksi jadwal on-call (PDF → grid), input cuti (tempel WhatsApp), direktori dokter. */
(function () {
  'use strict';
  const M = window.M, { $, $$, esc, ic, UI, Api, S, can, H } = Object.assign({}, M, { H: M.H });
  const P = M.Parsers, { PDFJS_URL, PDFJS_WORKER } = M._jadwal;
  const UKURAN_HAL = 100;

  const keMapDikenal = (list) => { const m = {}; (list || []).forEach((d) => { if (d.aktif !== false) m[P.aliasKey(d.alias)] = d; }); return m; };
  const awalBulanDefault = () => { const t = M.hariIni(); return +t.slice(8) >= 20 ? M.geserBulan(t.slice(0, 7), 1) : t.slice(0, 7); };
  const bacaHeader = async (file) => new Uint8Array(await file.slice(0, 5).arrayBuffer());
  const adalahPdf = async (f) => { const b = await bacaHeader(f); return b[0] === 0x25 && b[1] === 0x50 && b[2] === 0x44 && b[3] === 0x46; };
  const tanggalNorm = (s) => { s = String(s || '').trim(); let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(s); if (m) return m[1] + '-' + m[2].padStart(2, '0') + '-' + m[3].padStart(2, '0'); m = /^(\d{1,2})[\/.\-](\d{1,2})[\/.\-](\d{4})$/.exec(s); return m ? m[3] + '-' + m[2].padStart(2, '0') + '-' + m[1].padStart(2, '0') : s; };

  // ==========================================================================
  // INPUT ON-CALL
  // ==========================================================================
  M.views.oncallInput = {
    mount(el, ctx) {
      const st = { bulan: ctx.params.bulan || awalBulanDefault(), rows: [], mode: 'ganti_bulan', spes: '', q: '', hal: 0, masalah: false, file: null, fileId: '', pdf: null, halamanPdf: null, urut: [], dikenal: {}, val: { errors: [], warnings: [] }, hasilParse: null, dihapus: [], zoom: 1, tampilPdf: true, simpan: false };
      let timerVal = null, mati = false;
      Api.call('dokter.list').then((r) => { if (r.success && !mati) { st.dikenal = keMapDikenal(r.data); validasi(); } });

      el.innerHTML = H.page('Unggah & Koreksi Jadwal On-call', 'PDF jadwal dibaca otomatis lalu <strong>wajib Anda tinjau</strong> sebelum disimpan. Tidak ada yang tersimpan sebelum Anda menekan Simpan.', '<a class="btn-ghost" href="#/jadwal-on-call">Kembali ke jadwal</a>',
        `<div class="card p-4 mb-4"><div class="flex flex-wrap items-end gap-3">
          <div><label class="lbl" for="oi-bulan">Bulan jadwal</label><input type="month" id="oi-bulan" class="field !w-44" value="${esc(st.bulan)}"></div>
          <div><span class="lbl">Sumber data</span><div class="flex flex-wrap gap-2"><label class="btn-primary cursor-pointer">${ic('picture_as_pdf', 'text-[20px]')} Pilih PDF jadwal<input type="file" id="oi-file" accept="application/pdf,.pdf" class="sr-only"></label><button class="btn-ghost" id="oi-muat">${ic('cloud_download', 'text-[20px]')} Muat jadwal tersimpan</button><button class="btn-ghost" id="oi-tempel">${ic('content_paste', 'text-[20px]')} Tempel dari Excel/teks</button><button class="btn-ghost" id="oi-ai" hidden>${ic('auto_awesome', 'text-[20px]')} Bantu dengan AI</button></div></div>
          <div class="ml-auto text-right"><span class="lbl">Cara menyimpan</span><div class="flex rounded-lg border border-outline-variant overflow-hidden text-label-md"><button class="px-3 h-10" data-mode="ganti_bulan" title="Dokumen ini menggantikan seluruh jadwal bulan tersebut. Baris yang tidak ada akan dibatalkan.">Ganti seluruh bulan</button><button class="px-3 h-10" data-mode="upsert" title="Hanya menambah/mengubah baris yang tampil di sini.">Ubah baris saja</button></div></div></div>
          <div id="oi-info" class="mt-3"></div></div>
        <div class="grid grid-cols-1 gap-4 xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]"><section id="oi-pdf" class="card overflow-hidden xl:sticky xl:top-20 self-start max-h-[80vh] flex flex-col"><div class="bg-primary text-on-primary px-4 h-12 flex items-center gap-2 shrink-0">${ic('description', 'text-[20px]')}<span class="font-label-lg flex-1 truncate" id="oi-pdfnama">Pratinjau dokumen asli</span><button class="p-1 rounded hover:bg-white/10" id="oi-zm" aria-label="Perkecil">${ic('remove')}</button><span class="text-label-md w-10 text-center" id="oi-zt">100%</span><button class="p-1 rounded hover:bg-white/10" id="oi-zp" aria-label="Perbesar">${ic('add')}</button></div><div id="oi-pdfisi" class="overflow-auto bg-surface-container flex-1 p-3 min-h-[240px]">${UI.kosong('picture_as_pdf', 'Belum ada PDF dipilih', 'Pilih PDF jadwal untuk melihat pratinjau di sini sambil memeriksa hasil bacaan.')}</div></section>
          <section class="min-w-0"><div class="card"><div class="p-3 flex flex-wrap items-center gap-2 border-b border-outline-variant/50"><select id="oi-spes" class="field !w-48" aria-label="Filter spesialisasi"><option value="">Semua spesialisasi</option></select><div class="relative"><span class="absolute left-3 top-2.5 text-outline">${ic('search', 'text-[18px]')}</span><input id="oi-q" class="field pl-9 !w-44" placeholder="Cari dokter…" aria-label="Cari dokter"></div><label class="flex items-center gap-2 text-label-md"><input type="checkbox" id="oi-masalah" class="rounded"> Hanya bermasalah</label><div class="ml-auto flex gap-2"><button class="btn-ghost btn-sm" id="oi-tambah">${ic('add', 'text-[18px]')} Tambah baris</button></div></div>
            <div id="oi-stat" class="px-4 py-2 text-label-md flex flex-wrap gap-x-4 gap-y-1 bg-surface-container-low"></div><div id="oi-grid" class="overflow-auto max-h-[60vh]"></div><div id="oi-pager" class="p-2 flex items-center justify-between text-label-md border-t border-outline-variant/50"></div></div><div id="oi-masalahlist" class="mt-4 space-y-3"></div></section></div>
        <div class="h-20"></div><div class="fixed bottom-16 lg:bottom-0 left-0 lg:left-60 right-0 z-30 bg-surface-container-lowest border-t border-outline-variant shadow-[0_-2px_8px_rgba(15,42,130,0.08)] px-4 sm:px-6 py-3 flex flex-wrap items-center gap-3 no-print"><div class="text-label-md text-on-surface-variant flex-1 min-w-[160px]" id="oi-ringkas">Belum ada data.</div><a href="#/jadwal-on-call" class="btn-ghost">Batal</a><button class="btn-ghost" id="oi-pratinjau">${ic('preview', 'text-[20px]')} Pratinjau perubahan</button><button class="btn-gold" id="oi-simpan">${ic('verified', 'text-[20px]')} Verifikasi & Simpan</button></div>`);

      // ---------- pembaca PDF
      const pdfjs = async () => { const lib = await import(new URL(PDFJS_URL, document.baseURI).href); lib.GlobalWorkerOptions.workerSrc = new URL(PDFJS_WORKER, document.baseURI).href; return lib; };
      async function bukaPdf(file) {
        if (file.size > 10 * 1024 * 1024) return UI.toast('Ukuran PDF maksimal 10 MB.', 'bad');
        if (!(await adalahPdf(file))) return UI.toast('Berkas bukan PDF yang valid.', 'bad');
        $('#oi-info').innerHTML = `<div class="flex items-center gap-2 text-body-md text-on-surface-variant">${ic('hourglass_top', 'text-[20px] animate-pulse')} Membaca PDF…</div>`;
        try {
          const lib = await pdfjs(), buf = new Uint8Array(await file.arrayBuffer()), doc = await lib.getDocument({ isEvalSupported: false,  data: buf }).promise, halaman = [];
          for (let p = 1; p <= doc.numPages; p++) { const pg = await doc.getPage(p), vp = pg.getViewport({ scale: 1 }), tc = await pg.getTextContent(); halaman.push({ lebar: vp.width, items: tc.items.filter((i) => i.str && i.str.trim()).map((i) => ({ s: i.str, x: i.transform[4], y: i.transform[5], w: i.width })) }); }
          st.file = file; st.fileId = ''; st.pdf = doc; st.halamanPdf = halaman;
          let hasil = P.parseOnCallPages(halaman, {});
          if (hasil.bulan && (hasil.peringatan || []).some((w) => /tanda X tanpa hari sebelumnya/.test(w))) {   // X pada tanggal 1: ikuti dokter hari terakhir bulan lalu (dari server)
            const rp = await Api.call('oncall.bulan', { bulan: M.geserBulan(hasil.bulan, -1) });
            if (rp.success && (rp.data.rows || []).length) { const akhir = {}, nk = (x) => String(x).trim().toLowerCase().replace(/\s+/g, ' '); rp.data.rows.forEach((r) => { const k = nk(r.spesialisasi) + '|' + r.slot; if (!akhir[k] || r.tanggal > akhir[k].tanggal) akhir[k] = r; }); const peta = {}; Object.keys(akhir).forEach((k) => { peta[k] = akhir[k].dokter; }); hasil = P.parseOnCallPages(halaman, { sebelumnya: peta }); }
          }
          st.hasilParse = hasil;
          if (hasil.bulan && hasil.bulan !== st.bulan) { st.bulan = hasil.bulan; $('#oi-bulan').value = st.bulan; UI.toast('Bulan jadwal diatur ke ' + M.bulanNama(st.bulan) + ' sesuai judul dokumen.', 'info'); }
          st.rows = hasil.rows.map((r) => ({ _id: M.uid(), tanggal: r.tanggal, spesialisasi: r.spesialisasi, slot: r.slot, dokter: r.dokter, pengganti: '', jam_mulai: '', jam_selesai: '', _asal: 'pdf' }));
          st.urut = hasil.spesialisasi; st.mode = 'ganti_bulan'; st.dihapus = []; st.hal = 0; st.spes = '';
          $('#oi-pdfnama').textContent = file.name; renderPdf();
          if (!hasil.rows.length) UI.toast('Tabel jadwal tidak terbaca. Coba "Bantu dengan AI" atau isi manual.', 'warn');
          sinkron();
        } catch (e) { console.error(e); $('#oi-info').innerHTML = ''; UI.toast('Gagal membaca PDF: ' + (e.message || 'berkas rusak'), 'bad'); }
      }
      async function renderPdf() {
        const box = $('#oi-pdfisi'); if (!st.pdf) return; box.innerHTML = ''; const lebar = Math.max(280, box.clientWidth - 24) * st.zoom;
        for (let p = 1; p <= st.pdf.numPages; p++) { const pg = await st.pdf.getPage(p), vp0 = pg.getViewport({ scale: 1 }), sk = lebar / vp0.width, vp = pg.getViewport({ scale: sk * (window.devicePixelRatio > 1 ? 1.5 : 1) }); const c = document.createElement('canvas'); c.width = vp.width; c.height = vp.height; c.style.width = lebar + 'px'; c.className = 'bg-white shadow mb-3 block mx-auto'; box.appendChild(c); if (mati) return; await pg.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise; }
      }

      // ---------- validasi & tampilan
      function validasi() { clearTimeout(timerVal); timerVal = setTimeout(() => { st.val = P.validasiOnCall(st.rows.map((r) => ({ tanggal: r.tanggal, spesialisasi: r.spesialisasi, slot: r.slot, dokter: r.dokter, jam_mulai: r.jam_mulai, jam_selesai: r.jam_selesai })), st.dikenal); tandai(); stat(); }, 180); }
      const petaMasalah = () => { const m = {}; st.val.errors.forEach((e) => { (m[e.baris] = m[e.baris] || { e: [], w: [] }).e.push(e.pesan); }); st.val.warnings.forEach((e) => { (m[e.baris] = m[e.baris] || { e: [], w: [] }).w.push(e.pesan); }); return m; };
      function baris() { return st.rows.map((r, i) => ({ r, i })).filter(({ r }) => (!st.spes || r.spesialisasi === st.spes) && (!st.q || (r.dokter + ' ' + r.pengganti).toLowerCase().indexOf(st.q) > -1)); }
      function sinkron() {
        const sel = $('#oi-spes'), daftar = uniq(st.urut.concat(st.rows.map((r) => r.spesialisasi)).filter(Boolean)); sel.innerHTML = '<option value="">Semua spesialisasi</option>' + daftar.map((s) => `<option ${s === st.spes ? 'selected' : ''}>${esc(s)}</option>`).join('');
        $$('[data-mode]', el).forEach((b) => { const on = b.dataset.mode === st.mode; b.className = `px-3 h-10 ${on ? 'bg-primary-container text-on-primary' : 'bg-surface-container-lowest'}`; });
        const info = [];
        if (st.hasilParse) { const h = st.hasilParse; info.push(`<div class="flex items-start gap-2 rounded-lg bg-primary-fixed/50 p-3 text-body-md">${ic('task_alt', 'text-[22px] text-primary-container')}<div><strong>${h.rows.length}</strong> penugasan terbaca dari <strong>${h.spesialisasi.length}</strong> spesialisasi${h.ringkas && h.ringkas.lanjut ? ` (termasuk <strong>${h.ringkas.lanjut}</strong> sel bertanda “x” yang diisi dokter hari sebelumnya${h.ringkas.rehab ? ` dan <strong>${h.ringkas.rehab}</strong> baris Rehab Medik per hari` : ''})` : (h.ringkas && h.ringkas.rehab ? ` (termasuk <strong>${h.ringkas.rehab}</strong> baris Rehab Medik per hari)` : '')} untuk <strong>${esc(M.bulanNama(h.bulan || st.bulan))}</strong>. Periksa terutama baris yang diberi tanda.</div></div>`); (h.peringatan || []).slice(0, 4).forEach((w) => info.push(`<div class="flex items-start gap-2 rounded-lg bg-secondary-fixed p-3 text-body-md">${ic('warning', 'text-[20px]')}<span>${esc(w)}</span></div>`)); }
        $('#oi-info').innerHTML = `<div class="space-y-2">${info.join('')}</div>`;
        $('#oi-ai').hidden = !(S.settings.AI_AKTIF === 'on' && can('ai.use') && st.halamanPdf);
        hal(); validasi();
      }
      const uniq = (a) => a.filter((x, i) => a.indexOf(x) === i);
      function hal() {
        const b = baris(), total = b.length, maks = Math.max(0, Math.ceil(total / UKURAN_HAL) - 1); st.hal = Math.min(st.hal, maks);
        const tampil = (st.masalah ? b.filter(({ i }) => petaMasalah()[i]) : b).slice(st.hal * UKURAN_HAL, (st.hal + 1) * UKURAN_HAL), pm = petaMasalah(), spes = uniq(st.urut.concat(st.rows.map((r) => r.spesialisasi)).filter(Boolean));
        $('#oi-grid').innerHTML = st.rows.length ? `<datalist id="dl-spes">${spes.map((s) => `<option value="${esc(s)}">`).join('')}</datalist><datalist id="dl-dok">${Object.keys(st.dikenal).map((k) => `<option value="${esc(st.dikenal[k].alias)}">`).join('')}</datalist>
          <table class="w-full min-w-[1000px] text-body-md"><thead class="sticky top-0 z-10"><tr><th class="th w-10">#</th><th class="th min-w-[150px]">Tanggal</th><th class="th min-w-[130px]">Spesialisasi</th><th class="th w-20">Slot</th><th class="th min-w-[190px]">Dokter</th><th class="th min-w-[150px]">Pengganti</th><th class="th w-28">Jam mulai</th><th class="th w-28">Jam selesai</th><th class="th w-20"></th></tr></thead><tbody id="oi-tb">${tampil.map(({ r, i }) => barisHtml(r, i, pm[i])).join('')}</tbody></table>` : UI.kosong('table_rows', 'Belum ada baris', 'Pilih PDF jadwal, muat jadwal tersimpan, atau tambah baris secara manual.');
        const dari = st.hal * UKURAN_HAL + 1; $('#oi-pager').innerHTML = total > UKURAN_HAL ? `<span>${dari}–${Math.min(total, dari + UKURAN_HAL - 1)} dari ${total} baris</span><div class="flex gap-1"><button class="btn-ghost btn-sm" data-h="-1" ${st.hal === 0 ? 'disabled' : ''}>Sebelumnya</button><button class="btn-ghost btn-sm" data-h="1" ${st.hal >= maks ? 'disabled' : ''}>Berikutnya</button></div>` : `<span>${total} baris</span>`;
        $$('[data-h]', el).forEach((x) => { x.onclick = () => { st.hal += +x.dataset.h; hal(); $('#oi-grid').scrollTop = 0; }; });
        stat(); daftarMasalah();
      }
      function barisHtml(r, i, m) {
        const kelas = m && m.e.length ? 'bg-error-container/40' : m && m.w.length ? 'bg-secondary-fixed/40' : '';
        return `<tr data-id="${r._id}" class="${kelas}"><td class="td text-label-sm text-on-surface-variant" title="${esc(m ? m.e.concat(m.w).join('\n') : '')}">${m && m.e.length ? ic('error', 'text-[16px] text-error') : m && m.w.length ? ic('warning', 'text-[16px] text-[#b45309]') : i + 1}</td>
          <td class="td"><input class="field !h-8 !px-2" type="date" data-f="tanggal" value="${esc(r.tanggal)}" aria-label="Tanggal baris ${i + 1}"></td><td class="td"><input class="field !h-8 !px-2" list="dl-spes" data-f="spesialisasi" value="${esc(r.spesialisasi)}" aria-label="Spesialisasi baris ${i + 1}"></td>
          <td class="td"><select class="field !h-8 !px-1" data-f="slot" aria-label="Slot baris ${i + 1}"><option ${r.slot === '1' ? 'selected' : ''}>1</option><option ${r.slot === '2' ? 'selected' : ''}>2</option></select></td>
          <td class="td"><input class="field !h-8 !px-2" list="dl-dok" data-f="dokter" value="${esc(r.dokter)}" aria-label="Dokter baris ${i + 1}"></td><td class="td"><input class="field !h-8 !px-2" list="dl-dok" data-f="pengganti" value="${esc(r.pengganti)}" aria-label="Pengganti baris ${i + 1}"></td>
          <td class="td"><input class="field !h-8 !px-1" type="time" data-f="jam_mulai" value="${esc(r.jam_mulai)}" aria-label="Jam mulai baris ${i + 1}"></td><td class="td"><input class="field !h-8 !px-1" type="time" data-f="jam_selesai" value="${esc(r.jam_selesai)}" aria-label="Jam selesai baris ${i + 1}"></td>
          <td class="td whitespace-nowrap"><button class="p-1 rounded hover:bg-surface-container" data-dup aria-label="Duplikat baris ${i + 1}" title="Duplikat (slot lain)">${ic('content_copy', 'text-[18px]')}</button><button class="p-1 rounded hover:bg-error-container text-error" data-del aria-label="Hapus baris ${i + 1}" title="Hapus">${ic('delete', 'text-[18px]')}</button></td></tr>`;
      }
      function tandai() { const pm = petaMasalah(); $$('#oi-tb tr', el).forEach((tr) => { const i = st.rows.findIndex((r) => r._id === tr.dataset.id); const m = pm[i]; tr.className = m && m.e.length ? 'bg-error-container/40' : m && m.w.length ? 'bg-secondary-fixed/40' : ''; const c = tr.firstElementChild; c.innerHTML = m && m.e.length ? ic('error', 'text-[16px] text-error') : m && m.w.length ? ic('warning', 'text-[16px] text-[#b45309]') : String(i + 1); c.title = m ? m.e.concat(m.w).join('\n') : ''; }); daftarMasalah(); }
      function stat() {
        const aktif = st.rows.filter((r) => r.dokter.trim()).length, e = st.val.errors.length, w = st.val.warnings.length;
        $('#oi-stat').innerHTML = `<span><strong>${st.rows.length}</strong> baris</span><span class="text-[#166534]">${ic('check_circle', 'text-[16px] align-[-3px]')} <strong>${Math.max(0, aktif - uniq(st.val.errors.concat(st.val.warnings).map((x) => x.baris)).length)}</strong> terverifikasi</span>${w ? `<span class="text-[#b45309]">${ic('warning', 'text-[16px] align-[-3px]')} ${w} peringatan</span>` : ''}${e ? `<span class="text-error font-semibold">${ic('error', 'text-[16px] align-[-3px]')} ${e} kesalahan</span>` : ''}`;
        $('#oi-ringkas').innerHTML = st.rows.length ? `${esc(M.bulanNama(st.bulan))} · ${aktif} penugasan · ${e ? `<span class="text-error font-semibold">${e} kesalahan harus diperbaiki</span>` : w ? `${w} peringatan` : '<span class="text-[#166534]">siap disimpan</span>'}` : 'Belum ada data.';
        $('#oi-simpan').disabled = !st.rows.length || st.simpan;
      }
      function daftarMasalah() {
        const box = $('#oi-masalahlist'); const unk = unknownAlias(); let h = '';
        if (st.val.errors.length) h += `<div class="card p-4 border-l-4 border-l-error bg-error-container/30"><div class="flex items-center gap-2 font-title-md text-on-error-container mb-2">${ic('block', 'text-[22px]')}${st.val.errors.length} kesalahan — harus diperbaiki sebelum menyimpan</div><ul class="space-y-1 max-h-48 overflow-auto text-body-md">${st.val.errors.slice(0, 40).map((e) => `<li><button class="text-left hover:underline" data-lompat="${e.baris}">${esc(e.pesan)}</button></li>`).join('')}</ul></div>`;
        if (unk.length) h += `<div class="card p-4 border-l-4 border-l-secondary-container bg-secondary-fixed/30"><div class="flex items-center gap-2 font-title-md text-primary mb-1">${ic('person_add', 'text-[22px]')}${unk.length} nama belum ada di direktori dokter</div><p class="text-body-md text-on-surface-variant mb-2">${esc(unk.slice(0, 12).join(', '))}${unk.length > 12 ? '…' : ''}. Tanpa direktori, kontak tidak tampil di jadwal.</p>${can('doctors.manage') ? '<button class="btn-ghost btn-sm" id="oi-adddir">Tambahkan semua ke direktori</button> <a class="btn-ghost btn-sm" href="#/dokter">Buka direktori</a>' : '<span class="text-label-sm">Minta Head RMO/Admin menambahkan.</span>'}</div>`;
        box.innerHTML = h;
        $$('[data-lompat]', box).forEach((b) => { b.onclick = () => lompat(+b.dataset.lompat); });
        const ad = $('#oi-adddir'); if (ad) ad.onclick = async () => { ad.disabled = true; const r = await Api.call('dokter.simpan', { rows: unk.map((a) => ({ alias: a })) }); if (UI.hasil(r)) { const l = await Api.call('dokter.list'); if (l.success) st.dikenal = keMapDikenal(l.data); validasi(); hal(); } else ad.disabled = false; };
      }
      function unknownAlias() { const s = {}, out = []; st.rows.forEach((r) => { [r.dokter, r.pengganti].forEach((n) => { const k = P.aliasKey(n); if (n && n.trim() && !/^x$/i.test(n.trim()) && k && !st.dikenal[k] && !s[k]) { s[k] = 1; out.push(n.trim()); } }); }); return out; }
      function lompat(i) { st.spes = ''; st.q = ''; st.masalah = false; $('#oi-spes').value = ''; $('#oi-q').value = ''; $('#oi-masalah').checked = false; st.hal = Math.floor(i / UKURAN_HAL); hal(); const tr = $(`tr[data-id="${st.rows[i] && st.rows[i]._id}"]`, el); if (tr) { tr.scrollIntoView({ block: 'center' }); tr.classList.add('ring-2', 'ring-secondary-container'); const inp = $('input', tr); if (inp) inp.focus({ preventScroll: true }); } }

      // ---------- interaksi
      $('#oi-grid').addEventListener('input', (e) => { const f = e.target.dataset.f; if (!f) return; const tr = e.target.closest('tr'), r = st.rows.find((x) => x._id === tr.dataset.id); if (!r) return; r[f] = e.target.value; r._ubah = true; validasi(); });
      $('#oi-grid').addEventListener('change', (e) => { if (e.target.dataset.f === 'spesialisasi' && e.target.value && !st.urut.includes(e.target.value)) st.urut.push(e.target.value); });
      $('#oi-grid').addEventListener('click', (e) => {
        const tr = e.target.closest('tr'); if (!tr) return; const i = st.rows.findIndex((x) => x._id === tr.dataset.id); if (i < 0) return;
        if (e.target.closest('[data-del]')) { const r = st.rows[i]; if (r._asal === 'tersimpan') st.dihapus.push({ tanggal: r.tanggal, spesialisasi: r.spesialisasi, slot: r.slot, dokter: '' }); st.rows.splice(i, 1); hal(); validasi(); }
        if (e.target.closest('[data-dup]')) { const r = st.rows[i], n = Object.assign({}, r, { _id: M.uid(), slot: r.slot === '1' ? '2' : '1', dokter: '', _asal: 'baru' }); st.rows.splice(i + 1, 0, n); hal(); validasi(); const t2 = $(`tr[data-id="${n._id}"] [data-f="dokter"]`, el); if (t2) t2.focus(); }
      });
      $('#oi-bulan').onchange = (e) => { if (/^\d{4}-\d{2}$/.test(e.target.value)) { st.bulan = e.target.value; stat(); } };
      $('#oi-file').onchange = (e) => { const f = e.target.files[0]; if (f) bukaPdf(f); e.target.value = ''; };
      $('#oi-spes').onchange = (e) => { st.spes = e.target.value; st.hal = 0; hal(); };
      $('#oi-q').oninput = M.debounce((e) => { st.q = e.target.value.trim().toLowerCase(); st.hal = 0; hal(); }, 150);
      $('#oi-masalah').onchange = (e) => { st.masalah = e.target.checked; st.hal = 0; hal(); };
      $('#oi-tambah').onclick = () => { const t = st.bulan + '-01', s = st.spes || (st.urut[0] || ''); const r = { _id: M.uid(), tanggal: t, spesialisasi: s, slot: '1', dokter: '', pengganti: '', jam_mulai: '', jam_selesai: '', _asal: 'baru' }; st.rows.unshift(r); st.hal = 0; hal(); validasi(); const f = $(`tr[data-id="${r._id}"] [data-f="dokter"]`, el); if (f) f.focus(); };
      $$('[data-mode]', el).forEach((b) => { b.onclick = () => { st.mode = b.dataset.mode; sinkron(); }; });
      $('#oi-zm').onclick = () => { st.zoom = Math.max(0.5, st.zoom - 0.25); $('#oi-zt').textContent = Math.round(st.zoom * 100) + '%'; renderPdf(); };
      $('#oi-zp').onclick = () => { st.zoom = Math.min(3, st.zoom + 0.25); $('#oi-zt').textContent = Math.round(st.zoom * 100) + '%'; renderPdf(); };
      $('#oi-muat').onclick = async () => {
        if (st.rows.length && !(await UI.konfirmasi('Ganti isi tabel dengan jadwal tersimpan bulan ' + esc(M.bulanNama(st.bulan)) + '? Perubahan yang belum disimpan akan hilang.', { ok: 'Muat' }))) return;
        const r = await Api.call('oncall.bulan', { bulan: st.bulan }); if (!r.success) return UI.toast(r.message, 'bad');
        st.rows = r.data.rows.map((x) => ({ _id: M.uid(), tanggal: x.tanggal, spesialisasi: x.spesialisasi, slot: x.slot, dokter: x.dokter, pengganti: x.pengganti || '', jam_mulai: x.jam_mulai || '', jam_selesai: x.jam_selesai || '', _asal: 'tersimpan' })); st.urut = r.data.spesialisasi; st.mode = 'upsert'; st.dihapus = []; st.hasilParse = null; st.hal = 0; sinkron();
        if (!st.rows.length) UI.toast('Belum ada jadwal tersimpan untuk bulan ini.', 'info');
      };
      // modal menutup elemen sebelum pembacaan; ganti dengan pembacaan di saatKlik
      $('#oi-tempel').onclick = () => { let ambil = ''; UI.modal({ judul: 'Tempel dari Excel / teks', isi: `<p class="text-body-md text-on-surface-variant mb-2">Satu penugasan per baris, kolom dipisah <strong>Tab</strong> (salin dari Excel) atau titik koma: <code>tanggal ; spesialisasi ; slot ; dokter ; pengganti</code>. Tanggal boleh <code>2026-12-01</code> atau <code>01/12/2026</code>. Baris judul diabaikan.</p><textarea id="tp" class="field font-mono text-label-md" rows="10" data-fokus></textarea>`, tombol: [{ id: 'batal', label: 'Batal' }, { id: 'ok', label: 'Baca data', gaya: 'btn-primary' }], saatKlik: (id, m) => { if (id === 'ok') ambil = $('#tp', m).value; } }).then((r) => { if (r !== 'ok' || !ambil.trim()) return; const out = []; ambil.split(/\r?\n/).forEach((ln) => { const c = ln.split(/\t|;/).map((x) => x.trim()); if (c.length < 4 || /^tanggal$/i.test(c[0])) return; out.push({ _id: M.uid(), tanggal: tanggalNorm(c[0]), spesialisasi: c[1], slot: c[2] || '1', dokter: c[3], pengganti: c[4] || '', jam_mulai: '', jam_selesai: '', _asal: 'baru' }); }); if (!out.length) return UI.toast('Tidak ada baris yang terbaca. Pastikan kolom dipisah Tab atau titik koma.', 'warn'); if (out[0].tanggal) st.bulan = out[0].tanggal.slice(0, 7), $('#oi-bulan').value = st.bulan; st.rows = out; st.urut = uniq(out.map((x) => x.spesialisasi)); st.mode = 'ganti_bulan'; st.hasilParse = null; st.dihapus = []; sinkron(); UI.toast(out.length + ' baris dibaca.', 'ok'); }); };
      $('#oi-ai').onclick = async () => {
        if (!(await UI.konfirmasi('Teks tabel dari PDF akan dikirim ke penyedia AI untuk membantu membaca. <strong>Jangan memakai fitur ini bila dokumen memuat data pasien.</strong> Hasilnya hanya draft yang tetap harus Anda tinjau.', { ok: 'Kirim ke AI' }))) return;
        const lines = []; st.halamanPdf.forEach((pg) => { const g = {}; pg.items.filter((i) => i.x < pg.lebar).forEach((i) => { const k = Math.round(i.y / 4); (g[k] = g[k] || []).push(i); }); Object.keys(g).sort((a, b) => b - a).forEach((k) => lines.push(g[k].sort((a, b) => a.x - b.x).map((i) => i.s.trim()).join(' | '))); });
        const b = $('#oi-ai'); b.disabled = true; const r = await Api.call('ai.ekstrak', { jenis: 'oncall', teks: lines.join('\n'), bulan: st.bulan, spesialisasi: st.urut }, { timeout: 90000 }); b.disabled = false;
        if (!UI.hasil(r)) return; st.rows = (r.data.rows || []).map((x) => ({ _id: M.uid(), tanggal: tanggalNorm(x.tanggal), spesialisasi: String(x.spesialisasi || ''), slot: String(x.slot || '1'), dokter: String(x.dokter || ''), pengganti: '', jam_mulai: '', jam_selesai: '', _asal: 'ai' })); st.mode = 'ganti_bulan'; sinkron();
      };
      async function kirim(dry) {
        const bulanBeda = st.rows.filter((r) => r.dokter.trim() && r.tanggal && r.tanggal.slice(0, 7) !== st.bulan);
        if (st.mode === 'ganti_bulan' && bulanBeda.length) { UI.toast(`Ada ${bulanBeda.length} baris bertanggal di luar ${M.bulanNama(st.bulan)}. Samakan bulan atau pilih "Ubah baris saja".`, 'bad'); return null; }
        const rows = st.rows.filter((r) => r.dokter.trim() || r._asal === 'tersimpan').map((r) => ({ tanggal: r.tanggal, spesialisasi: r.spesialisasi, slot: r.slot, dokter: r.dokter.trim(), pengganti: r.pengganti.trim(), jam_mulai: r.jam_mulai, jam_selesai: r.jam_selesai })).concat(st.mode === 'upsert' ? st.dihapus : []);
        return Api.call('oncall.simpan', { rows, bulan: st.bulan, mode: st.mode, dryRun: dry, nama_file: st.file ? st.file.name : '', file_id: st.fileId, urutSpesialisasi: st.urut }, { timeout: 90000 });
      }
      const ringkasLap = (l) => `<div class="grid grid-cols-2 gap-2 text-center my-3">${[['Ditambah', l.inserted, 'text-[#166534]'], ['Diubah (revisi)', l.updated, 'text-primary-container'], ['Dibatalkan', l.cancelled, 'text-error'], ['Tidak berubah', l.unchanged, 'text-on-surface-variant']].map((x) => `<div class="rounded-lg bg-surface-container-low p-3"><div class="font-headline-sm ${x[2]}">${x[1]}</div><div class="text-label-sm text-on-surface-variant">${x[0]}</div></div>`).join('')}</div>`;
      $('#oi-pratinjau').onclick = async () => { if (st.val.errors.length) return UI.toast('Perbaiki dulu kesalahan yang ditandai merah.', 'bad'); const b = $('#oi-pratinjau'); b.disabled = true; const r = await kirim(true); b.disabled = false; if (!r) return; if (!r.success) return UI.toast(r.message, 'bad'); UI.modal({ judul: 'Pratinjau perubahan', isi: `<p class="text-body-md text-on-surface-variant">Belum ada yang disimpan.</p>${ringkasLap(r.data.laporan)}`, tombol: [{ id: 'ok', label: 'Tutup', gaya: 'btn-primary' }] }); };
      $('#oi-simpan').onclick = async () => {
        if (st.simpan) return; if (st.val.errors.length) { UI.toast(`Masih ada ${st.val.errors.length} kesalahan. Klik pesan di panel merah untuk melompat ke barisnya.`, 'bad'); daftarMasalah(); return; }
        st.simpan = true; stat(); const dr = await kirim(true); st.simpan = false; stat(); if (!dr) return; if (!dr.success) return UI.toast(dr.message, 'bad');
        const l = dr.data.laporan; if (!l.inserted && !l.updated && !l.cancelled) return UI.toast('Tidak ada perubahan dibanding jadwal tersimpan.', 'info');
        const ok = await UI.konfirmasi(`Simpan jadwal on-call <strong>${esc(M.bulanNama(st.bulan))}</strong>?${ringkasLap(l)}${l.cancelled && st.mode === 'ganti_bulan' ? `<div class="rounded-lg bg-secondary-fixed p-3 text-body-md flex gap-2">${ic('warning')}<span>${l.cancelled} penugasan tersimpan tidak ada di dokumen ini dan akan <strong>dibatalkan</strong> (data tetap tercatat di audit).</span></div>` : ''}${dr.data.warnings.length ? `<p class="text-label-md text-on-surface-variant mt-2">${dr.data.warnings.length} peringatan (nama belum di direktori / cuti bentrok) tidak menghalangi penyimpanan.</p>` : ''}`, { ok: 'Simpan jadwal', judul: 'Verifikasi & simpan' });
        if (!ok) return; st.simpan = true; stat(); $('#oi-simpan').innerHTML = `${ic('hourglass_top', 'text-[20px] animate-pulse')} Menyimpan…`;
        if (st.file && !st.fileId) { const b64 = await M.fileKeB64(st.file), u = await Api.call('file.upload', { nama: st.file.name, b64, konteks: 'oncall' }, { timeout: 120000 }); if (u.success) st.fileId = u.data.id; else UI.toast('PDF sumber gagal diunggah (' + u.message + '). Jadwal tetap disimpan.', 'warn'); }
        const r = await kirim(false); st.simpan = false; $('#oi-simpan').innerHTML = `${ic('verified', 'text-[20px]')} Verifikasi & Simpan`; stat();
        if (!r || !r.success) { if (r && r.errors) { st.val.errors = r.errors; daftarMasalah(); } return r && UI.toast(r.message, 'bad'); }
        UI.toast('Jadwal on-call tersimpan.', 'ok'); await Api.setelahTulis(); location.hash = '#/jadwal-on-call?bulan=' + st.bulan;
      };
      sinkron();
      return () => { mati = true; clearTimeout(timerVal); };
    }
  };

  // ==========================================================================
  // INPUT CUTI (tempel WhatsApp)
  // ==========================================================================
  M.views.cutiInput = {
    mount(el, ctx) {
      const st = { rows: [], gagal: [], teks: '', val: [], simpan: false, peringatan: [] };
      el.innerHTML = H.page('Tempel Daftar Cuti dari WhatsApp', 'Salin pesan cuti dokter dari WhatsApp lalu tempel di bawah. Sistem membaca nama dan tanggal; <strong>Anda tinjau &amp; perbaiki</strong> sebelum menyimpan.', '<a class="btn-ghost" href="#/jadwal-cuti">Kembali</a>',
        `<div class="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,4fr)_minmax(0,8fr)]"><section class="card p-4 self-start"><label class="lbl" for="ci-teks">1 · Tempel pesan WhatsApp</label><textarea id="ci-teks" class="field font-mono text-label-md" rows="16" placeholder="*November*&#10;- dr. Andi, SpA (9-13, 16-20 November)&#10;- dr. Budi, SpB (26 November)&#10;&#10;*Desember*&#10;- dr. Citra, SpM (1-3 Desember)"></textarea>
            <div class="flex flex-wrap gap-2 mt-3"><button class="btn-primary" id="ci-baca">${ic('manage_search', 'text-[20px]')} Baca teks</button><button class="btn-ghost" id="ci-ai" hidden>${ic('auto_awesome', 'text-[20px]')} Bantu AI</button></div><p class="text-label-sm text-on-surface-variant mt-3">Format yang dikenali: <code>- Nama, Sp… (9-13, 16-20 November)</code>, <code>(24, 26, 31 Desember)</code>, <code>(30 Nov - 2 Des)</code>, serta info praktik <code>Nama, tgl 26 November, praktek jam …</code>. Judul bulan seperti <code>*November*</code> dipakai untuk baris tanpa nama bulan.</p></section>
          <section class="min-w-0"><div id="ci-hasil"><div class="card">${UI.kosong('content_paste', 'Menunggu teks', 'Hasil bacaan akan tampil di sini sebagai tabel yang bisa Anda edit.')}</div></div></section></div>
        <div class="h-20"></div><div class="fixed bottom-16 lg:bottom-0 left-0 lg:left-60 right-0 z-30 bg-surface-container-lowest border-t border-outline-variant px-4 sm:px-6 py-3 flex flex-wrap items-center gap-3 no-print"><div class="text-label-md flex-1 min-w-[160px]" id="ci-ringkas">Belum ada data.</div><a href="#/jadwal-cuti" class="btn-ghost">Batal</a><button class="btn-ghost" id="ci-pratinjau">${ic('preview', 'text-[20px]')} Pratinjau</button><button class="btn-gold" id="ci-simpan">${ic('verified', 'text-[20px]')} Verifikasi & Simpan</button></div>`);
      $('#ci-ai').hidden = !(S.settings.AI_AKTIF === 'on' && can('ai.use'));
      const validasi = () => { st.val = P.validasiCuti(st.rows).errors; };
      function gambar() {
        validasi(); const pm = {}; st.val.forEach((e) => { (pm[e.baris] = pm[e.baris] || []).push(e.pesan); });
        const cuti = st.rows.filter((r) => r.jenis === 'Cuti').length, info = st.rows.length - cuti;
        $('#ci-hasil').innerHTML = `${st.gagal.length ? `<div class="card p-4 mb-3 border-l-4 border-l-error bg-error-container/30"><div class="flex items-center gap-2 font-title-md text-on-error-container mb-2">${ic('error', 'text-[22px]')}${st.gagal.length} baris tidak terbaca — perbaiki pesannya lalu "Baca teks" lagi, atau tambahkan manual</div><ul class="space-y-1 text-body-md">${st.gagal.map((g) => `<li><span class="font-mono text-label-sm bg-white/60 rounded px-1">baris ${g.baris}</span> ${esc(g.teks)}<br><span class="text-on-error-container/80 text-label-md">→ ${esc(g.alasan)}</span></li>`).join('')}</ul></div>` : ''}
          ${st.peringatan.length ? `<div class="card p-3 mb-3 bg-secondary-fixed/40 text-body-md">${st.peringatan.map((p) => `<div class="flex gap-2">${ic('warning', 'text-[20px]')}<span>${esc(p)}</span></div>`).join('')}</div>` : ''}
          <div class="card"><div class="p-3 flex items-center justify-between border-b border-outline-variant/50"><div class="font-title-md text-primary">2 · Tinjau hasil <span class="text-on-surface-variant font-normal text-body-md">— ${cuti} cuti, ${info} info praktik</span></div><button class="btn-ghost btn-sm" id="ci-tambah">${ic('add', 'text-[18px]')} Tambah baris</button></div>
          ${st.rows.length ? `<div class="overflow-auto max-h-[60vh]"><table class="w-full"><thead class="sticky top-0"><tr><th class="th">Nama dokter</th><th class="th">Spesialisasi</th><th class="th w-32">Jenis</th><th class="th">Mulai</th><th class="th">Selesai</th><th class="th">Keterangan / pengganti</th><th class="th w-12"></th></tr></thead><tbody id="ci-tb">${st.rows.map((r, i) => `<tr data-i="${i}" class="${pm[i] ? 'bg-error-container/40' : ''}"><td class="td"><input class="field !h-8 !px-2" data-f="nama_dokter" value="${esc(r.nama_dokter)}" aria-label="Nama baris ${i + 1}"></td><td class="td"><input class="field !h-8 !px-2 !w-28" data-f="spesialisasi" value="${esc(r.spesialisasi)}"></td>
            <td class="td"><select class="field !h-8 !px-1" data-f="jenis"><option ${r.jenis === 'Cuti' ? 'selected' : ''}>Cuti</option><option ${r.jenis === 'Info Praktik' ? 'selected' : ''}>Info Praktik</option></select></td><td class="td"><input class="field !h-8 !px-2" type="date" data-f="tgl_mulai" value="${esc(r.tgl_mulai)}"></td><td class="td"><input class="field !h-8 !px-2" type="date" data-f="tgl_selesai" value="${esc(r.tgl_selesai)}"></td><td class="td"><input class="field !h-8 !px-2" data-f="keterangan" value="${esc(r.keterangan || '')}" placeholder="mis. jam praktik"></td><td class="td"><button class="p-1 rounded hover:bg-error-container text-error" data-del aria-label="Hapus baris ${i + 1}">${ic('delete', 'text-[18px]')}</button></td></tr>${pm[i] ? `<tr class="bg-error-container/40"><td colspan="7" class="px-3 pb-2 text-label-md text-error">${esc(pm[i].join(' '))}</td></tr>` : ''}`).join('')}</tbody></table></div>` : `<div class="p-4">${UI.kosong('table_rows', 'Belum ada baris', 'Tempel pesan lalu tekan "Baca teks", atau tambah baris manual.')}</div>`}</div>`;
        $('#ci-ringkas').innerHTML = st.rows.length ? `${cuti} cuti · ${info} info praktik · ${st.val.length ? `<span class="text-error font-semibold">${st.val.length} kesalahan</span>` : '<span class="text-[#166534]">siap disimpan</span>'}` : 'Belum ada data.';
        const t = $('#ci-tambah'); if (t) t.onclick = () => { st.rows.push({ nama_dokter: '', spesialisasi: '', jenis: 'Cuti', tgl_mulai: M.hariIni(), tgl_selesai: M.hariIni(), keterangan: '', pengganti: '' }); gambar(); };
      }
      $('#ci-hasil').addEventListener('input', (e) => { const f = e.target.dataset.f; if (!f) return; const i = +e.target.closest('tr').dataset.i; st.rows[i][f] = e.target.value; clearTimeout(st._t); st._t = setTimeout(() => { validasi(); $('#ci-ringkas').innerHTML = `${st.rows.length} baris · ${st.val.length ? `<span class="text-error font-semibold">${st.val.length} kesalahan</span>` : '<span class="text-[#166534]">siap disimpan</span>'}`; }, 200); });
      $('#ci-hasil').addEventListener('change', (e) => { if (e.target.dataset.f) gambar(); });
      $('#ci-hasil').addEventListener('click', (e) => { const d = e.target.closest('[data-del]'); if (d) { st.rows.splice(+d.closest('tr').dataset.i, 1); gambar(); } });
      $('#ci-baca').onclick = () => { st.teks = $('#ci-teks').value; const h = P.parseCutiWA(st.teks, {}); st.rows = h.rows; st.gagal = h.gagal; st.peringatan = h.peringatan; gambar(); if (h.rows.length) UI.toast(`${h.rows.length} baris terbaca${h.gagal.length ? `, ${h.gagal.length} perlu diperbaiki` : ''}.`, h.gagal.length ? 'warn' : 'ok'); };
      $('#ci-ai').onclick = async () => {
        const teks = $('#ci-teks').value; if (teks.trim().length < 10) return UI.toast('Tempel pesan WhatsApp dulu.', 'warn');
        if (!(await UI.konfirmasi('Teks pesan akan dikirim ke penyedia AI. Hasilnya hanya draft untuk Anda tinjau.', { ok: 'Kirim ke AI' }))) return;
        const b = $('#ci-ai'); b.disabled = true; const r = await Api.call('ai.ekstrak', { jenis: 'cuti', teks, tahun: +M.hariIni().slice(0, 4) }, { timeout: 90000 }); b.disabled = false; if (!UI.hasil(r)) return;
        st.rows = (r.data.rows || []).map((x) => ({ nama_dokter: String(x.nama_dokter || ''), spesialisasi: String(x.spesialisasi || ''), jenis: x.jenis === 'Info Praktik' ? 'Info Praktik' : 'Cuti', tgl_mulai: String(x.tgl_mulai || ''), tgl_selesai: String(x.tgl_selesai || x.tgl_mulai || ''), keterangan: String(x.keterangan || ''), pengganti: '' })); st.gagal = []; gambar();
      };
      const kirim = (dry) => Api.call('cuti.simpan', { rows: st.rows.map((r) => ({ nama_dokter: r.nama_dokter, spesialisasi: r.spesialisasi, jenis: r.jenis, tgl_mulai: r.tgl_mulai, tgl_selesai: r.tgl_selesai, keterangan: r.keterangan, pengganti: r.pengganti })), teks_sumber: st.teks, dryRun: dry });
      const lapHtml = (l, w) => `<div class="grid grid-cols-3 gap-2 text-center my-3">${[['Baru', l.inserted, 'text-[#166534]'], ['Direvisi', l.updated, 'text-primary-container'], ['Sudah ada', l.unchanged, 'text-on-surface-variant']].map((x) => `<div class="rounded-lg bg-surface-container-low p-3"><div class="font-headline-sm ${x[2]}">${x[1]}</div><div class="text-label-sm">${x[0]}</div></div>`).join('')}</div>${w.length ? `<div class="rounded-lg bg-secondary-fixed p-3 text-body-md max-h-40 overflow-auto"><div class="font-label-lg mb-1 flex items-center gap-1">${ic('warning', 'text-[18px]')}Perlu perhatian</div>${w.slice(0, 15).map((x) => `<div>• ${esc(x.pesan)}</div>`).join('')}</div>` : ''}`;
      $('#ci-pratinjau').onclick = async () => { if (!st.rows.length) return UI.toast('Belum ada data.', 'warn'); if (st.val.length) return UI.toast('Perbaiki kesalahan yang ditandai merah.', 'bad'); const r = await kirim(true); if (!r.success) return UI.toast(r.message, 'bad'); UI.modal({ judul: 'Pratinjau', isi: lapHtml(r.data.laporan, r.data.warnings), tombol: [{ id: 'ok', label: 'Tutup', gaya: 'btn-primary' }] }); };
      $('#ci-simpan').onclick = async () => {
        if (st.simpan) return; if (!st.rows.length) return UI.toast('Belum ada data.', 'warn'); if (st.val.length) return UI.toast('Perbaiki kesalahan yang ditandai merah.', 'bad');
        const dr = await kirim(true); if (!dr.success) return UI.toast(dr.message, 'bad'); const l = dr.data.laporan; if (!l.inserted && !l.updated) return UI.toast('Semua baris sudah tersimpan sebelumnya. Tidak ada perubahan.', 'info');
        if (st.gagal.length && !(await UI.konfirmasi(`${st.gagal.length} baris pesan belum terbaca dan <strong>tidak akan ikut tersimpan</strong>. Lanjutkan?`, { ok: 'Lanjut simpan' }))) return;
        if (!(await UI.konfirmasi(`Simpan data cuti?${lapHtml(l, dr.data.warnings)}`, { ok: 'Simpan', judul: 'Verifikasi & simpan' }))) return;
        st.simpan = true; const r = await kirim(false); st.simpan = false; if (!UI.hasil(r)) { if (r.errors) { st.val = r.errors; gambar(); } return; } await Api.setelahTulis(); location.hash = '#/jadwal-cuti?bulan=' + (st.rows[0] ? st.rows[0].tgl_mulai.slice(0, 7) : '');
      };
      gambar();
    }
  };

  // ==========================================================================
  // DIREKTORI DOKTER
  // ==========================================================================
  M.views.dokter = {
    mount(el, ctx) {
      let rows = [], q = '';
      const gambar = () => {
        const b = rows.map((r, i) => ({ r, i })).filter(({ r }) => !q || (r.alias + r.nama_lengkap + r.spesialisasi).toLowerCase().indexOf(q) > -1);
        $('#dk-isi').innerHTML = `<div class="card overflow-auto max-h-[68vh]"><table class="w-full"><thead class="sticky top-0"><tr><th class="th">Nama di jadwal (alias)</th><th class="th">Nama lengkap</th><th class="th">Spesialisasi</th><th class="th">Kontak / ext.</th><th class="th w-20">Aktif</th></tr></thead><tbody>${b.map(({ r, i }) => `<tr data-i="${i}"><td class="td"><input class="field !h-8 !px-2" data-f="alias" value="${esc(r.alias)}" aria-label="Alias"></td><td class="td"><input class="field !h-8 !px-2" data-f="nama_lengkap" value="${esc(r.nama_lengkap)}"></td><td class="td"><input class="field !h-8 !px-2" data-f="spesialisasi" value="${esc(r.spesialisasi)}"></td><td class="td"><input class="field !h-8 !px-2" data-f="kontak" value="${esc(r.kontak)}" inputmode="tel"></td><td class="td text-center"><input type="checkbox" data-f="aktif" ${r.aktif !== false ? 'checked' : ''} aria-label="Aktif"></td></tr>`).join('') || `<tr><td colspan="5">${UI.kosong('badge', 'Direktori kosong', 'Tambahkan dokter atau tempel dari Excel.')}</td></tr>`}</tbody></table></div><p class="text-label-sm text-on-surface-variant mt-2">${rows.length} dokter · Nomor HP otomatis dirapikan (+62 / 62 / 8… → 08…). Kontak terlihat oleh semua pengguna.</p>`;
      };
      el.innerHTML = H.page('Direktori Dokter', 'Alias harus sama dengan nama yang tertulis di jadwal on-call (mis. "Choery", "TBO (Hendra)" dikenali sebagai "Hendra").', `<button class="btn-ghost" id="dk-jadwal">${ic('event_note', 'text-[20px]')} Ambil dari jadwal</button><button class="btn-ghost" id="dk-tempel">${ic('content_paste', 'text-[20px]')} Tempel dari Excel</button><button class="btn-ghost" id="dk-tambah">${ic('add', 'text-[20px]')} Tambah</button><button class="btn-gold" id="dk-simpan">${ic('save', 'text-[20px]')} Simpan</button>`, `<div class="relative max-w-md mb-3"><span class="absolute left-3 top-2.5 text-outline">${ic('search', 'text-[20px]')}</span><input id="dk-q" class="field pl-10" placeholder="Cari alias, nama, spesialisasi…"></div><div id="dk-isi">${UI.skeleton(4, 'h-12')}</div>`);
      Api.call('dokter.list').then((r) => { if (!ctx.hidup()) return; if (!r.success) { $('#dk-isi').innerHTML = UI.galat(r); return; } rows = r.data.map((x) => Object.assign({}, x)); rows.sort((a, b) => a.alias.localeCompare(b.alias)); gambar(); });
      $('#dk-q').oninput = M.debounce((e) => { q = e.target.value.trim().toLowerCase(); gambar(); }, 120);
      $('#dk-isi').addEventListener('input', (e) => { const f = e.target.dataset.f; if (!f) return; const r = rows[+e.target.closest('tr').dataset.i]; r[f] = f === 'aktif' ? e.target.checked : e.target.value; });
      $('#dk-jadwal').onclick = async () => {   // tambahkan nama pada jadwal on-call bulan berjalan yang belum ada di direktori (draf, belum tersimpan)
        const rr = await Api.call('oncall.bulan', {}); if (!rr.success) return UI.hasil(rr);
        const ada = {}; rows.forEach((r) => { ada[P.aliasKey(r.alias)] = 1; }); const tambah = [], spJadwal = {}; let lengkapi = 0;
        (rr.data.rows || []).forEach((r) => [r.dokter, r.pengganti].forEach((n) => { const k = P.aliasKey(n || ''); if (k && !spJadwal[k]) spJadwal[k] = r.spesialisasi; }));
        rows.forEach((r) => { const sp = !r.spesialisasi && spJadwal[P.aliasKey(r.alias)]; if (sp) { r.spesialisasi = sp; lengkapi++; } });
        (rr.data.rows || []).forEach((r) => [r.dokter, r.pengganti].forEach((n) => { const a = String(n || '').replace(/^TBO\s*\((.+)\)$/i, '$1').trim(), k = P.aliasKey(a); if (!k || ada[k]) return; ada[k] = 1; const lengkap = /,/.test(a) ? a : ''; tambah.push({ alias: a, nama_lengkap: lengkap, spesialisasi: r.spesialisasi, kontak: '', aktif: true }); }));
        if (!tambah.length && !lengkapi) return UI.toast('Semua nama pada jadwal bulan ini sudah ada di direktori.', 'ok');
        tambah.sort((a, b) => a.spesialisasi.localeCompare(b.spesialisasi) || a.alias.localeCompare(b.alias)); rows = tambah.concat(rows); q = ''; $('#dk-q').value = ''; gambar(); UI.toast(tambah.length + ' nama ditambahkan' + (lengkapi ? ', ' + lengkapi + ' spesialisasi dilengkapi' : '') + ' (draf). Periksa nama & gelar, lalu tekan Simpan.', 'info');
      };
      $('#dk-tambah').onclick = () => { rows.unshift({ alias: '', nama_lengkap: '', spesialisasi: '', kontak: '', aktif: true }); q = ''; $('#dk-q').value = ''; gambar(); const f = $('#dk-isi [data-f="alias"]'); if (f) f.focus(); };
      $('#dk-tempel').onclick = () => { let ambil = ''; UI.modal({ judul: 'Tempel dari Excel', isi: `<p class="text-body-md text-on-surface-variant mb-2">Kolom (dipisah Tab): <code>alias</code>, <code>nama lengkap</code>, <code>spesialisasi</code>, <code>kontak</code>. Alias yang sudah ada akan diperbarui.</p><textarea id="tp" class="field font-mono text-label-md" rows="10" data-fokus></textarea>`, tombol: [{ id: 'batal', label: 'Batal' }, { id: 'ok', label: 'Terapkan', gaya: 'btn-primary' }], saatKlik: (id, m) => { if (id === 'ok') ambil = $('#tp', m).value; } }).then((r) => { if (r !== 'ok') return; let n = 0; ambil.split(/\r?\n/).forEach((ln) => { const c = ln.split('\t').map((x) => x.trim()); if (!c[0] || /^alias$/i.test(c[0])) return; const ada = rows.find((x) => P.aliasKey(x.alias) === P.aliasKey(c[0])); const o = { alias: c[0], nama_lengkap: c[1] || '', spesialisasi: c[2] || '', kontak: c[3] || '', aktif: true }; if (ada) Object.assign(ada, o); else rows.push(o); n++; }); gambar(); UI.toast(n + ' baris diterapkan. Tekan Simpan.', 'info'); }); };
      $('#dk-simpan').onclick = async () => { const b = $('#dk-simpan'); b.disabled = true; const r = await Api.call('dokter.simpan', { rows: rows.filter((x) => x.alias.trim()) }); b.disabled = false; if (UI.hasil(r)) { Api.setelahTulis(); const l = await Api.call('dokter.list'); if (l.success) { rows = l.data; rows.sort((a, c) => a.alias.localeCompare(c.alias)); gambar(); } } };
    }
  };
})();
