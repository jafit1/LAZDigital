# tools/inspect_aceh.py
import openpyxl

f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"
f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"

print("=== 1. ULL MASJID BAITURRAHMAN ACEH DI DATA-TRANSAKSI (1).XLSX ===")
wb_data = openpyxl.load_workbook(f_data, data_only=True)

for sname in wb_data.sheetnames:
    ws = wb_data[sname]
    rows = list(ws.iter_rows(values_only=True))
    header = rows[0] if rows else []
    aceh_rows = [r for r in rows[1:] if r and any("aceh" in str(c).lower() or "baiturrahman" in str(c).lower() for c in r if c)]
    if aceh_rows:
        print(f"\nSheet '{sname}': {len(aceh_rows)} baris ditemukan")
        print("  Header:", header[:12])
        for r in aceh_rows[:5]:
            print("  Sample:", [c for c in r[:12] if c is not None])
