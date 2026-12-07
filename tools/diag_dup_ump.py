# tools/diag_dup_ump.py
# Cek pola duplikasi UMP: pembayaran Oktober vs pembayaran November + mutasi dana.
import openpyxl
import re
from collections import defaultdict

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
wb = openpyxl.load_workbook(f_bank, data_only=True)

rows = []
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
        if d <= 0:
            continue
        u = str(r[4] or "")
        rows.append((s, str(r[0])[:10], cur, d, u))

# nama kantor kasar
def nama(u):
    ul = u.lower()
    m = re.search(r'kll\s+([a-z ]+)', ul)
    if m:
        return "kll " + m.group(1).strip()[:24]
    m = re.search(r'ull\s+([a-z ]+)', ul)
    if m:
        return "ull " + m.group(1).strip()[:24]
    return "(?)"

print("=== SEMUA BARIS UMP (bank) per kantor, Okt & Nov ===")
ump = [x for x in rows if x[2].startswith("UMP")]
bynama = defaultdict(list)
for s, t, sec, d, u in ump:
    bynama[nama(u)].append((t, s, d, sec, u))

for k in sorted(bynama):
    items = sorted(bynama[k])
    tot = sum(i[2] for i in items)
    okt = sum(i[2] for i in items if i[0] <= "2026-10-31")
    nov = sum(i[2] for i in items if i[0] > "2026-10-31")
    flag = "  <== ADA DI OKT & NOV" if okt and nov else ""
    print(f"{k:28s} total Rp{tot:12,.0f} | Okt Rp{okt:12,.0f} | Nov Rp{nov:12,.0f}{flag}")

print()
print("=== BARIS 'MUTASI DANA' YANG MENYEBUT UMP ===")
for s, t, sec, d, u in rows:
    if "MUTASI" in sec and "ump" in u.lower():
        print(f"{s:4s} | {t} | Rp{d:12,.0f} | {sec[:26]:26s} | {u}")
