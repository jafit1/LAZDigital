# tools/check_himpun_formula.py
import openpyxl

f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"
wb_data = openpyxl.load_workbook(f_data, data_only=False) # load with formulas!
ws_h = wb_data['Himpun']

print("=== FORMULA DI SHEET HIMPUN ===")
for r_idx in range(1, 10):
    row_cells = [ws_h.cell(r_idx, c) for c in range(1, 12)]
    print(f"Row {r_idx}: {[c.value for c in row_cells]}")
