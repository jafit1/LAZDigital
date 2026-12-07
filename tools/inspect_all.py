# tools/inspect_all.py
import openpyxl

f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"
wb = openpyxl.load_workbook(f_data, data_only=True)

print("=== DAFTAR SHEET PADA BERKAS ASLI: DATA-transaksi (1).xlsx ===")
for idx, sname in enumerate(wb.sheetnames):
    ws = wb[sname]
    print(f"\nSheet {idx}: '{sname}' (max_row={ws.max_row}, max_col={ws.max_column})")
    for r in range(1, min(6, ws.max_row + 1)):
        row_vals = [ws.cell(r, c).value for c in range(1, min(10, ws.max_column + 1))]
        print(f"  Row {r}: {row_vals}")
