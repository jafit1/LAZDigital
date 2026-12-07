# tools/search_25juli.py
import openpyxl

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"
f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"

for fname, fpath in [("DATA-transaksi", f_data), ("Bank", f_bank), ("Kas", f_kas)]:
    wb = openpyxl.load_workbook(fpath, data_only=True)
    for sname in wb.sheetnames:
        ws = wb[sname]
        for idx, r in enumerate(ws.iter_rows(values_only=True), 1):
            txt = " ".join(str(c) for c in r if c).lower()
            if "25-07" in txt or "25/07" in txt or "2026-07-25" in txt or "25 juli" in txt:
                if "aceh" in txt or "baiturrahman" in txt:
                    print(f"[{fname}] Sheet {sname} row {idx}: {r[:8]}")
