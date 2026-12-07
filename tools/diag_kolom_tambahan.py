# tools/diag_kolom_tambahan.py
import openpyxl

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"

print("=== BARIS DENGAN NILAI NUMERIK DI KOLOM F+ (Bank sheet 1) ===")
wb = openpyxl.load_workbook(f_bank, data_only=True)
ws = wb["1"]
for i, r in enumerate(ws.iter_rows(values_only=True), 1):
    if not r:
        continue
    hit = [(j, v) for j, v in enumerate(r) if j >= 5 and isinstance(v, (int, float)) and abs(v) > 0.01]
    if hit:
        print(i, list(r), "| kolom:", hit)

print()
print("=== STRUKTUR KAS: sheet JAN, 30 baris pertama ===")
wbk = openpyxl.load_workbook(f_kas, data_only=True)
ws = wbk["JAN"]
for i, r in enumerate(ws.iter_rows(values_only=True), 1):
    if i > 30:
        break
    print(i, list(r))
