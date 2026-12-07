# tools/diag_pandak_timur.py
import openpyxl

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
wb = openpyxl.load_workbook(f_bank, data_only=True)
cur_all = []
for s in wb.sheetnames:
    ws = wb[s]
    cur = ""
    for r in ws.iter_rows(values_only=True):
        if not r or len(r) < 2:
            continue
        if (r[0] is None or r[0] == "") and r[1]:
            cur = str(r[1]).strip().upper()
            continue
        d = float(r[2]) if isinstance(r[2], (int, float)) else 0.0
        u = str(r[4] or "").lower()
        if "pandak timur" in u and d > 0:
            cur_all.append((s, str(r[0])[:10], cur, d, r[4], r[1]))
cur_all.sort(key=lambda x: x[1])
tot = 0.0
for c in cur_all:
    tot += c[3]
    print(f"{c[0]:3s} | {c[1]} | {c[2][:30]:30s} | Rp{c[3]:12,.0f} | {c[4]}")
print(f"\nTOTAL: Rp{tot:,.0f}")
