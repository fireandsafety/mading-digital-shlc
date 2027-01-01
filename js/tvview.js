/* tvview.js — Tampilan layar TV on-call (mengikuti desain Stitch): header + jam, strip KPI, kolom per divisi.
 * Dipakai oleh tv.html (tanpa login, token) dan rute #/tv di aplikasi (Mode TV Kiosk, memakai sesi).
 * API: TVView.mount(root) -> { render(data), jam(info), pesan(judul, kecil), tutup() } */
(function () {
  'use strict';
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const HARI = ['Minggu', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'], BLN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const wib = () => new Date(Date.now() + 7 * 3600e3), p2 = (n) => String(n).padStart(2, '0');

  const CSS = `
.tvv{--u:1vh;position:relative;width:100%;height:100%;display:flex;flex-direction:column;overflow:hidden;color:#fff;font-family:'Plus Jakarta Sans',system-ui,'Segoe UI',Roboto,sans-serif;background:radial-gradient(1200px 700px at 80% -10%,#1b3a9e 0%,#0a1e5e 55%,#061547 100%);cursor:none}
.tvv *{box-sizing:border-box;margin:0;padding:0}
.tvv header{display:flex;align-items:center;gap:2vw;padding:1.4vh 2vw;border-bottom:2px solid rgba(255,194,62,.55);flex:0 0 auto}
.tvv .logo{background:#fff;border-radius:1.2vh;padding:.9vh 1.2vw;display:flex;align-items:center}.tvv .logo img{height:5vh;display:block}
.tvv .judul{flex:1;min-width:0}
.tvv .atas{display:flex;align-items:center;gap:1vw;font-size:max(1.5vh,12px);font-weight:800;letter-spacing:.08em;text-transform:uppercase;color:#ffc23e}
.tvv .unit{background:rgba(255,255,255,.12);border:1px solid rgba(255,255,255,.2);border-radius:99px;padding:.3vh 1vw;color:#dbe4ff;letter-spacing:.04em}
.tvv h1{font-size:max(2.9vh,20px);font-weight:800;letter-spacing:.015em;line-height:1.12;margin-top:.5vh;text-transform:uppercase}
.tvv .jam{text-align:right;line-height:1.05;flex:0 0 auto}
.tvv .jam .live{font-size:max(1.4vh,11px);font-weight:700;color:#c7d2ff;letter-spacing:.08em;text-transform:uppercase}
.tvv .jam b{display:block;font-size:max(5.4vh,36px);font-weight:800;color:#ffc23e;font-variant-numeric:tabular-nums;margin-top:.3vh}
.tvv .jam b small{font-size:.38em;color:#e0e7ff;margin-left:.3em}
.tvv .jam .tgl{font-size:max(1.7vh,13px);color:#e0e7ff;margin-top:.3vh}
.tvv .kpi{display:flex;gap:1vw;padding:1.3vh 2vw;flex:0 0 auto}
.tvv .k{flex:1;min-width:0;background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.14);border-radius:1.4vh;padding:1.1vh 1.1vw}
.tvv .k .l{font-size:max(1.3vh,11px);font-weight:800;color:#a9b8ee;letter-spacing:.08em;text-transform:uppercase}
.tvv .k .v{font-size:max(3.8vh,26px);font-weight:800;line-height:1.1;margin-top:.3vh;white-space:nowrap}.tvv .k .v small{font-size:.42em;font-weight:700;color:#c7d2ff;margin-left:.4em}
.tvv .k.merah{background:rgba(220,38,38,.22);border-color:rgba(248,113,113,.55)}.tvv .k.merah .l{color:#fecaca}
.tvv main{flex:1 1 auto;min-height:0;display:grid;gap:1.2vw;padding:.4vh 2vw 1.2vh;grid-template-columns:repeat(var(--kol,2),minmax(0,1fr))}
.tvv .kol{min-height:0;display:flex;flex-direction:column;overflow:hidden}
.tvv .kh{display:flex;justify-content:space-between;align-items:center;gap:1vw;margin-bottom:.8vh;font-size:max(1.7vh,13px);font-weight:800;letter-spacing:.05em;text-transform:uppercase;color:#ffc23e}
.tvv .kh i{font-style:normal;font-size:max(1.2vh,10px);color:#c7d2ff;background:rgba(255,255,255,.1);border-radius:99px;padding:.3vh .8vw;white-space:nowrap}
.tvv .daf{flex:1;min-height:0;display:flex;flex-direction:column;gap:calc(var(--u)*.55);overflow:hidden}
.tvv .sp{background:rgba(255,255,255,.07);border:1px solid rgba(255,255,255,.12);border-radius:calc(var(--u)*1.1);padding:calc(var(--u)*.7) calc(var(--u)*1.1)}
.tvv .sp .nm{font-size:calc(var(--u)*1.35);font-weight:800;color:#ffc23e;letter-spacing:.06em;text-transform:uppercase;margin-bottom:calc(var(--u)*.25)}
.tvv .d{display:flex;align-items:center;gap:.8vw;padding:calc(var(--u)*.22) 0;border-top:1px solid rgba(255,255,255,.1)}
.tvv .d:first-of-type{border-top:0}
.tvv .d.pg{border-left:calc(var(--u)*.35) solid #ffc23e;padding-left:.7vw;background:linear-gradient(90deg,rgba(255,194,62,.14),transparent)}
.tvv .d .no{flex:0 0 auto;width:calc(var(--u)*2.1);height:calc(var(--u)*2.1);border-radius:50%;background:#ffc23e;color:#0a1e5e;font-weight:800;font-size:calc(var(--u)*1.2);display:flex;align-items:center;justify-content:center}
.tvv .d .isi{flex:1;min-width:0}
.tvv .d .n{font-size:calc(var(--u)*2.15);font-weight:700;line-height:1.12;overflow-wrap:anywhere}
.tvv .d.cu .n{text-decoration:line-through;text-decoration-color:#f87171;color:#fecaca}
.tvv .d .s{font-size:calc(var(--u)*1.2);color:#c7d2ff;margin-top:calc(var(--u)*.1)}
.tvv .chip{flex:0 0 auto;font-size:calc(var(--u)*1.05);font-weight:800;border-radius:99px;padding:calc(var(--u)*.25) calc(var(--u)*.9);letter-spacing:.04em;text-transform:uppercase;white-space:nowrap}
.tvv .chip.ok{background:rgba(74,222,128,.18);color:#86efac}.tvv .chip.pg{background:#ffc23e;color:#0a1e5e}.tvv .chip.cu{background:#ef4444;color:#fff}
.tvv .kt{flex:0 0 auto;font-size:calc(var(--u)*1.25);color:#dbe4ff;white-space:nowrap;font-variant-numeric:tabular-nums}
.tvv footer{flex:0 0 auto;display:flex;justify-content:space-between;align-items:center;gap:2vw;padding:.9vh 2vw;background:rgba(0,0,0,.25);font-size:max(1.4vh,11px);color:#c7d2ff}
.tvv .per{display:none;background:#ffc23e;color:#0a1e5e;font-weight:800;padding:.9vh 2vw;font-size:max(1.8vh,14px);text-align:center;flex:0 0 auto}
.tvv .pesan{grid-column:1/-1;height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;gap:1.4vh;font-size:max(3.2vh,22px);font-weight:700}
.tvv .pesan small{font-size:max(2vh,15px);color:#c7d2ff;font-weight:500}
.tvv .den{display:inline-block;width:1.1vh;height:1.1vh;border-radius:50%;background:#4ade80;margin-right:.6vw}.tvv .den.mati{background:#f59e0b}
.tvv .tutup{position:absolute;top:1vh;right:1vw;z-index:5;cursor:pointer;opacity:0;transition:opacity .2s;background:rgba(0,0,0,.45);color:#fff;border:0;border-radius:99px;padding:.7vh 1.2vw;font:inherit;font-size:max(1.5vh,12px)}
.tvv:hover .tutup,.tvv .tutup:focus{opacity:1;cursor:pointer}.tvv:hover{cursor:default}
`;

  function pasangCss() { if (document.getElementById('tvv-css')) return; const s = document.createElement('style'); s.id = 'tvv-css'; s.textContent = CSS; document.head.appendChild(s); }

  function mount(root, opt) {
    opt = opt || {}; pasangCss();
    root.innerHTML = `<div class="tvv" id="tvv">
      ${opt.tombolTutup ? '<button type="button" class="tutup" id="tvv-tutup">Keluar dari mode TV (Esc)</button>' : ''}
      <header><div class="logo"><img src="${esc(opt.logo || 'img/logo-siloam.png')}" alt="Siloam"></div>
        <div class="judul"><div class="atas"><span id="tvv-rs">Siloam Hospitals Lippo Cikarang</span><span class="unit" id="tvv-unit" hidden></span></div><h1>Jadwal On-call Dokter Spesialis</h1></div>
        <div class="jam"><div class="live"><span class="den mati" id="tvv-den"></span>Live sync</div><b><span id="tvv-jam">--:--:--</span><small>WIB</small></b><div class="tgl" id="tvv-tgl">&nbsp;</div></div></header>
      <div class="per" id="tvv-per" role="alert">Data mungkin tidak terbarui — koneksi ke server terputus</div>
      <div class="kpi" id="tvv-kpi"></div>
      <main id="tvv-isi"><div class="pesan">Memuat jadwal…</div></main>
      <footer><span id="tvv-status">Menghubungkan…</span><span id="tvv-berlaku">Jadwal resmi Medical Affair</span><span>diperbarui otomatis setiap menit</span></footer></div>`;
    const $ = (id) => document.getElementById('tvv-' + id), box = document.getElementById('tvv');
    let fitTimer = 0;

    function fit() {   // kecilkan ukuran huruf sampai semua baris muat di kolom tanpa terpotong
      const kols = Array.from(box.querySelectorAll('.daf'));
      if (!kols.length) return;
      for (let u = 1.25; u >= 0.5; u -= 0.05) {
        box.style.setProperty('--u', u.toFixed(2) + 'vh');
        if (kols.every((d) => d.scrollHeight <= d.clientHeight + 1)) return;
      }
    }

    function baris(s, tampilKontak) {
      const pengg = !!s.pengganti, cuti = s.cuti && !pengg, nama = pengg ? (s.pengganti_nama || s.pengganti) : (s.dokter_nama || s.dokter);
      const asli = s.dokter_nama || s.dokter, jam = s.jam_mulai && s.jam_selesai ? `${s.jam_mulai.replace(':', '.')}–${s.jam_selesai.replace(':', '.')}` : '';
      const sub = pengg ? `Menggantikan ${asli}` : cuti ? 'Tercatat cuti — hubungi Medical Affair' : (jam ? 'Siaga ' + jam : '');
      const kt = tampilKontak ? (pengg ? s.kontak_pengganti : s.kontak) : '';
      return `<div class="d${pengg ? ' pg' : ''}${cuti ? ' cu' : ''}"><span class="no">${esc(s.slot)}</span><div class="isi"><div class="n">${esc(nama)}</div>${sub ? `<div class="s">${esc(sub)}</div>` : ''}</div>${kt ? `<span class="kt">${esc(kt)}</span>` : ''}<span class="chip ${pengg ? 'pg' : cuti ? 'cu' : 'ok'}">${pengg ? 'Pengganti' : cuti ? 'Cek cuti' : 'Siaga'}</span></div>`;
    }

    function render(d) {
      $('rs').textContent = d.namaRs || 'Siloam Hospitals Lippo Cikarang';
      const u = $('unit'); u.hidden = !d.unit; u.textContent = d.unit || '';
      const r = d.ringkas || {}, kpi = [
        `<div class="k"><div class="l">Spesialis on-call hari ini</div><div class="v">${esc(r.dokter || 0)}<small>Dokter siaga</small></div></div>`,
        `<div class="k"><div class="l">Dokter pengganti aktif</div><div class="v">${esc(r.pengganti || 0)}<small>Dokter menggantikan</small></div></div>`,
        `<div class="k"><div class="l">Dokter cuti hari ini</div><div class="v">${esc(r.cuti || 0)}<small>Tercatat cuti</small></div></div>`];
      if (d.hotline) kpi.push(`<div class="k merah"><div class="l">Hotline emergency cito IGD</div><div class="v">${esc(d.hotline)}</div></div>`);
      $('kpi').innerHTML = kpi.join('');
      if (d.tanggal) { const B = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'], pd = (t) => +t.slice(8) + ' ' + B[+t.slice(5, 7) - 1], n = new Date(Date.UTC(+d.tanggal.slice(0, 4), +d.tanggal.slice(5, 7) - 1, +d.tanggal.slice(8, 10) + 1)).toISOString().slice(0, 10); $('berlaku').textContent = 'Jadwal resmi Medical Affair · berlaku ' + pd(d.tanggal) + ' pukul 08.00 s/d ' + pd(n) + ' pukul 07.59'; }
      const div = (d.divisi && d.divisi.length) ? d.divisi : [{ nama: 'Jadwal On-call', daftar: d.daftar || [] }];
      if (!div.some((x) => x.daftar.length)) { $('isi').style.setProperty('--kol', 1); $('isi').innerHTML = `<div class="pesan">Belum ada jadwal on-call untuk hari ini<small>Hubungi Medical Affair bila jadwal seharusnya sudah tersedia.</small></div>`; return; }
      $('isi').style.setProperty('--kol', div.length);
      $('isi').innerHTML = div.map((x) => `<section class="kol" aria-label="${esc(x.nama)}"><div class="kh"><span>${esc(x.nama)}</span><i>${x.daftar.length} spesialis aktif</i></div><div class="daf">${x.daftar.map((g) => `<div class="sp"><div class="nm">${esc(g.spesialisasi)}</div>${g.slots.map((s) => baris(s, d.kontak)).join('')}</div>`).join('')}</div></section>`).join('');
      clearTimeout(fitTimer); fit(); fitTimer = setTimeout(fit, 400);   // ulang setelah font termuat
    }

    function jam(info) {
      info = info || {}; const d = wib();
      $('jam').textContent = `${p2(d.getUTCHours())}:${p2(d.getUTCMinutes())}:${p2(d.getUTCSeconds())}`;
      $('tgl').textContent = `${HARI[d.getUTCDay()]}, ${d.getUTCDate()} ${BLN[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
      const basi = info.terakhirOk && (Date.now() - info.terakhirOk) / 60000 > (info.basiMenit || 180);
      $('per').style.display = basi || (!info.terakhirOk && info.gagal > 2) ? 'block' : 'none';
      $('den').className = 'den' + (info.gagal ? ' mati' : '');
      $('status').textContent = info.terakhirOk ? 'Terakhir tersambung ' + p2(new Date(info.terakhirOk + 7 * 3600e3).getUTCHours()) + '.' + p2(new Date(info.terakhirOk + 7 * 3600e3).getUTCMinutes()) + ' WIB' : 'Menghubungkan…';
    }

    function pesan(judul, kecil) { $('isi').style.setProperty('--kol', 1); $('isi').innerHTML = `<div class="pesan">${esc(judul)}${kecil ? `<small>${esc(kecil)}</small>` : ''}</div>`; $('kpi').innerHTML = ''; }
    const onResize = () => fit(); addEventListener('resize', onResize);
    return { render, jam, pesan, box, tutup() { removeEventListener('resize', onResize); clearTimeout(fitTimer); } };
  }
  window.TVView = { mount };
})();
