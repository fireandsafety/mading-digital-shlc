/* parsers.js — Pembaca teks jadwal (berjalan di peramban, diuji di Node).
   1) parseCutiWA(teks, opsi)      : daftar cuti/info praktik dari pesan WhatsApp → baris terstruktur + baris yang gagal dibaca.
   2) parseOnCallPages(halaman)    : tabel jadwal on-call dari hasil baca PDF (posisi teks pdf.js) → baris per tanggal/spesialisasi/slot.
   3) validasiOnCall / validasiCuti: aturan yang sama dengan server (umpan balik instan; server tetap otoritatif). */
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else { root.M = root.M || {}; root.M.Parsers = factory(); }
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';

  // ------------------------------------------------------------------ tanggal
  const BULAN = { januari: 1, jan: 1, februari: 2, feb: 2, pebruari: 2, maret: 3, mar: 3, april: 4, apr: 4, mei: 5, juni: 6, jun: 6, juli: 7, jul: 7, agustus: 8, agu: 8, agt: 8, agust: 8, ags: 8,
    september: 9, sep: 9, sept: 9, oktober: 10, okt: 10, november: 11, nov: 11, nop: 11, desember: 12, des: 12 };
  const p2 = (n) => String(n).padStart(2, '0');
  const hariDalamBulan = (y, m) => new Date(Date.UTC(y, m, 0)).getUTCDate();
  const iso = (y, m, d) => y + '-' + p2(m) + '-' + p2(d);
  const tglOk = (s) => /^\d{4}-\d{2}-\d{2}$/.test(String(s || '')) && !isNaN(new Date(s + 'T00:00:00Z').getTime()) && new Date(s + 'T00:00:00Z').toISOString().slice(0, 10) === s;

  /** Tahun paling masuk akal untuk sebuah bulan, relatif terhadap tanggal acuan (mis. "Januari" di bulan Desember → tahun depan). */
  function tahunUntuk(bulan, acuan) {
    const ay = acuan.y, am = acuan.m; let best = ay, bd = 1e9;
    [ay - 1, ay, ay + 1].forEach((y) => { const d = Math.abs((y * 12 + bulan) - (ay * 12 + am)); if (d < bd) { bd = d; best = y; } });
    return best;
  }

  /** "9-13, 16-20, 23-27, 30 November" → [{mulai,selesai}] ; galat → {galat} */
  function bacaTanggal(spec, bulanBagian, acuan) {
    let s = String(spec || '').toLowerCase().replace(/[–—]/g, '-').replace(/\b(s\/d|s\.d\.?|sd|sampai|hingga|till|to)\b/g, '-').replace(/\b(dan|&)\b|[;&]/g, ',').replace(/\s+/g, ' ').trim();
    if (!s) return { galat: 'tanggal kosong' };
    const seg = s.split(',').map((x) => x.trim()).filter(Boolean), re = /^(\d{1,2})(?:\s*([a-z]+))?(?:\s+(\d{4}))?(?:\s*-\s*(\d{1,2})(?:\s*([a-z]+))?(?:\s+(\d{4}))?)?$/;
    const urai = [];
    for (const x of seg) { const m = re.exec(x); if (!m) return { galat: 'format tanggal "' + x + '" tidak dikenali' }; urai.push({ d1: +m[1], m1: m[2], y1: m[3] && +m[3], d2: m[4] && +m[4], m2: m[5], y2: m[6] && +m[6] }); }
    const bln = (t) => { if (!t) return 0; const v = BULAN[t]; return v || -1; };
    // bulan yang belum disebut mengikuti bulan pada segmen berikutnya; terakhir → bulan bagian (heading)
    let berikut = bulanBagian ? { m: bulanBagian.m, y: bulanBagian.y } : null;
    for (let i = urai.length - 1; i >= 0; i--) {
      const u = urai[i], a = bln(u.m1), b = bln(u.m2);
      if (a === -1 || b === -1) return { galat: 'nama bulan tidak dikenal ("' + (a === -1 ? u.m1 : u.m2) + '")' };
      u.mm2 = b || a || (berikut && berikut.m) || 0; u.yy2 = u.y2 || u.y1 || (!u.m1 && !u.m2 && berikut && berikut.y) || 0;
      if (u.d2) { u.mm1 = a || (u.mm2 ? (u.d1 <= u.d2 ? u.mm2 : (u.mm2 === 1 ? 12 : u.mm2 - 1)) : 0); }
      else u.mm1 = a || u.mm2;
      u.yy1 = u.y1 || 0;
      if (!u.mm1 || !u.mm2) return { galat: 'bulan tidak disebutkan' };
      if (u.m1 || u.m2) berikut = { m: u.mm2, y: u.y2 || u.y1 || 0 };
    }
    const out = [];
    for (const u of urai) {
      const m1 = u.mm1, m2 = u.mm2; let y1 = u.yy1 || u.yy2 || tahunUntuk(m1, acuan);
      let y2 = u.yy2 || y1; if (!u.yy1 && !u.yy2 && m2 < m1) y2 = y1 + 1; if (!u.yy2 && u.yy1) y2 = m2 < m1 ? y1 + 1 : y1; if (!u.yy1 && u.yy2 && m1 > m2) y1 = y2 - 1;
      const d2 = u.d2 || u.d1;
      if (u.d1 < 1 || u.d1 > hariDalamBulan(y1, m1) || d2 < 1 || d2 > hariDalamBulan(y2, m2)) return { galat: 'tanggal ' + u.d1 + (u.d2 ? '-' + u.d2 : '') + ' di luar rentang bulan' };
      const a = iso(y1, m1, u.d1), b = iso(y2, m2, d2); if (b < a) return { galat: 'tanggal selesai sebelum mulai' };
      out.push({ mulai: a, selesai: b });
    }
    return { rentang: out };
  }

  // ------------------------------------------------------------------ WhatsApp cuti
  const SAPA = /^(selamat|terima kasih|halo|hai|berikut|mohon|info dokter|informasi|dear|salam|assalam|pagi|siang|sore|malam)\b/i;
  const POLA_PAREN_TGL = /\(\s*(\d{1,2}[^()]*)\)\s*$/;

  function namaDanSpes(n) { n = n.replace(/[\s,;:]+$/, '').replace(/^[\s,;:]+/, ''); const i = n.indexOf(','); return { nama: n, spesialisasi: i > 0 ? n.slice(i + 1).trim() : '' }; }

  function parseCutiWA(teks, opsi) {
    opsi = opsi || {}; const now = opsi.acuan ? new Date(opsi.acuan + 'T00:00:00Z') : new Date(Date.now() + 7 * 3600e3);
    const acuan = { y: now.getUTCFullYear(), m: now.getUTCMonth() + 1 };
    const rows = [], gagal = [], peringatan = [];
    let bagian = null, mode = 'cuti';
    const lines = String(teks || '').replace(/\r/g, '').split('\n');
    lines.forEach((raw, idx) => {
      const ln = idx + 1; let t = raw.replace(/[*_~`]/g, '').replace(/\u00a0/g, ' ').trim(); if (!t) return;
      // judul bagian: nama bulan (opsional tahun) atau "Info lain"
      const h = /^(?:bulan\s+)?([a-z]+)(?:\s+(\d{4}))?\s*:?$/i.exec(t);
      if (h && BULAN[h[1].toLowerCase()] && t.length < 24) { bagian = { m: BULAN[h[1].toLowerCase()], y: h[2] ? +h[2] : 0 }; mode = 'cuti'; return; }
      if (/^info\s+(lain|tambahan|praktek|praktik)/i.test(t) || /^(lain-lain|catatan)\s*:?$/i.test(t)) { mode = 'info'; return; }
      const bullet = /^\s*(?:[-•·●▪‣◦]|\d+[.)])\s+/.test(t); t = t.replace(/^\s*(?:[-•·●▪‣◦]|\d+[.)])\s+/, '').trim();
      if (!bullet && (SAPA.test(t) || t.length < 4)) return;
      if (!bullet && !/\d/.test(t)) return;
      // 1) "Nama, Sp… (tanggal)"
      const pm = POLA_PAREN_TGL.exec(t);
      if (pm && mode !== 'info' || (pm && !/\b(tgl|tanggal)\b/i.test(t))) {
        const nm = namaDanSpes(t.slice(0, pm.index));
        if (!nm.nama) { gagal.push({ baris: ln, teks: raw.trim(), alasan: 'Nama dokter kosong.' }); return; }
        const r = bacaTanggal(pm[1], bagian, acuan);
        if (r.galat) { gagal.push({ baris: ln, teks: raw.trim(), alasan: 'Tanggal tidak terbaca: ' + r.galat + '.' }); return; }
        if (!bagian && !/[a-z]{3}/i.test(pm[1])) { gagal.push({ baris: ln, teks: raw.trim(), alasan: 'Bulan tidak diketahui (tidak ada judul bulan di atasnya).' }); return; }
        r.rentang.forEach((x) => rows.push({ nama_dokter: nm.nama, spesialisasi: nm.spesialisasi, jenis: 'Cuti', tgl_mulai: x.mulai, tgl_selesai: x.selesai, keterangan: '', pengganti: '', _baris: ln }));
        return;
      }
      // 2) "dr. X, SpY, tgl 26 November, praktek jam …"
      const im = /^(.*?)[,\s]+(?:tgl\.?|tanggal)\s+(\d{1,2}(?:\s*(?:-|s\/d|sd|sampai)\s*\d{1,2})?(?:\s+[A-Za-z]+)?(?:\s+\d{4})?)\s*[,;:]?\s*(.*)$/i.exec(t);
      if (im) {
        const nm = namaDanSpes(im[1]), r = bacaTanggal(im[2], bagian, acuan);
        if (!nm.nama) { gagal.push({ baris: ln, teks: raw.trim(), alasan: 'Nama dokter kosong.' }); return; }
        if (r.galat) { gagal.push({ baris: ln, teks: raw.trim(), alasan: 'Tanggal tidak terbaca: ' + r.galat + '.' }); return; }
        r.rentang.forEach((x) => rows.push({ nama_dokter: nm.nama, spesialisasi: nm.spesialisasi, jenis: 'Info Praktik', tgl_mulai: x.mulai, tgl_selesai: x.selesai, keterangan: (im[3] || '').replace(/\s+/g, ' ').trim(), pengganti: '', _baris: ln }));
        return;
      }
      if (bullet) gagal.push({ baris: ln, teks: raw.trim(), alasan: 'Format baris tidak dikenali (butuh "Nama, Sp… (tanggal)").' });
    });
    if (!rows.length && !gagal.length) peringatan.push('Tidak ada baris cuti yang ditemukan. Pastikan setiap dokter di baris sendiri, mis. "- dr. Andi, SpA (9-13 November)".');
    return { rows, gagal, peringatan, ringkas: { cuti: rows.filter((r) => r.jenis === 'Cuti').length, info: rows.filter((r) => r.jenis === 'Info Praktik').length, gagal: gagal.length } };
  }

  // ------------------------------------------------------------------ PDF on-call
  /**
   * halaman: [{ lebar, items:[{s,x,y,w}] }]  — x,y,w dari pdf.js (y: dari bawah). Tiap sel tabel biasanya satu item; sel rata-tengah.
   * Mengembalikan { bulan, spesialisasi[], rows[], peringatan[], ringkas }.
   */
  const REHAB = 'Rehab Medik', NAMA_HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  /* Sebagian PDF menyimpan teks per KATA ("Oncall" | "1", "TBO" | "(Hendra)", "Bedah" | "Anak"). Satukan potongan
     yang sebaris dan hanya berjarak satu spasi; batas antarsel tabel selalu lebih lebar dari itu. */
  function satukanKata(its) {
    const urut = its.slice().sort((a, b) => b.y - a.y || a.x - b.x), baris = [];
    urut.forEach((i) => { const b = baris[baris.length - 1]; if (b && Math.abs(b[0].y - i.y) < 1.5) b.push(i); else baris.push([i]); });
    const hasil = [];
    baris.forEach((b) => {
      let k = null;
      b.sort((a, c) => a.x - c.x).forEach((i) => {
        const jarak = k ? i.x - (k.x + k.w) : 99;
        if (jarak > -2 && jarak < 4.5) { k.s += (jarak < 0.8 ? '' : ' ') + i.s; k.w = i.x + i.w - k.x; }
        else { k = { s: i.s, x: i.x, y: i.y, w: i.w }; hasil.push(k); }
      });
    });
    return hasil;
  }

  function parseOnCallPages(halaman, opsi) {
    opsi = opsi || {}; const peringatan = [], rows = [], urut = [], xs = [], rehab = {}; let bulan = opsi.bulan || '';
    const pusat = (i) => i.x + i.w / 2;
    function bacaRehab(its, pi) {   // judul "Jadwal Oncall Rehab Medik" -> baris Hari | Nama Dokter di bawahnya
      const jd = its.find((i) => /rehab/i.test(i.s) && /on\s*call|jadwal/i.test(i.s)); if (!jd) return;
      const peta = { senin: 1, selasa: 2, rabu: 3, kamis: 4, jumat: 5, "jum'at": 5, sabtu: 6, minggu: 0, ahad: 0 };
      its.filter((i) => peta[i.s.toLowerCase()] !== undefined && i.y < jd.y - 2).forEach((h) => {
        const nm = its.filter((i) => i !== h && Math.abs(i.y - h.y) < 6 && i.x > h.x + h.w && !/^nama\s+dokter$/i.test(i.s)).sort((a, b) => a.x - b.x).map((i) => i.s).join(' ').replace(/\s+/g, ' ').trim();
        if (!nm) return;
        const d = peta[h.s.toLowerCase()];
        if (rehab[d] && rehab[d] !== nm) peringatan.push('Rehab Medik ' + NAMA_HARI[d] + ': halaman ' + (pi + 1) + ' berbeda dari halaman sebelumnya ("' + rehab[d] + '" vs "' + nm + '") — dipakai yang pertama.');
        else if (!rehab[d]) rehab[d] = nm;
      });
    }
    halaman.forEach((pg, pi) => {
      const its = satukanKata((pg.items || []).map((i) => ({ s: String(i.s || '').replace(/\s+/g, ' ').trim(), x: i.x, y: i.y, w: i.w })).filter((i) => i.s && (!pg.lebar || i.x < pg.lebar)));
      // bulan & tahun dari judul
      if (!bulan) { const jt = its.map((i) => i.s).join(' '); const m = /bulan\s+([A-Za-z]+)\s+(\d{4})/i.exec(jt); if (m && BULAN[m[1].toLowerCase()]) bulan = m[2] + '-' + p2(BULAN[m[1].toLowerCase()]); }
      // jangkar baris: angka tanggal di kolom paling kiri
      const minX = Math.min.apply(null, its.map((i) => i.x)), kiri = its.filter((i) => /^\d{1,2}$/.test(i.s) && i.x < minX + 40 && pusat(i) < minX + 40);
      kiri.sort((a, b) => b.y - a.y);
      const jangkar = []; kiri.forEach((k) => { const a = jangkar[jangkar.length - 1];
        // tanggal harus menaik dan menyambung: angka lain di bawah tabel (mis. "Bekasi, 31 Desember") diabaikan
        if (+k.s >= 1 && +k.s <= 31 && (!a || (+k.s > +a.s && (+k.s === +a.s + 1 || a.y - k.y < 30)))) jangkar.push(k); });
      if (!jangkar.length) { peringatan.push('Halaman ' + (pi + 1) + ': tabel tanggal tidak ditemukan.'); return; }
      const yAtas = jangkar[0].y, yBawah = jangkar[jangkar.length - 1].y;
      const tinggi = jangkar.length > 1 ? (yAtas - yBawah) / (jangkar.length - 1) : 10;
      // sub-header "Oncall 1/2/(kosong)"
      const sub = its.filter((i) => /^oncall\s*([12])?$/i.test(i.s) && i.y > yAtas + 4).map((i) => ({ x: pusat(i), y: i.y, slot: (/([12])$/.exec(i.s) || [0, '1'])[1] })).sort((a, b) => a.x - b.x);
      if (!sub.length) { peringatan.push('Halaman ' + (pi + 1) + ': judul kolom "Oncall" tidak ditemukan.'); return; }
      const ySub = Math.max.apply(null, sub.map((s) => s.y));
      // header spesialisasi: item di atas baris sub-header (bukan judul/Tgl/Hari)
      const grp = its.filter((i) => i.y > yAtas + 4 && !/^oncall/i.test(i.s) && !/^(tgl|hari)$/i.test(i.s) && !/jadwal|bulan|shlc|^no\.?$/i.test(i.s) && i.y < ySub + 25 && pusat(i) > minX + 60)
        .map((i) => ({ nama: i.s, x: pusat(i), y: i.y })).sort((a, b) => b.y - a.y || a.x - b.x);
      // sel header yang terbagi dua baris atau lebih (mis. "Penyakit Dalam-" / "Gastroenterologi" / "& Hepatologi") digabung UTUH, atas ke bawah
      const gabung = [];
      grp.forEach((g) => { const h = gabung.find((q) => Math.abs(q.x - g.x) < 8 && q.yAkhir - g.y > 0 && q.yAkhir - g.y < 16); if (h) { h.nama += (/[-\u2013]$/.test(h.nama) ? '' : ' ') + g.nama; h.yAkhir = g.y; } else gabung.push({ nama: g.nama, x: g.x, y: g.y, yAkhir: g.y }); });
      grp.length = 0; gabung.sort((a, b) => a.x - b.x).forEach((g) => grp.push({ nama: g.nama.replace(/\s+/g, ' ').trim(), x: g.x, y: g.y }));
      if (!grp.length) { peringatan.push('Halaman ' + (pi + 1) + ': nama spesialisasi tidak ditemukan.'); return; }
      // sambungkan potongan nama yang terpisah pada baris yang sama (mis. "Bedah" + "Anak")
      const kolom = sub.map((s) => { let best = null, bd = 1e9; grp.forEach((g) => { const d = Math.abs(g.x - s.x); if (d < bd) { bd = d; best = g; } }); return { x: s.x, slot: s.slot, spes: best.nama }; });
      grp.forEach((g) => { if (!urut.includes(g.nama)) urut.push(g.nama); });
      if (grp.some((x) => /^[\d\s]+$|^oncall/i.test(x.nama))) { peringatan.push('Halaman ' + (pi + 1) + ': judul kolom tidak terbaca benar (format PDF tidak dikenali). Halaman ini dilewati — laporkan ke Admin.'); return; }
      const perSpes = {}; kolom.forEach((k) => { perSpes[k.spes] = (perSpes[k.spes] || 0) + 1; });
      Object.keys(perSpes).forEach((n) => { if (perSpes[n] > 2) peringatan.push('Halaman ' + (pi + 1) + ': "' + n + '" terbaca punya ' + perSpes[n] + ' kolom on-call — periksa hasilnya.'); });
      const lebarKol = sub.length > 1 ? Math.min.apply(null, sub.slice(1).map((s, i) => s.x - sub[i].x).filter((d) => d > 5)) : 40, toleransi = Math.max(14, lebarKol * 0.6);
      jangkar.forEach((j) => {
        const tgl = +j.s, baris = its.filter((i) => Math.abs(i.y - j.y) < Math.max(3.2, tinggi * 0.45) && i !== j && pusat(i) > minX + 40).sort((a, b) => a.x - b.x);
        if (bulan) { const maks = hariDalamBulan(+bulan.slice(0, 4), +bulan.slice(5, 7)); if (tgl > maks) { peringatan.push('Tanggal ' + tgl + ' melebihi jumlah hari bulan ' + bulan + ' — dilewati.'); return; } }
        baris.forEach((c) => {
          if (/^(senin|selasa|rabu|kamis|jumat|jum'at|sabtu|minggu|ahad)$/i.test(c.s)) return;
          let best = null, bd = 1e9; kolom.forEach((k) => { const d = Math.abs(k.x - pusat(c)); if (d < bd) { bd = d; best = k; } });
          if (!best || bd > toleransi) { peringatan.push('Tanggal ' + tgl + ': "' + c.s + '" tidak sejajar dengan kolom mana pun.'); return; }
          if (/^[x×✕-]$/i.test(c.s)) { xs.push({ tanggal: bulan ? bulan + '-' + p2(tgl) : '', tgl, spesialisasi: best.spes, slot: best.slot, _hal: pi + 1 }); return; }
          rows.push({ tanggal: bulan ? bulan + '-' + p2(tgl) : '', spesialisasi: best.spes, slot: best.slot, dokter: c.s, _hal: pi + 1 });
        });
      });
      bacaRehab(its, pi);
    });
    // tanda X = ikut dokter yang bertugas pada hari sebelumnya (spesialisasi & slot yang sama)
    let jmlLanjut = 0;
    if (xs.length) {
      const seri = {}, kunci = (sp, sl) => norm(sp) + '|' + sl;
      rows.forEach((r) => { (seri[kunci(r.spesialisasi, r.slot)] = seri[kunci(r.spesialisasi, r.slot)] || []).push({ tgl: +r.tanggal.slice(8, 10), dokter: r.dokter }); });
      xs.forEach((x) => { (seri[kunci(x.spesialisasi, x.slot)] = seri[kunci(x.spesialisasi, x.slot)] || []).push({ tgl: x.tgl, x }); });
      Object.keys(seri).forEach((k) => {
        let prev = (opsi.sebelumnya && opsi.sebelumnya[k]) || '';
        seri[k].sort((a, b) => a.tgl - b.tgl).forEach((e) => {
          if (!e.x) { prev = e.dokter; return; }
          if (prev) { rows.push({ tanggal: e.x.tanggal, spesialisasi: e.x.spesialisasi, slot: e.x.slot, dokter: prev, lanjut: true, _hal: e.x._hal }); jmlLanjut++; }
          else peringatan.push('Tanggal ' + e.tgl + ' ' + e.x.spesialisasi + ' slot ' + e.x.slot + ': tanda X tanpa hari sebelumnya di dokumen (jadwal bulan lalu belum ada) — dilewati.');
        });
      });
    }
    // Rehab Medik: jadwal per hari dalam sepekan -> satu baris per tanggal sepanjang bulan
    let jmlRehab = 0;
    if (Object.keys(rehab).length && bulan) {
      const y = +bulan.slice(0, 4), m = +bulan.slice(5, 7), maks = hariDalamBulan(y, m);
      for (let t = 1; t <= maks; t++) { const nm = rehab[new Date(Date.UTC(y, m - 1, t)).getUTCDay()]; if (nm) { rows.push({ tanggal: bulan + '-' + p2(t), spesialisasi: REHAB, slot: '1', dokter: nm, _hal: 0 }); jmlRehab++; } }
      if (!urut.includes(REHAB)) urut.push(REHAB);
      const hilang = [0, 1, 2, 3, 4, 5, 6].filter((d) => !rehab[d]); if (hilang.length) peringatan.push('Rehab Medik: hari ' + hilang.map((d) => NAMA_HARI[d]).join(', ') + ' tidak terbaca — periksa hasilnya.');
    } else if (Object.keys(rehab).length) peringatan.push('Rehab Medik terbaca tetapi bulan dokumen tidak terdeteksi — pilih bulan secara manual lalu unggah ulang.');
    // dua dokter yang sama pada tanggal+spesialisasi dilaporkan oleh validasi; di sini hanya merapikan urutan
    rows.sort((a, b) => (a.tanggal < b.tanggal ? -1 : a.tanggal > b.tanggal ? 1 : urut.indexOf(a.spesialisasi) - urut.indexOf(b.spesialisasi) || (a.slot < b.slot ? -1 : 1)));
    if (!bulan) peringatan.push('Bulan/tahun tidak terdeteksi dari judul dokumen — pilih bulan secara manual.');
    return { bulan, spesialisasi: urut, rows, peringatan, ringkas: { baris: rows.length, spesialisasi: urut.length, lanjut: jmlLanjut, rehab: jmlRehab } };
  }

  // ------------------------------------------------------------------ validasi (sama dengan server)
  const JAM = /^([01]\d|2[0-3]):[0-5]\d$/;
  const norm = (s) => String(s == null ? '' : s).trim().toLowerCase().replace(/\s+/g, ' ');
  function aliasKey(nama) {
    let s = String(nama || ''); const m = s.match(/\(([^)]+)\)/); if (m && /^\s*tbo\b/i.test(s)) s = m[1];
    s = s.replace(/\([^)]*\)/g, ' ').split(',')[0].toLowerCase();
    s = s.replace(/\b(dr|drg|dra|prof|bu|ibu|pak|bapak|mr|mrs|ns)\b\.?/g, ' ').replace(/\bsp\.?\s*[a-z\-]+(\(k\))?/g, ' ').replace(/[^a-z0-9\s]/g, ' ');
    return s.replace(/\s+/g, ' ').trim();
  }
  function validasiOnCall(rows, dikenal) {
    const errors = [], warnings = [], seen = {}, per = {};
    rows.forEach((r, i) => {
      const no = 'Baris ' + (i + 1) + ': ';
      if (!tglOk(r.tanggal)) errors.push({ baris: i, pesan: no + 'tanggal tidak valid.' });
      if (!r.spesialisasi) errors.push({ baris: i, pesan: no + 'spesialisasi kosong.' });
      if (r.slot !== '1' && r.slot !== '2') errors.push({ baris: i, pesan: no + 'slot harus 1 atau 2.' });
      if (r.jam_mulai && !JAM.test(r.jam_mulai)) errors.push({ baris: i, pesan: no + 'jam mulai harus HH:mm.' });
      if (r.jam_selesai && !JAM.test(r.jam_selesai)) errors.push({ baris: i, pesan: no + 'jam selesai harus HH:mm.' });
      if (!r.dokter || /^x$/i.test(String(r.dokter).trim())) return;
      const k = r.tanggal + '|' + norm(r.spesialisasi) + '|' + r.slot;
      if (seen[k] !== undefined) errors.push({ baris: i, pesan: no + 'duplikat dengan baris ' + (seen[k] + 1) + ' (' + r.tanggal + ' ' + r.spesialisasi + ' slot ' + r.slot + ').' });
      seen[k] = i;
      const hs = r.tanggal + '|' + norm(r.spesialisasi), dk = aliasKey(r.dokter);
      (per[hs] = per[hs] || []).push({ dk, i });
      if (dikenal && dk && !dikenal[dk]) warnings.push({ baris: i, pesan: no + '"' + r.dokter + '" belum ada di direktori dokter.' });
    });
    Object.keys(per).forEach((hs) => { const l = per[hs]; if (l.length === 2 && l[0].dk && l[0].dk === l[1].dk) errors.push({ baris: l[1].i, pesan: 'Baris ' + (l[1].i + 1) + ': dokter yang sama bertugas di dua slot pada ' + hs.replace('|', ' ') + '.' }); });
    return { errors, warnings };
  }
  function validasiCuti(rows) {
    const errors = [], seen = {};
    rows.forEach((r, i) => {
      const no = 'Baris ' + (i + 1) + ': ';
      if (!String(r.nama_dokter || '').trim()) errors.push({ baris: i, pesan: no + 'nama dokter kosong.' });
      if (!tglOk(r.tgl_mulai) || !tglOk(r.tgl_selesai)) errors.push({ baris: i, pesan: no + 'tanggal tidak valid.' });
      else if (r.tgl_selesai < r.tgl_mulai) errors.push({ baris: i, pesan: no + 'tanggal selesai sebelum tanggal mulai.' });
      const k = aliasKey(r.nama_dokter) + '|' + (r.jenis || 'Cuti') + '|' + r.tgl_mulai + '|' + r.tgl_selesai;
      if (seen[k] !== undefined) errors.push({ baris: i, pesan: no + 'duplikat dengan baris ' + (seen[k] + 1) + '.' }); seen[k] = i;
    });
    return { errors };
  }

  return { parseCutiWA, parseOnCallPages, validasiOnCall, validasiCuti, bacaTanggal, aliasKey, tglOk, BULAN };
});
