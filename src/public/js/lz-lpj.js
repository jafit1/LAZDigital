/* js/lz-lpj.js: pembuat PDF Laporan Pertanggungjawaban (LPJ) UMP KLL/ULL.
 *
 * Gaya halaman mengikuti formulir F-08 (src/public/js/lz-ump.js): kop berkotak,
 * huruf Calibri, A4 tegak, lalu dirakit menjadi PDF lewat LZPdf. Dipakai dua
 * tempat: halaman publik /saldo-kl.html (kantor mengunduh LPJ-nya sendiri) dan
 * aplikasi admin (Lazismu Daerah memeriksa dan mengunduh LPJ semua kantor).
 *
 * Isi: identitas pengajuan, ringkasan formulir F-08 (bila pengajuan baru),
 * tabel rincian penggunaan (tanggal, uraian, sumber dana, jumlah), total dan
 * sisa belum di-LPJ, tanda tangan, lalu halaman lampiran nota/kwitansi dan
 * foto kegiatan. Semua gambar (nota/foto) ditempel apa adanya sesuai urutan.
 *
 * Berkas ini tanpa DOM saat memeriksa data: halaman kanvas dibuat lewat
 * opsi.buatKanvas, sehingga bisa diuji di Node dengan kanvas tiruan. */
(function (akar) {
  'use strict';
  if (akar.UmpLPJ) return;

  var A4 = { w: 210, h: 297, mx: 18, my: 13 };
  var K = 1240 / 210;
  var HURUF = 'Calibri, Carlito, "Segoe UI", Arial, sans-serif';

  function esc(s) { return String(s == null ? '' : s); }
  function fmt(n) {
    var x = Math.round(Number(n) || 0);
    return String(Math.abs(x)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }
  function rp(n) { return 'Rp. ' + fmt(n) + ',00'; }
  function rpTeks(n) { return 'Rp ' + fmt(n); }

  function tanggalPanjang(iso) {
    var s = String(iso || '').slice(0, 10);
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    if (!m) return s || '-';
    var bl = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
    return Number(m[3]) + ' ' + bl[Number(m[2]) - 1] + ' ' + m[1];
  }
  /* Waktu tersimpan dalam UTC; tanggal yang dilihat orang adalah hari buku WIB. */
  function tglWib(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return String(iso).slice(0, 10);
    return new Date(d.getTime() + 7 * 3600e3).toISOString().slice(0, 10);
  }
  function tanggalPendek(iso) {
    var s = String(iso || '').slice(0, 10);
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s);
    return m ? (m[3] + '/' + m[2] + '/' + m[1]) : (s || '-');
  }

  var DANA_LABEL = {
    zakat: 'Zakat', infak_umum: 'Infak Umum', infak_terikat: 'Infak Terikat', amil: 'Amil'
  };
  function labelDana(r) {
    var l = DANA_LABEL[r && r.dana] || String((r && r.dana) || '-');
    if (r && r.dana === 'infak_terikat' && r.pilar) l += ' - ' + r.pilar;
    return l;
  }
  function labelStatus(rec) {
    var s = String((rec && rec.status) || 'draf').toLowerCase();
    if (s === 'dikirim') return 'Dikirim (menunggu verifikasi admin)';
    if (s === 'diverifikasi') return 'Diverifikasi';
    return 'Draf (belum dikirim)';
  }

  function buatKanvasBawaan(w, h) {
    var c = akar.document.createElement('canvas');
    c.width = w; c.height = h;
    return c;
  }

  /* ---------------------------------------------------------------- lembar
     Satu halaman = satu kanvas A4 tegak. y berjalan dalam satuan milimeter. */
  function Lembar(buatKanvas) {
    this.buatKanvas = buatKanvas || buatKanvasBawaan;
    this.pages = [];
    this.baru();
  }
  Lembar.prototype.baru = function () {
    var kv = this.buatKanvas(Math.round(A4.w * K), Math.round(A4.h * K));
    var c = kv.getContext('2d');
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.fillStyle = '#fff';
    c.fillRect(0, 0, kv.width, kv.height);
    c.fillStyle = '#000';
    c.strokeStyle = '#000';
    c.textBaseline = 'alphabetic';
    c.textAlign = 'left';
    this.kv = kv; this.c = c;
    this.P = akar.LZUmp.pena(c);
    this.x0 = A4.mx;
    this.W = A4.w - 2 * A4.mx;
    this.y = A4.my;
    this.batas = A4.h - A4.my;
    this.pages.push(kv);
    return this;
  };
  Lembar.prototype.pastikan = function (tinggi) {
    if (this.y + tinggi > this.batas - 4) { this.baru(); return true; }
    return false;
  };

  function tinggiTeks(P, teks, w, pt, bold) {
    return P.bungkus([{ t: String(teks == null ? '' : teks), b: !!bold }], Math.max(4, w - 3), pt).length * P.lh(pt) + 2.2;
  }
  function isiSel(P, teks, x, y, w, h, pt, bold, rata) {
    var s = String(teks == null ? '' : teks);
    var bs = P.bungkus([{ t: s, b: !!bold }], Math.max(4, w - 3), pt);
    var th = bs.length * P.lh(pt);
    var y0 = y + Math.max(0, (h - th) / 2);
    if (rata === 'kanan') {
      bs.forEach(function (line, i) {
        var lw = line.reduce(function (a, k) { return a + k.w; }, 0);
        P.tulis([line], x + w - 1.5 - lw, y0 + i * P.lh(pt), w, pt, '');
      });
    } else if (rata === 'tengah') {
      P.tulis(bs, x, y0, w, pt, 'tengah');
    } else {
      P.tulis(bs, x + 1.5, y0, w - 3, pt, '');
    }
  }

  function gambarKop(L, rec) {
    var P = L.P, x0 = L.x0, y = L.y, W = L.W, B = 10.5;
    var kc = [22, 30, 16, 5, W - 73], kx = [x0];
    kc.forEach(function (w, i) { kx.push(kx[i] + w); });
    var jd = [{ t: 'LAPORAN PERTANGGUNGJAWABAN (LPJ) UANG MUKA PROGRAM', b: true }];
    var kl = [{ t: String(rec.kantor || '-'), b: true }];
    var hTeks = function (runs, w) { return Math.max(7, P.bungkus(runs, w - 4, 10).length * P.lh(10) + 1.8); };
    var r1 = hTeks(jd, kc[4]), r2 = hTeks(kl, kc[4]), kh = r1 + r2;
    isiSel(P, 'LPJ-UMP', kx[0], y, kc[0], kh, B, true, 'tengah');
    // kolom 1 dua baris (FORMULIR / LPJ UMP) ditulis terpisah karena isiSel satu paragraf
    P.font(B, true);
    P.tulis(P.bungkus([{ t: 'FORMULIR', b: true }], kc[1] - 4, B), kx[1] + 1.5, y + (kh - P.lh(B) * 2) / 2, kc[1] - 4, B, '');
    P.tulis(P.bungkus([{ t: 'LPJ UMP', b: true }], kc[1] - 4, B), kx[1] + 1.5, y + (kh - P.lh(B) * 2) / 2 + P.lh(B), kc[1] - 4, B, '');
    isiSel(P, 'Judul', kx[2], y, kc[2], r1, B, false, '');
    isiSel(P, ':', kx[3], y, kc[3], r1, B, true, 'tengah');
    isiSel(P, 'LAPORAN PERTANGGUNGJAWABAN (LPJ) UANG MUKA PROGRAM', kx[4], y, kc[4], r1, 10, true, '');
    isiSel(P, 'Kantor', kx[2], y + r1, kc[2], r2, B, false, '');
    isiSel(P, ':', kx[3], y + r1, kc[3], r2, B, true, 'tengah');
    isiSel(P, rec.kantor || '-', kx[4], y + r1, kc[4], r2, 10, true, '');
    for (var i = 1; i < 5; i++) P.garis(kx[i], y, kx[i], y + kh, 0.25);
    P.garis(kx[2], y + r1, kx[5], y + r1, 0.25);
    L.c.lineWidth = 0.5 * K;
    L.c.strokeRect(x0 * K, y * K, W * K, kh * K);
    L.y = y + kh + 3.5;
  }

  function gambarKopLanjutan(L, rec, judul) {
    var P = L.P, x0 = L.x0, y = L.y, W = L.W;
    isiSel(P, judul || 'LAPORAN PERTANGGUNGJAWABAN (LPJ) UANG MUKA PROGRAM', x0, y, W - 50, 6.4, 9.5, true, '');
    isiSel(P, rec.kantor || '-', x0 + W - 50, y, 50, 6.4, 9.5, true, 'kanan');
    P.garis(x0, y + 6.8, x0 + W, y + 6.8, 0.35);
    L.y = y + 9.5;
  }

  function gambarIdentitas(L, rec) {
    var P = L.P, x0 = L.x0, W = L.W;
    var kol = [34, W / 2 - 34, 34, W / 2 - 34];
    var baris = [
      ['Nomor Pengajuan', rec.nomor || '-', 'Tanggal Pengajuan', tanggalPanjang(rec.tanggal)],
      ['Kantor', rec.kantor || '-', 'Pemohon', rec.pemohon || '-'],
      ['Sumber Nominal', rec.sumber === 'uangmuka' ? ('UMP tercatat ' + tanggalPendek(rec.uangMuka && rec.uangMuka.tanggal)) : 'Pengajuan F-08', 'Status LPJ', labelStatus(rec)],
      ['Nominal Diajukan', rp(rec.nominalDiajukan), 'Total Realisasi LPJ', rp(rec.totalRincian)],
      ['Sisa Belum Di-LPJ', rp(rec.sisa), 'Jumlah Rincian', ((rec.rincian || []).length || 0) + ' baris']
    ];
    var pt = 9.5;
    var hBaris = function (sel) {
      return Math.max(tinggiTeks(P, sel[0], kol[0], pt, false), tinggiTeks(P, sel[1], kol[1], pt, false),
        tinggiTeks(P, sel[2], kol[2], pt, false), tinggiTeks(P, sel[3], kol[3], pt, false), 5.4);
    };
    var yAwal = L.y;
    baris.forEach(function (sel) {
      var h = hBaris(sel);
      isiSel(P, sel[0], x0, L.y, kol[0], h, pt, true, '');
      isiSel(P, sel[1], x0 + kol[0], L.y, kol[1], h, pt, false, '');
      isiSel(P, sel[2], x0 + kol[0] + kol[1], L.y, kol[2], h, pt, true, '');
      isiSel(P, sel[3], x0 + kol[0] + kol[1] + kol[2], L.y, kol[3], h, pt, false, '');
      L.y += h;
      P.garis(x0, L.y, x0 + W, L.y, 0.18);
    });
    P.garis(x0, yAwal, x0 + W, yAwal, 0.35);
    L.y += 3;
  }

  function judulBagian(L, teks) {
    var P = L.P;
    L.pastikan(9);
    isiSel(P, teks, L.x0, L.y, L.W, 6.2, 10, true, '');
    L.y += 7.2;
  }

  /* Tabel satu bagian. kolom = [{w, judul, rata}]. baris = array of array sel. */
  function gambarTabel(L, kolom, baris, opsi) {
    opsi = opsi || {};
    var P = L.P, pt = opsi.pt || 9.5;
    var totalW = kolom.reduce(function (a, k) { return a + k.w; }, 0);
    var gambarKepala = function () {
      var h = 6.2;
      var c = L.c;
      c.fillStyle = 'rgba(0,0,0,0.055)';
      c.fillRect(L.x0 * K, L.y * K, totalW * K, h * K);
      c.fillStyle = '#000';
      var x = L.x0;
      kolom.forEach(function (k) {
        isiSel(P, k.judul, x, L.y, k.w, h, pt, true, k.rata || 'tengah');
        x += k.w;
      });
      P.garis(L.x0, L.y + h, L.x0 + totalW, L.y + h, 0.35);
      var xx = L.x0;
      for (var i = 0; i <= kolom.length; i++) {
        P.garis(xx, L.y, xx, L.y + h, 0.2);
        if (i < kolom.length) xx += kolom[i].w;
      }
      L.y += h;
    };
    L.pastikan(6.2 + 12);
    gambarKepala();
    baris.forEach(function (sel) {
      var tinggiBaris = function () {
        var h = 0;
        sel.forEach(function (s, i) {
          var kanvasTinggi = tinggiTeks(P, s, kolom[i].w, pt, false);
          if (kanvasTinggi > h) h = kanvasTinggi;
        });
        return Math.max(5.6, h);
      };
      var h = tinggiBaris();
      if (L.y + h > L.batas - 6) {
        L.baru();
        gambarKopLanjutan(L, opsi.rec || {}, opsi.judulLanjutan || 'LAPORAN PERTANGGUNGJAWABAN (LPJ) UANG MUKA PROGRAM');
        if (opsi.judulUlang) judulBagian(L, opsi.judulUlang);
        gambarKepala();
      }
      var x = L.x0;
      sel.forEach(function (s, i) {
        isiSel(P, s, x, L.y, kolom[i].w, h, pt, false, kolom[i].rata || '');
        x += kolom[i].w;
      });
      L.y += h;
      P.garis(L.x0, L.y, L.x0 + totalW, L.y, 0.2);
      var xx = L.x0;
      for (var j = 0; j <= kolom.length; j++) {
        P.garis(xx, L.y - h, xx, L.y, 0.2);
        if (j < kolom.length) xx += kolom[j].w;
      }
    });
  }

  function gambarRingkasanPengajuan(L, rec) {
    if (rec.sumber !== 'pengajuan' || !rec.formulir) return;
    var f = rec.formulir, baris = [];
    if (f.form && f.form.a) (f.a || []).forEach(function (r, i) {
      if (Number(r && r.jumlah) > 0) baris.push(['F-08-A', 'Zakat: ' + (akar.LZUmp.ASNAF_ZAKAT[i] || ('Baris ' + (i + 1))) + (r.pilar ? (' - ' + r.pilar) : ''), rp(r.jumlah)]);
    });
    if (f.form && f.form.b) (f.b || []).forEach(function (r, i) {
      if (Number(r && r.jumlah) > 0) baris.push(['F-08-B', 'Infak Terikat: ' + (akar.LZUmp.PILAR[i] || ('Pilar ' + (i + 1))) + (r.asnaf ? (' (asnaf ' + r.asnaf + ')') : ''), rp(r.jumlah)]);
    });
    if (f.form && f.form.c) (f.c || []).forEach(function (r, i) {
      if (Number(r && r.jumlah) > 0) baris.push(['F-08-C', 'Infak Umum: ' + (akar.LZUmp.PILAR[i] || ('Pilar ' + (i + 1))) + (r.asnaf ? (' (asnaf ' + r.asnaf + ')') : ''), rp(r.jumlah)]);
    });
    if (f.form && f.form.d) (f.d || []).forEach(function (r, i) {
      if (Number(r && r.jumlah) > 0) baris.push(['F-08-D', 'Operasional: ' + (akar.LZUmp.BIAYA[i] || ('Pos ' + (i + 1))) + (r.rincian ? (' - ' + r.rincian) : ''), rp(r.jumlah)]);
    });
    if (!baris.length) return;
    judulBagian(L, 'RINGKASAN PENGAJUAN (F-08)');
    gambarTabel(L, [
      { w: 20, judul: 'FORMULIR', rata: 'tengah' },
      { w: 114, judul: 'URAIAN PENGAJUAN', rata: 'left' },
      { w: 40, judul: 'JUMLAH', rata: 'right' }
    ], baris, { rec: rec, judulUlang: 'RINGKASAN PENGAJUAN (F-08)' });
    L.y += 3;
  }

  function gambarRincian(L, rec) {
    judulBagian(L, 'RINCIAN PENGGUNAAN UANG MUKA (LPJ)');
    var rincian = rec.rincian || [];
    var baris = rincian.length ? rincian.map(function (r, i) {
      return [String(i + 1), tanggalPendek(r.tanggal), String(r.uraian || '-'), labelDana(r), rp(r.nominal)];
    }) : [['-', '-', 'Belum ada rincian penggunaan.', '-', rp(0)]];
    gambarTabel(L, [
      { w: 9, judul: 'NO', rata: 'tengah' },
      { w: 22, judul: 'TANGGAL', rata: 'tengah' },
      { w: 63, judul: 'URAIAN', rata: 'left' },
      { w: 42, judul: 'SUMBER DANA', rata: 'left' },
      { w: 38, judul: 'JUMLAH', rata: 'right' }
    ], baris, { rec: rec, judulUlang: 'RINCIAN PENGGUNAAN UANG MUKA (LPJ)' });

    // Baris total dan sisa
    L.pastikan(20);
    var P = L.P, pt = 9.5, h = 6.2, x = L.x0;
    var kolom = [9, 22, 63, 42, 38];
    L.c.fillStyle = 'rgba(0,0,0,0.04)';
    L.c.fillRect(L.x0 * K, L.y * K, L.W * K, h * K);
    L.c.fillStyle = '#000';
    isiSel(P, 'TOTAL REALISASI LPJ', x, L.y, kolom[0] + kolom[1] + kolom[2] + kolom[3], h, pt, true, 'right');
    isiSel(P, rp(rec.totalRincian), x + kolom[0] + kolom[1] + kolom[2] + kolom[3], L.y, kolom[4], h, pt, true, 'right');
    L.y += h;
    P.garis(L.x0, L.y, L.x0 + L.W, L.y, 0.35);
    isiSel(P, 'SISA BELUM DI-LPJ', x, L.y, kolom[0] + kolom[1] + kolom[2] + kolom[3], h, pt, true, 'right');
    isiSel(P, rp(rec.sisa), x + kolom[0] + kolom[1] + kolom[2] + kolom[3], L.y, kolom[4], h, pt, true, 'right');
    L.y += h;
    P.garis(L.x0, L.y, L.x0 + L.W, L.y, 0.35);
    var xx = L.x0;
    for (var i = 0; i <= kolom.length; i++) {
      P.garis(xx, L.y - h * 2, xx, L.y, 0.2);
      if (i < kolom.length) xx += kolom[i].w;
    }
    L.y += 4;
  }

  function gambarHalamanTtd(L, rec, gambarMap) {
    var P = L.P;
    // Ruang untuk tanda tangan 38 mm
    L.pastikan(40);
    var y = L.y, W = L.W, x0 = L.x0, kiri = W / 2;
    var tgl = tanggalPanjang(new Date(Date.now() + 7 * 3600e3).toISOString().slice(0, 10));
    P.garis(x0, y, x0 + W, y, 0.35);
    P.garis(x0 + kiri, y, x0 + kiri, y + 36, 0.2);
    isiSel(P, 'Pemohon,', x0, y + 1, kiri, 5, 9.5, true, '');
    isiSel(P, tanggalPanjang(tglWib(rec.dikirim)) || tgl, x0, y + 6, kiri, 4.4, 9, false, '');
    // tanda tangan digital pemohon bila ada
    var ttd = rec.formulir && rec.formulir.ttd;
    var imgTtd = ttd && ttd.jenis === 'digital' ? gambarMap['ttd'] : null;
    if (imgTtd && imgTtd.width && imgTtd.height) {
      var mw = kiri - 20, mh = 15;
      var sk = Math.min(mw / imgTtd.width, mh / imgTtd.height);
      var gw = imgTtd.width * sk, gh = imgTtd.height * sk;
      L.c.drawImage(imgTtd, (x0 + (kiri - gw) / 2) * K, (y + 13 + (mh - gh) / 2) * K, gw * K, gh * K);
    }
    isiSel(P, rec.pemohon || '(nama pemohon)', x0, y + 29, kiri, 5, 9.5, true, '');
    isiSel(P, 'Admin Lazismu Daerah Bantul,', x0 + kiri, y + 1, kiri, 5, 9.5, true, '');
    isiSel(P, rec.diverifikasi ? tanggalPanjang(tglWib(rec.diverifikasi)) : '-', x0 + kiri, y + 6, kiri, 4.4, 9, false, '');
    isiSel(P, rec.diverifikasiOleh || '(belum diverifikasi)', x0 + kiri, y + 29, kiri, 5, 9.5, true, '');
    if (rec.diverifikasi) {
      isiSel(P, 'Diverifikasi pada ' + tanggalPanjang(tglWib(rec.diverifikasi)) + ' oleh ' + (rec.diverifikasiOleh || '-') + '.', x0 + kiri, y + 35, kiri, 4.4, 8.5, false, '');
    } else {
      isiSel(P, 'Status: ' + labelStatus(rec), x0 + kiri, y + 35, kiri, 4.4, 8.5, false, '');
    }
    L.y = y + 40;
  }

  function tinggiGambar(img) {
    if (!img) return 0;
    var w = Number(img.naturalWidth || img.width || 0), h = Number(img.naturalHeight || img.height || 0);
    if (!(w > 0 && h > 0)) return { w: 0, h: 0 };
    return { w: w, h: h };
  }

  function gambarLampiran(L, rec, gambarMap) {
    var rincian = rec.rincian || [];
    var adaLampiran = rincian.some(function (r) { return ((r.nota || []).length + (r.foto || []).length) > 0; });
    if (!adaLampiran) return;
    rincian.forEach(function (r, i) {
      [['nota', 'NOTA / KWITANSI'], ['foto', 'FOTO KEGIATAN']].forEach(function (pas) {
        var jenis = pas[0], label = pas[1];
        var daftar = r[jenis] || [];
        daftar.forEach(function (file, j) {
          L.baru();
          gambarKopLanjutan(L, rec, 'LAMPIRAN ' + label + ' - LPJ UMP');
          var P = L.P, x0 = L.x0, W = L.W;
          isiSel(P, label + ' - Rincian No. ' + (i + 1), x0, L.y, W, 5.4, 10, true, '');
          L.y += 5.8;
          isiSel(P, tanggalPendek(r.tanggal) + ' · ' + labelDana(r) + ' · ' + rp(r.nominal), x0, L.y, W, 4.8, 9, false, '');
          L.y += 4.9;
          isiSel(P, 'Uraian: ' + String(r.uraian || '-'), x0, L.y, W, 4.8, 9, false, '');
          L.y += 4.9;
          isiSel(P, 'Berkas ' + (j + 1) + ' dari ' + daftar.length + ': ' + String(file.nama || '-'), x0, L.y, W, 4.8, 9, false, '');
          L.y += 5.4;
          P.garis(x0, L.y, x0 + W, L.y, 0.2);
          L.y += 2;
          var img = gambarMap[file.id];
          var ketersediaan = L.batas - L.y - 6;
          if (img) {
            var dim = tinggiGambar(img);
            if (dim.w > 0 && dim.h > 0) {
              var sk = Math.min(W / dim.w, ketersediaan / dim.h);
              var gw = dim.w * sk, gh = dim.h * sk;
              var gx = x0 + (W - gw) / 2;
              L.c.drawImage(img, gx * K, L.y * K, gw * K, gh * K);
              L.y += gh;
            } else {
              isiSel(P, 'Gambar tidak terbaca.', x0, L.y, W, 6, 9, false, '');
              L.y += 7;
            }
          } else {
            var mime = String(file.mime || '');
            var pesan = mime === 'application/pdf'
              ? 'Nota berupa berkas PDF: ' + String(file.nama || '-') + ' (lihat berkas digitalnya di web).'
              : 'Berkas tidak bisa ditampilkan di PDF: ' + String(file.nama || '-');
            isiSel(P, pesan, x0, L.y, W, 8, 9, false, '');
            L.y += 10;
          }
        });
      });
    });
  }

  function pasangFooter(L, rec) {
    var total = L.pages.length;
    L.pages.forEach(function (kv, i) {
      var c = kv.getContext('2d');
      var P = akar.LZUmp.pena(c);
      var teksKiri = 'LPJ UMP ' + (rec.nomor || '') + ' - ' + (rec.kantor || '');
      P.font(7.5, false);
      c.fillStyle = '#555';
      c.fillText(teksKiri.slice(0, 80), A4.mx * K, (A4.h - 7) * K);
      var kanan = 'Halaman ' + (i + 1) + ' dari ' + total;
      var lw = c.measureText(kanan).width;
      c.fillText(kanan, (A4.w - A4.mx) * K - lw, (A4.h - 7) * K);
      c.fillStyle = '#000';
    });
  }

  /* Membuat semua halaman kanvas LPJ untuk satu record. gambarMap berisi
     {berkasId: HTMLImageElement} (opsional, untuk uji boleh objek {width,height}). */
  function buatHalaman(rec, opsi) {
    opsi = opsi || {};
    var gambarMap = opsi.gambarMap || {};
    var L = new Lembar(opsi.buatKanvas);
    gambarKop(L, rec);
    gambarIdentitas(L, rec);
    gambarRingkasanPengajuan(L, rec);
    gambarRincian(L, rec);
    gambarHalamanTtd(L, rec, gambarMap);
    gambarLampiran(L, rec, gambarMap);
    pasangFooter(L, rec);
    return L.pages;
  }

  /* ---------------------------------------------------------------- gambar & PDF asli
     Memuat semua berkas gambar lewat opsi.ambilBerkas(id) -> {nama, mime, isi(base64)}.
     Berkas PDF dirender halaman pertamanya lewat pdf.js bila tersedia (skrip
     vendor sudah ada di /js/vendor/). */
  function muatGambar(dataUrl) {
    return new Promise(function (ok, gagal) {
      var im = new akar.Image();
      im.onload = function () { ok(im); };
      im.onerror = function () { gagal(new Error('Gambar tidak bisa dibaca.')); };
      im.src = dataUrl;
    });
  }
  var _pdfjs = null;
  function muatPdfJs() {
    if (akar.pdfjsLib) return Promise.resolve(akar.pdfjsLib);
    if (!akar.document) return Promise.reject(new Error('Tidak ada peramban.'));
    if (_pdfjs) return _pdfjs;
    _pdfjs = new Promise(function (ok, gagal) {
      var s = akar.document.createElement('script');
      s.src = '/js/vendor/pdf.min.js';
      s.onload = function () {
        try { akar.pdfjsLib.GlobalWorkerOptions.workerSrc = '/js/vendor/pdf.worker.min.js'; } catch (e) {}
        ok(akar.pdfjsLib);
      };
      s.onerror = function () { _pdfjs = null; gagal(new Error('Gagal memuat pembaca PDF.')); };
      akar.document.head.appendChild(s);
    });
    return _pdfjs;
  }
  function pdfKeGambar(isiBase64) {
    return muatPdfJs().then(function (pdfjs) {
      var mentah = akar.atob(isiBase64);
      var data = new Uint8Array(mentah.length);
      for (var i = 0; i < mentah.length; i++) data[i] = mentah.charCodeAt(i);
      return pdfjs.getDocument({ data: data }).promise.then(function (doc) {
        return doc.getPage(1).then(function (page) {
          var vp = page.getViewport({ scale: 1.6 });
          var c = akar.document.createElement('canvas');
          c.width = Math.max(1, Math.round(vp.width));
          c.height = Math.max(1, Math.round(vp.height));
          return page.render({ canvasContext: c.getContext('2d'), viewport: vp }).promise.then(function () {
            return c.toDataURL('image/jpeg', 0.85);
          });
        });
      });
    });
  }

  /* Async: mengambil gambar semua berkas, lalu merakit PDF lewat LZPdf. */
  function buatPdf(rec, opsi) {
    opsi = opsi || {};
    var ambilBerkas = opsi.ambilBerkas;
    if (typeof ambilBerkas !== 'function') return Promise.reject(new Error('Pengambil berkas belum disetel.'));
    var gambarMap = {};
    var tugas = [];
    (rec.rincian || []).forEach(function (r) {
      [].concat(r.nota || [], r.foto || []).forEach(function (file) {
        if (!file || !file.id || gambarMap[file.id] === undefined) {
          tugas.push((function (berkas) {
            return Promise.resolve().then(function () { return ambilBerkas(berkas.id); }).then(function (hasil) {
              if (!hasil || !hasil.isi) return null;
              var mime = String(hasil.mime || berkas.mime || '');
              var dataUrl = 'data:' + mime + ';base64,' + hasil.isi;
              if (mime === 'application/pdf') return pdfKeGambar(hasil.isi).then(muatGambar);
              return muatGambar(dataUrl);
            }).then(function (img) { gambarMap[berkas.id] = img; })
              .catch(function (e) { console.error('[lpj] gagal memuat berkas ' + berkas.id + ':', e && e.message); gambarMap[berkas.id] = null; });
          })(file));
        }
      });
    });
    if (opsi.ttdGambar) {
      tugas.push(muatGambar(opsi.ttdGambar).then(function (img) { gambarMap.ttd = img; }).catch(function () {}));
    }
    return Promise.all(tugas).then(function () {
      var halaman = buatHalaman(rec, { gambarMap: gambarMap, buatKanvas: opsi.buatKanvas });
      var jpegs = halaman.map(function (kv) { return kv.toDataURL('image/jpeg', 0.92); });
      return akar.LZPdf.buat(jpegs, { lebar: 595.28, tinggi: 841.89, margin: 0 });
    });
  }

  function namaBerkas(rec) {
    var s = 'LPJ UMP ' + String((rec && rec.kantor) || '') + ' ' + String((rec && rec.nomor) || '');
    return s.replace(/[\\/:*?"<>|]+/g, '-').replace(/\s+/g, ' ').replace(/-+/g, '-').trim() + '.pdf';
  }

  akar.UmpLPJ = {
    A4: A4, PX_MM: K, buatHalaman: buatHalaman, buatPdf: buatPdf, namaBerkas: namaBerkas,
    labelDana: labelDana, labelStatus: labelStatus, rp: rp, rpTeks: rpTeks,
    tanggalPendek: tanggalPendek, tanggalPanjang: tanggalPanjang,
  };
})(typeof window !== 'undefined' ? window : this);
