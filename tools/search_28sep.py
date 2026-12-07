# tools/search_28sep.py
import openpyxl

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"
f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"


def to_num(v):
    if v is None or v == "":
        return 0.0
    if isinstance(v, (int, float)):
        return float(v)
    s = str(v).strip().replace("Rp", "").replace(" ", "").replace(".", "").replace(",", ".")
    try:
        return float(s)
    except Exception:
        return 0.0


print("=" * 100)
print("A. JURNAL BANK - semua baris tanggal 28 September 2026")
wb = openpyxl.load_workbook(f_bank, data_only=True)
for sname in wb.sheetnames:
    ws = wb[sname]
    cur_sec = ""
    for idx, r in enumerate(ws.iter_rows(values_only=True), 1):
        if not r or len(r) < 2:
            continue
        if (r[0] is None or r[0] == "") and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        tgl = str(r[0])[:10]
        if tgl == "2026-09-28":
            print(f"[{sname}] r{idx:4d} | SEC={cur_sec[:28]:28s} | {r[1]} | D={to_num(r[2]):,.0f} | K={to_num(r[3]):,.0f} | {r[4]}")

print("=" * 100)
print("B. JURNAL KAS - semua baris tanggal 28 September 2026")
wb = openpyxl.load_workbook(f_kas, data_only=True)
for sname in wb.sheetnames:
    ws = wb[sname]
    cur_sec = ""
    for idx, r in enumerate(ws.iter_rows(values_only=True), 1):
        if not r or len(r) < 2:
            continue
        if (r[0] is None or r[0] == "") and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        tgl = str(r[0])[:10]
        if tgl == "2026-09-28":
            print(f"[{sname}] r{idx:4d} | SEC={cur_sec[:28]:28s} | {r[1]} | D={to_num(r[2]):,.0f} | K={to_num(r[3]):,.0f} | {r[4]}")

print("=" * 100)
print("C. DATA-transaksi - semua baris tanggal 28 September 2026")
wb = openpyxl.load_workbook(f_data, data_only=True)
for sname in wb.sheetnames:
    ws = wb[sname]
    for idx, r in enumerate(ws.iter_rows(values_only=True), 1):
        if not r:
            continue
        tgl = str(r[0])[:10]
        if tgl == "2026-09-28":
            vals = [c for c in r[:10] if c is not None]
            print(f"[{sname}] r{idx:4d} | {vals}")
