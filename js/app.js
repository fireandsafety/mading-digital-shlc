/* app.js — pendaftaran rute & start aplikasi. */
(function () {
  'use strict';
  const M = window.M, R = M.Router;
  R.daftar('/dashboard', 'dashboard');
  R.daftar('/menu', 'menu');
  R.daftar('/cari', 'cari', { nav: 'dashboard' });
  R.daftar('/notifikasi', 'notifikasi');
  R.daftar('/jadwal-on-call', 'oncall', { nav: 'jadwal-on-call' });
  R.daftar('/jadwal-on-call/input', 'oncallInput', { perm: ['oncall.write'], nav: 'jadwal-on-call' });
  R.daftar('/jadwal-cuti', 'cuti', { nav: 'jadwal-cuti' });
  R.daftar('/jadwal-cuti/input', 'cutiInput', { perm: ['cuti.write'], nav: 'jadwal-cuti' });
  R.daftar('/dokter', 'dokter', { perm: ['doctors.manage'], nav: 'pengaturan' });
  R.daftar('/tv', 'tv', { nav: 'dashboard' });
  R.daftar('/meeting', 'meeting');
  R.daftar('/memo', 'memo');
  R.daftar('/pengumuman', 'pengumuman');
  R.daftar('/kalender', 'kalender');
  R.daftar('/sop', 'sop');
  R.daftar('/direktori', 'direktori');
  R.daftar('/konten/baru', 'kontenForm', { nav: 'memo' });
  R.daftar('/konten/:id', 'kontenDetail', { nav: 'memo' });
  R.daftar('/konten/:id/ubah', 'kontenForm', { nav: 'memo' });
  R.daftar('/monitoring-pic', 'pic', { perm: ['pic.view'], nav: 'monitoring-pic' });
  R.daftar('/laporan', 'laporan', { perm: ['laporan.view'] });
  R.daftar('/audit', 'audit', { perm: ['laporan.view'], nav: 'laporan' });
  R.daftar('/pengguna', 'pengguna', { perm: ['users.manage'] });
  R.daftar('/pengaturan', 'pengaturan', { perm: ['settings.manage'] });
  if ('serviceWorker' in navigator && location.protocol === 'https:') { /* PWA: Fase 3 */ }
  M.App.mulai();
  const sp = document.getElementById('boot-splash'); if (sp && !M.S.token) setTimeout(() => sp.remove(), 0);
})();
