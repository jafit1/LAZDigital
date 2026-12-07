# tools/recon_dt.py
import openpyxl
from collections import defaultdict

f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"
wb = openpyxl.load_workbook(f_data, data_only=True)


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


ws = wb['Himpun']
tot = 0.0
tot_amil = 0.0
tot_wajib = 0.0
per = defaultdict(float)
n = 0
for r in ws.iter_rows(min_row=2, values_only=True):
    if not r or not r[1]:
        continue
    v = to_num(r[4])
    tot += v
    tot_amil += to_num(r[7])
    tot_wajib += to_num(r[6])
    per[r[1]] += v
    n += 1
print(f"HIMPUN: {n} baris | Nominal Rp {tot:,.0f} | Wajib Salur Rp {tot_wajib:,.0f} | Hak Amil Rp {tot_amil:,.0f}")

ws = wb['UMK-LPJ']
u = l = 0.0
nu = 0
for r in ws.iter_rows(min_row=2, values_only=True):
    if not r or not r[2]:
        continue
    u += to_num(r[5])
    l += to_num(r[9])
    nu += 1
print(f"UMK-LPJ: {nu} baris | UMK Rp {u:,.0f} | LPJ Rp {l:,.0f} | Sisa Rp {u - l:,.0f}")

ws = wb['Saldo Awal']
sa = 0.0
nsa = 0
for r in ws.iter_rows(min_row=2, values_only=True):
    if not r or not r[1]:
        continue
    sa += to_num(r[5])
    nsa += 1
print(f"Saldo Awal: {nsa} baris | Rp {sa:,.0f}")

print("\nHIMPUN PER KONSOLIDASI:")
for k, v in sorted(per.items(), key=lambda kv: -kv[1]):
    print(f"  {k:40s} Rp {v:16,.0f}")
print(f"  {'TOTAL':40s} Rp {tot:16,.0f}")
