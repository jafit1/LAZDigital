# tools/check_user_intent.py
import openpyxl

f = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"
wb = openpyxl.load_workbook(f)
print("Sheet names in DATA-transaksi (1).xlsx:", wb.sheetnames)
for idx, name in enumerate(wb.sheetnames):
    ws = wb[name]
    print(f"Sheet index {idx}: '{name}', rows={ws.max_row}, cols={ws.max_column}")
    h = [ws.cell(1, c).value for c in range(1, min(12, ws.max_column + 1))]
    print("   Header:", h)
