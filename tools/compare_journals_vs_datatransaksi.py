# tools/compare_journals_vs_datatransaksi.py
import openpyxl
import re

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"
f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"

# 32 Canonical Kantor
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

def normalize_kantor(text):
    if not text:
        return None
    s = str(text).lower()
    # Remove punctuation
    s = re.sub(r'[^a-z0-9\s]', ' ', s)
    s = re.sub(r'\s+', ' ', s).strip()

    # Daerah
    if re.search(r'\bdaerah\s+bantul\b|\bpenghimpunan\s+daerah\b|\blazismu\s+daerah\b', s):
        return 'DAERAH Bantul'

    # SDUA
    if re.search(r'\bsdua\b', s):
        return 'KLL SDUA Bantul'

    # MBS Pleret
    if re.search(r'\bmbs\s*pleret\b|\bmbspleret\b', s):
        return 'KLL MBS Pleret'

    # Pundong
    if re.search(r'\bpundong\b|\bpudong\b', s):
        return 'KLL Pundong'

    # Imogiri
    if re.search(r'\bimogiri\b|\bimoghiri\b', s):
        if re.search(r'\bsmk\b', s):
            return 'KLL SMK Muhammadiyah 1 Imogiri'
        return 'KLL Imogiri'

    # SMK Imogiri
    if re.search(r'\bsmk.*imogiri\b', s):
        return 'KLL SMK Muhammadiyah 1 Imogiri'

    # Bambanglipuro / Bambang
    if re.search(r'\bbambanglipuro\b|\bbambang\b', s):
        if re.search(r'\bsmk\b', s):
            return 'KLL SMK Muhammadiyah 1 Bambang'
        if re.search(r'\bsmp\b', s):
            return 'ULL SMP Muhammadiyah 2 Bambanglipuro'
        return 'KLL Bambanglipuro'

    # Banguntapan
    if re.search(r'\bbanguntap+a*n\b', s):
        if re.search(r'\bselatan\b', s):
            return 'KLL Banguntapan Selatan'
        return 'KLL Banguntapan Utara'

    # Sewon
    if re.search(r'\bsewon\b', s):
        if re.search(r'\bselatan\b', s):
            return 'KLL Sewon Selatan'
        return 'KLL Sewon Utara'

    # Pandak
    if re.search(r'\bpandak\b', s):
        if re.search(r'\btimur\b', s):
            return 'KLL Pandak Timur'
        return 'KLL Pandak Barat'

    # Bantul Kota
    if re.search(r'\bbantul\s+kota\b', s):
        return 'KLL Bantul Kota'

    # SMK 1 Bantul
    if re.search(r'\bsmk.*bantul\b', s) and not re.search(r'\bbambang\b', s):
        return 'KLL SMK Muhammadiyah 1 Bantul'

    # Kretek
    if re.search(r'\bkretek\b|\bkreteg\b', s):
        return 'KLL Kretek'

    # Srandakan
    if re.search(r'\bsrandakan\b|\bsradakan\b', s):
        return 'KLL Srandakan'

    # Sanden
    if re.search(r'\bsanden\b', s):
        return 'KLL Sanden'

    # Jetis
    if re.search(r'\bjetis\b', s):
        return 'KLL Jetis'

    # Sedayu
    if re.search(r'\bsedayu\b', s):
        return 'KLL Sedayu'

    # Pajangan
    if re.search(r'\bpajangan\b', s):
        return 'KLL Pajangan'

    # Piyungan
    if re.search(r'\bpiyungan\b|\bpiyugan\b', s):
        return 'KLL Piyungan'

    # Trirenggo
    if re.search(r'\btrirenggo\b', s):
        return 'KLL Trirenggo'

    # Pleret
    if re.search(r'\bpleret\b', s) and not re.search(r'\bmbs\b', s):
        return 'KLL Pleret'

    # Kasihan
    if re.search(r'\bkasihan\b', s):
        if re.search(r'\bmts\b', s):
            return 'ULL MTs Kasihan'
        return 'KLL Kasihan'

    # Aceh
    if re.search(r'\baceh\b|\bbaitur+ahman\b', s):
        return 'ULL Masjid Baiturrahman Aceh'

    # Gluntung
    if re.search(r'\bgluntung\b|\bat\s*taqwa\b', s):
        return 'ULL Masjid At Taqwa Gluntung'

    # PKU
    if re.search(r'\bpku\b', s):
        return 'KLL RS PKU Muh Bantul'

    # Dlingo
    if re.search(r'\bdlingo\b', s):
        return 'KLL Dlingo'

    return None

# Test normalization
test_samples = [
    'kll pudong', 'kll imoghiri', 'kll smk muh imogiri', 'ull masjid aceh',
    'ull mts n kasihan', 'kll sdua bantul', 'kll mbspleret', 'kll banguntapaan utara',
    'kll kreteg', 'kll sradakan', 'kll sewon selatan', 'kll pandak timur'
]
print("=== TESTING NORMALIZATION ===")
for t in test_samples:
    print(f"{t:28s} -> {normalize_kantor(t)}")
