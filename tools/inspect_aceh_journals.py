# tools/inspect_aceh_journals.py
import openpyxl

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"

wb_bank = openpyxl.load_workbook(f_bank, data_only=True)
wb_kas = openpyxl.load_workbook(f_kas, data_only=True)

print("=== TRANSAKSI ACEH DI JURNAL BANK ===")
for sname in ['1','2','3','4','5','6','7','8','9','10','11']:
    ws = wb_bank[sname]
    cur_sec = ""
    for idx, r in enumerate(ws.iter_rows(values_only=True), 1):
        if not r or len(r) < 2: continue
        if (r[0] is None or r[0] == '') and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        txt = (str(r[1] or '') + ' ' + str(r[4] or '')).lower()
        if "aceh" in txt or "baiturrahman" in txt:
            print(f"Sheet {sname} row {idx} | Sec: {cur_sec} | Tgl: {r[0]} | Acc: {r[1]} | Debet: {r[2]} | Kredit: {r[3]} | Uraian: {r[4]}")

print("\n=== TRANSAKSI ACEH DI JURNAL KAS ===")
for sname in ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV']:
    ws = wb_kas[sname]
    cur_sec = ""
    for idx, r in enumerate(ws.iter_rows(values_only=True), 1):
        if not r or len(r) < 2: continue
        if (r[0] is None or r[0] == '') and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        txt = (str(r[1] or '') + ' ' + str(r[4] or '')).lower()
        if "aceh" in txt or "baiturrahman" in txt:
            print(f"Sheet {sname} row {idx} | Sec: {cur_sec} | Tgl: {r[0]} | Acc: {r[1]} | Debet: {r[2]} | Kredit: {r[3]} | Uraian: {r[4]}")
