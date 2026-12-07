# tools/check_nov_aceh.py
import openpyxl

f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"
f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"

wb_kas = openpyxl.load_workbook(f_kas, data_only=True)
ws_nov = wb_kas['NOV']

print("=== SHEET NOV DI JURNAL KAS ===")
for r_idx, r in enumerate(ws_nov.iter_rows(values_only=True), 1):
    txt = (str(r[1] or '') + ' ' + str(r[4] or '')).lower()
    if "aceh" in txt or "baiturrahman" in txt:
        print(f"Row {r_idx:4d} | Tgl: {r[0]} | Acc: {r[1]} | D: {r[2]} | K: {r[3]} | Uraian: {r[4]}")

wb_bank = openpyxl.load_workbook(f_bank, data_only=True)
ws_11 = wb_bank['11']
print("\n=== SHEET 11 DI JURNAL BANK ===")
for r_idx, r in enumerate(ws_11.iter_rows(values_only=True), 1):
    txt = (str(r[1] or '') + ' ' + str(r[4] or '')).lower()
    if "aceh" in txt or "baiturrahman" in txt:
        print(f"Row {r_idx:4d} | Tgl: {r[0]} | Acc: {r[1]} | D: {r[2]} | K: {r[3]} | Uraian: {r[4]}")
