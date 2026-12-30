/* js/ump-kl.js: tab "UMP & LPJ" di halaman /saldo-kl.html.
 *
 * Login memakai kode akses KL yang sama dengan saldo (kodeAksesKL). Semua data
 * disimpan di server lewat /api/rpc:
 *   apiUmpKLHalaman         membaca pengajuan, UangMuka 2027+ (dan 2026 bila
 *                            setelan menyalakan data lama), master formulir
 *   apiUmpKLPengajuanSimpan menyimpan pengajuan F-08 A/B/C/D atau membuat
 *                            pengajuan LPJ dari baris UangMuka yang sudah ada
 *   apiUmpKLLpjSimpan       menyimpan draf / mengirim LPJ (rincian + lampiran)
 *   apiUmpKLBerkasUnggah    mengunggah satu berkas nota/kwitansi/foto
 *   apiUmpKLBerkasAmbil     mengambil isi berkas untuk PDF LPJ
 *
 * Tampilan mengikuti gaya saldo-kl.html (kelas .kl-card, .kl-input, .kl-btn).
 * Semua teks di-escape sebelum masuk HTML. */
(function () {
  'use strict';

  var A = {
    kode: '', data: null,
    layar: 'daftar',      // 'daftar' | 'pengajuan' | 'lpj'
    draf: null, editId: '',
    aktif: null,
    pesan: '', galatForm: [], unggah: null, sibukPdf: false
  };

  var BULAN = ['', 'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  var DANA_LABEL = { zakat: 'Zakat', infak_umum: 'Infak Umum', infak_terikat: 'Infak Terikat', amil: 'Amil' };
  var STATUS_LABEL = { draf: 'Draf', dikirim: 'Dikirim', diverifikasi: 'Diverifikasi' };

  function e(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  function rp(n) { return 'Rp ' + (Number(n) || 0).toLocaleString('id-ID'); }
  function tglPendek(s) { var t = String(s || '').slice(0, 10); if (t.length < 10) return t || '-'; return t.slice(8, 10) + '/' + t.slice(5, 7) + '/' + t.slice(0, 4); }
  function salin(o) { return JSON.parse(JSON.stringify(o)); }
  function labelDana(k) { return DANA_LABEL[k] || k || '-'; }
  function labelDanaBaris(r) { var l = labelDana(r && r.dana); if (r && r.dana === 'infak_terikat' && r.pilar) l += ' - ' + r.pilar; return l; }
  function namaKantor() { return (A.data && A.data.kantor && A.data.kantor.nama) || ''; }
  function daftarPilar() { return (A.data && A.data.pilar) || (window.LZUmp ? window.LZUmp.PILAR : []); }
  function daftarAsnafZakat() { return (A.data && A.data.asnafZakat) || (window.LZUmp ? window.LZUmp.ASNAF_ZAKAT : []); }
  function daftarBiaya() { return (A.data && A.data.biaya) || (window.LZUmp ? window.LZUmp.BIAYA : []); }
  function daftarDana() {
    if (A.data && A.data.dana && A.data.dana.length) return A.data.dana;
    return [
      { kode: 'zakat', label: 'Zakat', wajibPilar: false },
      { kode: 'infak_umum', label: 'Infak Umum', wajibPilar: false },
      { kode: 'infak_terikat', label: 'Infak Terikat', wajibPilar: true },
      { kode: 'amil', label: 'Amil', wajibPilar: false }
    ];
  }

  function rpc(fn, args) {
    if (typeof window.rpc === 'function') return window.rpc(fn, args);
    return fetch('/api/rpc', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ fn: fn, args: args || [] }) })
      .then(function (r) { return r.json(); })
      .then(function (j) { if (j && j.__error) throw new Error(j.__error); return j.result; });
  }
  function gambar() { if (typeof window.gambarIsi === 'function') window.gambarIsi(); }

  // ---------------------------------------------------------------- status & muat
  function setKode(kode) {
    var k = String(kode || '').trim().toUpperCase();
    if (k !== A.kode) {
      A.kode = k; A.data = null; A.layar = 'daftar'; A.draf = null; A.aktif = null; A.editId = '';
      A.pesan = ''; A.galatForm = []; A.unggah = null;
    }
  }
  function reset() {
    A.kode = ''; A.data = null; A.layar = 'daftar'; A.draf = null; A.aktif = null; A.editId = '';
    A.pesan = ''; A.galatForm = []; A.unggah = null; A.sibukPdf = false;
  }
  function muat() {
    if (!A.kode) return Promise.resolve(null);
    return rpc('apiUmpKLHalaman', [A.kode]).then(function (d) {
      A.data = d; A.galatForm = [];
      gambar();
      return d;
    }).catch(function (err) {
      A.galatForm = [((err && err.message) || String(err))];
      gambar();
      return null;
    });
  }
  function saatDibuka() { if (!A.data) muat(); }

  // ---------------------------------------------------------------- kartu-kartu kecil
  function kartuKosong(teks) { return '<div class="kl-kosong">' + e(teks) + '</div>'; }
  function lencana(status) {
    var s = String(status || 'draf');
    return '<span class="ump-badge ump-' + e(s) + '">' + e(STATUS_LABEL[s] || s) + '</span>';
  }
  function pesanHtml() {
    var h = '';
    if (A.galatForm && A.galatForm.length) {
      h += '<div class="ump-galat" role="alert">' + A.galatForm.map(function (x) { return '<div>' + e(x) + '</div>'; }).join('') + '</div>';
    }
    if (A.pesan) h += '<div class="ump-pesan" role="status">' + e(A.pesan) + '</div>';
    return h;
  }

  // ---------------------------------------------------------------- daftar
  function layarDaftar() {
    var d = A.data || {};
    var list = d.pengajuan || [];
    var h = '';

    h += '<div class="kl-card">'
      + '<div class="kl-label"><span class="dot"></span> Pengajuan &amp; LPJ UMP<span class="n">' + list.length + ' pengajuan</span></div>'
      + '<p class="kl-note">Ajukan uang muka program lewat formulir F-08 A/B/C/D, atau buat LPJ dari uang muka yang sudah tercatat. Setelah disimpan, isi rincian penggunaan beserta nota/kwitansi, lalu kirim untuk diverifikasi admin.</p>'
      + '<div class="ump-aksi-kiri"><button type="button" class="kl-btn" onclick="UmpKL.mulaiPengajuan()">Buat Pengajuan UMP Baru</button></div>'
      + '</div>';
    h += pesanHtml();

    if (!list.length) {
      h += '<div class="kl-card">' + kartuKosong('Belum ada pengajuan UMP di web ini. Buat pengajuan baru, atau pilih Uang Muka yang sudah tercatat di bawah.') + '</div>';
    } else {
      h += '<div class="kl-card"><div class="kl-label"><span class="dot"></span> Daftar Pengajuan &amp; LPJ<span class="n">' + list.length + ' berkas</span></div>';
      list.forEach(function (r) {
        var sisa = Math.max(0, Number(r.nominalDiajukan) - Number(r.totalRincian));
        h += '<div class="ump-rek">'
          + '<div class="ump-rek-atas"><b>' + e(r.nomor || r.id) + '</b>' + lencana(r.status) + '</div>'
          + '<div class="ump-rek-meta">Tanggal pengajuan ' + e(tglPendek(r.tanggal))
          + ' · Sumber: ' + (r.sumber === 'uangmuka' ? ('Uang Muka tercatat ' + e(tglPendek(r.uangMuka && r.uangMuka.tanggal))) : 'Formulir F-08')
          + ((r.rincian && r.rincian.length) ? (' · ' + r.rincian.length + ' rincian') : '') + '</div>'
          + '<div class="ump-rek-angka">'
          + '<div><span>Nominal diajukan</span><b>' + e(rp(r.nominalDiajukan)) + '</b></div>'
          + '<div><span>Total LPJ</span><b>' + e(rp(r.totalRincian)) + '</b></div>'
          + '<div><span>Sisa belum di-LPJ</span><b>' + e(rp(sisa)) + '</b></div>'
          + '</div>'
          + '<div class="ump-rek-aksi">'
          + '<button type="button" class="kl-btn kl-btn-kecil" onclick="UmpKL.bukaLpj(\'' + e(r.id) + '\')">' + (r.status === 'diverifikasi' ? 'Lihat LPJ' : 'Isi / Lihat Rincian LPJ') + '</button>'
          + '<button type="button" class="kl-btn kl-btn-kecil kl-btn-garis" onclick="UmpKL.unduhPdfById(\'' + e(r.id) + '\')">Unduh PDF LPJ</button>'
          + (r.sumber === 'pengajuan' ? '<button type="button" class="kl-btn kl-btn-kecil kl-btn-garis" onclick="UmpKL.unduhF08ById(\'' + e(r.id) + '\')">Unduh Formulir F-08</button>' : '')
          + (r.sumber === 'pengajuan' && r.status !== 'diverifikasi' ? '<button type="button" class="kl-btn kl-btn-kecil kl-btn-garis" onclick="UmpKL.ubahPengajuan(\'' + e(r.id) + '\')">Ubah Formulir</button>' : '')
          + '</div></div>';
      });
      h += '</div>';
    }

    // UangMuka 2027+ yang bisa dipakai untuk LPJ
    var um = d.uangMuka || [];
    if (um.length) {
      h += '<div class="kl-card"><div class="kl-label"><span class="dot"></span> Uang Muka yang sudah tercatat<span class="n">' + um.length + ' baris</span></div>'
        + '<p class="kl-note">Pilih uang muka yang sudah dicairkan untuk dibuatkan LPJ penggunaannya. Nominal LPJ tidak boleh melebihi nominal uang muka.</p>';
      um.forEach(function (x) {
        h += '<div class="ump-um">'
          + '<div class="ump-um-kepala"><b>' + e(rp(x.nominal)) + '</b><span>' + e(labelDana(x.dana)) + ' · ' + e(tglPendek(x.tanggal)) + '</span></div>'
          + '<div class="ump-um-ket">' + e(x.keterangan || x.layanan || '-') + '</div>'
          + (x.terpakai
            ? '<span class="ump-badge ump-diverifikasi">Sudah dibuatkan LPJ</span>'
            : '<button type="button" class="kl-btn kl-btn-kecil" onclick="UmpKL.dariUangMuka(\'' + e(x.id) + '\')">Buat LPJ dari UMP ini</button>')
          + '</div>';
      });
      h += '</div>';
    }

    // Data lama 2026 (hanya bila setelan menyalakannya)
    if (d.tampilkanLama) {
      var uml = d.uangMukaLama || [], lpjLama = d.lpjLama || [];
      h += '<div class="kl-card"><div class="kl-label"><span class="dot"></span> Data Lama 2026<span class="n">ditampilkan karena setelan</span></div>'
        + '<div class="ump-subjudul">Uang Muka 2026 (' + uml.length + ' baris)</div>';
      if (!uml.length) h += kartuKosong('Tidak ada data uang muka 2026 untuk kantor ini.');
      else {
        h += '<div class="kl-tw"><table class="kl-tbl kecil"><thead><tr><th>Tanggal</th><th>Dana</th><th class="n">Jumlah</th><th>Keterangan</th></tr></thead><tbody>';
        uml.forEach(function (x) {
          h += '<tr><td>' + e(tglPendek(x.tanggal)) + '</td><td class="pos">' + e(labelDana(x.dana)) + '</td><td class="n akhir">' + e(rp(x.nominal)) + '</td><td class="w">' + e(x.keterangan || '-') + '</td></tr>';
        });
        h += '</tbody></table></div>';
      }
      h += '<div class="ump-subjudul" style="margin-top:12px">LPJ 2026 (' + lpjLama.length + ' baris)</div>';
      if (!lpjLama.length) h += kartuKosong('Tidak ada data LPJ 2026 untuk kantor ini.');
      else {
        h += '<div class="kl-tw"><table class="kl-tbl kecil"><thead><tr><th>Tanggal</th><th>Program</th><th class="n">Jumlah</th><th>Keterangan</th></tr></thead><tbody>';
        lpjLama.forEach(function (x) {
          h += '<tr><td>' + e(tglPendek(x.tanggal)) + '</td><td class="pos w">' + e(x.program || x.section || '-') + '</td><td class="n akhir">' + e(rp(x.jumlah)) + '</td><td class="w">' + e(x.keterangan || '-') + '</td></tr>';
        });
        h += '</tbody></table></div>';
      }
      h += '<p class="kl-note">Data 2026 hanya ditampilkan sebagai arsip. Pengajuan dan LPJ baru mulai 2027.</p></div>';
    }
    return h;
  }

  // ---------------------------------------------------------------- formulir pengajuan F-08
  function barisInputA(i) {
    var r = A.draf.a[i] || { jumlah: 0, pilar: '' };
    var nama = daftarAsnafZakat()[i] || ('Asnaf ' + (i + 1));
    return '<div class="ump-baris a">'
      + '<span class="ump-no">' + (i + 1) + '</span>'
      + '<span class="ump-nm">' + e(nama) + '</span>'
      + '<input class="kl-input ump-nilai" type="number" inputmode="numeric" min="0" step="1" data-ump="a.' + i + '.jumlah" value="' + e(r.jumlah || '') + '" oninput="UmpKL.ubahPengajuan(this)" aria-label="Jumlah F-08-A ' + e(nama) + '" placeholder="0">'
      + '<input class="kl-input ump-teks" type="text" data-ump="a.' + i + '.pilar" value="' + e(r.pilar || '') + '" oninput="UmpKL.ubahPengajuan(this)" aria-label="Pilar atau program F-08-A ' + e(nama) + '" placeholder="Pilar / program" maxlength="48">'
      + '</div>';
  }
  function barisInputBC(j, i) {
    var r = A.draf[j][i] || { jumlah: 0, asnaf: '', rincian: '' };
    var nama = daftarPilar()[i] || ('Pilar ' + (i + 1));
    var kode = j.toUpperCase();
    return '<div class="ump-baris bc">'
      + '<span class="ump-no">' + (i + 1) + '</span>'
      + '<span class="ump-nm">' + e(nama) + '</span>'
      + '<input class="kl-input ump-nilai" type="number" inputmode="numeric" min="0" step="1" data-ump="' + j + '.' + i + '.jumlah" value="' + e(r.jumlah || '') + '" oninput="UmpKL.ubahPengajuan(this)" aria-label="Jumlah F-08-' + kode + ' ' + e(nama) + '" placeholder="0">'
      + '<input class="kl-input ump-teks" type="text" data-ump="' + j + '.' + i + '.asnaf" value="' + e(r.asnaf || '') + '" oninput="UmpKL.ubahPengajuan(this)" aria-label="Asnaf F-08-' + kode + ' ' + e(nama) + '" placeholder="Asnaf" maxlength="30">'
      + '<input class="kl-input ump-teks" type="text" data-ump="' + j + '.' + i + '.rincian" value="' + e(r.rincian || '') + '" oninput="UmpKL.ubahPengajuan(this)" aria-label="Rincian F-08-' + kode + ' ' + e(nama) + '" placeholder="Rincian" maxlength="48">'
      + '</div>';
  }
  function barisInputD(i) {
    var r = A.draf.d[i] || { jumlah: 0, rincian: '' };
    var nama = daftarBiaya()[i] || ('Biaya ' + (i + 1));
    return '<div class="ump-baris d">'
      + '<span class="ump-no">' + (i + 1) + '</span>'
      + '<span class="ump-nm">' + e(nama) + '</span>'
      + '<input class="kl-input ump-nilai" type="number" inputmode="numeric" min="0" step="1" data-ump="d.' + i + '.jumlah" value="' + e(r.jumlah || '') + '" oninput="UmpKL.ubahPengajuan(this)" aria-label="Jumlah F-08-D ' + e(nama) + '" placeholder="0">'
      + '<input class="kl-input ump-teks" type="text" data-ump="d.' + i + '.rincian" value="' + e(r.rincian || '') + '" oninput="UmpKL.ubahPengajuan(this)" aria-label="Rincian F-08-D ' + e(nama) + '" placeholder="Rincian" maxlength="48">'
      + '</div>';
  }
  function totalFormHtml() {
    var U = window.LZUmp;
    var t = U ? U.total : function (a) { return (a || []).reduce(function (x, r) { return x + (Number(r && r.jumlah) || 0); }, 0); };
    var s = A.draf;
    var ta = t(s.a), tb = t(s.b), tc = t(s.c), td = t(s.d);
    var tot = (s.form.a ? ta : 0) + (s.form.b ? tb : 0) + (s.form.c ? tc : 0) + (s.form.d ? td : 0);
    return '<div class="ump-total-baris">Total diajukan: <b id="ump_tot_semua">' + e(rp(tot)) + '</b>'
      + (s.form.a ? ' · A ' + e(rp(ta)) : '') + (s.form.b ? ' · B ' + e(rp(tb)) : '') + (s.form.c ? ' · C ' + e(rp(tc)) : '') + (s.form.d ? ' · D ' + e(rp(td)) : '')
      + '</div>';
  }

  function layarPengajuan() {
    var s = A.draf;
    var h = '<div class="kl-card"><div class="kl-label"><span class="dot"></span> ' + (A.editId ? 'Ubah' : 'Buat') + ' Pengajuan UMP<span class="n">Formulir F-08 A/B/C/D</span></div>'
      + '<button type="button" class="kl-ganti" onclick="UmpKL.kembali()">Kembali ke daftar</button></div>';
    h += pesanHtml();

    h += '<div class="kl-card"><div class="kl-label"><span class="dot"></span> Data Pengajuan</div><div class="ump-form">'
      + '<label>Kantor<input class="kl-input" value="' + e(namaKantor()) + '" readonly></label>'
      + '<label>Nama pemohon<input class="kl-input" type="text" data-ump="profil.pemohon" value="' + e(s.profil.pemohon || '') + '" oninput="UmpKL.ubahPengajuan(this)" maxlength="60" autocomplete="off"></label>'
      + '<label>Tanggal pengajuan<input class="kl-input" type="date" data-ump="tanggal" value="' + e(s.tanggal || '') + '" oninput="UmpKL.ubahPengajuan(this)" onchange="UmpKL.ubahPengajuan(this)"></label>'
      + '</div></div>';

    h += '<div class="kl-card"><div class="kl-label"><span class="dot"></span> Formulir yang diajukan</div><div class="ump-pilih">';
    [['a', 'F-08-A', 'Usulan Zakat (non amil) per asnaf'], ['b', 'F-08-B', 'Usulan Infak Terikat (non amil) per pilar'],
      ['c', 'F-08-C', 'Usulan Infak Umum (non amil) per pilar'], ['d', 'F-08-D', 'Operasional KLL/ULL (9 pos biaya)']]
      .forEach(function (x) {
        h += '<label class="ump-cek"><input type="checkbox" data-form="' + x[0] + '"' + (s.form[x[0]] ? ' checked' : '') + ' onchange="UmpKL.ubahForm(this)">'
          + '<span><b>' + x[1] + '</b> ' + e(x[2]) + '</span></label>';
      });
    h += '</div>' + totalFormHtml() + '</div>';

    if (s.form.a) {
      h += '<div class="kl-card"><div class="kl-label"><span class="dot"></span> F-08-A · Usulan Zakat (non amil)<span class="n">per asnaf</span></div>'
        + s.a.map(function (_, i) { return barisInputA(i); }).join('')
        + '<div class="ump-lampiran"><span>Bersama ini kami lampirkan:</span>'
        + '<label class="ump-cek"><input type="checkbox" data-lamp="lampiranA.lengkap"' + (s.lampiranA && s.lampiranA.lengkap ? ' checked' : '') + ' onchange="UmpKL.ubahForm(this)"> <span>Formulir pengajuan lengkap</span></label>'
        + '<label class="ump-cek"><input type="checkbox" data-lamp="lampiranA.proposal"' + (s.lampiranA && s.lampiranA.proposal ? ' checked' : '') + ' onchange="UmpKL.ubahForm(this)"> <span>Proposal Program</span></label></div>'
        + '</div>';
    }
    if (s.form.b) {
      h += '<div class="kl-card"><div class="kl-label"><span class="dot"></span> F-08-B · Usulan Infak Terikat (non amil)<span class="n">per pilar</span></div>'
        + s.b.map(function (_, i) { return barisInputBC('b', i); }).join('')
        + '<div class="ump-lampiran"><span>Bersama ini kami lampirkan:</span>'
        + '<label class="ump-cek"><input type="checkbox" data-lamp="lampiranB.lengkap"' + (s.lampiranB && s.lampiranB.lengkap ? ' checked' : '') + ' onchange="UmpKL.ubahForm(this)"> <span>Formulir pengajuan lengkap</span></label>'
        + '<label class="ump-cek"><input type="checkbox" data-lamp="lampiranB.proposal"' + (s.lampiranB && s.lampiranB.proposal ? ' checked' : '') + ' onchange="UmpKL.ubahForm(this)"> <span>Proposal Program</span></label></div>'
        + '</div>';
    }
    if (s.form.c) {
      h += '<div class="kl-card"><div class="kl-label"><span class="dot"></span> F-08-C · Usulan Infak Umum (non amil)<span class="n">per pilar</span></div>'
        + s.c.map(function (_, i) { return barisInputBC('c', i); }).join('')
        + '</div>';
    }
    if (s.form.d) {
      h += '<div class="kl-card"><div class="kl-label"><span class="dot"></span> F-08-D · Pengajuan Operasional ' + e(s.profil.tipe || 'KLL') + '<span class="n">9 pos biaya</span></div>'
        + s.d.map(function (_, i) { return barisInputD(i); }).join('')
        + '<label class="ump-cek" style="margin-top:8px"><input type="checkbox" data-form="gaji"' + (s.gaji ? ' checked' : '') + ' onchange="UmpKL.ubahForm(this)"> <span>Lampirkan daftar gaji</span></label>'
        + '</div>';
    }

    h += '<div class="kl-card"><div class="kl-label"><span class="dot"></span> Rekening Tujuan</div>'
      + '<div class="ump-pilih">'
      + '<label class="ump-cek"><input type="radio" name="ump_rek" value="va"' + (s.profil.rek !== 'manual' ? ' checked' : '') + ' onchange="UmpKL.ubahRek(this)"> <span><b>VA BPD DIY Syariah</b><br><span class="kl-note">Nomor VA dikonfirmasi bagian keuangan.</span></span></label>'
      + '<label class="ump-cek"><input type="radio" name="ump_rek" value="manual"' + (s.profil.rek === 'manual' ? ' checked' : '') + ' onchange="UmpKL.ubahRek(this)"> <span><b>Rekening lain</b><br><span class="kl-note">Tulis bank, nomor, dan atas nama.</span></span></label>'
      + '</div>'
      + (s.profil.rek === 'manual'
        ? '<div class="ump-form" style="margin-top:10px">'
        + '<label>Nama bank<input class="kl-input" type="text" data-ump="profil.bank" value="' + e(s.profil.bank || '') + '" oninput="UmpKL.ubahPengajuan(this)" maxlength="60" autocomplete="off"></label>'
        + '<label>Nomor rekening<input class="kl-input" type="text" inputmode="numeric" data-ump="profil.rekening" value="' + e(s.profil.rekening || '') + '" oninput="UmpKL.ubahPengajuan(this)" maxlength="30" autocomplete="off"></label>'
        + '<label>Atas nama<input class="kl-input" type="text" data-ump="profil.atasNama" value="' + e(s.profil.atasNama || '') + '" oninput="UmpKL.ubahPengajuan(this)" maxlength="60" autocomplete="off"></label>'
        + '</div>' : '')
      + '</div>';

    h += '<div class="kl-card"><div class="ump-aksi-kiri">'
      + '<button type="button" class="kl-btn kl-btn-garis" onclick="UmpKL.kembali()">Batal</button>'
      + '<button type="button" class="kl-btn" onclick="UmpKL.simpanPengajuan()">Simpan Pengajuan &amp; Isi LPJ</button>'
      + '</div><p class="kl-note">Pengajuan langsung tersimpan di sistem dan bisa dilanjutkan ke rincian LPJ. Tidak perlu menunggu persetujuan admin.</p></div>';
    return h;
  }

  // ---------------------------------------------------------------- LPJ editor
  function totalRincian(rec) {
    return ((rec && rec.rincian) || []).reduce(function (a, r) { return a + (Number(r.nominal) || 0); }, 0);
  }
  function ringkasAktifHtml() {
    if (!A.aktif) return '';
    var total = totalRincian(A.aktif);
    var nominal = Number(A.aktif.nominalDiajukan) || 0;
    var sisa = Math.max(0, nominal - total);
    return '<div class="ump-rek-angka">'
      + '<div><span>Nominal diajukan</span><b>' + e(rp(nominal)) + '</b></div>'
      + '<div><span>Total rincian</span><b id="ump_sum_total" class="' + (total > nominal ? 'ump-lebih' : '') + '">' + e(rp(total)) + '</b></div>'
      + '<div><span>Sisa belum di-LPJ</span><b id="ump_sum_sisa">' + e(rp(sisa)) + '</b></div>'
      + '</div>'
      + '<div id="ump_sum_warn" class="ump-galat" role="alert"' + (total > nominal ? '' : ' style="display:none"') + '>Total rincian melebihi nominal yang diajukan. Kurangi nominal rincian.</div>';
  }
  function berkasHtml(i, jenis) {
    var daftar = (A.aktif.rincian[i] && A.aktif.rincian[i][jenis]) || [];
    if (!daftar.length) return '<span class="ump-kosong-kecil">Belum ada berkas.</span>';
    return daftar.map(function (f, j) {
      var kb = Math.max(1, Math.round((Number(f.ukuran) || 0) / 1024));
      return '<span class="ump-berkas">' + e(f.nama || 'berkas') + ' (' + kb + ' KB)'
        + (A.aktif.status === 'diverifikasi' ? '' : ' <button type="button" class="ump-hapus-berkas" onclick="UmpKL.hapusBerkas(' + i + ',\'' + jenis + '\',' + j + ')" aria-label="Hapus ' + e(f.nama || 'berkas') + '">×</button>')
        + '</span>';
    }).join(' ');
  }
  function barisLpjHtml(r, i) {
    var terkunci = A.aktif.status === 'diverifikasi';
    if (terkunci) {
      /* Setelah diverifikasi, data terkunci: tampilkan sebagai bacaan, bukan
         isian mati (dropdown kustom lz-ui tetap klik-able walau aslinya disabled). */
      return '<div class="ump-rincian">'
        + '<div class="ump-rincian-kepala"><b>Rincian #' + (i + 1) + '</b></div>'
        + '<div class="ump-baca">'
        + '<div><span>Tanggal</span><b>' + e(tglPendek(r.tanggal)) + '</b></div>'
        + '<div><span>Nominal</span><b>' + e(rp(r.nominal)) + '</b></div>'
        + '<div><span>Sumber Dana</span><b>' + e(labelDanaBaris(r)) + '</b></div>'
        + '<div class="lebar"><span>Uraian</span><b>' + e(r.uraian || '-') + '</b></div>'
        + '</div>'
        + '<div class="ump-lampiran-baris">'
        + '<div class="ump-lampiran-kolom"><div class="ump-lampiran-judul">Nota / Kwitansi</div><div class="ump-berkas-daftar">' + berkasHtml(i, 'nota') + '</div></div>'
        + '<div class="ump-lampiran-kolom"><div class="ump-lampiran-judul">Foto Kegiatan</div><div class="ump-berkas-daftar">' + berkasHtml(i, 'foto') + '</div></div>'
        + '</div></div>';
    }
    var dis = '';
    var danaOpsi = daftarDana().map(function (x) {
      return '<option value="' + e(x.kode) + '"' + (r.dana === x.kode ? ' selected' : '') + '>' + e(x.label) + '</option>';
    }).join('');
    var pilarOpsi = daftarPilar().map(function (p) {
      return '<option value="' + e(p) + '"' + (r.pilar === p ? ' selected' : '') + '>' + e(p) + '</option>';
    }).join('');
    var perluPilar = r.dana === 'infak_terikat';
    return '<div class="ump-rincian" data-id="' + e(r.id || '') + '">'
      + '<div class="ump-rincian-kepala"><b>Rincian #' + (i + 1) + '</b>'
      + (terkunci ? '' : '<button type="button" class="kl-ganti kl-ganti-kecil" onclick="UmpKL.hapusBaris(' + i + ')">Hapus baris</button>')
      + '</div>'
      + '<div class="ump-form">'
      + '<label>Tanggal<input class="kl-input" type="date" value="' + e(r.tanggal || '') + '"' + dis + ' oninput="UmpKL.ubahBaris(' + i + ',\'tanggal\',this.value)" onchange="UmpKL.ubahBaris(' + i + ',\'tanggal\',this.value)"></label>'
      + '<label>Nominal<input class="kl-input" type="number" inputmode="numeric" min="0" step="1" value="' + e(r.nominal || '') + '"' + dis + ' oninput="UmpKL.ubahBaris(' + i + ',\'nominal\',this.value)"></label>'
      + '<label class="lebar">Uraian<input class="kl-input" type="text" value="' + e(r.uraian || '') + '" maxlength="300"' + dis + ' oninput="UmpKL.ubahBaris(' + i + ',\'uraian\',this.value)" placeholder="Contoh: Pembayaran biaya operasional ambulans"></label>'
      + '<label>Sumber Dana<select class="kl-input" id="ump_dana_' + i + '"' + dis + ' onchange="UmpKL.ubahBaris(' + i + ',\'dana\',this.value,true)">' + danaOpsi + '</select></label>'
      + (perluPilar
        ? '<label>Pilar Infak Terikat<select class="kl-input" id="ump_pilar_' + i + '"' + dis + ' onchange="UmpKL.ubahBaris(' + i + ',\'pilar\',this.value)">'
          + '<option value="">Pilih pilar</option>' + pilarOpsi + '</select></label>'
        : '<input type="hidden" value="' + e(r.pilar || '') + '">')
      + '</div>'
      + '<div class="ump-lampiran-baris">'
      + '<div class="ump-lampiran-kolom"><div class="ump-lampiran-judul">Nota / Kwitansi <span class="ump-wajib">(wajib, minimal 1)</span></div>'
      + '<div class="ump-berkas-daftar">' + berkasHtml(i, 'nota') + '</div>'
      + (terkunci ? '' : '<label class="kl-ganti kl-ganti-kecil ump-pilih-berkas">Tambah nota / kwitansi'
        + '<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple onchange="UmpKL.pilihBerkas(this,' + i + ',\'nota\')"></label>')
      + '</div>'
      + '<div class="ump-lampiran-kolom"><div class="ump-lampiran-judul">Foto Kegiatan <span class="ump-opsional">(opsional)</span></div>'
      + '<div class="ump-berkas-daftar">' + berkasHtml(i, 'foto') + '</div>'
      + (terkunci ? '' : '<label class="kl-ganti kl-ganti-kecil ump-pilih-berkas">Tambah foto kegiatan'
        + '<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple onchange="UmpKL.pilihBerkas(this,' + i + ',\'foto\')"></label>')
      + '</div>'
      + '</div></div>';
  }

  function layarLpj() {
    var rec = A.aktif;
    if (!rec) return '<div class="kl-card">' + kartuKosong('Pilih pengajuan dulu.') + '</div>';
    var terkunci = rec.status === 'diverifikasi';
    var h = '<div class="kl-card">'
      + '<div class="kl-label"><span class="dot"></span> LPJ ' + e(rec.nomor || '') + ' ' + lencana(rec.status) + '</div>'
      + '<div class="ump-rek-meta">' + e(rec.kantor || namaKantor()) + ' · Pengajuan ' + e(tglPendek(rec.tanggal))
      + ' · Sumber: ' + (rec.sumber === 'uangmuka' ? ('Uang Muka tercatat ' + e(tglPendek(rec.uangMuka && rec.uangMuka.tanggal))) : 'Formulir F-08') + '</div>'
      + (rec.sumber === 'uangmuka' && rec.uangMuka
        ? '<div class="ump-info-lama">Nominal dari Uang Muka: ' + e(rp(rec.uangMuka.nominal)) + ' · ' + e(rec.uangMuka.keterangan || '') + '</div>' : '')
      + (!terkunci
        ? '<div class="ump-form" style="margin-top:8px"><label class="lebar">Nama pemohon<input class="kl-input" type="text" value="' + e(rec.pemohon || '') + '" oninput="UmpKL.ubahAktif(\'pemohon\',this.value)" maxlength="60" autocomplete="off"></label></div>'
        : '<div class="ump-rek-meta">Pemohon: <b>' + e(rec.pemohon || '-') + '</b></div>')
      + ringkasAktifHtml()
      + '<div class="ump-aksi-kiri">'
      + '<button type="button" class="kl-btn kl-btn-garis kl-btn-kecil" onclick="UmpKL.kembali()">Kembali ke daftar</button>'
      + (rec.sumber === 'pengajuan' ? '<button type="button" class="kl-btn kl-btn-garis kl-btn-kecil" onclick="UmpKL.unduhF08()">Unduh Formulir F-08</button>' : '')
      + '<button type="button" class="kl-btn kl-btn-garis kl-btn-kecil" onclick="UmpKL.unduhPdf()"' + (A.sibukPdf ? ' disabled' : '') + '>' + (A.sibukPdf ? 'Menyiapkan PDF...' : 'Unduh PDF LPJ') + '</button>'
      + '</div></div>';

    h += pesanHtml();
    if (A.unggah) {
      h += '<div class="ump-pesan" id="ump_unggah_status" role="status">' + e(A.unggah.pesan || 'Mengunggah...') + '</div>';
    }
    if (rec.verifikasi && rec.verifikasi.baris && rec.verifikasi.baris.length) {
      h += '<div class="kl-card"><div class="kl-label"><span class="dot"></span> Hasil Verifikasi Admin</div>'
        + '<div class="ump-rek-meta">Diverifikasi oleh ' + e(rec.diverifikasiOleh || '-') + ' pada ' + e(tglPendek(rec.diverifikasi)) + '</div>'
        + '<div class="kl-tw"><table class="kl-tbl kecil"><thead><tr><th>No Bukti</th><th>Section</th><th>Program</th><th class="n">Jumlah</th></tr></thead><tbody>'
        + rec.verifikasi.baris.map(function (b) {
          return '<tr><td>' + e(b.noBukti || '-') + '</td><td>' + e(b.section || '-') + '</td><td class="w">' + e(b.program || '-') + '</td><td class="n akhir">' + e(rp(b.jumlah)) + '</td></tr>';
        }).join('')
        + '</tbody></table></div></div>';
    }

    h += '<div class="kl-card"><div class="kl-label"><span class="dot"></span> Rincian Penggunaan<span class="n">' + (rec.rincian || []).length + ' baris</span></div>';
    if (!(rec.rincian || []).length) {
      h += kartuKosong(terkunci ? 'Tidak ada rincian.' : 'Belum ada rincian. Tekan "Tambah Rincian" untuk mengisi penggunaan dana.');
    } else {
      rec.rincian.forEach(function (r, i) { h += barisLpjHtml(r, i); });
    }
    if (!terkunci) {
      h += '<div class="ump-aksi-kiri" style="margin-top:10px"><button type="button" class="kl-btn kl-btn-garis" onclick="UmpKL.tambahBaris()">+ Tambah Rincian</button></div>';
    }
    h += '</div>';

    if (!terkunci) {
      h += '<div class="kl-card"><div class="ump-aksi-kiri">'
        + '<button type="button" class="kl-btn kl-btn-garis" onclick="UmpKL.simpanLpj(false)">Simpan Draf</button>'
        + '<button type="button" class="kl-btn" onclick="UmpKL.simpanLpj(true)">Kirim LPJ</button>'
        + '</div><p class="kl-note">Total rincian boleh kurang dari nominal yang diajukan; sisanya tampil sebagai "Sisa belum di-LPJ". Total tidak boleh melebihi nominal yang diajukan. Setiap baris wajib memiliki nota/kwitansi sebelum dikirim.</p></div>';
    }
    return h;
  }

  // ---------------------------------------------------------------- tampilan utama
  function isi() {
    if (!A.kode) return '<div class="kl-card">' + kartuKosong('Masukkan kode akses terlebih dahulu.') + '</div>';
    if (!A.data) {
      if (A.galatForm && A.galatForm.length) {
        return '<div class="kl-card">' + pesanHtml() + '<button type="button" class="kl-ganti" onclick="UmpKL.muat()">Coba lagi</button></div>';
      }
      return '<div class="kl-card"><div class="kl-load">Memuat data UMP &amp; LPJ...</div></div>';
    }
    if (A.layar === 'pengajuan') return layarPengajuan();
    if (A.layar === 'lpj') return layarLpj();
    return layarDaftar();
  }

  // ---------------------------------------------------------------- aksi pengajuan
  function mulaiPengajuan(id) {
    var U = window.LZUmp;
    if (!U) { A.galatForm = ['Pustaka formulir belum termuat, muat ulang halaman.']; gambar(); return; }
    A.galatForm = []; A.pesan = ''; A.editId = '';
    if (id) {
      var rec = cari(id);
      if (!rec || !rec.formulir) { A.galatForm = ['Pengajuan ini tidak punya formulir F-08.']; gambar(); return; }
      A.draf = U.bersihkan(salin(rec.formulir));
      A.editId = id;
    } else {
      A.draf = U.baru((A.data && A.data.hariIni) || new Date().toISOString().slice(0, 10));
      var k = A.data && A.data.kantor ? A.data.kantor : { nama: '', tipe: 'KLL' };
      A.draf.profil.tipe = k.tipe === 'ULL' ? 'ULL' : 'KLL';
      A.draf.profil.kll = String(k.nama || '').replace(/^\s*(KLL|ULL|KL)\b[\s:.\-]*/i, '').trim();
      A.editId = '';
    }
    A.layar = 'pengajuan';
    gambar();
  }
  function ubahPengajuan(el) {
    if (!A.draf || !el) return;
    var jalur = String(el.dataset.ump || '').split('.');
    var v = el.type === 'number' ? (window.LZUmp ? window.LZUmp.angka(el.value) : Number(el.value) || 0) : el.value;
    var o = A.draf;
    for (var i = 0; i < jalur.length - 1; i++) o = o[jalur[i]];
    if (o) o[jalur[jalur.length - 1]] = v;
    perbaruiTotalForm();
  }
  function ubahForm(el) {
    if (!A.draf || !el) return;
    if (el.dataset.form === 'gaji') { A.draf.gaji = el.checked; return; }
    if (el.dataset.form) { A.draf.form[el.dataset.form] = el.checked; gambar(); return; }
    if (el.dataset.lamp) {
      var p = el.dataset.lamp.split('.');
      A.draf[p[0]] = A.draf[p[0]] || {};
      A.draf[p[0]][p[1]] = el.checked;
    }
  }
  function ubahRek(el) { if (A.draf) { A.draf.profil.rek = el.value === 'manual' ? 'manual' : 'va'; gambar(); } }
  function perbaruiTotalForm() {
    var box = document.querySelector('.kl-card .ump-total-baris');
    if (!box || !A.draf) return;
    var html = totalFormHtml();
    var sementara = document.createElement('div');
    sementara.innerHTML = html;
    var baru = sementara.querySelector('.ump-total-baris');
    if (baru) box.parentNode.replaceChild(baru, box);
  }
  function simpanPengajuan() {
    if (!A.draf) return;
    var U = window.LZUmp;
    A.galatForm = []; A.pesan = '';
    if (U) {
      var p = U.periksa(A.draf);
      if (p.galat.length) { A.galatForm = p.galat.map(function (g) { return g.pesan; }); gambar(); return; }
    }
    var data = { sumber: 'pengajuan', pemohon: A.draf.profil.pemohon, formulir: salin(A.draf) };
    if (A.editId) data.id = A.editId;
    rpc('apiUmpKLPengajuanSimpan', [A.kode, data]).then(function (rec) {
      return rpc('apiUmpKLHalaman', [A.kode]).then(function (d) {
        A.data = d;
        A.aktif = salin(rec);
        A.layar = 'lpj';
        A.pesan = 'Pengajuan ' + (rec.nomor || '') + ' tersimpan. Lanjutkan mengisi rincian LPJ.';
        A.galatForm = [];
        gambar();
      });
    }).catch(function (err) { A.galatForm = [((err && err.message) || String(err))]; gambar(); });
  }

  // ------------------------------------------------------- aksi UangMuka -> LPJ
  function dariUangMuka(id) {
    A.galatForm = []; A.pesan = '';
    rpc('apiUmpKLPengajuanSimpan', [A.kode, { sumber: 'uangmuka', uangMukaId: id, tanggal: (A.data && A.data.hariIni) || '' }])
      .then(function (rec) {
        return rpc('apiUmpKLHalaman', [A.kode]).then(function (d) {
          A.data = d; A.aktif = salin(rec); A.layar = 'lpj';
          A.pesan = 'Pengajuan LPJ ' + (rec.nomor || '') + ' dibuat. Isi rincian penggunaan lalu kirim.';
          gambar();
        });
      }).catch(function (err) { A.galatForm = [((err && err.message) || String(err))]; gambar(); });
  }

  // ---------------------------------------------------------------- aksi LPJ
  function cari(id) {
    var list = (A.data && A.data.pengajuan) || [];
    for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(id)) return list[i];
    return null;
  }
  function bukaLpj(id) {
    var rec = cari(id);
    if (!rec) return;
    A.aktif = salin(rec);
    if (!Array.isArray(A.aktif.rincian)) A.aktif.rincian = [];
    A.layar = 'lpj'; A.pesan = ''; A.galatForm = []; A.unggah = null;
    gambar();
  }
  function kembali() { A.layar = 'daftar'; A.aktif = null; A.draf = null; A.editId = ''; A.pesan = ''; A.galatForm = []; A.unggah = null; gambar(); }
  function ubahAktif(f, v) {
    if (!A.aktif || A.aktif.status === 'diverifikasi') return;
    A.aktif[f] = v;
  }
  function ubahBaris(i, f, v, ulang) {
    if (!A.aktif || A.aktif.status === 'diverifikasi') return;
    var r = A.aktif.rincian[i];
    if (!r) return;
    if (f === 'nominal') { r[f] = window.LZUmp ? window.LZUmp.angka(v) : (Number(v) || 0); perbaruiRingkasan(); return; }
    if (f === 'dana') {
      /* lz-ui.js memanggil onchange dua kali (dispatchEvent + sel.onchange);
         nilai yang sama tidak boleh menggambar ulang dua kali. */
      if (r.dana === v) return;
      r.dana = v; r.pilar = '';
      if (ulang) gambar();
      return;
    }
    r[f] = v;
  }
  function perbaruiRingkasan() {
    if (!A.aktif) return;
    var total = totalRincian(A.aktif), nominal = Number(A.aktif.nominalDiajukan) || 0;
    var sisa = Math.max(0, nominal - total);
    var et = document.getElementById('ump_sum_total'), es = document.getElementById('ump_sum_sisa');
    var ew = document.getElementById('ump_sum_warn');
    if (et) { et.textContent = rp(total); et.className = total > nominal ? 'ump-lebih' : ''; }
    if (es) es.textContent = rp(sisa);
    if (ew) ew.style.display = total > nominal ? '' : 'none';
  }
  function tambahBaris() {
    if (!A.aktif || A.aktif.status === 'diverifikasi') return;
    A.aktif.rincian = A.aktif.rincian || [];
    A.aktif.rincian.push({
      id: 'r_' + Date.now().toString(36) + '_' + Math.floor(Math.random() * 1e6).toString(36),
      tanggal: (A.data && A.data.hariIni) || new Date().toISOString().slice(0, 10),
      uraian: '', nominal: 0, dana: 'infak_umum', pilar: '', nota: [], foto: []
    });
    A.galatForm = []; A.pesan = '';
    gambar();
  }
  function hapusBaris(i) {
    if (!A.aktif || A.aktif.status === 'diverifikasi') return;
    A.aktif.rincian.splice(i, 1);
    gambar();
  }

  // ---------------------------------------------------------------- berkas
  function bacaDataUrl(file) {
    return new Promise(function (ok, gagal) {
      var fr = new FileReader();
      fr.onload = function () { ok(String(fr.result || '')); };
      fr.onerror = function () { gagal(new Error('Berkas tidak bisa dibaca.')); };
      fr.readAsDataURL(file);
    });
  }
  function kecilkanGambar(file) {
    return bacaDataUrl(file).then(function (dataUrl) {
      return new Promise(function (ok, gagal) {
        var im = new Image();
        im.onload = function () {
          var w = im.naturalWidth || im.width, h = im.naturalHeight || im.height;
          if (!(w > 0 && h > 0)) { gagal(new Error('Gambar tidak bisa dibaca.')); return; }
          var maks = 1400;
          var k = Math.min(1, maks / Math.max(w, h));
          var ww = Math.max(1, Math.round(w * k)), hh = Math.max(1, Math.round(h * k));
          var c = document.createElement('canvas');
          c.width = ww; c.height = hh;
          var ctx = c.getContext('2d');
          ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, ww, hh);
          ctx.drawImage(im, 0, 0, ww, hh);
          ok({ nama: file.name || 'berkas.jpg', mime: 'image/jpeg', isi: c.toDataURL('image/jpeg', 0.82) });
        };
        im.onerror = function () { gagal(new Error('Gambar tidak bisa dibaca.')); };
        im.src = dataUrl;
      });
    });
  }
  function siapkanBerkas(file) {
    var mime = String(file.type || '').toLowerCase();
    if (/^image\//.test(mime)) {
      if (file.size > 20 * 1024 * 1024) return Promise.reject(new Error('Foto lebih dari 20 MB. Pilih foto yang lebih kecil.'));
      return kecilkanGambar(file);
    }
    if (mime === 'application/pdf') {
      if (file.size > 2.8 * 1024 * 1024) return Promise.reject(new Error('PDF lebih dari 2,8 MB. Perkecil dulu berkasnya.'));
      return bacaDataUrl(file).then(function (dataUrl) { return { nama: file.name || 'nota.pdf', mime: 'application/pdf', isi: dataUrl }; });
    }
    return Promise.reject(new Error('Format tidak didukung: hanya gambar (JPG/PNG/WEBP) atau PDF.'));
  }
  function pilihBerkas(input, i, jenis) {
    var files = [].slice.call((input && input.files) || []);
    if (input) input.value = '';
    if (!files.length || !A.aktif) return;
    var baris = A.aktif.rincian[i];
    if (!baris) return;
    baris[jenis] = baris[jenis] || [];
    if (baris[jenis].length + files.length > 12) { A.galatForm = ['Maksimal 12 berkas ' + (jenis === 'nota' ? 'nota/kwitansi' : 'foto kegiatan') + ' per baris.']; gambar(); return; }
    A.galatForm = [];
    A.unggah = { pesan: 'Mengunggah 0 dari ' + files.length + '...' };
    gambar();
    var urut = 0;
    function setStatus(t) { var x = document.getElementById('ump_unggah_status'); if (x) x.textContent = t; A.unggah = { pesan: t }; }
    function lanjut() {
      if (urut >= files.length) { A.unggah = null; A.pesan = 'Berkas terunggah. Tekan Simpan Draf atau Kirim LPJ untuk menyimpan rincian.'; gambar(); return; }
      var f = files[urut];
      setStatus('Mengunggah ' + (urut + 1) + ' dari ' + files.length + ': ' + (f.name || 'berkas'));
      siapkanBerkas(f).then(function (berkas) {
        return rpc('apiUmpKLBerkasUnggah', [A.kode, berkas]);
      }).then(function (meta) {
        baris[jenis].push(meta); urut++; lanjut();
      }).catch(function (err) {
        A.unggah = null; A.galatForm = [((err && err.message) || String(err))]; gambar();
      });
    }
    lanjut();
  }
  function hapusBerkas(i, jenis, j) {
    if (!A.aktif || A.aktif.status === 'diverifikasi') return;
    var r = A.aktif.rincian[i]; if (!r || !r[jenis]) return;
    r[jenis].splice(j, 1); gambar();
  }

  // ---------------------------------------------------------------- simpan/kirim LPJ
  function periksaKirim(rec) {
    var r = rec.rincian || [];
    if (!r.length) return 'Belum ada rincian penggunaan yang diisi.';
    if (!String(rec.pemohon || '').trim()) return 'Nama pemohon belum diisi.';
    var total = 0;
    for (var i = 0; i < r.length; i++) {
      var x = r[i];
      if (!x.tanggal) return 'Rincian ke-' + (i + 1) + ': tanggal belum diisi.';
      if (!String(x.uraian || '').trim()) return 'Rincian ke-' + (i + 1) + ': uraian belum diisi.';
      if (!(Number(x.nominal) > 0)) return 'Rincian ke-' + (i + 1) + ': nominal harus lebih dari 0.';
      if (!x.dana) return 'Rincian ke-' + (i + 1) + ': sumber dana belum dipilih.';
      if (x.dana === 'infak_terikat' && !x.pilar) return 'Rincian ke-' + (i + 1) + ': pilar Infak Terikat belum dipilih.';
      if (!(x.nota || []).length) return 'Rincian ke-' + (i + 1) + ': nota/kwitansi wajib dilampirkan.';
      total += Number(x.nominal) || 0;
    }
    if (total > (Number(rec.nominalDiajukan) || 0)) return 'Total rincian melebihi nominal yang diajukan.';
    return '';
  }
  function simpanLpj(kirim) {
    if (!A.aktif) return;
    if (A.aktif.status === 'diverifikasi') { A.galatForm = ['LPJ ini sudah diverifikasi dan tidak bisa diubah.']; gambar(); return; }
    A.galatForm = []; A.pesan = '';
    if (kirim) {
      var g = periksaKirim(A.aktif);
      if (g) { A.galatForm = [g]; gambar(); return; }
    }
    A.aktif.totalRincian = totalRincian(A.aktif);
    A.aktif.sisa = Math.max(0, (Number(A.aktif.nominalDiajukan) || 0) - A.aktif.totalRincian);
    rpc('apiUmpKLLpjSimpan', [A.kode, A.aktif.id, { rincian: A.aktif.rincian, kirim: kirim === true, pemohon: A.aktif.pemohon || '' }])
      .then(function (rec) {
        A.aktif = salin(rec);
        var list = (A.data && A.data.pengajuan) || [];
        var ketemu = false;
        for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(rec.id)) { list[i] = salin(rec); ketemu = true; break; }
        if (!ketemu && A.data) A.data.pengajuan.unshift(salin(rec));
        A.pesan = kirim ? 'LPJ terkirim. Menunggu verifikasi admin.' : 'Draf LPJ tersimpan.';
        gambar();
      }).catch(function (err) { A.galatForm = [((err && err.message) || String(err))]; gambar(); });
  }

  // ---------------------------------------------------------------- PDF
  function unduhBlob(blob, nama) {
    var u = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = u; a.download = nama;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(u); }, 30000);
  }
  function muatGambar(url) {
    return new Promise(function (ok, gagal) {
      var im = new Image();
      im.onload = function () { ok(im); };
      im.onerror = function () { gagal(new Error('Gambar tidak bisa dibaca.')); };
      im.src = url;
    });
  }
  function unduhPdf() {
    if (!A.aktif) return;
    if (!window.UmpLPJ) { A.galatForm = ['Pembuat PDF LPJ belum termuat, muat ulang halaman.']; gambar(); return; }
    var rec = salin(A.aktif);
    rec.totalRincian = totalRincian(rec);
    rec.sisa = Math.max(0, (Number(rec.nominalDiajukan) || 0) - rec.totalRincian);
    A.sibukPdf = true; A.galatForm = []; A.pesan = 'Menyiapkan PDF LPJ...';
    gambar();
    window.UmpLPJ.buatPdf(rec, {
      ambilBerkas: function (id) { return rpc('apiUmpKLBerkasAmbil', [A.kode, id]); },
      ttdGambar: (rec.formulir && rec.formulir.ttd && rec.formulir.ttd.jenis === 'digital') ? rec.formulir.ttd.gambar : ''
    }).then(function (blob) {
      unduhBlob(blob, window.UmpLPJ.namaBerkas(rec));
      A.sibukPdf = false; A.pesan = 'PDF LPJ siap diunduh.';
      gambar();
    }).catch(function (err) {
      A.sibukPdf = false; A.galatForm = [((err && err.message) || String(err))]; A.pesan = '';
      gambar();
    });
  }
  function unduhPdfById(id) {
    var rec = cari(id);
    if (!rec) return;
    A.aktif = salin(rec);
    if (!Array.isArray(A.aktif.rincian)) A.aktif.rincian = [];
    unduhPdf();
  }
  function unduhF08() {
    if (!A.aktif || !A.aktif.formulir) return;
    if (!window.LZUmp || !window.LZPdf) { A.galatForm = ['Pembuat PDF F-08 belum termuat, muat ulang halaman.']; gambar(); return; }
    var U = window.LZUmp;
    var s = U.bersihkan(salin(A.aktif.formulir));
    s.profil.pemohon = A.aktif.pemohon || s.profil.pemohon || '';
    var gambarTtd = (s.ttd.jenis === 'digital' && s.ttd.gambar) ? muatGambar(s.ttd.gambar) : Promise.resolve(null);
    gambarTtd.then(function (img) {
      var hal = U.halamanKanvas(s, function (w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, img);
      return window.LZPdf.buat(hal.map(function (c) { return c.toDataURL('image/jpeg', 0.92); }), { lebar: 595.28, tinggi: 841.89, margin: 0 });
    }).then(function (blob) {
      unduhBlob(blob, U.namaBerkas(s));
      A.pesan = 'PDF Formulir F-08 siap diunduh.';
      gambar();
    }).catch(function (err) { A.galatForm = [((err && err.message) || String(err))]; gambar(); });
  }
  function unduhF08ById(id) {
    var rec = cari(id);
    if (!rec || !rec.formulir) return;
    A.aktif = salin(rec);
    unduhF08();
  }

  window.UmpKL = {
    setKode: setKode,
    reset: reset,
    muat: muat,
    saatDibuka: saatDibuka,
    isi: isi,
    mulaiPengajuan: mulaiPengajuan,
    ubahPengajuan: ubahPengajuan,
    ubahForm: ubahForm,
    ubahRek: ubahRek,
    simpanPengajuan: simpanPengajuan,
    dariUangMuka: dariUangMuka,
    bukaLpj: bukaLpj,
    kembali: kembali,
    ubahAktif: ubahAktif,
    ubahBaris: ubahBaris,
    tambahBaris: tambahBaris,
    hapusBaris: hapusBaris,
    pilihBerkas: pilihBerkas,
    hapusBerkas: hapusBerkas,
    simpanLpj: simpanLpj,
    unduhPdf: unduhPdf,
    unduhPdfById: unduhPdfById,
    unduhF08: unduhF08,
    unduhF08ById: unduhF08ById,
    // untuk uji
    _keadaan: function () { return A; }
  };
})();
