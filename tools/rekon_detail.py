# tools/rekon_detail.py
import re
import openpyxl
from collections import defaultdict

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"

RE_ACC = re.compile(r'\d{6,}')
KAS_PREFIX = ("kas infak", "kas zakat", "kas amil", "kas umum", "kas kecil", "kas operasional", "kas ")


def is_acc(name):
    t = str(name or "").strip().lower()
    if not t:
        return False
    return bool(RE_ACC.search(t)) or t.startswith(KAS_PREFIX)


def ambil(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    buf = []
    for s in wb.sheetnames:
        if "penyusutan" in s.lower():
            continue
        ws = wb[s]
        for r in ws.iter_rows(values_only=True):
            if not r or len(r) < 4:
                continue
            name = r[1] if isinstance(r[1], str) else None
            if not name or not name.strip():
                continue
            deb = float(r[2]) if isinstance(r[2], (int, float)) else 0.0
            kre = float(r[3]) if isinstance(r[3], (int, float)) else 0.0
            if deb == 0 and kre == 0:
                continue
            buf.append([s, str(r[0])[:10], name.strip(), deb, kre, str(r[4] or "")])
    return buf


def pasangan(buf):
    out, i = [], 0
    while i < len(buf) - 1:
        a, b = buf[i], buf[i + 1]
        if a[1] == b[1] and (" ".join(a[5].lower().split()) == " ".join(b[5].lower().split())
                            or abs(a[3] - b[4]) < 1 or abs(a[4] - b[3]) < 1):
            out.append((a, b))
            i += 2
        else:
            out.append((a, None))
            i += 1
    if i == len(buf) - 1:
        out.append((buf[i], None))
    return out


trx = pasangan(ambil(f_bank)) + pasangan(ambil(f_kas))

lain_in = defaultdict(float)
lain_out = defaultdict(float)
unpaired = []
for a, b in trx:
    if b is None:
        unpaired.append(a)
        continue
    accs = [l for l in (a, b) if is_acc(l[2])]
    others = [l for l in (a, b) if not is_acc(l[2])]
    if len(accs) != 1 or not others:
        continue
    bank, other = accs[0], others[0]
    nm = other[2].strip().upper()
    if nm.startswith(("PENERIMAAN", "PENYALURAN", "PENTASYARUFAN", "PENTASHARUFAN", "PERSEDIAAN",
                      "BIAYA", "BEBAN", "OPERASIONAL", "ASET", "UMP", "MUTASI")):
        continue
    if bank[3] > 0:
        lain_in[other[2]] += max(bank[3], bank[4])
    else:
        lain_out[other[2]] += max(bank[3], bank[4])

print("=== MASUK, akun tidak lazim ===")
for k, v in sorted(lain_in.items(), key=lambda x: -x[1])[:25]:
    print(f"{v:16,.0f}  {k}")
print()
print("=== KELUAR, akun tidak lazim ===")
for k, v in sorted(lain_out.items(), key=lambda x: -x[1])[:25]:
    print(f"{v:16,.0f}  {k}")
print()
print(f"baris tanpa pasangan: {len(unpaired)}")
tot = 0.0
for a in unpaired[:40]:
    val = max(a[3], a[4])
    tot += val
    print(f"  {a[0]:4s} | {a[1]} | {'DEB' if a[3] else 'KRE'} {val:14,.0f} | {a[2][:40]:40s} | {a[5][:50]}")
print(f"  nilai 40 baris pertama: Rp{tot:,.0f}")
