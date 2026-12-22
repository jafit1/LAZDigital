/* app.js — antarmuka Blast Uyeee
   Tanpa langkah build: seluruh tampilan dirakit di sisi klien dan
   seluruh data diambil lewat satu pintu /api/blast. */

// ============================================================ perkakas kecil
const $ = (s, induk = document) => induk.querySelector(s);
const $$ = (s, induk = document) => Array.from(induk.querySelectorAll(s));

const H = (teks) => String(teks === undefined || teks === null ? '' : teks)
  .replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

const negara = { pengguna: null, izin: [], akses: {}, setelan: null, status: null, halaman: 'dasbor' };

/* Token LAZDigital. Blast menumpang sesi yang sama, jadi petugas cukup
   masuk sekali di LAZDigital dan halaman ini ikut terbuka. Kalau tokennya
   tidak ada, berarti belum masuk — dikembalikan ke halaman utama, bukan
   menampilkan borang masuk kedua. */
function tokenLaz() {
  try { return localStorage.getItem('laz_token') || ''; } catch (e) { return ''; }
}

async function rpc(tindakan, data = {}) {
  const res = await fetch('/api/blast', {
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

const bisa = (izin) => negara.izin.includes('*') || negara.izin.includes(izin);

/* Toast, modal, dan dialog konfirmasi memakai kerangka yang sama persis dengan
   halaman utama LAZDigital — elemen dan nama kelas yang sama, bukan tiruan.
   Yang paling cepat membuat sebuah halaman terasa "bukan bagian dari aplikasi
   ini" justru bagian-bagian kecil begini: posisi toast, lengkung sudut modal,
   dan letak tombolnya. */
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
  modal(judul, `<p class="muted" style="font-size:13.5px">${H(pesan)}</p>`, (el) => {
    $('#kBatal').onclick = tutupModal;
    $('#kYa').onclick = async () => { tutupModal(); await saatYa(); };
  }, `<button class="btn" id="kBatal" type="button">Batal</button>
      <button class="btn btn-danger" id="kYa" type="button">${H(labelYa)}</button>`);
}

/* ============================================================
   TANDAI & HAPUS — satu pembantu untuk delapan halaman

   Dua jalan yang sengaja dibedakan:
   - menandai beberapa baris lalu menghapusnya (izinnya sama dengan menekan
     "hapus" satu per satu, karena memang tidak lebih berbahaya);
   - "Hapus semua", yang mengosongkan seluruh yang cocok dengan saringan yang
     sedang aktif — superadmin saja, dan kata kuncinya diketik ulang.

   TANDAAN DILUPAKAN SETIAP KALI DAFTARNYA DIGAMBAR ULANG.
   Tandaan yang bertahan melewati pencarian dan pindah halaman adalah jebakan:
   petugas menandai lima baris, mencari sesuatu yang lain, menekan hapus — dan
   yang terhapus adalah lima baris yang sudah tidak terlihat di layar. Hanya
   yang sedang terlihat yang bisa ikut terhapus.
   ============================================================ */
function tandai(kode, boleh) {
  const dipilih = new Set();
  return {
    kode, boleh, dipilih,
    /* Kolom centang hanya digambar kalau memang ada yang boleh dilakukan
       dengannya. Kotak centang yang tidak menuju ke mana-mana cuma menambah
       satu kolom kosong di layar sempit. */
    /* Tanda semua di header tabel dan per baris. aria-label wajib (axe
       button/input-name): tanpa nama, pembaca layar hanya membacakan
       "kotak centang". */
    th: boleh ? '<th class="kol-tandai"><input type="checkbox" id="tandaiSemua"'
      + ' aria-label="Tandai semua baris di halaman ini"></th>' : '',
    td: (id) => (boleh ? `<td class="kol-tandai"><input type="checkbox" class="tandai"`
      + ` value="${H(id)}" aria-label="Tandai baris ini"></td>` : ''),
    /* Halaman berbentuk kartu tidak punya kepala tabel untuk menaruh centang
       "semua", jadi disediakan sebagai label tersendiri. Tanpa ini, menandai
       empat puluh perangkat berarti empat puluh klik — dan "Hapus semua" tidak
       menolong karena itu hanya untuk superadmin. */
    kotakSemua: boleh ? '<label class="tandai-semua-label">'
      + '<input type="checkbox" id="tandaiSemua" aria-label="Tandai semua"><span>Tandai semua</span></label>' : '',
    bilah: boleh ? '<div class="bilah-tandai" id="bilahTandai" hidden>'
      + '<span class="bt-jumlah" id="btJumlah"></span>'
      + '<button type="button" class="btn btn-sm" id="btBatal">Batal</button>'
      + '<button type="button" class="btn btn-sm btn-danger" id="btHapus">Hapus yang ditandai</button>'
      + '</div>' : '',
  };
}

/* Tombol "Hapus semua" menyebutkan ANGKANYA, bukan sekadar kata "semua".
   Yang ditekan orang adalah "Hapus 412 kontak", dan angka itu datang dari
   penghitung daftar yang sama — jadi tidak mungkin tombolnya menghapus lebih
   banyak daripada yang tertulis padanya. */
function tombolHapusSemua(jumlah, satuan, tersaring) {
  if (!superadmin() || !jumlah) return '';
  return `<button type="button" class="btn btn-sm tombol-bahaya" id="hapusSemua">`
    + `Hapus ${tersaring ? '' : 'semua '}${fmtAngka(jumlah)} ${H(satuan)}${tersaring ? ' hasil' : ''}</button>`;
}

/* Dialognya menuntut kata kunci diketik ulang — sama seperti yang diminta
   server. Ditegakkan di kedua tempat dengan alasan berbeda: di server supaya
   tidak bisa dilewati lewat panggilan langsung, di sini supaya orang tidak
   menekan tombol lalu menerima pesan galat yang tidak ia mengerti. */
function tanyaHapusSemua({ judul, jumlah, satuan, catatan, rincian, saatYa }) {
  const KUNCI = 'HAPUS SEMUA';
  modal(judul,
    `<p style="font-size:13.5px;line-height:1.55"><b>${fmtAngka(jumlah)} ${H(satuan)}</b> akan dihapus.`
    + ' Tidak ada tombol untuk mengembalikannya.</p>'
    + (catatan ? `<p class="muted" style="font-size:12.5px;line-height:1.5">${H(catatan)}</p>` : '')
    /* Akibat sampingan ditulis satu per satu, bukan diringkas jadi satu
       kalimat panjang. Yang perlu diketahui orang sebelum menekan ini bukan
       "ini berbahaya" — itu sudah jelas — melainkan APA saja yang ikut
       berubah di tempat lain, dan mana yang justru tidak. */
    + (rincian && rincian.length
        ? '<ul class="muted" style="font-size:12px;margin:10px 0 0 18px;line-height:1.7">'
          + rincian.map((x) => `<li>${x}</li>`).join('') + '</ul>' : '')
    + `<div class="field" style="margin-top:12px"><label>Ketik <b>${KUNCI}</b> untuk menegaskan</label>`
    + `<input id="hsTegaskan" autocomplete="off" spellcheck="false" placeholder="${KUNCI}"></div>`,
    (m) => {
      const isian = $('#hsTegaskan', m);
      const ya = $('#hsYa');
      const periksa = () => { ya.disabled = isian.value.trim().toUpperCase() !== KUNCI; };
      isian.oninput = periksa;
      isian.onkeydown = (ev) => { if (ev.key === 'Enter' && !ya.disabled) { ev.preventDefault(); ya.click(); } };
      periksa();
      $('#hsBatal').onclick = tutupModal;
      ya.onclick = async () => {
        const kunci = isian.value.trim().toUpperCase();
        tutupModal();
        await saatYa(kunci);
      };
    },
    `<button class="btn" id="hsBatal" type="button">Batal</button>`
    + `<button class="btn btn-danger" id="hsYa" type="button" disabled>Hapus ${fmtAngka(jumlah)} ${H(satuan)}</button>`);
}

/* Bilah tandaan dan tombol hapus-semua tinggal di satu jalur, DI ATAS tabel
   dan di dalam bagian yang digambar setelah datanya tiba — karena angka pada
   tombolnya berasal dari data itu. Digambar di bilah alat yang muncul lebih
   dulu, tombolnya akan sempat menuliskan angka yang belum diketahui. */
function stripTandai(t, tombolSemua) {
  const isi = (tombolSemua || '') + (t && t.bilah ? t.bilah : '');
  return isi ? `<div class="strip-tandai">${isi}</div>` : '';
}

/* Dipanggil sekali per halaman sesudah tabelnya digambar. Semua kabelnya di
   satu tempat supaya tidak ada halaman yang lupa memasang salah satunya —
   misalnya memasang tombol hapus tetapi tidak memasang "tandai semua", yang
   hasilnya adalah kotak centang di kepala tabel yang tidak melakukan apa pun. */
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
      /* Keadaan setengah: sebagian ditandai. Tanpa ini kotak kepala terlihat
         kosong padahal ada yang ditandai, dan satu klik akan menandai semuanya
         padahal maksud orang biasanya justru membatalkan. */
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
    konfirmasi(`Hapus ${fmtAngka(id.length)} ${satuan}?`,
      'Yang ditandai akan dihapus dan tidak bisa dikembalikan.',
      async () => {
        try {
          const hasil = await rpc(tindakanBanyak, { id });
          t.dipilih.clear();
          toast(hasil.pesan || `${id.length} ${satuan} dihapus.`, hasil.gagal && hasil.gagal.length ? 'galat' : 'info');
          await muat();
        } catch (e) { toast(e.message, 'galat'); }
      }, `Hapus ${fmtAngka(id.length)} ${satuan}`);
  };

  const tHapusSemua = $('#hapusSemua', el);
  if (tHapusSemua && semua) tHapusSemua.onclick = () => tanyaHapusSemua({
    judul: semua.judul || `Hapus semua ${satuan}`,
    jumlah: semua.jumlah,
    satuan,
    catatan: semua.catatan,
    rincian: semua.rincian,
    saatYa: async (tegaskan) => {
      try {
        const hasil = await rpc(semua.tindakan, { ...(semua.data || {}), tegaskan });
        t.dipilih.clear();
        toast(hasil.pesan || hasil.catatan || 'Selesai.');
        await muat();
      } catch (e) { toast(e.message, 'galat'); }
    },
  });

  segarkan();
}

const fmtAngka = (n) => Number(n || 0).toLocaleString('id-ID');

/* Harus sama dengan JEDA_MIN_DETIK di lib/blast/setelan.js. Yang menjaganya
   tetap server; angka di sini hanya supaya kotak isiannya tidak mengizinkan
   sesuatu yang akan ditolak diam-diam saat disimpan. */
const JEDA_MIN = 30;
function fmtWaktu(iso) {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}
function fmtJarak(iso) {
  if (!iso) return '—';
  const detik = Math.floor((Date.now() - new Date(iso)) / 1000);
  if (detik < 60) return 'baru saja';
  if (detik < 3600) return `${Math.floor(detik / 60)} menit lalu`;
  if (detik < 86400) return `${Math.floor(detik / 3600)} jam lalu`;
  return fmtWaktu(iso);
}

/* Warna lencana memakai kosakata .badge LAZDigital, bukan palet sendiri.
   "diserahkan" adalah status baru: pesan sudah diberikan ke gateway tetapi
   WhatsApp belum mengonfirmasi — sengaja dibedakan warnanya dari "terkirim"
   supaya tidak terbaca sebagai sudah sampai. */
const LENCANA_STATUS = {
  antre: '',
  diserahkan: 'purple',
  terkirim: 'blue',
  sampai: 'green',
  dibaca: 'green',
  gagal: 'red',
  dibatalkan: '',
  masuk: 'amber',
  tersambung: 'green',
  terputus: 'red',
  menunggu: 'amber',
  memindai: 'amber',
};
/* Centang WhatsApp, digambar sendiri supaya artinya sama persis dengan yang
   dilihat donatur di HP-nya: satu centang = sampai di server, dua centang =
   sampai di HP, dua centang biru = sudah dibaca. */
function centang(jumlah, biru) {
  const warna = biru ? '#2196f3' : 'currentColor';
  const satu = (geser) => `<path d="M1.5 ${geser} 4 ${geser + 2.5} 9 ${geser - 2.5}" />`;
  return `<svg viewBox="0 0 ${jumlah > 1 ? 14 : 11} 12" width="${jumlah > 1 ? 16 : 13}" height="12" fill="none"
    stroke="${warna}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"
    style="vertical-align:-1px" aria-hidden="true">
    ${satu(7)}${jumlah > 1 ? '<path d="M5.5 7 8 9.5 13 4.5" />' : ''}</svg>`;
}
const CENTANG = { terkirim: centang(1, false), sampai: centang(2, false), dibaca: centang(2, true) };
const persen = (bagian, dari) => (dari > 0 ? Math.round((bagian / dari) * 100) + '%' : '—');

const lencana = (teks) => `<span class="badge ${LENCANA_STATUS[teks] || ''}">${CENTANG[teks] ? CENTANG[teks] + ' ' : ''}${H(teks)}</span>`;

const kartu = (isi, kelas = '') => `<section class="card ${kelas}">${isi}</section>`;

function kosong(pesan, ikon = '\u{1F5C2}\uFE0F') {
  return `<div class="empty"><div class="big">${ikon}</div><p>${H(pesan)}</p></div>`;
}
function galatKotak(pesan) {
  return `<div class="card" style="border-color:var(--red);background:var(--red-bg);color:var(--red)">
    <strong style="display:block;margin-bottom:4px">Tidak dapat memuat data</strong>${H(pesan)}</div>`;
}
const rangka = (n = 5) => `<div style="display:grid;gap:8px;padding:4px 0">${Array.from({ length: n }, () =>
  '<div class="rangka" style="height:40px"></div>').join('')}</div>`;

/* Judul halaman memakai .page-head, bentuk yang sama dengan seluruh halaman
   LAZDigital, supaya tinggi dan jaraknya tidak meleset saat berpindah. */
/* Tombol tema dulu tinggal di dasar sidebar, berdampingan dengan "Kembali ke
   LAZDigital" — dua tombol yang tidak ada hubungannya, dan yang satu jauh
   lebih sering ditekan daripada yang lain. Sekarang ia sebaris dengan judul
   halaman di pojok kanan atas: tempat yang lazim, dan tidak lagi ikut
   terpotong saat sidebar diciutkan. */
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

// ============================================================ menu & kerangka
/* Ikon satu keluarga SVG garis (stroke currentColor), sama seperti menu
   LAZDigital. Emoji tidak dipakai: bentuknya berbeda di tiap sistem operasi,
   warnanya tidak ikut tema, dan berdampingan dengan ikon garis akan terlihat
   seperti dua aplikasi yang ditempel. */
function ikonNav(isi) {
  return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" '
    + 'stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">' + isi + '</svg>';
}
const IKON = {
  dasbor: ikonNav('<rect x="3" y="3" width="7.5" height="7.5" rx="1.8"/><rect x="13.5" y="3" width="7.5" height="7.5" rx="1.8"/><rect x="3" y="13.5" width="7.5" height="7.5" rx="1.8"/><rect x="13.5" y="13.5" width="7.5" height="7.5" rx="1.8"/>'),
  perangkat: ikonNav('<rect x="6" y="2.5" width="12" height="19" rx="2.5"/><path d="M10.5 18.5h3"/>'),
  kirim: ikonNav('<path d="M21 3 10.5 13.5"/><path d="M21 3l-6.8 18-3.7-7.5L3 9.8z"/>'),
  massal: ikonNav('<path d="M3 10.5v3a1.5 1.5 0 0 0 1.5 1.5H7l6 4.5V6L7 10.5H4.5A1.5 1.5 0 0 0 3 12"/><path d="M17 9.5a4 4 0 0 1 0 5"/><path d="M19.5 7a7.5 7.5 0 0 1 0 10"/>'),
  antrean: ikonNav('<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>'),
  /* Gelembung percakapan dengan tiga titik. Bentuk yang sama dipakai semua
     aplikasi pesan, jadi tidak perlu dijelaskan. */
  percakapan: ikonNav('<path d="M20.5 11.5a7.5 7.5 0 0 1-10.9 6.7L4.5 20l1.4-4.3A7.5 7.5 0 1 1 20.5 11.5z"/><circle cx="8.8" cy="11.5" r=".9" fill="currentColor" stroke="none"/><circle cx="12.5" cy="11.5" r=".9" fill="currentColor" stroke="none"/><circle cx="16.2" cy="11.5" r=".9" fill="currentColor" stroke="none"/>'),
  kontak: ikonNav('<circle cx="9.5" cy="8" r="3.2"/><path d="M3.5 19.5a6 6 0 0 1 12 0"/><path d="M16.5 5.2a3.2 3.2 0 0 1 0 5.6"/><path d="M18 14.4a6 6 0 0 1 3 5.1"/>'),
  templat: ikonNav('<path d="M6 3h8l4 4v14H6z"/><path d="M14 3v4h4"/><path d="M9.5 12h5"/><path d="M9.5 16h5"/>'),
  webhook: ikonNav('<path d="M10 13.5a3.5 3.5 0 0 0 5 0l2.5-2.5a3.5 3.5 0 0 0-5-5L11 7.5"/><path d="M14 10.5a3.5 3.5 0 0 0-5 0L6.5 13a3.5 3.5 0 0 0 5 5l1.5-1.5"/>'),
  pengguna: ikonNav('<circle cx="12" cy="8" r="3.6"/><path d="M4.5 20a7.5 7.5 0 0 1 15 0"/>'),
  audit: ikonNav('<path d="M12 3l7.5 3v5.5c0 4.3-3 8.2-7.5 9.5-4.5-1.3-7.5-5.2-7.5-9.5V6z"/><path d="m9.2 12.2 2 2 3.6-3.6"/>'),
  setelan: ikonNav('<circle cx="12" cy="12" r="3.2"/><path d="M19.4 14.5a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-2.7 1.1v.3a2 2 0 1 1-4 0v-.2a1.6 1.6 0 0 0-2.8-1.1l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0-1.1-2.7H3.4a2 2 0 1 1 0-4h.2a1.6 1.6 0 0 0 1.1-2.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V3.4a2 2 0 1 1 4 0v.2a1.6 1.6 0 0 0 2.7 1.1l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0 1.1 2.7h.3a2 2 0 1 1 0 4h-.2a1.6 1.6 0 0 0-1.5 1z"/>'),
};

const MENU = [
  { kode: 'dasbor', label: 'Dashboard', izin: 'dasbor' },
  { kode: 'perangkat', label: 'Perangkat', izin: 'perangkat.lihat' },
  { kode: 'kirim', label: 'Kirim Pesan', izin: 'pesan.kirim' },
  /* PERCAKAPAN SEBELUM KIRIMAN MASSAL, dan itu bukan soal selera: yang dibuka
     pertama tiap pagi adalah pesan yang menunggu dijawab, bukan kampanye yang
     akan dikirim. Menu yang paling sering ditekan duduk paling atas. */
  { kode: 'percakapan', label: 'Percakapan', izin: 'inbox.lihat' },
  { kode: 'massal', label: 'Kiriman Massal', izin: 'massal.kelola' },
  { kode: 'antrean', label: 'Antrean & Status', izin: 'pesan.lihat' },
  { kode: 'kontak', label: 'Kontak', izin: 'kontak.lihat' },
  { kode: 'templat', label: 'Template', izin: 'pesan.lihat' },
  /* Dua menu ini hanya untuk superadmin. Webhook memuat alamat tujuan dan
     rahasia tanda tangannya; Catatan Audit memuat siapa mengirim apa ke nomor
     siapa. Keduanya tidak dibutuhkan petugas harian, dan yang menegakkan
     pembatasannya tetap server — penyembunyian menu di sini cuma supaya tidak
     ada yang menekan pintu yang memang terkunci. */
  { kode: 'webhook', label: 'Webhook', izin: 'setelan.lihat', khusus: 'webhook' },
  { kode: 'pengguna', label: 'Tim & Petugas', izin: 'pengguna.lihat' },
  { kode: 'audit', label: 'Catatan Audit', izin: 'audit.lihat', khusus: 'audit' },
  { kode: 'setelan', label: 'Pengaturan', izin: 'setelan.lihat' },
];

const superadmin = () => Boolean(negara.pengguna) && negara.pengguna.peran === 'superadmin';
/* Akses khusus datang dari server (sistem.status.akses), bukan ditebak dari
   peran di sini. Kalau ditebak, tampilan dan server bisa berbeda pendapat —
   dan yang terlihat petugas adalah menu yang selalu menolak saat dibuka. */
const bolehKhusus = (bagian) => Boolean((negara.akses || {})[bagian]);
const menuBoleh = (m) => bisa(m.izin)
  && (!m.superadmin || superadmin())
  && (!m.khusus || bolehKhusus(m.khusus));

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

/* ================= perkakas komposer: penanda nama & lampiran =============
 *
 * Penggantian {{nama}} per kontak sebenarnya sudah jalan sejak awal — tiap
 * pesan diisi dengan nama kontaknya masing-masing saat masuk antrean. Yang
 * tidak ada adalah sesuatu yang MEMBERITAHU petugas bahwa penandanya ada.
 * Tanpa itu, fiturnya sama saja dengan tidak ada.
 */
/* Penanda yang bisa dipanggil di isi pesan, ditulis dalam kurung kurawal dua.
 *
 * {{kantor}} TIDAK lagi ditawarkan di sini, tetapi masih dimengerti server.
 * Kantor adalah medan terikat yang dipakai mengunci pengurus KLL ke kantornya
 * sendiri, dan sejak impor kontak memakai kolom Keterangan, yang benar-benar
 * diisi petugas adalah keterangan. Templat lama yang terlanjur memakai
 * {{kantor}} tetap berjalan; lihat penandaKontak() di api/blast.js. */
const PENANDA = [
  { tulis: '{{nama}}', jelas: 'nama kontak' },
  { tulis: '{{keterangan}}', jelas: 'keterangan kontak' },
];

const kepingPenanda = () => `
  <div class="row" style="gap:6px;margin-top:6px;align-items:center">
    <span class="muted" style="font-size:11.5px">Sisipkan:</span>
    ${PENANDA.map((p) => `<button type="button" class="keping" data-sisip="${p.tulis}" title="Diganti dengan ${p.jelas} tiap penerima">${p.tulis}</button>`).join('')}
  </div>`;

/* Petugas menyusun kalimatnya dulu, baru memutuskan di mana namanya muncul:
   "Assalamualaikum {{nama}}, terima kasih…". Jadi penandanya harus masuk TEPAT
   di posisi kursor, bukan ditempel di ujung pesan. */
function sisipDiKursor(area, penanda) {
  const teks = area.value || '';
  const a = (area.selectionStart == null) ? teks.length : area.selectionStart;
  const b = (area.selectionEnd == null) ? a : area.selectionEnd;
  area.value = teks.slice(0, a) + penanda + teks.slice(b);
  const posBaru = a + penanda.length;
  area.focus();
  try { area.setSelectionRange(posBaru, posBaru); } catch (e) { /* peramban lama */ }
  area.dispatchEvent(new Event('input', { bubbles: true }));
}

function pasangKeping(el, area) {
  $$('[data-sisip]', el).forEach((b) => {
    b.onclick = () => sisipDiKursor(area, b.dataset.sisip);
  });
}

const JENIS_LAMPIRAN = '.pdf,.jpg,.jpeg,.png,.webp,.mp4,.mov,.3gp,.mp3,.doc,.docx,.xls,.xlsx';
const BATAS_LAMPIRAN_MB = 3;

const kotakLampiran = (idAwalan) => `
  <div class="field">
    <label for="${idAwalan}Berkas">Lampiran <span class="muted" style="font-weight:400">(opsional)</span></label>
    <input type="file" id="${idAwalan}Berkas" aria-label="Lampiran" accept="${JENIS_LAMPIRAN}">
    <input type="hidden" name="berkasId" id="${idAwalan}BerkasId">
    <div class="muted" id="${idAwalan}BerkasKet" style="font-size:11.5px;margin-top:4px">
      PDF, gambar, Word, Excel, video, MP3 &middot; maksimal ${BATAS_LAMPIRAN_MB} MB.<br>
      Foto besar dikecilkan sendiri ke HD. Video dikirim utuh, sampai ${BATAS_VIDEO_DETIK} detik.
    </div>
  </div>`;

/* LAMPIRAN GAMBAR DAN VIDEO.

   Batas 3 MB di sini bukan pilihan kami: Vercel menolak badan permintaan di
   atas ~4,5 MB, dan base64 membengkakkan berkas sekitar sepertiga.

   Dulu foto 5 MB langsung DITOLAK, dan petugas harus mengecilkannya sendiri
   di aplikasi lain sebelum boleh mengirim. Padahal yang dibutuhkan penerima
   bukan foto 5 MB, melainkan foto yang jernih. Sekarang fotonya dikecilkan
   sendiri ke ukuran HD lalu dikirim, dan hanya ditolak kalau sesudah itu pun
   masih kelewat besar.

   Gambar yang SUDAH cukup kecil tidak disentuh sama sekali. Menyandi ulang
   gambar yang sudah baik hanya menambah kerusakan tanpa menghemat apa pun.

   Video sengaja TIDAK diturunkan mutunya. Mengubah sandi video di peramban
   butuh ffmpeg yang ukurannya berpuluh megabita dan memakan waktu
   menit-menitan; yang bisa dilakukan di sini adalah memastikan durasinya
   masuk akal lalu mengirimnya utuh, supaya yang sampai sejernih aslinya. */
const SISI_HD = 1600;            /* sisi terpanjang, satuan piksel */
const MUTU_HD = 0.92;            /* JPEG; di bawah 0,9 mulai terlihat pecah */
const BATAS_VIDEO_DETIK = 60;
const mb = (n) => (n / 1024 / 1024).toFixed(1);

function durasiVideo(berkas) {
  return new Promise((selesai) => {
    const v = document.createElement('video');
    v.preload = 'metadata';
    const url = URL.createObjectURL(berkas);
    const bereskan = (nilai) => { URL.revokeObjectURL(url); selesai(nilai); };
    v.onloadedmetadata = () => bereskan(Number(v.duration) || 0);
    /* Durasi tidak terbaca bukan alasan menolak: formatnya bisa saja tidak
       dikenali peramban padahal WhatsApp sanggup memutarnya. Dikembalikan 0
       supaya pemeriksaan ukurannya saja yang berlaku. */
    v.onerror = () => bereskan(0);
    v.src = url;
  });
}

async function siapkanGambar(berkas) {
  const muat = await new Promise((selesai, gagal) => {
    const img = new Image();
    const url = URL.createObjectURL(berkas);
    img.onload = () => { URL.revokeObjectURL(url); selesai(img); };
    img.onerror = () => { URL.revokeObjectURL(url); gagal(new Error('Gambar tidak terbaca.')); };
    img.src = url;
  });
  const sisi = Math.max(muat.naturalWidth, muat.naturalHeight);
  const cukupKecil = berkas.size <= BATAS_LAMPIRAN_MB * 1024 * 1024;
  if (sisi <= SISI_HD && cukupKecil) return berkas;

  const skala = Math.min(1, SISI_HD / sisi);
  const lebar = Math.round(muat.naturalWidth * skala);
  const tinggi = Math.round(muat.naturalHeight * skala);
  const kanvas = document.createElement('canvas');
  kanvas.width = lebar; kanvas.height = tinggi;
  const ktx = kanvas.getContext('2d');
  ktx.imageSmoothingQuality = 'high';
  ktx.drawImage(muat, 0, 0, lebar, tinggi);

  /* PNG dengan alpha tetap PNG: mengubahnya jadi JPEG membuat latar tembus
     pandang berubah jadi hitam, dan itu baru terlihat setelah terkirim. */
  const adaAlpha = /png|webp/i.test(berkas.type) && punyaAlpha(ktx, lebar, tinggi);
  const tipe = adaAlpha ? 'image/png' : 'image/jpeg';
  const hasil = await new Promise((selesai) => kanvas.toBlob(selesai, tipe, MUTU_HD));
  if (!hasil) return berkas;
  /* Kalau hasil olahannya malah lebih besar, yang asli yang dipakai. */
  if (hasil.size >= berkas.size && cukupKecil) return berkas;
  const namaBaru = berkas.name.replace(/\.[^.]+$/, '') + (tipe === 'image/png' ? '.png' : '.jpg');
  return new File([hasil], namaBaru, { type: tipe });
}

/* Diperiksa dengan mencicip, bukan seluruh piksel: gambar 12 juta piksel
   akan membuat halaman membeku sesaat, dan yang dicari cuma ADA TIDAKNYA
   bagian tembus pandang. */
function punyaAlpha(ktx, lebar, tinggi) {
  try {
    const d = ktx.getImageData(0, 0, lebar, tinggi).data;
    const langkah = Math.max(4, Math.floor(d.length / 4 / 20000) * 4);
    for (let i = 3; i < d.length; i += langkah) if (d[i] < 250) return true;
    return false;
  } catch (e) { return true; }
}

/* Mengunggah lampiran begitu dipilih, bukan saat tombol kirim ditekan.
   Unggahan yang menumpang tombol kirim membuat satu klik bisa menggantung
   setengah menit tanpa penjelasan, dan kalau gagal, pesannya ikut hilang. */
function pasangLampiran(el, idAwalan) {
  const pilih = $('#' + idAwalan + 'Berkas', el);
  const simpan = $('#' + idAwalan + 'BerkasId', el);
  const ket = $('#' + idAwalan + 'BerkasKet', el);
  if (!pilih) return;
  const bawaan = ket.innerHTML;

  pilih.onchange = async () => {
    const f = pilih.files && pilih.files[0];
    simpan.value = '';
    if (!f) { ket.innerHTML = bawaan; return; }
    const tolak = (pesan) => { ket.innerHTML = '<span style="color:var(--red)">' + pesan + '</span>'; pilih.value = ''; };
    try {
      let berkas = f;

      if (/^image\//i.test(f.type)) {
        ket.textContent = 'Menyiapkan gambar…';
        berkas = await siapkanGambar(f);
        if (berkas.size > BATAS_LAMPIRAN_MB * 1024 * 1024) {
          tolak('Gambar ini masih ' + mb(berkas.size) + ' MB setelah dikecilkan ke HD.'
            + ' Batasnya ' + BATAS_LAMPIRAN_MB + ' MB. Potong gambarnya dulu, atau tulis tautannya di dalam pesan.');
          return;
        }
      } else if (/^video\//i.test(f.type)) {
        ket.textContent = 'Memeriksa video…';
        const detik = await durasiVideo(f);
        if (detik > BATAS_VIDEO_DETIK + 0.5) {
          tolak('Video ini ' + Math.round(detik) + ' detik. Yang dikirim utuh tanpa diturunkan mutunya hanya sampai '
            + BATAS_VIDEO_DETIK + ' detik. Potong dulu, atau tulis tautannya di dalam pesan.');
          return;
        }
        if (f.size > BATAS_LAMPIRAN_MB * 1024 * 1024) {
          /* Video tidak bisa dikecilkan di peramban: mengubah sandi video
             butuh ffmpeg yang ukurannya berpuluh megabita dan memakan waktu
             menit-menitan. Jadi yang jujur di sini menolak dengan jelas,
             bukan mengirim potongan yang rusak. */
          tolak('Video ' + mb(f.size) + ' MB melebihi batas ' + BATAS_LAMPIRAN_MB + ' MB.'
            + ' Mutunya tidak diturunkan di sini supaya yang sampai tetap sejernih aslinya.'
            + ' Ekspor ulang lebih kecil, atau tulis tautannya di dalam pesan.');
          return;
        }
      } else if (f.size > BATAS_LAMPIRAN_MB * 1024 * 1024) {
        tolak('Berkas ' + mb(f.size) + ' MB melebihi batas ' + BATAS_LAMPIRAN_MB + ' MB.'
          + ' Kecilkan dulu, atau cukup tulis tautannya di dalam pesan.');
        return;
      }

      ket.textContent = 'Mengunggah ' + berkas.name + '…';
      const base64 = await new Promise((res, rej) => {
        const r = new FileReader();
        r.onload = () => res(String(r.result).split(',')[1] || '');
        r.onerror = () => rej(new Error('Berkas tidak terbaca'));
        r.readAsDataURL(berkas);
      });
      const h = await rpc('berkas.unggah', { nama: berkas.name, tipe: berkas.type || 'application/octet-stream', base64 });
      simpan.value = h.berkas.id;
      ket.innerHTML = `Siap dikirim: <strong>${H(h.berkas.nama)}</strong> (${Math.max(1, Math.round(h.berkas.byte / 1024))} KB)`;
    } catch (e) {
      simpan.value = '';
      pilih.value = '';
      ket.innerHTML = `<span style="color:var(--red)">${H(e.message)}</span>`;
    }
  };
}

/* Templat boleh membawa lampirannya sendiri — brosur zakat fitrah, pamflet
   qurban. Saat templat dipilih, lampirannya ikut terpasang tanpa perlu dicari
   ulang di komputer; itulah gunanya menyimpannya di templat. Petugas tetap bisa
   menggantinya dengan berkas lain atau melepasnya. */
function pasangLampiranTemplat(el, idAwalan, templat) {
  const simpan = $('#' + idAwalan + 'BerkasId', el);
  const ket = $('#' + idAwalan + 'BerkasKet', el);
  const pilih = $('#' + idAwalan + 'Berkas', el);
  if (!simpan || !ket) return;
  if (!templat || !templat.berkasId) return;
  if (pilih) pilih.value = '';
  simpan.value = templat.berkasId;
  ket.innerHTML = `Lampiran bawaan templat: <strong>${H(templat.namaBerkas || 'berkas')}</strong>
    &middot; <a href="#" data-lepas-lampiran style="color:var(--red)">lepas</a>`;
  const lepas = $('[data-lepas-lampiran]', ket);
  if (lepas) lepas.onclick = (ev) => {
    ev.preventDefault();
    simpan.value = '';
    ket.textContent = 'Lampiran dilepas. Pesan dikirim tanpa berkas.';
  };
}

/* Pengaturan akun, dibuka dari kartu nama di dasar sidebar.
 *
 * Sebelumnya menekan kartu itu MELEMPAR petugas keluar ke halaman utama
 * LAZDigital — pesan yang sedang disusun hilang, dan jalan kembalinya harus
 * dicari sendiri. Sekarang yang bisa diurus di sini diurus di sini.
 *
 * Yang tidak bisa: ganti sandi dan ubah hak akses. Keduanya milik LAZDigital,
 * dan menyalinnya ke sini berarti dua tempat yang bisa berbeda isinya. Jadi
 * ditunjukkan apa adanya sebagai tautan, bukan dipura-purakan ada di sini.
 */
function bukaAkun() {
  const p = negara.pengguna || {};
  const izin = negara.izin || [];
  const jml = izin.includes('*') ? 'seluruh' : izin.length;
  modal('Pengaturan akun', `
    <div class="row" style="gap:14px;align-items:center;margin-bottom:18px">
      <div class="avatar" style="width:46px;height:46px;font-size:18px;flex:none">${H((p.nama || 'A').trim().charAt(0).toUpperCase())}</div>
      <div style="min-width:0">
        <div style="font-weight:700;font-size:15px">${H(p.nama || '—')}</div>
        <div class="muted" style="font-size:12px">${H(p.username || '')}${p.kantor ? ' · ' + H(p.kantor) : ''}</div>
      </div>
      <span class="badge ${p.peran === 'superadmin' ? 'purple' : 'grey'}" style="margin-left:auto">${H(p.peran || '')}</span>
    </div>

    <div class="field">
      <label>Tampilan</label>
      <div class="row" style="gap:8px">
        <button type="button" class="btn btn-sm" data-tema="light">Terang</button>
        <button type="button" class="btn btn-sm" data-tema="dark">Gelap</button>
      </div>
      <div class="muted" style="font-size:11.5px;margin-top:6px">Pilihan ini ikut terpakai di LAZDigital.</div>
    </div>

    <div class="field">
      <label>Akses Anda di Broadcast</label>
      <div class="muted" style="font-size:12px">${jml === 'seluruh'
        ? 'Superadmin — seluruh menu terbuka, termasuk Webhook dan Catatan Audit.'
        : `${jml} izin aktif. Menu yang tidak terlihat berarti belum dicentang untuk akun ini.`}</div>
    </div>

    <div style="border-radius:var(--radius);background:var(--surface2);padding:12px 14px;font-size:12px;color:var(--text2)">
      Ganti sandi dan perubahan hak akses dilakukan di LAZDigital, bukan di sini —
      supaya tidak ada dua tempat yang bisa berbeda isinya.
      <a href="/index.html" style="color:var(--accent-d);font-weight:600">Buka LAZDigital</a>
    </div>`, (wadah) => {
    $('#fakTutup').onclick = tutupModal;
    const tandai = () => $$('[data-tema]', wadah).forEach((b) => {
      const aktif = (b.dataset.tema === 'dark') === temaGelap();
      b.classList.toggle('btn-primary', aktif);
    });
    $$('[data-tema]', wadah).forEach((b) => {
      b.onclick = () => { terapkanTema(b.dataset.tema === 'dark'); tandai(); };
    });
    tandai();
  }, '<button type="button" id="fakTutup" class="btn btn-primary">Selesai</button>');
}

/* ---------------------------------------------------------------- Pemilih kontak
 *
 * Penerima dipilih dari daftar kontak, bukan diketik sebagai nomor. Alasannya
 * bukan kerapian: penanda {{nama}} hanya bisa terisi kalau namanya tersimpan di
 * suatu tempat, dan satu-satunya tempat itu adalah kontak. Selama nomor boleh
 * diketik bebas, sebagian kiriman diam-diam berakhir dengan sapaan "Bapak/Ibu"
 * — penandanya kelihatan bekerja, hanya saja tidak ada nama untuk diisikan.
 *
 * Nomor yang belum tersimpan tidak ditolak mentah-mentah: ada "+ Kontak baru"
 * di dalam pemilihnya, supaya menyimpan kontak tidak berarti keluar dari layar
 * ini dan kehilangan pesan yang sedang disusun.
 */
const pemilihKontak = (idAwalan, { judul = 'Kontak penerima', catatan = '' } = {}) => `
  <div class="field pilih" id="${idAwalan}Pilih">
    <label>${judul}</label>
    <button type="button" class="btn-dropdown select-enhanced-btn pilih-tombol" id="${idAwalan}PilihTombol"
            aria-haspopup="listbox" aria-expanded="false">
      <span class="sel-teks" id="${idAwalan}PilihRingkas">Belum ada kontak dipilih</span>
      <span class="sel-chev" aria-hidden="true"><svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"><polyline points="6 9 12 15 18 9"></polyline></svg></span>
    </button>
    <div class="pilih-panel" id="${idAwalan}PilihPanel" hidden>
      <div class="pilih-atas">
        <input type="search" id="${idAwalan}PilihCari" placeholder="Cari nama, nomor, atau kantor…" autocomplete="off">
        <div class="row" style="gap:6px;margin-top:8px">
          <button type="button" class="keping" data-pilih="tampil">Pilih yang tampil</button>
          <button type="button" class="keping" data-pilih="kosong">Kosongkan</button>
          <button type="button" class="keping" data-pilih="baru">+ Kontak baru</button>
        </div>
      </div>
      <div class="pilih-isi" id="${idAwalan}PilihIsi"></div>
    </div>
    ${catatan ? `<div class="muted" style="font-size:11.5px;margin-top:6px">${catatan}</div>` : ''}
  </div>`;

/* Modal ringkas untuk menyimpan kontak tanpa meninggalkan layar kirim. Sengaja
   hanya empat medan — sisanya bisa dilengkapi nanti di menu Kontak. */
function modalKontakCepat(saatTersimpan) {
  modal('Kontak baru', `
    <form id="fkb">
      <div class="grid-2">
        <div class="field"><label>Nama</label><input name="nama" required placeholder="mis. Bapak Budi Santosa"></div>
        <div class="field"><label>Nomor WhatsApp</label><input name="nomor" required inputmode="tel" placeholder="08xxxxxxxxxx"></div>
      </div>
      <div class="field"><label>Kantor layanan <span class="muted" style="font-weight:400">(opsional)</span></label><input name="kantor" placeholder="mis. KLL Sewon"></div>
      <div class="field"><label>Grup <span class="muted" style="font-weight:400">(opsional, pisahkan dengan koma)</span></label><input name="grup" placeholder="mis. Pengurus, Panitia Qurban"></div>
      <div class="muted" style="font-size:11.5px">Namanya inilah yang dipakai penanda <code>{{nama}}</code> saat pesan dikirim.</div>
    </form>`, (wadah) => {
    $('#fkbBatal').onclick = tutupModal;
    $('#fkb', wadah).onsubmit = async (ev) => {
      ev.preventDefault();
      const f = new FormData(ev.target);
      try {
        const h = await rpc('kontak.simpan', {
          nama: f.get('nama'), nomor: f.get('nomor'), kantor: f.get('kantor'),
          label: String(f.get('grup') || '').split(',').map((s) => s.trim()).filter(Boolean),
        });
        tutupModal();
        toast(h.baru ? 'Kontak tersimpan dan langsung terpilih.' : 'Nomor itu sudah tersimpan — kontaknya dipilihkan.', 'sukses');
        if (saatTersimpan) await saatTersimpan(h.kontak);
      } catch (e) { toast(e.message, 'galat'); }
    };
  }, `<button type="button" id="fkbBatal" class="btn">Batal</button>
      <button type="submit" form="fkb" class="btn btn-primary">Simpan &amp; pilih</button>`);
}

function pasangPemilihKontak(el, idAwalan, opsi = {}) {
  const akar = $('#' + idAwalan + 'Pilih', el);
  if (!akar) return null;
  const tombol = $('#' + idAwalan + 'PilihTombol', akar);
  const panel = $('#' + idAwalan + 'PilihPanel', akar);
  const cari = $('#' + idAwalan + 'PilihCari', akar);
  const isi = $('#' + idAwalan + 'PilihIsi', akar);
  const ringkas = $('#' + idAwalan + 'PilihRingkas', akar);

  const terpilih = new Set();
  let semua = [];

  const pilihan = () => semua.filter((k) => terpilih.has(k.id));

  const saring = () => {
    const q = (cari.value || '').trim().toLowerCase();
    if (!q) return semua;
    const angka = q.replace(/\D/g, '');
    return semua.filter((k) => String(k.nama).toLowerCase().includes(q)
      || (angka.length >= 3 && String(k.nomor).includes(angka))
      || String(k.kantor || '').toLowerCase().includes(q)
      || (k.grup || []).some((g) => String(g).toLowerCase().includes(q)));
  };

  const gambarRingkas = () => {
    const dipilih = pilihan();
    const n = dipilih.length;
    ringkas.textContent = !n ? 'Belum ada kontak dipilih'
      : n === 1 ? dipilih[0].nama
      : n === 2 ? `${dipilih[0].nama} dan ${dipilih[1].nama}`
      : `${dipilih[0].nama}, ${dipilih[1].nama}, dan ${n - 2} lainnya`;
    akar.classList.toggle('terisi', n > 0);
    if (opsi.saatUbah) opsi.saatUbah(dipilih);
  };

  const gambarIsi = () => {
    const daftar = saring();
    isi.innerHTML = daftar.length ? daftar.map((k) => `
      <label class="pilih-baris${k.diblokir ? ' mati' : ''}"${k.diblokir ? ' title="Kontak ini diblokir, jadi tidak bisa dikirimi"' : ''}>
        <input type="checkbox" class="kotak" value="${k.id}" ${terpilih.has(k.id) ? 'checked' : ''} ${k.diblokir ? 'disabled' : ''}>
        <span class="pilih-nama">${H(k.nama)}</span>
        <span class="pilih-ket">${H(k.nomor)}${k.diblokir ? ' · diblokir' : k.kantor ? ' · ' + H(k.kantor) : ''}</span>
      </label>`).join('')
      : `<p class="muted" style="padding:14px 12px;font-size:12px;margin:0">Tidak ada kontak yang cocok.
         Tekan <strong>+ Kontak baru</strong> di atas untuk menyimpannya lebih dulu.</p>`;
    $$('input[type=checkbox]', isi).forEach((c) => {
      c.onchange = () => {
        if (c.checked) terpilih.add(c.value); else terpilih.delete(c.value);
        gambarRingkas();
      };
    });
  };

  const muat = async (pilihkan) => {
    isi.innerHTML = rangka(4);
    try {
      const d = await rpc('kontak.pilihan');
      semua = d.baris || [];
    } catch (e) {
      isi.innerHTML = `<p style="padding:14px 12px;font-size:12px;margin:0;color:var(--red)">${H(e.message)}</p>`;
      return;
    }
    /* Pilihan yang kontaknya sudah terhapus dibuang, supaya ringkasannya tidak
       menghitung orang yang tidak ada lagi. */
    const hidup = new Set(semua.map((k) => k.id));
    Array.from(terpilih).forEach((i) => { if (!hidup.has(i)) terpilih.delete(i); });
    if (pilihkan) terpilih.add(pilihkan);
    gambarIsi();
    gambarRingkas();
  };

  const buka = (ya) => {
    panel.hidden = !ya;
    tombol.setAttribute('aria-expanded', String(Boolean(ya)));
    if (ya) { cari.value = ''; gambarIsi(); cari.focus(); }
  };

  tombol.onclick = () => buka(panel.hidden);
  cari.oninput = gambarIsi;
  /* Enter di kotak pencarian jangan sampai mengirimkan formulirnya. */
  cari.onkeydown = (ev) => { if (ev.key === 'Enter') ev.preventDefault(); };

  $$('[data-pilih]', panel).forEach((b) => {
    b.onclick = () => {
      if (b.dataset.pilih === 'tampil') {
        saring().filter((k) => !k.diblokir).forEach((k) => terpilih.add(k.id));
      } else if (b.dataset.pilih === 'kosong') {
        terpilih.clear();
      } else {
        modalKontakCepat(async (kontak) => { await muat(kontak.id); });
        return;
      }
      gambarIsi();
      gambarRingkas();
    };
  });

  /* Menutup panel saat menekan di luar. Tanpa ini panelnya menutupi tombol
     kirim dan petugas mengira halamannya macet. */
  const tutupDiLuar = (ev) => { if (!akar.contains(ev.target)) buka(false); };
  document.addEventListener('click', tutupDiLuar);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') buka(false); });

  muat();
  return {
    id: () => Array.from(terpilih),
    pilihan,
    kosongkan: () => { terpilih.clear(); gambarIsi(); gambarRingkas(); },
    muatUlang: muat,
  };
}

/* Layar pemindaian QR.
 *
 * Sebelumnya layar ini sekali tembak: begitu tombol ditekan, ia menanyakan QR
 * lalu langsung menyerah. Padahal QR-nya belum ada — perintahnya baru dititipkan
 * dan gateway baru mengambilnya beberapa detik kemudian. Akibatnya petugas
 * menekan tombol berkali-kali, dan setiap tekanan membuka sambungan baru yang
 * MEMBATALKAN QR sebelumnya, jadi pemindaian tidak pernah selesai.
 *
 * Sekarang perintahnya dikirim SEKALI, lalu layar ini hanya menanyakan keadaan
 * sampai QR-nya datang — dan berhenti sendiri begitu tersambung.
 */
async function bukaLayarQR(id, gantiNomor) {
  let berhenti = false;
  /* muatUlang() hanya ada di dalam halaman Perangkat, sedangkan fungsi ini
     berdiri di luar. Jadi penyegarannya lewat wadah halaman yang sedang
     terbuka — dan kalau petugas keburu pindah halaman, tidak terjadi apa-apa. */
  const segarkan = () => {
    const wadah = $('#isiHalaman');
    if (wadah && negara.halaman === 'perangkat') halaman.perangkat.gambar(wadah).catch(() => {});
  };
  const tutupDanBerhenti = () => { berhenti = true; tutupModal(); segarkan(); };

  modal(gantiNomor ? 'Ganti nomor WhatsApp' : 'Sambungkan WhatsApp', `
    <div id="qrIsi" style="text-align:center;padding:8px 0">
      <div class="rangka" style="width:264px;height:264px;margin:0 auto;border-radius:var(--radius)"></div>
      <p class="muted" id="qrPesan" style="margin-top:14px">Menghubungi gateway…</p>
    </div>`, null,
    '<button class="btn" id="qrTutup" type="button">Tutup</button>');
  $('#qrTutup').onclick = tutupDanBerhenti;

  const tulis = (isiHtml, pesan) => {
    const w = $('#qrIsi');
    if (!w) { berhenti = true; return; }   // modal sudah ditutup petugas
    w.innerHTML = isiHtml + `<p class="muted" id="qrPesan" style="margin-top:14px;font-size:12px">${H(pesan)}</p>`;
  };

  try {
    await rpc(gantiNomor ? 'perangkat.gantiNomor' : 'perangkat.sambung', { id });
  } catch (e) {
    tulis('', e.message);
    return;
  }

  const mulai = Date.now();
  const BATAS_MS = 3 * 60 * 1000;   // QR WhatsApp berganti tiap ~20 detik; 3 menit sudah lebih dari cukup
  while (!berhenti) {
    /* __ujiJedaQr hanya diisi uji tampilan supaya tidak menunggu 2 detik
       per tanya; di lapangan selalu 2 detik. */
    await new Promise((r) => setTimeout(r, window.__ujiJedaQr || 2000));
    if (berhenti) return;
    let h;
    try { h = await rpc('perangkat.periksa', { id }); } catch (e) { continue; }
    if (berhenti) return;

    if (h.status === 'tersambung') {
      tulis('<div style="font-size:40px">✓</div>',
        h.nomor ? `Tersambung sebagai ${h.nomor}.` : 'Tersambung.');
      toast('Perangkat tersambung.', 'sukses');
      setTimeout(tutupDanBerhenti, 1400);
      return;
    }
    if (h.qr) {
      tulis(`<img src="${H(h.qr)}" alt="Kode QR" style="display:block;margin:0 auto;max-width:100%;border:1px solid var(--border);border-radius:var(--radius)">`,
        'Buka WhatsApp di ponsel → Perangkat Tertaut → Tautkan Perangkat, lalu pindai kode ini.');
    } else if (Date.now() - mulai > 25000) {
      tulis('<div class="rangka" style="width:264px;height:264px;margin:0 auto;border-radius:var(--radius)"></div>',
        h.keterangan || 'Gateway belum menjawab. Pastikan jendela gateway di komputer kantor masih terbuka.');
    }

    if (Date.now() - mulai > BATAS_MS) {
      tulis('', 'Sudah tiga menit belum ada yang memindai. Tutup layar ini, lalu coba lagi kalau sudah siap.');
      return;
    }
  }
}

// ============================================================ halaman
const halaman = {};

// ---------------------------------------------------------------- Dasbor
halaman.dasbor = {
  judul: 'Dashboard',
  sub: 'Ringkasan kegiatan komunikasi hari ini',
  async gambar(el) {
    el.innerHTML = rangka(4);
    let d;
    try { d = await rpc('dasbor.ringkas'); } catch (e) { el.innerHTML = galatKotak(e.message); return; }

    /* Judulnya memuat gambar centang, jadi tidak boleh dilolos-HTML — nilainya
       datang dari daftar tetap di atas, bukan dari masukan siapa pun.
       Keterangannya sengaja pendek: enam ubin dalam satu baris hanya terbaca
       kalau tiap barisnya muat tanpa dipotong. */
    const tile = (judul, nilai, catatan, warna) => `
      <div class="stat">
        <div class="lbl">${judul}</div>
        <div class="val"${warna ? ` style="color:${warna}"` : ''}>${H(nilai)}</div>
        <div class="ket">${H(catatan)}</div>
      </div>`;

    const maks = Math.max(1, ...d.grafik.map((g) => g.total));
    const grafik = d.grafik.map((g) => {
      const t = Math.round((g.total / maks) * 100);
      return `<div class="col" style="height:100%" title="${g.tanggal}: ${g.total} pesan">
        <div class="b1" style="height:${Math.max(2, t)}%"></div>
        <span class="lab">${g.tanggal.slice(8)}</span>
      </div>`;
    }).join('');

    el.innerHTML = `
      <div class="ringkas">
        ${tile('Terkirim hari ini', fmtAngka(d.hariIni.terkirim), `dari ${fmtAngka(d.hariIni.total)} pesan`)}
        ${tile(`${CENTANG.sampai} Sampai di HP`, fmtAngka(d.hariIni.sampai), `${persen(d.hariIni.sampai, d.hariIni.terkirim)} dari terkirim`)}
        ${tile(`${CENTANG.dibaca} Dibaca`, fmtAngka(d.hariIni.dibaca), `${persen(d.hariIni.dibaca, d.hariIni.terkirim)} dari terkirim`, d.hariIni.dibaca ? 'var(--green)' : '')}
        ${tile('Menunggu', fmtAngka(d.antrean.antre), d.antrean.dalamJamKirim ? d.antrean.jamKirim : `di luar jam kirim`, d.antrean.antre ? 'var(--accent)' : '')}
        ${tile('Gagal kirim', fmtAngka(d.keseluruhan.gagal), 'perlu ditinjau', d.keseluruhan.gagal ? 'var(--red)' : '')}
        ${tile('\u{1F4AC} Dibalas', fmtAngka((d.balasan || {}).membalas || 0),
          (d.balasan || {}).dikirimi
            ? `${(d.balasan || {}).persen}% dari ${fmtAngka(d.balasan.dikirimi)}`
            : 'belum ada kiriman',
          (d.balasan || {}).membalas ? 'var(--green)' : '')}
        ${tile('Kontak', fmtAngka(d.kontak.total), 'terdaftar')}
      </div>

      <div class="grid-2">
        ${kartu(`
          <h3>Pesan 14 hari terakhir</h3>
          <div class="desc">Seluruh pesan keluar, termasuk yang masih antre</div>
          <div class="spark">${grafik}</div>`)}

        ${kartu(`
          <h3>Perangkat pengirim</h3>
          <div style="margin-top:12px">
            ${d.perangkat.length ? d.perangkat.map((p) => `
              <div style="display:flex;align-items:center;gap:10px;margin-bottom:12px">
                <span style="width:9px;height:9px;border-radius:50%;flex-shrink:0;background:var(${p.status === 'tersambung' ? '--green' : '--red'})"></span>
                <div style="min-width:0;flex:1">
                  <div style="font-size:13px;font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${H(p.nama)}</div>
                  <div class="muted" style="font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${H(p.nomor || 'nomor belum diisi')} · ${H(p.driver)}</div>
                </div>
                ${lencana(p.status)}
              </div>`).join('') : '<p class="muted">Belum ada perangkat.</p>'}
          </div>
          `)}
      </div>

      ${kartu(`<div class="row" style="align-items:center;flex-wrap:nowrap">
        <div style="flex:1;min-width:0">
          <h3>Jalankan antrean sekarang</h3>
          <div class="desc" style="margin-bottom:0">Biasanya berjalan otomatis. Tombol ini untuk memaksa satu putaran.</div>
        </div>
        <button id="prosesAntrean" class="btn btn-primary">Proses sekarang</button>
      </div>`)}

      <div id="kotakKesiapan"></div>`;

    if (bisa('setelan.lihat')) gambarKesiapan($('#kotakKesiapan', el));

    const tombol = $('#prosesAntrean', el);
    if (tombol) tombol.onclick = async () => {
      tombol.disabled = true; tombol.textContent = 'Memproses…';
      try {
        const { laporan } = await rpc('antrean.proses');
        toast(`Diproses ${laporan.diproses}, terkirim ${laporan.terkirim}, gagal ${laporan.gagal}.`, 'sukses');
        halaman.dasbor.gambar(el);
      } catch (e) { toast(e.message, 'galat'); tombol.disabled = false; tombol.textContent = 'Proses sekarang'; }
    };
  },
};

// Daftar periksa sebelum aplikasi dipakai sungguhan
async function gambarKesiapan(wadah) {
  if (!wadah) return;
  let d;
  try { d = await rpc('sistem.kesiapan'); } catch (_) { return; }
  const kurang = d.butir.filter((b) => !b.lolos);
  if (!kurang.length) {
    wadah.innerHTML = kartu(`<div class="row" style="align-items:center;gap:10px;flex-wrap:nowrap">
      <span style="font-size:20px">✅</span>
      <div>
        <div style="font-weight:700;color:var(--green)">Siap dipakai</div>
        <div class="muted" style="font-size:11.5px">Seluruh daftar periksa sebelum dipakai sungguhan sudah terpenuhi.</div>
      </div>
    </div>`);
    return;
  }
  wadah.innerHTML = kartu(`
    <h3>Sebelum dipakai sungguhan
      ${d.siapDeploy
        ? '<span class="badge green">syarat wajib terpenuhi</span>'
        : '<span class="badge red">ada syarat wajib yang belum</span>'}</h3>
    <ul style="list-style:none;display:grid;gap:12px;margin-top:14px">
      ${kurang.map((b) => `<li style="display:flex;gap:10px">
        <span style="flex-shrink:0">${b.wajib ? '⛔' : '⚠️'}</span>
        <div style="min-width:0">
          <div style="font-size:13px;font-weight:600">${H(b.label)}${b.wajib ? '' : ' <span class="muted" style="font-weight:400;font-size:11.5px">(tidak wajib)</span>'}</div>
          <div class="muted" style="font-size:12px">${H(b.saran)}</div>
        </div></li>`).join('')}
    </ul>
    <div class="muted" style="margin-top:14px;padding-top:14px;border-top:1px solid var(--border);font-size:11.5px">${H(d.catatanCron)}</div>`);
}

// ---------------------------------------------------------------- Perangkat
halaman.perangkat = {
  judul: 'Perangkat',
  sub: 'Nomor WhatsApp yang dipakai mengirim',
  async gambar(el) {
    el.innerHTML = rangka(3);
    let d;
    try { d = await rpc('perangkat.daftar'); } catch (e) { el.innerHTML = galatKotak(e.message); return; }
    const bolehUbah = bisa('perangkat.ubah');
    const tp = tandai('perangkat', bolehUbah);

    el.innerHTML = `
      <div class="row" style="align-items:center;margin-bottom:16px;flex-wrap:wrap;gap:8px">
        <p class="muted" style="flex:1;min-width:0">${d.baris.length} perangkat terdaftar</p>
        ${tp.kotakSemua}
        ${tombolHapusSemua(d.baris.length, 'perangkat', false)}
        ${bolehUbah ? '<button id="tambahPerangkat" class="btn btn-primary">+ Tambah perangkat</button>' : ''}
      </div>
      ${tp.bilah}
      ${d.baris.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px">${d.baris.map((p) => `
        <section class="card" style="margin-bottom:0">
          <div style="display:flex;align-items:flex-start;gap:10px">
            ${tp.boleh ? `<input type="checkbox" class="tandai" value="${H(p.id)}" aria-label="Tandai ${H(p.nama)}" style="margin-top:12px;flex:none">` : ''}
            <div style="width:38px;height:38px;display:grid;place-items:center;border-radius:11px;background:var(--accent-soft);font-size:17px;flex-shrink:0">📱</div>
            <div style="min-width:0;flex:1">
              <div style="font-weight:700;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${H(p.nama)}</div>
              <div class="muted" style="font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${H(p.nomor || 'nomor belum diisi')}</div>
            </div>
            ${lencana(p.status)}
          </div>
          <dl style="display:grid;grid-template-columns:1fr 1fr;gap:8px;margin-top:14px;font-size:12px">
            <div><dt class="muted">Pengirim</dt><dd style="font-weight:600">${H(p.driver)}</dd></div>
            <div><dt class="muted">Terpakai hari ini</dt><dd style="font-weight:600">${fmtAngka(p.terpakaiHariIni)}</dd></div>
          </dl>
          ${p.keterangan ? `<p class="muted" style="margin-top:10px;font-size:11.5px">${H(p.keterangan)}</p>` : ''}
          <div class="row" style="gap:8px;margin-top:14px">
            <button data-periksa="${p.id}" class="btn btn-sm">Periksa</button>
            ${bolehUbah ? `
              <button data-sambung="${p.id}" class="btn btn-sm btn-primary">Sambungkan</button>
              <button data-putus="${p.id}" class="btn btn-sm">Putuskan</button>
              <button data-gantinomor="${p.id}" data-nama="${H(p.nama)}" class="btn btn-sm">Ganti nomor</button>
              <button data-ubah="${p.id}" class="btn btn-sm">Ubah</button>
              <button data-hapus="${p.id}" class="btn btn-sm btn-danger">Hapus</button>` : ''}
          </div>
        </section>`).join('')}</div>`
      : kartu(kosong('Belum ada perangkat pengirim. Tambahkan satu untuk mulai mengirim pesan.', '📱'))}`;

    const muatUlang = () => halaman.perangkat.gambar(el);

    const formPerangkat = (p = null) => {
      modal(p ? 'Ubah perangkat' : 'Tambah perangkat', `
        <form id="fp">
          <div class="field">
            <label>Nama perangkat</label>
            <input name="nama" required value="${H(p ? p.nama : '')}" placeholder="mis. Nomor Layanan Donasi">
          </div>
          <div class="grid-2">
            <div class="field">
              <label>Nomor WhatsApp</label>
              <input name="nomor" value="${H(p ? p.nomor : '')}" placeholder="08xxxxxxxxxx">
            </div>
            <div class="field">
              <label>Pengirim</label>
              <select name="driver">
                ${d.driver.map((v) => `<option value="${v.nama}" ${p && p.driver === v.nama ? 'selected' : ''}>${H(v.label)}</option>`).join('')}
              </select>
            </div>
          </div>
          <div class="field">
            <label>Token <span class="muted" style="font-weight:400">(kosongkan bila tidak diubah)</span></label>
            <input name="token" type="password" placeholder="${p && p.token ? '••••••••' : 'token Fonnte / Meta'}">
            <div class="muted" style="font-size:11.5px;margin-top:4px">Mode sandbox tidak memerlukan token.</div>
          </div>
          <div class="field">
            <label>Keterangan</label>
            <input name="keterangan" value="${H(p ? p.keterangan : '')}">
          </div>
        </form>`, (wadah) => {
        $('#fpBatal').onclick = tutupModal;
        $('#fp', wadah).onsubmit = async (ev) => {
          ev.preventDefault();
          const f = new FormData(ev.target);
          const data = Object.fromEntries(f.entries());
          if (p) data.id = p.id;
          try {
            await rpc('perangkat.simpan', data);
            tutupModal(); toast('Perangkat tersimpan.', 'sukses'); muatUlang();
          } catch (e) { toast(e.message, 'galat'); }
        };
      }, `<button type="button" id="fpBatal" class="btn">Batal</button>
          <button type="submit" form="fp" class="btn btn-primary">Simpan</button>`);
    };

    const tombolTambah = $('#tambahPerangkat', el);
    if (tombolTambah) tombolTambah.onclick = () => formPerangkat();

    $$('[data-ubah]', el).forEach((b) => b.onclick = () => formPerangkat(d.baris.find((x) => x.id === b.dataset.ubah)));
    $$('[data-periksa]', el).forEach((b) => b.onclick = async () => {
      try {
        const h = await rpc('perangkat.periksa', { id: b.dataset.periksa });
        toast(`Status: ${h.status}. ${h.keterangan || ''}`.trim(), h.status === 'tersambung' ? 'sukses' : 'ingat');
        muatUlang();
      } catch (e) { toast(e.message, 'galat'); }
    });
    $$('[data-sambung]', el).forEach((b) => b.onclick = () => bukaLayarQR(b.dataset.sambung, false));
    $$('[data-gantinomor]', el).forEach((b) => b.onclick = () => konfirmasi(
      'Ganti nomor WhatsApp?',
      `Sesi nomor lama akan dikeluarkan dari perangkat "${b.dataset.nama}", lalu muncul QR untuk nomor baru. `
      + 'Pesan yang masih antre tetap menunggu dan akan dikirim lewat nomor yang baru.',
      async () => { await bukaLayarQR(b.dataset.gantinomor, true); }, 'Ya, ganti nomor'));
    $$('[data-putus]', el).forEach((b) => b.onclick = () => konfirmasi(
      'Putuskan perangkat?',
      'Pesan yang masih antre akan menunggu sampai perangkat tersambung kembali.',
      async () => {
        try { await rpc('perangkat.putus', { id: b.dataset.putus }); toast('Perangkat diputuskan.', 'ingat'); muatUlang(); }
        catch (e) { toast(e.message, 'galat'); }
      }, 'Ya, putuskan'));
    $$('[data-hapus]', el).forEach((b) => b.onclick = () => konfirmasi(
      'Hapus perangkat?',
      'Tindakan ini tidak dapat dibatalkan. Riwayat pesannya tetap tersimpan.',
      async () => {
        try { const h = await rpc('perangkat.hapus', { id: b.dataset.hapus }); toast(h.pesan, 'sukses'); muatUlang(); }
        catch (e) { toast(e.message, 'galat'); }
      }, 'Ya, hapus'));

    pasangTandai(el, tp, {
      satuan: 'perangkat',
      tindakanBanyak: 'perangkat.hapusBanyak',
      muat: muatUlang,
      semua: {
        tindakan: 'perangkat.hapusSemua',
        jumlah: d.baris.length,
        judul: 'Hapus seluruh perangkat',
        rincian: [
          '<strong>Semua sesi WhatsApp ikut putus.</strong> Tidak ada nomor yang bisa mengirim apa pun sampai ada yang dipindai ulang dari tempat gateway berjalan.',
          'Pesan yang masih antre akan menumpuk tanpa pengirim — bukan gagal, hanya tidak jalan sampai ada perangkat lagi.',
          'Riwayat pesan dan kontak <strong>tidak</strong> disentuh.',
        ],
      },
    });
  },
};

// ---------------------------------------------------------------- Kirim pesan
halaman.kirim = {
  judul: 'Kirim Pesan',
  sub: 'Satu pesan ke kontak pilihan',
  async gambar(el) {
    el.innerHTML = rangka(3);
    let perangkat, templat;
    try {
      [perangkat, templat] = await Promise.all([rpc('perangkat.daftar'), rpc('templat.daftar')]);
    } catch (e) { el.innerHTML = galatKotak(e.message); return; }

    el.innerHTML = `
      <div class="grid-2">
        ${kartu(`
          <form id="fk">
            <div class="field">
              <label for="perangkatPilih">Perangkat pengirim</label>
              <select id="perangkatPilih" name="perangkatId" aria-label="Perangkat pengirim" required>
                ${perangkat.baris.map((p) => `<option value="${p.id}">${H(p.nama)} — ${H(p.status)}</option>`).join('')}
              </select>
            </div>
            ${pemilihKontak('fk', {
              judul: 'Kontak penerima',
              catatan: 'Boleh lebih dari satu. Tiap orang menerima pesannya sendiri dengan namanya sendiri — bukan satu grup berisi semua nomor.',
            })}
            <div class="field">
              <div class="row" style="align-items:center;gap:8px;flex-wrap:nowrap">
                <label for="teksPesanSatuan" style="margin-bottom:0;white-space:nowrap">Isi pesan</label>
                <span style="margin-left:auto;width:220px;max-width:58%">
                <select id="pilihTemplat" aria-label="Pilih template pesan">
                  <option value="">Template</option>
                  ${templat.baris.map((t) => `<option value="${t.id}">${H(t.nama)}</option>`).join('')}
                </select>
                </span>
              </div>
              <textarea id="teksPesanSatuan" name="teks" rows="9" required placeholder="Assalamu'alaikum {{nama}}, ..."></textarea>
              ${kepingPenanda()}
              <div class="muted" style="font-size:11.5px;margin-top:4px">
                <code>{{nama}}</code> diganti nama kontak yang tersimpan, <code>{{kantor}}</code> diganti kantor layanannya.
                Donatur yang minta anonim tetap disapa &ldquo;Bapak/Ibu&rdquo;.
              </div>
            </div>
            ${kotakLampiran('fk')}
            <button class="btn btn-primary btn-block">Masukkan ke antrean kirim</button>
          </form>`)}

        ${kartu(`
          <h3>Pratinjau</h3>
          <div class="desc" id="pratinjauUntuk">Pilih kontak dulu untuk melihat sapaan yang sebenarnya</div>
          <div style="margin-top:14px;border-radius:var(--radius);background:#e6ddd4;padding:14px">
            <div id="pratinjau" style="margin-left:auto;max-width:85%;border-radius:var(--radius);border-top-right-radius:4px;background:#d9fdd3;padding:10px 14px;font-size:13px;color:#1f2937;white-space:pre-wrap;overflow-wrap:break-word">Isi pesan akan tampil di sini…</div>
          </div>
          <div style="margin-top:16px;border-radius:var(--radius);background:var(--accent-soft);padding:14px;font-size:12px;color:var(--text2)">
            <div style="font-weight:700;color:var(--accent-d);margin-bottom:4px">Ingat</div>
            Pesan dikirim dengan jeda aman dan hanya pada jam kirim yang diatur. Kontak yang diblokir dilewati,
            dan alasannya disebutkan sesudah tombol ditekan.
          </div>`)}
      </div>`;

    const area = $('[name=teks]', el);
    const pratinjau = $('#pratinjau', el);
    const kepalaPratinjau = $('#pratinjauUntuk', el);
    let dipilih = [];

    /* Pratinjau memakai nama kontak yang BENAR-BENAR terpilih, bukan "Bapak
       Budi" karangan. Nama karangan membuat penanda terlihat berfungsi walau
       kontaknya belum dipilih — dan itulah persisnya kekeliruan yang mahal:
       pesannya baru ketahuan salah sapa setelah terkirim ke lima ratus orang. */
    const perbarui = () => {
      const contoh = dipilih[0];
      const isi = area.value || '';
      kepalaPratinjau.textContent = !contoh
        ? 'Pilih kontak dulu untuk melihat sapaan yang sebenarnya'
        : `Tampilan yang diterima ${contoh.nama}` + (dipilih.length > 1 ? ` (dan ${dipilih.length - 1} lainnya, masing-masing dengan namanya sendiri)` : '');
      pratinjau.textContent = isi
        ? isi
          /* Kontak anonim disapa "Bapak/Ibu" saat dikirim, jadi pratinjaunya
             harus menyapa begitu juga. Memperlihatkan namanya di sini lalu
             mengirim yang lain adalah pratinjau yang berbohong. */
          .replace(/\{\{\s*nama\s*\}\}/g, contoh ? (contoh.anonim ? 'Bapak/Ibu' : contoh.nama) : 'Bapak/Ibu')
          .replace(/\{\{\s*keterangan\s*\}\}/g, (contoh && contoh.keterangan) || '—')
          .replace(/\{\{\s*kantor\s*\}\}/g, (contoh && contoh.kantor) || '—')
          .replace(/\{\{\s*lembaga\s*\}\}/g, 'LAZISMU Bantul')
        : 'Isi pesan akan tampil di sini…';
    };
    area.addEventListener('input', perbarui);
    pasangKeping(el, area);
    pasangLampiran(el, 'fk');

    const pilih = pasangPemilihKontak(el, 'fk', {
      saatUbah: (daftar) => { dipilih = daftar; perbarui(); },
    });

    $('#pilihTemplat', el).onchange = (ev) => {
      const t = templat.baris.find((x) => x.id === ev.target.value);
      if (!t) return;
      area.value = t.isi;
      pasangLampiranTemplat(el, 'fk', t);
      perbarui();
    };

    $('#fk', el).onsubmit = async (ev) => {
      ev.preventDefault();
      const kontakId = pilih ? pilih.id() : [];
      if (!kontakId.length) {
        toast('Pilih dulu minimal satu kontak penerima.', 'galat');
        return;
      }
      const tombol = ev.target.querySelector('button[type=submit], button:not([type])');
      tombol.disabled = true; tombol.textContent = 'Mengantre…';
      try {
        const data = Object.fromEntries(new FormData(ev.target).entries());
        data.kontakId = kontakId;
        const h = await rpc('pesan.kirim', data);
        toast(h.catatan, h.dilewati && h.dilewati.length ? 'ingat' : 'sukses');
        ev.target.reset();
        if (pilih) pilih.kosongkan();
        dipilih = [];
        perbarui();
      } catch (e) { toast(e.message, 'galat'); }
      tombol.disabled = false; tombol.textContent = 'Masukkan ke antrean kirim';
    };
  },
};

// ---------------------------------------------------------------- Massal
halaman.massal = {
  judul: 'Kiriman Massal',
  sub: 'Kirim ke grup kontak sekaligus',
  async gambar(el) {
    el.innerHTML = rangka(4);
    let perangkat, templat, pilihan, daftar;
    try {
      [perangkat, templat, pilihan, daftar] = await Promise.all([
        rpc('perangkat.daftar'), rpc('templat.daftar'),
        rpc('kontak.pilihan'), rpc('massal.daftar'),
      ]);
    } catch (e) { el.innerHTML = galatKotak(e.message); return; }

    const semuaKontak = pilihan.baris || [];
    const bisaDikirimi = semuaKontak.filter((k) => !k.diblokir);
    const tm = tandai('massal', bisa('massal.kelola'));

    el.innerHTML = `
      <div class="grid-2">
        ${kartu(`
          <form id="fm">
            <div class="field">
              <label for="namaKirimanMassal">Nama kiriman <span class="muted" style="font-weight:400">(boleh dikosongkan bila memilih grup)</span></label>
              <input id="namaKirimanMassal" name="nama" placeholder="mis. Ajakan zakat Ramadan 1447">
              <div class="muted" style="font-size:11.5px;margin-top:4px" id="namaKiriman"></div>
            </div>
            <div class="field">
              <label for="perangkatPilih">Perangkat pengirim</label>
              <select id="perangkatPilih" name="perangkatId" aria-label="Perangkat pengirim" required>
                ${perangkat.baris.map((p) => `<option value="${p.id}">${H(p.nama)}</option>`).join('')}
              </select>
            </div>

            <div class="field">
              <label>Penerima</label>
              <div class="penerima">
                <label class="penerima-baris semua">
                  <input type="radio" class="kotak" name="carePenerima" value="semua" checked>
                  <span class="pilih-nama">Semua kontak</span>
                  <span class="pilih-ket">${fmtAngka(bisaDikirimi.length)} bisa dikirimi</span>
                </label>
                <label class="penerima-baris semua">
                  <input type="radio" class="kotak" name="carePenerima" value="pilih">
                  <span class="pilih-nama">Grup / segmen tertentu</span>
                  <span class="pilih-ket">boleh centang lebih dari satu</span>
                </label>
                <div class="penerima-daftar" id="penerimaDaftar" hidden>
                  <div class="penerima-cari">
                    <input type="search" id="cariPenerima" aria-label="Cari grup atau segmen" placeholder="Cari grup atau segmen…" autocomplete="off">
                    <span class="muted" id="cariPenerimaKet"></span>
                  </div>
                  ${pilihan.grup.length ? `
                    <div class="penerima-judul">Grup buatan sendiri</div>
                    ${pilihan.grup.map((g) => `
                      <label class="penerima-baris">
                        <input type="checkbox" class="kotak" data-grup value="${H(g.nama)}">
                        <span class="pilih-nama">${H(g.nama)}</span>
                        <span class="pilih-ket">${fmtAngka(g.jumlah)} kontak</span>
                      </label>`).join('')}`
                    : `<div class="penerima-judul">Grup buatan sendiri</div>
                       <p class="muted" style="padding:8px 12px;margin:0;font-size:12px">Belum ada grup.
                       Buat di menu <strong>Kontak &rarr; Kelola grup</strong>, lalu masukkan kontaknya.</p>`}
                  <div class="penerima-judul">Segmen</div>
                  ${pilihan.segmen.map((s) => {
                    const n = semuaKontak.filter((k) => (k.segmen || []).includes(s.kode)).length;
                    return `<label class="penerima-baris">
                      <input type="checkbox" class="kotak" data-segmen value="${s.kode}">
                      <span class="pilih-nama">${H(s.label)}</span>
                      <span class="pilih-ket">${fmtAngka(n)} kontak</span>
                    </label>`;
                  }).join('')}
                </div>
              </div>
              <div class="muted" style="font-size:11.5px;margin-top:6px" id="penerimaHitung"></div>
            </div>

            <div class="field">
              <div class="row" style="align-items:center;gap:8px;flex-wrap:nowrap">
                <label for="teksPesanMassal" style="margin-bottom:0;white-space:nowrap">Isi pesan</label>
                <span style="margin-left:auto;width:220px;max-width:58%">
                <select id="pilihTemplat2" aria-label="Pilih template pesan">
                  <option value="">Template</option>
                  ${templat.baris.map((t) => `<option value="${t.id}">${H(t.nama)}</option>`).join('')}
                </select>
                </span>
              </div>
              <textarea id="teksPesanMassal" name="teks" rows="8" required placeholder="Assalamu'alaikum {{nama}}, ..."></textarea>
              ${kepingPenanda()}
              <div class="muted" style="font-size:11.5px;margin-top:4px">Tiap penerima dikirimi terpisah, dengan namanya sendiri.</div>
            </div>
            ${kotakLampiran('fm')}
            <div style="border-radius:var(--radius);background:var(--accent-soft);padding:14px;font-size:12px;color:var(--text2);margin-bottom:12px">
              Kontak yang diblokir otomatis dilewati.
            </div>
            <button class="btn btn-primary btn-block">Jalankan kiriman</button>
          </form>`)}

        ${kartu(`
          <div class="row" style="align-items:center;gap:8px;flex-wrap:wrap">
            <h3 style="flex:1;min-width:0">Riwayat kiriman</h3>
            ${tm.kotakSemua}
            ${tombolHapusSemua(daftar.baris.length, 'kiriman massal', false)}
          </div>
          ${tm.bilah}
          <div style="margin-top:14px;display:grid;gap:12px;max-height:28rem;overflow-y:auto">
            ${daftar.baris.length ? daftar.baris.map((m) => `
              <div class="massal-kartu" style="border:1px solid var(--border);border-radius:var(--radius);padding:12px 14px">
                <div style="display:flex;align-items:flex-start;gap:8px">
                  ${tm.boleh ? `<input type="checkbox" class="tandai" value="${H(m.id)}" aria-label="Tandai ${H(m.nama)}" style="margin-top:2px;flex:none">` : ''}
                  <button type="button" data-buka="${H(m.id)}" class="massal-judul" aria-expanded="false"
                    style="flex:1;min-width:0;display:flex;align-items:center;gap:6px;background:none;border:0;padding:0;text-align:left;cursor:pointer;color:inherit;font:inherit">
                    <span data-panah style="flex:none;transition:transform .18s ease;display:inline-block">&#9656;</span>
                    <span style="font-size:13px;font-weight:600;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${H(m.nama)}</span>
                  </button>
                  ${m.status === 'berjalan' ? `<button data-henti="${m.id}" class="btn btn-ghost btn-sm" style="flex-shrink:0;color:var(--red)">hentikan</button>` : ''}
                </div>
                <p class="muted" style="font-size:11.5px">${fmtJarak(m.dibuat)} · ${fmtAngka(m.jumlah)} penerima${m.penerimaTertulis ? ' · ' + H(m.penerimaTertulis) : ''}</p>
                <div class="row" style="gap:6px;margin-top:8px;flex-wrap:wrap">
                  <span class="badge grey">antre ${m.statistik.antre}</span>
                  <span class="badge blue">terkirim ${m.statistik.terkirim}</span>
                  <span class="badge green">dibaca ${m.statistik.dibaca}</span>
                  ${m.dibalas ? `<span class="badge purple">dibalas ${m.dibalas}</span>` : ''}
                  ${m.statistik.gagal ? `<span class="badge red">gagal ${m.statistik.gagal}</span>` : ''}
                </div>
                <div data-rincian="${H(m.id)}" hidden style="margin-top:10px;border-top:1px solid var(--border2);padding-top:10px"></div>
              </div>`).join('') : '<p class="muted">Belum ada kiriman massal.</p>'}
          </div>`)}
      </div>`;

    $('#pilihTemplat2', el).onchange = (ev) => {
      const t = templat.baris.find((x) => x.id === ev.target.value);
      if (!t) return;
      $('[name=teks]', el).value = t.isi;
      pasangLampiranTemplat(el, 'fm', t);
    };
    pasangKeping(el, $('[name=teks]', el));
    pasangLampiran(el, 'fm');

    /* Jumlah penerima dihitung di tampilan SEBELUM tombol ditekan. Angka yang
       baru muncul sesudah kiriman berjalan datang terlambat: yang perlu
       dipastikan petugas adalah "ini benar 240 orang, bukan 2.400", dan itu
       harus terlihat sewaktu masih bisa dibatalkan. */
    const daftarPenerima = $('#penerimaDaftar', el);
    const hitungEl = $('#penerimaHitung', el);
    const modePilih = () => ($('[name=carePenerima]:checked', el) || {}).value === 'pilih';
    const grupTerpilih = () => $$('[data-grup]:checked', el).map((c) => c.value);
    const segmenTerpilih = () => $$('[data-segmen]:checked', el).map((c) => c.value);

    const hitungPenerima = () => {
      if (!modePilih()) return bisaDikirimi;
      const g = new Set(grupTerpilih());
      const s = new Set(segmenTerpilih());
      if (!g.size && !s.size) return [];
      /* Gabungan, bukan irisan — mencentang dua grup berarti mengirimi
         keduanya. Lihat catatan yang sama di massal.kirim (api/blast.js). */
      return bisaDikirimi.filter((k) =>
        (k.grup || []).some((x) => g.has(x)) || (k.segmen || []).some((x) => s.has(x)));
    };

    /* DAFTAR GRUP MENUTUP SENDIRI SAAT DIKLIK DI LUARNYA.

       Yang menentukan penerima tetap radio "Grup / segmen tertentu", bukan
       terbuka-tertutupnya daftar. Jadi menutup daftarnya TIDAK membatalkan
       centangan: yang dicentang tetap terkirim, dan hitungannya tetap
       terlihat di bawah kotak. Kalau menutup berarti membatalkan, satu klik
       tidak sengaja di luar kotak akan menghapus pilihan yang disusun
       berhati-hati, dan itu baru ketahuan setelah terkirim. */
    let daftarDibuka = false;
    const bolehTampil = () => modePilih() && daftarDibuka;

    const perbaruiHitung = () => {
      daftarPenerima.hidden = !bolehTampil();
      const n = hitungPenerima().length;
      const diblokir = semuaKontak.length - bisaDikirimi.length;
      hitungEl.innerHTML = modePilih() && !grupTerpilih().length && !segmenTerpilih().length
        ? '<span style="color:var(--red)">Belum ada grup atau segmen yang dicentang.</span>'
        : `Akan dikirimi <strong>${fmtAngka(n)}</strong> kontak.`
          + (diblokir ? ` ${fmtAngka(diblokir)} kontak diblokir dan tidak ikut dihitung.` : '');
    };

    /* PENCARIAN DI DALAM DAFTAR PENERIMA.
       Dengan puluhan grup, menemukan satu nama berarti menggulir sambil
       membaca satu per satu, dan itu justru saat paling mudah salah centang. */
    const cari = $('#cariPenerima', el);
    const cariKet = $('#cariPenerimaKet', el);
    function saringDaftar() {
      const q = (cari ? cari.value : '').trim().toLowerCase();
      let tampil = 0;
      for (const b of $$('.penerima-daftar .penerima-baris', el)) {
        const nama = (b.querySelector('.pilih-nama') || {}).textContent || '';
        const kotak = b.querySelector('input');
        /* Yang sudah dicentang tidak pernah disembunyikan: menyembunyikannya
           membuat penerima ikut terkirim tanpa terlihat di layar. */
        const cocok = !q || nama.toLowerCase().includes(q) || (kotak && kotak.checked);
        b.hidden = !cocok;
        if (cocok) tampil++;
      }
      /* Judul kelompok ikut disembunyikan kalau tidak ada isinya yang tampil. */
      $$('.penerima-daftar .penerima-judul', el).forEach((j) => {
        let ada = false;
        for (let n = j.nextElementSibling; n && !n.classList.contains('penerima-judul'); n = n.nextElementSibling) {
          if (n.classList.contains('penerima-baris') && !n.hidden) { ada = true; break; }
        }
        j.hidden = !ada;
      });
      if (cariKet) cariKet.textContent = q ? tampil + ' cocok' : '';
    }
    if (cari) cari.oninput = saringDaftar;

    /* NAMA KIRIMAN MENGIKUTI GRUP YANG DICENTANG.
       Nama yang diketik petugas TIDAK ditimpa dan kursornya tidak dilompati:
       nama grup ditambahkan di belakangnya saat dikirim, dan hasil akhirnya
       diperlihatkan di bawah kotaknya supaya tidak ada kejutan. */
    const namaEl = $('[name=nama]', el);
    const namaKet = $('#namaKiriman', el);
    const labelTerpilih = () => grupTerpilih().concat(segmenTerpilih().map((k) => {
      const s2 = pilihan.segmen.find((x) => x.kode === k);
      return s2 ? s2.label : k;
    }));
    function namaAkhir() {
      const diketik = (namaEl.value || '').trim();
      if (!modePilih()) return diketik;
      const lab = labelTerpilih();
      if (!lab.length) return diketik;
      const gabung = lab.slice(0, 3).join(', ') + (lab.length > 3 ? ' +' + (lab.length - 3) + ' lagi' : '');
      return diketik ? diketik + ' \u00b7 ' + gabung : gabung;
    }
    function perbaruiNama() {
      if (!namaKet) return;
      const akhir = namaAkhir();
      const diketik = (namaEl.value || '').trim();
      namaKet.innerHTML = (akhir && akhir !== diketik)
        ? 'Tersimpan sebagai: <strong>' + H(akhir) + '</strong>'
        : '';
      /* required dilepas saat grup sudah dicentang: namanya memang boleh
         dikosongkan, dan nama grup yang dipakai. */
      namaEl.required = !akhir;
    }
    namaEl.addEventListener('input', perbaruiNama);
    $$('[name=carePenerima], [data-grup], [data-segmen]', el).forEach((c) => {
      c.onchange = () => {
        /* Berpindah radio lewat papan tik memicu change tanpa click, jadi
           keadaan terbuka ikut disetel di sini. */
        if (c.name === 'carePenerima') daftarDibuka = c.value === 'pilih';
        perbaruiHitung(); saringDaftar(); perbaruiNama();
      };
    });

    /* Memilih "Grup / segmen tertentu" membuka daftarnya; memilih "Semua
       kontak" menutupnya. Mengeklik barisnya lagi saat sudah terpilih ikut
       membuka kembali, karena itulah yang dicari orang setelah daftarnya
       tertutup sendiri. */
    $$('[name=carePenerima]', el).forEach((r) => {
      const baris = r.closest('.penerima-baris') || r;
      baris.addEventListener('click', () => {
        daftarDibuka = r.value === 'pilih';
        perbaruiHitung();
        if (daftarDibuka && cari) { saringDaftar(); }
      });
    });

    /* Klik di luar kotak penerima menutup daftarnya. Klik DI DALAMNYA tidak,
       termasuk saat sedang mencentang atau mengetik di kotak pencarian. */
    const kotakPenerima = daftarPenerima.closest('.penerima');
    const tutupBilaDiLuar = (ev) => {
      if (!daftarDibuka) return;
      if (kotakPenerima && kotakPenerima.contains(ev.target)) return;
      daftarDibuka = false;
      perbaruiHitung();
    };
    document.addEventListener('pointerdown', tutupBilaDiLuar);
    /* Esc menutup juga, dan tanpa menyentuh centangannya. */
    const tutupDenganEsc = (ev) => {
      if (ev.key !== 'Escape' || !daftarDibuka) return;
      daftarDibuka = false;
      perbaruiHitung();
    };
    document.addEventListener('keydown', tutupDenganEsc);
    /* Halaman Broadcast menggambar ulang isinya tanpa memuat ulang peramban,
       jadi penangan yang dipasang di document harus ikut dilepas. Tanpa ini,
       tiap kali halaman digambar ulang bertambah satu penangan yang menunjuk
       ke elemen yang sudah tidak ada. */
    if (el.__lepasPenerima) el.__lepasPenerima();
    el.__lepasPenerima = () => {
      document.removeEventListener('pointerdown', tutupBilaDiLuar);
      document.removeEventListener('keydown', tutupDenganEsc);
      el.__lepasPenerima = null;
    };
    perbaruiHitung();
    perbaruiNama();

    /* RINCIAN DIBUKA SAAT DIKLIK, BUKAN DIMUAT SEMUA DI AWAL.
       Satu kiriman bisa berisi ratusan penerima; memuat rinciannya untuk
       setiap kartu di layar berarti mengunduh ribuan baris yang tidak sedang
       dilihat siapa pun. Sekali dibuka, hasilnya disimpan supaya menutup lalu
       membuka lagi tidak meminta ulang. */
    const LENCANA = { dibaca: 'green', sampai: 'blue', terkirim: 'blue', antre: 'grey', gagal: 'red' };
    $$('[data-buka]', el).forEach((tombol) => {
      tombol.onclick = async () => {
        const id = tombol.dataset.buka;
        const kotak = $('[data-rincian="' + id + '"]', el);
        const panah = tombol.querySelector('[data-panah]');
        if (!kotak) return;
        const buka = kotak.hidden;
        kotak.hidden = !buka;
        tombol.setAttribute('aria-expanded', String(buka));
        if (panah) panah.style.transform = buka ? 'rotate(90deg)' : '';
        if (!buka || kotak.dataset.terisi) return;

        kotak.innerHTML = '<p class="muted" style="font-size:12px">Memuat rincian…</p>';
        try {
          const d = await rpc('massal.detail', { id });
          if (!d.baris.length) {
            kotak.innerHTML = '<p class="muted" style="font-size:12px">Rincian per penerima sudah tidak tersimpan.</p>';
          } else {
            kotak.innerHTML = '<div style="max-height:16rem;overflow-y:auto;display:grid;gap:6px">'
              + d.baris.map((r) => '<div style="display:flex;align-items:center;gap:8px;font-size:12px">'
                + '<span style="flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'
                + H(r.nama || r.nomor) + (r.nama ? ' <span class="muted">' + H(r.nomor) + '</span>' : '') + '</span>'
                + '<span class="badge ' + (LENCANA[r.status] || 'grey') + '" style="flex:none">' + H(r.status) + '</span>'
                + (r.galat ? '<span class="muted" style="flex:none;max-width:40%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">' + H(r.galat) + '</span>' : '')
                + '</div>').join('')
              + '</div>';
          }
          kotak.dataset.terisi = '1';
        } catch (e) {
          kotak.innerHTML = '<p style="font-size:12px;color:var(--red)">' + H(e.message) + '</p>';
        }
      };
    });

    $$('[data-henti]', el).forEach((b) => b.onclick = () => konfirmasi(
      'Hentikan kiriman?', 'Pesan yang belum terkirim akan dibatalkan. Yang sudah terkirim tidak dapat ditarik.',
      async () => {
        try { const h = await rpc('massal.hentikan', { id: b.dataset.henti }); toast(h.pesan, 'ingat'); halaman.massal.gambar(el); }
        catch (e) { toast(e.message, 'galat'); }
      }, 'Ya, hentikan'));

    pasangTandai(el, tm, {
      satuan: 'kiriman massal',
      tindakanBanyak: 'massal.hapusBanyak',
      muat: () => halaman.massal.gambar(el),
      semua: {
        tindakan: 'massal.hapusSemua',
        jumlah: daftar.baris.length,
        judul: 'Hapus seluruh riwayat kiriman massal',
        rincian: [
          'Pesan yang masih <strong>antre</strong> di bawah kiriman itu ikut dibatalkan — kalau tidak, ia tetap terkirim sementara catatan asalnya sudah hilang.',
          'Riwayat pesan yang sudah terkirim <strong>tidak</strong> dihapus; yang hilang hanya pengelompokannya per kiriman.',
          'Kontak dan template <strong>tidak</strong> disentuh.',
        ],
      },
    });

    $('#fm', el).onsubmit = async (ev) => {
      ev.preventDefault();
      const data = Object.fromEntries(new FormData(ev.target).entries());
      delete data.carePenerima;
      /* Nama akhirnya dipakai apa adanya, termasuk saat kotaknya dikosongkan
         dan nama grup yang jadi namanya. Inilah yang tadi diperlihatkan di
         bawah kotak nama, jadi yang tersimpan sama dengan yang dibaca. */
      data.nama = namaAkhir();
      if (!data.nama) { toast('Isi nama kiriman, atau centang grupnya dulu.', 'galat'); return; }
      if (modePilih()) {
        data.grup = grupTerpilih();
        data.segmen = segmenTerpilih();
        if (!data.grup.length && !data.segmen.length) {
          toast('Centang dulu grup atau segmen penerimanya.', 'galat');
          return;
        }
      } else {
        data.grup = [];
        data.segmen = [];
      }
      const jumlah = hitungPenerima().length;
      if (!jumlah) { toast('Tidak ada kontak yang bisa dikirimi pada pilihan itu.', 'galat'); return; }
      konfirmasi('Jalankan kiriman massal?',
        `${fmtAngka(jumlah)} kontak akan dikirimi bertahap dengan jeda aman. `
        + 'Pesan yang sudah terkirim tidak dapat ditarik.',
        async () => {
          try {
            const h = await rpc('massal.kirim', data);
            toast(h.catatan, 'sukses');
            halaman.massal.gambar(el);
          } catch (e) { toast(e.message, 'galat'); }
        }, 'Ya, kirim');
    };
  },
};

// ---------------------------------------------------------------- Antrean
halaman.antrean = {
  judul: 'Antrean & Status',
  /* Halaman ini TIDAK dihapus setelah Percakapan ada, dan bukan karena
     sayang. Yang dikerjakan di sini tidak ada padanannya di layar
     percakapan: menyaring per status, mencari di seluruh pesan sekaligus,
     membatalkan yang masih antre, mengulang yang gagal, dan membersihkan
     riwayat. Percakapan untuk membaca dan menjawab; halaman ini untuk
     mengurus pengirimannya. */
  sub: 'Status pengiriman tiap pesan, antrean, dan yang gagal',
  saring: { status: '', cari: '', halaman: 1 },
  async gambar(el) {
    const s = halaman.antrean.saring;
    el.innerHTML = `
      <div class="table-wrap">
        <div class="toolbar">
          <input id="cari" class="search" type="search" aria-label="Cari nomor, nama, atau isi pesan" value="${H(s.cari)}" placeholder="Cari nomor, nama, atau isi pesan…">
          <span style="width:190px;flex:none"><select id="status">
            ${['', 'antre', 'terkirim', 'sampai', 'dibaca', 'gagal', 'dibatalkan', 'masuk']
              .map((v) => `<option value="${v}" ${s.status === v ? 'selected' : ''}>${v || 'Semua status'}</option>`).join('')}
          </select></span>
        </div>
        <div id="tabel">${rangka(6)}</div>
      </div>`;

    $('#status', el).onchange = (ev) => { s.status = ev.target.value; s.halaman = 1; halaman.antrean.gambar(el); };
    let jeda;
    $('#cari', el).oninput = (ev) => {
      clearTimeout(jeda);
      jeda = setTimeout(() => { s.cari = ev.target.value; s.halaman = 1; halaman.antrean.gambar(el); }, 350);
    };

    let d;
    try { d = await rpc('pesan.daftar', s); } catch (e) { $('#tabel', el).innerHTML = galatKotak(e.message); return; }

    const bolehUbah = bisa('pesan.kirim');
    const t = tandai('antrean', bolehUbah);
    const tersaring = Boolean(s.status || s.cari);
    const halamanTotal = Math.max(1, Math.ceil(d.total / d.perHalaman));

    $('#tabel', el).innerHTML = d.baris.length ? stripTandai(t, tombolHapusSemua(d.total, 'riwayat pesan', tersaring)) + `
      <table>
        <thead>
          <tr>
            ${t.th}
            <th>Penerima</th>
            <th>Isi</th>
            <th>Status</th>
            <th>Waktu</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          ${d.baris.map((p) => `
            <tr>
              ${t.td(p.id)}
              <td>
                <div style="font-weight:600">${H(p.nama || p.nomor)}</div>
                <div class="muted" style="font-size:11.5px">${H(p.nomor)} ${p.arah === 'masuk' ? '· masuk' : ''}</div>
              </td>
              <td style="max-width:20rem">
                <div class="muted" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${H(p.isi.teks)}</div>
                ${p.galatTerakhir ? `<div style="font-size:11.5px;color:var(--red);overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${H(p.galatTerakhir)}</div>` : ''}
              </td>
              <td>${lencana(p.status)}</td>
              <td class="muted" style="font-size:11.5px;white-space:nowrap">${fmtJarak(p.dibuat)}</td>
              <td class="actions-cell" style="justify-content:flex-end">
                ${bolehUbah && p.status === 'antre' ? `<button data-batal="${p.id}" class="btn btn-ghost btn-sm">batalkan</button>` : ''}
                ${bolehUbah && ['gagal', 'dibatalkan'].includes(p.status) ? `<button data-ulang="${p.id}" class="btn btn-ghost btn-sm">ulangi</button>` : ''}
                ${bolehUbah ? `<button data-hapusp="${p.id}" class="btn btn-ghost btn-sm" style="color:var(--red)">hapus</button>` : ''}
              </td>
            </tr>`).join('')}
        </tbody>
      </table>
      <div class="toolbar" style="border-bottom:none;border-top:1px solid var(--border)">
        <p class="muted" style="flex:1;font-size:11.5px">${fmtAngka(d.total)} pesan · halaman ${d.halaman} dari ${halamanTotal}</p>
        <button id="sebelum" ${d.halaman <= 1 ? 'disabled' : ''} class="btn btn-sm">Sebelumnya</button>
        <button id="sesudah" ${d.halaman >= halamanTotal ? 'disabled' : ''} class="btn btn-sm">Berikutnya</button>
      </div>` : kosong('Belum ada pesan yang cocok dengan saringan ini.', '📭');

    const sb = $('#sebelum', el); if (sb) sb.onclick = () => { s.halaman--; halaman.antrean.gambar(el); };
    const ss = $('#sesudah', el); if (ss) ss.onclick = () => { s.halaman++; halaman.antrean.gambar(el); };

    $$('[data-batal]', el).forEach((b) => b.onclick = async () => {
      try { await rpc('pesan.batal', { id: b.dataset.batal }); toast('Pesan dibatalkan.', 'ingat'); halaman.antrean.gambar(el); }
      catch (e) { toast(e.message, 'galat'); }
    });
    $$('[data-ulang]', el).forEach((b) => b.onclick = async () => {
      try { await rpc('pesan.ulangi', { id: b.dataset.ulang }); toast('Pesan dimasukkan ke antrean lagi.', 'sukses'); halaman.antrean.gambar(el); }
      catch (e) { toast(e.message, 'galat'); }
    });

    $$('[data-hapusp]', el).forEach((b) => {
      const p = d.baris.find((x) => x.id === b.dataset.hapusp) || {};
      b.onclick = () => konfirmasi('Hapus riwayat pesan ini?',
        p.status === 'antre'
          ? 'Pesan ini masih antre. Menghapusnya berarti ia tidak jadi dikirim, dan catatannya hilang.'
          : 'Catatannya hilang dari daftar. Pesan yang sudah terkirim tetap ada di HP penerima — menghapus di sini tidak menariknya kembali.',
        async () => {
          try { await rpc('pesan.hapus', { id: b.dataset.hapusp }); toast('Riwayat pesan dihapus.', 'sukses'); halaman.antrean.gambar(el); }
          catch (e) { toast(e.message, 'galat'); }
        }, 'Ya, hapus');
    });

    pasangTandai(el, t, {
      satuan: 'riwayat pesan',
      tindakanBanyak: 'pesan.hapusBanyak',
      muat: () => halaman.antrean.gambar(el),
      semua: {
        tindakan: 'pesan.hapusSemua',
        jumlah: d.total,
        data: { status: s.status, cari: s.cari },
        judul: tersaring ? 'Hapus semua hasil saringan ini' : 'Hapus seluruh riwayat pesan',
        catatan: tersaring
          ? 'Hanya pesan yang cocok dengan saringan yang sedang aktif.'
          : 'Seluruh pesan keluar dan masuk — termasuk yang masih antre, jadi yang belum terkirim tidak jadi dikirim.',
        rincian: [
          'Kontak, templat, dan grup <strong>tidak</strong> disentuh.',
          'Catatan audit <strong>tidak</strong> dihapus — termasuk catatan bahwa Anda melakukan ini.',
          'Angka pada riwayat kiriman massal ikut berkurang, karena pesannya sudah tidak ada.',
          'Pesan yang sudah sampai tetap ada di HP penerima — menghapus di sini tidak menariknya kembali.',
        ],
      },
    });
  },
};

// ---------------------------------------------------------------- Kontak
// ---------------------------------------------------------------- Percakapan
/* KOTAK MASUK BERBENTUK PERCAKAPAN.
 *
 * Yang digantikan: halaman riwayat yang menderetkan SETIAP pesan sebagai baris
 * tersendiri. Pesan kita, balasan donatur, lalu balasan kita lagi — tiga baris
 * yang tidak saling mengenal, tersebar di antara sembilan puluh baris lain. Satu
 * donatur yang bertanya empat kali terlihat seperti empat kejadian terpisah, dan
 * tidak ada satu pun tempat di layar yang bisa menjawab "ini sudah dijawab
 * belum". Petugas akhirnya menjawab dari WhatsApp di ponselnya sendiri, dan
 * sejak itu lembaga tidak punya catatan percakapannya lagi.
 *
 * Bentuk yang dipakai di sini sengaja bentuk yang sudah dikenal semua orang:
 * daftar di kiri satu baris per kontak, utasnya di kanan, gelembung kiri-kanan,
 * centang di bawah pesan keluar, dan kotak tulis di bawah. Tidak ada yang perlu
 * dipelajari.
 *
 * TIGA HAL YANG DIPUTUSKAN DENGAN SENGAJA:
 *
 * 1. GRUP IKUT DI DAFTAR YANG SAMA, tidak dipisah ke tab sendiri. "Grup" di
 *    aplikasi ini bukan grup WhatsApp — ia label kontak, dan broadcast ke grup
 *    adalah ratusan pesan pribadi serempak. Jadi utas grup berisi kiriman
 *    massalnya sebagai gelembung, lengkap dengan angka terkirim/sampai/dibaca,
 *    ditambah balasan yang datang dari anggotanya. Itu yang membuat "lihat
 *    broadcast per grup" masuk akal tanpa mengarang grup yang tidak pernah ada.
 *
 * 2. DI UTAS GRUP TIDAK ADA KOTAK TULIS. Satu kotak tulis di sana akan terbaca
 *    sebagai "kirim ke grup", padahal yang terjadi ratusan pesan serempak —
 *    tanpa jeda aman, tanpa batas harian, tanpa daftar penerima. Itu pekerjaan
 *    Kiriman Massal, dan di sini cuma ditunjukkan jalannya.
 *
 * 3. PENYEGARANNYA MENANYAKAN SATU ANGKA, bukan seluruh daftar. Layar ini
 *    terbuka sepanjang jam kerja. Kalau tiap beberapa detik ia memuat ratusan
 *    dokumen pesan hanya untuk menyimpulkan "tidak ada yang berubah", satu tab
 *    menghabiskan kuota egress Supabase sendirian. Jadi yang ditanyakan adalah
 *    'inbox.denyut' — satu kunci, satu angka — dan daftarnya baru diminta kalau
 *    angkanya bergerak. Denyutnya dinaikkan di satu pintu di server
 *    (antrean.simpanPesan), jadi centang "dibaca" yang datang dari gateway pun
 *    ikut menggerakkan layar ini.
 */
halaman.percakapan = {
  judul: 'Percakapan',
  sub: 'Kotak masuk WhatsApp lembaga',

  /* Disimpan di luar gambar() karena halaman ini digambar ulang sendiri setiap
     ada pesan baru. Kalau utas yang terbuka, kata pencarian, dan naskah yang
     sedang ditulis ikut lahir ulang tiap kali, petugas akan kehilangan kalimat
     yang belum selesai diketik persis saat donatur mengirim pesan — yaitu saat
     yang paling sering terjadi. */
  keadaan: { kunci: null, cari: '', denyut: 0, gen: 0, draf: {} },

  async gambar(el) {
    const s = halaman.percakapan.keadaan;
    const gen = ++s.gen;                 /* penggambaran lama berhenti sendiri */

    let d;
    try { d = await rpc('inbox.daftar', { cari: s.cari }); }
    catch (e) { el.innerHTML = galatKotak(e.message); return; }
    if (gen !== s.gen) return;
    s.denyut = d.denyut || 0;

    const baris = d.baris || [];
    /* Utas yang terbuka bisa hilang dari daftar: pesannya dihapus, atau kata
       pencarian berubah. Yang dibuka tetap dipertahankan kalau masih ada;
       kalau tidak, layar kanan kembali kosong alih-alih memperlihatkan utas
       yang tidak ada padanannya di kiri. */
    const adaKunci = new Set(baris.map((b) => b.kunci));
    if (s.kunci && !adaKunci.has(s.kunci)) s.kunci = null;

    const terbuka = Boolean(s.kunci);
    el.innerHTML = `
      <div class="pc${terbuka ? ' pc-buka' : ''}" id="pc">
        <aside class="pc-sisi">
          <div class="pc-cari">
            <input type="search" id="pcCari" placeholder="Cari nama, nomor, atau isi pesan"
              value="${H(s.cari)}" aria-label="Cari percakapan">
          </div>
          <div class="pc-daftar" id="pcDaftar">${gambarDaftarPercakapan(baris, s.kunci)}</div>
        </aside>
        <section class="pc-utas" id="pcUtas">${terbuka ? rangka(6) : kosongUtas(baris.length)}</section>
      </div>`;

    /* Pencarian tidak menggambar ulang seluruh halaman tiap ketikan: yang
       diganti cuma daftar di kiri, supaya utas yang sedang dibaca tidak
       berkedip dan gulirannya tidak melompat ke atas. */
    const kCari = $('#pcCari', el);
    let jedaCari = null;
    kCari.oninput = () => {
      clearTimeout(jedaCari);
      jedaCari = setTimeout(async () => {
        s.cari = kCari.value;
        try {
          const h = await rpc('inbox.daftar', { cari: s.cari });
          const w = $('#pcDaftar', el);
          if (w) w.innerHTML = gambarDaftarPercakapan(h.baris || [], s.kunci);
          pasangBarisPercakapan(el);
        } catch (e) { toast(e.message, 'galat'); }
      }, 300);
    };

    pasangTinggiPercakapan(el);
    pasangBarisPercakapan(el);
    if (terbuka) await gambarUtasPercakapan(el, s.kunci, gen);

    /* --- denyut: satu angka, ditanyakan berulang ---------------------------
       Jedanya 6 detik selagi tab dilihat. Tab yang tersembunyi tidak
       menanyakan apa pun: tidak ada yang melihat hasilnya. */
    (async function pantau() {
      while (negara.halaman === 'percakapan' && gen === s.gen) {
        await new Promise((r) => setTimeout(r, 6000));
        if (negara.halaman !== 'percakapan' || gen !== s.gen) return;
        if (document.hidden || $('#modalBg').classList.contains('show')) continue;

        /* Dorongan antrean hanya kalau memang ada yang menunggu dikirim di
           utas yang sedang terbuka. Tanpa syarat itu, layar yang dibiarkan
           terbuka memanggil pemroses antrean sepuluh kali per menit tanpa ada
           satu pun pesan untuk diproses. */
        if (s.adaTertunda && bisa('pesan.kirim')) {
          try { await rpc('antrean.proses', { diam: true }); } catch (_) { /* dorongan saja */ }
          if (gen !== s.gen) return;
        }

        let h;
        try { h = await rpc('inbox.denyut'); } catch (_) { continue; }
        if (gen !== s.gen) return;
        if (Number(h.denyut || 0) === Number(s.denyut)) continue;

        simpanDrafPercakapan(el);
        await halaman.percakapan.gambar(el);   /* gen naik, putaran ini berhenti */
        return;
      }
    })();
  },
};

/* Naskah yang sedang diketik disimpan sebelum halaman lahir ulang, lalu
   dipasang kembali. Yang paling sering terjadi justru yang paling menjengkelkan:
   donatur mengirim pesan tepat saat petugas mengetik jawaban, halaman digambar
   ulang, dan setengah kalimat itu hilang. */
function simpanDrafPercakapan(el) {
  const s = halaman.percakapan.keadaan;
  const t = $('#pcTeks', el);
  if (t && s.kunci) s.draf[s.kunci] = t.value;
}

/* TINGGI PANELNYA DIHITUNG, BUKAN DITEBAK DI CSS.
 *
 * Panel ini harus berhenti tepat di dasar layar: yang bergulir isinya, bukan
 * halamannya, supaya kotak tulis tidak pernah turun ke bawah lipatan. Dengan
 * CSS saja, angkanya harus ditebak dari tinggi bilah atas dan judul halaman,
 * dan tebakan itu MELESET KE DUA ARAH sekaligus. Diukur di peramban: kotak
 * tulisnya jatuh 11 px di bawah layar ponsel, jadi tidak terlihat sama sekali,
 * sementara di laptop 1280x800 justru tersisa 146 px kosong di bawahnya, yaitu
 * sepertiga ruang percakapan yang terbuang.
 *
 * KENAPA PAKAI ResizeObserver DAN BUKAN SEKALI HITUNG.
 * Penggambaran PERTAMA terjadi saat layar pemuatan masih menutupi aplikasi:
 * #appView masih ber-kelas 'hidden', jadi display-nya none dan SELURUH ukuran
 * yang ditanyakan ke peramban bernilai nol. Jarak ke tepi atas terbaca 0,
 * tingginya jadi setinggi layar penuh, dan panelnya menjulur 86 px melewati
 * dasar layar. Gejalanya menipu: halamannya bisa digulir sedikit, isi
 * percakapannya juga bisa digulir sendiri, dan kotak tulisnya kadang terlihat
 * kadang tidak tergantung panjang percakapan. ResizeObserver menjawabnya di
 * sumbernya: begitu aplikasinya benar-benar terlihat, ukurannya berubah dari
 * nol dan hitungannya diulang dengan angka yang sungguhan.
 */
function pasangTinggiPercakapan(el) {
  const MINIMAL = 380;       /* di bawah ini percakapannya tidak terbaca lagi */
  const hitung = () => {
    const pc = $('#pc', el);
    if (!pc || !pc.isConnected) return;
    const kotak = pc.getBoundingClientRect();
    if (!kotak.width) return;                 /* masih tersembunyi, tunggu saja */
    /* Ruang bawahnya diambil dari padding .main, bukan angka karangan. Kalau
       dikarang lebih kecil, halamannya bisa digulir belasan piksel padahal
       isinya sudah bergulir sendiri di dalam panel: dua gulungan bersusun,
       dan yang bergerak saat orang menggulir jadi tidak bisa ditebak. */
    const induk = pc.closest('.main');
    const napas = induk ? (parseFloat(getComputedStyle(induk).paddingBottom) || 18) : 18;
    /* kotak.top diukur terhadap LAYAR, bukan dokumen. Kalau halaman sempat
       tergulir 1 px saja (mis. fokus kotak tulis), nilainya ikut mengecil dan
       tinggi panel bertambah 1 px - halaman jadi bisa tergulir demi panel yang
       lebih tinggi, lalu bertambah lagi. Tambahkan scrollY supaya angkanya
       tetap, dan potong ke bawah karena sisa pecahan 0,5 px saja sudah cukup
       membuat scrollHeight melebihi layar. */
    const atas = kotak.top + (window.scrollY || 0);
    const tinggi = Math.max(MINIMAL, Math.floor(window.innerHeight - atas - napas));
    /* Dibandingkan dulu. Menulis nilai yang sama tetap memicu ResizeObserver
       di sebagian peramban, dan itu berarti putaran yang tidak pernah henti. */
    if (pc.style.height === tinggi + 'px') return;

    /* Mengubah tinggi panel memendekkan kotak gelembung, dan gulirannya
       TIDAK ikut bergeser: yang tadinya berhenti di pesan terbaru jadi
       berhenti di tengah-tengah percakapan. Di layar ponsel itu berarti
       percakapan selalu terbuka pada pesan lima hari lalu. Jadi posisi
       "sedang di dasar" dicatat sebelum tingginya diubah, lalu dipulihkan. */
    const gel = $('#pcGelembung', el);
    const diDasar = !gel || gel.scrollTop + gel.clientHeight >= gel.scrollHeight - 24;
    pc.style.height = tinggi + 'px';
    if (diDasar) gulirKeBawah(el);
  };

  hitung();
  /* Halaman ini digambar ulang tiap ada pesan baru, jadi pengamatnya dilepas
     dulu. Tanpa ini, satu jam membuka layar percakapan meninggalkan ratusan
     pengamat yang semuanya menghitung hal yang sama. */
  if (el.__lepasTinggiPc) el.__lepasTinggiPc();
  window.addEventListener('resize', hitung);
  let pengamat = null;
  const induk = $('#pc', el) && $('#pc', el).closest('.main');
  if (induk && window.ResizeObserver) {
    pengamat = new ResizeObserver(hitung);
    pengamat.observe(induk);
  }
  el.__lepasTinggiPc = () => {
    window.removeEventListener('resize', hitung);
    if (pengamat) pengamat.disconnect();
    el.__lepasTinggiPc = null;
  };
}
function kosongUtas(jumlah) {
  return `<div class="pc-hampa">${kosong(jumlah
    ? 'Pilih satu percakapan di sebelah kiri untuk membacanya.'
    : 'Belum ada percakapan. Begitu ada pesan masuk atau keluar, ia muncul di sini.',
    '\u{1F4AC}')}</div>`;
}

const AWALAN_NAMA = (nama) => String(nama || '?').trim().charAt(0).toUpperCase() || '?';

/* Jam pada baris daftar: pendek seperti WhatsApp. Hari ini cukup jamnya, kemarin
   cukup kata "Kemarin", lebih lama baru tanggalnya. Menulis tanggal lengkap di
   setiap baris membuat kolomnya melebar dan nama kontaknya terpotong. */
function jamRingkas(iso) {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const hari = (x) => x.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta' });
  const kini = new Date();
  const kemarin = new Date(Date.now() - 86400000);
  if (hari(d) === hari(kini)) {
    return d.toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });
  }
  if (hari(d) === hari(kemarin)) return 'Kemarin';
  return d.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: '2-digit', year: '2-digit' });
}

function gambarDaftarPercakapan(baris, aktif) {
  if (!baris.length) {
    return `<p class="pc-tak-ada">Tidak ada percakapan yang cocok.</p>`;
  }
  return baris.map((b) => {
    const grup = b.jenis === 'grup';
    /* Centang hanya di depan cuplikan pesan KELUAR. Memberi centang pada pesan
       masuk akan terbaca sebagai "sudah dibaca donatur", padahal artinya
       terbalik: itu pesan dari dia. */
    const tanda = !grup && b.arahTerakhir === 'keluar' && CENTANG[b.statusTerakhir]
      ? CENTANG[b.statusTerakhir] + ' ' : '';
    const gagal = !grup && b.arahTerakhir === 'keluar' && b.statusTerakhir === 'gagal'
      ? '<span class="pc-gagal" title="Pesan terakhir gagal terkirim">!</span> ' : '';
    return `
      <button type="button" class="pc-baris${b.kunci === aktif ? ' aktif' : ''}"
        data-utas="${H(b.kunci)}">
        <span class="pc-ava${grup ? ' grup' : ''}" aria-hidden="true">${grup
          ? '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="9" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><path d="M16 6.2a3 3 0 0 1 0 5.6"/><path d="M17.4 14.6A5.5 5.5 0 0 1 20.5 19"/></svg>'
          : H(AWALAN_NAMA(b.nama))}</span>
        <span class="pc-isi">
          <span class="pc-atas">
            <span class="pc-nama">${H(b.nama)}</span>
            <span class="pc-jam">${H(jamRingkas(b.waktu))}</span>
          </span>
          <span class="pc-bawah">
            <span class="pc-cuplik">${gagal}${tanda}${H(b.cuplikan) || '<em>tanpa teks</em>'}</span>
            ${b.belumDibaca ? `<span class="pc-belum">${b.belumDibaca > 99 ? '99+' : b.belumDibaca}</span>` : ''}
          </span>
          <span class="pc-ket">${grup
            ? `${b.anggota} anggota · ${b.jumlah} broadcast`
            : H(b.nomor) + (b.diblokir ? ' · diblokir' : b.kantor ? ' · ' + H(b.kantor) : '')}</span>
        </span>
      </button>`;
  }).join('');
}

function pasangBarisPercakapan(el) {
  const s = halaman.percakapan.keadaan;
  $$('[data-utas]', el).forEach((b) => {
    b.onclick = async () => {
      simpanDrafPercakapan(el);
      s.kunci = b.dataset.utas;
      $$('[data-utas]', el).forEach((x) => x.classList.toggle('aktif', x === b));
      const pc = $('#pc', el);
      if (pc) pc.classList.add('pc-buka');
      const lencanaBelum = $('.pc-belum', b);
      if (lencanaBelum) lencanaBelum.remove();
      await gambarUtasPercakapan(el, s.kunci, s.gen);
      /* Ditandai sudah dibaca SESUDAH utasnya benar-benar tergambar. Kalau
         ditandai lebih dulu lalu penggambarannya gagal, pesan yang belum
         terbaca siapa pun sudah dianggap lunas. */
      try { await rpc('inbox.tandaiDibaca', { kunci: s.kunci }); } catch (_) { /* bukan alasan gagal */ }
    };
  });
}

/* ------------------------------------------------------------------ satu utas */

async function gambarUtasPercakapan(el, kunci, gen) {
  const s = halaman.percakapan.keadaan;
  const wadah = $('#pcUtas', el);
  if (!wadah) return;
  wadah.innerHTML = rangka(6);

  let d;
  try { d = await rpc('inbox.utas', { kunci }); }
  catch (e) { wadah.innerHTML = galatKotak(e.message); return; }
  if (gen !== s.gen || s.kunci !== kunci) return;

  if (kunci.startsWith('grup:')) { gambarUtasGrup(el, wadah, d); return; }

  s.adaTertunda = (d.pesan || []).some((p) => ['antre', 'diserahkan'].includes(p.status));

  const bolehBalas = bisa('inbox.balas');
  wadah.innerHTML = `
    ${kepalaUtas(H(AWALAN_NAMA(d.nama)), false, H(d.nama),
      [H(d.nomor), d.kantor ? H(d.kantor) : '', d.diblokir ? 'diblokir' : ''].filter(Boolean).join(' · '),
      (d.grup || []).length ? (d.grup || []).map((g) => `<span class="keping mati">${H(g)}</span>`).join('') : '')}
    <div class="pc-gelembung" id="pcGelembung">${gambarGelembung(d.pesan || [])}</div>
    ${bolehBalas ? `
      <form class="pc-tulis" id="pcTulis" autocomplete="off">
        <textarea id="pcTeks" rows="1" maxlength="4000"
          placeholder="Tulis balasan… (Enter mengirim, Shift+Enter baris baru)"
          aria-label="Isi balasan"></textarea>
        <button class="btn btn-primary" type="submit" id="pcKirim">Kirim</button>
      </form>`
      : `<p class="pc-catatan">Akun Anda boleh membaca percakapan, tetapi belum diberi hak membalas.
         Superadmin bisa menambahkannya lewat centang modul Broadcast di LAZDigital.</p>`}`;

  gulirKeBawah(el);
  pasangBalik(el);
  if (!bolehBalas) return;

  const area = $('#pcTeks', el);
  area.value = s.draf[kunci] || '';
  tumbuhkanArea(area);
  area.oninput = () => { tumbuhkanArea(area); s.draf[kunci] = area.value; };
  /* Enter mengirim, Shift+Enter baris baru — kebiasaan WhatsApp Web. Tanpa ini
     petugas menekan Enter, mendapat baris baru, dan mengira kirimnya gagal. */
  area.onkeydown = (ev) => {
    if (ev.key === 'Enter' && !ev.shiftKey && !ev.ctrlKey) {
      ev.preventDefault();
      $('#pcTulis', el).requestSubmit();
    }
  };
  /* preventScroll: tanpa ini peramban menggulirkan induknya supaya kotak tulis
     terlihat, dan yang bergeser justru kotak gelembung di atasnya: percakapan
     terbuka pada pesan tengah, bukan pesan terbaru. */
  try { area.focus({ preventScroll: true }); } catch (_) { area.focus(); }

  $('#pcTulis', el).onsubmit = async (ev) => {
    ev.preventDefault();
    const teks = area.value.trim();
    if (!teks) return;
    const tombol = $('#pcKirim', el);
    tombol.disabled = true;
    try {
      await rpc('inbox.balas', { kunci, teks });
      /* Draf dibuang hanya setelah servernya menerima. Kalau dibuang lebih
         dulu dan pengirimannya gagal, kalimat yang sudah diketik hilang tanpa
         terkirim ke mana pun. */
      s.draf[kunci] = '';
      area.value = '';
      await halaman.percakapan.gambar(el);
    } catch (e) {
      toast(e.message, 'galat');
      tombol.disabled = false;
    }
  };
}

function kepalaUtas(inisial, grup, nama, ket, tambahan) {
  return `
    <header class="pc-kepala">
      <button type="button" class="pc-balik" data-balik aria-label="Kembali ke daftar percakapan">
        <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor"
          stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M15 5l-7 7 7 7"/></svg>
      </button>
      <span class="pc-ava${grup ? ' grup' : ''}" aria-hidden="true">${inisial}</span>
      <div class="pc-judul">
        <strong>${nama}</strong>
        <span class="pc-judul-ket">${ket}</span>
      </div>
      <div class="pc-kepala-kanan">${tambahan || ''}</div>
    </header>`;
}

function pasangBalik(el) {
  const b = $('[data-balik]', el);
  if (!b) return;
  b.onclick = () => {
    const pc = $('#pc', el);
    if (pc) pc.classList.remove('pc-buka');
    halaman.percakapan.keadaan.kunci = null;
    const w = $('#pcUtas', el);
    if (w) w.innerHTML = kosongUtas(1);
    $$('[data-utas]', el).forEach((x) => x.classList.remove('aktif'));
  };
}

function tumbuhkanArea(area) {
  area.style.height = 'auto';
  area.style.height = Math.min(area.scrollHeight, 150) + 'px';
}

/* Digulir SESUDAH peramban selesai menata, bukan pada baris yang sama dengan
   penggambarannya. Gelembung membungkus ulang ketika lebarnya berubah, jadi
   tinggi isinya belum final saat baris ini dipanggil: menggulir sekarang
   berhenti belasan piksel sebelum pesan terbaru, dan yang terpotong justru
   pesan yang paling ingin dibaca. Diukur di layar 390 px: kurang 17 px. */
function gulirKeBawah(el) {
  const g = $('#pcGelembung', el);
  if (!g) return;
  g.scrollTop = g.scrollHeight;
  requestAnimationFrame(() => { if (g.isConnected) g.scrollTop = g.scrollHeight; });
}

/* Pemisah tanggal. Tanpa ini, percakapan berbulan-bulan terlihat seperti satu
   pembicaraan panjang tanpa jeda, dan "kemarin dia sudah dijawab" mustahil
   dibaca dari layarnya. */
function labelHari(iso) {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const hari = (x) => x.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta' });
  if (hari(d) === hari(new Date())) return 'Hari ini';
  if (hari(d) === hari(new Date(Date.now() - 86400000))) return 'Kemarin';
  return d.toLocaleDateString('id-ID', { timeZone: 'Asia/Jakarta', day: '2-digit', month: 'long', year: 'numeric' });
}
const jamSaja = (iso) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? ''
    : d.toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta', hour: '2-digit', minute: '2-digit' });
};

function gambarGelembung(pesan) {
  if (!pesan.length) {
    return `<p class="pc-tak-ada">Belum ada pesan pada percakapan ini.</p>`;
  }
  let hariTerakhir = '';
  return pesan.map((p) => {
    const hari = labelHari(p.waktu);
    const pemisah = hari && hari !== hariTerakhir ? `<div class="pc-hari">${H(hari)}</div>` : '';
    hariTerakhir = hari || hariTerakhir;

    const keluar = p.arah !== 'masuk';
    const tanda = keluar
      ? (p.status === 'gagal'
        ? `<span class="pc-gagal" title="${H(p.galat || 'Gagal terkirim')}">gagal</span>`
        : CENTANG[p.status] || (p.status === 'antre' ? '<span class="pc-antre">menunggu</span>' : ''))
      : '';
    const lampiran = p.namaBerkas
      ? `<div class="pc-lampiran">\u{1F4C4} ${H(p.namaBerkas)}</div>` : '';
    const asal = keluar && p.namaMassal
      ? `<div class="pc-asal">Kiriman massal · ${H(p.namaMassal)}</div>` : '';

    return pemisah + `
      <div class="pc-bl ${keluar ? 'keluar' : 'masuk'}">
        ${asal}${lampiran}
        <div class="pc-teks">${H(p.teks) || '<em>tanpa teks</em>'}</div>
        <div class="pc-meta">${H(jamSaja(p.waktu))} ${tanda}</div>
      </div>`;
  }).join('');
}

/* ------------------------------------------------------------------ utas grup */

function gambarUtasGrup(el, wadah, d) {
  halaman.percakapan.keadaan.adaTertunda = (d.isi || [])
    .some((x) => x.jenis === 'kiriman' && (x.statistik || {}).antre > 0);

  let hariTerakhir = '';
  const isi = (d.isi || []).map((x) => {
    const hari = labelHari(x.waktu);
    const pemisah = hari && hari !== hariTerakhir ? `<div class="pc-hari">${H(hari)}</div>` : '';
    hariTerakhir = hari || hariTerakhir;

    if (x.jenis === 'masuk') {
      return pemisah + `
        <div class="pc-bl masuk">
          <div class="pc-dari">${H(x.nama)}</div>
          <div class="pc-teks">${H(x.teks) || '<em>tanpa teks</em>'}</div>
          <div class="pc-meta">${H(jamSaja(x.waktu))}</div>
        </div>`;
    }

    const st = x.statistik || {};
    return pemisah + `
      <div class="pc-bl keluar pc-siar">
        <div class="pc-siar-nama">${H(x.nama)}</div>
        ${x.namaBerkas ? `<div class="pc-lampiran">\u{1F4C4} ${H(x.namaBerkas)}</div>` : ''}
        <div class="pc-teks">${H(x.teks) || '<em>tanpa teks</em>'}</div>
        <div class="pc-siar-stat">
          <span>${x.jumlah} penerima</span>
          <span>${CENTANG.terkirim} ${st.terkirim} terkirim</span>
          <span>${CENTANG.sampai} ${st.sampai} sampai</span>
          <span>${CENTANG.dibaca} ${st.dibaca} dibaca</span>
          ${st.antre ? `<span class="pc-antre">${st.antre} menunggu</span>` : ''}
          ${st.gagal ? `<span class="pc-gagal">${st.gagal} gagal</span>` : ''}
        </div>
        <button type="button" class="pc-siar-lihat" data-siar="${H(x.id)}">Lihat penerimanya</button>
        <div class="pc-rincian" id="rc_${H(x.id)}" hidden></div>
        <div class="pc-meta">${H(jamSaja(x.waktu))}</div>
      </div>`;
  }).join('');

  wadah.innerHTML = `
    ${kepalaUtas('<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="9" r="3"/><path d="M3.5 19a5.5 5.5 0 0 1 11 0"/><path d="M16 6.2a3 3 0 0 1 0 5.6"/><path d="M17.4 14.6A5.5 5.5 0 0 1 20.5 19"/></svg>',
      true, H(d.grup), `${d.anggota} anggota · ${d.jumlahKiriman} broadcast`, '')}
    <div class="pc-gelembung" id="pcGelembung">${isi || `<p class="pc-tak-ada">Grup ini belum pernah dikirimi broadcast.</p>`}</div>
    <p class="pc-catatan">Untuk mengirim ke seluruh anggota grup ini, pakai menu
      <strong>Kiriman Massal</strong> — di sana jeda aman, batas harian, dan daftar
      penerimanya tetap berlaku. Untuk menjawab satu orang, buka percakapannya di daftar kiri.</p>`;

  gulirKeBawah(el);
  pasangBalik(el);

  /* Rincian per penerima baru diminta saat tombolnya ditekan: satu broadcast
     bisa berisi ratusan baris, dan memuat semuanya untuk setiap gelembung
     berarti mengunduh ribuan baris yang tidak sedang dilihat siapa pun. */
  $$('[data-siar]', el).forEach((b) => {
    b.onclick = async () => {
      const id = b.dataset.siar;
      const kotak = $('#rc_' + id, el);
      if (!kotak) return;
      if (!kotak.hidden) { kotak.hidden = true; b.textContent = 'Lihat penerimanya'; return; }
      kotak.hidden = false;
      b.textContent = 'Sembunyikan penerimanya';
      kotak.innerHTML = rangka(3);
      try {
        const h = await rpc('massal.detail', { id });
        kotak.innerHTML = (h.baris || []).length ? `
          <table class="pc-tabel"><tbody>${h.baris.map((r) => `
            <tr><td>${H(r.nama || r.nomor)}</td><td class="pc-tabel-nomor">${H(r.nomor)}</td>
            <td>${lencana(r.status)}</td></tr>`).join('')}</tbody></table>`
          : `<p class="pc-tak-ada">Belum ada satu pun pesan tercatat untuk kiriman ini.</p>`;
      } catch (e) { kotak.innerHTML = `<p class="pc-tak-ada">${H(e.message)}</p>`; }
    };
  });
}

halaman.kontak = {
  judul: 'Kontak',
  sub: 'Daftar kontak milik aplikasi ini',
  saring: { cari: '', segmen: '', grup: '', halaman: 1 },
  async gambar(el) {
    const s = halaman.kontak.saring;
    const bolehUbah = bisa('kontak.ubah');
    const t = tandai('kontak', bolehUbah);
    const tersaring = Boolean(s.cari || s.segmen || s.grup);
    el.innerHTML = `
      <div class="table-wrap">
        <div class="toolbar">
          <input id="cariK" class="search" type="search" aria-label="Cari nama, nomor, atau kantor" value="${H(s.cari)}" placeholder="Cari nama, nomor, atau kantor…">
          <!-- Lebarnya dikunci lewat pembungkus. Penyelaras dropdown LAZDigital
               mengganti <select> dengan tombol selebar induknya, sehingga
               style="width:auto" pada select-nya sendiri tidak berpengaruh dan
               kedua saringan ini masing-masing memakan satu baris penuh. -->
          <span style="width:190px;flex:none"><select id="grupK"></select></span>
          <span style="width:190px;flex:none"><select id="segmenK"></select></span>
          ${bolehUbah ? `
            <button id="kelolaG" class="btn">Kelola grup</button>
            <button id="imporK" class="btn">Impor</button>
            <button id="eksporK" class="btn">Ekspor</button>
            <button id="tambahK" class="btn btn-primary">+ Kontak</button>` : ''}
        </div>
        <div id="tabelK">${rangka(6)}</div>
      </div>`;

    let d;
    try { d = await rpc('kontak.daftar', s); } catch (e) { $('#tabelK', el).innerHTML = galatKotak(e.message); return; }

    $('#segmenK', el).innerHTML = `<option value="">Semua segmen</option>` +
      d.segmen.map((x) => `<option value="${x.kode}" ${s.segmen === x.kode ? 'selected' : ''}>${H(x.label)}</option>`).join('');
    $('#segmenK', el).onchange = (ev) => { s.segmen = ev.target.value; s.halaman = 1; halaman.kontak.gambar(el); };

    $('#grupK', el).innerHTML = `<option value="">Semua grup</option>` +
      (d.grup || []).map((g) => `<option value="${H(g.nama)}" ${s.grup === g.nama ? 'selected' : ''}>${H(g.nama)} (${g.jumlah})</option>`).join('');
    $('#grupK', el).onchange = (ev) => { s.grup = ev.target.value; s.halaman = 1; halaman.kontak.gambar(el); };
    let jeda;
    $('#cariK', el).oninput = (ev) => {
      clearTimeout(jeda);
      jeda = setTimeout(() => { s.cari = ev.target.value; s.halaman = 1; halaman.kontak.gambar(el); }, 350);
    };

    const halamanTotal = Math.max(1, Math.ceil(d.total / d.perHalaman));
    const labelSegmen = (kode) => (d.segmen.find((x) => x.kode === kode) || {}).label || kode;

    $('#tabelK', el).innerHTML = d.baris.length ? stripTandai(t, tombolHapusSemua(d.total, 'kontak', tersaring)) + `
      <table>
        <thead>
          <tr>
            ${t.th}
            <th>Nama</th>
            <th>Nomor</th>
            <!-- Grup dan segmen disatukan dalam satu kolom. Dipisah jadi dua,
                 tabelnya melebihi lebar kartu dan kolom tindakan terdorong
                 keluar — dan yang hilang dari pandangan justru tombolnya. -->
            <th>Grup &amp; segmen</th>
            <th>Kantor</th>
            <th>Kiriman</th>
            <th></th>
          </tr>
        </thead>
        <tbody>
          ${d.baris.map((k) => {
            const diblokir = k.daftarHitam || k.langganan === false;
            return `
            <tr>
              ${t.td(k.id)}
              <td style="font-weight:600">${H(k.nama)}${k.anonim ? ' <span class="muted" style="font-weight:400;font-size:11.5px">(anonim)</span>' : ''}</td>
              <td class="muted">${H(k.nomor)}</td>
              <td><div class="row" style="gap:4px;flex-wrap:wrap">${
                (k.label || []).map((x) => `<span class="badge blue">${H(x)}</span>`).join('')
                + (k.segmen || []).map((x) => `<span class="badge grey">${H(labelSegmen(x))}</span>`).join('')
                || '<span class="muted">—</span>'}</div></td>
              <td class="muted" style="font-size:11.5px">${H(k.kantor || '—')}</td>
              <td>${diblokir
                ? '<span class="badge red">diblokir</span>'
                : '<span class="badge green">aktif</span>'}</td>
              <td class="actions-cell" style="justify-content:flex-end">
                ${bolehUbah ? `
                  <button data-blokir="${k.id}" data-kini="${diblokir ? '1' : '0'}" class="btn btn-ghost btn-sm">${diblokir ? 'buka blokir' : 'blokir'}</button>
                  <button data-ubahk="${k.id}" class="btn btn-ghost btn-sm">ubah</button>
                  <button data-hapusk="${k.id}" class="btn btn-ghost btn-sm" style="color:var(--red)">hapus</button>` : ''}
              </td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
      <div class="toolbar" style="border-bottom:none;border-top:1px solid var(--border)">
        <p class="muted" style="flex:1;font-size:11.5px">${fmtAngka(d.total)} kontak · halaman ${d.halaman} dari ${halamanTotal}</p>
        <button id="sebelumK" ${d.halaman <= 1 ? 'disabled' : ''} class="btn btn-sm">Sebelumnya</button>
        <button id="sesudahK" ${d.halaman >= halamanTotal ? 'disabled' : ''} class="btn btn-sm">Berikutnya</button>
      </div>` : kosong('Belum ada kontak. Tambahkan satu per satu atau impor dari CSV.', '👥');

    pasangTandai(el, t, {
      satuan: 'kontak',
      tindakanBanyak: 'kontak.hapusBanyak',
      muat: () => halaman.kontak.gambar(el),
      semua: {
        tindakan: 'kontak.hapusSemua',
        jumlah: d.total,
        /* Saringan yang dikirim sama persis dengan yang dipakai daftar ini,
           jadi yang terhapus tidak mungkin berbeda dari yang dihitung. */
        data: { cari: s.cari, segmen: s.segmen, grup: s.grup },
        judul: tersaring ? 'Hapus semua hasil pencarian ini' : 'Hapus seluruh kontak',
        catatan: tersaring
          ? 'Hanya kontak yang cocok dengan pencarian dan saringan yang sedang aktif. Riwayat pesan kepada mereka tidak ikut terhapus.'
          : 'Seluruh kontak, termasuk yang tidak terlihat di halaman ini. Riwayat pesan kepada mereka tidak ikut terhapus.',
      },
    });

    const sb = $('#sebelumK', el); if (sb) sb.onclick = () => { s.halaman--; halaman.kontak.gambar(el); };
    const ss = $('#sesudahK', el); if (ss) ss.onclick = () => { s.halaman++; halaman.kontak.gambar(el); };

    const formKontak = (k = null) => modal(k ? 'Ubah kontak' : 'Tambah kontak', `
      <form id="fkk">
        <div class="grid-2">
          <div class="field">
            <label>Nama</label>
            <input name="nama" required value="${H(k ? k.nama : '')}">
          </div>
          <div class="field">
            <label>Nomor WhatsApp</label>
            <input name="nomor" required value="${H(k ? k.nomor : '')}" inputmode="tel">
          </div>
        </div>
        <div class="field">
          <label>Segmen</label>
          <div style="display:grid;grid-template-columns:1fr 1fr;gap:8px">
            ${d.segmen.map((x) => `<label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:400;margin-bottom:0">
              <input type="checkbox" class="kotak" name="segmen" value="${x.kode}" ${k && (k.segmen || []).includes(x.kode) ? 'checked' : ''}>
              ${H(x.label)}</label>`).join('')}
          </div>
        </div>
        <div class="grid-2">
          <div class="field">
            <label>Kantor layanan</label>
            <input name="kantor" value="${H(k ? k.kantor : '')}" placeholder="mis. KLL Sewon">
          </div>
          <div class="field">
            <label>Surel</label>
            <input name="surel" type="email" value="${H(k ? k.surel : '')}">
          </div>
        </div>
        <div class="field">
          <label>Grup</label>
          <input name="grup" value="${H((k && k.label || []).join(', '))}" placeholder="mis. Pengurus, Panitia Qurban"
                 list="daftarGrupAda" autocomplete="off">
          <datalist id="daftarGrupAda">${(d.grup || []).map((g) => `<option value="${H(g.nama)}">`).join('')}</datalist>
          <div class="muted" style="font-size:11.5px;margin-top:4px">Pisahkan dengan koma. Grup inilah yang dipilih saat kiriman massal.</div>
        </div>
        <div class="field">
          <label>Keterangan</label>
          <textarea name="catatan" rows="2" placeholder="Catatan bebas, mis. donatur rutin sejak 2023">${H(k ? k.catatan : '')}</textarea>
          <div class="muted" style="font-size:11.5px;margin-top:4px">Inilah kolom ketiga saat mengimpor dari Excel.</div>
        </div>
        <div class="field">
          <label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:400">
            <input type="checkbox" class="kotak" name="anonim" ${k && k.anonim ? 'checked' : ''}>
            Donatur ingin tetap anonim — disapa &ldquo;Bapak/Ibu&rdquo;, bukan namanya
          </label>
        </div>
      </form>`, (wadah) => {
      $('#fkkBatal').onclick = tutupModal;
      $('#fkk', wadah).onsubmit = async (ev) => {
        ev.preventDefault();
        const f = new FormData(ev.target);
        const data = {
          nama: f.get('nama'), nomor: f.get('nomor'), kantor: f.get('kantor'),
          surel: f.get('surel'), catatan: f.get('catatan'),
          anonim: f.get('anonim') === 'on',
          segmen: f.getAll('segmen'),
          label: String(f.get('grup') || '').split(',').map((x) => x.trim()).filter(Boolean),
        };
        if (k) data.id = k.id;
        try { await rpc('kontak.simpan', data); tutupModal(); toast('Kontak tersimpan.', 'sukses'); halaman.kontak.gambar(el); }
        catch (e) { toast(e.message, 'galat'); }
      };
    }, `<button type="button" id="fkkBatal" class="btn">Batal</button>
        <button type="submit" form="fkk" class="btn btn-primary">Simpan</button>`);

    const tb = $('#tambahK', el); if (tb) tb.onclick = () => formKontak();
    $$('[data-ubahk]', el).forEach((b) => b.onclick = () => formKontak(d.baris.find((x) => x.id === b.dataset.ubahk)));
    $$('[data-hapusk]', el).forEach((b) => b.onclick = () => konfirmasi('Hapus kontak?',
      'Riwayat pesannya tetap tersimpan, tetapi kontak ini tidak lagi masuk kiriman massal.',
      async () => {
        try { await rpc('kontak.hapus', { id: b.dataset.hapusk }); toast('Kontak dihapus.', 'sukses'); halaman.kontak.gambar(el); }
        catch (e) { toast(e.message, 'galat'); }
      }, 'Ya, hapus'));

    $$('[data-blokir]', el).forEach((b) => {
      const kini = b.dataset.kini === '1';
      const k = d.baris.find((x) => x.id === b.dataset.blokir) || {};
      b.onclick = () => konfirmasi(kini ? 'Buka blokir kontak ini?' : 'Blokir kontak ini?',
        kini
          ? `${k.nama} akan ikut lagi pada kiriman massal berikutnya.`
          : `${k.nama} tidak akan dikirimi apa pun, termasuk kiriman massal. Kontaknya tetap tersimpan.`,
        async () => {
          try {
            await rpc('kontak.ubahBlokir', { id: b.dataset.blokir, diblokir: !kini });
            toast(kini ? 'Blokir dibuka.' : 'Kontak diblokir.', 'sukses');
            halaman.kontak.gambar(el);
          } catch (e) { toast(e.message, 'galat'); }
        }, kini ? 'Ya, buka' : 'Ya, blokir');
    });

    /* Kelola grup: ubah nama dan bubarkan. Membuat grup baru TIDAK ada di sini —
       grup lahir saat pertama kali diketikkan pada sebuah kontak, dan daftar ini
       hanya cermin dari kontaknya. Tombol "buat grup" akan menghasilkan grup
       kosong yang tidak berisi siapa-siapa dan tidak bisa dipakai. */
    const tg = $('#kelolaG', el);
    if (tg) tg.onclick = () => {
      const isiGrup = (daftar) => daftar.length ? `
        <table style="width:100%;font-size:13px">
          <tbody>
            ${daftar.map((g) => `
              <tr>
                <td style="font-weight:600;padding:8px 0">${H(g.nama)}</td>
                <td class="muted" style="padding:8px 0;white-space:nowrap">${fmtAngka(g.jumlah)} kontak</td>
                <td class="actions-cell" style="justify-content:flex-end;padding:8px 0">
                  <button data-namaulang="${H(g.nama)}" class="btn btn-ghost btn-sm">ubah nama</button>
                  <button data-bubar="${H(g.nama)}" class="btn btn-ghost btn-sm" style="color:var(--red)">bubarkan</button>
                </td>
              </tr>`).join('')}
          </tbody>
        </table>`
        : '<p class="muted" style="font-size:12px;margin:0">Belum ada grup. Ketikkan nama grup pada salah satu kontak — grupnya langsung muncul di sini.</p>';

      modal('Kelola grup', `
        <p class="muted" style="font-size:12px;margin-bottom:12px">Grup dibuat dengan mengetikkan namanya pada kontak.
           Membubarkan grup hanya melepas tandanya — kontaknya tetap ada.</p>
        <div id="isiGrup">${isiGrup(d.grup || [])}</div>`, (wadah) => {
        $('#fgrTutup').onclick = tutupModal;
        const pasang = () => {
          $$('[data-namaulang]', wadah).forEach((b) => b.onclick = () => {
            const lama = b.dataset.namaulang;
            const ov = document.createElement('div');
            ov.className = 'cd-overlay show';
            ov.innerHTML = `<div class="cd-card" role="dialog" aria-modal="true">
              <div class="cd-title">Ubah nama grup</div>
              <div class="cd-msg" style="margin-bottom:10px">Masukkan nama baru untuk grup <b>${H(lama)}</b>:</div>
              <input id="fgrBaruInp" value="${H(lama)}" style="width:100%;margin-bottom:14px">
              <div class="cd-acts">
                <button type="button" class="btn btn-ghost" id="fgrBaruBatal">Batal</button>
                <button type="button" class="btn btn-primary" id="fgrBaruOk">Simpan</button>
              </div>
            </div>`;
            document.body.appendChild(ov);
            const inp = $('#fgrBaruInp', ov);
            const tutup = () => ov.remove();
            ov.onclick = (e) => { if (e.target === ov) tutup(); };
            $('#fgrBaruBatal', ov).onclick = tutup;
            const simpan = async () => {
              const baru = (inp.value || '').trim();
              if (!baru) return;
              tutup();
              try {
                const h = await rpc('grup.ubahNama', { lama, baru });
                $('#isiGrup', wadah).innerHTML = isiGrup(h.baris);
                pasang();
                toast(`${h.kontak} kontak diperbarui.`, 'sukses');
                halaman.kontak.gambar(el);
              } catch (e) { toast(e.message, 'galat'); }
            };
            $('#fgrBaruOk', ov).onclick = simpan;
            inp.onkeydown = (e) => { if (e.key === 'Enter') simpan(); else if (e.key === 'Escape') tutup(); };
            setTimeout(() => { inp.focus(); inp.select(); }, 20);
          });
          $$('[data-bubar]', wadah).forEach((b) => b.onclick = async () => {
            try {
              const h = await rpc('grup.hapus', { grup: b.dataset.bubar });
              $('#isiGrup', wadah).innerHTML = isiGrup(h.baris);
              pasang();
              toast(`Grup dibubarkan. ${h.kontak} kontak tetap tersimpan.`, 'ingat');
              halaman.kontak.gambar(el);
            } catch (e) { toast(e.message, 'galat'); }
          });
        };
        pasang();
      }, '<button type="button" id="fgrTutup" class="btn btn-primary">Selesai</button>');
    };

    const ti = $('#imporK', el);
    if (ti) ti.onclick = () => modal('Impor kontak', `
      <p class="muted">Pilih berkas <b>Excel</b> (.xlsx/.xls) atau <b>CSV</b>, atau tempel langsung dari Excel.
         Urutan kolomnya: <code>Nama, No. WA, Keterangan, Grup</code>. Satu kontak boleh masuk
         beberapa grup, pisahkan dengan tanda <code>|</code>.</p>
      <p class="muted"><b>Keterangan bebas diisi apa saja</b> &mdash; catatan Anda sendiri, apa adanya
         seperti yang ditempel. Tidak perlu cocok dengan data mana pun di aplikasi ini.</p>
      <p class="muted">Baris judul boleh ada boleh tidak. Kalau tidak ada, kolomnya ditebak dari isinya,
         dan tebakannya diperlihatkan di pratinjau sebelum apa pun tersimpan.</p>
      <div class="field" style="margin-top:12px"><input type="file" id="berkasK" accept=".xlsx,.xls,.csv,.txt,.tsv"></div>
      <div class="field">
        <textarea id="teksK" rows="8" placeholder="Nama&#9;No. WA&#9;Keterangan&#9;Grup&#10;Budi Santosa&#9;081234567890&#9;donatur rutin sejak 2023&#9;Pengurus|Panitia Qurban" style="font-family:ui-monospace,SFMono-Regular,Menlo,monospace"></textarea>
      </div>
      <div id="pratinjauK" class="muted" style="font-size:12.5px"></div>`, (wadah) => {
      $('#fiBatal').onclick = tutupModal;

      /* Pustaka SheetJS baru diunduh kalau memang ada berkas Excel yang
         dipilih. Yang cuma menempel teks tidak mengunduh satu byte pun. */
      const VENDOR_XLSX = '/js/vendor/xlsx.full.min.js';
      let janjiXlsx = null;
      function muatXlsx() {
        if (janjiXlsx) return janjiXlsx;
        janjiXlsx = new Promise((selesai, gagal) => {
          const sk = document.createElement('script');
          sk.src = VENDOR_XLSX; sk.async = true;
          sk.onload = () => selesai();
          sk.onerror = () => { janjiXlsx = null; gagal(new Error('Pembaca Excel gagal dimuat.')); };
          document.head.appendChild(sk);
        });
        return janjiXlsx;
      }

      /* Excel diubah jadi TSV, bukan CSV: nama kantor dan nama grup sering
         memuat koma, dan mengubahnya jadi CSV membuat satu sel pecah jadi dua
         kolom. Tab tidak pernah muncul di dalam sel. */
      async function excelKeTeks(berkas) {
        await muatXlsx();
        if (!window.XLSX) throw new Error('Pembaca Excel tidak tersedia.');
        const buku = window.XLSX.read(new Uint8Array(await berkas.arrayBuffer()), { type: 'array' });
        const nama = buku.SheetNames[0];
        if (!nama) throw new Error('Berkas Excel ini tidak punya lembar.');
        return window.XLSX.utils.sheet_to_csv(buku.Sheets[nama], { FS: '\t' });
      }

      let jedaPratinjau = null;
      async function gambarPratinjau() {
        const kotak = $('#pratinjauK', wadah);
        const teks = $('#teksK', wadah).value;
        if (!kotak) return;
        if (!teks.trim()) { kotak.innerHTML = ''; return; }
        kotak.innerHTML = 'Membaca…';
        try {
          const { pratinjau: p } = await rpc('kontak.praimpor', { teks });
          const kol = (n, i) => `${n}: ` + (i ? `kolom ${i}` : '<b>tidak ada</b>');
          const grupBaru = p.grup.filter((g) => g.baru);
          kotak.innerHTML =
            `<div style="margin-top:10px;padding:10px 12px;border:1px solid var(--border);border-radius:10px">`
            + `<div><b>${p.sah}</b> baris siap diimpor`
            + (p.tidakSahJumlah ? `, <b>${p.tidakSahJumlah}</b> dilewati karena nomornya tidak sah` : '')
            + `.</div>`
            + `<div style="margin-top:6px">Baris judul: <b>${p.adaJudul ? 'ada, tidak ikut diimpor' : 'tidak ada'}</b>`
            + (p.ditebak ? ' (kolom ditebak dari isinya)' : '') + '</div>'
            + `<div style="margin-top:4px">${kol('Nama', p.kolom.nama)} &middot; ${kol('No. WA', p.kolom.nomor)}`
            + ` &middot; ${kol('Keterangan', p.kolom.keterangan)} &middot; ${kol('Grup', p.kolom.grup)}`
            /* Kantor cuma disebut kalau memang ada baris judulnya. Menyebut
               "Kantor: tidak ada" pada tempelan biasa hanya membuat orang
               mengira ada yang kurang. */
            + (p.kolom.kantor ? ` &middot; ${kol('Kantor', p.kolom.kantor)}` : '') + `</div>`
            + (p.grup.length
              ? `<div style="margin-top:6px">Grup: `
                + p.grup.slice(0, 12).map((g) => `${H(g.nama)} (${g.jumlah}${g.baru ? ', baru' : ''})`).join(', ')
                + (p.grup.length > 12 ? `, dan ${p.grup.length - 12} lagi` : '')
                + `</div>`
                + (grupBaru.length ? `<div style="margin-top:2px"><b>${grupBaru.length}</b> grup baru akan dibuat.</div>` : '')
              : `<div style="margin-top:6px"><b>Tidak ada grup yang terbaca.</b> Kalau seharusnya ada,`
                + ` periksa kolom grupnya, atau sertakan baris judul.</div>`)
            + (p.tidakSah.length
              ? `<div style="margin-top:6px">Contoh yang dilewati: `
                + p.tidakSah.slice(0, 3).map((x) => H(x.nama || '(tanpa nama)') + ' ' + H(x.nomor)).join('; ')
                + `</div>` : '')
            + `</div>`;
        } catch (e) { kotak.innerHTML = `<span style="color:var(--red)">${H(e.message)}</span>`; }
      }

      $('#teksK', wadah).oninput = () => {
        clearTimeout(jedaPratinjau);
        jedaPratinjau = setTimeout(gambarPratinjau, 400);
      };

      $('#berkasK', wadah).onchange = async (ev) => {
        const berkas = ev.target.files[0];
        if (!berkas) return;
        const kotak = $('#pratinjauK', wadah);
        try {
          if (/\.(xlsx|xls)$/i.test(berkas.name)) {
            if (kotak) kotak.innerHTML = 'Membaca berkas Excel…';
            $('#teksK', wadah).value = await excelKeTeks(berkas);
          } else {
            $('#teksK', wadah).value = await berkas.text();
          }
          gambarPratinjau();
        } catch (e) { toast(e.message, 'galat'); if (kotak) kotak.innerHTML = ''; }
      };

      $('#fiJalan').onclick = async () => {
        const tombol = $('#fiJalan');
        tombol.disabled = true; tombol.textContent = 'Mengimpor…';
        try {
          const { hasil } = await rpc('kontak.impor', { teks: $('#teksK', wadah).value });
          tutupModal();
          toast(`${hasil.baru} kontak baru, ${hasil.diperbarui} diperbarui, ${hasil.dilewati} dilewati.`, 'sukses');
          halaman.kontak.gambar(el);
        } catch (e) { toast(e.message, 'galat'); tombol.disabled = false; tombol.textContent = 'Impor'; }
      };
    }, `<button type="button" id="fiBatal" class="btn">Batal</button>
        <button type="button" id="fiJalan" class="btn btn-primary">Impor</button>`);

    const te = $('#eksporK', el);
    if (te) te.onclick = async () => {
      try {
        const { csv, jumlah } = await rpc('kontak.ekspor');
        const url = URL.createObjectURL(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }));
        const a = document.createElement('a');
        a.href = url; a.download = `kontak-blast-${new Date().toISOString().slice(0, 10)}.csv`;
        a.click(); URL.revokeObjectURL(url);
        toast(`${jumlah} kontak diekspor.`, 'sukses');
      } catch (e) { toast(e.message, 'galat'); }
    };
  },
};

// ---------------------------------------------------------------- Templat
halaman.templat = {
  judul: 'Template',
  sub: 'Naskah siap pakai untuk kiriman berulang',
  async gambar(el) {
    el.innerHTML = rangka(4);
    let d;
    try { d = await rpc('templat.daftar'); } catch (e) { el.innerHTML = galatKotak(e.message); return; }
    const bolehUbah = bisa('pesan.kirim');
    const tnd = tandai('templat', bolehUbah);

    el.innerHTML = `
      <div class="row" style="align-items:center;margin-bottom:16px;flex-wrap:nowrap">
        <p class="muted" style="flex:1;min-width:0">${d.baris.length} templat</p>
        ${tnd.kotakSemua}
        ${tombolHapusSemua(d.baris.length, 'template', false)}
        ${bolehUbah ? '<button id="tambahT" class="btn btn-primary">+ Templat</button>' : ''}
      </div>
      ${tnd.bilah}
      ${d.baris.length ? `<div style="display:grid;grid-template-columns:repeat(auto-fill,minmax(280px,1fr));gap:16px">${d.baris.map((t) => `
        <section class="card" style="margin-bottom:0;display:flex;flex-direction:column">
          <div class="row" style="gap:8px;align-items:flex-start">
            ${bolehUbah ? `<input type="checkbox" class="tandai" value="${H(t.id)}" aria-label="Tandai ${H(t.nama)}" style="margin-top:3px;flex:none">` : ''}
            <div style="font-weight:700;flex:1;min-width:0">${H(t.nama)}</div>
          </div>
          <p class="muted" style="margin-top:8px;flex:1;white-space:pre-wrap;overflow:hidden;display:-webkit-box;-webkit-line-clamp:6;-webkit-box-orient:vertical">${H(t.isi)}</p>
          ${t.berkasId ? `<div class="badge blue" style="margin-top:10px;align-self:flex-start">📎 ${H(t.namaBerkas || 'lampiran')}</div>` : ''}
          ${bolehUbah ? `<div class="row" style="gap:8px;margin-top:14px">
            <button data-ubaht="${t.id}" class="btn btn-sm">Ubah</button>
            <button data-hapust="${t.id}" class="btn btn-sm btn-danger">Hapus</button>
          </div>` : ''}
        </section>`).join('')}</div>` : kartu(kosong('Belum ada templat pesan.', '📝'))}`;

    const formT = (t = null) => modal(t ? 'Ubah templat' : 'Templat baru', `
      <form id="ft">
        <div class="field">
          <label>Nama templat</label>
          <input name="nama" required value="${H(t ? t.nama : '')}">
        </div>
        <div class="field">
          <label>Isi</label>
          <textarea name="isi" rows="10" required>${H(t ? t.isi : '')}</textarea>
          ${kepingPenanda()}
          <div class="muted" style="font-size:11.5px;margin-top:4px">
            <code>{{nama}}</code> diganti nama kontak, <code>{{kantor}}</code> kantor layanannya,
            <code>{{lembaga}}</code> nama lembaga.
          </div>
        </div>
        ${kotakLampiran('ft')}
        ${t && t.berkasId ? `<div class="muted" style="font-size:11.5px;margin-top:-8px;margin-bottom:12px" id="ftLampiranLama">
          Lampiran tersimpan: <strong>${H(t.namaBerkas || 'berkas')}</strong>
          &middot; <a href="#" id="ftLepas" style="color:var(--red)">lepas</a>
          &middot; pilih berkas di atas untuk menggantinya.
        </div>` : ''}
      </form>`, (wadah) => {
      $('#ftBatal').onclick = tutupModal;
      pasangKeping(wadah, $('[name=isi]', wadah));
      pasangLampiran(wadah, 'ft');

      /* Lampiran yang sudah tersimpan tidak ikut diunggah ulang tiap kali
         templatnya disunting — hanya id-nya yang dibawa. Melepasnya ditandai
         terpisah, supaya "tidak memilih berkas baru" tidak salah dibaca sebagai
         "hapus lampirannya". */
      let lepas = false;
      const el2 = $('#ftLepas', wadah);
      if (el2) el2.onclick = (ev) => {
        ev.preventDefault();
        lepas = true;
        $('#ftLampiranLama', wadah).innerHTML = 'Lampiran akan dilepas saat disimpan.';
      };

      $('#ft', wadah).onsubmit = async (ev) => {
        ev.preventDefault();
        const data = Object.fromEntries(new FormData(ev.target).entries());
        if (t) data.id = t.id;
        if (lepas && !data.berkasId) data.hapusBerkas = true;
        if (!data.berkasId && t && t.berkasId && !lepas) delete data.berkasId;
        try { await rpc('templat.simpan', data); tutupModal(); toast('Templat tersimpan.', 'sukses'); halaman.templat.gambar(el); }
        catch (e) { toast(e.message, 'galat'); }
      };
    }, `<button type="button" id="ftBatal" class="btn">Batal</button>
        <button type="submit" form="ft" class="btn btn-primary">Simpan</button>`);

    const tb = $('#tambahT', el); if (tb) tb.onclick = () => formT();
    $$('[data-ubaht]', el).forEach((b) => b.onclick = () => formT(d.baris.find((x) => x.id === b.dataset.ubaht)));
    $$('[data-hapust]', el).forEach((b) => b.onclick = () => konfirmasi('Hapus templat?', 'Templat ini tidak lagi muncul saat menyusun pesan.',
      async () => {
        try { await rpc('templat.hapus', { id: b.dataset.hapust }); toast('Templat dihapus.', 'sukses'); halaman.templat.gambar(el); }
        catch (e) { toast(e.message, 'galat'); }
      }, 'Ya, hapus'));

    pasangTandai(el, tnd, {
      satuan: 'template',
      tindakanBanyak: 'templat.hapusBanyak',
      muat: () => halaman.templat.gambar(el),
      semua: {
        tindakan: 'templat.hapusSemua',
        jumlah: d.baris.length,
        judul: 'Hapus seluruh template',
        catatan: 'Pesan yang sudah terlanjur antre memakai template ini tetap terkirim — yang dihapus naskahnya, bukan kiriman yang sedang berjalan.',
      },
    });
  },
};

// ---------------------------------------------------------------- Webhook
halaman.webhook = {
  judul: 'Webhook',
  sub: 'Kejadian yang diteruskan ke sistem lain',
  async gambar(el) {
    el.innerHTML = rangka(5);
    let d, s;
    try { [d, s] = await Promise.all([rpc('webhook.riwayat', { batas: 60 }), rpc('setelan.ambil')]); }
    catch (e) { el.innerHTML = galatKotak(e.message); return; }
    /* Server membuang bagian webhook untuk yang bukan superadmin. Halaman ini
       memang tidak akan terbuka untuk mereka, tetapi nilai cadangan di sini
       menjaga agar yang muncul adalah halaman apa adanya, bukan galat
       "cannot read properties of undefined" yang tidak menjelaskan apa pun. */
    const w = s.setelan.webhook || { url: '', aktif: false, kejadian: [] };
    const tw = tandai('webhook', bisa('setelan.ubah'));

    el.innerHTML = `
      <div class="grid-2">
        ${kartu(`
          <h3>Alamat tujuan</h3>
          <div class="desc">Setiap kiriman ditandatangani HMAC-SHA256 pada header <code>X-Blast-Signature</code>.</div>
          <dl style="display:grid;gap:12px;font-size:13px">
            <div><dt class="muted" style="font-size:11.5px">URL</dt><dd style="overflow-wrap:anywhere">${H(w.url || 'belum diisi')}</dd></div>
            <div><dt class="muted" style="font-size:11.5px">Keadaan</dt><dd>${w.aktif ? '<span class="badge green">aktif</span>' : '<span class="badge grey">tidak aktif</span>'}</dd></div>
            <div><dt class="muted" style="font-size:11.5px">Kejadian</dt><dd class="row" style="gap:4px">${(w.kejadian || []).map((k) => `<span class="badge grey">${H(k)}</span>`).join('')}</dd></div>
          </dl>
          <div class="row" style="gap:8px;margin-top:16px">
            ${bisa('setelan.ubah') ? '<button id="ujiW" class="btn btn-primary">Kirim kejadian uji</button>' : ''}
            <a href="#setelan" class="btn" style="text-decoration:none">Ubah di Pengaturan</a>
          </div>`)}

        ${kartu(`
          <div class="row" style="align-items:center;flex-wrap:nowrap">
            <h3 style="flex:1;min-width:0">Riwayat kejadian</h3>
            ${tw.kotakSemua}
            ${tombolHapusSemua(d.baris.length, 'baris riwayat', false)}
          </div>
          ${tw.bilah}
          <div style="margin-top:14px;display:grid;gap:8px;max-height:30rem;overflow-y:auto">
            ${d.baris.length ? d.baris.map((k) => `
              <div class="row" style="gap:6px;align-items:stretch;flex-wrap:nowrap">
                ${tw.boleh ? `<label style="display:flex;align-items:center;flex:none"><input type="checkbox" class="tandai" value="${H(k.id)}" aria-label="Tandai kejadian ${H(k.jenis)}"></label>` : ''}
                <button data-lihat='${H(JSON.stringify(k))}' style="flex:1;min-width:0;text-align:left;border:1px solid var(--border);border-radius:var(--radius);background:var(--surface);color:var(--text);padding:10px 14px;cursor:pointer">
                  <div class="row" style="align-items:center;gap:8px;flex-wrap:nowrap">
                    <span style="font-size:13px;font-weight:600">${H(k.jenis)}</span>
                    <span class="badge${k.keadaan === 'gagal' ? ' red' : ' grey'}">${H(k.keadaan)}</span>
                    <span class="muted" style="margin-left:auto;font-size:11px">${fmtJarak(k.waktu)}</span>
                  </div>
                  ${k.catatan ? `<div style="font-size:11.5px;color:var(--red);margin-top:4px">${H(k.catatan)}</div>` : ''}
                </button>
                <button data-hapusw="${H(k.id)}" class="btn btn-ghost btn-sm" style="flex:none;color:var(--red)" title="Hapus baris ini">hapus</button>
              </div>`).join('') : '<p class="muted">Belum ada kejadian.</p>'}
          </div>`)}
      </div>`;

    const uji = $('#ujiW', el);
    if (uji) uji.onclick = async () => {
      try { const h = await rpc('webhook.uji'); toast(h.catatan, 'sukses'); halaman.webhook.gambar(el); }
      catch (e) { toast(e.message, 'galat'); }
    };
    $$('[data-lihat]', el).forEach((b) => b.onclick = () => {
      const k = JSON.parse(b.dataset.lihat);
      modal('Isi kejadian', `<pre style="font-size:11.5px;background:var(--surface2);border-radius:var(--radius);padding:14px;overflow-x:auto">${H(JSON.stringify(k, null, 2))}</pre>`);
    });

    $$('[data-hapusw]', el).forEach((b) => b.onclick = () => konfirmasi('Hapus baris riwayat ini?',
      'Kalau kejadian ini gagal terkirim dan sedang menunggu dikirim ulang, antreannya ikut dibatalkan.',
      async () => {
        try { await rpc('webhook.hapus', { id: b.dataset.hapusw }); toast('Baris dihapus.', 'sukses'); halaman.webhook.gambar(el); }
        catch (e) { toast(e.message, 'galat'); }
      }, 'Ya, hapus'));

    pasangTandai(el, tw, {
      satuan: 'baris riwayat',
      tindakanBanyak: 'webhook.hapusBanyak',
      muat: () => halaman.webhook.gambar(el),
      semua: {
        tindakan: 'webhook.kosongkan',
        jumlah: d.baris.length,
        judul: 'Kosongkan riwayat webhook',
        rincian: [
          'Kejadian gagal yang sedang <strong>menunggu dikirim ulang</strong> ikut dibatalkan.',
          'Pengaturan webhook-nya sendiri <strong>tidak</strong> berubah — kejadian baru tetap dicatat seperti biasa.',
        ],
      },
    });
  },
};

// ---------------------------------------------------------------- Pengguna
halaman.pengguna = {
  judul: 'Tim & Petugas',
  sub: 'Akun dan hak aksesnya',
  async gambar(el) {
    el.innerHTML = rangka(5);
    let d, akses = null;
    try {
      d = await rpc('pengguna.daftar');
      /* Hanya superadmin yang boleh melihat daftar ini — daftarnya sendiri
         sudah memberi tahu siapa yang memegang kunci ke rahasia webhook. */
      if (superadmin()) akses = await rpc('akses.daftar');
    } catch (e) { el.innerHTML = galatKotak(e.message); return; }
    const bolehUbah = bisa('pengguna.ubah');
    const tu = tandai('pengguna', bolehUbah);
    const punya = (bagian, id) => Boolean(akses && (akses[bagian] || []).map(String).includes(String(id)));
    /* Akun sendiri tidak diberi kotak centang sama sekali. Memberi kotaknya
       lalu menolaknya di server berarti petugas menandai lima baris dan
       menerima "4 terhapus, 1 dilewati" — kegagalan yang sebenarnya bukan
       kegagalan, dan yang lebih baik tidak pernah bisa ditandai sejak awal. */
    const akuSendiri = negara.pengguna ? String(negara.pengguna.id) : '';
    const bisaDihapus = d.baris.filter((p) => String(p.id) !== akuSendiri).length;

    el.innerHTML = `
      <div class="table-wrap" style="margin-bottom:16px">
        <div class="toolbar">
          <p class="muted" style="flex:1;min-width:0">${d.baris.length} akun</p>
          ${tombolHapusSemua(bisaDihapus, 'akun', false)}
          ${bolehUbah ? '<button id="tambahU" class="btn btn-primary">+ Akun</button>' : ''}
        </div>
        ${tu.bilah}
        <table>
          <thead>
            <tr>${tu.th}<th>Nama</th><th>Pengguna</th><th>Peran</th><th>Kantor</th>
              ${akses ? '<th title="Boleh membuka menu Webhook">Webhook</th><th title="Boleh membuka Catatan Audit">Audit</th>' : ''}
              <th>Terakhir masuk</th><th></th></tr>
          </thead>
          <tbody>
            ${d.baris.map((p) => `
              <tr${p.aktif ? '' : ' style="opacity:.5"'}>
                ${String(p.id) === akuSendiri
                  ? (tu.boleh ? '<td class="kol-tandai"><span class="muted" style="font-size:11px" title="Akun Anda sendiri tidak bisa dihapus">—</span></td>' : '')
                  : tu.td(p.id)}
                <td style="font-weight:600">${H(p.nama)}</td>
                <td class="muted">${H(p.username)}</td>
                <td>${H((d.peran[p.peran] || {}).label || p.peran)}</td>
                <td class="muted" style="font-size:11.5px">${H(p.kantor || '—')}</td>
                ${akses ? ['webhook', 'audit'].map((bagian) => `
                  <td style="text-align:center">${p.peran === 'superadmin'
                    ? '<span class="muted" title="Superadmin selalu boleh" style="font-size:11.5px">selalu</span>'
                    : `<input type="checkbox" class="kotak" data-akses="${bagian}" data-akun="${p.id}"
                         ${punya(bagian, p.id) ? 'checked' : ''} ${bolehUbah ? '' : 'disabled'}
                         aria-label="${bagian} untuk ${H(p.nama)}">`}</td>`).join('') : ''}
                <td class="muted" style="font-size:11.5px">${fmtJarak(p.masukTerakhir)}</td>
                <td class="actions-cell" style="justify-content:flex-end">
                  ${bolehUbah ? `<button data-ubahu="${p.id}" class="btn btn-ghost btn-sm">ubah</button>
                  <button data-hapusu="${p.id}" class="btn btn-ghost btn-sm" style="color:var(--red)">hapus</button>` : ''}
                </td>
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
      ${kartu(`
        <h3>Arti tiap peran</h3>
        <ul class="muted" style="list-style:none;display:grid;gap:4px;font-size:12px">
          ${Object.entries(d.peran).map(([k, v]) => `<li><strong>${H(v.label)}</strong> — ${H(v.keterangan)}</li>`).join('')}
        </ul>`)}`;

    /* Centangnya berlaku seketika, tanpa tombol simpan terpisah: satu saklar
       dengan satu akibat, dan tidak ada keadaan "sudah dicentang tapi belum
       tersimpan" yang bisa ditinggalkan begitu saja. */
    $$('[data-akses]', el).forEach((c) => {
      c.onchange = async () => {
        const bagian = c.dataset.akses;
        const boleh = c.checked;
        c.disabled = true;
        try {
          const h = await rpc('akses.atur', { bagian, penggunaId: c.dataset.akun, boleh });
          if (akses) akses[bagian] = h.daftar;
          toast(boleh ? `Akses ${bagian} dibuka.` : `Akses ${bagian} dicabut.`, 'sukses');
        } catch (e) {
          c.checked = !boleh;      // kembalikan supaya layar tidak berbohong
          toast(e.message, 'galat');
        }
        c.disabled = false;
      };
    });

    const formU = (p = null) => modal(p ? 'Ubah akun' : 'Akun baru', `
      <form id="fu">
        <div class="grid-2">
          <div class="field"><label>Nama</label>
            <input name="nama" required value="${H(p ? p.nama : '')}"></div>
          <div class="field"><label>Nama pengguna</label>
            <input name="username" ${p ? 'disabled' : 'required'} value="${H(p ? p.username : '')}"></div>
        </div>
        <div class="grid-2">
          <div class="field"><label>Peran</label>
            <select name="peran">
              ${Object.entries(d.peran).map(([k, v]) => `<option value="${k}" ${p && p.peran === k ? 'selected' : ''}>${H(v.label)}</option>`).join('')}
            </select></div>
          <div class="field"><label>Kantor <span class="muted" style="font-weight:400">(untuk peran KLL/ULL)</span></label>
            <input name="kantor" value="${H(p ? p.kantor : '')}" placeholder="mis. KLL Sewon"></div>
        </div>
        <div class="field"><label>${p ? 'Sandi baru (kosongkan bila tidak diganti)' : 'Sandi'}</label>
          <input name="${p ? 'sandiBaru' : 'sandi'}" type="password" ${p ? '' : 'required'}>
          <div class="muted" style="font-size:11.5px;margin-top:4px">Minimal 8 karakter, memuat huruf dan angka.</div></div>
        ${p ? `<div class="field"><label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:400">
          <input type="checkbox" class="kotak" name="aktif" ${p.aktif ? 'checked' : ''}>Akun aktif</label></div>` : ''}
      </form>`, (wadah) => {
      $('#fuBatal').onclick = tutupModal;
      $('#fu', wadah).onsubmit = async (ev) => {
        ev.preventDefault();
        const f = new FormData(ev.target);
        const data = Object.fromEntries(f.entries());
        if (p) { data.id = p.id; data.aktif = f.get('aktif') === 'on'; }
        try { await rpc('pengguna.simpan', data); tutupModal(); toast('Akun tersimpan.', 'sukses'); halaman.pengguna.gambar(el); }
        catch (e) { toast(e.message, 'galat'); }
      };
    }, `<button type="button" id="fuBatal" class="btn">Batal</button>
        <button type="submit" form="fu" class="btn btn-primary">Simpan</button>`);

    const tb = $('#tambahU', el); if (tb) tb.onclick = () => formU();
    $$('[data-ubahu]', el).forEach((b) => b.onclick = () => formU(d.baris.find((x) => x.id === b.dataset.ubahu)));
    $$('[data-hapusu]', el).forEach((b) => b.onclick = () => konfirmasi('Hapus akun?',
      'Seluruh sesi akun ini akan dikeluarkan dan akunnya dihapus.',
      async () => {
        try { const h = await rpc('pengguna.hapus', { id: b.dataset.hapusu }); toast(h.pesan, 'sukses'); halaman.pengguna.gambar(el); }
        catch (e) { toast(e.message, 'galat'); }
      }, 'Ya, hapus'));

    pasangTandai(el, tu, {
      satuan: 'akun',
      tindakanBanyak: 'pengguna.hapusBanyak',
      muat: () => halaman.pengguna.gambar(el),
      semua: {
        tindakan: 'pengguna.hapusSemua',
        jumlah: bisaDihapus,
        judul: 'Hapus semua akun lain',
        rincian: [
          '<strong>Akun Anda sendiri tetap ada</strong> — kalau tidak, tidak akan ada lagi yang bisa masuk ke sistem ini.',
          'Sesi yang sedang berjalan milik akun-akun itu langsung dikeluarkan.',
          'Kontak, riwayat pesan, dan catatan audit <strong>tidak</strong> disentuh — termasuk catatan siapa melakukan apa.',
        ],
      },
    });
  },
};

// ---------------------------------------------------------------- Audit
halaman.audit = {
  judul: 'Catatan Audit',
  sub: 'Siapa melakukan apa dan kapan',
  async gambar(el) {
    el.innerHTML = rangka(8);
    let d;
    try { d = await rpc('audit.daftar', { batas: 200 }); } catch (e) { el.innerHTML = galatKotak(e.message); return; }
    const ta = tandai('audit', true);
    el.innerHTML = d.baris.length ? `<div class="table-wrap">
      <div class="toolbar">
        <p class="muted" style="flex:1;min-width:0;font-size:12px">${fmtAngka(d.baris.length)} catatan terakhir</p>
        ${ta.kotakSemua}
        ${tombolHapusSemua(d.baris.length, 'catatan audit', false)}
      </div>
      ${ta.bilah}
      ${d.baris.map((a) => `
        <div style="padding:10px 14px;border-bottom:1px solid var(--border2);display:flex;flex-wrap:wrap;align-items:center;gap:4px 12px;font-size:13px">
          <input type="checkbox" class="tandai" value="${H(a.id)}" aria-label="Tandai catatan ${H(a.tindakan)}" style="flex:none">
          <span style="font-weight:600">${H(a.nama)}</span>
          <span class="badge grey">${H(a.tindakan)}</span>
          <span class="muted" style="margin-left:auto;font-size:11.5px">${fmtWaktu(a.waktu)}</span>
          <button data-hapusa="${H(a.id)}" class="btn btn-ghost btn-sm" style="color:var(--red)">hapus</button>
          ${Object.keys(a.rincian || {}).length ? `<div class="muted" style="width:100%;font-size:11.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${H(JSON.stringify(a.rincian))}</div>` : ''}
        </div>`).join('')}</div>` : kartu(kosong('Belum ada catatan audit.', '🛡️'));

    $$('[data-hapusa]', el).forEach((b) => b.onclick = () => konfirmasi('Hapus catatan ini?',
      'Catatan audit adalah bukti siapa melakukan apa. Menghapusnya sendiri ikut tercatat sebagai baris baru.',
      async () => {
        try { await rpc('audit.hapus', { id: b.dataset.hapusa }); toast('Catatan dihapus.', 'sukses'); halaman.audit.gambar(el); }
        catch (e) { toast(e.message, 'galat'); }
      }, 'Ya, hapus'));

    pasangTandai(el, ta, {
      satuan: 'catatan audit',
      tindakanBanyak: 'audit.hapusBanyak',
      muat: () => halaman.audit.gambar(el),
      semua: {
        tindakan: 'audit.kosongkan',
        jumlah: d.baris.length,
        judul: 'Kosongkan catatan audit',
        catatan: 'Catatan audit adalah satu-satunya tempat yang menjawab "siapa mengirim ini" kalau suatu hari ada donatur bertanya.',
        rincian: [
          'Pengosongan ini sendiri tercatat sebagai baris pertama yang baru, lengkap dengan nama dan waktunya — jadi lognya boleh kosong, tetapi tidak berpura-pura tidak pernah berisi.',
          'Riwayat pesan, kontak, dan pengaturan <strong>tidak</strong> disentuh.',
        ],
      },
    });
  },
};

// ---------------------------------------------------------------- Setelan
halaman.setelan = {
  judul: 'Pengaturan',
  sub: 'Dapat diubah tanpa deploy ulang',
  async gambar(el) {
    el.innerHTML = rangka(6);
    let d;
    try { d = await rpc('setelan.ambil'); } catch (e) { el.innerHTML = galatKotak(e.message); return; }
    const s = d.setelan;
    const bolehUbah = bisa('setelan.ubah');
    const mati = bolehUbah ? '' : 'disabled';

    el.innerHTML = `
      <form id="fs">
        ${kartu(`
          <h3>Identitas lembaga</h3>
          <div class="grid-2">
            <div class="field"><label for="stNama">Nama lembaga</label><input ${mati} id="stNama" name="lembaga.nama" value="${H(s.lembaga.nama)}"></div>
            <div class="field"><label for="stSitus">Situs / tautan transparansi</label><input ${mati} id="stSitus" name="lembaga.situs" value="${H(s.lembaga.situs)}"></div>
          </div>
          <div class="field"><label for="stAlamat">Alamat</label><input ${mati} id="stAlamat" name="lembaga.alamat" value="${H(s.lembaga.alamat)}"></div>`)}

        ${kartu(`
          <h3>Pengirim</h3>
          <div class="desc">Driver bawaan untuk perangkat yang tidak menentukan sendiri.</div>
          <div class="row-3">
            <div class="field"><label for="stDriver">Driver</label>
              <select ${mati} id="stDriver" name="pengirim.driver">
                ${['sandbox', 'fonnte', 'meta'].map((v) => `<option value="${v}" ${s.pengirim.driver === v ? 'selected' : ''}>${v}</option>`).join('')}
              </select></div>
            <div class="field"><label for="stKodeNegara">Kode negara</label><input ${mati} id="stKodeNegara" name="pengirim.kodeNegara" value="${H(s.pengirim.kodeNegara)}"></div>
            <div class="field" style="display:flex;align-items:flex-end"><label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:400;padding-bottom:9px;margin-bottom:0">
              <input ${mati} type="checkbox" class="kotak" name="pengirim.efekMengetik" ${s.pengirim.efekMengetik ? 'checked' : ''}>Efek mengetik</label></div>
          </div>`)}

        ${kartu(`
          <h3>Pengaman pengiriman</h3>
          <div class="desc">Jeda, jam kirim, dan batas harian menjaga nomor dari pemblokiran.
            Jeda minimal tidak bisa kurang dari ${JEDA_MIN} detik — pengiriman beruntun adalah pola
            yang dikenali WhatsApp, dan yang diblokir adalah nomornya, bukan aplikasi ini.</div>
          <div class="row-3">
            <div class="field"><label for="stJedaMin">Jeda minimal (detik)</label><input ${mati} id="stJedaMin" type="number" min="${JEDA_MIN}" name="kirim.jedaMinDetik" value="${s.kirim.jedaMinDetik}"></div>
            <div class="field"><label for="stJedaMaks">Jeda maksimal (detik)</label><input ${mati} id="stJedaMaks" type="number" min="${JEDA_MIN}" name="kirim.jedaMaksDetik" value="${s.kirim.jedaMaksDetik}"></div>
            <div class="field"><label for="stBatas">Batas harian per perangkat</label><input ${mati} id="stBatas" type="number" min="1" name="kirim.batasHarianPerangkat" value="${s.kirim.batasHarianPerangkat}"></div>
            <div class="field"><label for="stJamMulai">Jam mulai (WIB)</label><input ${mati} id="stJamMulai" type="number" min="0" max="23" name="kirim.jamMulai" value="${s.kirim.jamMulai}"></div>
            <div class="field"><label for="stJamSelesai">Jam selesai (WIB)</label><input ${mati} id="stJamSelesai" type="number" min="1" max="24" name="kirim.jamSelesai" value="${s.kirim.jamSelesai}"></div>
            <div class="field"><label for="stPerPutaran">Pesan per putaran</label><input ${mati} id="stPerPutaran" type="number" min="1" max="30" name="kirim.kirimPerPutaran" value="${s.kirim.kirimPerPutaran}"></div>
          </div>
          <label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:400;margin-top:8px">
            <input ${mati} type="checkbox" class="kotak" name="kirim.hormatiJamKirim" ${s.kirim.hormatiJamKirim ? 'checked' : ''}>
            Hanya kirim pada jam kirim di atas
          </label>`)}

        ${/* Hanya digambar untuk superadmin. Server juga membuang bagian
              webhook dari jawabannya, jadi s.webhook memang tidak ada untuk
              yang lain — kartunya tidak bisa muncul setengah terisi. */
          s.webhook ? kartu(`
          <h3>Webhook keluar</h3>
          <div class="desc">Khusus superadmin. Rahasia di bawah inilah yang membuat penerima percaya kiriman ini berasal dari sini.</div>
          <div class="field"><label for="stWebhookUrl">URL tujuan</label><input ${mati} id="stWebhookUrl" name="webhook.url" value="${H(s.webhook.url)}" placeholder="https://lazdigital.my.id/api/blast-masuk"></div>
          <div class="grid-2">
            <div class="field"><label for="stWebhookRahasia">Rahasia tanda tangan</label><input ${mati} id="stWebhookRahasia" name="webhook.rahasia" type="password" value="${H(s.webhook.rahasia)}"></div>
            <div class="field" style="display:flex;align-items:flex-end"><label style="display:flex;align-items:center;gap:8px;font-size:13px;font-weight:400;padding-bottom:9px;margin-bottom:0">
              <input ${mati} type="checkbox" class="kotak" name="webhook.aktif" ${s.webhook.aktif ? 'checked' : ''}>Aktifkan</label></div>
          </div>`) : ''}

        <div class="form-actions">
          <button type="button" id="gantiSandi" class="btn">Ganti sandi saya</button>
          ${bolehUbah ? '<button class="btn btn-primary">Simpan pengaturan</button>' : ''}
        </div>
      </form>`;

    $('#gantiSandi', el).onclick = () => modal('Ganti sandi', `
      <form id="fg">
        <div class="field"><label>Sandi lama</label><input name="sandiLama" type="password" required></div>
        <div class="field"><label>Sandi baru</label><input name="sandiBaru" type="password" required>
          <div class="muted" style="font-size:11.5px;margin-top:4px">Minimal 8 karakter, memuat huruf dan angka. Sesi lain akan dikeluarkan.</div></div>
      </form>`, (wadah) => {
      $('#fgBatal').onclick = tutupModal;
      $('#fg', wadah).onsubmit = async (ev) => {
        ev.preventDefault();
        try {
          const h = await rpc('auth.gantiSandi', Object.fromEntries(new FormData(ev.target).entries()));
          tutupModal(); toast(h.pesan, 'sukses');
        } catch (e) { toast(e.message, 'galat'); }
      };
    }, `<button type="button" id="fgBatal" class="btn">Batal</button>
        <button type="submit" form="fg" class="btn btn-primary">Ganti</button>`);

    if (bolehUbah) $('#fs', el).onsubmit = async (ev) => {
      ev.preventDefault();
      const setelan = {};
      for (const medan of $$('[name]', ev.target)) {
        if (medan.disabled) continue;
        const jalur = medan.name.split('.');
        /* Nama medan berasal dari formulir setelan, tetapi jalurnya tetap
           dijaga: __proto__/constructor/prototype tidak boleh menembus
           prototipe saat objek setelan dirakit. */
        if (jalur.some((b) => b === '__proto__' || b === 'constructor' || b === 'prototype')) continue;
        let simpul = setelan;
        for (let i = 0; i < jalur.length - 1; i++) {
          if (!Object.prototype.hasOwnProperty.call(simpul, jalur[i])) simpul[jalur[i]] = {};
          simpul = simpul[jalur[i]];
        }
        let nilai = medan.type === 'checkbox' ? medan.checked : medan.value;
        if (medan.type === 'number') nilai = Number(nilai);
        simpul[jalur[jalur.length - 1]] = nilai;
      }
      try { await rpc('setelan.simpan', { setelan }); toast('Pengaturan tersimpan.', 'sukses'); mulaiStatus(); }
      catch (e) { toast(e.message, 'galat'); }
    };
  },
};

// ============================================================ perute & awal

/* Sidebar yang sama dengan LAZDigital: menciut jadi deretan ikon, dan
   pilihannya diingat antar halaman lewat kunci localStorage yang sama —
   jadi menyempitkan menu di halaman utama ikut berlaku di sini. */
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
    try { localStorage.setItem('sidebar_collapsed', app.classList.contains('collapsed')); } catch (_) { /* mode privat */ }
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

async function buka(kode) {
  closeSidebar();
  /* Halaman yang menunya disembunyikan tetap bisa dicapai dengan mengetik
     #webhook di bilah alamat. Di sini ia dijawab dengan penjelasan, bukan
     halaman kosong — dan servernya toh menolak datanya. */
  const butir = MENU.find((m) => m.kode === kode);
  if (butir && !menuBoleh(butir) && (butir.superadmin || butir.khusus)) {
    negara.halaman = kode;
    tandaiMenu('');
    selesaiSibuk();
    $('#isi').innerHTML = kepalaHalaman(butir.label, 'Akses terbatas')
      + `<div id="isiHalaman">${kartu(kosong(
        butir.khusus
          ? 'Akun Anda belum diberi akses ke bagian ini. Superadmin bisa membukanya di menu Tim & Petugas.'
          : 'Bagian ini hanya bisa dibuka superadmin.',
        '\u{1F512}'))}</div>`;
    const ttKunci = $('#tombolTema');
    if (ttKunci) ttKunci.onclick = () => { terapkanTema(!temaGelap()); segarTema(ttKunci); };
    document.documentElement.setAttribute('data-halaman-siap', kode);
    return;
  }

  const h = halaman[kode] || halaman.dasbor;
  negara.halaman = halaman[kode] ? kode : 'dasbor';
  tandaiMenu(negara.halaman);
  window.scrollTo({ top: 0 });

  /* Judul halaman digambar di sini, bukan di dalam tiap halaman: satu tempat
     berarti tinggi dan jaraknya pasti sama di kesebelas halaman. Isinya
     dirender ke wadah terpisah supaya halaman tetap bebas menimpa innerHTML
     miliknya sendiri tanpa menghapus judulnya. */
  $('#isi').innerHTML = kepalaHalaman(h.judul, h.sub) + '<div id="isiHalaman"></div>';
  const tt = $('#tombolTema');
  if (tt) tt.onclick = () => { terapkanTema(!temaGelap()); segarTema(tt); };

  /* Selubung dipasang sebelum menggambar dan dilepas SETELAHNYA — termasuk
     kalau penggambarannya melempar galat. Selubung yang tertinggal menutupi
     halaman yang sebenarnya sudah siap, dan itu tidak bisa ditutup petugas. */
  mulaiSibuk();
  try {
    await h.gambar($('#isiHalaman'));
  } finally {
    selesaiSibuk();
  }
  if (window.tandaiPerluEnhance) window.tandaiPerluEnhance();
  /* Tanda halaman selesai digambar. Dipakai tools/test_blast_ui.js untuk
     menunggu keadaannya, bukan jeda tetap 700-800 ms per pindah halaman
     (dulu sekitar 27 detik jeda tetap, dan tetap gagal di komputer sibuk). */
  document.documentElement.setAttribute('data-halaman-siap', negara.halaman);
}

/* Tema memakai kunci dan atribut yang sama dengan halaman utama
   (data-theme + laz_theme), bukan kelas .dark milik Tailwind. Kalau berbeda,
   berpindah dari Dasbor ke Broadcast akan menyalakan layar putih di tengah
   malam — persis hal yang bikin sebuah halaman terasa nyempil. */
function terapkanTema(gelap) {
  document.documentElement.setAttribute('data-theme', gelap ? 'dark' : 'light');
  try { localStorage.setItem('laz_theme', gelap ? 'dark' : 'light'); } catch (_) { /* mode privat */ }
}
function temaGelap() { return document.documentElement.getAttribute('data-theme') === 'dark'; }

/* Satu-satunya loading yang bergerak adalah motion graphic logo
   (LZLogo.muat). Dimulai di sini dan dilepas selesaiMemuat(). */
const muatAwal = window.LZLogo ? LZLogo.muat({ tahan: true }) : null;
function selesaiMemuat() {
  if (muatAwal) muatAwal.selesai();
  const boot = $('#boot');
  $('#appView').classList.remove('hidden');
  if (!boot) return;
  /* Dipudarkan, bukan dihilangkan seketika. display:none memotong layar muat
     di tengah animasinya — terlihat seperti halaman yang tersentak, padahal
     tidak ada yang salah. Baru dilepas dari alur setelah pudarnya selesai,
     supaya ia tidak menahan klik di halaman yang sudah terlihat. */
  boot.classList.add('lz-pergi');
  setTimeout(() => { boot.style.display = 'none'; }, 500);
}

/* Selubung tipis saat berpindah halaman.
   Baru muncul kalau halamannya benar-benar lama digambar. Halaman yang siap
   dalam sekejap justru terlihat buruk kalau diselubungi: yang tampak cuma
   kedipan, dan kedipan tiap kali menekan menu lebih melelahkan daripada
   menunggu. */
const JEDA_SIBUK_MS = 260;
let jamSibuk = null;
function mulaiSibuk() {
  clearTimeout(jamSibuk);
  jamSibuk = setTimeout(() => {
    const el = $('#sibuk');
    if (el) { el.classList.add('tampil'); if (window.LZLogo) LZLogo.muatKecil(el.querySelector('.sibuk-logo') || el); }
  }, JEDA_SIBUK_MS);
}
function selesaiSibuk() {
  clearTimeout(jamSibuk);
  const el = $('#sibuk');
  if (el) el.classList.remove('tampil');
}

async function mulaiStatus() {
  const s = await rpc('sistem.status');
  negara.status = s;
  if (s.lembaga) {
    const nama = s.lembaga.singkatan || s.lembaga.nama;
    const brand = $('#brandBox');
    if (brand) brand.title = s.lembaga.nama || nama;
    document.title = `Broadcast — ${nama}`;
  }
  const ld = $('#lencanaDriver');
  if (ld) {
    /* Mode sandbox berarti TIDAK ADA pesan yang benar-benar terkirim. Itu harus
       kelihatan terus-menerus, bukan cuma tertulis di halaman Pengaturan —
       kalau tidak, satu kampanye bisa dijalankan seharian tanpa satu pun
       donatur menerimanya. */
    const sandbox = s.driver === 'sandbox';
    ld.textContent = sandbox ? 'Mode sandbox — tidak benar-benar terkirim'
      : (s.driver === 'mandiri' ? 'Gateway sendiri' : s.driver);
    ld.className = 'badge ' + (sandbox ? 'amber' : 'green');
  }
  return s;
}

(async function mulai() {
  try { terapkanTema(localStorage.getItem('laz_theme') === 'dark'); } catch (_) { /* abaikan */ }
  try {
    if (localStorage.getItem('sidebar_collapsed') === 'true') $('#appView').classList.add('collapsed');
  } catch (_) { /* abaikan */ }

  $('#tombolKembali').onclick = () => { location.href = '/index.html'; };
  $('#chipPengguna').onclick = () => bukaAkun();
  /* Tab yang tidak dilihat tidak perlu membakar baterai menjalankan animasi
     yang tidak dilihat siapa pun. */
  document.addEventListener('visibilitychange', () => {
    $$('.lz').forEach((el) => el.classList.toggle('lz-jeda', document.hidden));
  });

  $('#modalBg').onclick = (e) => { if (e.target.id === 'modalBg') tutupModal(); };
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape') tutupModal(); });

  let s;
  try { s = await mulaiStatus(); } catch (_) { location.href = '/index.html'; return; }
  if (!s.masuk) { location.href = '/index.html'; return; }

  negara.pengguna = s.pengguna;
  negara.izin = s.izin;
  negara.akses = s.akses || {};
  $('#uName').textContent = s.pengguna.nama;
  $('#uRole').textContent = s.pengguna.peran + (s.pengguna.kantor ? ` \u00B7 ${s.pengguna.kantor}` : '');
  $('#uAvatar').textContent = (s.pengguna.nama || 'A').trim().charAt(0).toUpperCase();

  gambarMenu();
  window.addEventListener('hashchange', () => buka(location.hash.slice(1) || 'dasbor'));

  /* Layar pemuatan HARUS hilang walaupun halaman pertama gagal digambar.
     Kalau tidak, satu galat di satu halaman membuat seluruh aplikasi terlihat
     menggantung selamanya, dan pesan galatnya pun tidak sempat terbaca karena
     tertutup layar pemuatan. */
  try {
    await buka(location.hash.slice(1) || 'dasbor');
  } catch (e) {
    $('#isi').innerHTML = kepalaHalaman('Broadcast', '') + galatKotak(e.message || 'Halaman gagal dimuat');
  } finally {
    selesaiMemuat();
  }

  /* PENYEGARAN BERKALA — dengan jeda yang mengendur sendiri.
   *
   * Dulu: setInterval 20 detik, tanpa syarat selain halaman sedang terlihat.
   * Satu tab yang ditinggal terbuka di halaman dasbor menghasilkan 4.320
   * permintaan sehari, dan tiap permintaan dulu berarti mengunduh SELURUH
   * basis data. Itu yang menghabiskan kuota 500.000 perintah Redis per bulan
   * dari satu tab yang tidak dipakai siapa pun.
   *
   * Sekarang jedanya mengendur: 20 detik selagi antrean benar-benar bergerak,
   * lalu berlipat sampai 5 menit kalau tidak ada yang terjadi, dan kembali ke
   * 20 detik begitu ada gerakan atau begitu pengguna menyentuh halaman. Setelah
   * setengah jam tanpa sentuhan sama sekali, penyegarannya berhenti meminta apa
   * pun dan hanya menunggu: tab yang ditinggalkan tidak lagi menambah beban.
   *
   * Yang TIDAK dikurangi: kecepatan saat ada yang benar-benar dikerjakan. Saat
   * antrean jalan, jedanya tetap 20 detik seperti semula. */
  const SEGAR_MIN = 20000;          /* selagi ada yang bergerak */
  const SEGAR_MAKS = 300000;        /* saat sepi */
  const DIAM_MAKS = 30 * 60 * 1000; /* setelah ini, berhenti meminta sampai disentuh */
  let segarJeda = SEGAR_MIN;
  let sentuhTerakhir = Date.now();

  function dibangunkan() {
    sentuhTerakhir = Date.now();
    segarJeda = SEGAR_MIN;
  }
  ['pointerdown', 'keydown', 'wheel', 'touchstart'].forEach((n) => {
    window.addEventListener(n, dibangunkan, { passive: true });
  });
  document.addEventListener('visibilitychange', () => { if (!document.hidden) dibangunkan(); });
  window.addEventListener('hashchange', dibangunkan);

  async function segarkanSekali() {
    if (document.hidden) return false;
    if (!['dasbor', 'antrean'].includes(negara.halaman)) return false;
    if ($('#modalBg').classList.contains('show')) return false;
    if (Date.now() - sentuhTerakhir > DIAM_MAKS) return false;

    let bergerak = false;
    if (bisa('pesan.kirim')) {
      try {
        const j = await rpc('antrean.proses', { diam: true });
        const l = (j && j.laporan) || {};
        /* "Bergerak" berarti ada pesan yang benar-benar diproses, terkirim,
           diserahkan, atau gagal. Hanya kalau begitu penyegaran cepat ada
           gunanya. */
        bergerak = Boolean((l.diproses || 0) + (l.terkirim || 0) + (l.diserahkan || 0) + (l.gagal || 0));
      } catch (_) { /* diam saja, ini hanya dorongan */ }
    }
    const wadah = $('#isiHalaman');
    if (wadah) { try { await halaman[negara.halaman].gambar(wadah); } catch (_) {} }
    return bergerak;
  }

  (function jadwalkanSegar() {
    setTimeout(async () => {
      let bergerak = false;
      try { bergerak = await segarkanSekali(); } catch (_) {}
      segarJeda = bergerak ? SEGAR_MIN : Math.min(segarJeda * 2, SEGAR_MAKS);
      jadwalkanSegar();
    }, segarJeda);
  })();
})();
