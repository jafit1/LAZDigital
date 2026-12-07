# tools/audit_aceh_all_sources.py
import openpyxl

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"
f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"

wb_bank = openpyxl.load_workbook(f_bank, data_only=True)
wb_kas = openpyxl.load_workbook(f_kas, data_only=True)
wb_data = openpyxl.load_workbook(f_data, data_only=True)

print("=== 1. SEMUA BARIS ULL MASJID ACEH DI DATA-TRANSAKSI (HIMPUN) ===")
ws_h = wb_data['Himpun']
h_dt = []
for idx, r in enumerate(ws_h.iter_rows(min_row=2, values_only=True), 2):
    if r and r[1] == 'ULL Masjid Baiturrahman Aceh':
        h_dt.append({"row": idx, "tgl": str(r[0])[:10], "dana": r[2], "nom": r[4], "amil": r[7], "ket": r[3]})

print(f"Total baris Himpun di DATA-transaksi: {len(h_dt)}, Total: {sum(x['nom'] for x in h_dt):,}")

print("\n=== 2. SEMUA BARIS ULL MASJID ACEH DI JURNAL KAS ===")
kas_aceh = []
for sname in ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV']:
    ws = wb_kas[sname]
    cur_sec = ""
    for idx, r in enumerate(ws.iter_rows(values_only=True), 1):
        if not r or len(r) < 2: continue
        if (r[0] is None or r[0] == '') and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        txt = (str(r[1] or '') + ' ' + str(r[4] or '')).lower()
        d = r[2] if isinstance(r[2], (int, float)) else 0.0
        if ("masjid baiturrahman aceh" in txt or "ull masjid aceh" in txt or "unit layanan masjid baiturrahman" in txt) and "sumatera" not in txt:
            if cur_sec.startswith("PENERIMAAN") and d > 0:
                kas_aceh.append({"sheet": sname, "row": idx, "tgl": str(r[0])[:10], "nom": d, "uraian": r[4], "sec": cur_sec})

print(f"Total baris Setoran Kas di Jurnal Kas: {len(kas_aceh)}, Total: {sum(x['nom'] for x in kas_aceh):,}")

print("\n=== 3. SEMUA BARIS ULL MASJID ACEH DI JURNAL BANK ===")
bank_setor = []
bank_ump = []
bank_lpj = []

for sname in ['1','2','3','4','5','6','7','8','9','10','11']:
    ws = wb_bank[sname]
    cur_sec = ""
    for idx, r in enumerate(ws.iter_rows(values_only=True), 1):
        if not r or len(r) < 2: continue
        if (r[0] is None or r[0] == '') and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        txt = (str(r[1] or '') + ' ' + str(r[4] or '')).lower()
        d = r[2] if isinstance(r[2], (int, float)) else 0.0
        if ("masjid baiturrahman aceh" in txt or "ull masjid aceh" in txt or "unit layanan masjid baiturrahman" in txt) and "sumatera" not in txt:
            if cur_sec.startswith("PENERIMAAN") and d > 0:
                bank_setor.append({"sheet": sname, "row": idx, "tgl": str(r[0])[:10], "nom": d, "uraian": r[4], "sec": cur_sec})
            elif cur_sec.startswith("UMP") and "LPJ" not in cur_sec and d > 0:
                bank_ump.append({"sheet": sname, "row": idx, "tgl": str(r[0])[:10], "nom": d, "uraian": r[4], "sec": cur_sec})
            elif "LPJ" in cur_sec and d > 0:
                bank_lpj.append({"sheet": sname, "row": idx, "tgl": str(r[0])[:10], "nom": d, "uraian": r[4], "sec": cur_sec})

print(f"Total baris Setoran Bank: {len(bank_setor)}, Total: {sum(x['nom'] for x in bank_setor):,}")
print(f"Total baris UMP Keluar  : {len(bank_ump)}, Total: {sum(x['nom'] for x in bank_ump):,}")
print(f"Total baris LPJ         : {len(bank_lpj)}, Total: {sum(x['nom'] for x in bank_lpj):,}")
