# tools/analisa2025_check.py
import openpyxl
from collections import defaultdict

f = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\[2025] DATA-transaksi.xlsx"
wb = openpyxl.load_workbook(f, data_only=True, read_only=True)

ws = wb["Analisa"]
rows = list(ws.iter_rows(values_only=True))
head = rows[1]
print("HEADER:", head)
print("TOTAL ROW1:", rows[0][4:])

data = []
for i, r in enumerate(rows[2:], 3):
    if not r or not r[1]:
        continue
    data.append({
        "baris": i, "kode": r[0], "nama": r[1], "alias": r[2], "dana": r[3],
        "umkAwal": float(r[4] or 0), "awal": float(r[5] or 0),
        "himpun": float(r[6] or 0), "amil": float(r[7] or 0),
        "salur": float(r[8] or 0), "umkAkhir": float(r[9] or 0),
        "akhir": float(r[10] or 0),
    })

print("\nJUMLAH BARIS:", len(data))
tot = {k: sum(x[k] for x in data) for k in ["awal", "himpun", "amil", "salur", "umkAkhir", "akhir"]}
print("TOTAL HITUNG:", {k: round(v, 2) for k, v in tot.items()})

print("\n=== UJI RUMUS: akhir = awal + himpun - salur - umkAkhir ===")
b = []
for x in data:
    kira = x["awal"] + x["himpun"] - x["salur"] - x["umkAkhir"]
    if abs(kira - x["akhir"]) > 0.05:
        b.append((x, kira))
print("baris tidak cocok:", len(b))
for x, kira in b[:25]:
    print(f'  {x["baris"]:4d} {x["nama"][:28]:28s} {x["dana"][:22]:22s}');
    print(f'       akhir {x["akhir"]:16,.2f} | kira {kira:16,.2f} | selisih {x["akhir"]-kira:14,.2f} | himpun {x["himpun"]:14,.0f} amil {x["amil"]:14,.0f} salur {x["salur"]:14,.0f} umkAkhir {x["umkAkhir"]:12,.0f}')

print("\n=== REKAP PER KONSOLIDASI (Saldo Kas Akhir) ===")
per = defaultdict(lambda: [0.0, 0.0, 0.0, 0.0])
for x in data:
    p = per[x["nama"]]
    p[0] += x["awal"]; p[1] += x["himpun"]; p[2] += x["salur"]; p[3] += x["akhir"]
for nama, p in sorted(per.items(), key=lambda z: -z[1][3]):
    print(f"{nama[:42]:42s} | awal {p[0]:16,.2f} | himpun {p[1]:16,.0f} | salur {p[2]:16,.0f} | AKHIR {p[3]:16,.2f}")

print("\n=== SALDO AWAL SHEET vs ANALISA ===")
sa = {}
for r in wb["Saldo Awal"].iter_rows(min_row=2, values_only=True):
    if not r or not r[1]:
        continue
    key = (str(r[1]).strip(), str(r[2]).strip())
    sa[key] = sa.get(key, 0.0) + float(r[5] or 0)
tidak = []
for x in data:
    if x["awal"] == 0:
        continue
    key = (x["nama"], x["dana"].replace("_", " "))
    v = sa.get(key, 0.0)
    if abs(v - x["awal"]) > 0.05:
        tidak.append((x, key, v))
print("baris awal tidak cocok dengan sheet Saldo Awal:", len(tidak))
for x, key, v in tidak[:20]:
    print(f'  {x["nama"][:26]:26s} {x["dana"][:20]:20s} analisa {x["awal"]:14,.2f} | sheet {v:14,.2f} | key {key}')
