/* Rekonsiliasi Rekap Bulanan dengan berkas jurnal asli.
 *
 * Alat bantu, BUKAN bagian rangkaian uji: berkas jurnal pemilik tidak ikut
 * repositori (ukurannya ratusan KB dan isinya data lembaga). Dipakai saat
 * angka rekap dipertanyakan, misalnya setelah impor beberapa berkas.
 *
 *   node tools/rekon-bulanan.js --backup <folder-cadangan> --jurnal <xlsx> [<xlsx> ...]
 *   node tools/rekon-bulanan.js --jurnal "C:/.../JURNAL Bank ....xlsx"
 *
 * Tanpa --backup, dipakai data/laz-db-local.json (data contoh, bukan data
 * lembaga). Tanpa --jurnal, hanya sisi rekap yang dicetak.
 *
 * Yang dibandingkan (aturan yang sama dengan apiRekapMemanjang):
 *   Penghimpunan  : seluruh baris sheet Penghimpunan
 *   Pentasyarufan : UangMuka berjenis keluar (UMP) + Pentasyarufan TANPA LPJ
 *   Pengembalian UMP mengurangi, karena uangnya kembali.
 *
 * Selisih TIDAK otomatis berarti kode salah. Alat ini mencetak selisih lalu
 * menunjukkan baris mana yang menyebabkannya, supaya penyebabnya bisa
 * diperiksa satu per satu: transaksi ganda, tanggal bergeser sehari, atau
 * berkas jurnal yang memang belum lengkap.
 */
'use strict';
const fs = require('fs');
const path = require('path');
const AKAR = path.join(__dirname, '..');
const engine = require(path.join(AKAR, 'api', '_engine.js'));
const XLSX = require(path.join(AKAR, 'node_modules', 'xlsx'));

const JUDUL = {
  Penghimpunan: ['id','noKwitansi','tanggal','jenisDana','subJenis','pilar','program','namaDonatur','tipeDonatur','layananId','telepon','email','alamat','jumlah','metode','rekeningId','bank','statusBayar','atasNama','keterangan','petugas','dibuat','fundraising','akunKredit'],
  Pentasyarufan: ['id','noBukti','tanggal','ashnaf','program','sumberDana','namaPenerima','nik','telepon','alamat','jumlah','bentukBantuan','metode','statusSalur','petugas','keterangan','dibuat','fundraising','rekeningId','bank','section'],
  UangMuka: ['id','tanggal','jenis','dana','layanan','akun','rekeningId','kasNama','nominal','keterangan','section','petugas','dibuat'],
  Transfer: ['id','tanggal','jenis','dariAkun','dariRekeningId','dariKas','keAkun','keRekeningId','keKas','nominal','keterangan','section','petugas','dibuat'],
  Layanan: ['id','tipe','kode','nama','wilayah','penanggungJawab','telepon','aktif','dibuat'],
  Rekening: ['id','namaBank','nomor','atasNama','fundGroup','aktif','dibuat'],
  Donatur: ['id','nama','kategori','telepon','alamat','email','dibuat'],
  SaldoAwal: ['id','tahun','jenis','akun','rekeningId','kasNama','dana','nominal','keterangan','dibuat','oleh'],
  Settings: ['key','value'],
};

const rp = (n) => 'Rp' + Math.round(Number(n) || 0).toLocaleString('id-ID');

/* Dua tanggal yang sama ditulis dengan cara berbeda oleh dua jalur:
   - cadangan menyimpan "2026-04-27T17:00:00.000Z" untuk transaksi 28 April WIB,
     jadi tanggal WIB = ISO + 7 jam;
   - hasil apiParseImportText menulis tanggal UTC sel (2026-04-27) untuk hari
     yang sama, jadi tanggal WIB = hasil + 1 hari.
   Tanpa penyeragaman ini, SEMUA baris terlihat berselisih satu hari dan
   laporan penuh kebisingan yang menyembunyikan selisih yang sungguhan. */
function tanggalCadangan(t) {
  const d = t instanceof Date ? t : new Date(String(t));
  if (isNaN(d)) return String(t || '').slice(0, 10);
  return new Date(d.getTime() + 7 * 3600 * 1000).toISOString().slice(0, 10);
}
function tanggalJurnal(t) {
  const s = String(t || '').slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s)) return s;
  return new Date(Date.parse(s + 'T00:00:00Z') + 864e5).toISOString().slice(0, 10);
}

function argumen() {
  const a = process.argv.slice(2);
  const hasil = { backup: '', jurnal: [] };
  for (let i = 0; i < a.length; i++) {
    if (a[i] === '--backup') hasil.backup = a[++i] || '';
    else if (a[i] === '--jurnal') { while (a[i + 1] && !a[i + 1].startsWith('--')) hasil.jurnal.push(a[++i]); }
  }
  return hasil;
}

/* Cadangan menyimpan baris sebagai objek; mesin memakai array-of-array
   dengan baris pertama sebagai kepala kolom. */
function barisDariObjek(nama, daftar) {
  if (!daftar.length) return [];
  const h = JUDUL[nama] || Object.keys(daftar[0]);
  const out = [h];
  daftar.forEach((o) => out.push(h.map((k) => (o[k] === undefined || o[k] === null ? '' : o[k]))));
  return out;
}

function muatCadangan(ke) {
  const fail = path.join(ke.berkas, 'Penghimpunan.json');
  if (ke.berkas && fs.existsSync(fail)) {
    const sheets = {};
    Object.keys(JUDUL).forEach((n) => {
      const f = path.join(ke.berkas, n + '.json');
      if (fs.existsSync(f)) sheets[n] = barisDariObjek(n, JSON.parse(fs.readFileSync(f, 'utf8')));
    });
    return sheets;
  }
  const isi = JSON.parse(fs.readFileSync(path.join(AKAR, 'data', 'laz-db-local.json'), 'utf8'));
  return isi.sheets || {};
}

function tsv(rows) {
  return rows.map((r) => r.map((c) => {
    if (c === null || c === undefined) return '';
    if (c instanceof Date) return c.toISOString().slice(0, 10);
    return String(c).replace(/\t/g, ' ');
  }).join('\t')).filter((x) => x.trim() !== '').join('\n');
}

/* Baris yang ada di aplikasi tetapi tidak punya pasangan nominal di jurnal.
   Dicocokkan per nominal saja, sengaja: kalau tanggalnya bergeser sehari,
   baris itu BUKAN transaksi hilang, hanya tanggalnya berbeda. Yang penting
   nominalnya bisa dipasangkan atau tidak. */
function tanpaPasangan(rowsAplikasi, rowsJurnal, nilai, nama) {
  const stok = new Map();
  rowsJurnal.forEach((r) => {
    const k = Math.round(Number(nilai(r)) || 0);
    stok.set(k, (stok.get(k) || 0) + 1);
  });
  const sisa = [];
  rowsAplikasi.forEach((r) => {
    const k = Math.round(Number(nilai(r)) || 0);
    const n = stok.get(k) || 0;
    if (n > 0) stok.set(k, n - 1);
    else sisa.push(r);
  });
  const total = sisa.reduce((s, r) => s + (Number(nilai(r)) || 0), 0);
  console.log('\n' + nama + ': ' + sisa.length + ' baris tanpa pasangan nominal, ' + rp(total));
  sisa.sort((a, b) => (Number(nilai(b)) || 0) - (Number(nilai(a)) || 0)).slice(0, 10).forEach((r) => {
    const jumlah = Math.round(Number(nilai(r)) || 0);
    const kembar = rowsAplikasi.filter((q) => Math.round(Number(nilai(q)) || 0) === jumlah).length;
    const diJurnal = rowsJurnal.filter((q) => Math.round(Number(nilai(q)) || 0) === jumlah).length;
    console.log('   ' + tanggalCadangan(r.tanggal) + '  ' + rp(jumlah).padStart(15) +
      '  aplikasi ' + kembar + ' baris / jurnal ' + diJurnal + ' baris  ' +
      String(r.keterangan || '').slice(0, 46));
  });
  return sisa;
}

async function utama() {
  const opt = argumen();
  const SANDI = 'RekonSementara123!';
  process.env.SETUP_ADMIN_PASSWORD = SANDI;
  let DB = (await engine.runRPC({ sheets: {}, props: {} }, 'setup', [], {})).db;

  /* Tabel dimuat SEBELUM login dan hanya tabel buku besar: cadangan membawa
     Users/Sessions lama. Kalau ikut disalin, akun superadmin uji hilang dan
     semua panggilan berikutnya ditolak "sesi tidak valid". */
  const BOLEH_SALIN = ['Penghimpunan', 'Pentasyarufan', 'UangMuka', 'Transfer', 'Layanan', 'Rekening', 'Donatur', 'SaldoAwal'];
  const sheets = muatCadangan({ berkas: opt.backup });
  BOLEH_SALIN.forEach((n) => { if (sheets[n]) DB.sheets[n] = sheets[n]; });

  const masuk = await engine.runRPC(DB, 'login', ['superadmin', SANDI], {});
  DB = masuk.db;
  const TOKEN = masuk.result.token;

  const rekap = async (mode) => {
    const out = await engine.runRPC(DB, 'apiRekapMemanjang', [TOKEN, { tahun: 2026, mode }], {});
    DB = out.db;
    return out.result;
  };
  const H = await rekap('himpun');
  const S = await rekap('salur');
  const total = (obj) => {
    const t = Array(12).fill(0);
    Object.keys(obj).forEach((k) => obj[k].forEach((x, i) => { t[i] += Number(x.n || x) || 0; }));
    return t;
  };
  const rh = total(H.penerimaan);
  const rs = total(S.penerimaan);

  /* Sisi aplikasi: baris mentah dari sheet, dipakai untuk mencari penyebab
     selisih dan untuk memastikan rekap tidak menghilangkan uang. */
  const barisSheet = (nama) => {
    const t = DB.sheets[nama] || [];
    if (!t.length) return [];
    const h = t[0];
    return t.slice(1).map((x) => {
      const o = {};
      h.forEach((k, i) => { o[k] = x[i]; });
      return o;
    });
  };
  const aplikasiHimpun = barisSheet('Penghimpunan');
  const aplikasiSalur = barisSheet('Pentasyarufan');
  const aplikasiUmp = barisSheet('UangMuka');

  const jurnal = Array.from({ length: 12 }, () => ({ himpun: 0, salur: 0, lpj: 0, ump: 0 }));
  const jHimpun = [];
  const jSalur = [];
  const jUmp = [];
  for (const berkas of opt.jurnal) {
    const wb = XLSX.readFile(berkas, { cellDates: true });
    for (const sn of wb.SheetNames) {
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[sn], { header: 1, defval: '', raw: true });
      if (!rows.length) continue;
      let res;
      try {
        const out = await engine.runRPC(DB, 'apiParseImportText', [TOKEN, tsv(rows), 'himpun', {}], {});
        DB = out.db;
        res = out.result;
      } catch (e) {
        console.log('  lewati', path.basename(berkas), sn, '-', e.message);
        continue;
      }
      if (!res || !res.isJurnal) continue;
      (res.himpunValid || []).forEach((r) => {
        jHimpun.push(r);
        const m = Number(tanggalJurnal(r.tanggal).slice(5, 7)) - 1;
        if (m >= 0) jurnal[m].himpun += Number(r.jumlah) || 0;
      });
      (res.salurValid || []).forEach((r) => {
        jSalur.push(r);
        const m = Number(tanggalJurnal(r.tanggal).slice(5, 7)) - 1;
        if (m < 0) return;
        const lpj = /^UMP\s+LPJ\b|^LPJ\s+UMP\b/i.test(String(r.section || ''));
        jurnal[m].salur += Number(r.jumlah) || 0;
        if (lpj) jurnal[m].lpj += Number(r.jumlah) || 0;
      });
      (res.umpValid || []).forEach((r) => {
        jUmp.push(r);
        /* Hanya seksi UMP yang masuk rekap. Baris biaya administrasi bank yang
           ikut terurai sebagai umpValid (akun debetnya berbau uang muka) tidak
           dibaca rekap dari UangMuka, jadi tidak boleh dihitung di sisi jurnal
           juga. Tanpa penyaringan ini sisi jurnal kelebihan Rp6.500 pada
           Mei 2026 dan selisih tampak satu baris padahal aturannya beda. */
        if (!/^UMP\b|^PENGEMBALIAN UMP$/i.test(String(r.section || ''))) return;
        const m = Number(tanggalJurnal(r.tanggal).slice(5, 7)) - 1;
        if (m < 0) return;
        jurnal[m].ump += (r.jenis === 'kembali' ? -1 : 1) * (Number(r.nominal) || 0);
      });
    }
  }

  /* Uang yang tidak masuk kategori rekap: harus nol. Kalau tidak nol, ada
     baris yang tidak dikenali penggolong dan hilang dari laporan. */
  const jumlahSheet = (rows, nilai, tahun) => rows
    .filter((r) => tanggalCadangan(r.tanggal).slice(0, 4) === String(tahun))
    .reduce((s, r) => s + (Number(nilai(r)) || 0), 0);
  const umpBaris = aplikasiUmp.filter((r) => /^UMP\b/i.test(String(r.section || '')) ||
    /^PENGEMBALIAN UMP$/i.test(String(r.section || '')));
  const umpKeluar = umpBaris.filter((r) => r.jenis !== 'kembali');
  const umpKembali = umpBaris.filter((r) => r.jenis === 'kembali');
  const salurTanpaLpj = aplikasiSalur.filter((r) => !/^UMP\s+LPJ\b|^LPJ\s+UMP\b/i.test(String(r.section || '') + ' ' + String(r.program || '')));
  /* "Hak Amil" adalah alokasi dari dana zakat/infak, bukan uang masuk baru, jadi
     memang tidak dihitung rekap. Dikeluarkan dari pembanding supaya angka
     "uang tidak masuk kategori" tetap berarti nol. */
  const hakAmil = aplikasiHimpun.filter((r) => /amil/i.test(String(r.jenisDana || '')) &&
    /hak\s+amil/i.test([r.subJenis, r.program, r.keterangan].join(' ')));
  const targetHimpun = jumlahSheet(aplikasiHimpun, (r) => r.jumlah, 2026) - jumlahSheet(hakAmil, (r) => r.jumlah, 2026);
  const targetSalur = jumlahSheet(salurTanpaLpj, (r) => r.jumlah, 2026) +
    jumlahSheet(umpKeluar, (r) => r.nominal, 2026) - jumlahSheet(umpKembali, (r) => r.nominal, 2026);
  const jmlH = rh.reduce((a, b) => a + b, 0);
  const jmlS = rs.reduce((a, b) => a + b, 0);

  console.log('\nUANG MASUK REKAP DARI SHEET (harus 0)');
  console.log('  Hak Amil dikeluarkan lebih dulu: ' + rp(jumlahSheet(hakAmil, (r) => r.jumlah, 2026)) + ' (alokasi, bukan penerimaan)');
  console.log('  Penghimpunan   rekap ' + rp(jmlH) + '  sheet ' + rp(targetHimpun) + '  selisih ' + rp(jmlH - targetHimpun));
  console.log('  Pentasyarufan  rekap ' + rp(jmlS) + '  sheet ' + rp(targetSalur) + '  selisih ' + rp(jmlS - targetSalur));

  console.log('\nREKAP BULANAN lawan JURNAL 2026');
  console.log('Bulan | Rekap Himpun      | Jurnal Himpun     | Selisih         || Rekap Salur       | Jurnal UMP+salur  | Selisih');
  for (let i = 0; i < 12; i++) {
    const js = jurnal[i].ump + (jurnal[i].salur - jurnal[i].lpj);
    console.log(
      String(i + 1).padStart(5) + ' | ' + rp(rh[i]).padEnd(17) + ' | ' + rp(jurnal[i].himpun).padEnd(17) +
      ' | ' + rp(rh[i] - jurnal[i].himpun).padEnd(15) + ' || ' + rp(rs[i]).padEnd(17) + ' | ' +
      rp(js).padEnd(17) + ' | ' + rp(rs[i] - js)
    );
  }
  console.log('TOTAL | ' + rp(jmlH).padEnd(17) + ' | ' +
    rp(jurnal.reduce((s, x) => s + x.himpun, 0)).padEnd(17) + ' | ' +
    rp(jmlH - jurnal.reduce((s, x) => s + x.himpun, 0)).padEnd(15) + ' || ' +
    rp(jmlS).padEnd(17) + ' | ' +
    rp(jurnal.reduce((s, x) => s + x.ump + x.salur - x.lpj, 0)).padEnd(17) + ' | ' +
    rp(jmlS - jurnal.reduce((s, x) => s + x.ump + x.salur - x.lpj, 0)));

  console.log('\nPENYEBAB SELISIH');
  /* Satu pembanding untuk mode salur: aplikasi = Pentasyarufan tanpa LPJ +
     UMP dari UangMuka (pengembalian negatif), jurnal = salur tanpa LPJ + UMP.
     Digabung supaya baris yang pindah tabel (UMP jurnal cocok dengan baris
     Pentasyarufan) tidak dihitung dua kali sebagai selisih. */
  const appHimpunTahun = aplikasiHimpun.filter((r) => tanggalCadangan(r.tanggal).slice(0, 4) === '2026');
  const appSalurTahun = salurTanpaLpj.filter((r) => tanggalCadangan(r.tanggal).slice(0, 4) === '2026')
    .map((r) => Object.assign({}, r, { jumlah: Number(r.jumlah) || 0 }))
    .concat(umpKeluar.map((r) => ({ tanggal: r.tanggal, jumlah: Number(r.nominal) || 0, keterangan: r.keterangan })))
    .concat(umpKembali.map((r) => ({ tanggal: r.tanggal, jumlah: -(Number(r.nominal) || 0), keterangan: r.keterangan })));
  const tanpaLpj = (r) => !/^UMP\s+LPJ\b|^LPJ\s+UMP\b/i.test(String(r.section || '') + ' ' + String(r.program || ''));
  const jrSalurGabung = jSalur.filter(tanpaLpj)
    .map((r) => ({ tanggal: r.tanggal, jumlah: Number(r.jumlah) || 0, keterangan: String(r.section || '') + ' ' + String(r.keterangan || '') }))
    .concat(jUmp.filter((r) => /^UMP\b|^PENGEMBALIAN UMP$/i.test(String(r.section || ''))).map((r) => ({ tanggal: r.tanggal, jumlah: (r.jenis === 'kembali' ? -1 : 1) * (Number(r.nominal) || 0),
      keterangan: String(r.section || '') + ' ' + String(r.keterangan || '') })));

  tanpaPasangan(appHimpunTahun, jHimpun, (r) => r.jumlah, 'Penghimpunan: ada di aplikasi, tidak ada di jurnal');
  tanpaPasangan(appSalurTahun, jrSalurGabung.filter((r) => tanggalJurnal(r.tanggal).slice(0, 4) === '2026'),
    (r) => r.jumlah, 'Pentasyarufan: ada di aplikasi, tidak ada di jurnal');

  /* Arah sebaliknya: jurnal mencatat, aplikasi belum punya. Berguna untuk
     berkas yang belum diimpor, dan untuk memastikan selisih bukan karena
     rekap salah membaca. */
  const tanpaPasanganJurnal = (rowsAplikasi, rowsJurnal, nilai, nama) => {
    const stok = new Map();
    rowsAplikasi.forEach((r) => {
      const k = Math.round(Number(nilai(r)) || 0);
      stok.set(k, (stok.get(k) || 0) + 1);
    });
    const sisa = [];
    rowsJurnal.forEach((r) => {
      const k = Math.round(Number(nilai(r)) || 0);
      const n = stok.get(k) || 0;
      if (n > 0) stok.set(k, n - 1);
      else sisa.push(r);
    });
    const total = sisa.reduce((s, r) => s + (Number(nilai(r)) || 0), 0);
    console.log('\n' + nama + ': ' + sisa.length + ' baris, ' + rp(total));
    sisa.sort((a, b) => (Number(nilai(b)) || 0) - (Number(nilai(a)) || 0)).slice(0, 8).forEach((r) => {
      console.log('   ' + tanggalJurnal(r.tanggal) + '  ' + rp(nilai(r)).padStart(15) + '  ' +
        String(r.keterangan || '').slice(0, 46));
    });
  };
  tanpaPasanganJurnal(appHimpunTahun, jHimpun, (r) => r.jumlah, 'Penghimpunan: ada di jurnal, tidak ada di aplikasi');
  tanpaPasanganJurnal(appSalurTahun, jrSalurGabung.filter((r) => tanggalJurnal(r.tanggal).slice(0, 4) === '2026'),
    (r) => r.jumlah, 'Pentasyarufan: ada di jurnal, tidak ada di aplikasi');

  console.log('\nCatatan: LPJ di jurnal (' + rp(jurnal.reduce((s, x) => s + x.lpj, 0)) +
    ') TIDAK dijumlahkan; UMP sudah mewakili uang yang keluar. Rekap tidak');
  console.log('menampilkan rincian pilar/program UMP karena baris UMP tidak memuatnya.');
}

utama().catch((e) => { console.error('GAGAL:', e.stack || e.message); process.exit(1); });
