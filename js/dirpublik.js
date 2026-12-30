/* dirpublik.js — Direktori dokter publik (tanpa login; tautan rahasia ?t=…; hanya-baca). Menyegarkan tiap 5 menit. */
(function () {
  'use strict';
  const API = (window.MADING_CONFIG || {}).API_URL, TOKEN = new URLSearchParams(location.search).get('t') || '';
  const $ = (id) => document.getElementById(id), esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const B = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'], tgl = (t) => (t ? +t.slice(8) + ' ' + B[+t.slice(5, 7) - 1] + ' ' + t.slice(0, 4) : '');
  const tel = (k) => { const n = String(k).replace(/[^\d+]/g, ''); return n.length >= 3 ? `<a href="tel:${esc(n)}">${esc(k)}</a>` : esc(k); };
  let ip = '', data = null;
  const pesan = (judul, isi) => { $('bar').hidden = true; $('isi').innerHTML = `<div class="pesan"><h2>${esc(judul)}</h2><p>${esc(isi)}</p></div>`; };
  async function panggil() {
    const kirim = () => fetch(API, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ action: 'dir.get', data: { token: TOKEN }, ip }), redirect: 'follow' }).then((r) => r.json());
    let j = await kirim();
    if (j && j.code === 'NETWORK') { try { const r = await fetch('https://api.ipify.org?format=json', { cache: 'no-store' }); ip = (await r.json()).ip || ''; } catch (e) { } j = await kirim(); }
    return j;
  }
  function gambar() {
    if (!data) return; const kata = $('q').value.trim().toLowerCase().split(/\s+/).filter(Boolean), sp = $('sp').value, oc = $('oc').checked;
    const rows = data.rows.filter((r) => (!sp || r.spesialisasi === sp) && (!oc || r.oncall.length) && kata.every((w) => (r.nama + ' ' + r.spesialisasi).toLowerCase().includes(w)));
    if (!data.rows.length) { $('isi').innerHTML = '<div class="pesan"><h2>Direktori belum diisi</h2><p>Data dokter belum dimasukkan oleh Admin.</p></div>'; return; }
    if (!rows.length) { $('isi').innerHTML = '<div class="pesan"><h2>Dokter tidak ditemukan</h2><p>Ubah kata kunci atau filter.</p></div>'; return; }
    const grup = {}; rows.forEach((r) => { (grup[r.spesialisasi] = grup[r.spesialisasi] || []).push(r); });
    $('isi').innerHTML = `<p class="sr" aria-live="polite">${rows.length} dokter</p>` + Object.keys(grup).sort().map((g) => `<h2>${esc(g)} (${grup[g].length})</h2><div class="grid">${grup[g].map((r) => `<div class="k"><b>${esc(r.nama)}</b><span class="sp">${esc(r.spesialisasi)}</span><div>${r.oncall.length ? `<span class="p on">On-call: ${esc(r.oncall.join(', '))}</span>` : ''}${r.cuti ? '<span class="p cu">Cuti hari ini</span>' : ''}</div>${r.kontak ? `<div>${tel(r.kontak)}</div>` : ''}</div>`).join('')}</div>`).join('');
  }
  async function segarkan() {
    if (!TOKEN) return pesan('Tautan tidak lengkap', 'Buka tautan lengkap dari Admin (Pengaturan Sistem → Direktori dokter publik).');
    if (!API) return pesan('Alamat API belum diatur', 'Isi API_URL di js/config.js');
    try {
      const j = await panggil();
      if (j.success) {
        data = j.data; $('rs').textContent = data.namaRs || 'Siloam Hospitals Lippo Cikarang'; $('bar').hidden = false;
        const sel = $('sp'), cur = sel.value; sel.innerHTML = '<option value="">Semua spesialisasi</option>' + data.spesialisasi.map((x) => `<option ${x === cur ? 'selected' : ''}>${esc(x)}</option>`).join('');
        $('kaki').textContent = `Status on-call mengikuti jadwal yang berlaku ${tgl(data.tanggalOnCall)} pukul 08.00 s/d 07.59 esok hari · diperbarui ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })}`; gambar();
      } else if (j.code === 'DIR_NONAKTIF') pesan('Direktori dinonaktifkan', j.message);
      else if (j.code === 'DIR_AUTH') pesan('Tautan tidak valid', j.message);
      else if (j.code === 'NETWORK') pesan('Akses hanya dari jaringan RS', j.message);
      else if (j.code === 'TERLALU_BANYAK') pesan('Coba lagi nanti', j.message);
      else if (!data) pesan('Tidak dapat memuat', j.message || 'Terjadi kesalahan.');
    } catch (e) { if (!data) pesan('Tidak dapat terhubung', 'Periksa koneksi internet Anda lalu muat ulang halaman.'); }
  }
  $('q').addEventListener('input', gambar); $('sp').addEventListener('change', gambar); $('oc').addEventListener('change', gambar);
  segarkan(); setInterval(segarkan, 300000); addEventListener('online', segarkan);
})();
