# tools/diag_terikat_channel.py
import openpyxl
import re
from collections import defaultdict

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"
f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"


def to_num(val):
    if val is None or val == "":
        return 0.0
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).strip().replace("Rp", "").replace(" ", "").replace(".", "")
    s = s.replace(",", ".")
    try:
        return float(s)
    except Exception:
        return 0.0


def match_kll_name(s):
    s = s.lower()
    if re.search(r'\bsdua\b', s): return 'KLL SDUA Bantul'
    if re.search(r'\bmbs\s*pleret\b|\bmbspleret\b', s): return 'KLL MBS Pleret'
    if re.search(r'\bpundong\b|\bpudong\b', s): return 'KLL Pundong'
    if re.search(r'\bsmk.*imogiri\b', s): return 'KLL SMK Muhammadiyah 1 Imogiri'
    if re.search(r'\bimogiri\b|\bimoghiri\b', s): return 'KLL Imogiri'
    if re.search(r'\bsmp.*bambanglipuro\b', s): return 'ULL SMP Muhammadiyah 2 Bambanglipuro'
    if re.search(r'\bsmk.*bambang\b', s): return 'KLL SMK Muhammadiyah 1 Bambang'
    if re.search(r'\bbambanglipuro\b|\bbambang\b', s): return 'KLL Bambanglipuro'
    if re.search(r'\bbanguntap+a*n.*selatan\b', s): return 'KLL Banguntapan Selatan'
    if re.search(r'\bbanguntap+a*n\b', s): return 'KLL Banguntapan Utara'
    if re.search(r'\bsewon.*selatan\b', s): return 'KLL Sewon Selatan'
    if re.search(r'\bsewon\b', s): return 'KLL Sewon Utara'
    if re.search(r'\bpandak.*timur\b', s): return 'KLL Pandak Timur'
    if re.search(r'\bpandak\b', s): return 'KLL Pandak Barat'
    if re.search(r'\bbantul\s+kota\b', s): return 'KLL Bantul Kota'
    if re.search(r'\bsmk.*bantul\b', s): return 'KLL SMK Muhammadiyah 1 Bantul'
    if re.search(r'\bkretek\b|\bkreteg\b', s): return 'KLL Kretek'
    if re.search(r'\bsrandakan\b|\bsradakan\b', s): return 'KLL Srandakan'
    if re.search(r'\bsanden\b', s): return 'KLL Sanden'
    if re.search(r'\bjetis\b', s): return 'KLL Jetis'
    if re.search(r'\bsedayu\b', s): return 'KLL Sedayu'
    if re.search(r'\bpajangan\b', s): return 'KLL Pajangan'
    if re.search(r'\bpiyungan\b|\bpiyugan\b', s): return 'KLL Piyungan'
    if re.search(r'\btrirenggo\b', s): return 'KLL Trirenggo'
    if re.search(r'\bpleret\b', s): return 'KLL Pleret'
    if re.search(r'\bmts.*kasihan\b', s): return 'ULL MTs Kasihan'
    if re.search(r'\bkasihan\b', s): return 'KLL Kasihan'
    if re.search(r'\bgluntung\b|\bat\s*taqwa\b', s): return 'ULL Masjid At Taqwa Gluntung'
    if re.search(r'\bpku\b', s): return 'KLL RS PKU Muh Bantul'
    if re.search(r'\bdlingo\b', s): return 'KLL Dlingo'
    if re.search(r'\bdaerah\s+bantul\b|\bpenghimpunan\s+daerah\b', s): return 'DAERAH Bantul'
    return None


def extract_kantor(uraian, acc=""):
    txt = (str(uraian or "") + " " + str(acc or "")).lower()
    if "sumatera aceh" in txt or "bencana sumatera" in txt:
        txt_clean = txt.replace("sumatera aceh", "").replace("bencana sumatera", "")
        m = re.search(r'\b(kll|ull)\s+([a-z0-9 ]+)', txt_clean)
        if m:
            return match_kll_name(m.group(0))
        return "DAERAH Bantul"
    if "masjid baiturrahman aceh" in txt or "ull masjid aceh" in txt or "unit layanan masjid baiturrahman" in txt:
        return "ULL Masjid Baiturrahman Aceh"
    m = re.search(r'\b(kll|ull)\s+([a-z0-9 ]+)', txt)
    if m:
        res = match_kll_name(m.group(0))
        if res:
            return res
    return match_kll_name(txt)


def fund_type(u):
    u = u.lower()
    if "nusa tenggara" in u or re.search(r'\bntt\b', u) or "flores" in u:
        return "NTT"
    if "kekeringan" in u:
        return "KEKERINGAN"
    if "air bersih" in u:
        return "AIR BERSIH"
    if "gempa" in u:
        return "GEMPA"
    return "LAIN"


per_kantor = defaultdict(lambda: defaultdict(float))
samples = defaultdict(list)

for label, path, sheets in [
    ("Kas", f_kas, ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV']),
    ("Bank", f_bank, ['1','2','3','4','5','6','7','8','9','10','11']),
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
            if d <= 0 or "TERIKAT" not in cur_sec or not cur_sec.startswith("PENERIMAAN"):
                continue
            u = str(r[4] or "")
            ft = fund_type(u)
            if ft == "LAIN":
                continue
            k = extract_kantor(u, r[1])
            if not k:
                continue
            per_kantor[k][ft] += d
            if len(samples[(k, ft)]) < 3:
                samples[(k, ft)].append(f"{str(r[0])[:10]} Rp{d:,.0f} {label} {sname} r{idx}: {u}")

print("=" * 100)
print("A. DANA KEMANUSIAAN (NTT/KEKERINGAN/AIR BERSIH/GEMPA) YANG DIJURNAL ATAS NAMA KLL/ULL")
print("=" * 100)
grand = defaultdict(float)
for k in sorted(per_kantor, key=lambda x: -sum(per_kantor[x].values())):
    tot = sum(per_kantor[k].values())
    print(f"\n{k:38s} TOTAL Rp {tot:14,.0f}")
    for ft, v in sorted(per_kantor[k].items(), key=lambda kv: -kv[1]):
        print(f"    {ft:12s} Rp {v:14,.0f}")
        grand[ft] += v
print("\nTOTAL SELURUHNYA:", f"Rp {sum(grand.values()):,.0f}")
for ft, v in sorted(grand.items(), key=lambda kv: -kv[1]):
    print(f"  {ft:12s} Rp {v:14,.0f}")

print()
print("=" * 100)
print("B. KONSULTASI MASTER: 'AIR BERSIH' & 'KEKERINGAN' DI SHEET HIMPUN - PER KONSOLIDASI")
print("=" * 100)
wb_data = openpyxl.load_workbook(f_data, data_only=True)
ws_h = wb_data['Himpun']
agg = defaultdict(lambda: defaultdict(float))
for r in ws_h.iter_rows(min_row=2, values_only=True):
    if not r or not r[1]:
        continue
    ket = str(r[3] or "").lower()
    dana = str(r[2] or "")
    if "air bersih" in ket:
        agg["AIR BERSIH"][r[1]] += to_num(r[4])
    elif "kekeringan" in ket:
        agg["KEKERINGAN"][r[1]] += to_num(r[4])
for ft in agg:
    print(f"\n{ft}:")
    for k, v in sorted(agg[ft].items(), key=lambda kv: -kv[1]):
        print(f"   {k:38s} Rp {v:14,.0f}")

print()
print("=" * 100)
print("C. BARIS ULL MASJID BAITURRAHMAN ACEH DI SHEET HIMPUN BULAN SEPTEMBER 2026")
print("=" * 100)
for idx, r in enumerate(ws_h.iter_rows(min_row=2, values_only=True), 2):
    if r and r[1] == 'ULL Masjid Baiturrahman Aceh':
        t = str(r[0])[:10]
        if "2026-09-01" <= t <= "2026-09-30":
            print(f"r{idx:<6d} {t} | {r[2]:18s} | Rp {to_num(r[4]):12,.0f} | {r[3]}")
