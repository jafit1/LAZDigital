# tools/build_final_v8.py
# Rekap saldo KLL / ULL / DAERAH 2026 — versi 8
#
# Perbaikan dibanding v7:
#   1. Dana PALESTINA dipisah: penerimaannya dikonsolidasi ke DAERAH,
#      penyalurannya (105jt + 4jt + 56,05jt) mengurangi saldo DAERAH.
#   2. Sheet baru "Saldo per Bulan": 32 entitas x 10 bulan (Jan-Okt, saldo berjalan).
#   3. Kolom "Penyaluran Bencana" dipecah per kategori di sheet Dana Kebencanaan.
import re
import shutil
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"
f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"

f_out = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\SALDO_KLL_ULL_DAERAH_2026_FINAL.xlsx"
f_copy = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\RANGKUMAN_SALDO_KLL_ULL_DAERAH_2026.xlsx"

canonical = [
    'DAERAH Bantul',
    'KLL Kretek', 'KLL Bambanglipuro', 'KLL Pundong', 'KLL Srandakan', 'KLL SDUA Bantul',
    'KLL Pandak Barat', 'KLL Piyungan', 'KLL Sewon Utara', 'KLL Imogiri', 'KLL MBS Pleret',
    'KLL Banguntapan Utara', 'KLL Dlingo', 'KLL SMK Muhammadiyah 1 Bantul', 'KLL Trirenggo',
    'KLL Banguntapan Selatan', 'KLL SMK Muhammadiyah 1 Bambang', 'KLL Sanden', 'KLL Jetis',
    'KLL Pandak Timur', 'KLL Sedayu', 'KLL Sewon Selatan', 'KLL Pleret',
    'KLL SMK Muhammadiyah 1 Imogiri', 'KLL Bantul Kota', 'KLL Pajangan',
    'ULL MTs Kasihan', 'ULL Masjid Baiturrahman Aceh', 'ULL Masjid At Taqwa Gluntung',
    'KLL RS PKU Muh Bantul', 'ULL SMP Muhammadiyah 2 Bambanglipuro', 'KLL Kasihan'
]

kode_map = {
    'DAERAH Bantul': 'X1YR45', 'KLL Kretek': '7X2K9P', 'KLL Bambanglipuro': '3M8V1R',
    'KLL Pundong': '9L5W4T', 'KLL Srandakan': '2B6J8N', 'KLL SDUA Bantul': '8H4Q7Z',
    'KLL Pandak Barat': '5F1D3C', 'KLL Piyungan': '4K9S2M', 'KLL Sewon Utara': '1R7V8X',
    'KLL Imogiri': '6P3T5W', 'KLL MBS Pleret': '8N2B9L', 'KLL Banguntapan Utara': '3Z8H1Q',
    'KLL Dlingo': '9C4F6J', 'KLL SMK Muhammadiyah 1 Bantul': '2M7K3S', 'KLL Trirenggo': '7W5R1V',
    'KLL Banguntapan Selatan': '4T9P2X', 'KLL SMK Muhammadiyah 1 Bambang': '1L8N7B',
    'KLL Sanden': '6Q2Z5H', 'KLL Jetis': '8J6C3F', 'KLL Pandak Timur': '5S1M9K',
    'KLL Sedayu': '3V7W4R', 'KLL Sewon Selatan': '9X4T2P', 'KLL Pleret': '2B8L1N',
    'KLL SMK Muhammadiyah 1 Imogiri': '7H3Q6Z', 'KLL Bantul Kota': '4F9J5C',
    'KLL Pajangan': '1K2S8M', 'ULL MTs Kasihan': '6R7V3X', 'ULL Masjid Baiturrahman Aceh': '8P5W9T',
    'ULL Masjid At Taqwa Gluntung': '3N1B4L', 'KLL RS PKU Muh Bantul': '9Z6H2Q',
    'ULL SMP Muhammadiyah 2 Bambanglipuro': '2C8F7J', 'KLL Kasihan': '5M3K9S'
}

RE_NTT = re.compile(r'nusa\s*tenggara|\bntt\b|\bflores\b|gempa\s*n\s*t\s*t')
RE_ACEH = re.compile(r'aceh|sumatera|sumatra')
RE_PAL = re.compile(r'palestin|gaza|falastin|aqsa|al-?aqsh')
RE_TRANSPORT_PERESMIAN = re.compile(r'transport.*peresmian')

BULAN = ["01-31", "02-28", "03-31", "04-30", "05-31", "06-30", "07-31", "08-31", "09-30", "10-31"]


def bencana_kategori(u):
    t = str(u or "").lower()
    if RE_PAL.search(t):
        return "PALESTINA"
    if RE_NTT.search(t):
        return "NTT"
    if RE_ACEH.search(t) and re.search(r'bencana|korban|donasi|gempa|respon', t):
        return "ACEH"
    return None


def to_num(val):
    if val is None or val == "":
        return 0.0
    if isinstance(val, (int, float)):
        return float(val)
    s = str(val).strip().replace("Rp", "").replace(" ", "").replace(".", "").replace(",", ".")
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
    if re.search(r'\bdaerah\s+bantul\b|penghimpunan\s+daerah', s): return 'DAERAH Bantul'
    return None


def extract_kantor(uraian, acc=""):
    txt = (str(uraian or "") + " " + str(acc or "")).lower()
    if bencana_kategori(uraian):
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


# ------------------------------------------------------------------ SALDO AWAL
wb_data = openpyxl.load_workbook(f_data, data_only=True)
ws_sa = wb_data['Saldo Awal']
sa_map = {k: 0.0 for k in canonical}
sa_rows = []
for r in ws_sa.iter_rows(min_row=2, values_only=True):
    if not r or not r[1]:
        continue
    k = extract_kantor(r[1])
    if k in sa_map:
        sa_map[k] += to_num(r[5])
    sa_rows.append(r)

# ------------------------------------------------------------------ JURNAL
wb_bank = openpyxl.load_workbook(f_bank, data_only=True)
wb_kas = openpyxl.load_workbook(f_kas, data_only=True)

d_okt = {k: [0.0, 0.0] for k in canonical}
d_all = {k: [0.0, 0.0, 0.0] for k in canonical}
monthly = {k: [[0.0, 0.0] for _ in range(10)] for k in canonical}   # [setor, ump] per bulan
benc_in = {"NTT": [0, 0.0], "ACEH": [0, 0.0], "PALESTINA": [0, 0.0]}
benc_out = {"NTT": [0, 0.0], "ACEH": [0, 0.0], "PALESTINA": [0, 0.0]}
benc_out_okt = 0.0
benc_out_rows = []
aceh = []


def bln(tgl):
    """index bulan 0..9 untuk tanggal 'YYYY-MM-DD'; None kalau di luar Jan-Okt."""
    m = int(tgl[5:7])
    return m - 1 if 1 <= m <= 10 else None


def handle(tgl, src, uraian, acc, sec, d):
    global benc_out_okt
    if d <= 0:
        return
    k = extract_kantor(uraian, acc) or 'DAERAH Bantul'
    if k not in d_all:
        k = 'DAERAH Bantul'
    okt = tgl <= "2026-10-31"
    bi = bln(tgl)

    sec_up = sec.upper()
    if sec_up.startswith("PENERIMAAN"):
        idx = 0
    elif sec_up.startswith("UMP") and "LPJ" not in sec_up:
        idx = 1
    elif sec_up.startswith("PENGEMBALIAN"):
        d_all[k][1] -= d
        if okt:
            d_okt[k][1] -= d
        if bi is not None:
            monthly[k][bi][1] -= d
        if k == "ULL Masjid Baiturrahman Aceh":
            aceh.append({"tgl": tgl, "src": src, "tipe": "Pengembalian UMP", "in": d, "out": 0.0, "u": uraian})
        return
    elif "LPJ" in sec_up:
        idx = 2
    else:
        idx = None

    if idx is not None:
        d_all[k][idx] += d
        if okt and idx < 2:
            d_okt[k][idx] += d
        if bi is not None and idx < 2:
            monthly[k][bi][idx] += d
        if idx == 0:
            kat = bencana_kategori(uraian)
            if kat:
                benc_in[kat][0] += 1
                benc_in[kat][1] += d
        if k == "ULL Masjid Baiturrahman Aceh" and idx < 2:
            tipe = {0: "Setoran", 1: "UMP Keluar"}[idx]
            aceh.append({"tgl": tgl, "src": src, "tipe": tipe,
                         "in": d if idx == 0 else 0.0, "out": d if idx == 1 else 0.0, "u": uraian})
        return

    if not (sec_up.startswith(("PENYALURAN", "PERSEDIAAN", "PENTASYARUFAN", "PENTASHARUFAN"))):
        return
    kat = bencana_kategori(uraian)
    if not kat:
        return
    if sec_up.startswith("PENYALURAN PERSEDIAAN"):
        return
    if RE_TRANSPORT_PERESMIAN.search(uraian.lower()):
        return
    benc_out[kat][0] += 1
    benc_out[kat][1] += d
    if okt:
        benc_out_okt += d
    benc_out_rows.append({"tgl": tgl, "src": src, "kat": kat, "nom": d, "sec": sec, "u": uraian})


for sheets, src_prefix in ((['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11'], "Bank"),
                           (['JAN', 'FEB', 'MAR', 'APR', 'MAY', 'JUN', 'JUL', 'AUG', 'SEP', 'OCT', 'NOV'], "Kas")):
    wbk = wb_bank if src_prefix == "Bank" else wb_kas
    for sname in sheets:
        ws = wbk[sname]
        cur = ""
        for r in ws.iter_rows(values_only=True):
            if not r or len(r) < 2:
                continue
            if (r[0] is None or r[0] == "") and r[1]:
                cur = str(r[1]).strip().upper()
                continue
            handle(str(r[0])[:10], f"{src_prefix} {sname}", r[4], r[1], cur, to_num(r[2]))

bencana_total = benc_out["NTT"][1] + benc_out["ACEH"][1] + benc_out["PALESTINA"][1]

# ------------------------------------------------------------------ HITUNG
baris = []
for k in canonical:
    sa = sa_map[k]
    so, uo = d_okt[k]
    st, ut, lt = d_all[k]
    salur = bencana_total if k == "DAERAH Bantul" else 0.0
    salur_o = benc_out_okt if k == "DAERAH Bantul" else 0.0
    # saldo berjalan per bulan
    run = sa
    per_bln = []
    for b in range(10):
        run += monthly[k][b][0] - monthly[k][b][1]
        per_bln.append(run)
    baris.append({
        "kode": kode_map[k], "nama": k,
        "tipe": "Tingkat Daerah" if k.startswith("DAERAH") else ("Unit Layanan (ULL)" if k.startswith("ULL") else "Kantor Layanan (KLL)"),
        "sa": sa, "so": so, "uo": uo, "sisa_o": sa + so - uo - salur_o,
        "sn": st - so, "un": ut - uo,
        "st": st, "ut": ut, "salur": salur,
        "sisa_t": sa + st - ut - salur,
        "lpj": lt, "blm": ut - lt,
        "per_bln": per_bln,
    })
baris.sort(key=lambda x: x["sisa_t"], reverse=True)

F = ["sa", "so", "uo", "sisa_o", "sn", "un", "st", "ut", "salur", "sisa_t", "lpj", "blm"]
tot = {f: sum(b[f] for b in baris) for f in F}

# ------------------------------------------------------------------ STYLE
C_DARK, C_HEAD_BG, C_ZEBRA = "FF0F172A", "FFE2E8F0", "FFF8FAFC"
C_BORDER, C_TOTAL_BG = "FFCBD5E1", "FFEDF2F7"
C_RED, C_RED_BG, C_GREEN, C_AMBER = "FFB91C1C", "FFFEF2F2", "FF15803D", "FF92400E"

F_TITLE = Font(name="Segoe UI", size=14, bold=True, color=C_DARK)
F_SUB = Font(name="Segoe UI", size=9, italic=True, color="FF475569")
F_HEAD = Font(name="Segoe UI", size=9, bold=True, color=C_DARK)
F_BODY = Font(name="Segoe UI", size=9, color=C_DARK)
F_TOTAL = Font(name="Segoe UI", size=9, bold=True, color=C_DARK)
F_RED = Font(name="Segoe UI", size=9, bold=True, color=C_RED)
F_GREEN = Font(name="Segoe UI", size=9, bold=True, color=C_GREEN)
F_AMBER = Font(name="Segoe UI", size=9, bold=True, color=C_AMBER)
F_NOTE = Font(name="Segoe UI", size=9, color="FF334155")
F_NOTEB = Font(name="Segoe UI", size=9, bold=True, color=C_DARK)

FILL_HEAD = PatternFill("solid", start_color=C_HEAD_BG, end_color=C_HEAD_BG)
FILL_ZEBRA = PatternFill("solid", start_color=C_ZEBRA, end_color=C_ZEBRA)
FILL_TOTAL = PatternFill("solid", start_color=C_TOTAL_BG, end_color=C_TOTAL_BG)
FILL_RED = PatternFill("solid", start_color=C_RED_BG, end_color=C_RED_BG)

thin = Side(style="thin", color=C_BORDER)
B_ALL = Border(left=thin, right=thin, top=thin, bottom=thin)
B_TOTAL = Border(left=thin, right=thin, top=Side(style="medium", color="FF94A3B8"), bottom=Side(style="double", color=C_DARK))

RP = '"Rp"#,##0;[Red]-"Rp"#,##0'


def rp(x):
    return f"Rp{x:,.0f}".replace(",", ".")


wb = openpyxl.Workbook()

# ------------------------------------------------------------- SHEET 1
ws = wb.active
ws.title = "Rekap Saldo 2026"

HEADERS = [
    "No", "Kode", "Nama Kantor Layanan", "Tipe",
    "Saldo Awal\n1 Jan 2026", "Setoran\ns.d. 31 Okt", "UMP Ditarik\ns.d. 31 Okt",
    "Sisa Kas\nper 31 Okt", "Setoran\n1-7 Nov", "UMP\n1-7 Nov",
    "Total Setoran\ns.d. 7 Nov", "Total UMP\ns.d. 7 Nov",
    "Penyaluran\nBencana", "Total Sisa Kas\nper 7 Nov 2026",
    "LPJ Disahkan", "Sisa UMP\nbelum LPJ", "Status",
]
NC = len(HEADERS)

ws.merge_cells(start_row=1, start_column=1, end_row=1, end_column=NC)
ws.cell(1, 1, "REKAPITULASI SALDO KAS KLL / ULL / DAERAH BANTUL 2026").font = F_TITLE
ws.cell(1, 1).alignment = Alignment(horizontal="left", vertical="center")
ws.row_dimensions[1].height = 24

ws.merge_cells(start_row=2, start_column=1, end_row=2, end_column=NC)
ws.cell(2, 1, "Periode 1 Januari - 7 November 2026  ·  32 entitas  ·  saldo = Saldo Awal + Setoran - UMP - Penyaluran Bencana  "
              "·  LPJ tidak memotong kas").font = F_SUB
ws.cell(2, 1).alignment = Alignment(horizontal="left", vertical="center")
ws.row_dimensions[2].height = 16
ws.row_dimensions[3].height = 6

HR = 4
for i, h in enumerate(HEADERS, 1):
    c = ws.cell(HR, i, h)
    c.font, c.fill, c.border = F_HEAD, FILL_HEAD, B_ALL
    c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
ws.row_dimensions[HR].height = 38

r = HR + 1
for n, b in enumerate(baris, 1):
    vals = [n, b["kode"], b["nama"], b["tipe"],
            round(b["sa"]), round(b["so"]), round(b["uo"]), round(b["sisa_o"]),
            round(b["sn"]), round(b["un"]), round(b["st"]), round(b["ut"]),
            round(b["salur"]) if b["salur"] else None, round(b["sisa_t"]),
            round(b["lpj"]), round(b["blm"]),
            "Surplus" if b["sisa_t"] >= 0 else "Defisit"]
    for i, v in enumerate(vals, 1):
        c = ws.cell(r, i, v)
        c.font, c.border = F_BODY, B_ALL
        if n % 2 == 0:
            c.fill = FILL_ZEBRA
        if i >= 5:
            if isinstance(v, (int, float)):
                c.number_format = RP
                c.alignment = Alignment(horizontal="right", vertical="center")
                if v < 0:
                    c.font, c.fill = F_RED, FILL_RED
                elif i == 13:
                    c.font = F_AMBER
            else:
                c.alignment = Alignment(horizontal="center", vertical="center")
                if v == "Defisit":
                    c.font, c.fill = F_RED, FILL_RED
                else:
                    c.font = F_GREEN
        elif i == 3:
            c.alignment = Alignment(horizontal="left", vertical="center")
        else:
            c.alignment = Alignment(horizontal="center", vertical="center")
    ws.row_dimensions[r].height = 18
    r += 1

TR = r
vals = ["", "TOTAL", "SEMUA KLL, ULL, DAN DAERAH BANTUL", "32 entitas",
        round(tot["sa"]), round(tot["so"]), round(tot["uo"]), round(tot["sisa_o"]),
        round(tot["sn"]), round(tot["un"]), round(tot["st"]), round(tot["ut"]),
        round(tot["salur"]), round(tot["sisa_t"]),
        round(tot["lpj"]), round(tot["blm"]),
        "Surplus" if tot["sisa_t"] >= 0 else "Defisit"]
for i, v in enumerate(vals, 1):
    c = ws.cell(TR, i, v)
    c.font, c.fill, c.border = F_TOTAL, FILL_TOTAL, B_TOTAL
    if i >= 5 and isinstance(v, (int, float)):
        c.number_format = RP
        c.alignment = Alignment(horizontal="right", vertical="center")
        if v < 0:
            c.font = F_RED
    elif i == 3:
        c.alignment = Alignment(horizontal="left", vertical="center")
    else:
        c.alignment = Alignment(horizontal="center", vertical="center")
ws.row_dimensions[TR].height = 20

NR = TR + 2
notes1 = [
    "CATATAN",
    "1. Kolom \"Penyaluran Bencana\" hanya terisi di baris DAERAH Bantul: dana terikat NTT, bencana Aceh/Sumatera, "
    "dan Palestina yang sudah disalurkan keluar. Rincian per kategori ada di sheet \"Dana Kebencanaan\".",
    "2. Seluruh penerimaan berlabel NTT, bencana Aceh/Sumatera, dan Palestina dikonsolidasikan ke DAERAH Bantul "
    "sesuai master sheet Himpun, tidak menempel di kanal KLL/ULL yang menyetor.",
    "3. Rp1.000.000 tanggal 28 Sep 2026 (Kas SEP baris 261) ikut terkonsolidasi ke Daerah: itu dana Gempa NTT "
    "(master Himpun baris 2219), bukan saldo ULL. Saldo bersih ULL Rp14.517.160.",
    "4. Angka minus di baris kantor berarti UMP yang ditarik lebih besar dari setorannya sendiri — kantor tersebut "
    "dibiayai Daerah.",
]
for i, n in enumerate(notes1):
    ws.merge_cells(start_row=NR + i, start_column=1, end_row=NR + i, end_column=NC)
    c = ws.cell(NR + i, 1, n)
    c.font = F_NOTEB if i == 0 else F_NOTE
    c.alignment = Alignment(horizontal="left", vertical="center")

for i, w in enumerate([5, 9, 34, 20, 14, 14, 14, 14, 12, 12, 15, 15, 15, 17, 14, 14, 10], 1):
    ws.column_dimensions[get_column_letter(i)].width = w

ws.freeze_panes = ws.cell(HR + 1, 4)
ws.auto_filter.ref = f"A{HR}:Q{TR - 1}"
ws.sheet_view.showGridLines = False
ws.page_setup.orientation = "landscape"
ws.page_setup.paperSize = ws.PAPERSIZE_A4
ws.page_setup.fitToWidth = 1
ws.page_setup.fitToHeight = 0
ws.sheet_properties.pageSetUpPr.fitToPage = True
ws.print_title_rows = f"{HR}:{HR}"

# ------------------------------------------------------------- SHEET 2: SALDO PER BULAN
wsm = wb.create_sheet("Saldo per Bulan")
HM = ["No", "Kode", "Nama Kantor Layanan", "Saldo Awal\n1 Jan"] + BULAN + ["31 Okt"]
NM = len(HM)

wsm.merge_cells(start_row=1, start_column=1, end_row=1, end_column=NM)
wsm.cell(1, 1, "SALDO AKHIR PER BULAN (BERJALAN) - SEMUA KLL / ULL / DAERAH").font = F_TITLE
wsm.cell(1, 1).alignment = Alignment(horizontal="left", vertical="center")
wsm.row_dimensions[1].height = 24

wsm.merge_cells(start_row=2, start_column=1, end_row=2, end_column=NM)
wsm.cell(2, 1, "Saldo berjalan = Saldo Awal + kumulatif (Setoran - UMP) sampai akhir bulan itu  ·  "
               "baris DAERAH belum memuat penyaluran dana bencana  ·  kolom terakhir = posisi 31 Okt").font = F_SUB
wsm.cell(2, 1).alignment = Alignment(horizontal="left", vertical="center")
wsm.row_dimensions[2].height = 16
wsm.row_dimensions[3].height = 6

HMR = 4
for i, h in enumerate(HM, 1):
    c = wsm.cell(HMR, i, h)
    c.font, c.fill, c.border = F_HEAD, FILL_HEAD, B_ALL
    c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
wsm.row_dimensions[HMR].height = 32

r = HMR + 1
for n, b in enumerate(baris, 1):
    vals = [n, b["kode"], b["nama"], round(b["sa"])] + [round(x) for x in b["per_bln"]] + [round(b["per_bln"][-1])]
    for i, v in enumerate(vals, 1):
        c = wsm.cell(r, i, v)
        c.font, c.border = F_BODY, B_ALL
        if n % 2 == 0:
            c.fill = FILL_ZEBRA
        if i >= 4:
            c.number_format = RP
            c.alignment = Alignment(horizontal="right", vertical="center")
            if isinstance(v, (int, float)) and v < 0:
                c.font, c.fill = F_RED, FILL_RED
        elif i == 3:
            c.alignment = Alignment(horizontal="left", vertical="center")
        else:
            c.alignment = Alignment(horizontal="center", vertical="center")
    wsm.row_dimensions[r].height = 17
    r += 1

# total baris
tot_bln = [sum(b["per_bln"][i] for b in baris) for i in range(10)]
vals = ["", "TOTAL", "SEMUA KLL, ULL, DAN DAERAH", round(tot["sa"])] + [round(x) for x in tot_bln] + [round(tot_bln[-1])]
for i, v in enumerate(vals, 1):
    c = wsm.cell(r, i, v)
    c.font, c.fill, c.border = F_TOTAL, FILL_TOTAL, B_TOTAL
    if i >= 4 and isinstance(v, (int, float)):
        c.number_format = RP
        c.alignment = Alignment(horizontal="right", vertical="center")
        if v < 0:
            c.font = F_RED
    else:
        c.alignment = Alignment(horizontal="left" if i == 3 else "center", vertical="center")
wsm.row_dimensions[r].height = 19

for i, w in enumerate([5, 9, 32, 14] + [13] * 11, 1):
    wsm.column_dimensions[get_column_letter(i)].width = w

wsm.freeze_panes = wsm.cell(HMR + 1, 4)
wsm.sheet_view.showGridLines = False
wsm.page_setup.orientation = "landscape"
wsm.page_setup.paperSize = wsm.PAPERSIZE_A3
wsm.page_setup.fitToWidth = 1
wsm.page_setup.fitToHeight = 0
wsm.sheet_properties.pageSetUpPr.fitToPage = True

# ------------------------------------------------------------- SHEET 3
ws2 = wb.create_sheet("Detail Mutasi ULL Aceh")
H2 = ["No", "Tanggal Jurnal", "Sumber Berkas", "Jenis Mutasi", "Setoran Masuk",
      "UMP Keluar", "Setoran Kumulatif", "UMP Kumulatif", "Sisa Kas Berjalan", "Keterangan / Uraian"]
N2 = len(H2)

ws2.merge_cells(start_row=1, start_column=1, end_row=1, end_column=N2)
ws2.cell(1, 1, "MUTASI ULL MASJID BAITURRAHMAN ACEH - 1 JAN s.d. 7 NOV 2026").font = F_TITLE
ws2.cell(1, 1).alignment = Alignment(horizontal="left", vertical="center")
ws2.row_dimensions[1].height = 24

ws2.merge_cells(start_row=2, start_column=1, end_row=2, end_column=N2)
ws2.cell(2, 1, "Saldo awal Rp0  ·  sisa kas = setoran kumulatif - UMP kumulatif  ·  "
               "di dalam setoran ada Rp1.000.000 dana NTT yang bukan milik ULL").font = F_SUB
ws2.cell(2, 1).alignment = Alignment(horizontal="left", vertical="center")
ws2.row_dimensions[2].height = 16
ws2.row_dimensions[3].height = 6

H2R = 4
for i, h in enumerate(H2, 1):
    c = ws2.cell(H2R, i, h)
    c.font, c.fill, c.border = F_HEAD, FILL_HEAD, B_ALL
    c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
ws2.row_dimensions[H2R].height = 30

aceh.sort(key=lambda x: (x["tgl"], x["src"]))
ks = ku = 0.0
r = H2R + 1
for n, t in enumerate(aceh, 1):
    ks += t["in"]
    ku += t["out"]
    ket = t["u"]
    if t["tgl"] == "2026-11-04" and t["tipe"] == "Setoran":
        ket = f"{ket}  —  disetor riil 7 Nov, dicatat jurnal 4 Nov"
    if t["tgl"] == "2026-09-28" and t["tipe"] == "Setoran":
        ket = f"{ket}  —  dana Gempa NTT milik DAERAH Bantul (master Himpun r2219)"
    vals = [n, t["tgl"], t["src"], t["tipe"], round(t["in"]) if t["in"] else None,
            round(t["out"]) if t["out"] else None, round(ks), round(ku), round(ks - ku), ket]
    for i, v in enumerate(vals, 1):
        c = ws2.cell(r, i, v)
        c.font, c.border = F_BODY, B_ALL
        if n % 2 == 0:
            c.fill = FILL_ZEBRA
        if i in (5, 6, 7, 8, 9):
            c.number_format = RP
            c.alignment = Alignment(horizontal="right", vertical="center")
            if isinstance(v, (int, float)) and v < 0:
                c.font = F_RED
        elif i == 10:
            c.alignment = Alignment(horizontal="left", vertical="center")
        else:
            c.alignment = Alignment(horizontal="center", vertical="center")
    r += 1

last2 = r - 1
sin = sum(x["in"] for x in aceh)
sout = sum(x["out"] for x in aceh)
vals = ["", "TOTAL", "", "", round(sin), round(sout), round(sin), round(sout), round(sin - sout),
        f"Sisa kas per 7 Nov 2026 = Rp{round(sin - sout):,}".replace(",", ".")]
for i, v in enumerate(vals, 1):
    c = ws2.cell(r, i, v)
    c.font, c.fill, c.border = F_TOTAL, FILL_TOTAL, B_TOTAL
    if i in (5, 6, 7, 8, 9) and isinstance(v, (int, float)):
        c.number_format = RP
        c.alignment = Alignment(horizontal="right", vertical="center")
    else:
        c.alignment = Alignment(horizontal="left" if i == 10 else "center", vertical="center")
ws2.row_dimensions[r].height = 20
r += 2

for i, n in enumerate([
    "CATATAN",
    "· Rp1.000.000 tanggal 28 Sep 2026 (Kas SEP baris 261) adalah dana Gempa NTT; master Himpun baris 2219 "
    "membukukannya sebagai DAERAH Bantul / IT Kemanusiaan.",
    "  Kas ULL per 7 Nov: Rp15.517.160  ·  saldo bersih setelah dana NTT dikeluarkan: Rp14.517.160 "
    "·  per 31 Okt: Rp11.597.160 / Rp10.597.160.",
    "· Setoran Rp3.920.000 (1.500.000 Milad + 2.420.000 Infak Umum) disetor riil 7 Nov 2026, dicatat jurnal 4 Nov 2026.",
    "· LPJ tidak memotong kas; LPJ hanya mempertanggungjawabkan UMP yang sudah ditarik.",
]):
    ws2.merge_cells(start_row=r + i, start_column=1, end_row=r + i, end_column=N2)
    c = ws2.cell(r + i, 1, n)
    c.font = F_NOTEB if i == 0 else F_NOTE
    c.alignment = Alignment(horizontal="left", vertical="center")

for i, w in enumerate([5, 14, 13, 17, 15, 14, 17, 15, 16, 84], 1):
    ws2.column_dimensions[get_column_letter(i)].width = w

ws2.freeze_panes = ws2.cell(H2R + 1, 4)
ws2.auto_filter.ref = f"A{H2R}:J{last2}"
ws2.sheet_view.showGridLines = False
ws2.page_setup.orientation = "landscape"
ws2.page_setup.paperSize = ws2.PAPERSIZE_A4
ws2.page_setup.fitToWidth = 1
ws2.page_setup.fitToHeight = 0
ws2.sheet_properties.pageSetUpPr.fitToPage = True
ws2.print_title_rows = f"{H2R}:{H2R}"

# ------------------------------------------------------------- SHEET 4 (DANA KEBENCANAAN)
wsn = wb.create_sheet("Dana Kebencanaan")
NN = 6

wsn.merge_cells(start_row=1, start_column=1, end_row=1, end_column=NN)
wsn.cell(1, 1, "DANA TERIKAT KHUSUS — YANG MASUK DAN YANG SUDAH DISALURKAN").font = F_TITLE
wsn.cell(1, 1).alignment = Alignment(horizontal="left", vertical="center")
wsn.row_dimensions[1].height = 24
wsn.merge_cells(start_row=2, start_column=1, end_row=2, end_column=NN)
wsn.cell(2, 1, "Dana ini milik DAERAH Bantul. Penerimaan yang dipungut lewat KLL/ULL hanya kanal — "
               "uangnya disetor ke rekening kemanusiaan Daerah, lalu disalurkan.").font = F_SUB
wsn.cell(2, 1).alignment = Alignment(horizontal="left", vertical="center")
wsn.row_dimensions[2].height = 16
wsn.row_dimensions[3].height = 6

SNM = 4
ring = [
    ("Gempa NTT", benc_in["NTT"][1], benc_out["NTT"][1]),
    ("Bencana Aceh / Sumatera", benc_in["ACEH"][1], benc_out["ACEH"][1]),
    ("Palestina", benc_in["PALESTINA"][1], benc_out["PALESTINA"][1]),
    ("TOTAL", benc_in["NTT"][1] + benc_in["ACEH"][1] + benc_in["PALESTINA"][1], bencana_total),
]
hh = ["Kategori Dana", "Total Penerimaan", "Total Disalurkan", "Sisa Dana"]
for i, h in enumerate(hh, 1):
    c = wsn.cell(SNM, i, h)
    c.font, c.fill, c.border = F_HEAD, FILL_HEAD, B_ALL
    c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
wsn.row_dimensions[SNM].height = 26

r = SNM + 1
for k, (nama_k, masuk, keluar) in enumerate(ring, 1):
    vals = [nama_k, round(masuk), round(keluar), round(masuk - keluar)]
    for i, v in enumerate(vals, 1):
        c = wsn.cell(r, i, v)
        c.font, c.border = F_BODY, B_ALL
        if i >= 2:
            c.number_format = RP
            c.alignment = Alignment(horizontal="right", vertical="center")
            if isinstance(v, (int, float)) and v < 0:
                c.font, c.fill = F_RED, FILL_RED
        else:
            c.alignment = Alignment(horizontal="left", vertical="center")
        if nama_k == "TOTAL":
            c.font, c.fill, c.border = F_TOTAL, FILL_TOTAL, B_TOTAL
    wsn.row_dimensions[r].height = 18
    r += 1

r += 1
wsn.cell(r, 1, "RINCIAN PENYALURAN").font = F_NOTEB
r += 1
for i, h in enumerate(["No", "Tanggal", "Sumber Berkas", "Uraian Penyaluran", "Nominal", "Seksi Jurnal"], 1):
    c = wsn.cell(r, i, h)
    c.font, c.fill, c.border = F_HEAD, FILL_HEAD, B_ALL
    c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
wsn.row_dimensions[r].height = 28
r += 1

benc_out_rows.sort(key=lambda x: (x["tgl"], x["src"]))
for n, x in enumerate(benc_out_rows, 1):
    vals = [n, f'{x["tgl"]}  [{x["kat"]}]', x["src"], x["u"], round(x["nom"]), x["sec"]]
    for i, v in enumerate(vals, 1):
        c = wsn.cell(r, i, v)
        c.font, c.border = F_BODY, B_ALL
        if n % 2 == 0:
            c.fill = FILL_ZEBRA
        if i == 5:
            c.number_format = RP
            c.alignment = Alignment(horizontal="right", vertical="center")
        elif i == 4:
            c.alignment = Alignment(horizontal="left", vertical="center")
        else:
            c.alignment = Alignment(horizontal="center", vertical="center")
    wsn.row_dimensions[r].height = 18
    r += 1

vals = ["", "TOTAL DISALURKAN", "", "", round(bencana_total), ""]
for i, v in enumerate(vals, 1):
    c = wsn.cell(r, i, v)
    c.font, c.fill, c.border = F_TOTAL, FILL_TOTAL, B_TOTAL
    if i == 5:
        c.number_format = RP
        c.alignment = Alignment(horizontal="right", vertical="center")
    else:
        c.alignment = Alignment(horizontal="left" if i == 2 else "center", vertical="center")
wsn.row_dimensions[r].height = 20
r += 2

for i, n in enumerate([
    "CATATAN",
    f"· Gempa NTT: masuk {rp(benc_in['NTT'][1])} (n={benc_in['NTT'][0]}), disalurkan {rp(benc_out['NTT'][1])} (16 Okt ke Lazismu Wilayah).",
    f"· Bencana Aceh/Sumatera: masuk {rp(benc_in['ACEH'][1])} (n={benc_in['ACEH'][0]}), disalurkan {rp(benc_out['ACEH'][1])} "
    "(LAZISMU DIY, LRB Bantul, belanja barang).",
    f"· Palestina: masuk {rp(benc_in['PALESTINA'][1])} (n={benc_in['PALESTINA'][0]}), disalurkan {rp(benc_out['PALESTINA'][1])} "
    "(alat sekolah 105jt, ruang kelas Gaza 4jt, air bersih 56,05jt).",
    "· Pembelian barang bencana dicatat saat pembelian (baris PERSEDIAAN), bukan saat penyerahan, supaya kas tidak dobel.",
    "· Angka minus pada \"Sisa Dana\" berarti penyaluran memakai saldo awal 2026 (dana terikat 2025 yang masih tersimpan).",
]):
    wsn.merge_cells(start_row=r + i, start_column=1, end_row=r + i, end_column=NN)
    c = wsn.cell(r + i, 1, n)
    c.font = F_NOTEB if i == 0 else F_NOTE
    c.alignment = Alignment(horizontal="left", vertical="center")

for i, w in enumerate([5, 22, 14, 74, 18, 26], 1):
    wsn.column_dimensions[get_column_letter(i)].width = w

wsn.freeze_panes = wsn.cell(SNM + 1, 1)
wsn.sheet_view.showGridLines = False
wsn.page_setup.orientation = "landscape"
wsn.page_setup.paperSize = wsn.PAPERSIZE_A4
wsn.page_setup.fitToWidth = 1
wsn.page_setup.fitToHeight = 0
wsn.sheet_properties.pageSetUpPr.fitToPage = True

# ------------------------------------------------------------- SHEET 5
ws3 = wb.create_sheet("Saldo Awal per Pos Dana")
H3 = ["No", "Tanggal", "Nama Kantor (Konsolidasi)", "Sumber / Pos Dana", "Kode Kantor",
      "ID Alias", "ID Dana", "Sisa UMK Awal", "Saldo Kas Awal"]
N3 = len(H3)

ws3.merge_cells(start_row=1, start_column=1, end_row=1, end_column=N3)
ws3.cell(1, 1, "SALDO AWAL PER POS DANA - 1 JANUARI 2026").font = F_TITLE
ws3.cell(1, 1).alignment = Alignment(horizontal="left", vertical="center")
ws3.row_dimensions[1].height = 24

ws3.merge_cells(start_row=2, start_column=1, end_row=2, end_column=N3)
ws3.cell(2, 1, f"{len(sa_rows)} baris pos dana dari sheet \"Saldo Awal\" DATA-transaksi (1).xlsx  ·  "
               f"total saldo kas awal Rp{tot['sa']:,.0f}".replace(",", ".")).font = F_SUB
ws3.cell(2, 1).alignment = Alignment(horizontal="left", vertical="center")
ws3.row_dimensions[2].height = 16
ws3.row_dimensions[3].height = 6

H3R = 4
for i, h in enumerate(H3, 1):
    c = ws3.cell(H3R, i, h)
    c.font, c.fill, c.border = F_HEAD, FILL_HEAD, B_ALL
    c.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
ws3.row_dimensions[H3R].height = 30

r = H3R + 1
for n, row in enumerate(sa_rows, 1):
    vals = [n, str(row[0])[:10] if row[0] else "2026-01-01", str(row[1] or ""),
            str(row[2] or "").replace("_", " "), str(row[6] or ""), str(row[7] or ""),
            str(row[8] or ""), round(to_num(row[4])), round(to_num(row[5]))]
    for i, v in enumerate(vals, 1):
        c = ws3.cell(r, i, v)
        c.font, c.border = F_BODY, B_ALL
        if n % 2 == 0:
            c.fill = FILL_ZEBRA
        if i in (8, 9):
            c.number_format = RP
            c.alignment = Alignment(horizontal="right", vertical="center")
            if isinstance(v, (int, float)) and v < 0:
                c.font = F_RED
        elif i in (1, 2, 5, 6):
            c.alignment = Alignment(horizontal="center", vertical="center")
        else:
            c.alignment = Alignment(horizontal="left", vertical="center")
    r += 1

for i, w in enumerate([5, 12, 34, 32, 11, 20, 16, 15, 16], 1):
    ws3.column_dimensions[get_column_letter(i)].width = w

ws3.freeze_panes = ws3.cell(H3R + 1, 3)
ws3.auto_filter.ref = f"A{H3R}:I{r - 1}"
ws3.sheet_view.showGridLines = False
ws3.page_setup.orientation = "landscape"
ws3.page_setup.paperSize = ws3.PAPERSIZE_A4
ws3.page_setup.fitToWidth = 1
ws3.page_setup.fitToHeight = 0
ws3.sheet_properties.pageSetUpPr.fitToPage = True
ws3.print_title_rows = f"{H3R}:{H3R}"

# ------------------------------------------------------------- SHEET 6
ws4 = wb.create_sheet("Catatan & Metodologi")
ws4.sheet_view.showGridLines = False
ws4.column_dimensions["A"].width = 3
ws4.column_dimensions["B"].width = 130
ws4.cell(2, 2, "CATATAN & METODOLOGI PERHITUNGAN").font = F_TITLE
ws4.row_dimensions[2].height = 26

isi = [
    ("Sumber data",
     "1) Jurnal Kas sd NOV 2026.xlsx - sheet JAN … NOV.\n"
     "2) JURNAL Bank 2026.xlsx - sheet 1 … 11.\n"
     "3) DATA-transaksi (1).xlsx - sheet Saldo Awal (saldo awal per pos dana) dan sheet Himpun (pemilik dana)."),
    ("Rumus baku",
     "Sisa Saldo Berjalan = Setoran - UMP\n"
     "Total Sisa Saldo Kas = Saldo Awal + Setoran - UMP - Penyaluran Bencana\n"
     "Sisa UMP Belum LPJ = UMP ditarik - LPJ disahkan"),
    ("Arti UMP dan LPJ",
     "UMP (uang muka program) adalah dana yang ditarik kantor dari kas LAZISMU untuk dibelanjakan di lapangan. "
     "LPJ adalah pertanggungjawaban atas UMP tersebut, sehingga LPJ TIDAK memotong kas untuk kedua kalinya."),
    ("Dana terikat khusus",
     "Dana NTT, bencana Aceh/Sumatera, dan Palestina adalah dana terikat milik DAERAH Bantul, bukan milik kanal yang "
     "memungutnya. Karena itu penerimaannya dikonsolidasikan ke baris DAERAH, dan penyalurannya dikurangkan dari saldo "
     "DAERAH. Tanpa pengurangan ini saldo Daerah terlihat bengkak karena uangnya sudah keluar."),
    ("Rincian dana terikat",
     f"Gempa NTT: masuk {rp(benc_in['NTT'][1])}, disalurkan {rp(benc_out['NTT'][1])}, sisa {rp(benc_in['NTT'][1] - benc_out['NTT'][1])}.\n"
     f"Bencana Aceh/Sumatera: masuk {rp(benc_in['ACEH'][1])}, disalurkan {rp(benc_out['ACEH'][1])}. "
     "Saldo minus berarti penyaluran memakai dana bencana 2025 yang masih tersimpan di saldo awal.\n"
     f"Palestina: masuk {rp(benc_in['PALESTINA'][1])}, disalurkan {rp(benc_out['PALESTINA'][1])}, "
     f"sisa {rp(benc_in['PALESTINA'][1] - benc_out['PALESTINA'][1])}."),
    ("Pembelian barang bencana",
     "Donasi barang dicatat sebagai PERSEDIAAN saat dibeli (kas keluar), lalu PENYALURAN PERSEDIAAN saat diserahkan "
     "(bukan kas lagi). Yang dihitung di sini hanya sisi kasnya supaya tidak dobel."),
    ("Normalisasi nama",
     "Variasi penulisan di jurnal (kll pudong, kll imoghiri, kll smk muh imogiri, ull masjid aceh, kll sdua, "
     "kll banguntapaan, kll mbspleret, dan sejenisnya) disatukan ke satu nama resmi per kantor."),
    ("Koreksi 28 September 2026",
     "Jurnal Kas SEP baris 261 mencatat Rp1.000.000 atas nama \"Infak Terikat ULL Masjid baiturrahman Aceh\". "
     "Master Himpun baris 2219 membukukan nominal, tanggal, dan sifat dana yang sama sebagai DAERAH Bantul / Gempa NTT. "
     "Karena itu Rp1.000.000 tersebut bukan saldo ULL: kas ULL per 7 Nov Rp15.517.160, saldo bersihnya Rp14.517.160."),
    ("Tanggal setoran ULL Aceh",
     "Rp3.920.000 (Rp1.500.000 Infak Terikat Milad Muhammadiyah + Rp2.420.000 Infak Umum) disetor riil 7 November 2026, "
     "tercatat jurnal 4 November 2026."),
    ("Saldo kantor minus",
     "Baris KLL/ULL yang minus berarti UMP yang ditarik lebih besar dari setorannya sendiri untuk tahun ini — "
     "kantor tersebut dibiayai Daerah. Bukan kesalahan hitung."),
    ("Yang masih perlu keputusan",
     "1) KLL RS PKU Muh Bantul: setoran Rp250.400.000, UMP nol, dipetakan master ke Daerah - masih di baris PKU.\n"
     "2) KLL Pandak Timur minus Rp2.568.375 - perlu konfirmasi admin apakah ada setoran yang belum dibukukan."),
    ("Cakupan tanggal",
     "Posisi 1 Januari 2026 sampai 7 November 2026. Kolom \"s.d. 31 Okt\" disediakan sebagai posisi tutup buku Oktober."),
    ("Sifat laporan",
     "Ini buku penghimpunan per kantor (setoran vs UMP) ditambah penyaluran dana terikat khusus. Penyaluran program "
     "rutin lainnya (peduli guru, pembangunan, sumur bor, dll) di luar UMP tidak diperhitungkan, sehingga angka saldo "
     "masih memuat dana terikat yang belum tersalurkan."),
]

r = 4
for judul, teks in isi:
    c = ws4.cell(r, 2, judul)
    c.font = Font(name="Segoe UI", size=10, bold=True, color=C_DARK)
    c.alignment = Alignment(horizontal="left", vertical="top")
    ws4.row_dimensions[r].height = 18
    r += 1
    c = ws4.cell(r, 2, teks)
    c.font = F_NOTE
    c.alignment = Alignment(horizontal="left", vertical="top", wrap_text=True)
    baris_teks = sum(max(1, len(l) // 118 + 1) for l in teks.split("\n"))
    ws4.row_dimensions[r].height = 15 * baris_teks + 4
    r += 2


def simpan(path):
    try:
        wb.save(path)
        return path
    except PermissionError:
        alt = path.replace(".xlsx", " (baru).xlsx")
        wb.save(alt)
        print("!! file utama terkunci Excel, disimpan ke:", alt)
        return alt


target = simpan(f_out)
print("saved:", target)
if target == f_out:
    try:
        shutil.copyfile(f_out, f_copy)
        print("synced:", f_copy)
    except Exception as e:
        print("copy gagal:", e)

print()
print("SALDO AWAL         : Rp {:,.0f}".format(tot["sa"]))
print("SETORAN            : Rp {:,.0f}".format(tot["st"]))
print("UMP                : Rp {:,.0f}".format(tot["ut"]))
print("PENYALURAN TERIKAT : Rp {:,.0f}".format(tot["salur"]))
print("  - NTT            : Rp {:,.0f}".format(benc_out["NTT"][1]))
print("  - ACEH/SUMATERA  : Rp {:,.0f}".format(benc_out["ACEH"][1]))
print("  - PALESTINA      : Rp {:,.0f}".format(benc_out["PALESTINA"][1]))
print("SISA KAS           : Rp {:,.0f}".format(tot["sisa_t"]))
print("DAERAH             : Rp {:,.0f}".format(next(b for b in baris if b['nama'] == 'DAERAH Bantul')["sisa_t"]))
print()
print("Penerimaan NTT      : Rp {:,.0f} (n={})".format(benc_in["NTT"][1], benc_in["NTT"][0]))
print("Penerimaan ACEH     : Rp {:,.0f} (n={})".format(benc_in["ACEH"][1], benc_in["ACEH"][0]))
print("Penerimaan PALESTINA: Rp {:,.0f} (n={})".format(benc_in["PALESTINA"][1], benc_in["PALESTINA"][0]))
print("Baris penyaluran tercatat:", len(benc_out_rows))
