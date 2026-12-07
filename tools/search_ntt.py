# tools/search_ntt.py
import openpyxl

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"
f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"

print("=== PENCARIAN TRANSAKSI NTT ===")

for fname, fpath in [("Bank", f_bank), ("Kas", f_kas), ("DATA-transaksi", f_data)]:
    wb = openpyxl.load_workbook(fpath, data_only=True)
    for sname in wb.sheetnames:
        ws = wb[sname]
        for idx, r in enumerate(ws.iter_rows(values_only=True), 1):
            if not r: continue
            txt = " ".join(str(c) for c in r if c).lower()
            if "ntt" in txt or "nusa tenggara" in txt or "flores" in txt:
                print(f"[{fname}] Sheet '{sname}' Row {idx}: {[c for c in r if c is not None][:8]}")
