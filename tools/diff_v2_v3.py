# tools/diff_v2_v3.py
import openpyxl, re
from collections import defaultdict

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"


def to_num(val):
    if val is None or val == "":
        return 0.0
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).strip().replace("Rp", "").replace(" ", "").replace(".", "").replace(",", ".")
    try:
        return float(s)
    except Exception:
        return 0.0


# hanya hitung TOTAL setoran mentah per section, tanpa klasifikasi kantor
tot = defaultdict(float)
cnt = defaultdict(int)

for label, path, sheets in [
    ("Bank", f_bank, ['1','2','3','4','5','6','7','8','9','10','11']),
    ("Kas", f_kas, ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV']),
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
            key = cur_sec.split()[0] if cur_sec else "(NOSEC)"
            if cur_sec.startswith("UMP") and "LPJ" in cur_sec:
                key = "UMP_LPJ"
            elif cur_sec.startswith("UMP"):
                key = "UMP"
            elif cur_sec.startswith("PENERIMAAN INFAK TERIKAT"):
                key = "PEN_TERIKAT"
            elif cur_sec.startswith("PENERIMAAN INFAK UMUM"):
                key = "PEN_UMUM"
            elif cur_sec.startswith("PENERIMAAN"):
                key = "PEN_LAIN"
            tot[key] += d
            cnt[key] += 1

print(f"{'SECTION':20s} {'BARIS':>7s} {'TOTAL':>18s}")
for k in sorted(tot, key=lambda x: -tot[x]):
    print(f"{k:20s} {cnt[k]:7d} {tot[k]:18,.0f}")
print(f"{'GRAND':20s} {sum(cnt.values()):7d} {sum(tot.values()):18,.0f}")
