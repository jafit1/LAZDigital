# tools/check_aceh_himpun_dt.py
import openpyxl

f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"
wb_data = openpyxl.load_workbook(f_data, data_only=True)
ws_h = wb_data['Himpun']

print("=== DAFTAR TRANSAKSI HIMPUN ULL MASJID ACEH DI DATA-TRANSAKSI (1).XLSX ===")
tot = 0
for idx, r in enumerate(ws_h.iter_rows(min_row=2, values_only=True), 1):
    if r and r[1] == 'ULL Masjid Baiturrahman Aceh':
        nom = float(r[4]) if isinstance(r[4], (int, float)) else 0.0
        tot += nom
        print(f"Row {idx:4d} | Tgl: {str(r[0])[:10]} | Dana: {r[2]} | Nom: Rp {round(nom):10,d} | Kum: Rp {round(tot):12,d} | Ket: {r[3]}")
