# tools/check_all_aceh.py
import openpyxl

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"

wb_bank = openpyxl.load_workbook(f_bank, data_only=True)
wb_kas = openpyxl.load_workbook(f_kas, data_only=True)

print("=== DETAIL SEMUA SETORAN ULL MASJID ACEH (KAS & BANK) ===")
setoran_list = []
ump_list = []
lpj_list = []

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
        d = float(r[2]) if isinstance(r[2], (int, float)) else 0.0
        if ("masjid baiturrahman aceh" in txt or "ull masjid aceh" in txt or "unit layanan masjid baiturrahman" in txt) and "sumatera" not in txt:
            if cur_sec.startswith("PENERIMAAN") and d > 0:
                setoran_list.append({"file": "Kas", "sheet": sname, "row": idx, "tgl": str(r[0])[:10], "d": d, "uraian": r[4], "sec": cur_sec})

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
        d = float(r[2]) if isinstance(r[2], (int, float)) else 0.0
        if ("masjid baiturrahman aceh" in txt or "ull masjid aceh" in txt or "unit layanan masjid baiturrahman" in txt) and "sumatera" not in txt:
            if cur_sec.startswith("PENERIMAAN") and d > 0:
                setoran_list.append({"file": "Bank", "sheet": sname, "row": idx, "tgl": str(r[0])[:10], "d": d, "uraian": r[4], "sec": cur_sec})
            elif cur_sec.startswith("UMP") and "LPJ" not in cur_sec and d > 0:
                ump_list.append({"file": "Bank", "sheet": sname, "row": idx, "tgl": str(r[0])[:10], "d": d, "uraian": r[4], "sec": cur_sec})
            elif "LPJ" in cur_sec and d > 0:
                lpj_list.append({"file": "Bank", "sheet": sname, "row": idx, "tgl": str(r[0])[:10], "d": d, "uraian": r[4], "sec": cur_sec})

print(f"\nTotal Baris Setoran: {len(setoran_list)}")
tot_s = 0.0
for s in setoran_list:
    tot_s += s["d"]
    print(f"  {s['tgl']} | {s['file']:4s} | {s['sheet']:3s} | Rp {round(s['d']):10,d} | Kum: Rp {round(tot_s):12,d} | {s['uraian']}")

print(f"\nTotal Baris UMP Keluar: {len(ump_list)}")
tot_u = 0.0
for u in ump_list:
    tot_u += u["d"]
    print(f"  {u['tgl']} | {u['file']:4s} | {u['sheet']:3s} | Rp {round(u['d']):10,d} | Kum: Rp {round(tot_u):12,d} | {u['uraian']}")

print(f"\nTotal Baris LPJ: {len(lpj_list)}")
tot_l = 0.0
for l in lpj_list:
    tot_l += l["d"]
    print(f"  {l['tgl']} | {l['file']:4s} | {l['sheet']:3s} | Rp {round(l['d']):10,d} | Kum: Rp {round(tot_l):12,d} | {l['uraian']}")

print("\n=== REKAP AKHIR ===")
print(f"Total Setoran : Rp {round(tot_s):12,d}")
print(f"Total UMP     : Rp {round(tot_u):12,d}")
print(f"Setor - UMP   : Rp {round(tot_s - tot_u):12,d}")
print(f"Total LPJ     : Rp {round(tot_l):12,d}")
print(f"Sisa UMP Belum LPJ: Rp {round(tot_u - tot_l):12,d}")
