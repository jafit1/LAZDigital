'use strict';
const fs=require('fs'),path=require('path');
const engine=fs.readFileSync(path.join(__dirname,'..','api','_engine.js'),'utf8');
const app=fs.readFileSync(path.join(__dirname,'..','src','public','app.js'),'utf8');
const css=fs.readFileSync(path.join(__dirname,'..','src','public','styles.css'),'utf8');
const runner=fs.readFileSync(path.join(__dirname,'jalankan-uji.js'),'utf8');
let ok=0,gagal=0;
function cek(n,c,i){if(c){ok++;console.log('  OK   |',n);}else{gagal++;console.log('  GAGAL|',n,i||'');}}
cek('endpoint memeriksa izin Dashboard dahulu',/function apiDashboardTindakLanjut\(t, filterMonth, filterHari\)\{\s*var u = _requirePerm\(t, 'dashboard', 'view'\)/.test(engine));
cek('endpoint hanya mengembalikan jumlah, tanpa nominal atau baris transaksi',/return \{ jumlah:n, perKantor:perKantor \}/.test(engine)&&!/var nominal = Number\(r\.jumlah\)/.test(engine));
cek('pending menggunakan status tersimpan secara ketat dan abaikan setor tunai',/status !== 'Pending'/.test(engine)&&/_isSetorTunaiHimpun\(r\)/.test(engine));
cek('endpoint ditautkan ke RPC dan tetap di bawah pemeriksaan izin',/REGISTRY\['apiDashboardTindakLanjut'\]=apiDashboardTindakLanjut/.test(engine)&&/var u = _requirePerm\(t, 'dashboard', 'view'\)/.test(engine));
cek('UI memuat ringkasan tanpa daftar transaksi',/apiDashboardTindakLanjut/.test(app)&&/function dashTindakLanjut\(/.test(app));
cek('kartu bisa dibuka dengan papan ketik',/role="link"[^>]*tabindex="0"/.test(app));
cek('tautan pending mengisi saringan pencarian yang benar',/function dashBukaPending\(\)[\s\S]*?himpunTable_search/.test(app)&&/if\(awalCari\)applyFilters\('himpunTable'\)/.test(app));
cek('uji tercatat di pelari utama',/test_dashboard_tindak_lanjut\.js/.test(runner));
cek('panel memakai warna permukaan dan border tema',/\.dash-tindak\{[^}]*var\(--surface\)[^}]*var\(--border\)/.test(css));
console.log('\ntest_dashboard_tindak_lanjut.js  '+ok+'/'+(ok+gagal)+(gagal?' ADA YANG GAGAL':' SEMUA LULUS'));
process.exit(gagal?1:0);
