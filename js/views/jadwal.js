/* views/jadwal.js — Jadwal On-call (hari/pekan + matriks bulanan), Jadwal Cuti, input on-call (PDF), input cuti (WhatsApp), direktori dokter. */
(function () {
  'use strict';
  const M = window.M, { $, $$, esc, ic, UI, Api, S, Bus, can, LS, H } = Object.assign({}, M, { H: M.H });
  const P = M.Parsers;
  const PDFJS_URL = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.min.js', PDFJS_WORKER = 'https://cdnjs.cloudflare.com/ajax/libs/pdf.js/3.11.174/pdf.worker.min.js';
  const senin = (t) => { const d = M.dow(t); return M.tambahHari(t, d === 0 ? -6 : 1 - d); };
  const HARI_P = ['Min', 'Sen', 'Sel', 'Rab', 'Kam', 'Jum', 'Sab'];
  const cocok = (r, q) => !q || (r.dokter + ' ' + r.pengganti + ' ' + (r.dokter_nama || '') + ' ' + (r.pengganti_nama || '') + ' ' + r.spesialisasi).toLowerCase().indexOf(q) > -1;

  // ==========================================================================
  // JADWAL ON-CALL
  // ==========================================================================
  M.views.oncall = {
    mount(el, ctx) {
      const bln0 = ctx.params.bulan || M.tanggalOnCall().slice(0, 7), st = { bulan: bln0, tgl: ctx.params.tgl || (bln0 === M.tanggalOnCall().slice(0, 7) ? M.tanggalOnCall() : bln0 + '-01'), q: '', spes: '', mode: ctx.params.mode || 'hari', data: null };   // bulan lain -> mulai dari tanggal 1 (bukan 'hari ini' di luar bulan)
      if (ctx.params.tgl) st.bulan = ctx.params.tgl.slice(0, 7);
      let off = null, offSync = null;
      const kerangka = () => {
        el.innerHTML = H.page('Jadwal On-call Dokter Spesialis', `<span class="inline-flex items-start gap-1">${ic('verified', 'text-[16px] text-primary-container mt-0.5')}<span>Dokumen resmi Medical Affair · <span id="oc-upd">memuat…</span></span></span>`,
          `${can('oncall.write') ? '<a class="btn-gold" href="#/jadwal-on-call/input">' + ic('upload_file', 'text-[20px]') + ' Unggah & Koreksi Jadwal</a>' : ''}<button class="btn-ghost" id="oc-cetak">${ic('print', 'text-[20px]')} Cetak</button>`,
          `<div class="flex flex-wrap items-center gap-3 mb-4 no-print"><div class="flex rounded-lg border border-outline-variant overflow-hidden" role="tablist"><button role="tab" class="px-4 h-10 text-label-lg" data-mode="hari">Per hari</button><button role="tab" class="px-4 h-10 text-label-lg" data-mode="bulan">Matriks bulanan</button></div>
            <input type="month" id="oc-bulan" class="field !w-44" value="${esc(st.bulan)}" aria-label="Pilih bulan">
            <div class="relative flex-1 min-w-[200px] max-w-md"><span class="absolute left-3 top-2.5 text-outline">${ic('search', 'text-[20px]')}</span><input id="oc-q" class="field pl-10" placeholder="Cari dokter atau spesialisasi…" aria-label="Cari dokter atau spesialisasi" autocomplete="off"></div>
            <select id="oc-spes" class="field !w-52" aria-label="Filter spesialisasi"><option value="">Semua spesialisasi</option></select></div>
          <div id="oc-isi"></div>`);
        $('#oc-cetak').onclick = () => window.print();
        $('#oc-bulan').onchange = (e) => { if (/^\d{4}-\d{2}$/.test(e.target.value)) { st.bulan = e.target.value; if (st.tgl.slice(0, 7) !== st.bulan) st.tgl = st.bulan + '-01'; muat(); } };
        $('#oc-q').oninput = M.debounce((e) => { st.q = e.target.value.trim().toLowerCase(); gambar(); }, 120);
        $('#oc-spes').onchange = (e) => { st.spes = e.target.value; gambar(); };
        $$('[data-mode]', el).forEach((b) => { b.onclick = () => { st.mode = b.dataset.mode; gambar(); }; });
      };
      const gambarTab = () => $$('[data-mode]', el).forEach((b) => { const on = b.dataset.mode === st.mode; b.className = `px-4 h-10 text-label-lg ${on ? 'bg-primary-container text-on-primary' : 'bg-surface-container-lowest text-on-surface'}`; b.setAttribute('aria-selected', on); });
      const gambar = () => {
        const d = st.data; if (!d) return; gambarTab();
        const sel = $('#oc-spes'); if (sel.options.length - 1 !== d.spesialisasi.length) sel.innerHTML = '<option value="">Semua spesialisasi</option>' + d.spesialisasi.map((s) => `<option ${s === st.spes ? 'selected' : ''}>${esc(s)}</option>`).join('');
        $('#oc-upd').textContent = d.diperbarui ? 'diperbarui ' + M.relatif(d.diperbarui) : 'belum ada jadwal bulan ini';
        const isi = $('#oc-isi'); if (!d.rows.length) { isi.innerHTML = `<div class="card">${UI.kosong('event_note', 'Belum diunggah', `Jadwal on-call ${M.bulanNama(st.bulan)} belum tersedia.`, can('oncall.write') ? '<a href="#/jadwal-on-call/input?bulan=' + st.bulan + '" class="btn-gold mt-4">Unggah jadwal bulan ini</a>' : '')}</div>`; return; }
        isi.innerHTML = st.mode === 'hari' ? hari(d) : matriks(d);
        $$('[data-tgl]', isi).forEach((b) => { b.onclick = () => { st.tgl = b.dataset.tgl; if (st.tgl.slice(0, 7) !== st.bulan) { st.bulan = st.tgl.slice(0, 7); $('#oc-bulan').value = st.bulan; muat(); } else gambar(); }; });
        const n = $('[data-pekan]', isi); $$('[data-pekan]', isi).forEach((b) => { b.onclick = () => { st.tgl = M.tambahHari(st.tgl, +b.dataset.pekan * 7); const bl = st.tgl.slice(0, 7); if (bl !== st.bulan) { st.bulan = bl; $('#oc-bulan').value = bl; muat(); } else gambar(); }; });
        const hi = $('[data-hariini]', isi); if (hi) hi.onclick = () => { st.tgl = M.tanggalOnCall(); const bl = st.tgl.slice(0, 7); if (bl !== st.bulan) { st.bulan = bl; $('#oc-bulan').value = bl; muat(); } else gambar(); };
      };
      const hari = (d) => {
        const awal = senin(st.tgl), hariIni = M.tanggalOnCall(), ada = {}; d.rows.forEach((r) => { ada[r.tanggal] = 1; });
        const pekan = Array.from({ length: 7 }, (_, i) => M.tambahHari(awal, i));
        const rows = d.rows.filter((r) => r.tanggal === st.tgl && (!st.spes || r.spesialisasi === st.spes) && cocok(r, st.q));
        const grup = {}; rows.forEach((r) => (grup[r.spesialisasi] = grup[r.spesialisasi] || []).push(r));
        const daftar = d.spesialisasi.filter((s) => grup[s]).map((s) => ({ spesialisasi: s, slots: grup[s] }));
        return `<div class="card p-3 mb-4 no-print"><div class="flex items-center gap-2"><button class="btn-ghost btn-sm !px-2" data-pekan="-1" aria-label="Pekan sebelumnya">${ic('chevron_left')}</button><div class="grid grid-cols-7 gap-1 flex-1">${pekan.map((t) => { const on = t === st.tgl, td = t === hariIni; return `<button data-tgl="${t}" aria-label="${esc(M.tglPanjang(t))}" aria-pressed="${on}" class="flex flex-col items-center py-2 rounded-lg ${on ? 'bg-primary-container text-on-primary' : 'hover:bg-surface-container-low'}"><span class="text-label-sm ${on ? 'text-on-primary' : 'text-on-surface-variant'}">${HARI_P[M.dow(t)]}</span><span class="font-title-md">${+t.slice(8)}</span><span class="w-1.5 h-1.5 rounded-full mt-0.5 ${td ? 'bg-secondary-container' : ada[t] ? (on ? 'bg-white/60' : 'bg-primary-fixed-dim') : 'bg-transparent'}"></span></button>`; }).join('')}</div><button class="btn-ghost btn-sm !px-2" data-pekan="1" aria-label="Pekan berikutnya">${ic('chevron_right')}</button></div>
          <div class="flex items-center justify-between mt-2 px-1"><div class="font-title-md text-primary">${esc(M.tglPanjang(st.tgl))}${st.tgl === hariIni ? ' <span class="pill bg-secondary-container text-primary ml-1">Berlaku sekarang</span>' : ''}</div>${st.tgl !== hariIni ? '<button class="text-label-md text-primary-container hover:underline" data-hariini>Ke hari ini</button>' : ''}</div></div>
          ${daftar.length ? `<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">${daftar.map(H.kartuOnCall).join('')}</div>` : `<div class="card">${UI.kosong('event_available', 'Tidak ada jadwal', st.q || st.spes ? 'Tidak ada hasil untuk filter ini pada tanggal tersebut.' : 'Tidak ada data on-call pada tanggal ini.')}</div>`}`;
      };
      const matriks = (d) => {
        const bl = st.bulan, jml = new Date(Date.UTC(+bl.slice(0, 4), +bl.slice(5, 7), 0)).getUTCDate(), hariIni = M.tanggalOnCall();
        const spes = d.spesialisasi.filter((s) => !st.spes || s === st.spes), idx = {};
        d.rows.forEach((r) => { idx[r.tanggal + '|' + r.spesialisasi + '|' + r.slot] = r; });
        const lebar = {}; spes.forEach((s) => { lebar[s] = d.rows.some((r) => r.spesialisasi === s && r.slot === '2') ? 2 : 1; });
        let h1 = `<tr><th class="th sticky left-0 z-10" rowspan="2">Tgl</th><th class="th" rowspan="2">Hari</th>${spes.map((s) => `<th class="th text-center border-l border-outline-variant/50" colspan="${lebar[s]}">${esc(s)}</th>`).join('')}</tr>`;
        let h2 = `<tr>${spes.map((s) => (lebar[s] === 2 ? '<th class="th text-center border-l border-outline-variant/50">1</th><th class="th text-center">2</th>' : '<th class="th text-center border-l border-outline-variant/50">On-call</th>')).join('')}</tr>`;
        let body = '';
        for (let i = 1; i <= jml; i++) {
          const t = bl + '-' + String(i).padStart(2, '0'), dw = M.dow(t), tr = t === hariIni, mg = dw === 0;
          body += `<tr class="${tr ? 'bg-secondary-fixed/50' : mg ? 'bg-secondary-fixed/25' : ''}"><td class="td sticky left-0 font-semibold ${tr ? 'bg-secondary-fixed' : mg ? 'bg-[#fff4d6]' : 'bg-surface-container-lowest'}">${i}</td><td class="td text-on-surface-variant">${M.HARI[dw]}</td>`;
          spes.forEach((s) => { for (let sl = 1; sl <= lebar[s]; sl++) { const r = idx[t + '|' + s + '|' + sl], hit = r && st.q && cocok(r, st.q); body += `<td class="td whitespace-nowrap text-center ${sl === 1 ? 'border-l border-outline-variant/50' : ''} ${hit ? 'bg-secondary-container/60 font-bold' : ''}">${r ? `<span class="${r.cuti && !r.pengganti ? 'text-error line-through' : ''}" title="${esc(M.namaSlot(r))}${r.cuti && !r.pengganti ? ' — tercatat cuti' : ''}">${esc(r.pengganti || r.dokter)}</span>${r.pengganti ? `<span class="text-label-sm text-primary-container" title="Pengganti ${esc(r.dokter_nama || r.dokter)}"> *</span>` : ''}${r.status === 'Revised' ? `<span class="text-primary-container" title="Direvisi">${ic('edit_note', 'text-[12px] align-[-1px]')}</span>` : ''}` : '<span class="text-outline">×</span>'}</td>`; } });
          body += '</tr>';
        }
        return `<div class="card overflow-auto max-h-[70vh]"><table class="w-full text-body-md border-collapse"><thead class="sticky top-0 z-20">${h1}${h2}</thead><tbody>${body}</tbody></table></div><p class="text-label-sm text-on-surface-variant mt-2">* = dokter pengganti · <span class="text-error line-through">dicoret</span> = dokter tercatat cuti · × = tidak ada on-call</p>`;
      };
      const muat = () => { if (off) off(); const d = { bulan: st.bulan }; off = H.muat(Object.assign({}, ctx), { target: $('#oc-isi') || el, hari: true, action: 'oncall.bulan', data: d, scopes: ['oncall', 'dokter', 'cuti'], skeleton: `<div class="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">${UI.skeleton(6, 'h-32')}</div>`, render: (data) => { if (data.bulan !== st.bulan) return; st.data = data; gambar(); } }); };
      kerangka(); muat();
      return () => { if (off) off(); };
    }
  };

  // ==========================================================================
  // JADWAL CUTI
  // ==========================================================================
  M.views.cuti = {
    mount(el, ctx) {
      const st = { bulan: ctx.params.bulan || M.hariIni().slice(0, 7), q: '', jenis: '', data: null }; let off = null;
      const kerangka = () => {
        el.innerHTML = H.page('Jadwal Cuti Dokter', 'Cuti dan info praktik dokter spesialis yang perlu diketahui pelayanan.', can('cuti.write') ? `<a class="btn-gold" href="#/jadwal-cuti/input">${ic('content_paste', 'text-[20px]')} Tempel dari WhatsApp</a>` : '',
          `<div id="cu-hari" class="mb-4"></div><div class="flex flex-wrap items-center gap-3 mb-4"><input type="month" id="cu-bulan" class="field !w-44" value="${esc(st.bulan)}" aria-label="Pilih bulan"><div class="relative flex-1 min-w-[200px] max-w-md"><span class="absolute left-3 top-2.5 text-outline">${ic('search', 'text-[20px]')}</span><input id="cu-q" class="field pl-10" placeholder="Cari nama atau spesialisasi…" aria-label="Cari" autocomplete="off"></div>
          <select id="cu-jenis" class="field !w-44" aria-label="Jenis"><option value="">Semua jenis</option><option>Cuti</option><option>Info Praktik</option></select></div><div id="cu-isi"></div>`);
        $('#cu-bulan').onchange = (e) => { if (/^\d{4}-\d{2}$/.test(e.target.value)) { st.bulan = e.target.value; muat(); } };
        $('#cu-q').oninput = M.debounce((e) => { st.q = e.target.value.trim().toLowerCase(); gambar(); }, 120);
        $('#cu-jenis').onchange = (e) => { st.jenis = e.target.value; gambar(); };
      };
      const gambar = () => {
        const d = st.data; if (!d) return; const hi = d.hariIni;
        $('#cu-hari').innerHTML = `<div class="card p-4 border-l-4 border-l-secondary-container"><div class="flex items-center gap-2 font-title-md text-primary mb-2">${ic('today', 'text-[22px]')}Hari ini · ${esc(M.tglPanjang(M.hariIni()))}</div>${hi.cuti.length || hi.info.length ? `<div class="flex flex-wrap gap-2">${hi.cuti.map((c) => `<span class="pill !h-8 !px-3 bg-secondary-fixed text-on-secondary-fixed-variant">${ic('event_busy', 'text-[16px]')}${esc(c.nama_dokter)}</span>`).join('')}${hi.info.map((c) => `<span class="pill !h-8 !px-3 bg-primary-fixed text-on-primary-fixed-variant" title="${esc(c.keterangan)}">${ic('schedule', 'text-[16px]')}${esc(c.nama_dokter)} · ${esc(c.keterangan)}</span>`).join('')}</div>` : '<div class="text-body-md text-on-surface-variant">Tidak ada dokter cuti atau info praktik khusus hari ini.</div>'}</div>`;
        const rows = d.rows.filter((r) => (!st.jenis || r.jenis === st.jenis) && (!st.q || (r.nama_dokter + ' ' + r.spesialisasi).toLowerCase().indexOf(st.q) > -1)).sort((a, b) => (a.tgl_mulai < b.tgl_mulai ? -1 : a.tgl_mulai > b.tgl_mulai ? 1 : a.nama_dokter < b.nama_dokter ? -1 : 1));
        $('#cu-isi').innerHTML = rows.length ? `<div class="card overflow-x-auto"><table class="w-full"><thead><tr><th class="th">Dokter</th><th class="th">Periode</th><th class="th">Jenis</th><th class="th hidden md:table-cell">Keterangan</th><th class="th hidden md:table-cell">Diperbarui</th>${can('cuti.write') ? '<th class="th"></th>' : ''}</tr></thead><tbody>${rows.map((r) => `<tr class="${r.tgl_mulai <= M.hariIni() && r.tgl_selesai >= M.hariIni() ? 'bg-secondary-fixed/30' : ''}"><td class="td"><div class="flex items-center gap-2">${UI.avatar(r.nama_dokter, '!w-8 !h-8 text-label-md')}<div><div class="font-label-lg">${esc(r.nama_dokter)}</div>${r.spesialisasi ? `<div class="text-label-sm text-on-surface-variant">${esc(r.spesialisasi)}</div>` : ''}</div></div></td>
          <td class="td whitespace-nowrap">${esc(M.tgl(r.tgl_mulai))}${r.tgl_selesai !== r.tgl_mulai ? ' – ' + esc(M.tgl(r.tgl_selesai)) : ''}</td><td class="td">${r.jenis === 'Cuti' ? '<span class="pill bg-secondary-fixed text-on-secondary-fixed-variant">Cuti</span>' : '<span class="pill bg-primary-fixed text-on-primary-fixed-variant">Info praktik</span>'}${r.version > 1 ? ' <span class="pill bg-surface-container text-on-surface-variant">Revisi</span>' : ''}</td>
          <td class="td hidden md:table-cell text-on-surface-variant">${esc(r.keterangan || (r.pengganti ? 'Pengganti: ' + r.pengganti : ''))}</td><td class="td hidden md:table-cell text-label-sm text-on-surface-variant">${esc(M.relatif(r.diperbarui))}</td>${can('cuti.write') ? `<td class="td text-right"><button class="btn-ghost btn-sm" data-batal="${esc(r.id)}" aria-label="Batalkan ${esc(r.nama_dokter)}">${ic('delete', 'text-[18px]')}</button></td>` : ''}</tr>`).join('')}</tbody></table></div>`
          : `<div class="card">${UI.kosong('event_available', 'Tidak ada data', `Belum ada cuti atau info praktik pada ${M.bulanNama(st.bulan)}.`)}</div>`;
        $$('[data-batal]', el).forEach((b) => { b.onclick = async () => { const r = rows.find((x) => x.id === b.dataset.batal); if (!(await UI.konfirmasi(`Batalkan <strong>${esc(r.nama_dokter)}</strong> (${esc(M.tgl(r.tgl_mulai))}${r.tgl_selesai !== r.tgl_mulai ? ' – ' + esc(M.tgl(r.tgl_selesai)) : ''})?<br><span class="text-on-surface-variant">Data tidak dihapus, hanya ditandai batal dan tercatat di audit.</span>`, { ok: 'Batalkan', bahaya: true }))) return; const res = await Api.call('cuti.batal', { id: r.id }); if (UI.hasil(res)) { d.rows = d.rows.filter((x) => x.id !== r.id); gambar(); Api.setelahTulis(); } }; });
      };
      const muat = () => { if (off) off(); off = H.muat(ctx, { target: $('#cu-isi'), action: 'cuti.list', data: { bulan: st.bulan }, scopes: ['cuti'], skeleton: UI.skeleton(5, 'h-14'), render: (data) => { st.data = data; gambar(); } }); };
      kerangka(); muat(); return () => { if (off) off(); };
    }
  };

  // ekspor ke bagian lain file
  M._jadwal = { senin, PDFJS_URL, PDFJS_WORKER, P };
})();
