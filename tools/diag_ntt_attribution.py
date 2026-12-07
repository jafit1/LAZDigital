# tools/diag_ntt_attribution.py
import openpyxl
import re

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"
f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"


def to_num(val):
    if val is None or val == "":
        return 0.0
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).strip().replace("Rp", "").replace(" ", "").replace(".", "")
    s = s.replace(",", ".")
    try:
        return float(s)
    except Exception:
        return 0.0


KEY = ("nusa tenggara", "ntt", "flores", "gempa", "kekeringan", "air bersih", "sumatera")

print("=" * 110)
print("A. SEMUA BARIS JURNAL (KAS & BANK) YANG URAIANNYA MENGANDUNG ISU KEMANUSIAAN")
print("=" * 110)

found = []
for label, path, sheets in [
    ("Kas", f_kas, ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV']),
    ("Bank", f_bank, ['1','2','3','4','5','6','7','8','9','10','11']),
]:
    wb = openpyxl.load_workbook(path, data_only=True)
    for sname in sheets:
        ws = wb[sname]
        cur_sec = ""
        for idx, r in enumerate(ws.iter_rows(values_only=True), 1):
            if not r or len(r) < 2:
                continue
            if (r[0] is None or r[0] == "") and r[1]:
                cur_sec = str(r[1]).strip().upper()
                continue
            d = to_num(r[2])
            if d <= 0:
                continue
            u = str(r[4] or "").lower()
            if any(k in u for k in KEY):
                found.append({"tgl": str(r[0])[:10], "src": f"{label} {sname}", "row": idx,
                              "nom": d, "sec": cur_sec, "uraian": r[4]})

found.sort(key=lambda x: x["tgl"])
tot = 0.0
for x in found:
    tot += x["nom"]
    print(f"{x['tgl']:12s} {x['src']:10s} r{x['row']:<6d} Rp {x['nom']:14,.0f} | {x['sec'][:32]:32s} | {x['uraian']}")
print(f"\nTOTAL baris: {len(found)} | Rp {tot:,.0f}")

print()
print("=" * 110)
print("B. TRANSaksi GEMPA NTT DI DATA-TRANSAKSI (Himpun) - GROUPED BY KONSOLIDASI")
print("=" * 110)
wb_data = openpyxl.load_workbook(f_data, data_only=True)
ws_h = wb_data['Himpun']
ntt = []
for idx, r in enumerate(ws_h.iter_rows(min_row=2, values_only=True), 2):
    if not r or not r[1]:
        continue
    ket = str(r[3] or "").lower()
    dana = str(r[2] or "").lower()
    if "ntt" in ket or "nusa tenggara" in ket:
        ntt.append({"row": idx, "tgl": str(r[0])[:10], "konsol": r[1], "dana": r[2], "nom": to_num(r[4]), "ket": r[3]})

ntt.sort(key=lambda x: x["tgl"])
tot_ntt = 0.0
perc = {}
for x in ntt:
    tot_ntt += x["nom"]
    perc[x["konsol"]] = perc.get(x["konsol"], 0) + x["nom"]
    print(f"r{x['row']:<6d} {x['tgl']:12s} {str(x['konsol'])[:32]:32s} Rp {x['nom']:14,.0f} | {x['ket']}")

print(f"\nTOTAL NTT: {len(ntt)} baris | Rp {tot_ntt:,.0f}")
print("\nPER KONSOLIDASI:")
for k, v in sorted(perc.items(), key=lambda kv: -kv[1]):
    print(f"  {k:40s} Rp {v:14,.0f}")
