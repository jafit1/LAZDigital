# tools/diag_sheet11.py
import openpyxl

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
wb = openpyxl.load_workbook(f_bank, data_only=True)

for sname in ["10", "11"]:
    ws = wb[sname]
    print("=" * 110)
    print("SHEET", sname, "| dims", ws.max_row, ws.max_column)
    hdr = [c.value for c in ws[1]]
    print("HEADER:", hdr)
    hit = []
    for i, r in enumerate(ws.iter_rows(values_only=True), 1):
        txt = " ".join(str(v).lower() for v in r if isinstance(v, str))
        if "pandak timur" in txt:
            hit.append(i)
    for h in hit:
        lo, hi = max(1, h - 4), min(ws.max_row, h + 3)
        print(f"--- rows {lo}..{hi} (hit {h}) ---")
        for i in range(lo, hi + 1):
            vals = [c.value for c in ws[i]]
            print(i, vals)
    print()
