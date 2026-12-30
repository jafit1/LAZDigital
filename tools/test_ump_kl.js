/* Uji modul Pengajuan UMP + LPJ KLL/ULL.
 *
 * Menjaga:
 *  - Aturan formulir F-08 server (lib/ump/ump.js sama dengan LZUmp), total hanya
 *    formulir yang dipilih, dan pemeriksaan wajib (pemohon, rekening manual,
 *    ttd digital, jumlah tiap formulir).
 *  - Akses publik memakai kode akses KL (kodeAksesKL): kode salah ditolak, satu
 *    kantor tidak bisa melihat atau mengubah pengajuan/berkas kantor lain.
 *  - Sumber nominal dua-duanya: pengajuan baru F-08 A/B/C/D (boleh campur dana)
 *    dan baris UangMuka yang sudah tercatat. Satu UangMuka hanya untuk satu LPJ.
 *  - Rincian LPJ: tanggal, uraian, nominal, 4 sumber dana (Zakat, Infak Umum,
 *    Infak Terikat + pilar, Amil), nota/kwitansi wajib dan boleh lebih dari
 *    satu berkas per baris, foto kegiatan opsional. Total boleh kurang (sisa
 *    terlihat) tetapi tidak boleh melebihi nominal diajukan.
 *  - Status draf -> dikirim -> diverifikasi (tanpa penolakan). Setelah admin
 *    verifikasi, tiap baris rincian menjadi satu baris Pentasyarufan seksi
 *    UMP LPJ ZAKAT/INFAK/AMIL sesuai dana dan pilarnya.
 *  - Setelan "tampilkan data lama" menyembunyikan/menampilkan UangMuka dan LPJ 2026.
 *  - PDF LPJ (lz-lpj.js) memuat identitas, rincian, total, sisa, lampiran nota
 *    dan foto, serta nomor halaman.
 *  - Halaman /saldo-kl.html memuat tab UMP & LPJ dan skrip pendukungnya.
 *
 *   node tools/test_ump_kl.js */
'use strict';
const fs = require('fs'), path = require('path'), os = require('os');

if (!process.env.LAZ_DATA_LOKAL) process.env.LAZ_DATA_LOKAL = fs.mkdtempSync(path.join(os.tmpdir(), 'uji-ump-kl-'));
fs.rmSync(process.env.LAZ_DATA_LOKAL, { recursive: true, force: true });

const AKAR = path.join(__dirname, '..');
const engine = require(path.join(AKAR, 'api', '_engine.js'));
const skema = require(path.join(AKAR, 'lib', 'laz-skema.js'));
const umpLib = require(path.join(AKAR, 'lib', 'ump', 'ump.js'));

global.window = {};
require(path.join(AKAR, 'src', 'public', 'js', 'lz-ump.js'));
require(path.join(AKAR, 'src', 'public', 'js', 'lz-lpj.js'));
const LZUmp = global.window.LZUmp;
const UmpLPJ = global.window.UmpLPJ;

let lulus = 0, gagal = 0;
function cek(nama, syarat, info) {
  if (syarat) lulus++;
  else { gagal++; console.log('GAGAL:', nama, info === undefined ? '' : JSON.stringify(info).slice(0, 400)); }
}

const SANDI = 'Admin12345';
const HARI_INI_WIB = new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10);
const KODE_A = 'KL-PUNDONG1';
const KODE_B = 'KL-MASJID01';
const JPG = 'data:image/jpeg;base64,' + Buffer.from([0xFF, 0xD8, 0xFF, 0xE0, 0x00, 0x10, 0x4A, 0x46, 0x49, 0x46, 0x00, 0x01, 0xFF, 0xD9]).toString('base64');
const PDF = 'data:application/pdf;base64,' + Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF').toString('base64');

let DB = null, T = '';
async function rpc(fn, args) { const o = await engine.runRPC(DB, fn, args, {}); DB = o.db; return o.result; }
async function salah(fn, args) { try { await rpc(fn, args); return ''; } catch (e) { return e.message || String(e); } }
function tambah(nama, o) { const t = DB.sheets[nama], h = t[0]; t.push(h.map((k) => (o[k] === undefined ? '' : o[k]))); }
function setSetting(k, v) {
  const sh = DB.sheets.Settings, h = sh[0], iK = h.indexOf('key'), iV = h.indexOf('value');
  for (let i = 1; i < sh.length; i++) if (sh[i][iK] === k) { sh[i][iV] = v; return; }
  sh.push(h.map((x) => (x === 'key' ? k : x === 'value' ? v : '')));
}
function formulirContoh(ubah) {
  const s = LZUmp.baru('2027-01-05');
  Object.assign(s.profil, { kll: 'Pundong', tipe: 'KLL', pemohon: 'Budi Uji' });
  Object.assign(s, ubah || {});
  return s;
}
function kanvas(w, h) {
  const k = { width: w, height: h, teks: [], gambar: [], tf: [] };
  let px = 10;
  const c = {
    set font(f) { this._f = f; px = Number((/([\d.]+)px/.exec(f) || [0, 10])[1]); }, get font() { return this._f; },
    measureText: (t) => ({ width: String(t).length * px * 0.52 }),
    fillText: (t, x, y) => k.teks.push({ t, x, y, f: c._f }), drawImage: (...a) => k.gambar.push(a),
    setTransform: (...a) => k.tf.push(a), fillRect() {}, strokeRect() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {}, fill() {}
  };
  k.getContext = () => c;
  return k;
}
const teksK = (k) => k.teks.map((x) => x.t).join(' ').replace(/\s+/g, ' ');

(async () => {
  // ================================================================ A. ATURAN FORMULIR
  console.log('\n=== A. ATURAN FORMULIR DAN SUMBER DANA ===');
  cek('empat sumber dana: zakat, infak_umum, infak_terikat, amil', umpLib.DAFTAR_DANA.join(',') === 'zakat,infak_umum,infak_terikat,amil');
  cek('delapan pilar sama dengan formulir F-08', JSON.stringify(umpLib.PILAR) === JSON.stringify(LZUmp.PILAR));
  cek('label dana Infak Terikat menyertakan pilar', UmpLPJ.labelDana({ dana: 'infak_terikat', pilar: 'Pendidikan' }) === 'Infak Terikat - Pendidikan');
  cek('label dana Infak Umum tanpa pilar', UmpLPJ.labelDana({ dana: 'infak_umum' }) === 'Infak Umum');

  {
    const f = umpLib.bersihkanFormulir(formulirContoh({ form: { a: true, b: false, c: false, d: true },
      a: [{ jumlah: 300000, pilar: 'Qurban' }, {}, {}, {}, {}, {}, {}],
      d: [{ jumlah: 700000, rincian: 'ATK' }, {}, {}, {}, {}, {}, {}, {}, {}] }), { nama: 'KLL Pundong', tipe: 'KLL' });
    const t = umpLib.totalFormulir(f);
    cek('total formulir: A 300.000 + D 700.000 = 1.000.000', t.a === 300000 && t.d === 700000 && t.diajukan === 1000000, t);
    cek('kantor di formulir diisi server dari kode akses', f.profil.kll === 'Pundong' && f.profil.tipe === 'KLL');
    cek('formulir lengkap: tidak ada galat', umpLib.periksaFormulir(f).length === 0, umpLib.periksaFormulir(f));
  }
  {
    const kosong = umpLib.bersihkanFormulir({ profil: { pemohon: '' }, tanggal: '2027-01-05' }, { nama: 'KLL Pundong', tipe: 'KLL' });
    cek('tanpa formulir ditolak', umpLib.periksaFormulir(kosong).some((x) => /minimal satu formulir/i.test(x)));
    const tanpaPemohon = umpLib.bersihkanFormulir(formulirContoh({ profil: { pemohon: '', rek: 'va', kll: '', tipe: 'KLL' }, form: { a: true }, a: [{ jumlah: 1 }] }), { nama: 'KLL Pundong', tipe: 'KLL' });
    cek('tanpa pemohon ditolak', umpLib.periksaFormulir(tanpaPemohon).some((x) => /pemohon/i.test(x)));
    const aKosong = umpLib.bersihkanFormulir(formulirContoh({ form: { a: true }, a: [{ jumlah: 0 }] }), { nama: 'KLL Pundong', tipe: 'KLL' });
    cek('F-08-A dipilih tanpa jumlah ditolak', umpLib.periksaFormulir(aKosong).some((x) => /F-08-A/.test(x)));
    const manual = umpLib.bersihkanFormulir(formulirContoh({ profil: { pemohon: 'Budi', rek: 'manual', bank: '', rekening: '', atasNama: '', kll: '', tipe: 'KLL' }, form: { d: true }, d: [{ jumlah: 1000 }] }), { nama: 'KLL Pundong', tipe: 'KLL' });
    const gm = umpLib.periksaFormulir(manual);
    cek('rekening manual kosong: bank, nomor, atas nama ditolak', gm.some((x) => /bank/i.test(x)) && gm.some((x) => /Nomor rekening/i.test(x)) && gm.some((x) => /pemilik rekening/i.test(x)), gm);
    const digital = umpLib.bersihkanFormulir(formulirContoh({ form: { d: true }, d: [{ jumlah: 1000 }], ttd: { jenis: 'digital', gambar: 'javascript:1' } }), { nama: 'KLL Pundong', tipe: 'KLL' });
    cek('ttd digital tanpa gambar sah ditolak', umpLib.periksaFormulir(digital).some((x) => /Tanda tangan digital/i.test(x)));
  }

  // ================================================================ B. ENGINE / RPC
  console.log('\n=== B. PENGAJUAN, LPJ, VERIFIKASI, AKSES ===');
  {
    const s = {}; for (const n of skema.NAMA_TABEL) s[n] = [];
    process.env.SETUP_ADMIN_PASSWORD = SANDI;
    DB = (await engine.runRPC({ sheets: s, props: {} }, 'setup', [], {})).db;
    T = (await rpc('login', ['superadmin', SANDI])).token;
    await rpc('apiSaveLayanan', [T, { tipe: 'KLL', nama: 'Pundong', aktif: 'true' }]);
    await rpc('apiSaveLayanan', [T, { tipe: 'ULL', nama: 'Masjid Contoh', aktif: 'true' }]);
    setSetting('kodeAksesKL', JSON.stringify({
      'KLL Pundong': { kode: KODE_A, nama: 'KLL Pundong', tipe: 'KLL', aktif: true },
      'ULL Masjid Contoh': { kode: KODE_B, nama: 'ULL Masjid Contoh', tipe: 'ULL', aktif: true }
    }));
    tambah('UangMuka', { id: 'um2026', tanggal: '2026-01-10', jenis: 'keluar', dana: 'Infak', layanan: 'KLL Pundong', akun: 'Kas', nominal: 5000000, keterangan: 'UMP lama 2026', section: 'UMP INFAK', petugas: 'Admin' });
    tambah('UangMuka', { id: 'um2027', tanggal: '2027-01-02', jenis: 'keluar', dana: 'Zakat', layanan: 'KLL Pundong', akun: 'Bank', nominal: 3000000, keterangan: 'UMP 2027', section: 'UMP ZAKAT', petugas: 'Admin' });
    tambah('Pentasyarufan', { id: 'lpj2026', noBukti: 'BPT/202601/9001', tanggal: '2026-01-15', ashnaf: 'Fi Sabilillah', program: 'Penyaluran Infak - Sosial', sumberDana: 'Infak', namaPenerima: 'KLL Pundong', jumlah: 1000000, metode: 'Transfer Bank', statusSalur: 'Tersalur', keterangan: 'LPJ lama 2026', fundraising: 'Lazismu Daerah Bantul', bank: 'UMP Infak Sedekah', section: 'UMP LPJ INFAK', petugas: 'Admin' });
    tambah('Pentasyarufan', { id: 'lpj2026b', noBukti: 'BPT/202612/9002', tanggal: '2026-12-21', ashnaf: 'Amil', program: 'Biaya Operasional KL', sumberDana: 'Amil', namaPenerima: 'ULL Masjid Contoh', jumlah: 200000, metode: 'Transfer Bank', statusSalur: 'Tersalur', keterangan: 'LPJ lama kantor B', fundraising: 'Lazismu Daerah Bantul', bank: 'UMP Amil', section: 'UMP LPJ AMIL', petugas: 'Admin' });
  }
  cek('kode akses salah ditolak', /Kode akses tidak valid/i.test(await salah('apiUmpKLHalaman', ['KL-SALAH99'])));
  {
    const hal = await rpc('apiUmpKLHalaman', [KODE_A]);
    cek('halaman KL: kantor dikenali dari kode akses', hal.kantor.nama === 'KLL Pundong' && hal.kantor.tipe === 'KLL');
    cek('halaman KL: UangMuka 2027 tampil, 2026 tersembunyi karena setelan mati', hal.uangMuka.length === 1 && hal.uangMuka[0].id === 'um2027' && hal.uangMukaLama.length === 0 && hal.lpjLama.length === 0, { um: hal.uangMuka.length, uml: hal.uangMukaLama.length, lpj: hal.lpjLama.length });
    cek('halaman KL: master 8 pilar dan 4 dana dikirim', hal.pilar.length === 8 && hal.dana.length === 4);
  }

  // B.1 Pengajuan baru F-08 (campur A + D)
  let idA = '';
  {
    const f = formulirContoh({ tanggal: '2027-01-05', form: { a: true, b: false, c: false, d: true },
      a: [{ jumlah: 300000, pilar: 'Qurban' }, {}, {}, {}, {}, {}, {}],
      d: [{ jumlah: 700000, rincian: 'ATK' }, {}, {}, {}, {}, {}, {}, {}, {}] });
    const rec = await rpc('apiUmpKLPengajuanSimpan', [KODE_A, { sumber: 'pengajuan', pemohon: 'Budi Uji', formulir: f }]);
    idA = rec.id;
    cek('pengajuan baru: nomor UMP/2027/0001, status draf', /^UMP\/2027\/\d{4}$/.test(rec.nomor) && rec.status === 'draf', { nomor: rec.nomor, status: rec.status });
    cek('pengajuan baru: nominal = A + D = 1.000.000', rec.nominalDiajukan === 1000000, rec.nominalDiajukan);
    cek('pengajuan baru: kantor & tipe dari kode akses', rec.kantor === 'KLL Pundong' && rec.tipe === 'KLL');
    cek('pengajuan baru: totalForm tersimpan', rec.totalForm.a === 300000 && rec.totalForm.d === 700000, rec.totalForm);
  }

  // B.2 Pengajuan dari UangMuka yang sudah ada + tolak ganda + tolak 2026 saat setelan mati
  {
    const msg26 = await salah('apiUmpKLPengajuanSimpan', [KODE_A, { sumber: 'uangmuka', uangMukaId: 'um2026', tanggal: '2027-01-06' }]);
    cek('UangMuka 2026 ditolak saat setelan data lama mati', /disembunyikan/i.test(msg26), msg26);
  }
  let idB = '';
  {
    const rec = await rpc('apiUmpKLPengajuanSimpan', [KODE_A, { sumber: 'uangmuka', uangMukaId: 'um2027', tanggal: '2027-01-06' }]);
    idB = rec.id;
    cek('pengajuan dari UangMuka: nominal ikut baris (3.000.000), sumber uangmuka', rec.nominalDiajukan === 3000000 && rec.sumber === 'uangmuka' && rec.uangMukaId === 'um2027');
    const msgUlang = await salah('apiUmpKLPengajuanSimpan', [KODE_A, { sumber: 'uangmuka', uangMukaId: 'um2027', tanggal: '2027-01-06' }]);
    cek('satu baris UangMuka tidak bisa dibuatkan dua LPJ', /sudah dipakai/i.test(msgUlang), msgUlang);
    const hal = await rpc('apiUmpKLHalaman', [KODE_A]);
    cek('halaman KL menandai UangMuka sudah terpakai', hal.uangMuka.find((x) => x.id === 'um2027').terpakai === true);
  }
  {
    // kantor lain tidak bisa melihat atau mengubah pengajuan kantor A
    const halB = await rpc('apiUmpKLHalaman', [KODE_B]);
    cek('kantor lain tidak melihat pengajuan kantor A', halB.pengajuan.length === 0, halB.pengajuan.length);
    const msg = await salah('apiUmpKLLpjSimpan', [KODE_B, idA, { rincian: [] }]);
    cek('kantor lain tidak bisa mengubah LPJ kantor A', /milik kantor lain/i.test(msg), msg);
  }

  // B.3 Unggah berkas: gambar & PDF, tolak format/isi palsu, isolasi kantor
  let bk1 = '', bk2 = '', bkPdf = '', bkFoto = '';
  {
    bk1 = await rpc('apiUmpKLBerkasUnggah', [KODE_A, { nama: 'nota-atk.jpg', mime: 'image/jpeg', isi: JPG }]);
    bk2 = await rpc('apiUmpKLBerkasUnggah', [KODE_A, { nama: 'nota-atk-2.jpg', mime: 'image/jpeg', isi: JPG }]);
    bkPdf = await rpc('apiUmpKLBerkasUnggah', [KODE_A, { nama: 'nota-pdf.pdf', mime: 'application/pdf', isi: PDF }]);
    bkFoto = await rpc('apiUmpKLBerkasUnggah', [KODE_A, { nama: 'foto-kegiatan.jpg', mime: 'image/jpeg', isi: JPG }]);
    cek('unggah gambar berhasil: metadata tanpa isi', /^bk_/.test(bk1.id) && bk1.nama === 'nota-atk.jpg' && bk1.mime === 'image/jpeg' && bk1.isi === undefined);
    cek('unggah PDF berhasil', /^bk_/.test(bkPdf.id) && bkPdf.mime === 'application/pdf');
    const msgMime = await salah('apiUmpKLBerkasUnggah', [KODE_A, { nama: 'a.txt', mime: 'text/plain', isi: 'aGVsbG8=' }]);
    cek('format selain gambar/PDF ditolak', /tidak didukung/i.test(msgMime), msgMime);
    const msgIsi = await salah('apiUmpKLBerkasUnggah', [KODE_A, { nama: 'palsu.jpg', mime: 'image/jpeg', isi: Buffer.from('bukan gambar').toString('base64') }]);
    cek('isi berkas yang tidak cocok dengan format ditolak', /tidak sesuai/i.test(msgIsi), msgIsi);
    const isi = await rpc('apiUmpKLBerkasAmbil', [KODE_A, bk1.id]);
    cek('kantor A bisa mengambil berkasnya sendiri', isi.mime === 'image/jpeg' && isi.isi === JPG.split(',')[1]);
    const msgB = await salah('apiUmpKLBerkasAmbil', [KODE_B, bk1.id]);
    cek('kantor B tidak bisa mengambil berkas kantor A', /tidak ditemukan/i.test(msgB), msgB);
  }

  // B.4 Validasi rincian LPJ
  {
    const msgNota = await salah('apiUmpKLLpjSimpan', [KODE_A, idA, { pemohon: 'Budi Uji', kirim: true, rincian: [{ tanggal: '2027-01-07', uraian: 'Tanpa nota', nominal: 100000, dana: 'infak_umum', nota: [] }] }]);
    cek('kirim LPJ tanpa nota ditolak', /nota\/kwitansi wajib/i.test(msgNota), msgNota);
    const msgLebih = await salah('apiUmpKLLpjSimpan', [KODE_A, idA, { pemohon: 'Budi Uji', kirim: false, rincian: [{ tanggal: '2027-01-07', uraian: 'Kebanyakan', nominal: 1000001, dana: 'infak_umum', nota: [bk1] }] }]);
    cek('total rincian melebihi nominal diajukan ditolak', /melebihi nominal/i.test(msgLebih), msgLebih);
    const msgPilar = await salah('apiUmpKLLpjSimpan', [KODE_A, idA, { pemohon: 'Budi Uji', kirim: false, rincian: [{ tanggal: '2027-01-07', uraian: 'Terikat', nominal: 100000, dana: 'infak_terikat', pilar: '', nota: [bk1] }] }]);
    cek('Infak Terikat tanpa pilar ditolak', /pilih pilar/i.test(msgPilar), msgPilar);
    const msgDana = await salah('apiUmpKLLpjSimpan', [KODE_A, idA, { rincian: [{ tanggal: '2027-01-07', uraian: 'Dana salah', nominal: 100000, dana: 'lainnya', nota: [bk1] }] }]);
    cek('sumber dana di luar 4 pilihan ditolak', /sumber dana/i.test(msgDana), msgDana);
    const msgTgl = await salah('apiUmpKLLpjSimpan', [KODE_A, idA, { rincian: [{ tanggal: '2027-02-30', uraian: 'Tanggal salah', nominal: 100000, dana: 'zakat', nota: [bk1] }] }]);
    cek('tanggal rincian tidak sah ditolak', /tanggal/i.test(msgTgl), msgTgl);
    const msgNom = await salah('apiUmpKLLpjSimpan', [KODE_A, idA, { rincian: [{ tanggal: '2027-01-07', uraian: 'Nol', nominal: 0, dana: 'zakat', nota: [bk1] }] }]);
    cek('nominal rincian 0 ditolak', /nominal/i.test(msgNom), msgNom);
  }

  // B.5 Simpan & kirim LPJ sah (4 dana campur, nota ganda, foto opsional, total kurang)
  {
    const rincian = [
      { id: 'r_zakat', tanggal: HARI_INI_WIB, uraian: 'Santunan fakir', nominal: 100000, dana: 'zakat', nota: [bk1] },
      { id: 'r_umum', tanggal: HARI_INI_WIB, uraian: 'Beli ATK rapat', nominal: 200000, dana: 'infak_umum', nota: [bk1, bk2], foto: [bkFoto] },
      { id: 'r_terikat', tanggal: HARI_INI_WIB, uraian: 'Obat pasien', nominal: 300000, dana: 'infak_terikat', pilar: 'Kesehatan', nota: [bkPdf] },
      { id: 'r_amil', tanggal: HARI_INI_WIB, uraian: 'BBM amil', nominal: 100000, dana: 'amil', nota: [bk1] }
    ];
    const draf = await rpc('apiUmpKLLpjSimpan', [KODE_A, idA, { pemohon: 'Budi Uji', kirim: false, rincian: rincian }]);
    cek('draf LPJ tersimpan: status tetap draf, total 700.000, sisa 300.000', draf.status === 'draf' && draf.totalRincian === 700000 && draf.sisa === 300000, { st: draf.status, t: draf.totalRincian, s: draf.sisa });
    cek('rincian ganda: baris 2 punya 2 nota, baris 3 PDF + pilar, foto tersimpan',
      draf.rincian[1].nota.length === 2 && draf.rincian[1].foto.length === 1 && draf.rincian[2].nota[0].mime === 'application/pdf' && draf.rincian[2].pilar === 'Kesehatan');
    const kirim = await rpc('apiUmpKLLpjSimpan', [KODE_A, idA, { pemohon: 'Budi Uji', kirim: true, rincian: rincian }]);
    cek('kirim LPJ: status dikirim, tanggal kirim terisi', kirim.status === 'dikirim' && !!kirim.dikirim);
  }

  // B.6 Halaman setelah dikirim + admin daftar/detail
  {
    const daftar = await rpc('apiUmpAdminDaftar', [T]);
    cek('admin melihat 2 pengajuan', daftar.daftar.length === 2, daftar.daftar.length);
    const recA = daftar.daftar.find((x) => x.id === idA);
    cek('admin melihat status dikirim, total LPJ 700.000, 4 rincian', recA.status === 'dikirim' && recA.totalRincian === 700000 && recA.rincian.length === 4);
    const detail = await rpc('apiUmpAdminDetail', [T, idA]);
    cek('admin detail memuat formulir & rincian', detail.id === idA && detail.formulir && detail.rincian.length === 4);
    const msgAuth = await salah('apiUmpAdminDaftar', ['token-palsu']);
    cek('admin daftar tanpa sesi sah ditolak', /AUTH/i.test(msgAuth), msgAuth);
  }

  // B.7 Izin admin: pengguna tanpa izin pentasyarufan tidak boleh verifikasi
  {
    await rpc('apiSaveUser', [T, { username: 'staf_uji', nama: 'Staf Uji', password: 'StaffUji123', role: 'staff', permissions: { dashboard: { view: true } } }]);
    const tokStaf = (await rpc('login', ['staf_uji', 'StaffUji123'])).token;
    const msg = await salah('apiUmpAdminVerifikasi', [tokStaf, idA]);
    cek('staf tanpa izin pentasyarufan tidak bisa memverifikasi', /IZIN/.test(msg), msg);
    const msgSetel = await salah('apiUmpAdminSetelan', [tokStaf, { tampilkanLama: true }]);
    cek('staf tanpa izin Pengaturan tidak bisa mengubah setelan data lama', /IZIN/.test(msgSetel), msgSetel);
  }

  // B.8 Admin verifikasi: tiap rincian jadi 1 baris Pentasyarufan UMP LPJ
  {
    const halSebelum = await rpc('apiUmpKLHalaman', [KODE_A]);
    const rk0 = halSebelum.ringkasan;
    const saldo0 = (await rpc('apiSaldoKLPublik', [KODE_A, ''])).total;
    cek('ringkasan KL: saldoAkhir sama dengan apiSaldoKLPublik', Math.abs(Number(rk0.saldoAkhir) - Number(saldo0)) < 0.01, { rk0, saldo0 });
    cek('ringkasan KL: belumLpj = umpKeluar - sudahLpj - umpKembali', Math.abs((rk0.umpKeluar - rk0.sudahLpj - rk0.umpKembali) - rk0.belumLpj) < 0.01, rk0);
    cek('ringkasan KL: tahun mengikuti hari ini', rk0.tahun === HARI_INI_WIB.slice(0, 4), rk0.tahun);

    const sebelum = DB.sheets.Pentasyarufan.length;
    const ver = await rpc('apiUmpAdminVerifikasi', [T, idA]);
    const tambahRows = DB.sheets.Pentasyarufan.slice(sebelum).map((b) => {
      const h = DB.sheets.Pentasyarufan[0], o = {}; h.forEach((k, i) => { o[k] = b[i]; }); return o;
    });
    cek('verifikasi: status diverifikasi, 4 baris Pentasyarufan ditulis', ver.status === 'diverifikasi' && tambahRows.length === 4 && ver.verifikasi.baris.length === 4, { st: ver.status, n: tambahRows.length });
    const bySection = {};
    tambahRows.forEach((r) => { bySection[r.section] = (bySection[r.section] || 0) + 1; });
    cek('section mengikuti dana: 1 ZAKAT, 2 INFAK, 1 AMIL', bySection['UMP LPJ ZAKAT'] === 1 && bySection['UMP LPJ INFAK'] === 2 && bySection['UMP LPJ AMIL'] === 1, bySection);
    const terikat = tambahRows.find((r) => r.program === 'Penyaluran Infak Terikat - Kesehatan');
    cek('Infak Terikat: program memuat pilar Kesehatan, sumberDana Infak, nama kantor KLL Pundong',
      !!terikat && terikat.sumberDana === 'Infak' && terikat.namaPenerima === 'KLL Pundong' && Number(terikat.jumlah) === 300000, terikat);
    cek('semua baris LPJ memakai nama penerima kantor, noBukti unik, status Tersalur',
      tambahRows.every((r) => r.namaPenerima === 'KLL Pundong' && /^BPT\//.test(r.noBukti) && r.statusSalur === 'Tersalur')
      && new Set(tambahRows.map((r) => r.noBukti)).size === 4, tambahRows.map((r) => r.noBukti));
    cek('verifikasi menyimpan daftar baris Pentasyarufan (id & noBukti) di record', ver.verifikasi.baris.every((b) => b.id && b.noBukti && b.jumlah > 0));

    const msgUlang = await salah('apiUmpAdminVerifikasi', [T, idA]);
    cek('verifikasi kedua ditolak (tidak dobel tulis Pentasyarufan)', /sudah diverifikasi/i.test(msgUlang), msgUlang);
    const msgEdit = await salah('apiUmpKLLpjSimpan', [KODE_A, idA, { rincian: [] }]);
    cek('LPJ yang sudah diverifikasi tidak bisa diubah KL', /sudah diverifikasi/i.test(msgEdit), msgEdit);

    const rinci = await rpc('apiSaldoKLRincian', [KODE_A, HARI_INI_WIB.slice(0, 7)]);
    cek('Saldo KL tab setoran melihat 4 baris LPJ Rp700.000 dari web', (rinci.lpj || []).length === 4 && rinci.ringkas.lpj === 700000, { n: (rinci.lpj || []).length, lpj: rinci.ringkas.lpj });

    const halSesudah = await rpc('apiUmpKLHalaman', [KODE_A]);
    const rk1 = halSesudah.ringkasan;
    cek('ringkasan KL membaca LPJ baru: sudahLpj naik 700.000, belumLpj turun 700.000, UMP tetap',
      (rk1.sudahLpj - rk0.sudahLpj) === 700000 && (rk0.belumLpj - rk1.belumLpj) === 700000 && rk1.umpKeluar === rk0.umpKeluar,
      { rk0, rk1 });
  }

  // B.9 Setelan data lama 2026
  {
    const set = await rpc('apiUmpAdminSetelan', [T, { tampilkanLama: true }]);
    cek('admin menyalakan tampilkanLama', set.ok === true && set.tampilkanLama === true);
    const hal = await rpc('apiUmpKLHalaman', [KODE_A]);
    cek('setelan mati->nyala: UangMuka 2026 dan LPJ 2026 tampil', hal.uangMukaLama.length === 1 && hal.uangMukaLama[0].id === 'um2026' && hal.lpjLama.length === 1 && hal.lpjLama[0].id === 'lpj2026', { uml: hal.uangMukaLama.length, lpj: hal.lpjLama.length });
    cek('data lama tidak bocor ke kantor lain (kantor B hanya LPJ-nya)', (await rpc('apiUmpKLHalaman', [KODE_B])).lpjLama.length === 1);
    await rpc('apiUmpAdminSetelan', [T, { tampilkanLama: false }]);
    const hal2 = await rpc('apiUmpKLHalaman', [KODE_A]);
    cek('setelan dimatikan lagi: data 2026 tersembunyi', hal2.uangMukaLama.length === 0 && hal2.lpjLama.length === 0);
  }

  // ================================================================ C. PDF LPJ
  console.log('\n=== C. PDF LPJ (lz-lpj.js) ===');
  {
    const rec = {
      id: 'ump_x', nomor: 'UMP/2027/0001', kantor: 'KLL Pundong', tipe: 'KLL', tanggal: '2027-01-05', pemohon: 'Budi Uji',
      sumber: 'pengajuan', nominalDiajukan: 1000000, totalRincian: 900000, sisa: 100000, status: 'dikirim',
      dikirim: '2027-01-08T01:00:00.000Z',
      formulir: formulirContoh({ form: { d: true }, d: [{ jumlah: 1000000, rincian: 'Kegiatan' }] }),
      rincian: [
        { id: 'r1', tanggal: '2027-01-06', uraian: 'Beli ATK rapat', nominal: 400000, dana: 'infak_umum', pilar: '', nota: [{ id: 'b1', nama: 'nota1.jpg', mime: 'image/jpeg' }], foto: [] },
        { id: 'r2', tanggal: '2027-01-07', uraian: 'Santunan anak yatim', nominal: 500000, dana: 'infak_terikat', pilar: 'Pendidikan',
          nota: [{ id: 'b2', nama: 'nota2.pdf', mime: 'application/pdf' }], foto: [{ id: 'b3', nama: 'foto.jpg', mime: 'image/jpeg' }] }
      ]
    };
    const img = { width: 400, height: 300 };
    const hal = UmpLPJ.buatHalaman(rec, { buatKanvas: kanvas, gambarMap: { b1: img, b2: null, b3: img } });
    const semuaTeks = hal.map(teksK).join(' ');
    cek('halaman 1: kop LPJ-UMP dan judul', /LPJ-UMP/.test(teksK(hal[0])) && /LAPORAN PERTANGGUNGJAWABAN \(LPJ\) UANG MUKA PROGRAM/.test(teksK(hal[0])));
    cek('identitas: nomor, tanggal panjang, pemohon, kantor', /UMP\/2027\/0001/.test(semuaTeks) && /5 Januari 2027/.test(semuaTeks) && /Budi Uji/.test(semuaTeks) && /KLL Pundong/.test(semuaTeks));
    cek('nominal: diajukan 1.000.000, realisasi 900.000, sisa 100.000', /Rp\. 1\.000\.000,00/.test(semuaTeks) && /Rp\. 900\.000,00/.test(semuaTeks) && /Rp\. 100\.000,00/.test(semuaTeks));
    cek('ringkasan F-08 dan rincian 4 dana', /RINGKASAN PENGAJUAN \(F-08\)/.test(semuaTeks) && /Beli ATK rapat/.test(semuaTeks) && /Infak Terikat - Pendidikan/.test(semuaTeks) && /Santunan anak yatim/.test(semuaTeks));
    cek('total & sisa tercetak di tabel rincian', /TOTAL REALISASI LPJ/.test(semuaTeks) && /SISA BELUM DI-LPJ/.test(semuaTeks));
    cek('lampiran nota: gambar nota tertanam, keterangan ringkas tercetak',
      hal.some((k) => k.gambar.length >= 1)
      && semuaTeks.includes('NOTA / KWITANSI - Rincian No. 1')
      && semuaTeks.includes('nota1.jpg'));
    cek('lampiran PDF yang gagal dibaca tetap disebut namanya', /Nota PDF: nota2\.pdf/.test(semuaTeks));
    cek('lampiran foto kegiatan tertanam dengan keterangan', /FOTO KEGIATAN - Rincian No\. 2/.test(semuaTeks) && hal.some((k) => /FOTO KEGIATAN - Rincian No\. 2/.test(teksK(k)) && k.gambar.length >= 1));
    cek('nomor halaman di setiap halaman', hal.every((k, i) => new RegExp('Halaman ' + (i + 1) + ' dari ' + hal.length).test(teksK(k))), hal.length);
    cek('nama berkas PDF aman', UmpLPJ.namaBerkas(rec) === 'LPJ UMP KLL Pundong UMP-2027-0001.pdf', UmpLPJ.namaBerkas(rec));
  }
  {
    // Nota tegak (tinggi >= lebar): 3 nota berjajar ke kanan, baris berikutnya turun,
    // yang tidak muat lanjut ke halaman berikutnya.
    const notaBanyak = [];
    for (let i = 1; i <= 10; i++) notaBanyak.push({ id: 'n' + i, nama: 'nota-' + i + '.png', mime: 'image/png' });
    const rec = {
      nomor: 'UMP/2027/0011', kantor: 'KLL Pundong', tipe: 'KLL', tanggal: '2027-01-05', pemohon: 'Uji',
      sumber: 'uangmuka', nominalDiajukan: 500000, totalRincian: 500000, sisa: 0, status: 'draf',
      rincian: [{ id: 'r1', tanggal: '2027-01-06', uraian: 'Nota banyak', nominal: 500000, dana: 'infak_umum', pilar: '', nota: notaBanyak, foto: [] }]
    };
    const map = {}; notaBanyak.forEach((f) => { map[f.id] = { width: 600, height: 900 }; });
    const hal = UmpLPJ.buatHalaman(rec, { buatKanvas: kanvas, gambarMap: map });
    const lampiran = hal.slice(1);
    const gTegak = lampiran[0] ? lampiran[0].gambar : [];
    cek('10 nota tegak: baris pertama 3 nota berjajar ke kanan',
      gTegak.length >= 3 && Math.abs(gTegak[0][2] - gTegak[1][2]) < 1 && Math.abs(gTegak[1][2] - gTegak[2][2]) < 1, lampiran.map((k) => k.gambar.length));
    cek('baris kedua turun ke bawah baris pertama (3 lalu 3)', gTegak.length >= 6 && gTegak[3][2] > gTegak[0][2] && Math.abs(gTegak[3][2] - gTegak[4][2]) < 1 && Math.abs(gTegak[4][2] - gTegak[5][2]) < 1, gTegak.map((x) => Math.round(x[2])));
    cek('sisa nota lanjut ke halaman lampiran berikutnya, semua 10 tergambar',
      lampiran.length === 2 && lampiran.reduce((a, k) => a + k.gambar.length, 0) === 10, lampiran.map((k) => k.gambar.length));
    cek('keterangan tiap nota menyebut rincian dan urutan berkas', lampiran.some((k) => /NOTA \/ KWITANSI - Rincian No\. 1 \(1\/10\)/.test(teksK(k))) && lampiran.some((k) => /nota-10\.png/.test(teksK(k))));
  }
  {
    // Nota mendatar (lebar > tinggi): 2 kolom per baris, beberapa baris dalam satu halaman.
    const nota = [{ id: 'w1', nama: 'w1.jpg', mime: 'image/jpeg' }, { id: 'w2', nama: 'w2.jpg', mime: 'image/jpeg' }, { id: 'w3', nama: 'w3.jpg', mime: 'image/jpeg' }];
    const rec = {
      nomor: 'UMP/2027/0012', kantor: 'KLL Pundong', tipe: 'KLL', tanggal: '2027-01-05', pemohon: 'Uji',
      sumber: 'uangmuka', nominalDiajukan: 300000, totalRincian: 300000, sisa: 0, status: 'draf',
      rincian: [{ id: 'r1', tanggal: '2027-01-06', uraian: 'Nota mendatar', nominal: 300000, dana: 'infak_umum', pilar: '', nota: nota, foto: [] }]
    };
    const map = {}; nota.forEach((f) => { map[f.id] = { width: 1200, height: 600 }; });
    const hal = UmpLPJ.buatHalaman(rec, { buatKanvas: kanvas, gambarMap: map });
    const lampiran = hal.slice(1);
    const gWide = lampiran[0] ? lampiran[0].gambar : [];
    cek('3 nota mendatar: 2 nota berjajar di baris pertama', lampiran.length === 1 && gWide.length === 3
      && Math.abs(gWide[0][2] - gWide[1][2]) < 1 && gWide[2][2] > gWide[0][2], lampiran.map((k) => k.gambar.length));
    cek('nota ketiga turun ke baris berikutnya di halaman yang sama', lampiran.length === 1, lampiran.length);
  }
  {
    // Rincian banyak: harus terpecah menjadi beberapa halaman, bukan terpotong.
    const rincian = [];
    for (let i = 0; i < 90; i++) rincian.push({ id: 'r' + i, tanggal: '2027-01-07', uraian: 'Pengeluaran uji nomor ' + (i + 1) + ' untuk kegiatan sosial masyarakat', nominal: 1000, dana: 'infak_umum', pilar: '', nota: [], foto: [] });
    const rec = { nomor: 'UMP/2027/0009', kantor: 'KLL Pundong', tipe: 'KLL', tanggal: '2027-01-05', pemohon: 'Uji', sumber: 'uangmuka', nominalDiajukan: 100000, totalRincian: 90000, sisa: 10000, status: 'draf', rincian: rincian };
    const hal = UmpLPJ.buatHalaman(rec, { buatKanvas: kanvas, gambarMap: {} });
    cek('rincian panjang terpecah menjadi beberapa halaman', hal.length >= 3, hal.length);
    cek('semua 90 rincian tercetak (tidak ada yang terpotong)', rincian.every((r) => hal.some((k) => teksK(k).indexOf(r.uraian) >= 0)));
    cek('halaman lanjutan tetap punya kop dan footer', hal.slice(1).every((k) => /LAPORAN PERTANGGUNGJAWABAN \(LPJ\) UANG MUKA PROGRAM/.test(teksK(k)) && /Halaman \d+ dari \d+/.test(teksK(k))));
  }
  {
    // Record yang sudah diverifikasi mencetak nama admin dan tanggal verifikasi.
    const rec = { nomor: 'UMP/2027/0010', kantor: 'ULL Masjid Contoh', tipe: 'ULL', tanggal: '2027-01-05', pemohon: 'Uji', sumber: 'uangmuka', nominalDiajukan: 500000, totalRincian: 500000, sisa: 0,
      status: 'diverifikasi', diverifikasi: '2027-02-01T03:00:00.000Z', diverifikasiOleh: 'Admin Verifikator',
      verifikasi: { oleh: 'Admin Verifikator', baris: [{ noBukti: 'BPT/202702/0001', jumlah: 500000 }] },
      rincian: [{ id: 'r1', tanggal: '2027-01-20', uraian: 'Kegiatan', nominal: 500000, dana: 'zakat', nota: [], foto: [] }] };
    const hal = UmpLPJ.buatHalaman(rec, { buatKanvas: kanvas, gambarMap: {} });
    const t = teksK(hal[0]);
    cek('status diverifikasi dan nama verifikator tercetak', /Diverifikasi/.test(t) && /Admin Verifikator/.test(t) && /1 Februari 2027/.test(t), t.slice(-500));
  }

  // ================================================================ D. HALAMAN & STATIC
  console.log('\n=== D. HALAMAN SALDO-KL DAN ADMIN ===');
  {
    const baca = (n) => fs.readFileSync(path.join(AKAR, 'src', 'public', n), 'utf8');
    const html = baca('saldo-kl.html');
    const umpJs = baca('js/ump-kl.js');
    const lp = baca('js/lz-lpj.js');
    const app = baca('app.js');
    const idx = baca('index.html');
    const vercel = JSON.parse(fs.readFileSync(path.join(AKAR, 'vercel.json'), 'utf8'));
    cek('saldo-kl.html memuat lz-ump.js, lz-pdf.js, lz-lpj.js, ump-kl.js',
      /\/js\/lz-ump\.js/.test(html) && /\/js\/lz-pdf\.js/.test(html) && /\/js\/lz-lpj\.js/.test(html) && /\/js\/ump-kl\.js/.test(html));
    cek('saldo-kl.html punya tab UMP & LPJ', /tabBtn\('ump'/.test(html) && /TAB==='ump'/.test(html));
    cek('saldo-kl.html menyambungkan UmpKL.setKode dan saatDibuka', /UmpKL\.setKode\(kode\)/.test(html) && /UmpKL\.saatDibuka\(\)/.test(html));
    cek('ump-kl.js memanggil fungsi RPC UMP', /apiUmpKLHalaman/.test(umpJs) && /apiUmpKLPengajuanSimpan/.test(umpJs) && /apiUmpKLLpjSimpan/.test(umpJs) && /apiUmpKLBerkasUnggah/.test(umpJs) && /apiUmpKLBerkasAmbil/.test(umpJs));
    cek('ump-kl.js punya 4 sumber dana dan foto opsional serta nota wajib', /infak_terikat/.test(umpJs) && /amil/.test(umpJs) && /Nota \/ Kwitansi/.test(umpJs) && /Foto Kegiatan/.test(umpJs));
    cek('ump-kl.js menerima gambar & PDF', /image\/jpeg,image\/png,image\/webp,application\/pdf/.test(umpJs) && /application\/pdf/.test(umpJs));
    cek('lz-lpj.js memakai LZUmp dan LZPdf', /LZUmp\.pena/.test(lp) && /LZPdf\.buat/.test(lp));
    cek('admin: menu umpkl ada di MENU, view, dan fungsi RPC', /id:'umpkl'/.test(app) && /function viewUmpKL/.test(app) && /apiUmpAdminDaftar/.test(app) && /apiUmpAdminVerifikasi/.test(app) && /apiUmpAdminSetelan/.test(app));
    cek('index.html memuat lz-ump.js dan lz-lpj.js sebelum app.js', idx.indexOf('/js/lz-ump.js') > 0 && idx.indexOf('/js/lz-lpj.js') > idx.indexOf('/js/lz-ump.js') && idx.indexOf('/app.js') > idx.indexOf('/js/lz-lpj.js'));
    cek('vercel.json memetakan /ump-kl ke saldo-kl.html?tab=ump', (vercel.routes || []).some((r) => r.src === '/ump-kl' && r.dest === '/saldo-kl.html?tab=ump'));
  }

  console.log('\n' + lulus + ' lulus, ' + gagal + ' gagal.');
  if (gagal) { console.log('JANGAN dideploy: UMP & LPJ KL/UL belum benar.\n'); process.exit(1); }
  console.log('\ntest_ump_kl.js  ' + lulus + '/' + lulus + '  SEMUA LULUS\n');
})().catch((e) => { console.error('GAGAL TOTAL:', (e && e.stack) || e); process.exit(1); });
