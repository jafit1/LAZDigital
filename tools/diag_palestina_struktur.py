# tools/diag_palestina_struktur.py
# 1) Cari semua transaksi Palestina/Gaza di jurnal
# 2) Cek struktur kolom tiap sheet (apakah ada kolom jumlah tambahan di luar C/D)
import re
import openpyxl
from collections import defaultdict

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"

PAT = re.compile(r'palestin|gaza|falastin|aqsa|al-?aqsh|palestine|gazza|pejuang palestina')


def scan(path, label):
    wb = openpyxl.load_workbook(path, data_only=True)
    for s in wb.sheetnames:
        if "penyusutan" in s.lower():
            continue
        ws = wb[s]
        cur = ""
        # struktur kolom: nilai numerik di kolom >= 5 (index 4)
        extra = 0
        for r in ws.iter_rows(values_only=True):
            if not r:
                continue
            for i, v in enumerate(r):
                if i >= 5 and isinstance(v, (int, float)) and abs(v) > 0.01:
                    extra += 1
        if extra:
            print(f"[STRUKTUR] {label} sheet {s}: {extra} nilai numerik di kolom F+")
        for r in ws.iter_rows(values_only=True):
            if not r or len(r) < 2:
                continue
            if (r[0] is None or r[0] == "") and r[1]:
                cur = str(r[1]).strip().upper()
                continue
            deb = float(r[2]) if isinstance(r[2], (int, float)) else 0.0
            kre = float(r[3]) if len(r) > 3 and isinstance(r[3], (int, float)) else 0.0
            u = str(r[4] or "")
            if PAT.search(u.lower()) or PAT.search(str(r[1] or "").lower()):
                tgl = str(r[0])[:10]
                print(f"[PALESTINA] {label} {s:>3} | {tgl} | D {deb:14,.0f} | K {kre:14,.0f} | {cur[:30]:30s} | {str(r[1])[:38]:38s} | {u[:70]}")


print("=== SCAN PALESTINA & STRUKTUR ===")
scan(f_bank, "Bank")
scan(f_kas, "Kas")
print("=== SELESAI ===")
