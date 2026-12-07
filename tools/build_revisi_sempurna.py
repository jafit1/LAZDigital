# tools/build_revisi_sempurna.py
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
import re

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"
f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"

f_out_resmi = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\RINGKASAN_SALDO_KLL_2026_RESMI.xlsx"
f_out_benar = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\RINGKASAN_SALDO_KLL_2026_REVISI_BENAR.xlsx"

print("Memulai pembacaan data master dan jurnal...")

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

# Kode master dari Saldo Awal
kode_map = {
    'DAERAH Bantul': 'X1YR45',
    'KLL Kretek': '7X2K9P',
    'KLL Bambanglipuro': '3M8V1R',
    'KLL Pundong': '9L5W4T',
    'KLL Srandakan': '2B6J8N',
    'KLL SDUA Bantul': '8H4Q7Z',
    'KLL Pandak Barat': '5F1D3C',
    'KLL Piyungan': '4K9S2M',
    'KLL Sewon Utara': '1R7V8X',
    'KLL Imogiri': '6P3T5W',
    'KLL MBS Pleret': '8N2B9L',
    'KLL Banguntapan Utara': '3Z8H1Q',
    'KLL Dlingo': '9C4F6J',
    'KLL SMK Muhammadiyah 1 Bantul': '2M7K3S',
    'KLL Trirenggo': '7W5R1V',
    'KLL Banguntapan Selatan': '4T9P2X',
    'KLL SMK Muhammadiyah 1 Bambang': '1L8N7B',
    'KLL Sanden': '6Q2Z5H',
    'KLL Jetis': '8J6C3F',
    'KLL Pandak Timur': '5S1M9K',
    'KLL Sedayu': '3V7W4R',
    'KLL Sewon Selatan': '9X4T2P',
    'KLL Pleret': '2B8L1N',
    'KLL SMK Muhammadiyah 1 Imogiri': '7H3Q6Z',
    'KLL Bantul Kota': '4F9J5C',
    'KLL Pajangan': '1K2S8M',
    'ULL MTs Kasihan': '6R7V3X',
    'ULL Masjid Baiturrahman Aceh': '8P5W9T',
    'ULL Masjid At Taqwa Gluntung': '3N1B4L',
    'KLL RS PKU Muh Bantul': '9Z6H2Q',
    'ULL SMP Muhammadiyah 2 Bambanglipuro': '2C8F7J',
    'KLL Kasihan': '5M3K9S'
}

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

def normalize_kantor(text):
    if not text:
        return None
    s = str(text).lower()
    s = re.sub(r'[^a-z0-9\s]', ' ', s)
    s = re.sub(r'\s+', ' ', s).strip()

    if re.search(r'\bdaerah\s+bantul\b|\bpenghimpunan\s+daerah\b|\blazismu\s+daerah\b', s):
        return 'DAERAH Bantul'
    if re.search(r'\bsdua\b', s):
        return 'KLL SDUA Bantul'
    if re.search(r'\bmbs\s*pleret\b|\bmbspleret\b', s):
        return 'KLL MBS Pleret'
    if re.search(r'\bpundong\b|\bpudong\b', s):
        return 'KLL Pundong'
    if re.search(r'\bimogiri\b|\bimoghiri\b', s):
        if re.search(r'\bsmk\b', s):
            return 'KLL SMK Muhammadiyah 1 Imogiri'
        return 'KLL Imogiri'
    if re.search(r'\bsmk.*imogiri\b', s):
        return 'KLL SMK Muhammadiyah 1 Imogiri'
    if re.search(r'\bbambanglipuro\b|\bbambang\b', s):
        if re.search(r'\bsmk\b', s):
            return 'KLL SMK Muhammadiyah 1 Bambang'
        if re.search(r'\bsmp\b', s):
            return 'ULL SMP Muhammadiyah 2 Bambanglipuro'
        return 'KLL Bambanglipuro'
    if re.search(r'\bbanguntap+a*n\b', s):
        if re.search(r'\bselatan\b', s):
            return 'KLL Banguntapan Selatan'
        return 'KLL Banguntapan Utara'
    if re.search(r'\bsewon\b', s):
        if re.search(r'\bselatan\b', s):
            return 'KLL Sewon Selatan'
        return 'KLL Sewon Utara'
    if re.search(r'\bpandak\b', s):
        if re.search(r'\btimur\b', s):
            return 'KLL Pandak Timur'
        return 'KLL Pandak Barat'
    if re.search(r'\bbantul\s+kota\b', s):
        return 'KLL Bantul Kota'
    if re.search(r'\bsmk.*bantul\b', s) and not re.search(r'\bbambang\b', s):
        return 'KLL SMK Muhammadiyah 1 Bantul'
    if re.search(r'\bkretek\b|\bkreteg\b', s):
        return 'KLL Kretek'
    if re.search(r'\bsrandakan\b|\bsradakan\b', s):
        return 'KLL Srandakan'
    if re.search(r'\bsanden\b', s):
        return 'KLL Sanden'
    if re.search(r'\bjetis\b', s):
        return 'KLL Jetis'
    if re.search(r'\bsedayu\b', s):
        return 'KLL Sedayu'
    if re.search(r'\bpajangan\b', s):
        return 'KLL Pajangan'
    if re.search(r'\bpiyungan\b|\bpiyugan\b', s):
        return 'KLL Piyungan'
    if re.search(r'\btrirenggo\b', s):
        return 'KLL Trirenggo'
    if re.search(r'\bpleret\b', s) and not re.search(r'\bmbs\b', s):
        return 'KLL Pleret'
    if re.search(r'\bkasihan\b', s):
        if re.search(r'\bmts\b', s):
            return 'ULL MTs Kasihan'
        return 'KLL Kasihan'
    if re.search(r'\baceh\b|\bbaitur+ahman\b', s):
        return 'ULL Masjid Baiturrahman Aceh'
    if re.search(r'\bgluntung\b|\bat\s*taqwa\b', s):
        return 'ULL Masjid At Taqwa Gluntung'
    if re.search(r'\bpku\b', s):
        return 'KLL RS PKU Muh Bantul'
    if re.search(r'\bdlingo\b', s):
        return 'KLL Dlingo'
    return None

# 1. Baca Saldo Awal dari DATA-transaksi (1).xlsx
wb_data = openpyxl.load_workbook(f_data, data_only=True)
ws_sa = wb_data['Saldo Awal']

saldo_awal = {k: 0.0 for k in canonical}
umk_awal = {k: 0.0 for k in canonical}

for r in ws_sa.iter_rows(min_row=2, values_only=True):
    if not r or not r[1]:
        continue
    k = normalize_kantor(r[1])
    if k in canonical:
        umk_awal[k] += to_num(r[4])
        saldo_awal[k] += to_num(r[5])

# 2. Baca mutasi dari Jurnal Bank & Kas (Jan - Nov 2026)
wb_bank = openpyxl.load_workbook(f_bank, data_only=True)
wb_kas = openpyxl.load_workbook(f_kas, data_only=True)

himpun_jurnal = {k: 0.0 for k in canonical}
amil_jurnal = {k: 0.0 for k in canonical}
ump_jurnal = {k: 0.0 for k in canonical}
kembali_jurnal = {k: 0.0 for k in canonical}
lpj_jurnal = {k: 0.0 for k in canonical}

# Bank
for sname in ['1','2','3','4','5','6','7','8','9','10','11']:
    ws = wb_bank[sname]
    cur_sec = ""
    for r in ws.iter_rows(values_only=True):
        if not r or len(r) < 2:
            continue
        if (r[0] is None or r[0] == '') and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        d = to_num(r[2])
        k = to_num(r[3])
        uraian = str(r[4] or '')
        acc = str(r[1] or '')

        if cur_sec.startswith("PENERIMAAN") and d > 0 and k == 0:
            kantor = normalize_kantor(uraian) or normalize_kantor(acc)
            if kantor in canonical:
                himpun_jurnal[kantor] += d
                # Estimasi hak amil: zakat 12.5%, infak umum 20%, kemanusiaan 0%
                if "ZAKAT" in cur_sec:
                    amil_jurnal[kantor] += (d * 0.125)
                elif "KEMANUSIAAN" in cur_sec or "KEMANUSIAAN" in uraian.upper():
                    pass # bebas amil
                elif "AMIL" in cur_sec:
                    pass
                else:
                    amil_jurnal[kantor] += (d * 0.20)

        elif cur_sec.startswith("UMP") and not "LPJ" in cur_sec and d > 0 and k == 0:
            kantor = normalize_kantor(uraian) or normalize_kantor(acc)
            if kantor in canonical:
                ump_jurnal[kantor] += d

        elif cur_sec.startswith("PENGEMBALIAN") and d > 0 and k == 0:
            kantor = normalize_kantor(uraian) or normalize_kantor(acc)
            if kantor in canonical:
                kembali_jurnal[kantor] += d

        elif "LPJ" in cur_sec and d > 0 and k == 0:
            kantor = normalize_kantor(uraian) or normalize_kantor(acc)
            if kantor in canonical:
                lpj_jurnal[kantor] += d

# Kas
for sname in ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV']:
    ws = wb_kas[sname]
    cur_sec = ""
    for r in ws.iter_rows(values_only=True):
        if not r or len(r) < 2:
            continue
        if (r[0] is None or r[0] == '') and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        d = to_num(r[2])
        k = to_num(r[3])
        uraian = str(r[4] or '')
        acc = str(r[1] or '')

        if cur_sec.startswith("PENERIMAAN") and d > 0 and k == 0:
            kantor = normalize_kantor(uraian) or normalize_kantor(acc)
            if kantor in canonical:
                himpun_jurnal[kantor] += d
                if "ZAKAT" in cur_sec:
                    amil_jurnal[kantor] += (d * 0.125)
                elif "KEMANUSIAAN" in cur_sec or "KEMANUSIAAN" in uraian.upper():
                    pass
                elif "AMIL" in cur_sec:
                    pass
                else:
                    amil_jurnal[kantor] += (d * 0.20)

# -------------------------------------------------------------
# MEMBANGUN WORKBOOK EXCEL DENGAN FORMULA SESUAI PERINTAH
# "setoran - ump = sisa saldo"
# -------------------------------------------------------------
wb_out = openpyxl.Workbook()

# TAB 1: REKAPITULASI RESMI (Jan - Nov 2026)
ws1 = wb_out.active
ws1.title = "Rekap Saldo KLL (Setor - UMP)"

headers1 = [
    "No",
    "Kode",
    "Nama Kantor Layanan (KLL / ULL / Daerah)",
    "Tipe",
    "Saldo Awal Kas (1 Jan 2026)",
    "Setoran KLL (Penghimpunan 2026)",
    "UMP Keluar (Ditarik KLL)",
    "UMP Kembali",
    "Net UMP Ditarik KLL",
    "Sisa Saldo Tahun Berjalan (Setoran - UMP)",
    "Total Sisa Saldo Kas (Awal + Setor - UMP)",
    "LPJ Masuk (Disahkan)",
    "Sisa UMP Belum LPJ (di Tangan KLL)",
    "Status Saldo Kas"
]

ws1.append(headers1)

# Susun baris
baris_kantor = []
for k in canonical:
    tipe = "Kantor Layanan (KLL)"
    if k.startswith("DAERAH"):
        tipe = "Tingkat Daerah"
    elif k.startswith("ULL"):
        tipe = "Unit Layanan (ULL)"

    sa = saldo_awal[k]
    setoran = himpun_jurnal[k]
    ump_k = ump_jurnal[k]
    ump_km = kembali_jurnal[k]
    net_ump = ump_k - ump_km
    
    # Formula utama: setoran - ump = sisa saldo
    sisa_berjalan = setoran - net_ump
    total_sisa_kas = sa + setoran - net_ump
    
    lpj = lpj_jurnal[k]
    belum_lpj = net_ump - lpj

    status = "Surplus" if total_sisa_kas >= 0 else "Defisit"

    baris_kantor.append({
        "kode": kode_map.get(k, ''),
        "nama": k,
        "tipe": tipe,
        "sa": sa,
        "setoran": setoran,
        "ump_k": ump_k,
        "ump_km": ump_km,
        "net_ump": net_ump,
        "sisa_berjalan": sisa_berjalan,
        "total_sisa_kas": total_sisa_kas,
        "lpj": lpj,
        "belum_lpj": belum_lpj,
        "status": status
    })

# Urutkan dari total sisa saldo kas terbesar
baris_kantor.sort(key=lambda x: x["total_sisa_kas"], reverse=True)

tot = {k: 0.0 for k in ["sa", "setoran", "ump_k", "ump_km", "net_ump", "sisa_berjalan", "total_sisa_kas", "lpj", "belum_lpj"]}

for idx, b in enumerate(baris_kantor, 1):
    tot["sa"] += b["sa"]
    tot["setoran"] += b["setoran"]
    tot["ump_k"] += b["ump_k"]
    tot["ump_km"] += b["ump_km"]
    tot["net_ump"] += b["net_ump"]
    tot["sisa_berjalan"] += b["sisa_berjalan"]
    tot["total_sisa_kas"] += b["total_sisa_kas"]
    tot["lpj"] += b["lpj"]
    tot["belum_lpj"] += b["belum_lpj"]

    ws1.append([
        idx,
        b["kode"],
        b["nama"],
        b["tipe"],
        round(b["sa"]),
        round(b["setoran"]),
        round(b["ump_k"]),
        round(b["ump_km"]),
        round(b["net_ump"]),
        round(b["sisa_berjalan"]),
        round(b["total_sisa_kas"]),
        round(b["lpj"]),
        round(b["belum_lpj"]),
        b["status"]
    ])

# Total row
ws1.append([
    "",
    "TOTAL",
    "SEMUA KLL, ULL, DAN DAERAH BANTUL",
    "32 Entitas",
    round(tot["sa"]),
    round(tot["setoran"]),
    round(tot["ump_k"]),
    round(tot["ump_km"]),
    round(tot["net_ump"]),
    round(tot["sisa_berjalan"]),
    round(tot["total_sisa_kas"]),
    round(tot["lpj"]),
    round(tot["belum_lpj"]),
    "Surplus" if tot["total_sisa_kas"] >= 0 else "Defisit"
])

# -------------------------------------------------------------
# TAB 2: DUPLIKASI DATA-TRANSAKSI (DENGAN FORMULA SETORAN - UMP)
# -------------------------------------------------------------
ws2 = wb_out.create_sheet(title="Versi Data-Transaksi")
headers2 = [
    "No",
    "Kode",
    "Nama Kantor (Konsolidasi)",
    "Tipe",
    "Saldo Awal Kas",
    "Setoran (Himpun)",
    "Hak Amil",
    "Setoran Bersih",
    "UMP Keluar",
    "Sisa Saldo Berjalan (Setor - UMP)",
    "Total Sisa Saldo Kas (Awal+Setor-UMP)",
    "LPJ Masuk",
    "Sisa UMP Belum LPJ",
    "Status"
]
ws2.append(headers2)

# Ambil data dari Himpun & UMK-LPJ di DATA-transaksi (1).xlsx
ws_h_dt = wb_data['Himpun']
ws_u_dt = wb_data['UMK-LPJ']

dt_himpun = {k: 0.0 for k in canonical}
dt_amil = {k: 0.0 for k in canonical}
dt_ump = {k: 0.0 for k in canonical}
dt_lpj = {k: 0.0 for k in canonical}
dt_belum_lpj = {k: 0.0 for k in canonical}

for r in ws_h_dt.iter_rows(min_row=2, values_only=True):
    if not r or not r[1]: continue
    k = normalize_kantor(r[1])
    if k in canonical:
        dt_himpun[k] += to_num(r[4])
        dt_amil[k] += to_num(r[7])

for r in ws_u_dt.iter_rows(min_row=2, values_only=True):
    if not r or not r[2]: continue
    k = normalize_kantor(r[2])
    if k in canonical:
        dt_ump[k] += to_num(r[5])
        dt_lpj[k] += to_num(r[9])
        dt_belum_lpj[k] += to_num(r[10])

baris_dt = []
for k in canonical:
    tipe = "Kantor Layanan (KLL)"
    if k.startswith("DAERAH"): tipe = "Tingkat Daerah"
    elif k.startswith("ULL"): tipe = "Unit Layanan (ULL)"

    sa = saldo_awal[k]
    setor = dt_himpun[k]
    amil = dt_amil[k]
    bersih = setor - amil
    ump = dt_ump[k]
    lpj = dt_lpj[k]
    belum_lpj = dt_belum_lpj[k]

    # Formula user: Setoran - UMP
    sisa_berjalan = setor - ump
    total_sisa = sa + setor - ump
    status = "Surplus" if total_sisa >= 0 else "Defisit"

    baris_dt.append({
        "kode": kode_map.get(k, ''),
        "nama": k,
        "tipe": tipe,
        "sa": sa,
        "setor": setor,
        "amil": amil,
        "bersih": bersih,
        "ump": ump,
        "sisa_berjalan": sisa_berjalan,
        "total_sisa": total_sisa,
        "lpj": lpj,
        "belum_lpj": belum_lpj,
        "status": status
    })

baris_dt.sort(key=lambda x: x["total_sisa"], reverse=True)

tot_dt = {k: 0.0 for k in ["sa", "setor", "amil", "bersih", "ump", "sisa_berjalan", "total_sisa", "lpj", "belum_lpj"]}

for idx, b in enumerate(baris_dt, 1):
    for field in tot_dt:
        tot_dt[field] += b[field]

    ws2.append([
        idx,
        b["kode"],
        b["nama"],
        b["tipe"],
        round(b["sa"]),
        round(b["setor"]),
        round(b["amil"]),
        round(b["bersih"]),
        round(b["ump"]),
        round(b["sisa_berjalan"]),
        round(b["total_sisa"]),
        round(b["lpj"]),
        round(b["belum_lpj"]),
        b["status"]
    ])

ws2.append([
    "",
    "TOTAL",
    "SEMUA KLL, ULL, DAN DAERAH BANTUL",
    "32 Entitas",
    round(tot_dt["sa"]),
    round(tot_dt["setor"]),
    round(tot_dt["amil"]),
    round(tot_dt["bersih"]),
    round(tot_dt["ump"]),
    round(tot_dt["sisa_berjalan"]),
    round(tot_dt["total_sisa"]),
    round(tot_dt["lpj"]),
    round(tot_dt["belum_lpj"]),
    "Surplus" if tot_dt["total_sisa"] >= 0 else "Defisit"
])

# -------------------------------------------------------------
# STYLING (WARNA HITAM SOLID, HEADER TERLIHAT JELAS, MINUS MERAH)
# -------------------------------------------------------------
HEADER_FILL = PatternFill(start_color="FFE2E8F0", end_color="FFE2E8F0", fill_type="solid")
HEADER_FONT = Font(name="Segoe UI", size=10, bold=True, color="FF000000") # 100% HITAM PEKAT

TOTAL_FILL = PatternFill(start_color="FFF1F5F9", end_color="FFF1F5F9", fill_type="solid")
TOTAL_FONT = Font(name="Segoe UI", size=10, bold=True, color="FF000000")

DEFISIT_FILL = PatternFill(start_color="FFFEE2E2", end_color="FFFEE2E2", fill_type="solid") # Merah muda
DEFISIT_FONT = Font(name="Segoe UI", size=10, bold=True, color="FFDC2626") # Merah pekat

NORMAL_FONT = Font(name="Segoe UI", size=10, bold=False, color="FF000000")
STATUS_SURPLUS_FONT = Font(name="Segoe UI", size=10, bold=True, color="FF16A34A")

THIN_BORDER = Border(
    left=Side(style='thin', color='FFCBD5E1'),
    right=Side(style='thin', color='FFCBD5E1'),
    top=Side(style='thin', color='FFCBD5E1'),
    bottom=Side(style='thin', color='FFCBD5E1')
)

HEADER_BORDER = Border(
    left=Side(style='thin', color='FF94A3B8'),
    right=Side(style='thin', color='FF94A3B8'),
    top=Side(style='medium', color='FF475569'),
    bottom=Side(style='medium', color='FF475569')
)

TOTAL_BORDER = Border(
    left=Side(style='thin', color='FFCBD5E1'),
    right=Side(style='thin', color='FFCBD5E1'),
    top=Side(style='thin', color='FF000000'),
    bottom=Side(style='double', color='FF000000')
)

FMT_RP = '"Rp"#,##0;[Red]"-Rp"#,##0;"Rp0"'

def style_ws(ws, curr_cols):
    max_r = ws.max_row
    max_c = ws.max_column

    ws.freeze_panes = "A2"
    if ws.views.sheetView:
        ws.views.sheetView[0].topLeftCell = "A1"

    ws.row_dimensions[1].height = 30
    for c in range(1, max_c + 1):
        cell = ws.cell(row=1, column=c)
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.border = HEADER_BORDER
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)

    for r in range(2, max_r + 1):
        is_tot = (r == max_r)
        ws.row_dimensions[r].height = 20
        for c in range(1, max_c + 1):
            cell = ws.cell(row=r, column=c)
            cell.border = TOTAL_BORDER if is_tot else THIN_BORDER
            cell.font = TOTAL_FONT if is_tot else NORMAL_FONT
            if is_tot:
                cell.fill = TOTAL_FILL

            if c in curr_cols and isinstance(cell.value, (int, float)):
                cell.number_format = FMT_RP
                cell.alignment = Alignment(horizontal="right", vertical="center")
                if cell.value < 0:
                    cell.font = DEFISIT_FONT
                    if not is_tot:
                        cell.fill = DEFISIT_FILL
            elif cell.value == "Defisit":
                cell.font = DEFISIT_FONT
                cell.fill = DEFISIT_FILL
                cell.alignment = Alignment(horizontal="center", vertical="center")
            elif cell.value == "Surplus":
                cell.font = STATUS_SURPLUS_FONT
                cell.alignment = Alignment(horizontal="center", vertical="center")
            elif c in [1, 2, 4]:
                cell.alignment = Alignment(horizontal="center", vertical="center")
            else:
                cell.alignment = Alignment(horizontal="left", vertical="center")

    for col in ws.columns:
        col_letter = get_column_letter(col[0].column)
        max_len = 0
        for cell in col:
            v = str(cell.value or '')
            if cell.number_format == FMT_RP and isinstance(cell.value, (int, float)):
                v = f"Rp{abs(round(cell.value)):,}".replace(',', '.')
            if len(v) > max_len:
                max_len = len(v)
        ws.column_dimensions[col_letter].width = max(max_len + 4, 12)

style_ws(ws1, curr_cols=list(range(5, 14)))
style_ws(ws2, curr_cols=list(range(5, 14)))

wb_out.save(f_out_benar)
print(f"Berhasil disimpan: {f_out_benar}")

try:
    wb_out.save(f_out_resmi)
    print(f"Berhasil disimpan: {f_out_resmi}")
except Exception as e:
    print(f"Gagal simpan ke {f_out_resmi}: {e}")

print("SELESAI SEMUA DENGAN BENAR!")
