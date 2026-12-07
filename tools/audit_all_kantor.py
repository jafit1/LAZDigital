# tools/audit_all_kantor.py
import openpyxl
import re

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"
f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"

canonical = [
    'DAERAH Bantul',
    'KLL Kretek',
    'KLL Bambanglipuro',
    'KLL Pundong',
    'KLL Srandakan',
    'KLL SDUA Bantul',
    'KLL Pandak Barat',
    'KLL Piyungan',
    'KLL Sewon Utara',
    'KLL Imogiri',
    'KLL MBS Pleret',
    'KLL Banguntapan Utara',
    'KLL Dlingo',
    'KLL SMK Muhammadiyah 1 Bantul',
    'KLL Trirenggo',
    'KLL Banguntapan Selatan',
    'KLL SMK Muhammadiyah 1 Bambang',
    'KLL Sanden',
    'KLL Jetis',
    'KLL Pandak Timur',
    'KLL Sedayu',
    'KLL Sewon Selatan',
    'KLL Pleret',
    'KLL SMK Muhammadiyah 1 Imogiri',
    'KLL Bantul Kota',
    'KLL Pajangan',
    'ULL MTs Kasihan',
    'ULL Masjid Baiturrahman Aceh',
    'ULL Masjid At Taqwa Gluntung',
    'KLL RS PKU Muh Bantul',
    'ULL SMP Muhammadiyah 2 Bambanglipuro',
    'KLL Kasihan'
]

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

# Precise kantor matching
def extract_kantor(uraian, acc="", sec=""):
    txt = (str(uraian or "") + " " + str(acc or "")).lower()
    
    # 1. Pengecualian bencana sumatera / aceh umum (bukan ULL Masjid Aceh)
    if "sumatera aceh" in txt or "bencana sumatera" in txt:
        # Ini infak kemanusiaan bencana sumatera aceh, cari siapa KLL penghimpunnya!
        # Misal: "INFAK KEMANUSIAAN SUMATERA ACEH KLL PAJANGAN" -> Pajangan
        txt_clean = txt.replace("sumatera aceh", "").replace("bencana sumatera", "")
        m_kll = re.search(r'\b(kll|ull)\s+([a-z0-9 ]+)', txt_clean)
        if m_kll:
            return match_kll_name(m_kll.group(0))
        return "DAERAH Bantul"

    # 2. ULL Masjid Baiturrahman Aceh
    if "masjid baiturrahman aceh" in txt or "ull masjid aceh" in txt or "unit layanan masjid baiturrahman" in txt:
        # Pastikan bukan penyaluran transport pak zainal/qomaru
        if "transport" in txt and "peresmian" in txt:
            return "DAERAH Bantul"
        return "ULL Masjid Baiturrahman Aceh"

    # 3. Match KLL standard
    m_kll = re.search(r'\b(kll|ull)\s+([a-z0-9 ]+)', txt)
    if m_kll:
        res = match_kll_name(m_kll.group(0))
        if res: return res

    # 4. Fallback search direct keywords
    return match_kll_name(txt)

def match_kll_name(s):
    s = s.lower()
    if re.search(r'\bsdua\b', s): return 'KLL SDUA Bantul'
    if re.search(r'\bmbs\s*pleret\b|\bmbspleret\b', s): return 'KLL MBS Pleret'
    if re.search(r'\bpundong\b|\bpudong\b', s): return 'KLL Pundong'
    
    if re.search(r'\bsmk.*imogiri\b|\bsmk\s+muh\s+imogiri\b', s): return 'KLL SMK Muhammadiyah 1 Imogiri'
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

# Load Saldo Awal from DATA-transaksi
wb_data = openpyxl.load_workbook(f_data, data_only=True)
ws_sa = wb_data['Saldo Awal']
sa_map = {k: 0.0 for k in canonical}
for r in ws_sa.iter_rows(min_row=2, values_only=True):
    if r and r[1]:
        k = extract_kantor(r[1])
        if k in canonical:
            sa_map[k] += to_num(r[5])

# Audit mutasi dari Bank & Kas
wb_bank = openpyxl.load_workbook(f_bank, data_only=True)
wb_kas = openpyxl.load_workbook(f_kas, data_only=True)

himpun_okt = {k: 0.0 for k in canonical}
ump_okt = {k: 0.0 for k in canonical}
lpj_okt = {k: 0.0 for k in canonical}

himpun_nov = {k: 0.0 for k in canonical}
ump_nov = {k: 0.0 for k in canonical}
lpj_nov = {k: 0.0 for k in canonical}

# Bank
for sname in ['1','2','3','4','5','6','7','8','9','10','11']:
    ws = wb_bank[sname]
    cur_sec = ""
    for r in ws.iter_rows(values_only=True):
        if not r or len(r) < 2: continue
        if (r[0] is None or r[0] == '') and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        d = to_num(r[2])
        if d <= 0: continue
        tgl_str = str(r[0])[:10]
        k = extract_kantor(r[4], r[1], cur_sec)
        if not k:
            # If no KLL detected, belongs to Daerah
            k = 'DAERAH Bantul'

        is_okt = (tgl_str <= "2026-10-31")

        if cur_sec.startswith("PENERIMAAN"):
            himpun_nov[k] += d
            if is_okt: himpun_okt[k] += d
        elif cur_sec.startswith("UMP") and not "LPJ" in cur_sec:
            ump_nov[k] += d
            if is_okt: ump_okt[k] += d
        elif cur_sec.startswith("PENGEMBALIAN"):
            ump_nov[k] -= d
            if is_okt: ump_okt[k] -= d
        elif "LPJ" in cur_sec:
            lpj_nov[k] += d
            if is_okt: lpj_okt[k] += d

# Kas
for sname in ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV']:
    ws = wb_kas[sname]
    cur_sec = ""
    for r in ws.iter_rows(values_only=True):
        if not r or len(r) < 2: continue
        if (r[0] is None or r[0] == '') and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        d = to_num(r[2])
        if d <= 0: continue
        tgl_str = str(r[0])[:10]
        k = extract_kantor(r[4], r[1], cur_sec)
        if not k:
            k = 'DAERAH Bantul'

        is_okt = (tgl_str <= "2026-10-31")

        if cur_sec.startswith("PENERIMAAN"):
            himpun_nov[k] += d
            if is_okt: himpun_okt[k] += d

print("=== REKAP PER KANTOR: S/D 31 OKTOBER 2026 ===")
print(f"{'Kantor':32s} | {'Saldo Awal':14s} | {'Setoran':14s} | {'UMP':14s} | {'Setor-UMP':14s} | {'Total Sisa Kas':16s}")
print("-" * 115)

for k in sorted(canonical):
    sa = sa_map[k]
    h = himpun_okt[k]
    u = ump_okt[k]
    s_min_u = h - u
    tot_sisa = sa + h - u
    def f(n): return f"{round(n):,}".replace(",", ".")
    print(f"{k:32s} | {f(sa):14s} | {f(h):14s} | {f(u):14s} | {f(s_min_u):14s} | {f(tot_sisa):16s}")
