# tools/build_perfect_both_periods.py
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter
import re

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"
f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"

f_out_final = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\SALDO_KLL_ULL_DAERAH_2026_FINAL.xlsx"
f_out_rangkuman = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\RANGKUMAN_SALDO_KLL_ULL_DAERAH_2026.xlsx"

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

def extract_kantor(uraian, acc="", sec=""):
    txt = (str(uraian or "") + " " + str(acc or "")).lower()
    
    # 1. Pengecualian bencana sumatera / aceh umum (bukan ULL Masjid Aceh)
    if "sumatera aceh" in txt or "bencana sumatera" in txt:
        txt_clean = txt.replace("sumatera aceh", "").replace("bencana sumatera", "")
        m_kll = re.search(r'\b(kll|ull)\s+([a-z0-9 ]+)', txt_clean)
        if m_kll:
            return match_kll_name(m_kll.group(0))
        return "DAERAH Bantul"

    # 2. ULL Masjid Baiturrahman Aceh
    if "masjid baiturrahman aceh" in txt or "ull masjid aceh" in txt or "unit layanan masjid baiturrahman" in txt:
        if "transport" in txt and "peresmian" in txt:
            return "DAERAH Bantul"
        return "ULL Masjid Baiturrahman Aceh"

    # 3. Match KLL standard
    m_kll = re.search(r'\b(kll|ull)\s+([a-z0-9 ]+)', txt)
    if m_kll:
        res = match_kll_name(m_kll.group(0))
        if res: return res

    return match_kll_name(txt)

# 1. Saldo Awal
wb_data = openpyxl.load_workbook(f_data, data_only=True)
ws_sa = wb_data['Saldo Awal']
sa_map = {k: 0.0 for k in canonical}

for r in ws_sa.iter_rows(min_row=2, values_only=True):
    if r and r[1]:
        k = extract_kantor(r[1])
        if k in canonical:
            sa_map[k] += to_num(r[5])

# 2. Jurnal Bank & Kas
wb_bank = openpyxl.load_workbook(f_bank, data_only=True)
wb_kas = openpyxl.load_workbook(f_kas, data_only=True)

data_okt = {k: {"setor": 0.0, "ump": 0.0, "lpj": 0.0} for k in canonical}
data_nov = {k: {"setor": 0.0, "ump": 0.0, "lpj": 0.0} for k in canonical}

aceh_audit_rows = []

# Bank
for sname in ['1','2','3','4','5','6','7','8','9','10','11']:
    ws = wb_bank[sname]
    cur_sec = ""
    for idx, r in enumerate(ws.iter_rows(values_only=True), 1):
        if not r or len(r) < 2: continue
        if (r[0] is None or r[0] == '') and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        d = to_num(r[2])
        if d <= 0: continue
        tgl_str = str(r[0])[:10]
        k = extract_kantor(r[4], r[1], cur_sec)
        if not k: k = 'DAERAH Bantul'

        is_okt = (tgl_str <= "2026-10-31")

        if cur_sec.startswith("PENERIMAAN"):
            data_nov[k]["setor"] += d
            if is_okt: data_okt[k]["setor"] += d
            if k == "ULL Masjid Baiturrahman Aceh":
                aceh_audit_rows.append({"tgl": tgl_str, "file": "Bank " + sname, "tipe": "Setoran Bank", "debet": d, "kredit": 0, "uraian": r[4]})
        elif cur_sec.startswith("UMP") and not "LPJ" in cur_sec:
            data_nov[k]["ump"] += d
            if is_okt: data_okt[k]["ump"] += d
            if k == "ULL Masjid Baiturrahman Aceh":
                aceh_audit_rows.append({"tgl": tgl_str, "file": "Bank " + sname, "tipe": "UMP Keluar (Ditarik)", "debet": 0, "kredit": d, "uraian": r[4]})
        elif cur_sec.startswith("PENGEMBALIAN"):
            data_nov[k]["ump"] -= d
            if is_okt: data_okt[k]["ump"] -= d
            if k == "ULL Masjid Baiturrahman Aceh":
                aceh_audit_rows.append({"tgl": tgl_str, "file": "Bank " + sname, "tipe": "Pengembalian UMP", "debet": d, "kredit": 0, "uraian": r[4]})
        elif "LPJ" in cur_sec:
            data_nov[k]["lpj"] += d
            if is_okt: data_okt[k]["lpj"] += d
            if k == "ULL Masjid Baiturrahman Aceh":
                aceh_audit_rows.append({"tgl": tgl_str, "file": "Bank " + sname, "tipe": "LPJ Disahkan", "debet": d, "kredit": 0, "uraian": r[4]})

# Kas
for sname in ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV']:
    ws = wb_kas[sname]
    cur_sec = ""
    for idx, r in enumerate(ws.iter_rows(values_only=True), 1):
        if not r or len(r) < 2: continue
        if (r[0] is None or r[0] == '') and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        d = to_num(r[2])
        if d <= 0: continue
        tgl_str = str(r[0])[:10]
        k = extract_kantor(r[4], r[1], cur_sec)
        if not k: k = 'DAERAH Bantul'

        is_okt = (tgl_str <= "2026-10-31")

        if cur_sec.startswith("PENERIMAAN"):
            data_nov[k]["setor"] += d
            if is_okt: data_okt[k]["setor"] += d
            if k == "ULL Masjid Baiturrahman Aceh":
                ket_tgl = r[4]
                if tgl_str == "2026-11-04":
                    ket_tgl = f"{r[4]} (Disetor riil tgl 7 Nov, dicatat di jurnal tgl 4 Nov)"
                aceh_audit_rows.append({"tgl": tgl_str, "file": "Kas " + sname, "tipe": "Setoran Kas", "debet": d, "kredit": 0, "uraian": ket_tgl})

# -------------------------------------------------------------
# MEMBUAT WORKBOOK EXCEL FINAL DENGAN 2 PERIODE JELAS
# -------------------------------------------------------------
wb_out = openpyxl.Workbook()

# TAB 1: REKAPITULASI DUA PERIODE
ws1 = wb_out.active
ws1.title = "Rekap Saldo KLL 2026"

headers1 = [
    "No",
    "Kode",
    "Nama Kantor Layanan (KLL / ULL / Daerah)",
    "Tipe",
    "Saldo Awal Kas (1 Jan 2026)",
    "Setoran s.d. Okt 2026",
    "UMP s.d. Okt 2026",
    "Sisa Saldo Kas per 31 Okt 2026 (Tutup Buku Okt)",
    "Setoran Nov 2026",
    "UMP Nov 2026",
    "Total Setoran s.d. 7 Nov 2026",
    "Total UMP s.d. 7 Nov 2026",
    "Total Sisa Saldo Kas (per 7 Nov 2026)",
    "LPJ Disahkan (s.d. 7 Nov)",
    "Sisa UMP Belum LPJ (di KLL)",
    "Status Saldo Kas"
]
ws1.append(headers1)

baris_rekap = []
for k in canonical:
    tipe = "Kantor Layanan (KLL)"
    if k.startswith("DAERAH"): tipe = "Tingkat Daerah"
    elif k.startswith("ULL"): tipe = "Unit Layanan (ULL)"

    sa = sa_map[k]
    
    # Periode Okt
    setor_okt = data_okt[k]["setor"]
    ump_okt = data_okt[k]["ump"]
    sisa_kas_okt = sa + setor_okt - ump_okt

    # Periode Nov
    setor_nov_only = data_nov[k]["setor"] - setor_okt
    ump_nov_only = data_nov[k]["ump"] - ump_okt

    # Total s.d. 7 Nov
    setor_tot = data_nov[k]["setor"]
    ump_tot = data_nov[k]["ump"]
    sisa_kas_tot = sa + setor_tot - ump_tot

    lpj_tot = data_nov[k]["lpj"]
    belum_lpj = ump_tot - lpj_tot

    status = "Surplus" if sisa_kas_tot >= 0 else "Defisit"

    baris_rekap.append({
        "kode": kode_map.get(k, ''),
        "nama": k,
        "tipe": tipe,
        "sa": sa,
        "setor_okt": setor_okt,
        "ump_okt": ump_okt,
        "sisa_kas_okt": sisa_kas_okt,
        "setor_nov_only": setor_nov_only,
        "ump_nov_only": ump_nov_only,
        "setor_tot": setor_tot,
        "ump_tot": ump_tot,
        "sisa_kas_tot": sisa_kas_tot,
        "lpj_tot": lpj_tot,
        "belum_lpj": belum_lpj,
        "status": status
    })

# Urutkan berdasarkan total sisa kas akhir tertinggi
baris_rekap.sort(key=lambda x: x["sisa_kas_tot"], reverse=True)

tot1 = {f: 0.0 for f in ["sa", "setor_okt", "ump_okt", "sisa_kas_okt", "setor_nov_only", "ump_nov_only", "setor_tot", "ump_tot", "sisa_kas_tot", "lpj_tot", "belum_lpj"]}

for idx, b in enumerate(baris_rekap, 1):
    for f in tot1: tot1[f] += b[f]
    ws1.append([
        idx,
        b["kode"],
        b["nama"],
        b["tipe"],
        round(b["sa"]),
        round(b["setor_okt"]),
        round(b["ump_okt"]),
        round(b["sisa_kas_okt"]),
        round(b["setor_nov_only"]),
        round(b["ump_nov_only"]),
        round(b["setor_tot"]),
        round(b["ump_tot"]),
        round(b["sisa_kas_tot"]),
        round(b["lpj_tot"]),
        round(b["belum_lpj"]),
        b["status"]
    ])

# Baris total
ws1.append([
    "",
    "TOTAL",
    "SEMUA KLL, ULL, DAN DAERAH BANTUL",
    "32 Entitas",
    round(tot1["sa"]),
    round(tot1["setor_okt"]),
    round(tot1["ump_okt"]),
    round(tot1["sisa_kas_okt"]),
    round(tot1["setor_nov_only"]),
    round(tot1["ump_nov_only"]),
    round(tot1["setor_tot"]),
    round(tot1["ump_tot"]),
    round(tot1["sisa_kas_tot"]),
    round(tot1["lpj_tot"]),
    round(tot1["belum_lpj"]),
    "Surplus" if tot1["sisa_kas_tot"] >= 0 else "Defisit"
])

# TAB 2: DETAIL TRANSAKSI ULL MASJID BAITURRAHMAN ACEH (AUDIT TRANSPARAN)
ws2 = wb_out.create_sheet(title="Detail Mutasi ULL Aceh")
headers2 = [
    "No",
    "Tanggal Jurnal",
    "Sumber Berkas",
    "Jenis Mutasi",
    "Setoran Masuk (Debet)",
    "UMP Keluar (Kredit)",
    "Total Setoran Kumulatif",
    "Total UMP Kumulatif",
    "Sisa Saldo Kas (Setoran - UMP)",
    "Keterangan / Uraian Lengkap"
]
ws2.append(headers2)

aceh_audit_rows.sort(key=lambda x: x["tgl"])
kum_setor = 0.0
kum_ump = 0.0

for idx, t in enumerate(aceh_audit_rows, 1):
    if "Setoran" in t["tipe"]:
        kum_setor += t["debet"]
    elif "UMP Keluar" in t["tipe"]:
        kum_ump += t["kredit"]
    elif "Pengembalian" in t["tipe"]:
        kum_ump -= t["debet"]

    sisa_kum = kum_setor - kum_ump
    ws2.append([
        idx,
        t["tgl"],
        t["file"],
        t["tipe"],
        round(t["debet"]) if t["debet"] > 0 else 0,
        round(t["kredit"]) if t["kredit"] > 0 else 0,
        round(kum_setor),
        round(kum_ump),
        round(sisa_kum),
        t["uraian"]
    ])

# TAB 3: SALDO AWAL PER POS DANA ASLI DARI DATA-TRANSAKSI
ws3 = wb_out.create_sheet(title="Saldo Awal per Pos Dana (1 Jan)")
headers3 = [
    "No", "Tanggal", "Nama Kantor (Konsolidasi)", "Sumber / Pos Dana",
    "Kode Kantor", "ID Alias", "ID Dana", "Sisa UMK Awal", "Saldo Kas Awal"
]
ws3.append(headers3)

row_sa_idx = 1
for row in ws_sa.iter_rows(min_row=2, values_only=True):
    if not row or not row[1]: continue
    ws3.append([
        row_sa_idx,
        str(row[0])[:10] if row[0] else '2026-01-01',
        str(row[1] or ''),
        str(row[2] or '').replace('_', ' '),
        str(row[6] or ''),
        str(row[7] or ''),
        str(row[8] or ''),
        round(to_num(row[4])),
        round(to_num(row[5]))
    ])
    row_sa_idx += 1

# -------------------------------------------------------------
# STYLING (WARNA HITAM SOLID, HEADER TERLIHAT JELAS, MINUS MERAH)
# -------------------------------------------------------------
HEADER_FILL = PatternFill(start_color="FFE2E8F0", end_color="FFE2E8F0", fill_type="solid")
HEADER_FONT = Font(name="Segoe UI", size=10, bold=True, color="FF000000")

TOTAL_FILL = PatternFill(start_color="FFF1F5F9", end_color="FFF1F5F9", fill_type="solid")
TOTAL_FONT = Font(name="Segoe UI", size=10, bold=True, color="FF000000")

DEFISIT_FILL = PatternFill(start_color="FFFEE2E2", end_color="FFFEE2E2", fill_type="solid")
DEFISIT_FONT = Font(name="Segoe UI", size=10, bold=True, color="FFDC2626")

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

def apply_styling(ws, curr_cols, has_total=True):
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
        is_tot = (has_total and r == max_r)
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

apply_styling(ws1, curr_cols=[5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], has_total=True)
apply_styling(ws2, curr_cols=[5, 6, 7, 8, 9], has_total=False)
apply_styling(ws3, curr_cols=[8, 9], has_total=False)

wb_out.save(f_out_final)
print(f"Berkas FINAL berhasil disimpan di: {f_out_final}")

try:
    wb_out.save(f_out_rangkuman)
    print(f"Berkas RANGKUMAN berhasil diperbarui di: {f_out_rangkuman}")
except Exception as e:
    print(f"Rangkuman terhalang lock: {e}")

print("SELESAI SEMPURNA!")
