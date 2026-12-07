# tools/compare_aceh_himpun.py
import openpyxl

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"
f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"

wb_bank = openpyxl.load_workbook(f_bank, data_only=True)
wb_kas = openpyxl.load_workbook(f_kas, data_only=True)
wb_data = openpyxl.load_workbook(f_data, data_only=True)

# 1. Himpun DATA-transaksi
ws_h = wb_data['Himpun']
h_dt = []
for idx, r in enumerate(ws_h.iter_rows(min_row=2, values_only=True), 2):
    if r and r[1] == 'ULL Masjid Baiturrahman Aceh':
        h_dt.append({"row": idx, "tgl": str(r[0])[:10], "nom": float(r[4] or 0), "ket": r[3], "matched": False})

# 2. Jurnal Kas & Bank
j_all = []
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
                j_all.append({"src": "Kas " + sname, "row": idx, "tgl": str(r[0])[:10], "nom": d, "uraian": r[4], "matched": False})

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
                j_all.append({"src": "Bank " + sname, "row": idx, "tgl": str(r[0])[:10], "nom": d, "uraian": r[4], "matched": False})

print(f"Total Himpun di DATA-transaksi : {len(h_dt)} baris, Rp {sum(x['nom'] for x in h_dt):,}")
print(f"Total Setoran di JURNAL Kas/Bank: {len(j_all)} baris, Rp {sum(x['nom'] for x in j_all):,}")

# Match rows by nominal
for hd in h_dt:
    for ja in j_all:
        if not ja["matched"] and abs(hd["nom"] - ja["nom"]) < 1:
            hd["matched"] = True
            ja["matched"] = True
            break

unmatched_dt = [x for x in h_dt if not x["matched"]]
unmatched_j = [x for x in j_all if not x["matched"]]

print(f"\nBaris di DATA-transaksi yang TIDAK ADA di JURNAL ({len(unmatched_dt)} baris):")
for x in unmatched_dt:
    print(f"  Row {x['row']} | Tgl: {x['tgl']} | Nom: Rp {round(x['nom']):10,d} | Ket: {x['ket']}")

print(f"\nBaris di JURNAL yang TIDAK ADA di DATA-transaksi ({len(unmatched_j)} baris):")
for x in unmatched_j:
    print(f"  {x['src']} Row {x['row']} | Tgl: {x['tgl']} | Nom: Rp {round(x['nom']):10,d} | Uraian: {x['uraian']}")
