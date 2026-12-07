# tools/calc_aceh_exact.py
import openpyxl

f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"
f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"

wb_data = openpyxl.load_workbook(f_data, data_only=True)
wb_bank = openpyxl.load_workbook(f_bank, data_only=True)
wb_kas = openpyxl.load_workbook(f_kas, data_only=True)

def to_num(val):
    if val is None or val == "":
        return 0.0
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).strip().replace("Rp", "").replace(" ", "").replace(".", "")
    s = s.replace(",", ".")
    try:
        return float(s)
    except:
        return 0.0

print("=== HITUNG EXACT DARI DATA-TRANSAKSI (1).XLSX ===")
ws_h = wb_data['Himpun']
ws_u = wb_data['UMK-LPJ']

himpun_dt = 0
amil_dt = 0
for r in ws_h.iter_rows(min_row=2, values_only=True):
    if r and r[1] == 'ULL Masjid Baiturrahman Aceh':
        himpun_dt += to_num(r[4])
        amil_dt += to_num(r[7])

ump_dt = 0
lpj_dt = 0
sisa_umk_dt = 0
for r in ws_u.iter_rows(min_row=2, values_only=True):
    if r and r[2] == 'ULL Masjid Baiturrahman Aceh':
        ump_dt += to_num(r[5])
        lpj_dt += to_num(r[9])
        sisa_umk_dt += to_num(r[10])

print("Himpun (Setoran) :", himpun_dt)
print("Hak Amil         :", amil_dt)
print("Setoran Bersih   :", himpun_dt - amil_dt)
print("UMP Ditarik      :", ump_dt)
print("LPJ Masuk        :", lpj_dt)
print("Sisa UMP Belum LPJ:", sisa_umk_dt)
print("Setoran - UMP    :", himpun_dt - ump_dt)
print("Setoran Bersih - UMP :", (himpun_dt - amil_dt) - ump_dt)

# Now check Jurnals strictly matching ULL Masjid Baiturrahman Aceh
print("\n=== HITUNG EXACT DARI JURNAL KAS & BANK ===")
# Setoran
setor_jurnal = 0
# UMP
ump_jurnal = 0
# LPJ
lpj_jurnal = 0

for sname in ['1','2','3','4','5','6','7','8','9','10','11']:
    ws = wb_bank[sname]
    cur_sec = ""
    for r in ws.iter_rows(values_only=True):
        if not r or len(r) < 2: continue
        if (r[0] is None or r[0] == '') and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        txt = (str(r[1] or '') + ' ' + str(r[4] or '')).lower()
        d = to_num(r[2])
        # Only match if it actually belongs to the unit ULL Masjid Aceh, not generic disaster
        is_ull_aceh = "ull masjid" in txt or "ull masjid baiturrahman" in txt or "unit layanan masjid baiturrahman" in txt
        if is_ull_aceh:
            if cur_sec.startswith("PENERIMAAN") and d > 0:
                setor_jurnal += d
            elif cur_sec.startswith("UMP") and not "LPJ" in cur_sec and d > 0:
                ump_jurnal += d
            elif "LPJ" in cur_sec and d > 0:
                lpj_jurnal += d

for sname in ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV']:
    ws = wb_kas[sname]
    cur_sec = ""
    for r in ws.iter_rows(values_only=True):
        if not r or len(r) < 2: continue
        if (r[0] is None or r[0] == '') and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        txt = (str(r[1] or '') + ' ' + str(r[4] or '')).lower()
        d = to_num(r[2])
        is_ull_aceh = "ull masjid" in txt or "ull masjid baiturrahman" in txt or "unit layanan masjid baiturrahman" in txt
        if is_ull_aceh:
            if cur_sec.startswith("PENERIMAAN") and d > 0:
                setor_jurnal += d
            elif cur_sec.startswith("UMP") and not "LPJ" in cur_sec and d > 0:
                ump_jurnal += d
            elif "LPJ" in cur_sec and d > 0:
                lpj_jurnal += d

print("JURNAL: Setoran     :", setor_jurnal)
print("JURNAL: UMP Keluar  :", ump_jurnal)
print("JURNAL: LPJ Masuk   :", lpj_jurnal)
print("JURNAL: Setor - UMP :", setor_jurnal - ump_jurnal)
