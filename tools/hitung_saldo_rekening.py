# tools/hitung_saldo_rekening.py
# Hitung saldo akhir riil seluruh rekening kas/bank dari jurnal
# (baris rekening = nama akun mengandung nomor rekening, atau nama 'Kas ...').
import re
import openpyxl
from collections import defaultdict

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"
SALDO_AWAL = 3_571_646_380

RE_ACC = re.compile(r'\d{6,}')
KAS = ("kas infak", "kas zakat", "kas amil", "kas umum", "kas ", "kas kecil")


def is_acc(name):
    t = str(name or "").strip().lower()
    if not t:
        return False
    if RE_ACC.search(t):
        return True
    return t.startswith(("kas infak", "kas zakat", "kas amil", "kas umum", "kas kecil", "kas operasional"))


def scan(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    out = []
    for s in wb.sheetnames:
        if "penyusutan" in s.lower():
            continue
        ws = wb[s]
        for r in ws.iter_rows(values_only=True):
            if not r or len(r) < 3:
                continue
            name = r[1] if isinstance(r[1], str) else (r[0] if isinstance(r[0], str) else None)
            if not is_acc(name):
                continue
            deb = float(r[2]) if isinstance(r[2], (int, float)) else 0.0
            kre = float(r[3]) if len(r) > 3 and isinstance(r[3], (int, float)) else 0.0
            if deb == 0 and kre == 0:
                continue
            out.append((s, name.strip(), deb, kre, str(r[4] or "")))
    return out


rows = scan(f_bank) + scan(f_kas)
print("baris rekening:", len(rows))

acc = defaultdict(lambda: [0.0, 0.0])
for s, name, deb, kre, u in rows:
    acc[name][0] += deb
    acc[name][1] += kre

tot_in = sum(v[0] for v in acc.values())
tot_out = sum(v[1] for v in acc.values())
print(f"TOTAL MASUK  : Rp{tot_in:,.0f}")
print(f"TOTAL KELUAR : Rp{tot_out:,.0f}")
print(f"NET          : Rp{tot_in - tot_out:,.0f}")
print(f"SALDO AWAL   : Rp{SALDO_AWAL:,.0f}")
print(f"SALDO AKHIR  : Rp{SALDO_AWAL + tot_in - tot_out:,.0f}")
print()
print("=== PER REKENING (net, tanpa saldo awal) ===")
for name, (i, o) in sorted(acc.items(), key=lambda x: -(x[1][0] - x[1][1])):
    print(f"{i - o:16,.0f}  masuk {i:15,.0f}  keluar {o:15,.0f}  {name}")
