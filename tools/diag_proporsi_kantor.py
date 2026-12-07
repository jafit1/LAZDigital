# tools/diag_proporsi_kantor.py
import re
import openpyxl
from collections import defaultdict

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"
RE_KANTOR = re.compile(r'\b(kll|ull)\b')


def scan(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    out = []
    for s in wb.sheetnames:
        if "penyusutan" in s.lower():
            continue
        ws = wb[s]
        cur = ""
        for r in ws.iter_rows(values_only=True):
            if not r or len(r) < 2:
                continue
            if (r[0] is None or r[0] == "") and r[1]:
                cur = str(r[1]).strip().upper()
                continue
            deb = float(r[2]) if isinstance(r[2], (int, float)) else 0.0
            if deb <= 0:
                continue
            out.append((s, str(r[0])[:10], cur, deb, str(r[4] or "")))
    return out


rows = scan(f_bank) + scan(f_kas)
tot = defaultdict(float)
nk = defaultdict(float)
for s, t, sec, d, u in rows:
    if not sec.startswith(("PENYALURAN", "PENTASYARUFAN", "PENTASHARUFAN")):
        continue
    tot[sec] += d
    if not RE_KANTOR.search(u.lower()):
        nk[sec] += d

print("=== PENYALURAN: total vs tanpa nama kantor ===")
st = sn = 0.0
for k in sorted(tot, key=lambda x: -tot[x]):
    st += tot[k]
    sn += nk[k]
    print(f"total {tot[k]:16,.0f} | tanpa kantor {nk[k]:16,.0f} ({nk[k]/tot[k]*100:5.1f}%)  {k}")
print(f"total {st:16,.0f} | tanpa kantor {sn:16,.0f} ({sn/st*100:5.1f}%)")

# contoh uraian tanpa nama kantor dari seksi terbesar
print()
print("=== CONTOH URAIAN PENYALURAN INFAK TERIKAT TANPA NAMA KANTOR ===")
n = 0
for s, t, sec, d, u in rows:
    if sec == "PENYALURAN INFAK TERIKAT" and not RE_KANTOR.search(u.lower()):
        n += 1
        if n <= 40:
            print(f"{t} | {d:14,.0f} | {u[:80]}")
