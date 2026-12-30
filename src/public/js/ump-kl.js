/* js/ump-kl.js: tab "UMP & LPJ" di halaman /saldo-kl.html.
 *
 * Login memakai kode akses KL yang sama dengan saldo (kodeAksesKL). Semua data
 * disimpan di server lewat /api/rpc:
 *   apiUmpKLHalaman         membaca pengajuan, UangMuka 2027+ (dan 2026 bila
 *                            setelan menyalakan data lama), master formulir,
 *                            dan ringkasan saldo akhir / UMP / UMP belum LPJ
 *   apiUmpKLPengajuanSimpan menyimpan pengajuan F-08 A/B/C/D atau membuat
 *                            pengajuan LPJ dari baris UangMuka yang sudah ada
 *   apiUmpKLLpjSimpan       menyimpan draf / mengirim LPJ (rincian + lampiran)
 *   apiUmpKLBerkasUnggah    mengunggah satu berkas nota/kwitansi/foto
 *   apiUmpKLBerkasAmbil     mengambil isi berkas untuk PDF LPJ
 *
 * Tampilan mengikuti gaya saldo-kl.html (kelas .kl-card, .kl-input, .kl-btn).
 * Semua teks di-escape sebelum masuk HTML. Pilihan, isian wajib, tanda salah,
 * selubung loading, dan pop-up pesan memakai elemen yang disiapkan saldo-kl.html. */
(function () {
  'use strict';

  var A = {
    kode: '', data: null,
    layar: 'daftar',      // 'daftar' | 'pengajuan' | 'lpj'
    draf: null, editId: '',
    aktif: null,
    pesan: '', galatForm: [], unggah: null, sibukPdf: false,
    salah: {}, sibuk: false
  };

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
  function toast(pesan, salah) { if (typeof window.umpToast === 'function') window.umpToast(pesan, salah === true); }
  function sibukMulai(teks) { A.sibuk = true; if (window.umpSibuk && window.umpSibuk.mulai) window.umpSibuk.mulai(teks || 'Memuat...'); }
  function sibukSelesai() { A.sibuk = false; if (window.umpSibuk && window.umpSibuk.selesai) window.umpSibuk.selesai(); }

  function bintang() { return ' <span class="ump-bintang" aria-hidden="true">*</span>'; }
  /* Label dengan bintang dalam satu elemen: label .ump-form memakai flex kolom,
     jadi bintang yang terpisah akan jatuh ke baris sendiri di atas input. */
  function lbl(teks) { return '<span class="ump-lbl">' + e(teks) + bintang() + '</span>'; }
  function errKolom(k) { return A.salah[k] ? '<span class="ump-err-kolom">' + e(A.salah[k]) + '</span>' : ''; }
  function klsSalah(k) { return A.salah[k] ? ' ump-salah' : ''; }
  function bersihkanSalah(kunci) {
    if (!kunci) return;
    delete A.salah[kunci];
    try {
      var nodes = document.querySelectorAll('[data-ump-salah="' + String(kunci).replace(/"/g, '\\"') + '"]');
      for (var i = 0; i < nodes.length; i++) {
        nodes[i].classList.remove('ump-salah');
        var p = nodes[i].querySelector('.ump-err-kolom');
        if (p && p.parentNode) p.parentNode.removeChild(p);
      }
    } catch (err) {}
  }

  // ---------------------------------------------------------------- status & muat
  function setKode(kode) {
    var k = String(kode || '').trim().toUpperCase();
    if (k !== A.kode) {
      A.kode = k; A.data = null; A.layar = 'daftar'; A.draf = null; A.aktif = null; A.editId = '';
      A.pesan = ''; A.galatForm = []; A.unggah = null; A.salah = {};
    }
  }
  function reset() {
    A.kode = ''; A.data = null; A.layar = 'daftar'; A.draf = null; A.aktif = null; A.editId = '';
    A.pesan = ''; A.galatForm = []; A.unggah = null; A.sibukPdf = false; A.salah = {};
  }
  function muat() {
    if (!A.kode) return Promise.resolve(null);
    if (A.sibuk) return Promise.resolve(null);
    A.galatForm = [];
    sibukMulai('Memuat data UMP & LPJ...');
    return rpc('apiUmpKLHalaman', [A.kode]).then(function (d) {
      A.data = d; A.galatForm = []; A.salah = {};
      gambar(); sibukSelesai();
      return d;
    }).catch(function (err) {
      var m = (err && err.message) || String(err);
      A.galatForm = [m];
      gambar(); sibukSelesai();
      toast('Gagal memuat data UMP & LPJ: ' + m, true);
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
      var unik = [];
      A.galatForm.forEach(function (x) { if (unik.indexOf(x) < 0) unik.push(x); });
      h += '<div class="ump-galat" role="alert">' + unik.map(function (x) { return '<div>' + e(x) + '</div>'; }).join('') + '</div>';
    }
    if (A.pesan) h += '<div class="ump-pesan" role="status">' + e(A.pesan) + '</div>';
    return h;
  }

  function ringkasanHtml() {
    var r = (A.data && A.data.ringkasan) || {};
    var saldo = Number(r.saldoAkhir) || 0;
    var belum = Number(r.belumLpj) || 0;
    return '<div class="kl-card ump-ringkasan">'
      + '<div class="kl-label"><span class="dot"></span> Ringkasan<span class="n">tahun ' + e(r.tahun || '') + '</span></div>'
      + '<div class="ump-rek-angka">'
      + '<div><span>Saldo akhir</span><b class="' + (saldo < 0 ? 'ump-minus' : '') + '">' + e(rp(saldo)) + '</b></div>'
      + '<div><span>UMP</span><b>' + e(rp(r.umpKeluar)) + '</b></div>'
      + '<div><span>UMP belum LPJ</span><b class="' + (belum > 0 ? 'ump-lebih' : '') + '">' + e(rp(belum)) + '</b></div>'
      + '</div>'
      + '<p class="kl-note">UMP belum LPJ dihitung dari data LPJ: UMP keluar dikurangi LPJ yang sudah tercatat'
      + (Number(r.umpKembali) > 0 ? ' dan UMP dikembalikan (' + e(rp(r.umpKembali)) + ')' : '')
      + '. Total LPJ tercatat: <b>' + e(rp(r.sudahLpj)) + '</b>.</p>'
      + '</div>';
  }

  // ---------------------------------------------------------------- daftar
  function layarDaftar() {
    var d = A.data || {};
    var list = d.pengajuan || [];
    var h = ringkasanHtml();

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
      + '<input class="kl-input ump-nilai" type="number" inputmode="numeric" min="0" step="1" data-ump="a.' + i + '.jumlah" value="' + e(r.jumlah || '') + '" oninput="UmpKL.ubahIsianPengajuan(this)" aria-label="Jumlah F-08-A ' + e(nama) + '" placeholder="0">'
      + '<input class="kl-input ump-teks" type="text" data-ump="a.' + i + '.pilar" value="' + e(r.pilar || '') + '" oninput="UmpKL.ubahIsianPengajuan(this)" aria-label="Pilar atau program F-08-A ' + e(nama) + '" placeholder="Pilar / program" maxlength="48">'
      + '</div>';
  }
  function barisInputBC(j, i) {
    var r = A.draf[j][i] || { jumlah: 0, asnaf: '', rincian: '' };
    var nama = daftarPilar()[i] || ('Pilar ' + (i + 1));
    var kode = j.toUpperCase();
    return '<div class="ump-baris bc">'
      + '<span class="ump-no">' + (i + 1) + '</span>'
      + '<span class="ump-nm">' + e(nama) + '</span>'
      + '<input class="kl-input ump-nilai" type="number" inputmode="numeric" min="0" step="1" data-ump="' + j + '.' + i + '.jumlah" value="' + e(r.jumlah || '') + '" oninput="UmpKL.ubahIsianPengajuan(this)" aria-label="Jumlah F-08-' + kode + ' ' + e(nama) + '" placeholder="0">'
      + '<input class="kl-input ump-teks" type="text" data-ump="' + j + '.' + i + '.asnaf" value="' + e(r.asnaf || '') + '" oninput="UmpKL.ubahIsianPengajuan(this)" aria-label="Asnaf F-08-' + kode + ' ' + e(nama) + '" placeholder="Asnaf" maxlength="30">'
      + '<input class="kl-input ump-teks" type="text" data-ump="' + j + '.' + i + '.rincian" value="' + e(r.rincian || '') + '" oninput="UmpKL.ubahIsianPengajuan(this)" aria-label="Rincian F-08-' + kode + ' ' + e(nama) + '" placeholder="Rincian" maxlength="48">'
      + '</div>';
  }
  function barisInputD(i) {
    var r = A.draf.d[i] || { jumlah: 0, rincian: '' };
    var nama = daftarBiaya()[i] || ('Biaya ' + (i + 1));
    return '<div class="ump-baris d">'
      + '<span class="ump-no">' + (i + 1) + '</span>'
      + '<span class="ump-nm">' + e(nama) + '</span>'
      + '<input class="kl-input ump-nilai" type="number" inputmode="numeric" min="0" step="1" data-ump="d.' + i + '.jumlah" value="' + e(r.jumlah || '') + '" oninput="UmpKL.ubahIsianPengajuan(this)" aria-label="Jumlah F-08-D ' + e(nama) + '" placeholder="0">'
      + '<input class="kl-input ump-teks" type="text" data-ump="d.' + i + '.rincian" value="' + e(r.rincian || '') + '" oninput="UmpKL.ubahIsianPengajuan(this)" aria-label="Rincian F-08-D ' + e(nama) + '" placeholder="Rincian" maxlength="48">'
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

  function nilaiSalahForm(k) {
    if (!A.salah[k]) return '';
    return '<div class="ump-err-kolom" style="margin:4px 0 8px">' + e(A.salah[k]) + '</div>';
  }

  function layarPengajuan() {
    var s = A.draf;
    var h = '<div class="kl-card"><div class="kl-label"><span class="dot"></span> ' + (A.editId ? 'Ubah' : 'Buat') + ' Pengajuan UMP<span class="n">Formulir F-08 A/B/C/D</span></div>'
      + '<button type="button" class="kl-ganti" onclick="UmpKL.kembali()">Kembali ke daftar</button></div>';
    h += pesanHtml();

    h += '<div class="kl-card"><div class="kl-label"><span class="dot"></span> Data Pengajuan</div><div class="ump-form">'
      + '<label>Kantor<input class="kl-input" value="' + e(namaKantor()) + '" readonly></label>'
      + '<label class="' + (A.salah['profil.pemohon'] ? 'ump-salah' : '') + '" data-ump-salah="profil.pemohon">' + lbl('Nama pemohon')
      + '<input class="kl-input" type="text" data-ump="profil.pemohon" value="' + e(s.profil.pemohon || '') + '" oninput="UmpKL.ubahIsianPengajuan(this)" maxlength="60" autocomplete="off">' + errKolom('profil.pemohon') + '</label>'
      + '<label class="' + (A.salah['tanggal'] ? 'ump-salah' : '') + '" data-ump-salah="tanggal">' + lbl('Tanggal pengajuan')
      + '<input class="kl-input" type="date" data-ump="tanggal" value="' + e(s.tanggal || '') + '" oninput="UmpKL.ubahIsianPengajuan(this)" onchange="UmpKL.ubahIsianPengajuan(this)">' + errKolom('tanggal') + '</label>'
      + '</div></div>';

    h += '<div class="kl-card"><div class="kl-label"><span class="dot"></span> Formulir yang diajukan' + bintang() + '</div>'
      + nilaiSalahForm('form')
      + '<div class="ump-pilih' + (A.salah['form'] ? ' ump-salah' : '') + '" data-ump-salah="form">';
    [['a', 'F-08-A', 'Usulan Zakat (non amil) per asnaf'], ['b', 'F-08-B', 'Usulan Infak Terikat (non amil) per pilar'],
      ['c', 'F-08-C', 'Usulan Infak Umum (non amil) per pilar'], ['d', 'F-08-D', 'Operasional KLL/ULL (9 pos biaya)']]
      .forEach(function (x) {
        h += '<label class="ump-cek"><input type="checkbox" data-form="' + x[0] + '"' + (s.form[x[0]] ? ' checked' : '') + ' onchange="UmpKL.ubahForm(this)">'
          + '<span><b>' + x[1] + '</b> ' + e(x[2]) + '</span></label>';
      });
    h += '</div>' + totalFormHtml() + '</div>';

    if (s.form.a) {
      h += '<div class="kl-card' + (A.salah['form.a'] ? ' ump-kartu-salah' : '') + '"><div class="kl-label"><span class="dot"></span> F-08-A · Usulan Zakat (non amil)<span class="n">per asnaf · isi minimal 1 baris' + bintang() + '</span></div>'
        + nilaiSalahForm('form.a')
        + s.a.map(function (_, i) { return barisInputA(i); }).join('')
        + '<div class="ump-lampiran"><span>Bersama ini kami lampirkan:</span>'
        + '<label class="ump-cek"><input type="checkbox" data-lamp="lampiranA.lengkap"' + (s.lampiranA && s.lampiranA.lengkap ? ' checked' : '') + ' onchange="UmpKL.ubahForm(this)"> <span>Formulir pengajuan lengkap</span></label>'
        + '<label class="ump-cek"><input type="checkbox" data-lamp="lampiranA.proposal"' + (s.lampiranA && s.lampiranA.proposal ? ' checked' : '') + ' onchange="UmpKL.ubahForm(this)"> <span>Proposal Program</span></label></div>'
        + '</div>';
    }
    if (s.form.b) {
      h += '<div class="kl-card' + (A.salah['form.b'] ? ' ump-kartu-salah' : '') + '"><div class="kl-label"><span class="dot"></span> F-08-B · Usulan Infak Terikat (non amil)<span class="n">per pilar · isi minimal 1 baris' + bintang() + '</span></div>'
        + nilaiSalahForm('form.b')
        + s.b.map(function (_, i) { return barisInputBC('b', i); }).join('')
        + '<div class="ump-lampiran"><span>Bersama ini kami lampirkan:</span>'
        + '<label class="ump-cek"><input type="checkbox" data-lamp="lampiranB.lengkap"' + (s.lampiranB && s.lampiranB.lengkap ? ' checked' : '') + ' onchange="UmpKL.ubahForm(this)"> <span>Formulir pengajuan lengkap</span></label>'
        + '<label class="ump-cek"><input type="checkbox" data-lamp="lampiranB.proposal"' + (s.lampiranB && s.lampiranB.proposal ? ' checked' : '') + ' onchange="UmpKL.ubahForm(this)"> <span>Proposal Program</span></label></div>'
        + '</div>';
    }
    if (s.form.c) {
      h += '<div class="kl-card' + (A.salah['form.c'] ? ' ump-kartu-salah' : '') + '"><div class="kl-label"><span class="dot"></span> F-08-C · Usulan Infak Umum (non amil)<span class="n">per pilar · isi minimal 1 baris' + bintang() + '</span></div>'
        + nilaiSalahForm('form.c')
        + s.c.map(function (_, i) { return barisInputBC('c', i); }).join('')
        + '</div>';
    }
    if (s.form.d) {
      h += '<div class="kl-card' + (A.salah['form.d'] ? ' ump-kartu-salah' : '') + '"><div class="kl-label"><span class="dot"></span> F-08-D · Pengajuan Operasional ' + e(s.profil.tipe || 'KLL') + '<span class="n">9 pos biaya · isi minimal 1 baris' + bintang() + '</span></div>'
        + nilaiSalahForm('form.d')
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
        + '<label class="' + (A.salah['profil.bank'] ? 'ump-salah' : '') + '" data-ump-salah="profil.bank">' + lbl('Nama bank')
        + '<input class="kl-input" type="text" data-ump="profil.bank" value="' + e(s.profil.bank || '') + '" oninput="UmpKL.ubahIsianPengajuan(this)" maxlength="60" autocomplete="off">' + errKolom('profil.bank') + '</label>'
        + '<label class="' + (A.salah['profil.rekening'] ? 'ump-salah' : '') + '" data-ump-salah="profil.rekening">' + lbl('Nomor rekening')
        + '<input class="kl-input" type="text" inputmode="numeric" data-ump="profil.rekening" value="' + e(s.profil.rekening || '') + '" oninput="UmpKL.ubahIsianPengajuan(this)" maxlength="30" autocomplete="off">' + errKolom('profil.rekening') + '</label>'
        + '<label class="' + (A.salah['profil.atasNama'] ? 'ump-salah' : '') + '" data-ump-salah="profil.atasNama">' + lbl('Atas nama')
        + '<input class="kl-input" type="text" data-ump="profil.atasNama" value="' + e(s.profil.atasNama || '') + '" oninput="UmpKL.ubahIsianPengajuan(this)" maxlength="60" autocomplete="off">' + errKolom('profil.atasNama') + '</label>'
        + '</div>' : '')
      + '</div>';

    h += '<div class="kl-card"><div class="ump-aksi-kiri">'
      + '<button type="button" class="kl-btn kl-btn-garis" onclick="UmpKL.kembali()">Batal</button>'
      + '<button type="button" class="kl-btn" onclick="UmpKL.simpanPengajuan()"' + (A.sibuk ? ' disabled' : '') + '>' + (A.sibuk ? 'Menyimpan...' : 'Simpan Pengajuan &amp; Isi LPJ') + '</button>'
      + '</div><p class="kl-note">Kolom bertanda <span class="ump-bintang">*</span> wajib diisi. Pengajuan langsung tersimpan di sistem dan bisa dilanjutkan ke rincian LPJ. Tidak perlu menunggu persetujuan admin.</p></div>';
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
    var danaOpsi = daftarDana().map(function (x) {
      return '<option value="' + e(x.kode) + '"' + (r.dana === x.kode ? ' selected' : '') + '>' + e(x.label) + '</option>';
    }).join('');
    var pilarOpsi = daftarPilar().map(function (p) {
      return '<option value="' + e(p) + '"' + (r.pilar === p ? ' selected' : '') + '>' + e(p) + '</option>';
    }).join('');
    var perluPilar = r.dana === 'infak_terikat';
    var k = function (f) { return 'r.' + i + '.' + f; };
    return '<div class="ump-rincian" data-id="' + e(r.id || '') + '">'
      + '<div class="ump-rincian-kepala"><b>Rincian #' + (i + 1) + '</b>'
      + '<button type="button" class="kl-ganti kl-ganti-kecil" onclick="UmpKL.hapusBaris(' + i + ')">Hapus baris</button>'
      + '</div>'
      + '<div class="ump-form">'
      + '<label class="' + (A.salah[k('tanggal')] ? 'ump-salah' : '') + '" data-ump-salah="' + k('tanggal') + '">' + lbl('Tanggal')
      + '<input class="kl-input" type="date" value="' + e(r.tanggal || '') + '" oninput="UmpKL.ubahBaris(' + i + ',\'tanggal\',this.value,false,this)" onchange="UmpKL.ubahBaris(' + i + ',\'tanggal\',this.value,false,this)">' + errKolom(k('tanggal')) + '</label>'
      + '<label class="' + (A.salah[k('nominal')] ? 'ump-salah' : '') + '" data-ump-salah="' + k('nominal') + '">' + lbl('Nominal')
      + '<input class="kl-input" type="number" inputmode="numeric" min="0" step="1" value="' + e(r.nominal || '') + '" oninput="UmpKL.ubahBaris(' + i + ',\'nominal\',this.value,false,this)">' + errKolom(k('nominal')) + '</label>'
      + '<label class="lebar ' + (A.salah[k('uraian')] ? 'ump-salah' : '') + '" data-ump-salah="' + k('uraian') + '">' + lbl('Uraian')
      + '<input class="kl-input" type="text" value="' + e(r.uraian || '') + '" maxlength="300" oninput="UmpKL.ubahBaris(' + i + ',\'uraian\',this.value,false,this)" placeholder="Contoh: Pembayaran biaya operasional ambulans">' + errKolom(k('uraian')) + '</label>'
      + '<label class="' + (A.salah[k('dana')] ? 'ump-salah' : '') + '" data-ump-salah="' + k('dana') + '">' + lbl('Sumber Dana')
      + '<select class="kl-input" id="ump_dana_' + i + '" onchange="UmpKL.ubahBaris(' + i + ',\'dana\',this.value,true,this)">' + danaOpsi + '</select>' + errKolom(k('dana')) + '</label>'
      + (perluPilar
        ? '<label class="' + (A.salah[k('pilar')] ? 'ump-salah' : '') + '" data-ump-salah="' + k('pilar') + '">' + lbl('Pilar Infak Terikat')
          + '<select class="kl-input" id="ump_pilar_' + i + '" onchange="UmpKL.ubahBaris(' + i + ',\'pilar\',this.value,false,this)">'
          + '<option value="">Pilih pilar</option>' + pilarOpsi + '</select>' + errKolom(k('pilar')) + '</label>'
        : '')
      + '</div>'
      + '<div class="ump-lampiran-baris">'
      + '<div class="ump-lampiran-kolom' + (A.salah[k('nota')] ? ' ump-salah' : '') + '" data-ump-salah="' + k('nota') + '"><div class="ump-lampiran-judul">Nota / Kwitansi' + bintang() + ' <span class="ump-wajib">(wajib, minimal 1)</span></div>'
      + errKolom(k('nota'))
      + '<div class="ump-berkas-daftar">' + berkasHtml(i, 'nota') + '</div>'
      + '<label class="kl-ganti kl-ganti-kecil ump-pilih-berkas">Tambah nota / kwitansi'
      + '<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple onchange="UmpKL.pilihBerkas(this,' + i + ',\'nota\')"></label>'
      + '</div>'
      + '<div class="ump-lampiran-kolom' + (A.salah[k('foto')] ? ' ump-salah' : '') + '" data-ump-salah="' + k('foto') + '"><div class="ump-lampiran-judul">Foto Kegiatan <span class="ump-opsional">(opsional)</span></div>'
      + errKolom(k('foto'))
      + '<div class="ump-berkas-daftar">' + berkasHtml(i, 'foto') + '</div>'
      + '<label class="kl-ganti kl-ganti-kecil ump-pilih-berkas">Tambah foto kegiatan'
      + '<input type="file" accept="image/jpeg,image/png,image/webp,application/pdf" multiple onchange="UmpKL.pilihBerkas(this,' + i + ',\'foto\')"></label>'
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
        ? '<div class="ump-form" style="margin-top:8px"><label class="lebar' + (A.salah['lpj.pemohon'] ? ' ump-salah' : '') + '" data-ump-salah="lpj.pemohon">' + lbl('Nama pemohon')
          + '<input class="kl-input" type="text" value="' + e(rec.pemohon || '') + '" oninput="UmpKL.ubahAktif(\'pemohon\',this.value)" maxlength="60" autocomplete="off">' + errKolom('lpj.pemohon') + '</label></div>'
        : '<div class="ump-rek-meta">Pemohon: <b>' + e(rec.pemohon || '-') + '</b></div>')
      + ringkasAktifHtml()
      + '<div class="ump-aksi-kiri">'
      + '<button type="button" class="kl-btn kl-btn-garis kl-btn-kecil" onclick="UmpKL.kembali()">Kembali ke daftar</button>'
      + (rec.sumber === 'pengajuan' ? '<button type="button" class="kl-btn kl-btn-garis kl-btn-kecil" onclick="UmpKL.unduhF08()"' + (A.sibukPdf ? ' disabled' : '') + '>Unduh Formulir F-08</button>' : '')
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
        + '</div><p class="kl-note">Kolom bertanda <span class="ump-bintang">*</span> wajib diisi. Total rincian boleh kurang dari nominal yang diajukan; sisanya tampil sebagai "Sisa belum di-LPJ". Total tidak boleh melebihi nominal yang diajukan. Setiap baris wajib memiliki nota/kwitansi sebelum dikirim.</p></div>';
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

  // ---------------------------------------------------------------- validasi
  function periksaPengajuan() {
    A.salah = {};
    var s = A.draf || {};
    var t = function (a) { return (a || []).reduce(function (x, r) { return x + (Number(r && r.jumlah) || 0); }, 0); };
    if (!String((s.profil && s.profil.pemohon) || '').trim()) A.salah['profil.pemohon'] = 'Nama pemohon wajib diisi.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s.tanggal || ''))) A.salah['tanggal'] = 'Tanggal pengajuan wajib diisi.';
    if (!s.form || (!s.form.a && !s.form.b && !s.form.c && !s.form.d)) A.salah['form'] = 'Pilih minimal satu formulir (F-08-A/B/C/D).';
    ['a', 'b', 'c', 'd'].forEach(function (k) {
      if (s.form && s.form[k] && t(s[k]) <= 0) A.salah['form.' + k] = 'F-08-' + k.toUpperCase() + ': isi jumlah minimal satu baris.';
    });
    if (s.profil && s.profil.rek === 'manual') {
      if (!String(s.profil.bank || '').trim()) A.salah['profil.bank'] = 'Nama bank wajib diisi.';
      if (!String(s.profil.rekening || '').trim()) A.salah['profil.rekening'] = 'Nomor rekening wajib diisi.';
      else if (!/^\d[\d .-]{3,}$/.test(String(s.profil.rekening))) A.salah['profil.rekening'] = 'Nomor rekening hanya boleh berisi angka.';
      if (!String(s.profil.atasNama || '').trim()) A.salah['profil.atasNama'] = 'Atas nama wajib diisi.';
    }
    var out = [];
    Object.keys(A.salah).forEach(function (k) { out.push(A.salah[k]); });
    return out;
  }

  function validasiLpj(rec) {
    A.salah = {};
    var list = (rec && rec.rincian) || [];
    if (!String((rec && rec.pemohon) || '').trim()) A.salah['lpj.pemohon'] = 'Nama pemohon wajib diisi.';
    if (!list.length) A.salah['lpj.rincian'] = 'Belum ada rincian penggunaan yang diisi.';
    var total = 0;
    list.forEach(function (x, i) {
      var p = 'r.' + i + '.';
      if (!x.tanggal) A.salah[p + 'tanggal'] = 'Tanggal wajib diisi.';
      if (!String(x.uraian || '').trim()) A.salah[p + 'uraian'] = 'Uraian wajib diisi.';
      if (!(Number(x.nominal) > 0)) A.salah[p + 'nominal'] = 'Nominal harus lebih dari 0.';
      if (!x.dana) A.salah[p + 'dana'] = 'Sumber dana wajib dipilih.';
      if (x.dana === 'infak_terikat' && !x.pilar) A.salah[p + 'pilar'] = 'Pilar Infak Terikat wajib dipilih.';
      if (!(x.nota || []).length) A.salah[p + 'nota'] = 'Nota/kwitansi wajib dilampirkan minimal 1.';
      total += Number(x.nominal) || 0;
    });
    if (total > (Number(rec && rec.nominalDiajukan) || 0)) A.salah['lpj.total'] = 'Total rincian melebihi nominal yang diajukan.';
    var out = [];
    Object.keys(A.salah).forEach(function (k) { out.push(A.salah[k]); });
    return out;
  }

  function terapkanGalatServer(msg) {
    if (A.layar === 'pengajuan') {
      if (/pemohon/i.test(msg)) A.salah['profil.pemohon'] = msg;
      else if (/tanggal/i.test(msg)) A.salah['tanggal'] = msg;
      else if (/minimal satu formulir/i.test(msg)) A.salah['form'] = msg;
      else if (/F-08-A/i.test(msg)) A.salah['form.a'] = msg;
      else if (/F-08-B/i.test(msg)) A.salah['form.b'] = msg;
      else if (/F-08-C/i.test(msg)) A.salah['form.c'] = msg;
      else if (/F-08-D/i.test(msg)) A.salah['form.d'] = msg;
      else if (/bank/i.test(msg)) A.salah['profil.bank'] = msg;
      else if (/Nomor rekening/i.test(msg)) A.salah['profil.rekening'] = msg;
      else if (/pemilik rekening|atas nama/i.test(msg)) A.salah['profil.atasNama'] = msg;
    } else if (A.layar === 'lpj') {
      if (/pemohon/i.test(msg)) A.salah['lpj.pemohon'] = msg;
      else if (/melebihi nominal/i.test(msg)) A.salah['lpj.total'] = msg;
      else {
        var m = /Rincian ke-(\d+)/i.exec(msg);
        if (m) {
          var i = Number(m[1]) - 1;
          if (/tanggal/i.test(msg)) A.salah['r.' + i + '.tanggal'] = msg;
          else if (/uraian/i.test(msg)) A.salah['r.' + i + '.uraian'] = msg;
          else if (/nominal/i.test(msg)) A.salah['r.' + i + '.nominal'] = msg;
          else if (/dana/i.test(msg)) A.salah['r.' + i + '.dana'] = msg;
          else if (/pilar/i.test(msg)) A.salah['r.' + i + '.pilar'] = msg;
          else if (/nota/i.test(msg)) A.salah['r.' + i + '.nota'] = msg;
        }
      }
    }
  }

  // ---------------------------------------------------------------- aksi pengajuan
  function mulaiPengajuan(id) {
    var U = window.LZUmp;
    if (!U) { A.galatForm = ['Pustaka formulir belum termuat, muat ulang halaman.']; toast('Pustaka formulir belum termuat.', true); gambar(); return; }
    A.galatForm = []; A.pesan = ''; A.editId = ''; A.salah = {};
    if (id) {
      var rec = cari(id);
      if (!rec || !rec.formulir) { A.galatForm = ['Pengajuan ini tidak punya formulir F-08.']; toast('Pengajuan ini tidak punya formulir F-08.', true); gambar(); return; }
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
  /* Tombol "Ubah Formulir": membuka pengajuan tersimpan di layar isian.
     (Dulu nama ini bertabrakan dengan penangan input, sehingga tombol
     melempar galat dan tidak membuka apa-apa.) */
  function ubahPengajuan(id) { mulaiPengajuan(id); }

  function ubahIsianPengajuan(el) {
    if (!A.draf || !el) return;
    var kunci = String(el.dataset.ump || '');
    var jalur = kunci.split('.');
    var v = el.type === 'number' ? (window.LZUmp ? window.LZUmp.angka(el.value) : Number(el.value) || 0) : el.value;
    var o = A.draf;
    for (var i = 0; i < jalur.length - 1; i++) o = o[jalur[i]];
    if (o) o[jalur[jalur.length - 1]] = v;
    bersihkanSalah(kunci);
    /* Mengisi salah satu baris F-08 membatalkan tanda merah section-nya. */
    if (jalur.length >= 2 && /^[abcd]$/.test(jalur[0])) bersihkanSalah('form.' + jalur[0]);
    perbaruiTotalForm();
  }
  function ubahForm(el) {
    if (!A.draf || !el) return;
    if (el.dataset.form === 'gaji') { A.draf.gaji = el.checked; return; }
    if (el.dataset.form) {
      A.draf.form[el.dataset.form] = el.checked;
      delete A.salah['form']; delete A.salah['form.' + el.dataset.form];
      gambar(); return;
    }
    if (el.dataset.lamp) {
      var p = el.dataset.lamp.split('.');
      A.draf[p[0]] = A.draf[p[0]] || {};
      A.draf[p[0]][p[1]] = el.checked;
    }
  }
  function ubahRek(el) {
    if (!A.draf) return;
    A.draf.profil.rek = el.value === 'manual' ? 'manual' : 'va';
    if (A.draf.profil.rek !== 'manual') { delete A.salah['profil.bank']; delete A.salah['profil.rekening']; delete A.salah['profil.atasNama']; }
    gambar();
  }
  function perbaruiTotalForm() {
    var box = document.querySelector('.kl-card .ump-total-baris');
    if (!box || !A.draf) return;
    var sementara = document.createElement('div');
    sementara.innerHTML = totalFormHtml();
    var baru = sementara.querySelector('.ump-total-baris');
    if (baru) box.parentNode.replaceChild(baru, box);
  }
  function simpanPengajuan() {
    if (!A.draf || A.sibuk) return;
    A.galatForm = []; A.pesan = '';
    var galat = periksaPengajuan();
    if (galat.length) {
      A.galatForm = galat;
      toast('Isian belum lengkap. Periksa kolom bertanda merah.', true);
      gambar();
      return;
    }
    var data = { sumber: 'pengajuan', pemohon: A.draf.profil.pemohon, formulir: salin(A.draf) };
    if (A.editId) data.id = A.editId;
    sibukMulai(A.editId ? 'Menyimpan perubahan pengajuan...' : 'Menyimpan pengajuan...');
    rpc('apiUmpKLPengajuanSimpan', [A.kode, data]).then(function (rec) {
      return rpc('apiUmpKLHalaman', [A.kode]).then(function (d) {
        A.data = d;
        A.aktif = salin(rec);
        A.layar = 'lpj';
        A.pesan = '';
        A.galatForm = []; A.salah = {};
        gambar(); sibukSelesai();
        toast('Pengajuan ' + (rec.nomor || '') + ' berhasil disimpan. Lanjutkan mengisi rincian LPJ.', false);
      });
    }).catch(function (err) {
      var m = (err && err.message) || String(err);
      terapkanGalatServer(m);
      A.galatForm = [m];
      gambar(); sibukSelesai();
      toast('Gagal menyimpan pengajuan: ' + m, true);
    });
  }

  // ------------------------------------------------------- aksi UangMuka -> LPJ
  function dariUangMuka(id) {
    if (A.sibuk) return;
    A.galatForm = []; A.pesan = ''; A.salah = {};
    sibukMulai('Menyiapkan LPJ dari Uang Muka...');
    rpc('apiUmpKLPengajuanSimpan', [A.kode, { sumber: 'uangmuka', uangMukaId: id, tanggal: (A.data && A.data.hariIni) || '' }])
      .then(function (rec) {
        return rpc('apiUmpKLHalaman', [A.kode]).then(function (d) {
          A.data = d; A.aktif = salin(rec); A.layar = 'lpj'; A.galatForm = []; A.salah = {};
          gambar(); sibukSelesai();
          toast('Pengajuan LPJ ' + (rec.nomor || '') + ' berhasil dibuat. Isi rincian penggunaan lalu kirim.', false);
        });
      }).catch(function (err) {
        var m = (err && err.message) || String(err);
        A.galatForm = [m]; gambar(); sibukSelesai();
        toast('Gagal membuat LPJ dari Uang Muka: ' + m, true);
      });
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
    A.layar = 'lpj'; A.pesan = ''; A.galatForm = []; A.unggah = null; A.salah = {};
    gambar();
  }
  function kembali() { A.layar = 'daftar'; A.aktif = null; A.draf = null; A.editId = ''; A.pesan = ''; A.galatForm = []; A.unggah = null; A.salah = {}; gambar(); }
  function ubahAktif(f, v) {
    if (!A.aktif || A.aktif.status === 'diverifikasi') return;
    A.aktif[f] = v;
    bersihkanSalah('lpj.' + f);
  }
  function ubahBaris(i, f, v, ulang, el) {
    if (!A.aktif || A.aktif.status === 'diverifikasi') return;
    var r = A.aktif.rincian[i];
    if (!r) return;
    bersihkanSalah('r.' + i + '.' + f);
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
    A.galatForm = []; A.pesan = ''; A.salah = {};
    gambar();
  }
  function hapusBaris(i) {
    if (!A.aktif || A.aktif.status === 'diverifikasi') return;
    A.aktif.rincian.splice(i, 1);
    A.salah = {};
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
    if (baris[jenis].length + files.length > 12) {
      var mm = 'Maksimal 12 berkas ' + (jenis === 'nota' ? 'nota/kwitansi' : 'foto kegiatan') + ' per baris.';
      A.salah['r.' + i + '.' + jenis] = mm; A.galatForm = [mm]; gambar();
      toast(mm, true);
      return;
    }
    A.salah = {}; A.galatForm = [];
    var urut = 0, berhasil = 0;
    sibukMulai('Mengunggah 0 dari ' + files.length + '...');
    function lanjut() {
      if (urut >= files.length) {
        A.unggah = null;
        gambar(); sibukSelesai();
        toast(berhasil + ' berkas berhasil diunggah. Jangan lupa Simpan Draf atau Kirim LPJ.', false);
        return;
      }
      var f = files[urut];
      if (window.umpSibuk && window.umpSibuk.mulai) window.umpSibuk.mulai('Mengunggah ' + (urut + 1) + ' dari ' + files.length + ': ' + (f.name || 'berkas'));
      siapkanBerkas(f).then(function (berkas) {
        return rpc('apiUmpKLBerkasUnggah', [A.kode, berkas]);
      }).then(function (meta) {
        baris[jenis].push(meta); berhasil++; urut++; lanjut();
      }).catch(function (err) {
        var m = (err && err.message) || String(err);
        A.salah['r.' + i + '.' + jenis] = m; A.galatForm = [m];
        gambar(); sibukSelesai();
        toast('Gagal mengunggah ' + (f.name || 'berkas') + ': ' + m, true);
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
  function simpanLpj(kirim) {
    if (!A.aktif || A.sibuk) return;
    if (A.aktif.status === 'diverifikasi') {
      A.galatForm = ['LPJ ini sudah diverifikasi dan tidak bisa diubah.'];
      toast('LPJ ini sudah diverifikasi dan tidak bisa diubah.', true);
      gambar(); return;
    }
    A.galatForm = []; A.pesan = '';
    var galat = validasiLpj(A.aktif);
    if (galat.length) {
      A.galatForm = galat;
      toast((kirim ? 'Gagal mengirim LPJ. ' : 'Gagal menyimpan draf. ') + 'Periksa kolom bertanda merah.', true);
      gambar();
      return;
    }
    A.aktif.totalRincian = totalRincian(A.aktif);
    A.aktif.sisa = Math.max(0, (Number(A.aktif.nominalDiajukan) || 0) - A.aktif.totalRincian);
    sibukMulai(kirim ? 'Mengirim LPJ...' : 'Menyimpan draf LPJ...');
    rpc('apiUmpKLLpjSimpan', [A.kode, A.aktif.id, { rincian: A.aktif.rincian, kirim: kirim === true, pemohon: A.aktif.pemohon || '' }])
      .then(function (rec) {
        A.aktif = salin(rec);
        var list = (A.data && A.data.pengajuan) || [];
        var ketemu = false;
        for (var i = 0; i < list.length; i++) if (String(list[i].id) === String(rec.id)) { list[i] = salin(rec); ketemu = true; break; }
        if (!ketemu && A.data) A.data.pengajuan.unshift(salin(rec));
        A.salah = {};
        gambar(); sibukSelesai();
        toast(kirim ? 'LPJ berhasil dikirim. Menunggu verifikasi admin.' : 'Draf LPJ berhasil disimpan.', false);
      }).catch(function (err) {
        var m = (err && err.message) || String(err);
        terapkanGalatServer(m);
        A.galatForm = [m];
        gambar(); sibukSelesai();
        toast('Gagal menyimpan LPJ: ' + m, true);
      });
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
    if (!A.aktif || A.sibukPdf) return;
    if (!window.UmpLPJ) {
      A.galatForm = ['Pembuat PDF LPJ belum termuat, muat ulang halaman.'];
      toast('Pembuat PDF LPJ belum termuat.', true);
      gambar(); return;
    }
    var rec = salin(A.aktif);
    rec.totalRincian = totalRincian(rec);
    rec.sisa = Math.max(0, (Number(rec.nominalDiajukan) || 0) - rec.totalRincian);
    A.sibukPdf = true; A.galatForm = []; A.pesan = '';
    sibukMulai('Menyiapkan PDF LPJ...');
    gambar();
    window.UmpLPJ.buatPdf(rec, {
      ambilBerkas: function (id) { return rpc('apiUmpKLBerkasAmbil', [A.kode, id]); },
      ttdGambar: (rec.formulir && rec.formulir.ttd && rec.formulir.ttd.jenis === 'digital') ? rec.formulir.ttd.gambar : ''
    }).then(function (blob) {
      unduhBlob(blob, window.UmpLPJ.namaBerkas(rec));
      A.sibukPdf = false;
      gambar(); sibukSelesai();
      toast('PDF LPJ berhasil dibuat dan diunduh.', false);
    }).catch(function (err) {
      var m = (err && err.message) || String(err);
      A.sibukPdf = false; A.galatForm = [m]; A.pesan = '';
      gambar(); sibukSelesai();
      toast('Gagal membuat PDF LPJ: ' + m, true);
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
    if (!window.LZUmp || !window.LZPdf) {
      A.galatForm = ['Pembuat PDF F-08 belum termuat, muat ulang halaman.'];
      toast('Pembuat PDF F-08 belum termuat.', true);
      gambar(); return;
    }
    var U = window.LZUmp;
    var s = U.bersihkan(salin(A.aktif.formulir));
    s.profil.pemohon = A.aktif.pemohon || s.profil.pemohon || '';
    A.sibukPdf = true; A.galatForm = [];
    sibukMulai('Menyiapkan PDF Formulir F-08...');
    gambar();
    var gambarTtd = (s.ttd.jenis === 'digital' && s.ttd.gambar) ? muatGambar(s.ttd.gambar) : Promise.resolve(null);
    gambarTtd.then(function (img) {
      var hal = U.halamanKanvas(s, function (w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }, img);
      return window.LZPdf.buat(hal.map(function (c) { return c.toDataURL('image/jpeg', 0.92); }), { lebar: 595.28, tinggi: 841.89, margin: 0 });
    }).then(function (blob) {
      unduhBlob(blob, U.namaBerkas(s));
      A.sibukPdf = false;
      gambar(); sibukSelesai();
      toast('PDF Formulir F-08 berhasil dibuat dan diunduh.', false);
    }).catch(function (err) {
      var m = (err && err.message) || String(err);
      A.sibukPdf = false; A.galatForm = [m];
      gambar(); sibukSelesai();
      toast('Gagal membuat PDF Formulir F-08: ' + m, true);
    });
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
    ubahIsianPengajuan: ubahIsianPengajuan,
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
    _keadaan: function () { return A; },
    _periksaPengajuan: periksaPengajuan,
    _validasiLpj: validasiLpj
  };
})();
