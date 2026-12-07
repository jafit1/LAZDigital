# tools/diag_daerah_out.py
# Hitung pengeluaran Daerah yang tidak lewat UMP kantor:
#  - penyaluran/pentasyarufan tanpa nama KLL/ULL di uraian
#  - pembelian persediaan (barang)
#  - khusus: dana kebencanaan NTT & Aceh/Sumatera
import re
import openpyxl
from collections import defaultdict

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"

KANTOR = re.compile(r'\b(kll|ull)\b')
NTT = re.compile(r'nusa\s*tenggara|\bntt\b|\bgempa\s*n\s*t\s*t\b|\bflores\b')
ACEH = re.compile(r'aceh|sumatera|sumatra|bencana')

EXCL = ("MUTASI", "PENERIMAAN", "UMP", "LPJ", "PENGEMBALIAN", "BIAYA ADMIN",
        "OPERASIONAL AMIL", "PERSEDIAAN", "SALDO AWAL")


def scan(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    out = []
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
            if deb <= 0:
                continue
            out.append({"sh": s, "tgl": str(r[0])[:10], "sec": cur, "deb": deb,
                        "u": str(r[4] or "")})
    return out


rows = scan(f_bank) + scan(f_kas)

salur = [x for x in rows if x["sec"].startswith(("PENYALURAN", "PENTASYARUFAN", "PENTASHARUFAN"))]
pers = [x for x in rows if x["sec"].startswith("PERSEDIAAN") or x["sec"].startswith("PEMBELIAN")]

print("=== A. PENYALURAN TANPA NAMA KANTOR (diduga milik Daerah) ===")
tot_a = 0.0
per_seksi = defaultdict(float)
for x in salur:
    if KANTOR.search(x["u"].lower()):
        continue
    tot_a += x["deb"]
    per_seksi[x["sec"]] += x["deb"]
for k, v in sorted(per_seksi.items(), key=lambda i: -i[1]):
    print(f"{v:16,.0f}  {k}")
print(f"{tot_a:16,.0f}  TOTAL A  (n={sum(1 for x in salur if not KANTOR.search(x['u'].lower()))})")

print()
print("=== B. PEMBELIAN PERSEDIAAN (barang, kas keluar) ===")
tot_b = sum(x["deb"] for x in pers)
print(f"{tot_b:16,.0f}  TOTAL B  (n={len(pers)})")

print()
print("=== C. PENYALURAN / PERSEDIAAN YANG MENYEBUT NTT ===")
tot_c = 0.0
for x in rows:
    if not (x["sec"].startswith(("PENYALURAN", "PERSEDIAAN", "PENTASYARUFAN", "PENTASHARUFAN"))):
        continue
    if NTT.search(x["u"].lower()):
        tot_c += x["deb"]
        print(f'{x["sh"]:3s} | {x["tgl"]} | {x["deb"]:14,.0f} | {x["sec"][:30]:30s} | {x["u"][:70]}')
print(f"{tot_c:16,.0f}  TOTAL C")

print()
print("=== D. PENYALURAN / PERSEDIAAN YANG MENYEBUT ACEH/SUMATERA/BENCANA ===")
tot_d = 0.0
for x in rows:
    if not (x["sec"].startswith(("PENYALURAN", "PERSEDIAAN", "PENTASYARUFAN", "PENTASHARUFAN"))):
        continue
    if ACEH.search(x["u"].lower()):
        tot_d += x["deb"]
        print(f'{x["sh"]:3s} | {x["tgl"]} | {x["deb"]:14,.0f} | {x["sec"][:30]:30s} | {x["u"][:70]}')
print(f"{tot_d:16,.0f}  TOTAL D")

print()
print("=== E. RINGKAS: penerimaan berlabel NTT / ACEH (setoran) ===")
for label, pat in (("NTT", NTT), ("ACEH/SUM", ACEH)):
    t = sum(x["deb"] for x in rows if x["sec"].startswith("PENERIMAAN") and pat.search(x["u"].lower()))
    print(f"{label:9s} setoran Rp{t:16,.0f}")
