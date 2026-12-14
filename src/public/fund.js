/* fund.js — modul Fundraising (penghimpunan lapangan) untuk LAZDigital.
 *
 * Berdiri sendiri dari blast.js: keduanya berbagi styles.css dan pola yang
 * sama, tetapi memanggil API yang berbeda (/api/fund) dan tidak boleh saling
 * menyalakan boot masing-masing. Pembantu tampilan sengaja disalin seperlunya
 * ke sini, bukan dibagi lewat berkas ketiga, supaya tiap halaman bisa dibaca
 * utuh tanpa melompat-lompat berkas.
 */
'use strict';

// ============================================================ inti
const $ = (s, induk = document) => induk.querySelector(s);
const $$ = (s, induk = document) => Array.from(induk.querySelectorAll(s));
const H = (t) => String(t === undefined || t === null ? '' : t)
  .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const negara = { pengguna: null, izin: [], lihatSemua: false, akun: null, halaman: 'dasbor' };

function tokenLaz() { try { return localStorage.getItem('laz_token') || ''; } catch (_) { return ''; } }

async function rpc(tindakan, data = {}) {
  const res = await fetch('/api/fund', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'X-Laz-Token': tokenLaz() },
    body: JSON.stringify({ tindakan, data, token: tokenLaz() }),
  });
  let hasil;
  try { hasil = await res.json(); } catch (_) { throw new Error('Balasan server tidak dikenali'); }
  if (res.status === 401) { location.href = '/index.html'; throw new Error('Sesi berakhir'); }
  if (!hasil.ok) throw new Error(hasil.pesan || 'Terjadi kesalahan');
  return hasil;
}

const bisa = (izin) => negara.izin.includes(izin);

// ------------------------------------------------------------ format
const fmtAngka = (n) => Number(n || 0).toLocaleString('id-ID');
const rupiah = (n) => 'Rp ' + fmtAngka(Math.round(Number(n) || 0));
function fmtWaktu(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
}
const NAMA_BULAN = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
function fmtTanggal(tgl) {
  if (!tgl) return '—';
  const p = String(tgl).split('-');
  if (p.length !== 3) return String(tgl);
  return `${Number(p[2])} ${NAMA_BULAN[Number(p[1]) - 1] || p[1]} ${p[0]}`;
}
function tglHariIni() {
  const d = new Date(Date.now() + 7 * 3600 * 1000); // WIB
  return d.toISOString().slice(0, 10);
}

// ------------------------------------------------------------ toast & modal
function toast(pesan, jenis = 'info') {
  const t = $('#toast');
  t.textContent = pesan;
  t.className = 'toast show' + (jenis === 'galat' ? ' err' : '');
  clearTimeout(toast._jam);
  toast._jam = setTimeout(() => { t.className = 'toast'; }, 2800);
}
function modal(judul, isiHtml, saatBuka, kakiHtml) {
  $('#modalTitle').textContent = judul;
  $('#modalBody').innerHTML = isiHtml;
  $('#modalFoot').innerHTML = kakiHtml || '';
  $('#modalBg').classList.add('show');
  if (saatBuka) saatBuka($('#modalBody'));
  if (window.tandaiPerluEnhance) window.tandaiPerluEnhance();
  const fokus = $('#modalBody input, #modalBody textarea, #modalBody select');
  if (fokus) fokus.focus();
}
function tutupModal() {
  $('#modalBg').classList.remove('show');
  $('#modalBody').innerHTML = '';
  $('#modalFoot').innerHTML = '';
}
window.tutupModal = tutupModal;
function konfirmasi(judul, pesan, saatYa, labelYa = 'Ya, lanjutkan') {
  modal(judul, `<p class="muted" style="font-size:13.5px;line-height:1.55">${H(pesan)}</p>`, () => {
    $('#kBatal').onclick = tutupModal;
    $('#kYa').onclick = async () => { tutupModal(); await saatYa(); };
  }, `<button class="btn" id="kBatal" type="button">Batal</button>
      <button class="btn btn-danger" id="kYa" type="button">${H(labelYa)}</button>`);
}

// ------------------------------------------------------------ potongan umum
const kartu = (isi, kelas = '') => `<section class="card ${kelas}">${isi}</section>`;
const rangka = (n = 5) => `<div style="display:grid;gap:8px;padding:4px 0">${Array.from({ length: n }, () =>
  '<div class="rangka" style="height:46px;border-radius:12px"></div>').join('')}</div>`;
function kosong(pesan, ikon = '\u{1F4C2}') {
  return `<div style="text-align:center;padding:40px 20px;color:var(--muted)">
    <div style="font-size:34px;margin-bottom:10px">${ikon}</div>
    <p style="font-size:13.5px;max-width:340px;margin:0 auto;line-height:1.6">${H(pesan)}</p></div>`;
}
const galatKotak = (pesan) => `<div class="card" style="border-color:var(--red);color:var(--red)">
  <strong>Gagal memuat.</strong> <span style="color:var(--text2)">${H(pesan)}</span></div>`;

/* Bentuk ikon ditulis UTUH di sini, lengkap dengan fill dan stroke-nya
   sendiri — tidak mewarisi apa pun dari luar kecuali warnanya. Ikon lama
   digambar dengan garis setebal 1,8 px dan mengandalkan currentColor; di
   beberapa peramban dan tingkat perbesaran hasilnya tombol putih kosong
   tanpa gambar apa pun, dan tidak ada yang tahu itu tombol apa. Sekarang
   bentuknya PADAT, jadi kalaupun garisnya tidak tergambar, bulatannya tetap
   terlihat. */
function svgTema(gelap) {
  /* Ikon baru satu SVG yang berubah bentuk lewat CSS (js/lz-tema.js); salinan di bawah hanya cadangan. */
  if (window.LZTema) return window.LZTema.svg();
  var isi = gelap
    ? '<circle cx="12" cy="12" r="4.6" fill="currentColor"/>'
      + '<g stroke="currentColor" stroke-width="2.1" stroke-linecap="round">'
      + '<path d="M12 2.4v2.3"/><path d="M12 19.3v2.3"/><path d="M4.2 4.2l1.7 1.7"/>'
      + '<path d="M18.1 18.1l1.7 1.7"/><path d="M2.4 12h2.3"/><path d="M19.3 12h2.3"/>'
      + '<path d="M4.2 19.8l1.7-1.7"/><path d="M18.1 5.9l1.7-1.7"/></g>'
    : '<path fill="currentColor" d="M20.4 14.9A8.6 8.6 0 0 1 9.1 3.6 8.7 8.7 0 1 0 20.4 14.9z"/>';
  return '<svg viewBox="0 0 24 24" width="19" height="19" fill="none" aria-hidden="true">' + isi + '</svg>';
}
var judulTema = function (gelap) { return gelap ? 'Ganti ke tema terang' : 'Ganti ke tema gelap'; };

const tombolTema = () => `
  <button class="tn-icon kepala-tema" id="tombolTema" type="button"
          title="${judulTema(temaGelap())}" aria-label="${judulTema(temaGelap())}">${svgTema(temaGelap())}</button>`;

/* Ikonnya harus ikut berganti SAAT DITEKAN. Tanpa ini ia baru berubah pada
   penggambaran halaman berikutnya, sehingga tombol yang baru saja dipakai
   masih menggambarkan tema lama — dan terbaca seperti tidak berfungsi. */
function segarTema(b) {
  if (!b) return;
  var gelap = temaGelap();
  b.innerHTML = svgTema(gelap);
  b.title = judulTema(gelap);
  b.setAttribute('aria-label', b.title);
}
const kepalaHalaman = (judul, keterangan, aksi = '') =>
  `<div class="page-head"><div><h2>${H(judul)}</h2>${keterangan ? `<div class="desc">${H(keterangan)}</div>` : ''}</div>`
  + `<div class="page-head-aksi">${aksi}${tombolTema()}</div></div>`;

// ------------------------------------------------------------ ikon nav
function ikonNav(isi) {
  return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + isi + '</svg>';
}
const IKON = {
  /* Dua orang: yang dilihat di sini memang orangnya, bukan uangnya. */
  fundraiser: ikonNav('<circle cx="9" cy="8" r="3.2"/><path d="M3.5 19.5a5.8 5.8 0 0 1 11 0"/><path d="M16 5.4a3.2 3.2 0 0 1 0 5.2"/><path d="M17.6 14a5.8 5.8 0 0 1 2.9 5.5"/>'),
  dasbor: ikonNav('<rect x="3" y="3" width="7.5" height="7.5" rx="1.8"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.8"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.8"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.8"/>'),
  donatur: ikonNav('<circle cx="9.5" cy="8" r="3.2"/><path d="M3.5 19.5a6 6 0 0 1 12 0"/><path d="M16.5 5.2a3.2 3.2 0 0 1 0 5.6"/><path d="M18 14.4a6 6 0 0 1 3 5.1"/>'),
  himpunan: ikonNav('<path d="M12 3v18"/><path d="M16 7a3 3 0 0 0-3-2h-2a2.5 2.5 0 0 0 0 5h2a2.5 2.5 0 0 1 0 5h-2a3 3 0 0 1-3-2"/>'),
  cocok: ikonNav('<path d="M4 12.5 9 17l11-11"/><path d="M4 18.5 5.5 20"/>'),
  laporan: ikonNav('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9 13v4"/><path d="M12.5 11v6"/><path d="M16 14v3"/>'),
  akun: ikonNav('<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>'),
  peta: ikonNav('<path d="M9 4 3 6v14l6-2 6 2 6-2V4l-6 2-6-2z"/><path d="M9 4v14"/><path d="M15 6v14"/>'),
};

const MENU = [
  { kode: 'dasbor', label: 'Dashboard', izin: 'fund.dasbor' },
  { kode: 'donatur', label: 'Donatur', izin: 'donatur.lihat' },
  { kode: 'himpunan', label: 'Penghimpunan', izin: 'himpunan.lihat' },
  /* Hanya untuk pengawas, dan yang menegakkannya server (wajibLihatSemua di
     api/fund.js). Penyembunyian menu di sini cuma supaya tidak ada yang
     menekan pintu yang memang terkunci. */
  { kode: 'fundraiser', label: 'Fundraiser', izin: 'himpunan.lihat', pengawas: true },
  { kode: 'cocok', label: 'Cocokkan', izin: 'cocok.lihat' },
  { kode: 'laporan', label: 'Laporan', izin: 'laporan.lihat' },
  { kode: 'akun', label: 'Pengaturan', izin: 'akun.lihat' },
];
const menuBoleh = (m) => bisa(m.izin) && (!m.pengawas || negara.lihatSemua);

function gambarMenu() {
  const nav = $('#nav');
  nav.innerHTML = '';
  MENU.filter(menuBoleh).forEach((m) => {
    const b = document.createElement('button');
    b.className = 'tn-item';
    b.id = 'nav_' + m.kode;
    b.type = 'button';
    b.title = m.label;
    b.setAttribute('aria-label', m.label);
    b.innerHTML = `<span class="ic">${IKON[m.kode] || IKON.dasbor}</span><span class="tn-tip">${H(m.label)}</span>`;
    b.onclick = () => { location.hash = '#' + m.kode; };
    nav.appendChild(b);
  });
}
function tandaiMenu(kode) {
  $$('.tn-item').forEach((n) => n.classList.remove('active'));
  const a = $('#nav_' + kode);
  if (a) a.classList.add('active');
}

/* Master data sama dengan buku utama (lib/fund/himpunan.js, dijaga test_fund_buku.js): catatan pengambilan langsung
   menjadi baris Penghimpunan. */
const JENIS_DANA = ['Zakat', 'Infak', 'Sedekah', 'Wakaf', 'Fidyah'];
const SUBJENIS = {
  Zakat: ['Zakat Mal', 'Zakat Fitrah', 'Zakat Profesi/Penghasilan', 'Zakat Perdagangan', 'Zakat Pertanian', 'Zakat Emas & Perak', 'Zakat Simpanan'],
  Infak: ['Infak Umum', 'Infak Terikat'],
  Sedekah: ['Sedekah Umum', 'Sedekah Terikat'],
  Wakaf: ['Wakaf Uang', 'Wakaf Melalui Uang'],
  Fidyah: ['Fidyah'],
};
const PILAR_TERIKAT = ['Kesehatan', 'Pendidikan', 'Sosial Dakwah', 'DAM', 'Kemanusiaan', 'Fidyah', 'Qurban'];
const KW_WA = '<svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M17.47 14.38c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.97-.94 1.17-.17.2-.35.22-.65.07-.3-.15-1.26-.46-2.4-1.48-.89-.79-1.49-1.77-1.66-2.07-.17-.3-.02-.46.13-.61.14-.13.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.62-.92-2.22-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.8.37-.27.3-1.04 1.02-1.04 2.48 0 1.46 1.07 2.88 1.21 3.08.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.69.25-1.29.17-1.41-.07-.12-.27-.2-.57-.35zM12.05 21.5h-.01a9.45 9.45 0 0 1-4.82-1.32l-.35-.2-3.58.94.96-3.49-.23-.36a9.43 9.43 0 0 1-1.45-5.03c0-5.21 4.24-9.45 9.46-9.45 2.52 0 4.9.99 6.68 2.77a9.4 9.4 0 0 1 2.76 6.68c0 5.21-4.24 9.46-9.42 9.46zM20.5 3.49A11.4 11.4 0 0 0 12.05 0C5.73 0 .58 5.15.58 11.47c0 2.02.53 3.99 1.53 5.73L.5 24l6.95-1.82a11.43 11.43 0 0 0 5.6 1.43h.01c6.32 0 11.47-5.15 11.47-11.47 0-3.06-1.19-5.94-3.35-8.1z" transform="translate(.4 0) scale(.98)"/></svg>';
const METODE = ['Tunai', 'Transfer', 'QRIS'];

// ============================================================ tandai & hapus
/* Versi ringkas dari pola yang sama di Broadcast: tandai beberapa baris lalu
   hapus, plus "hapus semua" bersaringan dengan kata kunci diketik ulang. */
function tandai(kode, boleh) {
  const dipilih = new Set();
  return {
    kode, boleh, dipilih,
    th: boleh ? '<th class="kol-tandai"><input type="checkbox" id="tandaiSemua" aria-label="Tandai semua"></th>' : '',
    td: (id) => (boleh ? `<td class="kol-tandai"><input type="checkbox" class="tandai" value="${H(id)}" aria-label="Tandai baris"></td>` : ''),
    bilah: boleh ? '<div class="bilah-tandai" id="bilahTandai" hidden><span class="bt-jumlah" id="btJumlah"></span>'
      + '<button type="button" class="btn btn-sm" id="btBatal">Batal</button>'
      + '<button type="button" class="btn btn-sm btn-danger" id="btHapus">Hapus yang ditandai</button></div>' : '',
  };
}
function tombolHapusSemua(jumlah, satuan, tersaring) {
  if (!jumlah || !bisa('donatur.hapus')) return '';
  return `<button type="button" class="btn btn-sm tombol-bahaya" id="hapusSemua">`
    + `Hapus ${tersaring ? '' : 'semua '}${fmtAngka(jumlah)} ${H(satuan)}${tersaring ? ' hasil' : ''}</button>`;
}
function stripTandai(t, tombolSemua) {
  const isi = (tombolSemua || '') + (t && t.bilah ? t.bilah : '');
  return isi ? `<div class="strip-tandai">${isi}</div>` : '';
}
function tanyaHapusSemua({ judul, jumlah, satuan, catatan, rincian, saatYa }) {
  const KUNCI = 'HAPUS SEMUA';
  modal(judul,
    `<p style="font-size:13.5px;line-height:1.55"><b>${fmtAngka(jumlah)} ${H(satuan)}</b> akan dihapus. Tidak ada tombol untuk mengembalikannya.</p>`
    + (catatan ? `<p class="muted" style="font-size:12.5px;line-height:1.5">${H(catatan)}</p>` : '')
    + (rincian && rincian.length ? '<ul class="muted" style="font-size:12px;margin:10px 0 0 18px;line-height:1.7">' + rincian.map((x) => `<li>${x}</li>`).join('') + '</ul>' : '')
    + `<div class="field" style="margin-top:12px"><label>Ketik <b>${KUNCI}</b> untuk menegaskan</label>`
    + `<input id="hsTegaskan" autocomplete="off" spellcheck="false" placeholder="${KUNCI}"></div>`,
    () => {
      const isian = $('#hsTegaskan'); const ya = $('#hsYa');
      const periksa = () => { ya.disabled = isian.value.trim().toUpperCase() !== KUNCI; };
      isian.oninput = periksa;
      isian.onkeydown = (ev) => { if (ev.key === 'Enter' && !ya.disabled) { ev.preventDefault(); ya.click(); } };
      periksa();
      $('#hsBatal').onclick = tutupModal;
      ya.onclick = async () => { const k = isian.value.trim().toUpperCase(); tutupModal(); await saatYa(k); };
    },
    `<button class="btn" id="hsBatal" type="button">Batal</button>`
    + `<button class="btn btn-danger" id="hsYa" type="button" disabled>Hapus ${fmtAngka(jumlah)} ${H(satuan)}</button>`);
}
function pasangTandai(el, t, { satuan, tindakanBanyak, muat, semua }) {
  if (!t.boleh) return;
  const kotak = $$('.tandai', el);
  const semuaKotak = $('#tandaiSemua', el);
  const bilah = $('#bilahTandai', el);
  const segarkan = () => {
    if (!bilah) return;
    const n = t.dipilih.size;
    bilah.hidden = n === 0;
    const label = $('#btJumlah', el);
    if (label) label.textContent = `${fmtAngka(n)} ${satuan} ditandai`;
    if (semuaKotak) {
      semuaKotak.checked = kotak.length > 0 && n === kotak.length;
      semuaKotak.indeterminate = n > 0 && n < kotak.length;
    }
  };
  kotak.forEach((k) => {
    k.checked = t.dipilih.has(k.value);
    k.onchange = () => { if (k.checked) t.dipilih.add(k.value); else t.dipilih.delete(k.value); segarkan(); };
  });
  if (semuaKotak) semuaKotak.onchange = () => {
    kotak.forEach((k) => { k.checked = semuaKotak.checked; if (k.checked) t.dipilih.add(k.value); else t.dipilih.delete(k.value); });
    segarkan();
  };
  const batal = $('#btBatal', el);
  if (batal) batal.onclick = () => { t.dipilih.clear(); kotak.forEach((k) => { k.checked = false; }); segarkan(); };
  const hapus = $('#btHapus', el);
  if (hapus) hapus.onclick = () => {
    const id = Array.from(t.dipilih);
    if (!id.length) return;
    konfirmasi(`Hapus ${fmtAngka(id.length)} ${satuan}?`, 'Yang ditandai akan dihapus dan tidak bisa dikembalikan.', async () => {
      try {
        const h = await rpc(tindakanBanyak, { id });
        t.dipilih.clear();
        toast(h.pesan || `${id.length} ${satuan} dihapus.`, h.gagal && h.gagal.length ? 'galat' : 'info');
        await muat();
      } catch (e) { toast(e.message, 'galat'); }
    }, `Hapus ${fmtAngka(id.length)} ${satuan}`);
  };
  const ths = $('#hapusSemua', el);
  if (ths && semua) ths.onclick = () => tanyaHapusSemua({
    judul: semua.judul || `Hapus semua ${satuan}`, jumlah: semua.jumlah, satuan,
    catatan: semua.catatan, rincian: semua.rincian,
    saatYa: async (tegaskan) => {
      try {
        const h = await rpc(semua.tindakan, { ...(semua.data || {}), tegaskan });
        t.dipilih.clear();
        toast(h.pesan || 'Selesai.');
        await muat();
      } catch (e) { toast(e.message, 'galat'); }
    },
  });
  segarkan();
}

// ============================================================ rute ke lokasi
/* MEMBUKA lokasi memakai Google Maps, bukan OpenStreetMap.
   Ini bukan soal selera peta: yang dibutuhkan petugas di lapangan adalah
   BELOKAN — arah jalan, satu arah, kemacetan, dan nama toko/masjid sebagai
   patokan. Di situ Google Maps jauh di depan, dan tautan seperti ini gratis:
   tidak perlu kunci API, tidak ada tagihan, dan di HP ia langsung membuka
   aplikasi Google Maps yang sudah terpasang.
   (Pemilih lokasi saat MENDAFTARKAN donatur tetap memakai peta terbuka —
   menanam peta Google di dalam halaman butuh kunci API berbayar.) */
function tautanRute(lokasi) {
  if (!lokasi || !Number.isFinite(Number(lokasi.lat))) return '';
  const titik = `${Number(lokasi.lat)},${Number(lokasi.lng)}`;
  return `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(titik)}&travelmode=driving`;
}
/* Panah arah, bukan lembaran peta: yang ditawarkan tombol ini adalah "antar
   saya ke sana", bukan "lihat gambar peta". */
const IKON_RUTE = '<path d="M3.4 11.2 20.5 3.5 12.8 20.6l-1.9-6.6z"/>';
function tombolRute(lokasi, { kelas = 'btn btn-sm btn-ghost', label = 'Rute' } = {}) {
  const url = tautanRute(lokasi);
  if (!url) return '';
  return `<a class="${kelas} jw-peta" href="${H(url)}" target="_blank" rel="noopener"
     title="Buka rute ke lokasi ini di Google Maps">
     <svg viewBox="0 0 24 24" width="14" height="14" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round">${IKON_RUTE}</svg>
     <span>${H(label)}</span></a>`;
}

// ============================================================ pemilih lokasi
/* Peta OpenStreetMap + Leaflet. Kalau Leaflet tak termuat (CDN diblokir), jatuh
   ke isian koordinat manual + tombol GPS — lokasi tetap wajib, hanya caranya
   yang lebih polos. Pengembalian: objek dengan .nilai() -> {lat,lng,alamat}. */
function reverseGeocode(lat, lng) {
  const url = `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=18&addressdetails=1&accept-language=id`;
  return fetch(url, { headers: { Accept: 'application/json' } })
    .then((r) => r.json()).then((j) => (j && j.display_name) || '').catch(() => '');
}
function cariAlamat(q) {
  const url = `https://nominatim.openstreetmap.org/search?format=json&q=${encodeURIComponent(q)}&limit=5&accept-language=id&countrycodes=id`;
  return fetch(url, { headers: { Accept: 'application/json' } })
    .then((r) => r.json()).catch(() => []);
}

function pemilihLokasi(el, awal) {
  const state = {
    lat: awal && Number.isFinite(awal.lat) ? Number(awal.lat) : null,
    lng: awal && Number.isFinite(awal.lng) ? Number(awal.lng) : null,
    alamat: (awal && awal.alamat) || '',
  };
  const punyaLeaflet = !!window.L;
  const PUSAT = [state.lat != null ? state.lat : -7.8879, state.lng != null ? state.lng : 110.3288]; // Bantul

  el.innerHTML = `
    <div class="field"><label>Lokasi rumah donatur <span style="color:var(--red)">*</span></label>
      <div class="peta-alat">
        <button type="button" class="btn btn-sm" id="lokSaya">${IKON.peta} Lokasi saya</button>
        <input id="lokCari" class="search" placeholder="Cari tempat, atau tempel koordinat / tautan Google Maps…" style="flex:1;min-width:140px" autocomplete="off">
        <a class="btn btn-sm btn-ghost" id="lokGmaps" href="#" target="_blank" rel="noopener"
           title="Cari tempatnya di Google Maps, lalu salin koordinatnya ke sini">Google Maps</a>
      </div>
      <div id="lokSaran" class="lok-saran" hidden></div>
      ${punyaLeaflet
    ? '<div id="peta" class="peta-kotak" role="application" aria-label="Peta pemilih lokasi"></div>'
    : `<div class="grid-2" style="margin-top:8px">
         <div class="field"><label>Latitude</label><input id="lokLat" inputmode="decimal" value="${state.lat != null ? state.lat : ''}"></div>
         <div class="field"><label>Longitude</label><input id="lokLng" inputmode="decimal" value="${state.lng != null ? state.lng : ''}"></div>
       </div>
       <p class="muted" style="font-size:11.5px">Peta tidak termuat — isi koordinat manual atau tekan "Lokasi saya".</p>`}
      <div class="field" style="margin-top:8px"><label>Alamat (boleh diperbaiki manual)</label>
        <input id="lokAlamat" value="${H(state.alamat)}" placeholder="Alamat terisi otomatis dari titik peta"></div>
      <div class="muted" id="lokKoor" style="font-size:11.5px">${state.lat != null ? `Titik: ${state.lat.toFixed(5)}, ${state.lng.toFixed(5)}` : 'Belum ada titik dipilih.'}</div>
      <div class="muted" style="font-size:11.5px;line-height:1.55;margin-top:4px">
        Tidak ketemu? Salin koordinat dari Google Maps, lalu tempel di kotak pencarian.
      </div>
    </div>`;

  const koorEl = $('#lokKoor', el);
  const alamatEl = $('#lokAlamat', el);

  /* Deklarasi fungsi, bukan const panah, dan elemennya dicari di dalam.
     pindah() memanggilnya saat peta baru dipasang — sebelum baris-baris di
     bawah dijalankan. Dengan const, pemanggilan itu jatuh ke temporal dead
     zone dan seluruh pemilih lokasi mati dengan ReferenceError. */
  function segarkanGmaps() {
    const g = $('#lokGmaps', el);
    if (!g) return;
    g.href = state.lat != null
      ? `https://www.google.com/maps/search/?api=1&query=${state.lat},${state.lng}`
      : 'https://www.google.com/maps/search/?api=1&query=Bantul';
  }
  let peta = null; let penanda = null;

  function setKoor() {
    koorEl.textContent = state.lat != null ? `Titik: ${state.lat.toFixed(5)}, ${state.lng.toFixed(5)}` : 'Belum ada titik dipilih.';
    const lat = $('#lokLat', el); const lng = $('#lokLng', el);
    if (lat && document.activeElement !== lat) lat.value = state.lat != null ? state.lat : '';
    if (lng && document.activeElement !== lng) lng.value = state.lng != null ? state.lng : '';
  }
  let jamRev;
  function pindah(lat, lng, isiAlamat = true) {
    state.lat = Number(lat); state.lng = Number(lng);
    setKoor();
    if (peta && penanda) { penanda.setLatLng([lat, lng]); }
    segarkanGmaps();
    if (isiAlamat) {
      clearTimeout(jamRev);
      jamRev = setTimeout(async () => {
        const a = await reverseGeocode(lat, lng);
        /* Alamat otomatis tidak menimpa yang sudah diketik petugas. */
        if (a && !alamatEl.value.trim()) { alamatEl.value = a; state.alamat = a; }
      }, 500);
    }
  }

  if (punyaLeaflet) {
    peta = window.L.map($('#peta', el), { zoomControl: true }).setView(PUSAT, state.lat != null ? 16 : 13);
    window.L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19, attribution: '© OpenStreetMap',
    }).addTo(peta);
    penanda = window.L.marker(PUSAT, { draggable: true }).addTo(peta);
    penanda.on('dragend', () => { const p = penanda.getLatLng(); pindah(p.lat, p.lng); });
    peta.on('click', (e) => pindah(e.latlng.lat, e.latlng.lng));
    /* Peta yang dibangun di dalam modal sering salah ukur karena wadahnya baru
       terlihat sesudahnya — dipaksa hitung ulang sekali begitu tampak. */
    setTimeout(() => peta.invalidateSize(), 120);
  } else {
    const lat = $('#lokLat', el); const lng = $('#lokLng', el);
    const baca = () => { if (lat.value && lng.value) pindah(parseFloat(lat.value), parseFloat(lng.value), false); };
    if (lat) lat.onchange = baca;
    if (lng) lng.onchange = baca;
  }

  alamatEl.oninput = () => { state.alamat = alamatEl.value; };

  $('#lokSaya', el).onclick = () => {
    if (!navigator.geolocation) { toast('Perangkat ini tidak mendukung GPS.', 'galat'); return; }
    const btn = $('#lokSaya', el);
    btn.disabled = true; btn.textContent = 'Mencari…';
    navigator.geolocation.getCurrentPosition((pos) => {
      const { latitude, longitude } = pos.coords;
      if (peta) peta.setView([latitude, longitude], 17);
      pindah(latitude, longitude);
      btn.disabled = false; btn.innerHTML = `${IKON.peta} Lokasi saya`;
    }, (err) => {
      btn.disabled = false; btn.innerHTML = `${IKON.peta} Lokasi saya`;
      toast(err.code === 1 ? 'Izin lokasi ditolak. Aktifkan izin lokasi di browser.' : 'Gagal mengambil lokasi. Coba lagi atau geser pin manual.', 'galat');
    }, { enableHighAccuracy: true, timeout: 10000 });
  };

  const cari = $('#lokCari', el);
  const saran = $('#lokSaran', el);

  /* Jembatan dari Google Maps ke sini. Nominatim bagus untuk alamat, tetapi
     kalah jauh untuk nama tempat ("Masjid Al Hikmah", warung, sekolah) — dan
     patokan itulah yang dipakai orang di lapangan. Daripada memaksakan
     pencarian yang tidak akan menang, tempat dicari di Google Maps lalu
     TITIKNYA dibawa ke sini. Diterima tiga bentuk sekaligus: "-7.88, 110.33",
     tautan ".../@-7.88,110.33,17z", dan "?q=-7.88,110.33". */
  function koordinatDari(teks) {
    const t = String(teks || '');
    const pola = [
      /@(-?\d+\.\d+),\s*(-?\d+\.\d+)/,
      /[?&](?:q|query|destination|ll)=(-?\d+\.\d+),\s*(-?\d+\.\d+)/,
      /^\s*(-?\d{1,3}\.\d+)\s*[,;\s]\s*(-?\d{1,3}\.\d+)\s*$/,
    ];
    for (const p of pola) {
      const c = t.match(p);
      if (!c) continue;
      const la = parseFloat(c[1]); const lo = parseFloat(c[2]);
      if (Number.isFinite(la) && Number.isFinite(lo)
        && Math.abs(la) <= 90 && Math.abs(lo) <= 180) return { lat: la, lng: lo };
    }
    return null;
  }

  segarkanGmaps();

  let jamCari;
  cari.oninput = () => {
    clearTimeout(jamCari);
    const q = cari.value.trim();

    const titik = koordinatDari(q);
    if (titik) {
      saran.hidden = true;
      if (peta) peta.setView([titik.lat, titik.lng], 18);
      pindah(titik.lat, titik.lng);
      cari.value = '';
      toast('Titik dari Google Maps dipakai.');
      return;
    }

    if (q.length < 3) { saran.hidden = true; return; }
    jamCari = setTimeout(async () => {
      const hasil = await cariAlamat(q);
      if (!Array.isArray(hasil) || !hasil.length) { saran.hidden = true; return; }
      saran.innerHTML = hasil.map((h) => `<button type="button" class="lok-saran-baris" data-lat="${h.lat}" data-lon="${h.lon}">${H(h.display_name)}</button>`).join('');
      saran.hidden = false;
      $$('.lok-saran-baris', saran).forEach((b) => b.onclick = () => {
        const la = parseFloat(b.dataset.lat); const lo = parseFloat(b.dataset.lon);
        if (peta) peta.setView([la, lo], 17);
        alamatEl.value = b.textContent; state.alamat = b.textContent;
        pindah(la, lo, false);
        saran.hidden = true; cari.value = '';
      });
    }, 550);
  };
  cari.onkeydown = (ev) => { if (ev.key === 'Enter') ev.preventDefault(); };

  return {
    nilai: () => ({ lat: state.lat, lng: state.lng, alamat: (alamatEl.value || '').trim() }),
    hancurkan: () => { try { if (peta) peta.remove(); } catch (_) {} },
  };
}

// ============================================================ HALAMAN
const halaman = {};

// ------------------------------------------------------------ Dashboard
halaman.dasbor = {
  judul: 'Dashboard',
  sub: 'Ringkasan penghimpunan dan jadwal pengambilan hari ini',
  /* Pintasan ke formulir donatur, sebaris dengan judul halaman. Mendaftarkan
     donatur baru adalah hal yang paling sering dikerjakan dari lapangan, dan
     sebelumnya ia hanya ada di dalam menu Donatur — satu ketukan ekstra yang
     dibayar puluhan kali sehari. Tidak ditaruh di semua halaman: di menu
     Donatur tombolnya sudah ada, dan dua tombol yang sama di satu layar
     membuat orang ragu apakah keduanya benar-benar sama. */
  aksi: () => (bisa('donatur.ubah')
    ? `<button type="button" class="btn btn-primary btn-sm kepala-pintasan" id="pintasDonatur"
               title="Daftarkan donatur baru">
         <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor"
              stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
           <circle cx="9.5" cy="8" r="3.4"/><path d="M3.5 19.5a6 6 0 0 1 12 0"/>
           <path d="M18.5 8v6"/><path d="M15.5 11h6"/></svg>
         <span>Tambah Donatur</span>
       </button>`
    : ''),
  async gambar(el) {
    el.innerHTML = rangka(4);
    let d;
    try { d = await rpc('dasbor.ringkas', { tanggal: tglHariIni() }); }
    catch (e) { el.innerHTML = galatKotak(e.message); return; }

    /* Kartu yang SAMA dengan dasbor LAZDigital — bukan kotak buatan sendiri
       yang kebetulan mirip. Strukturnya (.kpi-v2-top / -label / -icon / -value)
       harus persis, karena itulah yang memberi garis aksen, bayangan, dan
       jarak yang sama; menirunya dengan div polos selalu terlihat sepele
       berdampingan dengan halaman utama. */
    const kpi = (label, nilai, warna, ikon, kecil) => `<div class="kpi-v2 kpi-diam" style="--kpi-accent:${warna}">
      <div class="kpi-v2-top"><div class="kpi-v2-label">${H(label)}</div>
        <div class="kpi-v2-icon" style="background:${warna}">${ikon}</div></div>
      <div class="kpi-v2-value">${nilai}</div>
      ${kecil ? `<div class="kpi-v2-nilai-kecil">${H(kecil)}</div>` : ''}</div>`;

    const jadwal = d.jadwal || [];
    const boleh = bisa('ambil.catat');
    const lencanaStatus = (j) => {
      if (!j.sudahDikunjungi) return '<span class="badge amber">belum diambil</span>';
      const h = j.hasilKunjungan;
      return h.status === 'diambil'
        /* Peruntukan disembunyikan di layar HP: lencana yang terlalu panjang
           memaksa nama donatur patah dua baris dan alamatnya terpotong.
           Angkanya yang penting di sini; peruntukan ada di menu Penghimpunan. */
        ? `<span class="badge green">\u2713 ${rupiah(h.jumlah)}${h.peruntukan ? `<span class="jw-untuk">&nbsp;\u00B7 ${H(h.peruntukan)}</span>` : ''}</span>`
        : '<span class="badge grey">kosong</span>';
    };
    const barisJadwal = jadwal.map((j) => {
      const petaBtnAda = Boolean(tautanRute(j.lokasi));
      const aksi = (j.sudahDikunjungi || !boleh) ? '' : `
        <button class="btn btn-sm btn-primary" data-ambil="${j.id}">Diambil</button>
        <button class="btn btn-sm" data-reschedule="${j.id}" title="Pindah ke hari kerja berikutnya">Reschedule</button>
        <button class="btn btn-sm" data-kosong="${j.id}">Kosong</button>`;
      const petaBtn = petaBtnAda ? tombolRute(j.lokasi) : '';
      const kwBtn = (boleh && j.hasilKunjungan && j.hasilKunjungan.status === 'diambil' && j.hasilKunjungan.bukuId)
        ? `<button class="btn btn-ghost btn-sm" data-kwd="${j.id}" title="Kwitansi dan kirim ke WhatsApp">${KW_WA} Kwitansi</button>` : '';
      /* Donatur yang sudah dikunjungi tidak punya tombol aksi lagi. Kalau baris
         aksinya tetap digambar hanya untuk menampung satu tautan "peta", yang
         muncul adalah satu baris kosong melompong di tiap baris yang sudah
         beres — jadi tautannya naik menemani lencana status. */
      return `<div class="jw-baris${j.sudahDikunjungi ? ' jw-beres' : ''}">
        <div class="jw-kepala">
          <div style="min-width:0">
            <div class="jw-nama">${H(j.nama)}</div>
            <div class="jw-sub">${H(j.telepon)}${(j.lokasi && j.lokasi.alamat) || j.alamat ? ' \u00B7 ' + H((j.lokasi && j.lokasi.alamat) || j.alamat) : ''}</div>
          </div>
          <span class="jw-status-hp">${lencanaStatus(j)}${kwBtn}${aksi ? '' : petaBtn}</span>
        </div>
        <span class="jw-status-desk">${lencanaStatus(j)}</span>
        ${aksi ? `<div class="jw-aksi">${aksi}${petaBtn}</div>` : '<span class="jw-peta-desk">' + petaBtn + '</span>'}
        </div>`;
    }).join('');

    const ikonKpi = (d2) => `<svg viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d2}</svg>`;
    el.innerHTML = `
      <div class="fund-kpi">
        ${kpi('Terkumpul hari ini', rupiah(d.ringkasHari.total), 'var(--accent)',
    ikonKpi('<path d="M12 3v18"/><path d="M16.5 7A3 3 0 0 0 13.5 5h-2a2.5 2.5 0 0 0 0 5h2a2.5 2.5 0 0 1 0 5h-2A3 3 0 0 1 8.5 17"/>'),
    `${fmtAngka(d.ringkasHari.berhasil)} donasi \u00B7 ${fmtAngka(d.ringkasHari.kosong)} kosong`)}
        ${kpi('Terkumpul bulan ini', rupiah(d.ringkasBulan.total), '#ea6a1e',
    ikonKpi('<path d="M3 17l6-6 4 4 7-7"/><path d="M14 8h6v6"/>'),
    `${fmtAngka(d.ringkasBulan.berhasil)} donasi bulan ini`)}
        ${kpi('Dijadwalkan hari ini', fmtAngka(jadwal.length), '#3b82f6',
    ikonKpi('<rect x="3" y="5" width="18" height="16" rx="2.5"/><path d="M3 10h18"/><path d="M8 3v4"/><path d="M16 3v4"/>'),
    `dari ${fmtAngka(d.totalDonatur)} donatur`)}
        ${kpi('Belum dikunjungi', fmtAngka(d.belumDikunjungi), '#d97706',
    ikonKpi('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
    d.belumDikunjungi ? 'menunggu diambil' : 'semua sudah beres')}
      </div>
      ${kartu(`
        <h3 style="margin-bottom:4px">Jadwal pengambilan</h3>
        <div class="desc">${H(d.tanggalPanjang)}</div>
        ${jadwal.length ? `<div class="jw-daftar">${barisJadwal}</div>`
        : kosong('Tidak ada donatur yang dijadwalkan diambil hari ini. Atur jadwal di menu Donatur.', '\u{1F5D3}\uFE0F')}
      `)}`;

    $$('[data-kwd]', el).forEach((b) => b.onclick = () => {
      const j = jadwal.find((x) => x.id === b.dataset.kwd);
      bukaKwitansi({ id: j.hasilKunjungan.id, buku: { id: j.hasilKunjungan.bukuId }, donaturTelepon: j.telepon }, {}, el);
    });
    $$('[data-ambil]', el).forEach((b) => b.onclick = () => bukaAmbil(jadwal.find((x) => x.id === b.dataset.ambil), el));
    $$('[data-kosong]', el).forEach((b) => b.onclick = () => {
      const j = jadwal.find((x) => x.id === b.dataset.kosong);
      konfirmasi('Tandai kunjungan kosong?', `Kunjungan ke ${j.nama} dicatat tanpa donasi. Berguna untuk laporan "sudah dikunjungi tapi belum berdonasi".`, async () => {
        try { const h = await rpc('ambil.kosong', { donaturId: j.id, tanggal: tglHariIni() }); toast(h.pesan); halaman.dasbor.gambar(el); }
        catch (e) { toast(e.message, 'galat'); }
      }, 'Ya, kosong');
    });
    $$('[data-reschedule]', el).forEach((b) => b.onclick = () => {
      const j = jadwal.find((x) => x.id === b.dataset.reschedule);
      konfirmasi('Reschedule ke hari kerja berikutnya?', `Jadwal ${j.nama} dipindah ke hari kerja berikutnya (akhir pekan dilewati). Pola berulang akan menjadi sekali pada hari baru.`, async () => {
        try { const h = await rpc('ambil.reschedule', { donaturId: j.id }); toast(h.pesan); halaman.dasbor.gambar(el); }
        catch (e) { toast(e.message, 'galat'); }
      }, 'Ya, pindahkan');
    });
  },
};

function bukaAmbil(j, el) {
  modal(`Catat donasi — ${j.nama}`, `
    <form id="fa">
      <div class="fa-baca" id="faBaca">
        <label class="btn btn-sm" id="faBacaTombol" title="Foto atau pilih gambar kwitansi, isian terisi otomatis">${IKON_BACA} Baca kwitansi
          <input type="file" id="faBerkas" accept="image/*" capture="environment" hidden></label>
        <span class="muted" id="faBacaInfo" style="font-size:12px">Isian bisa terisi otomatis dari foto kwitansi.</span>
      </div>
      <div class="field"><label>Nominal donasi <span style="color:var(--red)">*</span></label>
        <input name="jumlah" inputmode="numeric" required placeholder="mis. 150.000" autocomplete="off">
        <div class="muted" id="faHint" style="font-size:12px;margin-top:4px"></div></div>
      <div class="grid-2">
        <div class="field"><label>Jenis dana <span style="color:var(--red)">*</span></label>
          <select name="jenisDana" id="faJenis" required>${JENIS_DANA.map((p) => `<option${p === 'Infak' ? ' selected' : ''}>${p}</option>`).join('')}</select></div>
        <div class="field"><label>Detail <span style="color:var(--red)">*</span></label>
          <select name="subJenis" id="faSub" required></select></div>
      </div>
      <div class="field" id="faPilarWrap" hidden><label>Pilar <span style="color:var(--red)">*</span></label>
        <select name="pilar" id="faPilar"><option value="">Pilih pilar...</option>${PILAR_TERIKAT.map((p) => `<option>${H(p)}</option>`).join('')}</select>
        <div class="muted" style="font-size:12px;margin-top:4px">Dana terikat harus jelas pilar penyalurannya.</div></div>
      <div class="field"><label>Metode</label>
        <select name="metode">${METODE.map((m) => `<option>${m}</option>`).join('')}</select></div>
      <div class="field"><label>Catatan (opsional)</label>
        <textarea name="catatan" rows="2" placeholder="mis. minta dikirimi kwitansi"></textarea></div>
    </form>`, (wadah) => {
    const inp = $('[name=jumlah]', wadah);
    const hint = $('#faHint', wadah);
    const jenisEl = $('#faJenis', wadah), subEl = $('#faSub', wadah), pilarEl = $('#faPilar', wadah), pilarWrap = $('#faPilarWrap', wadah);
    /* Detail mengikuti jenis; pilar hanya muncul untuk dana terikat. */
    const isiDetail = () => {
      subEl.innerHTML = (SUBJENIS[jenisEl.value] || []).map((x) => `<option>${H(x)}</option>`).join('');
      terapkanPilar();
    };
    const terapkanPilar = () => {
      const terikat = /terikat/i.test(subEl.value);
      pilarWrap.hidden = !terikat;
      pilarEl.required = terikat;
      if (!terikat) pilarEl.value = '';
    };
    jenisEl.onchange = isiDetail;
    subEl.onchange = terapkanPilar;
    isiDetail();
    if (window.tandaiPerluEnhance) window.tandaiPerluEnhance();
    inp.oninput = () => {
      const n = Number(String(inp.value).replace(/[^\d]/g, ''));
      hint.textContent = n > 0 ? '= ' + rupiah(n) : '';
    };
    $('#faBatal').onclick = tutupModal;
    pasangBacaKwitansi(wadah, { inp, jenisEl, subEl, pilarEl, isiDetail, terapkanPilar });
    $('#fa', wadah).onsubmit = async (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.target);
      const jumlah = Number(String(f.get('jumlah')).replace(/[^\d]/g, ''));
      try {
        const tombol = $('#faSimpan'); if (tombol) { tombol.disabled = true; tombol.textContent = 'Menyimpan...'; }
        const h = await rpc('ambil.catat', { donaturId: j.id, jumlah, jenisDana: f.get('jenisDana'), subJenis: f.get('subJenis'), pilar: f.get('pilar') || '', metode: f.get('metode'), catatan: f.get('catatan'), tanggal: tglHariIni() });
        tutupModal(); halaman.dasbor.gambar(el);
        if (h.buku) { toast(h.pesan); bukaKwitansi(h.rec, { baru: true, donatur: j }, el); }
        else if (h.galatBuku) gagalKeBuku(h.rec, h.galatBuku, el);
        else toast(h.pesan);
      } catch (e) {
        const tombol = $('#faSimpan'); if (tombol) { tombol.disabled = false; tombol.textContent = 'Simpan donasi'; }
        toast(e.message, 'galat');
      }
    };
  }, `<button type="button" id="faBatal" class="btn">Batal</button>
      <button type="submit" form="fa" class="btn btn-primary" id="faSimpan">Simpan donasi</button>`);
}

// ------------------------------------------------------------ Kwitansi dan ucapan terima kasih
/* Sesudah donasi masuk buku utama: kwitansi (gambar), ucapan terima kasih yang bisa disunting, dan pilihan kirim ke WhatsApp
   donatur lewat mesin Broadcast (api/fund.js kwitansi.kirim). Data kwitansi diambil dari baris Penghimpunan-nya (apiFundKwitansi),
   jadi isinya sama persis dengan yang dicetak bendahara. Kalau Anda memilih "Nanti", donasinya tetap tersimpan; kwitansi bisa
   dibuka lagi dari Riwayat atau daftar hari ini. */
async function lazRpc(fn, args) {
  const res = await fetch('/api/rpc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fn, args: [tokenLaz(), ...args] }) });
  let j; try { j = await res.json(); } catch (_) { throw new Error('Balasan server tidak dikenali'); }
  if (j.__error) throw new Error(j.__error);
  return j.result;
}
const nomorSah = (n) => /^(\+?62|0)8\d{7,12}$/.test(String(n || '').replace(/[\s\-().]/g, ''));
function cetakKwitansi(d, s) {
  const w = window.open('', '_blank');
  const dk = Object.assign({}, d, { __verifikasi: window.location.host + '/public.html?kwitansi=' + encodeURIComponent(d.noKwitansi || d.id) });
  window.LZKwitansi.png(dk, s).then((g) => {
    w.document.open();
    w.document.write('<!DOCTYPE html><html><head><meta charset="utf-8"><title>Kwitansi ' + H(d.noKwitansi) + '</title><style>@page{size:A5 landscape;margin:6mm}html,body{margin:0;background:#e9eaec}.bar{text-align:center;padding:10px;font:14px Arial}.bar a,.bar button{margin:0 4px;padding:8px 14px;border:1px solid #bbb;border-radius:8px;background:#fff;cursor:pointer;text-decoration:none;color:#222;font:14px Arial}img{display:block;width:100%;max-width:1000px;margin:0 auto;background:#fff}@media print{.bar{display:none}html,body{background:#fff}img{max-width:none;width:100%}}</style></head><body><div class="bar"><button onclick="print()">Cetak</button><a href="' + g.dataUrl + '" download="' + H(g.nama) + '">Unduh gambar</a></div><img src="' + g.dataUrl + '" alt="Kwitansi"></body></html>');
    w.document.close();
  }).catch((e) => { try { w.close(); } catch (_) { /* sudah tertutup */ } toast(e.message, 'galat'); });
}
async function bukaKwitansi(rec, opsi, el) {
  opsi = opsi || {};
  if (!rec || !rec.buku || !rec.buku.id) { toast('Catatan ini belum masuk buku utama.', 'galat'); return; }
  if (!window.LZKwitansi) { toast('Pembuat kwitansi belum termuat, coba lagi sebentar lagi.', 'galat'); return; }
  let res;
  try { res = await lazRpc('apiFundKwitansi', [rec.buku.id]); } catch (e) { toast(e.message, 'galat'); return; }
  const d = res.data;
  if (!d) { toast('Data kwitansi tidak ditemukan.', 'galat'); return; }
  const s = Object.assign({}, res.settings, { __linkDonatur: res.linkDonatur ? location.origin + res.linkDonatur : '' });
  const telepon = d.telepon || rec.donaturTelepon || '';
  modal('Kwitansi donasi', `
    <div class="kw-pop">${opsi.baru ? '<div class="kw-ok">Donasi tersimpan di buku utama.</div>' : ''}
      <div class="kw-prev"><img id="kwPrev" alt="Pratinjau kwitansi"><div class="kw-prev-ket" id="kwPrevKet">Menyiapkan kwitansi...</div></div>
      <div class="field"><label>Nomor WhatsApp</label><input id="kwNomor" inputmode="tel" placeholder="0812 3456 7890" value="${H(telepon)}"></div>
      <div class="field"><label>Ucapan terima kasih</label><textarea id="kwTeks" rows="6"></textarea></div>
    </div>`, (wadah) => {
    const mc = $('#modalCard'); if (mc) mc.classList.add('kw-modal');
    $('#kwTeks', wadah).value = window.LZKwitansi.pesan(d, s);
    let gambar = null;
    const dk = Object.assign({}, d, { __verifikasi: window.location.host + '/public.html?kwitansi=' + encodeURIComponent(d.noKwitansi || d.id) });
    window.LZKwitansi.png(dk, s).then((g) => {
      gambar = g; $('#kwPrev', wadah).src = g.dataUrl;
      $('#kwPrev', wadah).onclick = (ev) => ev.target.classList.toggle('kw-besar');
      $('#kwPrevKet', wadah).textContent = 'Ketuk gambar untuk memperbesar (' + Math.round(g.base64.length * 0.75 / 1024) + ' KB).';
    }).catch(() => { const k = $('#kwPrevKet', wadah); if (k) k.textContent = 'Pratinjau gagal dibuat.'; });
    $('#kwTidak').onclick = () => { tutupModal(); if (el) halaman[negara.halaman] && halaman[negara.halaman].gambar && halaman[negara.halaman].gambar(el); };
    $('#kwCetak').onclick = () => cetakKwitansi(d, s);
    $('#kwKirim').onclick = async () => {
      const nomor = $('#kwNomor').value, teks = $('#kwTeks').value.trim(), btn = $('#kwKirim');
      if (!nomorSah(nomor)) { toast('Isi nomor WhatsApp yang sah, mis. 0812 3456 7890', 'galat'); $('#kwNomor').focus(); return; }
      if (!teks) { toast('Ucapan tidak boleh kosong', 'galat'); return; }
      if (!gambar) { toast('Tunggu sebentar, kwitansi sedang disiapkan', 'galat'); return; }
      btn.disabled = true; btn.textContent = 'Mengirim...';
      try {
        const j = await rpc('kwitansi.kirim', { himpunanId: rec.id, nama: d.namaDonatur, nomor, alamat: d.alamat, teks, base64: gambar.base64, tipe: gambar.tipe, namaBerkas: gambar.nama, paksa: Boolean(opsi.paksa) });
        tutupModal();
        toast(j.sudah ? j.pesan : (j.pesan || 'Kwitansi masuk antrean WhatsApp'));
      } catch (e) { btn.disabled = false; btn.innerHTML = KW_WA + ' Kirim'; toast(e.message, 'galat'); }
    };
  }, `<button type="button" class="btn btn-ghost" id="kwTidak">Nanti</button>
      <button type="button" class="btn btn-ghost" id="kwCetak">Cetak</button>
      <button type="button" class="btn btn-primary" id="kwKirim">${KW_WA} Kirim</button>`);
}

/* ------------------------------------------------------------ Baca kwitansi (OCR)
   Memakai /api/ocr yang sama dengan Penghimpunan utama. Hasilnya USULAN:
   hanya mengisi kolom yang belum disentuh petugas, ditandai hijau (kuning bila
   ragu), dan tetap harus diperiksa sebelum disimpan. Fotonya tidak disimpan. */
const IKON_BACA = '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M23 19a2 2 0 0 1-2 2H3a2 2 0 0 1-2-2V8a2 2 0 0 1 2-2h4l2-3h6l2 3h4a2 2 0 0 1 2 2Z"/><circle cx="12" cy="13" r="4"/></svg>';
function kecilkanDataUrl(dataUrl, maks) {
  maks = maks || 1600;
  return new Promise((ok) => {
    const im = new Image();
    im.onload = () => {
      const w = im.naturalWidth || im.width, h = im.naturalHeight || im.height;
      if (!w || !h) return ok(dataUrl);
      const r = Math.min(1, maks / Math.max(w, h));
      if (r >= 1 && dataUrl.indexOf('data:image/jpeg') === 0) return ok(dataUrl);
      const c = document.createElement('canvas'); c.width = Math.round(w * r); c.height = Math.round(h * r);
      c.getContext('2d').drawImage(im, 0, 0, c.width, c.height);
      try { ok(c.toDataURL('image/jpeg', 0.82)); } catch (_) { ok(dataUrl); }
    };
    im.onerror = () => ok(dataUrl);
    im.src = dataUrl;
  });
}
async function ocrKwitansi(gambar) {
  const res = await fetch('/api/ocr', { method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ aksi: 'baca', token: tokenLaz(), gambar,
      pilihan: { jenisDana: JENIS_DANA, subJenis: SUBJENIS, metode: METODE, pilar: PILAR_TERIKAT } }) });
  let j; try { j = await res.json(); } catch (_) { throw new Error('Balasan server tidak dikenali'); }
  if (j.__error) throw new Error(j.__error);
  return j.result;
}
function pasangBacaKwitansi(wadah, f) {
  const info = $('#faBacaInfo', wadah), berkas = $('#faBerkas', wadah);
  if (!berkas) return;
  const tandai = (node, ragu) => { const w = node && node.closest ? node.closest('.field') : null; if (!w) return; w.classList.add('fa-ai'); w.classList.toggle('fa-ragu', !!ragu); const lepas = () => { w.classList.remove('fa-ai', 'fa-ragu'); node.removeEventListener('input', lepas); node.removeEventListener('change', lepas); }; node.addEventListener('input', lepas); node.addEventListener('change', lepas); };
  const set = (node, nilai) => { node.value = nilai; node.dispatchEvent(new Event('input', { bubbles: true })); node.dispatchEvent(new Event('change', { bubbles: true })); };
  berkas.onchange = async (ev) => {
    const file = ev.target.files && ev.target.files[0]; if (!file) return;
    info.textContent = 'Membaca kwitansi...';
    const awal = { jumlah: f.inp.value, jenis: f.jenisEl.value, sub: f.subEl.value, pilar: f.pilarEl.value };
    const catatanEl = $('[name=catatan]', wadah);
    try {
      const url = await new Promise((ok, no) => { const fr = new FileReader(); fr.onload = () => ok(String(fr.result)); fr.onerror = () => no(new Error('Gambar tidak bisa dibuka')); fr.readAsDataURL(file); });
      const h = await ocrKwitansi(await kecilkanDataUrl(url));
      if (!h || !h.terbaca) { info.textContent = 'Tulisan belum terbaca. Isi manual sambil melihat foto.'; return; }
      const isi = h.isi || {}, ragu = h.raguRagu || [];
      let n = 0;
      /* Hanya kolom yang belum diubah petugas selama menunggu. */
      if (isi.jumlah && f.inp.value === awal.jumlah) { set(f.inp, String(isi.jumlah)); tandai(f.inp, ragu.includes('jumlah')); n++; }
      if (isi.jenisDana && JENIS_DANA.includes(isi.jenisDana) && f.jenisEl.value === awal.jenis) {
        f.jenisEl.value = isi.jenisDana; f.isiDetail(); f.jenisEl.dispatchEvent(new Event('change', { bubbles: true })); tandai(f.jenisEl, ragu.includes('jenisDana')); n++;
        if (isi.subJenis && (SUBJENIS[isi.jenisDana] || []).includes(isi.subJenis)) {
          f.subEl.value = isi.subJenis; f.terapkanPilar(); f.subEl.dispatchEvent(new Event('change', { bubbles: true })); tandai(f.subEl, ragu.includes('subJenis')); n++;
          if (isi.pilar && PILAR_TERIKAT.includes(isi.pilar) && /terikat/i.test(isi.subJenis)) { f.pilarEl.value = isi.pilar; f.pilarEl.dispatchEvent(new Event('change', { bubbles: true })); tandai(f.pilarEl, ragu.includes('pilar')); n++; }
        }
      }
      const metodeEl = $('[name=metode]', wadah);
      if (isi.metode && metodeEl && [...metodeEl.options].some((o) => o.value === isi.metode || o.textContent === isi.metode)) { set(metodeEl, isi.metode); tandai(metodeEl, ragu.includes('metode')); n++; }
      const ket = [isi.namaDonatur ? 'a.n. ' + isi.namaDonatur : '', isi.noKwitansi ? 'No. ' + isi.noKwitansi : ''].filter(Boolean).join(', ');
      if (ket && catatanEl && !catatanEl.value) { catatanEl.value = ket; tandai(catatanEl, false); }
      info.textContent = n ? n + ' isian terbaca, mohon diperiksa sebelum disimpan.' : 'Tidak ada isian baru yang bisa diisikan.';
    } catch (e) { info.textContent = e.message || 'Pembacaan gagal.'; }
    berkas.value = '';
  };
}
/* Donasi sudah tercatat di Fundraising tetapi gagal masuk buku utama (jaringan, izin, dll.): jangan dibiarkan diam. */
function gagalKeBuku(rec, pesan, el) {
  modal('Belum masuk buku utama', `
    <p style="font-size:14px;line-height:1.55">Donasi <b>${H(rec.donaturNama)}</b> (${rupiah(rec.jumlah)}) sudah tercatat di Fundraising, tetapi belum masuk buku utama.</p>
    <p class="muted" style="font-size:13px;line-height:1.5;margin-top:8px">${H(pesan)}</p>`, null,
  `<button type="button" class="btn" id="gbTutup">Nanti</button>
   <button type="button" class="btn btn-primary" id="gbUlang">Coba lagi</button>`);
  $('#gbTutup').onclick = tutupModal;
  $('#gbUlang').onclick = async () => {
    try {
      const h = await rpc('ambil.tulisBuku', { himpunanId: rec.id });
      tutupModal(); toast(h.pesan); bukaKwitansi(h.rec, { baru: true }, el);
    } catch (e) { toast(e.message, 'galat'); }
  };
}


/* ------------------------------------------------------------ Impor donatur
   Teks atau berkas (txt, csv, xlsx): satu baris satu donatur, urutan
   nama, alamat, nomor, jadwal. Diperiksa dulu di server, baru disimpan. */
function muatXlsx() {
  if (window.XLSX) return Promise.resolve();
  return new Promise((ok, gagal) => {
    const sk = document.createElement('script'); sk.src = '/js/vendor/xlsx.full.min.js';
    sk.onload = () => ok(); sk.onerror = () => gagal(new Error('Pembaca Excel gagal dimuat'));
    document.head.appendChild(sk);
  });
}
async function bacaBerkasDonatur(f) {
  if (/\.(xlsx|xls)$/i.test(f.name)) {
    await muatXlsx();
    const wb = window.XLSX.read(await f.arrayBuffer(), { type: 'array', cellDates: false });
    const lembar = wb.Sheets[wb.SheetNames[0]];
    return window.XLSX.utils.sheet_to_json(lembar, { header: 1, raw: false, defval: '' })
      .map((r) => r.map((x) => String(x).replace(/[\t\r\n]+/g, ' ').trim()).join('\t')).join('\n');
  }
  return await f.text();
}
function imporDonatur(el) {
  modal('Impor donatur', `
    <div class="field"><label>Tempel teks atau pilih berkas</label>
      <textarea id="idTeks" rows="7" placeholder="Nama, Alamat, Nomor, Jadwal&#10;Budi Santoso, Jl. Mawar 3 Bantul, 0812 3456 7890, 15 Oktober 2026&#10;Siti Aminah; Sewon; 0813 1111 2222; setiap Senin"></textarea>
      <div class="muted" style="font-size:12px;margin-top:4px">Satu baris satu donatur. Urutan: nama, alamat, nomor, jadwal. Nomor boleh dikosongkan. Pemisah boleh koma, titik koma, atau tab. Jadwal boleh dikosongkan (contoh: 15 Oktober 2026, setiap Senin, tanggal 5). Lokasi di peta bisa ditandai belakangan lewat tombol ubah.</div></div>
    <div class="field"><input type="file" id="idBerkas" accept=".txt,.csv,.tsv,.xlsx,.xls"></div>
    <div id="idHasil"></div>`, (wadah) => {
    let siap = false;
    const hasil = $('#idHasil', wadah);
    const periksa = async () => {
      const teks = $('#idTeks', wadah).value;
      if (!teks.trim()) { toast('Isi teks atau pilih berkas dulu', 'galat'); return; }
      const tb = $('#idPeriksa'); tb.disabled = true;
      try {
        const h = await rpc('donatur.impor', { teks, simpan: false });
        const tag = { baru: '<span class="badge green">baru</span>', ada: '<span class="badge amber">dilewati</span>', galat: '<span class="badge red">masalah</span>' };
        hasil.innerHTML = `<p style="font-size:13px;margin:6px 0"><b>${h.ringkas.baru}</b> baru, ${h.ringkas.ada} dilewati, ${h.ringkas.galat} bermasalah dari ${h.ringkas.total} baris.</p>
          <div style="max-height:220px;overflow:auto"><table><thead><tr><th>Nama</th><th>Alamat</th><th>Nomor</th><th>Jadwal</th><th></th></tr></thead><tbody>${h.baris.map((b) => `<tr>
            <td>${H(b.nama)}</td><td>${H(b.alamat)}</td><td>${H(b.telepon)}</td>
            <td style="font-size:12px">${b.jadwal ? H(fmtTanggal(b.jadwal.tanggal)) + (b.jadwal.ulang !== 'sekali' ? ' · ' + H(b.jadwal.ulang) : '') : '<span class="muted">—</span>'}</td>
            <td>${tag[b.status]}${b.alasan ? `<div class="muted" style="font-size:11px">${H(b.alasan)}</div>` : ''}</td></tr>`).join('')}</tbody></table></div>`;
        siap = h.ringkas.baru > 0;
        const sb = $('#idSimpan'); sb.disabled = !siap; sb.textContent = siap ? `Simpan ${h.ringkas.baru} donatur` : 'Tidak ada yang baru';
      } catch (e) { toast(e.message, 'galat'); }
      tb.disabled = false;
    };
    $('#idBerkas', wadah).onchange = async (ev) => {
      const f = ev.target.files && ev.target.files[0]; if (!f) return;
      try { $('#idTeks', wadah).value = await bacaBerkasDonatur(f); periksa(); } catch (e) { toast(e.message, 'galat'); }
    };
    $('#idTeks', wadah).oninput = () => { siap = false; const sb = $('#idSimpan'); if (sb) { sb.disabled = true; sb.textContent = 'Simpan'; } };
    $('#idPeriksa').onclick = periksa;
    $('#idBatal').onclick = tutupModal;
    $('#idSimpan').onclick = async () => {
      if (!siap) return;
      const sb = $('#idSimpan'); sb.disabled = true; sb.textContent = 'Menyimpan...';
      try {
        const h = await rpc('donatur.impor', { teks: $('#idTeks', wadah).value, simpan: true });
        tutupModal(); toast(h.pesan); halaman.donatur.gambar(el);
      } catch (e) { sb.disabled = false; sb.textContent = 'Simpan'; toast(e.message, 'galat'); }
    };
  }, `<button type="button" class="btn" id="idBatal">Batal</button>
      <button type="button" class="btn" id="idPeriksa">Periksa</button>
      <button type="button" class="btn btn-primary" id="idSimpan" disabled>Simpan</button>`);
}
// ------------------------------------------------------------ Donatur
halaman.donatur = {
  judul: 'Donatur',
  sub: 'Basis data donatur dan jadwal pengambilannya',
  saring: { cari: '', grup: '', halaman: 1 },
  async gambar(el) {
    const s = halaman.donatur.saring;
    const bolehUbah = bisa('donatur.ubah');
    const t = tandai('donatur', bisa('donatur.hapus'));
    const tersaring = Boolean(s.cari || s.grup);

    el.innerHTML = `
      <div class="table-wrap">
        <div class="toolbar">
          <input id="cariD" class="search" value="${H(s.cari)}" placeholder="Cari nama, nomor, atau alamat…">
          <span style="width:190px;flex:none"><select id="grupD"></select></span>
          ${bolehUbah ? '<button id="imporD" class="btn">Impor</button><button id="tambahD" class="btn btn-primary">+ Donatur</button>' : ''}
        </div>
        <div id="tabelD">${rangka(6)}</div>
      </div>`;

    let d;
    try { d = await rpc('donatur.daftar', s); } catch (e) { $('#tabelD', el).innerHTML = galatKotak(e.message); return; }

    $('#grupD', el).innerHTML = '<option value="">Semua grup</option>'
      + (d.grup || []).map((g) => `<option value="${H(g.nama)}" ${s.grup === g.nama ? 'selected' : ''}>${H(g.nama)} (${g.jumlah})</option>`).join('');
    $('#grupD', el).onchange = (ev) => { s.grup = ev.target.value; s.halaman = 1; halaman.donatur.gambar(el); };
    let jeda;
    $('#cariD', el).oninput = (ev) => { clearTimeout(jeda); jeda = setTimeout(() => { s.cari = ev.target.value; s.halaman = 1; halaman.donatur.gambar(el); }, 300); };

    const halamanTotal = Math.max(1, Math.ceil(d.total / d.perHalaman));
    $('#tabelD', el).innerHTML = d.baris.length ? stripTandai(t, tombolHapusSemua(d.total, 'donatur', tersaring)) + `
      <table><thead><tr>${t.th}<th>Nama</th><th>Nomor</th><th>Grup</th><th>Jadwal</th><th></th></tr></thead>
      <tbody>${d.baris.map((k) => {
        const j = k.jadwal;
        const jadwalTxt = j ? `${fmtTanggal(j.tanggal)}${j.ulang && j.ulang !== 'sekali' ? ' · ' + j.ulang : ''}` : '<span class="muted">—</span>';
        return `<tr>
          ${t.td(k.id)}
          <td style="font-weight:600">${H(k.nama)}${d.lihatSemua ? '' : ''}</td>
          <td class="muted">${k.telepon ? H(k.telepon) : "—"}</td>
          <td><div class="row" style="gap:4px;flex-wrap:wrap">${(k.grup || []).map((g) => `<span class="badge blue">${H(g)}</span>`).join('') || '<span class="muted">—</span>'}</div></td>
          <td style="font-size:12px">${jadwalTxt}</td>
          <td class="actions-cell" style="white-space:nowrap;text-align:right">
            ${tombolRute(k.lokasi, { kelas: 'btn btn-ghost btn-sm' })}
            ${bolehUbah ? `<button data-jadwal="${k.id}" class="btn btn-ghost btn-sm">jadwal</button>
            <button data-ubahd="${k.id}" class="btn btn-ghost btn-sm">ubah</button>` : ''}
            ${bisa('donatur.hapus') ? `<button data-hapusd="${k.id}" class="btn btn-ghost btn-sm" style="color:var(--red)">hapus</button>` : ''}
          </td></tr>`;
      }).join('')}</tbody></table>
      <div class="toolbar" style="border-bottom:none;border-top:1px solid var(--border)">
        <p class="muted" style="flex:1;font-size:11.5px">${fmtAngka(d.total)} donatur${d.lihatSemua ? ' (semua fundraiser)' : ''} · halaman ${d.halaman} dari ${halamanTotal}</p>
        <button id="sebelumD" ${d.halaman <= 1 ? 'disabled' : ''} class="btn btn-sm">Sebelumnya</button>
        <button id="sesudahD" ${d.halaman >= halamanTotal ? 'disabled' : ''} class="btn btn-sm">Berikutnya</button>
      </div>` : kosong('Belum ada donatur. Tambahkan donatur pertama dengan tombol "+ Donatur".', '👥');

    const sb = $('#sebelumD', el); if (sb) sb.onclick = () => { s.halaman--; halaman.donatur.gambar(el); };
    const ss = $('#sesudahD', el); if (ss) ss.onclick = () => { s.halaman++; halaman.donatur.gambar(el); };
    const tb = $('#tambahD', el); if (tb) tb.onclick = () => formDonatur(null, el);
    const ib = $('#imporD', el); if (ib) ib.onclick = () => imporDonatur(el);
    $$('[data-ubahd]', el).forEach((b) => b.onclick = () => formDonatur(d.baris.find((x) => x.id === b.dataset.ubahd), el));
    $$('[data-jadwal]', el).forEach((b) => b.onclick = () => formJadwal(d.baris.find((x) => x.id === b.dataset.jadwal), el));
    $$('[data-hapusd]', el).forEach((b) => b.onclick = () => {
      const k = d.baris.find((x) => x.id === b.dataset.hapusd);
      konfirmasi('Hapus donatur?', `${k.nama} dan jadwalnya dihapus. Catatan penghimpunan yang sudah tercatat tetap ada.`, async () => {
        try { await rpc('donatur.hapus', { id: k.id }); toast('Donatur dihapus.'); halaman.donatur.gambar(el); }
        catch (e) { toast(e.message, 'galat'); }
      }, 'Ya, hapus');
    });

    pasangTandai(el, t, {
      satuan: 'donatur', tindakanBanyak: 'donatur.hapusBanyak',
      muat: () => halaman.donatur.gambar(el),
      semua: {
        tindakan: 'donatur.hapusSemua', jumlah: d.total,
        data: { cari: s.cari, grup: s.grup },
        judul: tersaring ? 'Hapus semua hasil ini' : 'Hapus seluruh donatur',
        catatan: d.lihatSemua ? 'Sebagai koordinator, ini menghapus donatur milik SEMUA fundraiser yang cocok.' : 'Hanya donatur milik akun Anda.',
        rincian: ['Catatan penghimpunan yang sudah tercatat <strong>tidak</strong> ikut terhapus.'],
      },
    });
  },
};

function formDonatur(k, el) {
  let pemilih = null;
  modal(k ? 'Ubah donatur' : 'Donatur baru', `
    <form id="fd">
      <div class="grid-2">
        <div class="field"><label>Nama lengkap <span style="color:var(--red)">*</span></label>
          <input name="nama" required value="${k ? H(k.nama) : ''}"></div>
        <div class="field"><label>No HP / WA <span class="muted" style="font-weight:400">(opsional)</span></label>
          <input name="telepon" inputmode="tel" value="${k ? H(k.telepon) : ''}" placeholder="08xxxxxxxxxx"></div>
      </div>
      <div id="petaWadah"></div>
      <div class="field"><label>Grup (pisahkan dengan koma)</label>
        <input name="grup" value="${k ? H((k.grup || []).join(', ')) : ''}" placeholder="mis. Rutin, Ramadan"></div>
      <div class="field"><label>Catatan (opsional)</label>
        <textarea name="catatan" rows="2">${k ? H(k.catatan || '') : ''}</textarea></div>
    </form>`, (wadah) => {
    pemilih = pemilihLokasi($('#petaWadah', wadah), k ? k.lokasi : null);
    $('#fdBatal').onclick = () => { if (pemilih) pemilih.hancurkan(); tutupModal(); };
    $('#fd', wadah).onsubmit = async (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.target);
      const lok = pemilih.nilai();
      if (lok.lat == null || lok.lng == null) { toast('Tandai lokasi dulu — tekan "Lokasi saya" atau geser pin.', 'galat'); return; }
      const data = {
        nama: f.get('nama'), telepon: f.get('telepon'),
        grup: f.get('grup'), catatan: f.get('catatan'),
        lokasi: { lat: lok.lat, lng: lok.lng, alamat: lok.alamat },
      };
      if (k) data.id = k.id;
      try {
        await rpc('donatur.simpan', data);
        if (pemilih) pemilih.hancurkan();
        tutupModal();
        toast(k ? 'Donatur diperbarui.' : 'Donatur ditambahkan.');
        /* Yang digambar ulang adalah halaman yang SEDANG dibuka. Dulu selalu
           daftar donatur — dan begitu formulir ini dipanggil dari pintasan di
           dasbor, dasbornya berubah sendiri jadi daftar donatur. */
        if (negara.halaman === 'donatur') halaman.donatur.gambar(el);
        else buka(negara.halaman);
      } catch (e) { toast(e.message, 'galat'); }
    };
  }, `<button type="button" id="fdBatal" class="btn">Batal</button>
      <button type="submit" form="fd" class="btn btn-primary">Simpan donatur</button>`);
}

function formJadwal(k, el) {
  const j = k.jadwal || {};
  modal(`Jadwal pengambilan — ${k.nama}`, `
    <form id="fj">
      <div class="grid-2">
        <div class="field"><label>Tanggal</label>
          <input type="date" name="tanggal" value="${j.tanggal || tglHariIni()}"></div>
        <div class="field"><label>Ulang</label>
          <select name="ulang">
            <option value="sekali" ${j.ulang === 'sekali' || !j.ulang ? 'selected' : ''}>Sekali</option>
            <option value="mingguan" ${j.ulang === 'mingguan' ? 'selected' : ''}>Mingguan (hari sama)</option>
            <option value="bulanan" ${j.ulang === 'bulanan' ? 'selected' : ''}>Bulanan (tanggal sama)</option>
          </select></div>
      </div>
      <div class="field"><label>Catatan jadwal (opsional)</label>
        <input name="catatan" value="${H(j.catatan || '')}" placeholder="mis. sore selepas ashar"></div>
      <p class="muted" style="font-size:11.5px">Kosongkan tanggal lalu simpan untuk menghapus jadwal.</p>
    </form>`, (wadah) => {
    $('#fjBatal').onclick = tutupModal;
    $('#fjHapus').onclick = async () => {
      try { await rpc('donatur.jadwal', { id: k.id, jadwal: null }); tutupModal(); toast('Jadwal dihapus.'); halaman.donatur.gambar(el); }
      catch (e) { toast(e.message, 'galat'); }
    };
    $('#fj', wadah).onsubmit = async (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.target);
      const tanggal = f.get('tanggal');
      const jadwal = tanggal ? { tanggal, ulang: f.get('ulang'), catatan: f.get('catatan') } : null;
      try { await rpc('donatur.jadwal', { id: k.id, jadwal }); tutupModal(); toast('Jadwal disimpan.'); halaman.donatur.gambar(el); }
      catch (e) { toast(e.message, 'galat'); }
    };
  }, `<button type="button" id="fjHapus" class="btn" style="color:var(--red)">Hapus jadwal</button>
      <button type="button" id="fjBatal" class="btn">Batal</button>
      <button type="submit" form="fj" class="btn btn-primary">Simpan</button>`);
}

// ------------------------------------------------------------ Penghimpunan
halaman.himpunan = {
  judul: 'Penghimpunan',
  sub: 'Catatan tiap donasi yang diambil di lapangan',
  saring: { dari: '', sampai: '', status: '', cari: '', fundraiser: '', halaman: 1 },
  async gambar(el) {
    const s = halaman.himpunan.saring;
    el.innerHTML = `
      <div class="table-wrap">
        <div class="toolbar fund-alat" style="flex-wrap:wrap;gap:8px">
          <input id="cariH" class="search" value="${H(s.cari)}" placeholder="Cari donatur / peruntukan…" style="flex:1;min-width:160px">
          <input type="date" id="dariH" class="search" value="${H(s.dari)}" style="width:auto" title="Dari tanggal">
          <input type="date" id="sampaiH" class="search" value="${H(s.sampai)}" style="width:auto" title="Sampai tanggal">
          <span style="width:150px;flex:none"><select id="statusH">
            <option value="">Semua status</option>
            <option value="diambil" ${s.status === 'diambil' ? 'selected' : ''}>Berisi</option>
            <option value="kosong" ${s.status === 'kosong' ? 'selected' : ''}>Kosong</option>
          </select></span>
          ${kotakPilihFundraiser('fundraiserH', s.fundraiser)}
        </div>
        <div id="tabelH">${rangka(6)}</div>
      </div>`;

    let d;
    try { d = await rpc('himpunan.daftar', s); } catch (e) { $('#tabelH', el).innerHTML = galatKotak(e.message); return; }

    $('#statusH', el).onchange = (ev) => { s.status = ev.target.value; s.halaman = 1; halaman.himpunan.gambar(el); };
    isiPilihFundraiser(el, 'fundraiserH', s.fundraiser, (v) => {
      s.fundraiser = v; s.halaman = 1; halaman.himpunan.gambar(el);
    });
    $('#dariH', el).onchange = (ev) => { s.dari = ev.target.value; s.halaman = 1; halaman.himpunan.gambar(el); };
    $('#sampaiH', el).onchange = (ev) => { s.sampai = ev.target.value; s.halaman = 1; halaman.himpunan.gambar(el); };
    let jeda;
    $('#cariH', el).oninput = (ev) => { clearTimeout(jeda); jeda = setTimeout(() => { s.cari = ev.target.value; s.halaman = 1; halaman.himpunan.gambar(el); }, 300); };

    const halamanTotal = Math.max(1, Math.ceil(d.total / d.perHalaman));
    const bolehHapus = bisa('himpunan.hapus');
    $('#tabelH', el).innerHTML = `
      <div class="strip-tandai" style="justify-content:flex-start;gap:16px">
        <span class="bt-jumlah">${fmtAngka(d.ringkas.berhasil)} berisi · ${fmtAngka(d.ringkas.kosong)} kosong</span>
        <span style="font-weight:800;color:var(--accent-d)">${rupiah(d.ringkas.total)}</span>
      </div>` + (d.baris.length ? `
      <table><thead><tr><th>Donatur</th><th>Peruntukan</th><th style="text-align:right">Nominal</th><th>Tanggal</th><th>Cocok</th><th></th></tr></thead>
      <tbody>${d.baris.map((r) => `<tr>
        <td><div style="font-weight:600">${H(r.donaturNama)}</div>
          <div class="muted" style="font-size:11px">${H(r.olehNama || '')}${r.fundraising ? ' · ' + H(r.fundraising) : ''}</div></td>
        <td>${r.status === 'kosong' ? '<span class="badge grey">kosong</span>' : H(r.peruntukan)}</td>
        <td style="text-align:right;font-weight:600">${r.status === 'kosong' ? '—' : rupiah(r.jumlah)}</td>
        <td class="muted" style="font-size:12px">${fmtTanggal(r.tanggal)}</td>
        <td>${r.cocok && r.cocok.sudah ? `<span class="badge green" title="Ref ${H(r.cocok.ref)}">✓ ${H(r.cocok.ref || 'cocok')}</span>` : '<span class="muted">—</span>'}</td>
        <td class="actions-cell" style="text-align:right;white-space:nowrap">${r.status === 'diambil' && r.buku && r.buku.id && bisa('ambil.catat') ? `<button data-kwh="${r.id}" class="btn btn-ghost btn-sm" title="Kwitansi dan kirim ke WhatsApp">${KW_WA} Kwitansi</button>` : ''}${bolehHapus ? `<button data-hapush="${r.id}" class="btn btn-ghost btn-sm" style="color:var(--red)">hapus</button>` : ''}</td>
      </tr>`).join('')}</tbody></table>
      <div class="toolbar" style="border-bottom:none;border-top:1px solid var(--border)">
        <p class="muted" style="flex:1;font-size:11.5px">${fmtAngka(d.total)} catatan · halaman ${d.halaman} dari ${halamanTotal}</p>
        <button id="sebelumH" ${d.halaman <= 1 ? 'disabled' : ''} class="btn btn-sm">Sebelumnya</button>
        <button id="sesudahH" ${d.halaman >= halamanTotal ? 'disabled' : ''} class="btn btn-sm">Berikutnya</button>
      </div>` : kosong('Belum ada catatan penghimpunan pada rentang ini.', '📄'));

    const sb = $('#sebelumH', el); if (sb) sb.onclick = () => { s.halaman--; halaman.himpunan.gambar(el); };
    const ss = $('#sesudahH', el); if (ss) ss.onclick = () => { s.halaman++; halaman.himpunan.gambar(el); };
    $$('[data-kwh]', el).forEach((b) => b.onclick = () => bukaKwitansi(d.baris.find((x) => x.id === b.dataset.kwh), {}, el));
    $$('[data-hapush]', el).forEach((b) => b.onclick = () => {
      const r = d.baris.find((x) => x.id === b.dataset.hapush);
      konfirmasi('Hapus catatan ini?', `Catatan donasi ${r.donaturNama} (${r.status === 'kosong' ? 'kosong' : rupiah(r.jumlah)}) dihapus. ${r.buku && r.buku.id ? `Baris di buku utama (${r.buku.noKwitansi}) tetap ada; hapus di menu Penghimpunan bila memang salah.` : 'Buku utama tidak ikut berubah.'}`, async () => {
        try { await rpc('himpunan.hapus', { id: r.id }); toast('Catatan dihapus.'); halaman.himpunan.gambar(el); }
        catch (e) { toast(e.message, 'galat'); }
      }, 'Ya, hapus');
    });
  },
};

// ------------------------------------------------------------ Cocokkan
/* ============================================================ PENYARING FUNDRAISER
 *
 * Satu daftar, dipakai empat halaman. Diambil sekali lalu disimpan, karena
 * daftar orang tidak berubah sepanjang satu kali buka halaman, sedangkan
 * berpindah tanggal bisa terjadi sepuluh kali semenit.
 *
 * Yang TIDAK dilakukan: menyaring di sisi tampilan. Penyaringnya dikirim ke
 * server dan server yang mempersempit lingkupnya. Menyaring di sini berarti
 * data seluruh fundraiser tetap diunduh ke peramban siapa pun yang membuka
 * halaman, dan "tidak ditampilkan" bukan pengaman.
 */
let daftarFundraiserTersimpan = null;

async function daftarFundraiser() {
  if (daftarFundraiserTersimpan) return daftarFundraiserTersimpan;
  try {
    const d = await rpc('fundraiser.daftar', {});
    daftarFundraiserTersimpan = d.baris || [];
  } catch (_) {
    /* Bukan alasan menggagalkan halamannya: penyaringnya saja yang tidak
       muncul, dan halaman tetap memperlihatkan seluruh data seperti biasa. */
    daftarFundraiserTersimpan = [];
  }
  return daftarFundraiserTersimpan;
}

function kotakPilihFundraiser(id, terpilih) {
  if (!negara.lihatSemua) return '';
  return `<span style="width:190px;flex:none"><select id="${id}">
    <option value="">Semua fundraiser</option>
  </select></span>`;
}

async function isiPilihFundraiser(el, id, terpilih, saatUbah) {
  const kotak = $('#' + id, el);
  if (!kotak) return;
  const baris = await daftarFundraiser();
  kotak.innerHTML = '<option value="">Semua fundraiser</option>'
    + baris.map((b) => `<option value="${H(b.userId)}" ${b.userId === terpilih ? 'selected' : ''}>${H(b.nama)}</option>`).join('');
  kotak.onchange = (ev) => saatUbah(ev.target.value);
}

// ------------------------------------------------------------ Fundraiser
/* DAFTAR PENGGALANG DANA, SATU BARIS PER ORANG.
 *
 * Superadmin sebenarnya sudah melihat data semua orang di halaman Donatur,
 * Penghimpunan, dan Cocokkan. Masalahnya semua tercampur jadi satu daftar
 * panjang, sehingga pertanyaan yang paling sering ditanyakan pengurus tidak
 * bisa dijawab tanpa memindai ratusan baris sambil menghitung sendiri: "Pak
 * Slamet bulan ini dapat berapa, dan apakah setorannya sudah masuk buku kas?"
 *
 * ANGKA YANG DITARUH PALING MENONJOL adalah rupiah yang BELUM cocok, bukan
 * total yang terkumpul. Total yang besar tidak berarti apa-apa kalau
 * setengahnya belum bisa dipertanggungjawabkan ke buku kas, dan angka itulah
 * yang perlu ditindaklanjuti hari ini.
 */
halaman.fundraiser = {
  judul: 'Fundraiser',
  sub: 'Semua penggalang dana beserta setorannya',
  saring: { dari: '', sampai: '', buka: '' },

  async gambar(el) {
    const s = halaman.fundraiser.saring;
    el.innerHTML = rangka(6);

    let d;
    try { d = await rpc('fundraiser.daftar', { dari: s.dari, sampai: s.sampai }); }
    catch (e) { el.innerHTML = galatKotak(e.message); return; }
    daftarFundraiserTersimpan = d.baris || [];

    const r = d.ringkas || {};
    el.innerHTML = `
      <div class="toolbar fund-alat" style="gap:8px;flex-wrap:wrap;align-items:center;margin-bottom:14px">
        <span style="width:260px;flex:none">${rentangHTML('rtFund', s.dari, s.sampai, { kosong: 'Semua tanggal' })}</span>
        <span class="muted" style="font-size:12px">${fmtAngka(r.orang || 0)} orang</span>
      </div>
      ${d.galatUsers ? `<div class="card" style="border-color:var(--amber,#d97706)">
        <strong>Daftar akun tidak terbaca:</strong> <span class="muted">${H(d.galatUsers)}.
        Angkanya tetap benar, hanya nama lengkapnya yang mungkin kurang.</span></div>` : ''}
      <div class="fund-kpi">
        <div class="kpi-v2 kpi-diam"><div class="muted" style="font-size:12px">Terkumpul</div>
          <div style="font-size:20px;font-weight:800">${rupiah(r.total || 0)}</div></div>
        <div class="kpi-v2 kpi-diam"><div class="muted" style="font-size:12px">Belum cocok</div>
          <div style="font-size:20px;font-weight:800;color:${(r.nilaiBelumCocok || 0) > 0 ? 'var(--red)' : 'var(--green,#059669)'}">${rupiah(r.nilaiBelumCocok || 0)}</div>
          <div class="muted" style="font-size:11px">${fmtAngka(r.belumCocok || 0)} catatan</div></div>
        <div class="kpi-v2 kpi-diam"><div class="muted" style="font-size:12px">Sudah cocok</div>
          <div style="font-size:20px;font-weight:800">${fmtAngka(r.sudahCocok || 0)}</div></div>
        <div class="kpi-v2 kpi-diam"><div class="muted" style="font-size:12px">Belum menyetor</div>
          <div style="font-size:20px;font-weight:800">${fmtAngka(r.belumMenyetor || 0)}</div>
          <div class="muted" style="font-size:11px">dari ${fmtAngka(r.orang || 0)} akun</div></div>
      </div>
      ${kartu(`
        <h3>Penggalang dana</h3>
        <div class="desc">Klik satu baris untuk melihat seluruh transaksinya.
          Akun yang sudah dibuatkan tetapi belum menyetor tetap ditampilkan.</div>
        ${(d.baris || []).length ? `<div class="table-wrap"><table>
          <thead><tr>
            <th>Nama</th><th>Nama fundraising</th>
            <th style="text-align:right">Kunjungan</th>
            <th style="text-align:right">Terkumpul</th>
            <th style="text-align:right">Belum cocok</th>
            <th>Terakhir</th><th></th>
          </tr></thead>
          <tbody>${d.baris.map((b) => `<tr data-buka="${H(b.userId)}" style="cursor:pointer">
            <td style="font-weight:600">${H(b.nama)}
              ${!b.aktif ? '<span class="badge grey" title="Akun dinonaktifkan">nonaktif</span>' : ''}
              ${!b.punyaAkun ? '<span class="badge amber" title="Akunnya sudah tidak ada, catatannya masih">akun terhapus</span>'
      : (!b.dicentang ? '<span class="badge amber" title="Centang modul fundraising sudah dicabut">akses dicabut</span>' : '')}
            </td>
            <td class="muted" style="font-size:12px">${H(b.namaFundraising || '—')}</td>
            <td style="text-align:right">${fmtAngka(b.berhasil)}<span class="muted" style="font-size:11px">/${fmtAngka(b.kunjungan)}</span></td>
            <td style="text-align:right;font-weight:600">${rupiah(b.total)}</td>
            <td style="text-align:right;font-weight:600;color:${b.nilaiBelumCocok > 0 ? 'var(--red)' : 'var(--muted)'}">
              ${b.nilaiBelumCocok > 0 ? rupiah(b.nilaiBelumCocok) : '—'}
              ${b.belumCocok ? `<div class="muted" style="font-size:11px">${fmtAngka(b.belumCocok)} catatan</div>` : ''}</td>
            <td class="muted" style="font-size:12px">${b.terakhir ? fmtTanggal(b.terakhir) : '—'}</td>
            <td style="text-align:right"><button class="btn btn-sm btn-ghost" data-buka2="${H(b.userId)}">lihat</button></td>
          </tr>`).join('')}</tbody></table></div>`
      : kosong('Belum ada akun fundraising yang dicentang.', '\u{1F465}')}
      `)}
      <div id="rincianF"></div>`;

    /* Satu tombol, satu kalender: klik tanggal awal lalu tanggal akhir, dengan
       pilihan cepat Hari ini / 3 hari / 7 hari di atasnya. Komponennya milik
       js/lz-ui.js, sama persis dengan yang dipakai halaman utama LAZDigital —
       bukan tiruan yang mirip. */
    rentangPasang('rtFund', {
      dari: s.dari, sampai: s.sampai,
      bolehKosong: true, kosong: 'Semua tanggal',
      onTerap: (dari, sampai) => {
        if (dari === s.dari && sampai === s.sampai) return;
        s.dari = dari; s.sampai = sampai;
        halaman.fundraiser.gambar(el);
      },
    });
    $$('[data-buka], [data-buka2]', el).forEach((x) => {
      x.onclick = (ev) => {
        ev.stopPropagation();
        const uid = x.dataset.buka || x.dataset.buka2;
        s.buka = s.buka === uid ? '' : uid;
        gambarRincianFundraiser(el);
      };
    });

    if (s.buka) await gambarRincianFundraiser(el);
  },
};

async function gambarRincianFundraiser(el) {
  const s = halaman.fundraiser.saring;
  const wadah = $('#rincianF', el);
  if (!wadah) return;
  if (!s.buka) { wadah.innerHTML = ''; return; }
  wadah.innerHTML = rangka(4);

  let d;
  try { d = await rpc('fundraiser.detail', { userId: s.buka, dari: s.dari, sampai: s.sampai }); }
  catch (e) { wadah.innerHTML = galatKotak(e.message); return; }

  const f = d.fundraiser;
  wadah.innerHTML = kartu(`
    <div style="display:flex;align-items:center;gap:12px;flex-wrap:wrap">
      ${f.foto ? `<img src="${H(f.foto)}" alt="" style="width:44px;height:44px;border-radius:50%;object-fit:cover">`
    : `<span class="fund-awal">${H(String(f.nama || '?').trim().charAt(0).toUpperCase())}</span>`}
      <div style="flex:1;min-width:150px">
        <h3 style="margin:0">${H(f.nama)}</h3>
        <div class="muted" style="font-size:12px">${H(f.namaFundraising || '—')}${f.telepon ? ' · ' + H(f.telepon) : ''}</div>
      </div>
      <button class="btn btn-sm" id="tutupF" type="button">Tutup</button>
    </div>
    <div class="fund-kpi" style="margin-top:12px">
      <div class="kpi-v2 kpi-diam"><div class="muted" style="font-size:12px">Terkumpul</div>
        <div style="font-size:18px;font-weight:800">${rupiah(f.total)}</div></div>
      <div class="kpi-v2 kpi-diam"><div class="muted" style="font-size:12px">Kunjungan</div>
        <div style="font-size:18px;font-weight:800">${fmtAngka(f.berhasil)}<span class="muted" style="font-size:12px">/${fmtAngka(f.kunjungan)}</span></div></div>
      <div class="kpi-v2 kpi-diam"><div class="muted" style="font-size:12px">Cocok otomatis</div>
        <div style="font-size:18px;font-weight:800">${fmtAngka(f.cocokOtomatis)}</div>
        <div class="muted" style="font-size:11px">${fmtAngka(f.cocokManual)} ditandai petugas</div></div>
      <div class="kpi-v2 kpi-diam"><div class="muted" style="font-size:12px">Belum cocok</div>
        <div style="font-size:18px;font-weight:800;color:${f.nilaiBelumCocok > 0 ? 'var(--red)' : 'var(--green,#059669)'}">${rupiah(f.nilaiBelumCocok)}</div></div>
    </div>
    ${(d.baris || []).length ? `<div class="table-wrap" style="margin-top:12px"><table>
      <thead><tr><th>Tanggal</th><th>Donatur</th><th>Peruntukan</th>
        <th style="text-align:right">Nominal</th><th>Cocok</th></tr></thead>
      <tbody>${d.baris.map((b) => `<tr>
        <td class="muted" style="font-size:12px">${fmtTanggal(b.tanggal)}</td>
        <td style="font-weight:600">${H(b.donaturNama)}</td>
        <td>${H(b.peruntukan || '—')}</td>
        <td style="text-align:right;font-weight:600">${b.status === 'diambil' ? rupiah(b.jumlah) : '<span class="muted">kosong</span>'}</td>
        <td>${lencanaCocok(b)}</td>
      </tr>`).join('')}</tbody></table></div>`
    : kosong('Belum ada catatan pada rentang ini.', '\u{1F9FE}')}`);

  const t = $('#tutupF', el);
  if (t) t.onclick = () => { s.buka = ''; gambarRincianFundraiser(el); };
  wadah.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

/* Lencana status cocok, dipakai halaman Fundraiser dan Cocokkan.
   Yang otomatis SENGAJA dibedakan warnanya dari yang ditandai petugas: kalau
   suatu saat aturan pencocokannya keliru, yang perlu diperiksa ulang harus
   bisa dikenali sekilas, bukan dengan membuka satu per satu. */
function lencanaCocok(b) {
  const c = b.cocok || {};
  if (!c.sudah) return '<span class="badge grey">belum</span>';
  if (c.otomatis) return `<span class="badge blue" title="Dicocokkan sistem: nama, nominal, dan tanggal sama persis">otomatis · ${H(c.ref || '')}</span>`;
  return `<span class="badge green" title="Ditandai ${H(c.oleh || 'petugas')}">✓ ${H(c.ref || 'cocok')}</span>`;
}

halaman.cocok = {
  judul: 'Cocokkan',
  sub: 'Pertemukan catatan fundraising dengan buku penghimpunan utama',
  saring: { dari: '', sampai: '', fundraiser: '' },
  /* Rentang yang pencocokan otomatisnya sudah dijalankan. Tanpa penanda ini,
     tiap penggambaran ulang memanggil pencocokan lagi — dan penggambaran ulang
     terjadi setiap kali satu baris ditandai. */
  sudahOtomatis: new Set(),
  async gambar(el) {
    const s = halaman.cocok.saring;
    el.innerHTML = rangka(5);
    let d;
    try { d = await rpc('cocok.daftar', s); } catch (e) { el.innerHTML = galatKotak(e.message); return; }

    /* PENCOCOKAN OTOMATIS DIJALANKAN SEKALI PER RENTANG, bukan dari dalam
       tindakan baca. Memindahkannya ke server di dalam cocok.daftar akan
       membuat sekadar MEMBUKA halaman mengubah pembukuan, dan pengguna yang
       hanya boleh melihat ikut menuliskannya tanpa pernah diberi hak itu. */
    const kunciRentang = [s.dari, s.sampai, s.fundraiser].join('|');
    if (bisa('cocok.tandai') && d.ringkas.siapOtomatis > 0
        && !halaman.cocok.sudahOtomatis.has(kunciRentang)) {
      halaman.cocok.sudahOtomatis.add(kunciRentang);
      try {
        const h = await rpc('cocok.otomatis', s);
        if (h.ditandai) toast(h.pesan);
        d = await rpc('cocok.daftar', s);
      } catch (e) { toast(e.message, 'galat'); }
    }

    const r = d.ringkas;
    const selisihWarna = r.selisih === 0 ? 'var(--green,#059669)' : 'var(--red)';
    el.innerHTML = `
      <div class="toolbar fund-alat" style="gap:8px;flex-wrap:wrap;margin-bottom:14px">
        <input type="date" id="dariC" class="search" value="${H(s.dari)}" style="width:auto" title="Dari tanggal">
        <input type="date" id="sampaiC" class="search" value="${H(s.sampai)}" style="width:auto" title="Sampai tanggal">
        ${kotakPilihFundraiser('fundraiserC', s.fundraiser)}
        <span class="muted" style="font-size:12px">Nama fundraising: <strong>${H(d.namaFundraising || '—')}</strong></span>
        ${bisa('cocok.tandai') && d.ringkas.cocokOtomatis
    ? '<button class="btn btn-sm btn-ghost" id="batalOto" type="button" title="Hanya yang ditandai sistem; penandaan petugas tidak disentuh">Batalkan '
      + d.ringkas.cocokOtomatis + ' cocok otomatis</button>' : ''}
      </div>
      ${d.galatMain ? `<div class="card" style="border-color:var(--amber,#d97706)"><strong>Buku utama tidak terbaca:</strong> <span class="muted">${H(d.galatMain)}. Sisi fundraising di bawah tetap berguna.</span></div>` : ''}
      <div class="fund-kpi">
        <div class="kpi-v2 kpi-diam"><div class="muted" style="font-size:12px">Total sisi fundraising</div><div style="font-size:20px;font-weight:800">${rupiah(r.totalFund)}</div><div class="muted" style="font-size:11px">${fmtAngka(r.jumlahFund)} catatan</div></div>
        <div class="kpi-v2 kpi-diam"><div class="muted" style="font-size:12px">Total di buku utama</div><div style="font-size:20px;font-weight:800">${rupiah(r.totalMain)}</div><div class="muted" style="font-size:11px">${fmtAngka(r.jumlahMain)} baris</div></div>
        <div class="kpi-v2 kpi-diam"><div class="muted" style="font-size:12px">Selisih</div><div style="font-size:20px;font-weight:800;color:${selisihWarna}">${rupiah(Math.abs(r.selisih))}</div></div>
        <div class="kpi-v2 kpi-diam"><div class="muted" style="font-size:12px">Sudah dicocokkan</div>
          <div style="font-size:20px;font-weight:800">${fmtAngka(r.sudahCocok)}<span class="muted" style="font-size:13px">/${fmtAngka(r.jumlahFund)}</span></div>
          <div class="muted" style="font-size:11px">${fmtAngka(r.cocokOtomatis)} otomatis · ${fmtAngka(r.cocokManual)} petugas</div></div>
      </div>
      ${kartu(`
        <h3>Catatan fundraising</h3>
        <div class="desc">Yang nama, nominal, dan tanggalnya cocok persis ditandai sendiri oleh sistem
          dan diberi label <span class="badge blue">otomatis</span>. Sisanya diberi alasan kenapa belum cocok,
          dan ditandai sendiri oleh petugas. Yang kemungkinannya lebih dari satu sengaja TIDAK
          dicocokkan sistem: salah cocok pada uang orang tidak membuat totalnya terlihat salah.</div>
        ${d.fund.length ? `<div class="table-wrap"><table><thead><tr><th>Donatur</th><th>Peruntukan</th><th style="text-align:right">Nominal</th><th>Tanggal</th><th>Status</th><th></th></tr></thead>
        <tbody>${d.fund.map((f) => `<tr>
          <td style="font-weight:600">${H(f.donaturNama)}</td>
          <td>${H(f.peruntukan)}</td>
          <td style="text-align:right;font-weight:600">${rupiah(f.jumlah)}</td>
          <td class="muted" style="font-size:12px">${fmtTanggal(f.tanggal)}</td>
          <td>${f.cocok.sudah ? lencanaCocok(f)
      : (f.usul ? `<span class="badge amber" title="Usulan padanan">usul: ${H(f.usul.noKwitansi || f.usul.id)}</span>`
        : `<span class="badge grey" title="${H(f.alasanTeks || '')}">belum</span>`)}
      ${!f.cocok.sudah && f.alasanTeks ? `<div class="muted" style="font-size:11px;margin-top:2px">${H(f.alasanTeks)}</div>` : ''}</td>
          <td class="actions-cell" style="text-align:right;white-space:nowrap">
            ${f.cocok.sudah
      ? `<button data-batal="${f.id}" class="btn btn-ghost btn-sm">batal</button>`
      : `<button data-tandai="${f.id}" data-ref="${H(f.usul ? (f.usul.noKwitansi || '') : '')}" class="btn btn-sm btn-primary">tandai cocok</button>`}
          </td></tr>`).join('')}</tbody></table></div>` : kosong('Belum ada catatan berisi pada rentang ini.', '🧾')}
      `)}`;

    $('#dariC', el).onchange = (ev) => { s.dari = ev.target.value; halaman.cocok.gambar(el); };
    $('#sampaiC', el).onchange = (ev) => { s.sampai = ev.target.value; halaman.cocok.gambar(el); };
    isiPilihFundraiser(el, 'fundraiserC', s.fundraiser, (v) => { s.fundraiser = v; halaman.cocok.gambar(el); });
    const bo = $('#batalOto', el);
    if (bo) bo.onclick = () => konfirmasi('Batalkan pencocokan otomatis',
      'Hanya penandaan yang dibuat sistem pada rentang ini yang dibatalkan.'
      + ' Yang ditandai petugas tidak disentuh.', async () => {
        try {
          const h = await rpc('cocok.batalOtomatis', s);
          /* Penanda rentang dilepas juga, kalau tidak pencocokan otomatisnya
             tidak akan pernah jalan lagi sampai halaman dimuat ulang. */
          halaman.cocok.sudahOtomatis.clear();
          toast(h.pesan);
          halaman.cocok.gambar(el);
        } catch (e) { toast(e.message, 'galat'); }
      }, 'Ya, batalkan');
    $$('[data-tandai]', el).forEach((b) => b.onclick = () => {
      const f = d.fund.find((x) => x.id === b.dataset.tandai);
      modal('Tandai sudah masuk buku utama', `
        <p class="muted" style="font-size:13px">Donasi <strong>${H(f.donaturNama)}</strong> — ${rupiah(f.jumlah)}.</p>
        <div class="field" style="margin-top:10px"><label>No. kwitansi / referensi buku utama</label>
          <input id="cRef" value="${H(b.dataset.ref)}" placeholder="mis. KW-001"></div>`, () => {
        $('#cBatal').onclick = tutupModal;
        $('#cSimpan').onclick = async () => {
          try { await rpc('cocok.tandai', { id: f.id, ref: $('#cRef').value }); tutupModal(); toast('Ditandai cocok.'); halaman.cocok.gambar(el); }
          catch (e) { toast(e.message, 'galat'); }
        };
      }, `<button class="btn" id="cBatal" type="button">Batal</button>
          <button class="btn btn-primary" id="cSimpan" type="button">Tandai cocok</button>`);
    });
    $$('[data-batal]', el).forEach((b) => b.onclick = async () => {
      try { await rpc('cocok.batal', { id: b.dataset.batal }); toast('Penandaan dibatalkan.'); halaman.cocok.gambar(el); }
      catch (e) { toast(e.message, 'galat'); }
    });
  },
};

// ------------------------------------------------------------ Laporan
halaman.laporan = {
  judul: 'Laporan',
  sub: 'Rekap penghimpunan lapangan',
  saring: { dari: '', sampai: '', fundraiser: '' },
  async gambar(el) {
    const s = halaman.laporan.saring;
    el.innerHTML = rangka(5);
    let d;
    try { d = await rpc('laporan.ringkas', s); } catch (e) { el.innerHTML = galatKotak(e.message); return; }

    const tabelRingkas = (judul, arr, kolom) => kartu(`
      <h3>${H(judul)}</h3>
      ${arr.length ? `<div class="table-wrap"><table><thead><tr><th>${H(kolom)}</th><th style="text-align:right">Jumlah</th></tr></thead>
      <tbody>${arr.map((x) => `<tr><td>${H(x.nama || x.tanggal)}</td><td style="text-align:right;font-weight:600">${rupiah(x.jumlah)}</td></tr>`).join('')}</tbody></table></div>`
      : '<p class="muted">Belum ada data.</p>'}`);

    el.innerHTML = `
      <div class="toolbar fund-alat" style="gap:8px;flex-wrap:wrap;margin-bottom:14px">
        <input type="date" id="dariL" class="search" value="${H(s.dari)}" style="width:auto" title="Dari tanggal">
        <input type="date" id="sampaiL" class="search" value="${H(s.sampai)}" style="width:auto" title="Sampai tanggal">
        ${kotakPilihFundraiser('fundraiserL', s.fundraiser)}
        <button id="cetakL" class="btn btn-sm">Cetak / PDF</button>
      </div>
      <div class="fund-kpi">
        <div class="kpi-v2 kpi-diam"><div class="muted" style="font-size:12px">Total terkumpul</div><div style="font-size:22px;font-weight:800;color:var(--accent-d)">${rupiah(d.ringkas.total)}</div></div>
        <div class="kpi-v2 kpi-diam"><div class="muted" style="font-size:12px">Kunjungan</div><div style="font-size:22px;font-weight:800">${fmtAngka(d.ringkas.kunjungan)}</div></div>
        <div class="kpi-v2 kpi-diam"><div class="muted" style="font-size:12px">Berisi</div><div style="font-size:22px;font-weight:800">${fmtAngka(d.ringkas.berhasil)}</div></div>
        <div class="kpi-v2 kpi-diam"><div class="muted" style="font-size:12px">Kosong</div><div style="font-size:22px;font-weight:800">${fmtAngka(d.ringkas.kosong)}</div></div>
      </div>
      <div class="grid-2">
        ${tabelRingkas('Per peruntukan', d.perPeruntukan, 'Peruntukan')}
        ${tabelRingkas('Per hari', d.perHari, 'Tanggal')}
      </div>
      <div class="grid-2">
        ${tabelRingkas(negara.lihatSemua ? 'Per fundraiser' : 'Per nama fundraising', d.perFundraiser, 'Fundraising')}
        ${tabelRingkas('Per petugas', d.perPetugas, 'Petugas')}
      </div>`;

    $('#dariL', el).onchange = (ev) => { s.dari = ev.target.value; halaman.laporan.gambar(el); };
    $('#sampaiL', el).onchange = (ev) => { s.sampai = ev.target.value; halaman.laporan.gambar(el); };
    isiPilihFundraiser(el, 'fundraiserL', s.fundraiser, (v) => { s.fundraiser = v; halaman.laporan.gambar(el); });
    $('#cetakL', el).onclick = () => window.print();
  },
};

// ------------------------------------------------------------ Pengaturan / Akun
halaman.akun = {
  judul: 'Pengaturan Akun',
  sub: 'Profil fundraiser dan nama fundraising untuk pencocokan',
  async gambar(el) {
    el.innerHTML = rangka(4);
    let d;
    try { d = await rpc('akun.ambil'); } catch (e) { el.innerHTML = galatKotak(e.message); return; }
    const a = d.akun;
    const bolehUbah = bisa('akun.ubah');

    el.innerHTML = kartu(`
      <form id="fak">
        <div class="row" style="gap:16px;align-items:center;margin-bottom:16px;flex-wrap:wrap">
          <div id="fotoPratinjau" class="avatar" style="width:72px;height:72px;font-size:28px;background-size:cover;background-position:center">${a.foto ? '' : H((a.namaTampil || 'F').charAt(0).toUpperCase())}</div>
          <div style="flex:1;min-width:180px">
            <input type="file" id="fotoInput" accept="image/*" ${bolehUbah ? '' : 'disabled'} style="font-size:12px">
            <div class="muted" style="font-size:11.5px;margin-top:4px">Foto diperkecil otomatis. Kosongkan untuk memakai inisial.</div>
            ${a.foto ? '<button type="button" id="fotoHapus" class="btn btn-ghost btn-sm" style="color:var(--red);margin-top:6px">Hapus foto</button>' : ''}
          </div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Nama tampil</label><input name="namaTampil" value="${H(a.namaTampil)}" ${bolehUbah ? '' : 'disabled'}></div>
          <div class="field"><label>No HP / WA</label><input name="telepon" value="${H(a.telepon)}" ${bolehUbah ? '' : 'disabled'}></div>
        </div>
        <div class="field"><label>Nama fundraising <span class="muted" style="font-weight:400">— kunci pencocokan dengan buku utama</span></label>
          <input name="namaFundraising" value="${H(a.namaFundraising)}" ${bolehUbah ? '' : 'disabled'} placeholder="mis. Tim Bantul Kota">
          <div class="muted" style="font-size:11.5px;margin-top:4px">Samakan persis dengan nama fundraising di penghimpunan utama.</div></div>
        <div class="field"><label>Catatan</label><textarea name="catatan" rows="2" ${bolehUbah ? '' : 'disabled'}>${H(a.catatan || '')}</textarea></div>
      </form>`);

    const pratinjau = $('#fotoPratinjau', el);
    if (a.foto) pratinjau.style.backgroundImage = `url("${a.foto}")`;
    let fotoBaru; // undefined = tak berubah; '' = hapus; dataURL = ganti

    $('#fotoInput', el).onchange = (ev) => {
      const file = ev.target.files[0];
      if (!file) return;
      kecilkanGambar(file, 320, 0.8).then((durl) => {
        fotoBaru = durl;
        pratinjau.style.backgroundImage = `url("${durl}")`;
        pratinjau.textContent = '';
      }).catch(() => toast('Gagal membaca gambar.', 'galat'));
    };
    const fh = $('#fotoHapus', el);
    if (fh) fh.onclick = () => { fotoBaru = ''; pratinjau.style.backgroundImage = ''; pratinjau.textContent = H((a.namaTampil || 'F').charAt(0).toUpperCase()); toast('Foto akan dihapus saat disimpan.'); };

    if (bolehUbah) {
      const wrap = document.createElement('div');
      wrap.style.marginTop = '4px';
      wrap.innerHTML = '<button type="button" id="simpanAk" class="btn btn-primary">Simpan profil</button>';
      el.querySelector('.card').appendChild(wrap);
      $('#simpanAk', el).onclick = async () => {
        const f = new FormData($('#fak', el));
        const data = { namaTampil: f.get('namaTampil'), telepon: f.get('telepon'), namaFundraising: f.get('namaFundraising'), catatan: f.get('catatan') };
        if (fotoBaru !== undefined) data.foto = fotoBaru;
        try {
          const h = await rpc('akun.simpan', data);
          negara.akun = h.akun;
          toast(h.pesan || 'Tersimpan.');
          halaman.akun.gambar(el);
        } catch (e) { toast(e.message, 'galat'); }
      };
    }
  },
};

/* Foto diperkecil di sisi tampilan sebelum dikirim: Redis bukan tempat foto 3 MB,
   dan menaikkannya apa adanya membuat tiap muat halaman menyeret satu foto besar. */
function kecilkanGambar(file, maks, mutu) {
  return new Promise((resolve, reject) => {
    const fr = new FileReader();
    fr.onload = () => {
      const img = new Image();
      img.onload = () => {
        const skala = Math.min(1, maks / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * skala); c.height = Math.round(img.height * skala);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', mutu));
      };
      img.onerror = reject;
      img.src = fr.result;
    };
    fr.onerror = reject;
    fr.readAsDataURL(file);
  });
}

// ============================================================ shell
function terapkanTema(gelap) {
  document.documentElement.setAttribute('data-theme', gelap ? 'dark' : 'light');
  try { localStorage.setItem('laz_theme', gelap ? 'dark' : 'light'); } catch (_) {}
}
function temaGelap() { return document.documentElement.getAttribute('data-theme') === 'dark'; }

function toggleSidebar() {
  const app = $('#appView') || document.querySelector('.app');
  if (!app) return;
  if (window.innerWidth < 1024) {
    const buka = !app.classList.contains('menu-open');
    app.classList.toggle('menu-open', buka);
    document.body.classList.toggle('menu-open', buka);
    const scrim = document.getElementById('navScrim');
    if (scrim) scrim.classList.toggle('show', buka);
  } else {
    app.classList.toggle('collapsed');
    try { localStorage.setItem('sidebar_collapsed', app.classList.contains('collapsed') ? 'true' : 'false'); } catch (_) {}
  }
}
window.toggleSidebar = toggleSidebar;
function closeSidebar() {
  const app = $('#appView') || document.querySelector('.app');
  if (app) app.classList.remove('menu-open');
  document.body.classList.remove('menu-open');
  const scrim = document.getElementById('navScrim');
  if (scrim) scrim.classList.remove('show');
}
window.closeSidebar = closeSidebar;

/* Satu-satunya loading yang bergerak adalah motion graphic logo
   (LZLogo.muat). Dimulai di sini dan dilepas selesaiMemuat(). */
const muatAwal = window.LZLogo ? LZLogo.muat({ tahan: true }) : null;
function selesaiMemuat() {
  if (muatAwal) muatAwal.selesai();
  const boot = $('#boot');
  $('#appView').classList.remove('hidden');
  if (!boot) return;
  boot.classList.add('lz-pergi');
  setTimeout(() => { boot.style.display = 'none'; }, 500);
}
const JEDA_SIBUK_MS = 260;
let jamSibuk = null;
function mulaiSibuk() { clearTimeout(jamSibuk); jamSibuk = setTimeout(() => { const el = $('#sibuk'); if (el) { el.classList.add('tampil'); if (window.LZLogo) LZLogo.muatKecil(el.querySelector('.sibuk-logo') || el); } }, JEDA_SIBUK_MS); }
function selesaiSibuk() { clearTimeout(jamSibuk); const el = $('#sibuk'); if (el) el.classList.remove('tampil'); }

async function buka(kode) {
  const h = halaman[kode] || halaman.dasbor;
  negara.halaman = halaman[kode] ? kode : 'dasbor';
  tandaiMenu(negara.halaman);
  window.scrollTo({ top: 0 });
  $('#isi').innerHTML = kepalaHalaman(h.judul, h.sub, h.aksi ? h.aksi() : '') + '<div id="isiHalaman"></div>';
  const tt = $('#tombolTema');
  if (tt) tt.onclick = () => { terapkanTema(!temaGelap()); segarTema(tt); };
  const pd = $('#pintasDonatur');
  if (pd) pd.onclick = () => formDonatur(null, $('#isiHalaman'));
  mulaiSibuk();
  try { await h.gambar($('#isiHalaman')); }
  finally { selesaiSibuk(); }
  if (window.tandaiPerluEnhance) window.tandaiPerluEnhance();
}

(async function mulai() {
  try { terapkanTema(localStorage.getItem('laz_theme') === 'dark'); } catch (_) {}
  try { if (localStorage.getItem('sidebar_collapsed') === 'true') $('#appView').classList.add('collapsed'); } catch (_) {}

  $('#tombolKembali').onclick = () => { location.href = '/index.html'; };
  $('#chipPengguna').onclick = () => { location.hash = '#akun'; };
  document.addEventListener('visibilitychange', () => {
    $$('.lz').forEach((el) => el.classList.toggle('lz-jeda', document.hidden));
  });
  $('#modalBg').onclick = (e) => { if (e.target.id === 'modalBg') tutupModal(); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') tutupModal(); });

  let s;
  try { s = await rpc('fund.status'); } catch (_) { location.href = '/index.html'; return; }
  negara.pengguna = s.pengguna;
  negara.izin = s.izin || [];
  negara.lihatSemua = !!s.lihatSemua;
  negara.akun = s.akun;

  const nama = (s.akun && s.akun.namaTampil) || s.pengguna.nama;
  $('#uName').textContent = nama;
  $('#uRole').textContent = s.pengguna.peran + (s.lihatSemua ? ' · semua data' : '');
  const av = $('#uAvatar');
  if (s.akun && s.akun.foto) { av.style.backgroundImage = `url("${s.akun.foto}")`; av.style.backgroundSize = 'cover'; av.textContent = ''; }
  else av.textContent = (nama || 'F').trim().charAt(0).toUpperCase();
  /* Lencana cakupan data. Dulu sebuah .badge polos di dalam .tn-right yang
     lebarnya meregang penuh: teksnya menempel di kiri, tingginya cuma beberapa
     piksel, dan saat bilah menu dikuncupkan jadi 78 px ia terpotong di tengah
     kata. Sekarang ia baris berikon — ikonnya tetap terlihat saat dikuncupkan,
     labelnya yang menyingkir, sama seperti butir menu lainnya. */
  const ll = $('#lencanaLingkup');
  if (ll) {
    const semua = !!s.lihatSemua;
    const label = (semua ? 'Semua fundraiser' : 'Data Anda')
      + (s.upstash ? '' : ' · penyimpanan lokal');
    const ikon = semua
      ? '<circle cx="9" cy="8" r="3"/><path d="M3.5 18.5a5.5 5.5 0 0 1 11 0"/><path d="M16 5.4a3 3 0 0 1 0 5.2"/><path d="M17.5 13.6a5.5 5.5 0 0 1 3 4.9"/>'
      : '<circle cx="12" cy="8" r="3.2"/><path d="M5.5 19a6.5 6.5 0 0 1 13 0"/>';
    ll.className = 'lingkup' + (semua ? ' lingkup-luas' : '');
    ll.title = semua
      ? 'Koordinator — melihat data seluruh fundraiser'
      : 'Hanya donatur dan catatan milik akun Anda';
    if (!s.upstash) ll.title += ' · data tersimpan di berkas lokal, bukan Upstash';
    ll.innerHTML = `<svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor"
        stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ikon}</svg>`
      + `<span class="lingkup-teks">${H(label)}</span>`;
  }

  document.title = 'Fundraising — LAZ Digital';
  gambarMenu();
  window.addEventListener('hashchange', () => buka(location.hash.slice(1) || 'dasbor'));

  try { await buka(location.hash.slice(1) || 'dasbor'); }
  catch (e) { $('#isi').innerHTML = kepalaHalaman('Fundraising', '') + galatKotak(e.message || 'Halaman gagal dimuat'); }
  finally { selesaiMemuat(); }
})();
