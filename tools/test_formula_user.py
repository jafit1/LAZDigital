# tools/test_formula_user.py
import openpyxl

f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"
wb = openpyxl.load_workbook(f_data, data_only=True)

def to_num(val):
    if val is None or val == "":
        return 0.0
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).strip().replace("Rp", "").replace(" ", "").replace(".", "")
    s = s.replace(",", ".")
    try:
        return float(s)
    except:
        return 0.0

# 1. Saldo Awal per kantor
ws_sa = wb['Saldo Awal']
sa_kantor = {}
for r in ws_sa.iter_rows(min_row=2, values_only=True):
    if not r or not r[1]:
        continue
    k = str(r[1]).strip()
    if k not in sa_kantor:
        sa_kantor[k] = {"kas_awal": 0.0, "umk_awal": 0.0, "kode": str(r[6] or '')}
    sa_kantor[k]["kas_awal"] += to_num(r[5])
    sa_kantor[k]["umk_awal"] += to_num(r[4])

# 2. Himpun (Setoran) per kantor
ws_h = wb['Himpun']
h_kantor = {}
for r in ws_h.iter_rows(min_row=2, values_only=True):
    if not r or not r[1]:
        continue
    k = str(r[1]).strip()
    if k not in h_kantor:
        h_kantor[k] = {"himpun": 0.0, "amil": 0.0, "wajib": 0.0, "count": 0}
    nom = to_num(r[4])
    amil = to_num(r[7])
    wajib = to_num(r[6])
    h_kantor[k]["himpun"] += nom
    h_kantor[k]["amil"] += amil
    h_kantor[k]["wajib"] += wajib
    h_kantor[k]["count"] += 1

# 3. UMK-LPJ per kantor
ws_u = wb['UMK-LPJ']
u_kantor = {}
for r in ws_u.iter_rows(min_row=2, values_only=True):
    if not r or not r[2]: # Col 2 is Konsolidasi
        continue
    k = str(r[2]).strip()
    if k not in u_kantor:
        u_kantor[k] = {"umk": 0.0, "lpj": 0.0, "sisa_umk": 0.0, "count": 0}
    umk = to_num(r[5])     # Col 5 is Nominal UMK
    lpj = to_num(r[9])     # Col 9 is Nominal LPJ
    sisa = to_num(r[10])   # Col 10 is Sisa UMK
    u_kantor[k]["umk"] += umk
    u_kantor[k]["lpj"] += lpj
    u_kantor[k]["sisa_umk"] += sisa
    u_kantor[k]["count"] += 1

print(f"{'Kantor':32s} | {'Kas Awal':14s} | {'Setoran':14s} | {'UMP/UMK':14s} | {'LPJ Masuk':14s} | {'Belum LPJ':14s} | {'Setor-UMP':14s} | {'Awal+Setor-UMP':16s}")
print("-" * 135)

all_kantor = sorted(sa_kantor.keys())

for k in all_kantor:
    sa = sa_kantor[k]["kas_awal"]
    h = h_kantor.get(k, {}).get("himpun", 0.0)
    ump = u_kantor.get(k, {}).get("umk", 0.0)
    lpj = u_kantor.get(k, {}).get("lpj", 0.0)
    belum_lpj = u_kantor.get(k, {}).get("sisa_umk", 0.0)
    
    setor_min_ump = h - ump
    total_sisa_saldo = sa + h - ump

    def f(n):
        return f"{round(n):,}".replace(",", ".")

    print(f"{k:32s} | {f(sa):14s} | {f(h):14s} | {f(ump):14s} | {f(lpj):14s} | {f(belum_lpj):14s} | {f(setor_min_ump):14s} | {f(total_sisa_saldo):16s}")
