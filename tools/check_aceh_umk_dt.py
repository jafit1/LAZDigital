# tools/check_aceh_umk_dt.py
import openpyxl

f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"
wb_data = openpyxl.load_workbook(f_data, data_only=True)
ws_u = wb_data['UMK-LPJ']

print("=== DAFTAR UMK-LPJ ULL MASJID ACEH DI DATA-TRANSAKSI (1).XLSX ===")
tot_umk = 0
tot_lpj = 0
tot_sisa = 0

for idx, r in enumerate(ws_u.iter_rows(min_row=2, values_only=True), 1):
    if r and r[2] == 'ULL Masjid Baiturrahman Aceh':
        umk = float(r[5]) if isinstance(r[5], (int, float)) else 0.0
        lpj = float(r[9]) if isinstance(r[9], (int, float)) else 0.0
        sisa = float(r[10]) if isinstance(r[10], (int, float)) else 0.0
        tot_umk += umk
        tot_lpj += lpj
        tot_sisa += sisa
        print(f"Row {idx:3d} | Tgl UMK: {str(r[0])[:10]} | UMK: Rp {round(umk):10,d} | Tgl LPJ: {str(r[8])[:10]} | LPJ: Rp {round(lpj):10,d} | Sisa UMK: Rp {round(sisa):10,d} | Ket: {r[4]}")

print("\nTotal UMK  : Rp", round(tot_umk))
print("Total LPJ  : Rp", round(tot_lpj))
print("Sisa Belum LPJ: Rp", round(tot_sisa))
