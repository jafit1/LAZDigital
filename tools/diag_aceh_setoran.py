# tools/diag_aceh_setoran.py
import openpyxl
import re
import importlib.util

spec = importlib.util.spec_from_file_location("bp", r"D:\LAZDigital\tools\build_perfect_both_periods.py")

from openpyxl.styles import Font, PatternFill, Alignment, Border, Side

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


def extract_kantor(uraian, acc="", sec=""):
    txt = (str(uraian or "") + " " + str(acc or "")).lower()
    if "sumatera aceh" in txt or "bencana sumatera" in txt:
        txt_clean = txt.replace("sumatera aceh", "").replace("bencana sumatera", "")
        m = re.search(r'\b(kll|ull)\s+([a-z0-9 ]+)', txt_clean)
        if m:
            return match_kll_name(m.group(0))
        return "DAERAH Bantul"
    if "masjid baiturrahman aceh" in txt or "ull masjid aceh" in txt or "unit layanan masjid baiturrahman" in txt:
        if "transport" in txt and "peresmian" in txt:
            return "DAERAH Bantul"
        return "ULL Masjid Baiturrahman Aceh"
    m = re.search(r'\b(kll|ull)\s+([a-z0-9 ]+)', txt)
    if m:
        res = match_kll_name(m.group(0))
        if res:
            return res
    return match_kll_name(txt)


rows = []

wb_kas = openpyxl.load_workbook(f_kas, data_only=True)
for sname in ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV']:
    ws = wb_kas[sname]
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
        if not cur_sec.startswith("PENERIMAAN"):
            continue
        k = extract_kantor(r[4], r[1], cur_sec)
        if k == "ULL Masjid Baiturrahman Aceh":
            rows.append({"tgl": str(r[0])[:10], "src": "Kas " + sname, "row": idx, "nom": d,
                         "uraian": r[4], "sec": cur_sec, "acc": r[1]})

wb_bank = openpyxl.load_workbook(f_bank, data_only=True)
for sname in ['1','2','3','4','5','6','7','8','9','10','11']:
    ws = wb_bank[sname]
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
        if not cur_sec.startswith("PENERIMAAN"):
            continue
        k = extract_kantor(r[4], r[1], cur_sec)
        if k == "ULL Masjid Baiturrahman Aceh":
            rows.append({"tgl": str(r[0])[:10], "src": "Bank " + sname, "row": idx, "nom": d,
                         "uraian": r[4], "sec": cur_sec, "acc": r[1]})

rows.sort(key=lambda x: (x["tgl"], x["src"]))
tot = 0.0
tot_okt = 0.0
print(f"{'TGL':12s} {'SUMBER':10s} {'BARIS':>5s} {'NOMINAL':>14s} {'KUM':>16s}  URAIAN")
for x in rows:
    tot += x["nom"]
    if x["tgl"] <= "2026-10-31":
        tot_okt += x["nom"]
    print(f"{x['tgl']:12s} {x['src']:10s} {x['row']:5d} {x['nom']:14,.0f} {tot:16,.0f}  {x['uraian']}")

print()
print(f"JUMLAH BARIS       : {len(rows)}")
print(f"TOTAL s.d. 31 OKT  : Rp {tot_okt:,.0f}")
print(f"TOTAL s.d. NOV     : Rp {tot:,.0f}")

print()
print("=== BARIS TANGGAL 28 SEPTEMBER 2026 YANG MASUK ULL ACEH ===")
for x in rows:
    if x["tgl"] == "2026-09-28":
        print(x)
