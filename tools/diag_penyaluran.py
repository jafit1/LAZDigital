# tools/diag_penyaluran.py
# Pisahkan penyaluran yang didanai UMP kantor (ada pasangan kredit UMP)
# dari penyaluran dana Daerah sendiri (tanpa pasangan UMP).
import openpyxl
from collections import defaultdict

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"


def norm(u):
    return " ".join(str(u or "").lower().split())[:60]


def scan(path, label):
    wb = openpyxl.load_workbook(path, data_only=True)
    rows = []
    for s in wb.sheetnames:
        ws = wb[s]
        cur = ""
        for r in ws.iter_rows(values_only=True):
            if not r or len(r) < 2:
                continue
            if (r[0] is None or r[0] == "") and r[1]:
                cur = str(r[1]).strip().upper()
                continue
            deb = float(r[2]) if isinstance(r[2], (int, float)) else 0.0
            kre = float(r[3]) if len(r) > 3 and isinstance(r[3], (int, float)) else 0.0
            if deb <= 0 and kre <= 0:
                continue
            rows.append({"sh": s, "tgl": str(r[0])[:10], "sec": cur,
                         "deb": deb, "kre": kre, "u": str(r[4] or "")})
    return rows


bank = scan(f_bank, "bank")
kas = scan(f_kas, "kas")

# pasangan kredit: baris kredit di seksi UMP dengan uraian mirip
credit_pool = defaultdict(float)
for x in bank:
    if x["kre"] > 0:
        credit_pool[(x["sh"], x["tgl"], round(x["kre"]), norm(x["u"])[:40])] += 1

sec_tot = defaultdict(float)
unmatched = []
matched_tot = 0.0
for x in bank:
    if x["deb"] <= 0:
        continue
    s = x["sec"]
    if not (s.startswith("PENYALURAN") or s.startswith("PENTASYARUFAN") or s.startswith("PENTASHARUFAN")):
        continue
    sec_tot[s] += x["deb"]
    key = (x["sh"], x["tgl"], round(x["deb"]), norm(x["u"])[:40])
    if credit_pool.get(key):
        matched_tot += x["deb"]
    else:
        unmatched.append(x)

print("=== TOTAL PENYALURAN PER SEKSI (debit) ===")
grand = 0.0
for k, v in sorted(sec_tot.items(), key=lambda i: -i[1]):
    print(f"{v:16,.0f}  {k}")
    grand += v
print(f"{grand:16,.0f}  TOTAL PENYALURAN")
print(f"{matched_tot:16,.0f}  berpasangan kredit UMP (program kantor)")
um = sum(x['deb'] for x in unmatched)
print(f"{um:16,.0f}  TANPA pasangan UMP -> milik Daerah")
print()

print("=== PENYALURAN TANPA PASANGAN UMP, per seksi ===")
per = defaultdict(lambda: [0, 0.0])
for x in unmatched:
    per[x["sec"]][0] += 1
    per[x["sec"]][1] += x["deb"]
for k, (c, v) in sorted(per.items(), key=lambda i: -i[1][1]):
    print(f"{v:16,.0f}  {c:60s} ({c if False else ''}) n={c}")

print()
print("=== ROW YANG MENYEBUT ACEH / NTT / LAZISMU WILAYAH ===")
for x in bank:
    u = x["u"].lower()
    if ("aceh" in u or "ntt" in u or "nusa tenggara" in u or "lazismu wilayah" in u) and (x["deb"] > 0):
        print(f'{x["sh"]:3s} | {x["tgl"]} | {x["deb"]:14,.0f} | {x["sec"][:34]:34s} | {x["u"][:80]}')
