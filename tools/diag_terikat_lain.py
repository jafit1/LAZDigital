# tools/diag_terikat_lain.py
# Hitung semua dana terikat khusus (selain bencana NTT/Aceh/Palestina) yang
# di penerimaan ber-label terikat dan di penyaluran seksi PENYALURAN/PENTASHARUFAN
# tanpa nama kantor. Contoh: air bersih, kekeringan, perpustakaan, pembangunan, dll.
import re
import openpyxl
from collections import defaultdict

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"

RE_NTT = re.compile(r'nusa\s*tenggara|\bntt\b|\bflores\b|gempa\s*n\s*t\s*t')
RE_ACEH = re.compile(r'aceh|sumatera|sumatra')
RE_PAL = re.compile(r'palestin|gaza|falastin|aqsa|al-?aqsh')
RE_KANTOR = re.compile(r'\b(kll|ull)\b')


def terikat_tag(u):
    t = str(u or "").lower()
    if RE_NTT.search(t):
        return "NTT"
    if RE_ACEH.search(t) and re.search(r'bencana|korban|donasi|gempa|respon', t):
        return "ACEH"
    if RE_PAL.search(t):
        return "PALESTINA"
    return None


def scan(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    out = []
    for s in wb.sheetnames:
        if "penyusutan" in s.lower():
            continue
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
            out.append({"sh": s, "tgl": str(r[0])[:10], "sec": cur, "deb": deb, "u": str(r[4] or "")})
    return out


rows = scan(f_bank) + scan(f_kas)

penerimaan = defaultdict(float)
penyaluran = defaultdict(float)
contoh = defaultdict(list)

for x in rows:
    u = x["u"]
    ul = u.lower()
    tag = terikat_tag(u)
    if x["sec"].startswith("PENERIMAAN"):
        if tag:
            continue
        if "infak terikat" in ul or "terikat" in ul:
            # kumpulkan kata kunci setelah 'terikat'
            m = re.search(r'terikat\s+(?:infak\s+)?([a-z0-9 ]{2,28})', ul)
            kunci = m.group(1).strip() if m else "(tanpa rincian)"
            penerimaan[kunci] += x["deb"]
            if len(contoh[kunci]) < 2:
                contoh[kunci].append(f'{x["tgl"]} Rp{x["deb"]:,.0f} {u[:60]}')
    elif x["sec"].startswith(("PENYALURAN", "PENTASYARUFAN", "PENTASHARUFAN")) and not RE_KANTOR.search(ul):
        if tag:
            continue
        penyaluran[x["sec"]] += x["deb"]

print("=== PENERIMAAN BER-LABEL 'TERIKAT' SELAIN BENCANA/PALESTINA ===")
tot = 0.0
for k, v in sorted(penerimaan.items(), key=lambda x: -x[1]):
    if v < 100_000:
        continue
    print(f"{v:16,.0f}  {k[:40]}")
    for c in contoh[k]:
        print("      -", c)
    tot += v
print(f"{tot:16,.0f}  TOTAL (label terikat non-bencana)")

print()
print("=== PENYALURAN TANPA NAMA KANTOR SELAIN BENCANA/PALESTINA ===")
tot = 0.0
for k, v in sorted(penyaluran.items(), key=lambda x: -x[1]):
    print(f"{v:16,.0f}  {k}")
    tot += v
print(f"{tot:16,.0f}  TOTAL")
