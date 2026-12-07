# tools/check_ull_amil.py
import openpyxl

f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"
wb_data = openpyxl.load_workbook(f_data, data_only=True)
ws_al = wb_data['Alias']

print("=== CEK HAK AMIL ULL DI ALIAS ===")
for r in ws_al.iter_rows(values_only=True):
    if r and r[0] and "ull" in str(r[0]).lower():
        print(f"{r[0]:40s} | {str(r[4]):20s} | Hak Amil: {r[6]}")
