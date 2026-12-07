# tools/test_journals_kll.py
import openpyxl
import re

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"
f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"

# Import normalizer
from compare_journals_vs_datatransaksi import normalize_kantor, canonical

# Load Saldo Awal from DATA-transaksi (1).xlsx
wb_data = openpyxl.load_workbook(f_data, data_only=True)
ws_sa = wb_data['Saldo Awal']

saldo_awal = {k: 0.0 for k in canonical}
umk_awal = {k: 0.0 for k in canonical}

def to_num(val):
    if val is None or val == "":
        return 0.0
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).strip().replace("Rp", "").replace(" ", "").replace(".", "")
    s = s.replace(",", ".")
    try:
        return float(s)
    except:
        return 0.0

for r in ws_sa.iter_rows(min_row=2, values_only=True):
    if not r or not r[1]:
        continue
    k = normalize_kantor(r[1])
    if k:
        umk_awal[k] += to_num(r[4])
        saldo_awal[k] += to_num(r[5])

# Process Journals
wb_bank = openpyxl.load_workbook(f_bank, data_only=True)
wb_kas = openpyxl.load_workbook(f_kas, data_only=True)

himpun_jurnal = {k: 0.0 for k in canonical}
ump_jurnal = {k: 0.0 for k in canonical}
lpj_jurnal = {k: 0.0 for k in canonical}
kembali_jurnal = {k: 0.0 for k in canonical}

# 1. Bank
for sname in ['1','2','3','4','5','6','7','8','9','10','11']:
    ws = wb_bank[sname]
    cur_sec = ""
    for r in ws.iter_rows(values_only=True):
        if not r or len(r) < 2:
            continue
        if (r[0] is None or r[0] == '') and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        d = to_num(r[2])
        k = to_num(r[3])
        uraian = str(r[4] or '')
        acc = str(r[1] or '')

        # Himpun / Penerimaan
        if cur_sec.startswith("PENERIMAAN") and d > 0 and k == 0:
            kantor = normalize_kantor(uraian) or normalize_kantor(acc)
            if kantor:
                himpun_jurnal[kantor] += d

        # UMP Keluar
        elif cur_sec.startswith("UMP") and not "LPJ" in cur_sec and d > 0 and k == 0:
            kantor = normalize_kantor(uraian) or normalize_kantor(acc)
            if kantor:
                ump_jurnal[kantor] += d

        # Pengembalian UMP
        elif cur_sec.startswith("PENGEMBALIAN") and d > 0 and k == 0:
            kantor = normalize_kantor(uraian) or normalize_kantor(acc)
            if kantor:
                kembali_jurnal[kantor] += d

        # LPJ
        elif "LPJ" in cur_sec and d > 0 and k == 0:
            kantor = normalize_kantor(uraian) or normalize_kantor(acc)
            if kantor:
                lpj_jurnal[kantor] += d

# 2. Kas
for sname in ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV']:
    ws = wb_kas[sname]
    cur_sec = ""
    for r in ws.iter_rows(values_only=True):
        if not r or len(r) < 2:
            continue
        if (r[0] is None or r[0] == '') and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        d = to_num(r[2])
        k = to_num(r[3])
        uraian = str(r[4] or '')
        acc = str(r[1] or '')

        if cur_sec.startswith("PENERIMAAN") and d > 0 and k == 0:
            kantor = normalize_kantor(uraian) or normalize_kantor(acc)
            if kantor:
                himpun_jurnal[kantor] += d

print("=== REKAP DARI JURNAL KAS & BANK LENGKAP (JAN - NOV 2026) ===")
print(f"{'Kantor':32s} | {'Saldo Awal':14s} | {'Setoran (Himpun)':18s} | {'UMP Keluar':14s} | {'UMP Kembali':12s} | {'LPJ Masuk':14s} | {'Sisa Saldo (Awal+Setor-UMP)':28s}")
print("-" * 145)

for k in sorted(canonical):
    sa = saldo_awal[k]
    h = himpun_jurnal[k]
    u = ump_jurnal[k]
    km = kembali_jurnal[k]
    lpj = lpj_jurnal[k]
    
    # Formula: Saldo Awal + Setoran - (UMP Keluar - UMP Kembali)
    net_ump = u - km
    sisa = sa + h - net_ump
    
    def f(n):
        return f"{round(n):,}".replace(",", ".")

    print(f"{k:32s} | {f(sa):14s} | {f(h):18s} | {f(u):14s} | {f(km):12s} | {f(lpj):14s} | {f(sisa):28s}")
