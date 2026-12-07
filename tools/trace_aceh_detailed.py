# tools/trace_aceh_detailed.py
import openpyxl

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"

wb_bank = openpyxl.load_workbook(f_bank, data_only=True)
wb_kas = openpyxl.load_workbook(f_kas, data_only=True)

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

trx = []

# Bank
for sname in ['1','2','3','4','5','6','7','8','9','10','11']:
    ws = wb_bank[sname]
    cur_sec = ""
    for idx, r in enumerate(ws.iter_rows(values_only=True), 1):
        if not r or len(r) < 2: continue
        if (r[0] is None or r[0] == '') and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        txt = (str(r[1] or '') + ' ' + str(r[4] or '')).lower()
        d = to_num(r[2])
        is_ull_aceh = ("ull masjid" in txt or "ull masjid baiturrahman" in txt or "unit layanan masjid baiturrahman" in txt) and "kemanusiaan sumatera" not in txt
        if is_ull_aceh and d > 0:
            tipe = "LAIN"
            if cur_sec.startswith("PENERIMAAN"): tipe = "SETORAN"
            elif cur_sec.startswith("UMP") and "LPJ" not in cur_sec: tipe = "UMP_KELUAR"
            elif "LPJ" in cur_sec: tipe = "LPJ"
            elif cur_sec.startswith("PENGEMBALIAN"): tipe = "UMP_KEMBALI"
            trx.append({"file": "Bank", "sheet": sname, "row": idx, "tgl": str(r[0])[:10], "tipe": tipe, "nom": d, "uraian": r[4], "sec": cur_sec})

# Kas
for sname in ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV']:
    ws = wb_kas[sname]
    cur_sec = ""
    for idx, r in enumerate(ws.iter_rows(values_only=True), 1):
        if not r or len(r) < 2: continue
        if (r[0] is None or r[0] == '') and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        txt = (str(r[1] or '') + ' ' + str(r[4] or '')).lower()
        d = to_num(r[2])
        is_ull_aceh = ("ull masjid" in txt or "ull masjid baiturrahman" in txt or "unit layanan masjid baiturrahman" in txt) and "kemanusiaan sumatera" not in txt
        if is_ull_aceh and d > 0:
            tipe = "LAIN"
            if cur_sec.startswith("PENERIMAAN"): tipe = "SETORAN"
            elif cur_sec.startswith("UMP") and "LPJ" not in cur_sec: tipe = "UMP_KELUAR"
            elif "LPJ" in cur_sec: tipe = "LPJ"
            elif cur_sec.startswith("PENGEMBALIAN"): tipe = "UMP_KEMBALI"
            trx.append({"file": "Kas", "sheet": sname, "row": idx, "tgl": str(r[0])[:10], "tipe": tipe, "nom": d, "uraian": r[4], "sec": cur_sec})

trx.sort(key=lambda x: x["tgl"])

print(f"Total transaksi ULL Masjid Baiturrahman Aceh: {len(trx)}")
tot_setor = 0
tot_ump = 0
tot_lpj = 0

for t in trx:
    if t["tipe"] == "SETORAN": tot_setor += t["nom"]
    elif t["tipe"] == "UMP_KELUAR": tot_ump += t["nom"]
    elif t["tipe"] == "LPJ": tot_lpj += t["nom"]
    print(f"{t['tgl']} | {t['file']:4s} | {t['tipe']:10s} | {t['nom']:12,f} | Setor: {tot_setor:12,f} | UMP: {tot_ump:12,f} | Sisa (S-U): {(tot_setor-tot_ump):12,f} | {t['uraian']}")

print("\n--- SUMMARY ---")
print("Total Setoran    :", tot_setor)
print("Total UMP Keluar :", tot_ump)
print("Setoran - UMP    :", tot_setor - tot_ump)
print("Total LPJ        :", tot_lpj)
print("UMP - LPJ        :", tot_ump - tot_lpj)
