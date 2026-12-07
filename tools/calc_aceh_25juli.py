# tools/calc_aceh_25juli.py
import openpyxl

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"
f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"

wb_bank = openpyxl.load_workbook(f_bank, data_only=True)
wb_kas = openpyxl.load_workbook(f_kas, data_only=True)
wb_data = openpyxl.load_workbook(f_data, data_only=True)

def to_num(val):
    if val is None or val == "":
        return 0.0
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).strip().replace("Rp", "").replace(" ", "").replace(".", "")
    s = s.replace(",", ".")
    try:
        return float(s)
    except:
        return 0.0

print("=== TRANSAKSI ULL MASJID ACEH S/D 25 JULI 2026 DARI JURNAL KAS & BANK ===")

trx_jurnal = []

# Kas
for sname in ['JAN','FEB','MAR','APR','MAY','JUN','JUL']:
    ws = wb_kas[sname]
    cur_sec = ""
    for idx, r in enumerate(ws.iter_rows(values_only=True), 1):
        if not r or len(r) < 2: continue
        if (r[0] is None or r[0] == '') and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        txt = (str(r[1] or '') + ' ' + str(r[4] or '')).lower()
        d = to_num(r[2])
        is_ull_aceh = ("masjid baiturrahman aceh" in txt or "ull masjid aceh" in txt or "unit layanan masjid baiturrahman" in txt) and "sumatera" not in txt
        tgl_str = str(r[0])[:10]
        if is_ull_aceh and d > 0 and tgl_str <= "2026-07-25":
            tipe = "SETORAN" if cur_sec.startswith("PENERIMAAN") else "LAIN"
            trx_jurnal.append({"tgl": tgl_str, "file": "Kas " + sname, "row": idx, "tipe": tipe, "nom": d, "uraian": r[4], "sec": cur_sec})

# Bank
for sname in ['1','2','3','4','5','6','7']:
    ws = wb_bank[sname]
    cur_sec = ""
    for idx, r in enumerate(ws.iter_rows(values_only=True), 1):
        if not r or len(r) < 2: continue
        if (r[0] is None or r[0] == '') and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        txt = (str(r[1] or '') + ' ' + str(r[4] or '')).lower()
        d = to_num(r[2])
        is_ull_aceh = ("masjid baiturrahman aceh" in txt or "ull masjid aceh" in txt or "unit layanan masjid baiturrahman" in txt) and "sumatera" not in txt
        tgl_str = str(r[0])[:10]
        if is_ull_aceh and d > 0 and tgl_str <= "2026-07-25":
            tipe = "LAIN"
            if cur_sec.startswith("PENERIMAAN"): tipe = "SETORAN"
            elif cur_sec.startswith("UMP") and "LPJ" not in cur_sec: tipe = "UMP_KELUAR"
            elif "LPJ" in cur_sec: tipe = "LPJ"
            elif cur_sec.startswith("PENGEMBALIAN"): tipe = "UMP_KEMBALI"
            trx_jurnal.append({"tgl": tgl_str, "file": "Bank " + sname, "row": idx, "tipe": tipe, "nom": d, "uraian": r[4], "sec": cur_sec})

trx_jurnal.sort(key=lambda x: x["tgl"])

tot_setor = 0.0
tot_ump = 0.0
tot_lpj = 0.0

for t in trx_jurnal:
    if t["tipe"] == "SETORAN":
        tot_setor += t["nom"]
    elif t["tipe"] == "UMP_KELUAR":
        tot_ump += t["nom"]
    elif t["tipe"] == "UMP_KEMBALI":
        tot_ump -= t["nom"]
    elif t["tipe"] == "LPJ":
        tot_lpj += t["nom"]

    sisa = tot_setor - tot_ump
    print(f"{t['tgl']} | {t['file']:7s} | {t['tipe']:10s} | Rp {round(t['nom']):10,d} | Setor: Rp {round(tot_setor):11,d} | UMP: Rp {round(tot_ump):11,d} | Sisa Saldo: Rp {round(sisa):11,d} | {t['uraian']}")

print("\n" + "="*80)
print(f"POSISI PER 25 JULI 2026 (DARI JURNAL KAS & BANK):")
print(f"Total Setoran Kas & Bank s.d. 25 Juli 2026 : Rp {round(tot_setor):12,d}")
print(f"Total UMP Keluar s.d. 25 Juli 2026         : Rp {round(tot_ump):12,d}")
print(f"SISA SALDO KAS (SETORAN - UMP)             : Rp {round(tot_setor - tot_ump):12,d}")
print(f"Total LPJ Masuk s.d. 25 Juli 2026          : Rp {round(tot_lpj):12,d}")
print(f"Sisa UMP Belum LPJ                         : Rp {round(tot_ump - tot_lpj):12,d}")

# Cek juga dari DATA-transaksi (1).xlsx s.d. 25 Juli 2026
print("\n" + "="*80)
print("=== DARI BERKAS DATA-TRANSAKSI (1).XLSX S/D 25 JULI 2026 ===")
ws_h = wb_data['Himpun']
ws_u = wb_data['UMK-LPJ']

h_dt_25 = 0.0
amil_dt_25 = 0.0
for r in ws_h.iter_rows(min_row=2, values_only=True):
    if r and r[1] == 'ULL Masjid Baiturrahman Aceh':
        tgl_str = str(r[0])[:10]
        if tgl_str <= "2026-07-25":
            nom = to_num(r[4])
            amil = to_num(r[7])
            h_dt_25 += nom
            amil_dt_25 += amil

ump_dt_25 = 0.0
lpj_dt_25 = 0.0
for r in ws_u.iter_rows(min_row=2, values_only=True):
    if r and r[2] == 'ULL Masjid Baiturrahman Aceh':
        tgl_str = str(r[0])[:10]
        if tgl_str <= "2026-07-25":
            ump_dt_25 += to_num(r[5])
            lpj_dt_25 += to_num(r[9])

print(f"DATA-transaksi: Setoran s.d. 25 Juli       : Rp {round(h_dt_25):12,d}")
print(f"DATA-transaksi: Hak Amil s.d. 25 Juli      : Rp {round(amil_dt_25):12,d}")
print(f"DATA-transaksi: Setoran Bersih             : Rp {round(h_dt_25 - amil_dt_25):12,d}")
print(f"DATA-transaksi: UMP Keluar s.d. 25 Juli    : Rp {round(ump_dt_25):12,d}")
print(f"DATA-transaksi: Sisa Saldo (Setor - UMP)   : Rp {round(h_dt_25 - ump_dt_25):12,d}")
print(f"DATA-transaksi: Sisa Saldo Bersih - UMP    : Rp {round((h_dt_25 - amil_dt_25) - ump_dt_25):12,d}")
print(f"DATA-transaksi: LPJ s.d. 25 Juli           : Rp {round(lpj_dt_25):12,d}")
print(f"DATA-transaksi: Sisa UMP Belum LPJ         : Rp {round(ump_dt_25 - lpj_dt_25):12,d}")
