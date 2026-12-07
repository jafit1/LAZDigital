# tools/diag_struktur.py
import re
import openpyxl
from collections import defaultdict

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"


def dump(path, label, maxs=None):
    wb = openpyxl.load_workbook(path, data_only=True)
    print("#" * 100)
    print("FILE:", label, "| sheets:", wb.sheetnames)
    for s in wb.sheetnames:
        ws = wb[s]
        print("=" * 90)
        print(f"SHEET {s} | dims {ws.max_row} x {ws.max_column}")
        # baris yang menyebut 'saldo'
        for i, r in enumerate(ws.iter_rows(values_only=True), 1):
            txt = " ".join(str(v).lower() for v in r if isinstance(v, str))
            if "saldo" in txt:
                print(f"  SALDO-ROW {i}: {[v for v in r if v is not None]}")
        # nama akun ber-digit
        accs = defaultdict(int)
        for r in ws.iter_rows(values_only=True):
            if r and isinstance(r[1], str) and re.search(r'\d{6,}', r[1]):
                accs[r[1].strip()] += 1
        print("  akun ber-nomor:", len(accs))
        for k, v in list(accs.items())[:40]:
            print(f"    {v:4d}x  {k}")
        print("  contoh 6 baris pertama:")
        for i, r in enumerate(ws.iter_rows(values_only=True), 1):
            if i > 8:
                break
            print("   ", [v for v in r])
        if maxs and s not in maxs:
            continue


dump(f_bank, "JURNAL Bank 2026")
dump(f_kas, "Jurnal Kas")
