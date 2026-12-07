# tools/rekon_kas.py
# Rekonsiliasi kas: saldo awal + semua arus kas riil (bukan notional per kantor).
# Pasangkan tiap transaksi (2 baris: satu rekening kas/bank + satu akun lawan),
# lalu kelompokkan arus keluar per jenis.
import re
import openpyxl
from collections import defaultdict

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"
SALDO_AWAL = 3_571_646_380

RE_ACC = re.compile(r'\d{6,}')
KAS_PREFIX = ("kas infak", "kas zakat", "kas amil", "kas umum", "kas kecil", "kas operasional", "kas ")


def is_acc(name):
    t = str(name or "").strip().lower()
    if not t:
        return False
    return bool(RE_ACC.search(t)) or t.startswith(KAS_PREFIX)


def kategori(acc_name):
    a = str(acc_name or "").strip().upper()
    if a.startswith("PENERIMAAN"):
        return "PENERIMAAN"
    if a.startswith(("PENYALURAN", "PENTASYARUFAN", "PENTASHARUFAN")):
        return "PENYALURAN"
    if a.startswith("PERSEDIAAN"):
        return "PERSEDIAAN"
    if a.startswith(("BIAYA", "BEBAN")):
        return "BIAYA"
    if a.startswith("OPERASIONAL"):
        return "OPERASIONAL"
    if a.startswith(("ASET", "INVENTARIS", "AKUMULASI")):
        return "ASET"
    if a.startswith("UMP"):
        return "UMP"
    if a.startswith("MUTASI"):
        return "MUTASI"
    return "LAIN"


def transaksi(path):
    wb = openpyxl.load_workbook(path, data_only=True)
    out = []
    for s in wb.sheetnames:
        if "penyusutan" in s.lower():
            continue
        ws = wb[s]
        buf = []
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
            buf.append((s, str(r[0])[:10], name.strip(), deb, kre, str(r[4] or "")))
        # pasangkan berurutan: baris debit + baris kredit berikutnya
        i = 0
        while i < len(buf) - 1:
            a, b = buf[i], buf[i + 1]
            same_date = a[1] == b[1]
            same_ket = " ".join(a[5].lower().split()) == " ".join(b[5].lower().split())
            if same_date and (same_ket or abs(a[3] - b[4]) < 1 or abs(a[4] - b[3]) < 1):
                out.append((a, b))
                i += 2
            else:
                out.append((a, None))
                i += 1
        if i == len(buf) - 1:
            out.append((buf[i], None))
    return out


trx = transaksi(f_bank) + transaksi(f_kas)
print("pasangan transaksi:", len(trx))

masuk = defaultdict(float)
keluar = defaultdict(float)
internal = 0.0
unpaired = 0

for a, b in trx:
    if b is None:
        unpaired += 1
        continue
    lines = [a, b]
    accs = [l for l in lines if is_acc(l[2])]
    others = [l for l in lines if not is_acc(l[2])]
    if len(accs) == 2:
        internal += abs(accs[0][3] - accs[0][4])
        continue
    if len(accs) == 0:
        continue
    bank = accs[0]
    other = others[0]
    kat = kategori(other[2])
    nominal = max(bank[3], bank[4])
    if bank[3] > 0:      # rekening didebet -> uang masuk
        masuk[kat] += nominal
    else:                # rekening dikredit -> uang keluar
        keluar[kat] += nominal

print(f"transfer antar rekening (net 0): Rp{internal:,.0f}")
print(f"baris tanpa pasangan: {unpaired}")
print()
print("=== UANG MASUK KE REKENING ===")
tm = 0.0
for k, v in sorted(masuk.items(), key=lambda x: -x[1]):
    print(f"{v:18,.0f}  {k}")
    tm += v
print(f"{tm:18,.0f}  TOTAL MASUK")
print()
print("=== UANG KELUAR DARI REKENING ===")
tk = 0.0
for k, v in sorted(keluar.items(), key=lambda x: -x[1]):
    print(f"{v:18,.0f}  {k}")
    tk += v
print(f"{tk:18,.0f}  TOTAL KELUAR")
print()
print(f"NET            : Rp{tm - tk:,.0f}")
print(f"SALDO AWAL     : Rp{SALDO_AWAL:,.0f}")
print(f"SALDO AKHIR    : Rp{SALDO_AWAL + tm - tk:,.0f}   <-- posisi riil seluruh rekening")
