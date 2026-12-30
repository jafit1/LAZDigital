// lib/ump/ump.js - aturan dan penyimpanan modul Pengajuan UMP + LPJ KLL/ULL.
//
// Data tiap pengajuan disimpan sebagai satu dokumen JSON di kv (lihat db.js)
// dengan kunci "ump:pengajuan:<id>", dan daftar id-nya di himpunan "ump:daftar".
// Lampiran nota/foto/kwitansi disimpan di Google Drive bila kredensialnya siap
// (pola yang sama dengan lampiran modul Pengajuan), atau di kv sebagai base64
// cadangan. Semua aturan pemeriksaan dilakukan di sini supaya server dan layar
// memakai batas yang sama.
'use strict';

const crypto = require('crypto');
const db = require('./db.js');

let drive = null;
try { drive = require('../../api/_drive.js'); } catch (_) { drive = null; }

/* Daftar pilar sama dengan formulir F-08 (src/public/js/lz-ump.js). */
const PILAR = ['Ekonomi', 'Pendidikan', 'Kesehatan', 'Kelembagaan', 'Kemanusiaan', 'Keagamaan', 'Sosial Dakwah', 'Lingkungan'];
const BIAYA = ['Biaya Pegawai', 'Biaya Sosialisasi, Kajian Rapat Kerja', 'Biaya Tali (Tlp, Air, Listrik)', 'Biaya Perjalanan Dinas',
  'Biaya Administrasi Umum', 'ATK dan Perlengkapan Kantor', 'Biaya Rapat & Konsumsi', 'BBM Amil', 'Operasional Kendaraan Amil'];
const ASNAF_ZAKAT = ['Fakir', 'Miskin', 'Muallaf', 'Riqab', 'Gharimin', 'Fi Sabilillah', 'Ibnu Sabil'];

/* Empat sumber dana yang boleh dipilih pada tiap rincian LPJ. Pemetaan ke
   Pentasyarufan mengikuti kebiasaan jurnal yang sudah ada: section "UMP LPJ
   ZAKAT/INFAK/AMIL", program memuat pilar untuk Infak Terikat (dibaca
   _posPilarTegas saat membagi UMP Infak per pilar), nama penerima = nama kantor
   supaya _layananUmp mengenali kantornya, dan bank mengikuti pos UMP yang lazim. */
const DANA = {
  zakat: { kode: 'zakat', label: 'Zakat', sumberDana: 'Zakat', section: 'UMP LPJ ZAKAT',
    program: 'Penyaluran Zakat - Fakir Miskin', ashnaf: 'Fakir', bank: 'UMP Penyaluran Zakat' },
  infak_umum: { kode: 'infak_umum', label: 'Infak Umum', sumberDana: 'Infak', section: 'UMP LPJ INFAK',
    program: 'Penyaluran Infak - Umum', ashnaf: 'Fi Sabilillah', bank: 'UMP Infak Sedekah' },
  infak_terikat: { kode: 'infak_terikat', label: 'Infak Terikat', sumberDana: 'Infak', section: 'UMP LPJ INFAK',
    program: 'Penyaluran Infak Terikat', ashnaf: 'Fi Sabilillah', bank: 'UMP Infak Sedekah', wajibPilar: true },
  amil: { kode: 'amil', label: 'Amil', sumberDana: 'Amil', section: 'UMP LPJ AMIL',
    program: 'Biaya Operasional KL', ashnaf: 'Amil', bank: 'UMP Amil' },
};
const DAFTAR_DANA = ['zakat', 'infak_umum', 'infak_terikat', 'amil'];
const STATUS = { draf: 'Draf', dikirim: 'Dikirim', diverifikasi: 'Diverifikasi' };

const MAKS_RP = 9999999999;              // sama dengan LZUmp.MAKS_RP
const MAKS_RINCIAN = 200;
const MAKS_BERKAS_PER_BARIS = 12;
const MAKS_BERKAS = 3 * 1024 * 1024;     // 3 MB per berkas
const MIME_BOLEH = {
  'image/jpeg': 1, 'image/png': 1, 'image/webp': 1, 'application/pdf': 1,
};
const PREFIX_ID_PENGAJUAN = 'ump_';
const PREFIX_ID_BERKAS = 'bk_';

// ---------------------------------------------------------------- utilitas teks & angka
function teks(v, n) {
  return String(v == null ? '' : v)
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, n || 200);
}

function angka(v, maks) {
  const t = String(v == null ? '' : v).trim();
  const n = typeof v === 'number' ? v : (t === '' ? 0 : Number(t.replace(/[^\d-]/g, '')));
  if (!isFinite(n) || n < 0) return 0;
  return Math.min(Math.round(n), maks == null ? MAKS_RP : maks);
}

function sahTanggal(v) {
  const s = String(v == null ? '' : v).slice(0, 10);
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
  if (!m) return '';
  const y = Number(m[1]), b = Number(m[2]), h = Number(m[3]);
  const d = new Date(Date.UTC(y, b - 1, h));
  if (y < 2000 || y > 2200 || d.getUTCMonth() !== b - 1 || d.getUTCDate() !== h) return '';
  return s;
}

function sahTtd(g) {
  g = String(g == null ? '' : g);
  return g.length <= 400000 && /^data:image\/png;base64,[A-Za-z0-9+/]+={0,2}$/.test(g) ? g : '';
}

function acak(n) { return crypto.randomBytes(n).toString('hex'); }

function hariIniWIB() { return new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10); }

// ---------------------------------------------------------------- formulir F-08
function bersihkanFormulir(x, kantor, tanggal) {
  x = (x && typeof x === 'object') ? x : {};
  const p = (x.profil && typeof x.profil === 'object') ? x.profil : {};
  const f = (x.form && typeof x.form === 'object') ? x.form : {};
  const tt = (x.ttd && typeof x.ttd === 'object') ? x.ttd : {};
  const tgl = sahTanggal(x.tanggal) || sahTanggal(tanggal) || hariIniWIB();
  const tipe = kantor && kantor.tipe === 'ULL' ? 'ULL' : 'KLL';
  const inti = String((kantor && kantor.nama) || '').replace(/^\s*(KLL|ULL|KL)\b[\s:.\-]*/i, '').trim();
  return {
    tanggal: tgl,
    profil: {
      kll: teks(inti, 60),
      tipe: tipe,
      rek: p.rek === 'manual' ? 'manual' : 'va',
      bank: teks(p.bank, 60),
      rekening: teks(p.rekening, 30),
      atasNama: teks(p.atasNama, 60),
      pemohon: teks(p.pemohon, 60),
    },
    form: { a: f.a === true, b: f.b === true, c: f.c === true, d: f.d === true },
    ttd: {
      jenis: tt.jenis === 'digital' ? 'digital' : 'basah',
      cara: tt.cara === 'unggah' ? 'unggah' : 'gambar',
      gambar: sahTtd(tt.gambar),
    },
    a: ASNAF_ZAKAT.map((_, i) => { const r = (x.a && x.a[i]) || {}; return { jumlah: angka(r.jumlah), pilar: teks(r.pilar, 48) }; }),
    b: PILAR.map((_, i) => { const r = (x.b && x.b[i]) || {}; return { jumlah: angka(r.jumlah), asnaf: teks(r.asnaf, 30), rincian: teks(r.rincian, 48) }; }),
    c: PILAR.map((_, i) => { const r = (x.c && x.c[i]) || {}; return { jumlah: angka(r.jumlah), asnaf: teks(r.asnaf, 30), rincian: teks(r.rincian, 48) }; }),
    d: BIAYA.map((_, i) => { const r = (x.d && x.d[i]) || {}; return { jumlah: angka(r.jumlah), rincian: teks(r.rincian, 48) }; }),
    gaji: x.gaji === true,
    lampiranA: { lengkap: !!(x.lampiranA && x.lampiranA.lengkap), proposal: !!(x.lampiranA && x.lampiranA.proposal) },
    lampiranB: { lengkap: !!(x.lampiranB && x.lampiranB.lengkap), proposal: !!(x.lampiranB && x.lampiranB.proposal) },
  };
}

function jumlahBaris(baris, kunci) {
  return (baris || []).reduce((a, r) => a + (Number(r && r[kunci]) || 0), 0);
}

function totalFormulir(f) {
  const a = jumlahBaris(f.a, 'jumlah'), b = jumlahBaris(f.b, 'jumlah'),
    c = jumlahBaris(f.c, 'jumlah'), d = jumlahBaris(f.d, 'jumlah');
  const diajukan = (f.form.a ? a : 0) + (f.form.b ? b : 0) + (f.form.c ? c : 0) + (f.form.d ? d : 0);
  return { a, b, c, d, diajukan };
}

function periksaFormulir(f) {
  const g = [];
  if (!f.tanggal) g.push('Tanggal pengajuan belum diisi.');
  if (!f.profil.pemohon) g.push('Nama pemohon belum diisi.');
  if (!f.form.a && !f.form.b && !f.form.c && !f.form.d) g.push('Pilih minimal satu formulir (F-08-A, B, C, atau D).');
  if (f.profil.rek === 'manual') {
    if (!f.profil.bank) g.push('Nama bank rekening tujuan belum diisi.');
    if (!f.profil.rekening) g.push('Nomor rekening tujuan belum diisi.');
    else if (!/^\d[\d .-]{3,}$/.test(f.profil.rekening)) g.push('Nomor rekening hanya boleh berisi angka.');
    if (!f.profil.atasNama) g.push('Nama pemilik rekening belum diisi.');
  }
  const t = totalFormulir(f);
  if (f.form.a && !t.a) g.push('F-08-A (Zakat): isi jumlah pada minimal satu asnaf.');
  if (f.form.b && !t.b) g.push('F-08-B (Infak Terikat): isi jumlah pada minimal satu pilar.');
  if (f.form.c && !t.c) g.push('F-08-C (Infak Umum): isi jumlah pada minimal satu pilar.');
  if (f.form.d && !t.d) g.push('F-08-D (Operasional): isi jumlah pada minimal satu pos biaya.');
  if (f.ttd.jenis === 'digital' && !f.ttd.gambar) g.push('Tanda tangan digital belum ada gambarnya.');
  return g;
}

// ---------------------------------------------------------------- berkas lampiran
function bersihkanNamaBerkas(nama) {
  return String(nama == null ? '' : nama)
    .replace(/[\\/:*?"<>|]+/g, ' ')
    .replace(/[\u0000-\u001f\u007f]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim().slice(0, 120) || 'berkas';
}

function cocokIsiBerkas(buf, mime) {
  const awal = buf.slice(0, 12);
  if (mime === 'application/pdf') return awal.slice(0, 5).toString('latin1') === '%PDF-';
  if (mime === 'image/jpeg') return awal[0] === 0xff && awal[1] === 0xd8;
  if (mime === 'image/png') return awal.slice(0, 4).toString('latin1') === '\x89PNG';
  if (mime === 'image/webp') return awal.slice(0, 4).toString('latin1') === 'RIFF' && awal.slice(8, 12).toString('latin1') === 'WEBP';
  return false;
}

/* Menyimpan satu lampiran (nota/kwitansi/foto kegiatan) atas nama satu kantor.
   Mengembalikan metadata tanpa isi berkas. */
async function simpanBerkas(kantorNama, berkas) {
  berkas = (berkas && typeof berkas === 'object') ? berkas : {};
  const nama = bersihkanNamaBerkas(berkas.nama);
  let mime = String(berkas.mime || '').toLowerCase().trim();
  let isi = String(berkas.isi || '').trim();
  if (/^data:/i.test(isi)) {
    const m = /^data:([^;,]+)?;base64,(.*)$/i.exec(isi);
    if (m) { if (!mime && m[1]) mime = String(m[1]).toLowerCase(); isi = m[2]; }
  }
  if (!MIME_BOLEH[mime]) throw new Error('Format berkas tidak didukung. Gunakan gambar (JPG/PNG/WEBP) atau PDF.');
  if (!isi) throw new Error('Isi berkas kosong.');
  // Batas awal sebelum decode supaya body raksasa tidak di-decode percuma.
  if (isi.length > Math.ceil(MAKS_BERKAS * 4 / 3) + 16) throw new Error('Ukuran berkas melebihi batas 3 MB.');
  const buf = Buffer.from(isi, 'base64');
  if (!buf.length) throw new Error('Isi berkas kosong atau rusak.');
  if (buf.length > MAKS_BERKAS) throw new Error('Ukuran berkas melebihi batas 3 MB.');
  if (!cocokIsiBerkas(buf, mime)) throw new Error('Isi berkas tidak sesuai dengan jenis format yang dipilih.');

  const id = PREFIX_ID_BERKAS + acak(8);
  const meta = {
    id: id, kantor: String(kantorNama || ''), nama: nama, mime: mime, ukuran: buf.length,
    simpan: 'db', driveId: '', url: '', diunggah: new Date().toISOString(),
  };
  if (drive && drive.driveSiapSurat && drive.driveSiapSurat()) {
    try {
      const folder = drive.folderSurat();
      const f = await drive.unggahBiner('UMP ' + kantorNama + ' - ' + nama, buf, mime, folder);
      meta.simpan = 'drive';
      meta.driveId = f.id;
      meta.url = 'https://drive.google.com/file/d/' + f.id + '/view';
    } catch (e) {
      console.error('[ump] gagal unggah ke Drive, disimpan di database:', e && e.message);
    }
  }
  if (meta.simpan === 'db') {
    await db.simpan('berkas_isi:' + id, { mime: mime, isi: buf.toString('base64') });
  }
  await db.simpan('berkas:' + id, meta);
  return {
    id: meta.id, nama: meta.nama, mime: meta.mime, ukuran: meta.ukuran,
    simpan: meta.simpan, driveId: meta.driveId, url: meta.url, diunggah: meta.diunggah,
  };
}

async function ambilBerkasMeta(id) {
  const kunci = String(id || '').trim();
  if (!/^bk_[A-Za-z0-9]{4,40}$/.test(kunci)) return null;
  return db.ambil('berkas:' + kunci);
}

/* admin=true: boleh membaca berkas kantor mana pun (hanya dipanggil dari RPC
   yang memeriksa izin pengguna lebih dulu). Selain itu berkas harus milik kantor
   yang kodenya sedang dipakai. */
async function ambilBerkas(kantorNama, id, admin) {
  const meta = await ambilBerkasMeta(id);
  if (!meta) throw new Error('Berkas tidak ditemukan.');
  if (!admin && String(meta.kantor || '') !== String(kantorNama || '')) throw new Error('Berkas tidak ditemukan.');
  let isi = '';
  if (meta.simpan === 'drive' && meta.driveId && drive) {
    const buf = await drive.unduh(meta.driveId);
    isi = buf.toString('base64');
  } else {
    const f = await db.ambil('berkas_isi:' + meta.id);
    if (!f || !f.isi) throw new Error('Isi berkas tidak ditemukan di penyimpanan.');
    isi = f.isi;
  }
  return { id: meta.id, nama: meta.nama, mime: meta.mime, ukuran: meta.ukuran, isi: isi };
}

// ---------------------------------------------------------------- data pengajuan
async function ambil(id) {
  const kunci = String(id || '').trim();
  if (!/^ump_[A-Za-z0-9_]+$/.test(kunci)) return null;
  return db.ambil('pengajuan:' + kunci);
}

async function semua() {
  const ids = await db.anggotaHimpunan('daftar');
  if (!ids.length) return [];
  const dok = await db.ambilBanyak(ids.map((x) => 'pengajuan:' + x));
  return dok.filter(Boolean).sort((a, b) => String(b.dibuat || '').localeCompare(String(a.dibuat || '')));
}

async function daftarKantor(kantorNama) {
  const semuaDok = await semua();
  return semuaDok.filter((r) => String(r.kantor || '') === String(kantorNama || ''));
}

async function simpanRecord(rec) {
  await db.simpan('pengajuan:' + rec.id, rec);
  await db.tambahKeHimpunan('daftar', rec.id);
  return rec;
}

async function nomorBaru(tahun) {
  const th = String(tahun || '').slice(0, 4) || hariIniWIB().slice(0, 4);
  const urut = await db.naikkan('nomor:' + th);
  return 'UMP/' + th + '/' + String(urut).padStart(4, '0');
}

/* Membuat atau memperbarui pengajuan.
   sumber 'pengajuan': isian formulir F-08 A/B/C/D; nominal = jumlah formulir terpilih.
   sumber 'uangmuka' : memilih baris UangMuka yang sudah tercatat; opsi.uangMuka berisi
   salinannya yang sudah divalidasi pemanggil (engine). */
async function simpanPengajuan(kantor, data, opsi) {
  data = (data && typeof data === 'object') ? data : {};
  opsi = opsi || {};
  const hariIni = opsi.hariIni || hariIniWIB();
  const lama = data.id ? await ambil(data.id) : null;
  if (data.id && !lama) throw new Error('Pengajuan UMP tidak ditemukan.');
  if (lama && String(lama.kantor || '') !== String(kantor.nama || '')) throw new Error('Pengajuan ini milik kantor lain.');
  if (lama && lama.status === 'diverifikasi') throw new Error('Pengajuan yang sudah diverifikasi tidak bisa diubah.');

  const waktu = new Date().toISOString();
  let sumber = lama ? lama.sumber : (data.sumber === 'uangmuka' ? 'uangmuka' : 'pengajuan');
  let formulir = lama ? lama.formulir : null;
  let uangMuka = lama ? lama.uangMuka : null;
  let uangMukaId = lama ? lama.uangMukaId : '';
  let nominalDiajukan = lama ? Number(lama.nominalDiajukan) || 0 : 0;
  let totalForm = lama ? lama.totalForm : { a: 0, b: 0, c: 0, d: 0 };
  let tanggal = lama ? lama.tanggal : (sahTanggal(data.tanggal) || hariIni);
  let pemohon = lama ? lama.pemohon : teks(data.pemohon, 60);
  let rincian = lama ? (lama.rincian || []) : [];

  if (!lama && sumber === 'uangmuka') {
    const um = opsi.uangMuka;
    if (!um) throw new Error('Uang muka yang dipilih tidak ditemukan.');
    const semuaDok = await semua();
    if (semuaDok.some((r) => String(r.uangMukaId || '') === String(um.id))) {
      throw new Error('Uang muka ini sudah dipakai untuk pengajuan LPJ.');
    }
    uangMukaId = String(um.id);
    uangMuka = {
      id: String(um.id), tanggal: String(um.tanggal || '').slice(0, 10), dana: String(um.dana || ''),
      layanan: String(um.layanan || ''), nominal: Number(um.nominal) || 0,
      keterangan: String(um.keterangan || ''), akun: String(um.akun || ''), section: String(um.section || ''),
    };
    nominalDiajukan = Number(um.nominal) || 0;
    if (!(nominalDiajukan > 0)) throw new Error('Nominal uang muka yang dipilih kosong.');
    if (sahTanggal(data.tanggal)) tanggal = sahTanggal(data.tanggal);
    if (teks(data.pemohon, 60)) pemohon = teks(data.pemohon, 60);
  } else {
    const sumberForm = (lama && lama.sumber === 'uangmuka') ? null : (data.formulir || data);
    if (sumberForm) {
      formulir = bersihkanFormulir(sumberForm, kantor, tanggal);
      if (teks(data.pemohon, 60)) formulir.profil.pemohon = teks(data.pemohon, 60);
      const galat = periksaFormulir(formulir);
      if (galat.length) throw new Error(galat.join(' '));
      totalForm = totalFormulir(formulir);
      nominalDiajukan = totalForm.diajukan;
      if (!(nominalDiajukan > 0)) throw new Error('Total nominal yang diajukan masih kosong.');
      tanggal = formulir.tanggal;
      pemohon = formulir.profil.pemohon;
    }
  }

  if (lama) {
    // Data yang boleh diperbarui pada pengajuan yang belum diverifikasi.
    if (sumber === 'pengajuan' && !formulir) throw new Error('Formulir pengajuan belum diisi.');
    const rec = Object.assign({}, lama, {
      tanggal: tanggal, pemohon: pemohon, formulir: formulir, uangMuka: uangMuka, uangMukaId: uangMukaId,
      nominalDiajukan: nominalDiajukan, totalForm: totalForm, diubah: waktu,
    });
    rec.totalRincian = (rec.rincian || []).reduce((a, r) => a + (Number(r.nominal) || 0), 0);
    rec.sisa = Math.max(0, Number(rec.nominalDiajukan) - rec.totalRincian);
    return simpanRecord(rec);
  }

  const tahun = Number(tanggal.slice(0, 4)) || Number(hariIni.slice(0, 4));
  const id = PREFIX_ID_PENGAJUAN + Date.now().toString(36) + '_' + acak(3);
  const rec = {
    id: id,
    nomor: await nomorBaru(tahun),
    tahun: tahun,
    kantor: String(kantor.nama || ''),
    tipe: kantor.tipe === 'ULL' ? 'ULL' : 'KLL',
    layananId: String(kantor.layananId || ''),
    tanggal: tanggal,
    pemohon: pemohon,
    sumber: sumber,
    uangMukaId: uangMukaId,
    uangMuka: uangMuka,
    formulir: formulir,
    totalForm: totalForm,
    nominalDiajukan: nominalDiajukan,
    rincian: rincian,
    totalRincian: 0,
    sisa: nominalDiajukan,
    status: 'draf',
    dibuat: waktu,
    diubah: waktu,
    dikirim: null,
    diverifikasi: null,
    diverifikasiOleh: '',
    verifikasi: null,
  };
  return simpanRecord(rec);
}

function metadataBerkas(meta) {
  return {
    id: meta.id, nama: meta.nama, mime: meta.mime, ukuran: meta.ukuran,
    simpan: meta.simpan, driveId: meta.driveId || '', url: meta.url || '', diunggah: meta.diunggah || '',
  };
}

async function bacaDaftarBerkas(daftar, kantorNama, labelBaris) {
  if (!Array.isArray(daftar)) return [];
  if (daftar.length > MAKS_BERKAS_PER_BARIS) throw new Error(labelBaris + ': lampiran terlalu banyak (maksimal ' + MAKS_BERKAS_PER_BARIS + ').');
  const dipakai = new Set();
  const out = [];
  for (const item of daftar) {
    const id = String(item && typeof item === 'object' ? (item.id || '') : item || '').trim();
    if (!id || dipakai.has(id)) continue;
    const meta = await ambilBerkasMeta(id);
    if (!meta || String(meta.kantor || '') !== String(kantorNama || '')) {
      throw new Error(labelBaris + ': berkas lampiran tidak ditemukan atau bukan milik kantor ini.');
    }
    dipakai.add(id);
    out.push(metadataBerkas(meta));
  }
  return out;
}

async function bersihkanRincian(daftar, kantorNama) {
  if (!Array.isArray(daftar)) throw new Error('Rincian LPJ tidak bisa dibaca.');
  if (daftar.length > MAKS_RINCIAN) throw new Error('Rincian LPJ terlalu banyak (maksimal ' + MAKS_RINCIAN + ' baris).');
  const out = [];
  for (let i = 0; i < daftar.length; i++) {
    const r = (daftar[i] && typeof daftar[i] === 'object') ? daftar[i] : {};
    const no = i + 1;
    const label = 'Rincian ke-' + no;
    const tanggal = sahTanggal(r.tanggal);
    if (!tanggal) throw new Error(label + ': tanggal belum diisi atau tidak sah.');
    const uraian = teks(r.uraian, 300);
    if (!uraian) throw new Error(label + ': uraian belum diisi.');
    const nominal = angka(r.nominal);
    if (!(nominal > 0)) throw new Error(label + ': nominal harus lebih dari 0.');
    const dana = String(r.dana || '').trim().toLowerCase();
    if (!DANA[dana]) throw new Error(label + ': pilih sumber dana (Zakat, Infak Umum, Infak Terikat, atau Amil).');
    let pilar = teks(r.pilar, 40);
    if (DANA[dana].wajibPilar) {
      if (PILAR.indexOf(pilar) < 0) throw new Error(label + ': pilih pilar untuk Infak Terikat.');
    } else {
      pilar = '';
    }
    const id = /^r_[A-Za-z0-9_]{3,40}$/.test(String(r.id || '')) ? String(r.id) : ('r_' + Date.now().toString(36) + '_' + acak(3));
    const nota = await bacaDaftarBerkas(r.nota, kantorNama, label + ' (nota/kwitansi)');
    const foto = await bacaDaftarBerkas(r.foto, kantorNama, label + ' (foto kegiatan)');
    out.push({ id: id, tanggal: tanggal, uraian: uraian, nominal: nominal, dana: dana, pilar: pilar, nota: nota, foto: foto });
  }
  return out;
}

/* Menyimpan rincian LPJ. kirim=true memeriksa kelengkapan lalu mengubah status
   menjadi 'dikirim'. Sebelum kirim, total boleh kurang dari nominal diajukan
   (sisa ditampilkan), tetapi tidak boleh melebihi. */
async function simpanLpj(kantor, id, data) {
  data = (data && typeof data === 'object') ? data : {};
  const rec = await ambil(id);
  if (!rec) throw new Error('Pengajuan UMP tidak ditemukan.');
  if (String(rec.kantor || '') !== String(kantor.nama || '')) throw new Error('Pengajuan ini milik kantor lain.');
  if (rec.status === 'diverifikasi') throw new Error('LPJ ini sudah diverifikasi dan tidak bisa diubah.');
  const rincian = await bersihkanRincian(data.rincian, kantor.nama);
  const total = rincian.reduce((a, r) => a + (Number(r.nominal) || 0), 0);
  const nominal = Number(rec.nominalDiajukan) || 0;
  if (total > nominal) {
    throw new Error('Total rincian (Rp ' + total.toLocaleString('id-ID') + ') melebihi nominal yang diajukan (Rp ' + nominal.toLocaleString('id-ID') + ').');
  }
  const kirim = data.kirim === true;
  if (kirim) {
    if (!rincian.length) throw new Error('Belum ada rincian penggunaan yang diisi.');
    for (let i = 0; i < rincian.length; i++) {
      if (!(rincian[i].nota || []).length) throw new Error('Rincian ke-' + (i + 1) + ': nota/kwitansi wajib dilampirkan.');
    }
    if (teks(data.pemohon, 60)) rec.pemohon = teks(data.pemohon, 60);
    if (!rec.pemohon) throw new Error('Nama pemohon belum diisi.');
  } else if (teks(data.pemohon, 60)) {
    rec.pemohon = teks(data.pemohon, 60);
  }
  rec.rincian = rincian;
  rec.totalRincian = total;
  rec.sisa = Math.max(0, nominal - total);
  rec.diubah = new Date().toISOString();
  if (kirim) {
    rec.status = 'dikirim';
    if (!rec.dikirim) rec.dikirim = rec.diubah;
  }
  return simpanRecord(rec);
}

/* Satu baris rincian LPJ menjadi calon baris Pentasyarufan. Pemanggil (engine)
   menambahkan id, noBukti, petugas, dan dibuat. */
function barisPentasyarufan(rec, r) {
  const peta = DANA[r.dana];
  const program = peta.wajibPilar ? (peta.program + ' - ' + r.pilar) : peta.program;
  return {
    tanggal: r.tanggal,
    ashnaf: peta.ashnaf,
    program: program,
    sumberDana: peta.sumberDana,
    namaPenerima: String(rec.kantor || ''),
    nik: '', telepon: '', alamat: '',
    jumlah: Number(r.nominal) || 0,
    bentukBantuan: 'Transfer',
    metode: 'Transfer Bank',
    statusSalur: 'Tersalur',
    keterangan: r.uraian,
    fundraising: 'Lazismu Daerah Bantul',
    rekeningId: '',
    bank: peta.bank,
    section: peta.section,
  };
}

function ringkas(rec) {
  if (!rec) return null;
  return {
    id: rec.id, nomor: rec.nomor, tahun: rec.tahun, kantor: rec.kantor, tipe: rec.tipe,
    tanggal: rec.tanggal, pemohon: rec.pemohon, sumber: rec.sumber, uangMukaId: rec.uangMukaId || '',
    nominalDiajukan: Number(rec.nominalDiajukan) || 0,
    totalRincian: Number(rec.totalRincian) || 0,
    sisa: Number(rec.sisa) || 0,
    status: rec.status, jumlahRincian: (rec.rincian || []).length,
    dikirim: rec.dikirim || null, diverifikasi: rec.diverifikasi || null,
    diverifikasiOleh: rec.diverifikasiOleh || '',
    dibuat: rec.dibuat, diubah: rec.diubah,
  };
}

module.exports = {
  PILAR, BIAYA, ASNAF_ZAKAT, DANA, DAFTAR_DANA, STATUS, MAKS_RP, MAKS_BERKAS, MIME_BOLEH,
  teks, angka, sahTanggal, sahTtd, hariIniWIB,
  bersihkanFormulir, totalFormulir, periksaFormulir,
  simpanBerkas, ambilBerkasMeta, ambilBerkas,
  ambil, semua, daftarKantor, simpanRecord, simpanPengajuan, simpanLpj, barisPentasyarufan, ringkas,
};
