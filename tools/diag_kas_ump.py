# tools/diag_kas_ump.py
import openpyxl, re

f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"
wb = openpyxl.load_workbook(f_kas, data_only=True)


def to_num(v):
    return float(v) if isinstance(v, (int, float)) else 0.0


tot = 0.0
print("=== BARIS UMP / LPJ / PENGEMBALIAN DI JURNAL KAS ===")
for s in wb.sheetnames:
    ws = wb[s]
    cur = ""
    for r in ws.iter_rows(values_only=True):
        if not r or len(r) < 2:
            continue
        if (r[0] is None or r[0] == "") and r[1]:
            cur = str(r[1]).strip().upper()
            continue
        d = to_num(r[2])
        if d <= 0:
            continue
        if cur.startswith("UMP") or "LPJ" in cur or cur.startswith("PENGEMBALIAN"):
            tot += d
            print(f"{s:4s} | {str(r[0])[:10]} | {cur[:34]:34s} | Rp{d:12,.0f} | {r[4]}")
print()
print(f"TOTAL: Rp{tot:,.0f}")
