# tools/probe_old_logic.py
import openpyxl, re

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"


def to_num(val):
    if val is None or val == "":
        return 0.0
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).strip().replace("Rp", "").replace(" ", "").replace(".", "").replace(",", ".")
    try:
        return float(s)
    except Exception:
        return 0.0


tot_setor = 0.0
tot_ump = 0.0
tot_lpj = 0.0
sec_seen = {}
missed = []

for label, path, sheets in [
    ("Bank", f_bank, ['1','2','3','4','5','6','7','8','9','10','11']),
    ("Kas", f_kas, ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV']),
]:
    wb = openpyxl.load_workbook(path, data_only=True)
    for sname in sheets:
        ws = wb[sname]
        cur_sec = ""
        for idx, r in enumerate(ws.iter_rows(values_only=True), 1):
            if not r or len(r) < 2:
                continue
            if (r[0] is None or r[0] == "") and r[1]:
                cur_sec = str(r[1]).strip().upper()
                continue
            d = to_num(r[2])
            if d <= 0:
                continue
            is_okt = (str(r[0])[:10] <= "2026-10-31")
            if cur_sec.startswith("PENERIMAAN"):
                tot_setor += d
                if not is_okt:
                    missed.append((f"{label} {sname}", idx, str(r[0])[:10], d, cur_sec, r[4]))
            elif cur_sec.startswith("UMP") and "LPJ" not in cur_sec:
                tot_ump += d
            elif "LPJ" in cur_sec:
                tot_lpj += d

print("PENERIMAAN TOTAL (semua baris) :", f"{tot_setor:,.0f}")
print("UMP TOTAL                      :", f"{tot_ump:,.0f}")
print("LPJ TOTAL                      :", f"{tot_lpj:,.0f}")
print("baris penerimaan setelah 31 Okt:", len(missed), f"{sum(x[3] for x in missed):,.0f}")
