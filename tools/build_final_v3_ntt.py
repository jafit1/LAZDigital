# tools/build_final_v3_ntt.py
# Rebuild rekap dengan ROUTING NTT: seluruh dana "Gempa NTT / Nusa Tenggara Timur"
# dikonsolidasikan ke DAERAH Bantul (sesuai master sheet Himpun), bukan ke KLL/ULL
# yang hanya menjadi kanal penghimpunan.
import re
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
f_kas = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Jurnal Kas sd NOV 2026.xlsx"
f_data = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"

f_out_final = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\SALDO_KLL_ULL_DAERAH_2026_FINAL.xlsx"
f_out_rangkuman = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\RANGKUMAN_SALDO_KLL_ULL_DAERAH_2026.xlsx"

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


NTT_PATTERNS = (
    re.compile(r'nusa\s*tenggara'),
    re.compile(r'\bntt\b'),
    re.compile(r'\bflores\b'),
    re.compile(r'gempa\s*(n\s*t\s*t|ntt)'),
)


def is_ntt(text):
    t = text.lower()
    return any(p.search(t) for p in NTT_PATTERNS)


def extract_kantor(uraian, acc="", sec="", routing=True):
    txt = (str(uraian or "") + " " + str(acc or "")).lower()

    # 0. DANA GEMPA NTT -> selalu DAERAH Bantul (master: konsolidasi DAERAH Bantul)
    if routing and is_ntt(str(uraian or "")):
        return "DAERAH Bantul"

    if "sumatera aceh" in txt or "bencana sumatera" in txt:
        clean = txt.replace("sumatera aceh", "").replace("bencana sumatera", "")
        m = re.search(r'\b(kll|ull)\s+([a-z0-9 ]+)', clean)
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


# ---------------------------------------------------------------- SALDO AWAL
wb_data = openpyxl.load_workbook(f_data, data_only=True)
ws_sa = wb_data['Saldo Awal']
sa_map = {k: 0.0 for k in canonical}
for r in ws_sa.iter_rows(min_row=2, values_only=True):
    if r and r[1]:
        k = extract_kantor(r[1], routing=False)
        if k in canonical:
            sa_map[k] += to_num(r[5])

# ---------------------------------------------------------------- JURNAL
wb_bank = openpyxl.load_workbook(f_bank, data_only=True)
wb_kas = openpyxl.load_workbook(f_kas, data_only=True)

data_okt = {k: {"setor": 0.0, "ump": 0.0, "lpj": 0.0} for k in canonical}
data_nov = {k: {"setor": 0.0, "ump": 0.0, "lpj": 0.0} for k in canonical}
aceh_rows = []
aceh_excluded = []
ntt_moved = {}


def handle(rec_tgl, rec_src, rec_row, rec_uraian, rec_acc, sec, d, is_bank):
    if d <= 0:
        return
    k = extract_kantor(rec_uraian, rec_acc, sec)
    if not k:
        k = 'DAERAH Bantul'
    is_okt = rec_tgl <= "2026-10-31"

    if is_ntt(str(rec_uraian)) and sec.startswith("PENERIMAAN"):
        raw = extract_kantor(rec_uraian, rec_acc, sec, routing=False)
        if raw and raw != "DAERAH Bantul":
            ntt_moved[raw] = ntt_moved.get(raw, 0.0) + d
        if raw == "ULL Masjid Baiturrahman Aceh":
            aceh_excluded.append({"tgl": rec_tgl, "src": rec_src, "nom": d, "uraian": rec_uraian})

    if sec.startswith("PENERIMAAN"):
        data_nov[k]["setor"] += d
        if is_okt:
            data_okt[k]["setor"] += d
        if k == "ULL Masjid Baiturrahman Aceh":
            aceh_rows.append({"tgl": rec_tgl, "src": rec_src, "tipe": "Setoran", "debet": d,
                              "kredit": 0.0, "uraian": rec_uraian})
    elif sec.startswith("UMP") and "LPJ" not in sec:
        data_nov[k]["ump"] += d
        if is_okt:
            data_okt[k]["ump"] += d
        if k == "ULL Masjid Baiturrahman Aceh":
            aceh_rows.append({"tgl": rec_tgl, "src": rec_src, "tipe": "UMP Keluar", "debet": 0.0,
                              "kredit": d, "uraian": rec_uraian})
    elif sec.startswith("PENGEMBALIAN"):
        data_nov[k]["ump"] -= d
        if is_okt:
            data_okt[k]["ump"] -= d
        if k == "ULL Masjid Baiturrahman Aceh":
            aceh_rows.append({"tgl": rec_tgl, "src": rec_src, "tipe": "Pengembalian UMP", "debet": d,
                              "kredit": 0.0, "uraian": rec_uraian})
    elif "LPJ" in sec:
        data_nov[k]["lpj"] += d
        if is_okt:
            data_okt[k]["lpj"] += d
        if k == "ULL Masjid Baiturrahman Aceh":
            aceh_rows.append({"tgl": rec_tgl, "src": rec_src, "tipe": "LPJ", "debet": d,
                              "kredit": 0.0, "uraian": rec_uraian})


for sname in ['1','2','3','4','5','6','7','8','9','10','11']:
    ws = wb_bank[sname]
    cur_sec = ""
    for idx, r in enumerate(ws.iter_rows(values_only=True), 1):
        if not r or len(r) < 2:
            continue
        if (r[0] is None or r[0] == "") and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        handle(str(r[0])[:10], f"Bank {sname}", idx, r[4], r[1], cur_sec, to_num(r[2]), True)

for sname in ['JAN','FEB','MAR','APR','MAY','JUN','JUL','AUG','SEP','OCT','NOV']:
    ws = wb_kas[sname]
    cur_sec = ""
    for idx, r in enumerate(ws.iter_rows(values_only=True), 1):
        if not r or len(r) < 2:
            continue
        if (r[0] is None or r[0] == "") and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        handle(str(r[0])[:10], f"Kas {sname}", idx, r[4], r[1], cur_sec, to_num(r[2]), False)

# ---------------------------------------------------------------- WORKBOOK
wb_out = openpyxl.Workbook()
ws1 = wb_out.active
ws1.title = "Rekap Saldo KLL 2026"

headers1 = [
    "No", "Kode", "Nama Kantor Layanan (KLL / ULL / Daerah)", "Tipe",
    "Saldo Awal Kas (1 Jan 2026)", "Setoran s.d. Okt 2026", "UMP s.d. Okt 2026",
    "Sisa Saldo Kas per 31 Okt 2026", "Setoran Nov 2026", "UMP Nov 2026",
    "Total Setoran s.d. 7 Nov 2026", "Total UMP s.d. 7 Nov 2026",
    "Total Sisa Saldo Kas (per 7 Nov 2026)", "LPJ Disahkan (s.d. 7 Nov)",
    "Sisa UMP Belum LPJ (di KLL)", "Status Saldo Kas"
]
ws1.append(headers1)

baris = []
for k in canonical:
    tipe = "Kantor Layanan (KLL)"
    if k.startswith("DAERAH"):
        tipe = "Tingkat Daerah"
    elif k.startswith("ULL"):
        tipe = "Unit Layanan (ULL)"

    sa = sa_map[k]
    setor_okt = data_okt[k]["setor"]
    ump_okt = data_okt[k]["ump"]
    setor_tot = data_nov[k]["setor"]
    ump_tot = data_nov[k]["ump"]
    lpj_tot = data_nov[k]["lpj"]

    baris.append({
        "kode": kode_map.get(k, ""), "nama": k, "tipe": tipe, "sa": sa,
        "setor_okt": setor_okt, "ump_okt": ump_okt,
        "sisa_okt": sa + setor_okt - ump_okt,
        "setor_nov": setor_tot - setor_okt, "ump_nov": ump_tot - ump_okt,
        "setor_tot": setor_tot, "ump_tot": ump_tot, "sisa_tot": sa + setor_tot - ump_tot,
        "lpj": lpj_tot, "belum_lpj": ump_tot - lpj_tot,
    })

baris.sort(key=lambda x: x["sisa_tot"], reverse=True)

FIELDS = ["sa", "setor_okt", "ump_okt", "sisa_okt", "setor_nov", "ump_nov",
          "setor_tot", "ump_tot", "sisa_tot", "lpj", "belum_lpj"]
tot = {f: 0.0 for f in FIELDS}

for i, b in enumerate(baris, 1):
    for f in FIELDS:
        tot[f] += b[f]
    ws1.append([
        i, b["kode"], b["nama"], b["tipe"],
        round(b["sa"]), round(b["setor_okt"]), round(b["ump_okt"]), round(b["sisa_okt"]),
        round(b["setor_nov"]), round(b["ump_nov"]), round(b["setor_tot"]), round(b["ump_tot"]),
        round(b["sisa_tot"]), round(b["lpj"]), round(b["belum_lpj"]),
        "Surplus" if b["sisa_tot"] >= 0 else "Defisit"
    ])

total_row = ws1.max_row + 1
ws1.append([
    "", "TOTAL", "SEMUA KLL, ULL, DAN DAERAH BANTUL", "32 Entitas",
    round(tot["sa"]), round(tot["setor_okt"]), round(tot["ump_okt"]), round(tot["sisa_okt"]),
    round(tot["setor_nov"]), round(tot["ump_nov"]), round(tot["setor_tot"]), round(tot["ump_tot"]),
    round(tot["sisa_tot"]), round(tot["lpj"]), round(tot["belum_lpj"]),
    "Surplus" if tot["sisa_tot"] >= 0 else "Defisit"
])

# ---------------------------------------------------------------- SHEET 2
ws2 = wb_out.create_sheet(title="Detail Mutasi ULL Aceh")
ws2.append(["No", "Tanggal Jurnal", "Sumber Berkas", "Jenis Mutasi", "Setoran Masuk (Debet)",
            "UMP Keluar (Kredit)", "Total Setoran Kumulatif", "Total UMP Kumulatif",
            "Sisa Saldo Kas (Setoran - UMP)", "Keterangan / Uraian Lengkap"])

aceh_rows.sort(key=lambda x: (x["tgl"], x["src"]))
kum_s = 0.0
kum_u = 0.0
for i, t in enumerate(aceh_rows, 1):
    if t["tipe"] == "Setoran":
        kum_s += t["debet"]
        ket = t["uraian"]
        if t["tgl"].startswith("2026-11-04"):
            ket = f"{ket} (disetor riil 7 Nov, dicatat jurnal 4 Nov)"
    elif t["tipe"] == "UMP Keluar":
        kum_u += t["kredit"]
        ket = t["uraian"]
    elif t["tipe"] == "Pengembalian UMP":
        kum_u -= t["debet"]
        ket = t["uraian"]
    else:
        ket = t["uraian"]
    ws2.append([i, t["tgl"], t["src"], t["tipe"],
                round(t["debet"]) if t["debet"] > 0 else 0,
                round(t["kredit"]) if t["kredit"] > 0 else 0,
                round(kum_s), round(kum_u), round(kum_s - kum_u), ket])

ws2.append([])
note2_start = ws2.max_row + 1
notes2 = [
    "CATATAN PENTING",
]
for x in aceh_excluded:
    notes2.append(f"Dikecualikan dari saldo ULL: {x['tgl']} Rp{round(x['nom']):,} ({x['src']}) - {x['uraian']} "
                  f"=> dana Gempa NTT, konsolidasi DAERAH Bantul per master sheet Himpun.")
notes2.append("Seluruh setoran 'Infak Terikat Nusa Tenggara Timur / Gempa NTT' yang disalurkan melalui kanal KLL/ULL "
              "tidak menjadi saldo kantor tersebut, melainkan dana DAERAH Bantul (IT Kemanusiaan).")
for n in notes2:
    ws2.append([n])

# ---------------------------------------------------------------- SHEET 3
ws3 = wb_out.create_sheet(title="Saldo Awal per Pos Dana (1 Jan)")
ws3.append(["No", "Tanggal", "Nama Kantor (Konsolidasi)", "Sumber / Pos Dana", "Kode Kantor",
            "ID Alias", "ID Dana", "Sisa UMK Awal", "Saldo Kas Awal"])
idx3 = 1
for row in ws_sa.iter_rows(min_row=2, values_only=True):
    if not row or not row[1]:
        continue
    ws3.append([idx3, str(row[0])[:10] if row[0] else '2026-01-01', str(row[1] or ''),
                str(row[2] or '').replace('_', ' '), str(row[6] or ''), str(row[7] or ''),
                str(row[8] or ''), round(to_num(row[4])), round(to_num(row[5]))])
    idx3 += 1

# ---------------------------------------------------------------- STYLING
HEADER_FILL = PatternFill("solid", start_color="FFE2E8F0", end_color="FFE2E8F0")
HEADER_FONT = Font(name="Segoe UI", size=10, bold=True, color="FF000000")
TOTAL_FILL = PatternFill("solid", start_color="FFF1F5F9", end_color="FFF1F5F9")
TOTAL_FONT = Font(name="Segoe UI", size=10, bold=True, color="FF000000")
DEFISIT_FILL = PatternFill("solid", start_color="FFFEE2E2", end_color="FFFEE2E2")
DEFISIT_FONT = Font(name="Segoe UI", size=10, bold=True, color="FFDC2626")
NORMAL_FONT = Font(name="Segoe UI", size=10, color="FF000000")
SURPLUS_FONT = Font(name="Segoe UI", size=10, bold=True, color="FF16A34A")

THIN = Border(*[Side(style='thin', color='FFCBD5E1')] * 4)
HB = Border(left=Side(style='thin', color='FF94A3B8'), right=Side(style='thin', color='FF94A3B8'),
            top=Side(style='medium', color='FF475569'), bottom=Side(style='medium', color='FF475569'))
TB = Border(left=Side(style='thin', color='FFCBD5E1'), right=Side(style='thin', color='FFCBD5E1'),
            top=Side(style='thin', color='FF000000'), bottom=Side(style='double', color='FF000000'))
FMT_RP = '"Rp"#,##0;[Red]"-Rp"#,##0;"Rp0"'


def style(ws, curr_cols, total_row=None):
    mr, mc = ws.max_row, ws.max_column
    ws.freeze_panes = "A2"
    ws.row_dimensions[1].height = 30
    for c in range(1, mc + 1):
        cell = ws.cell(1, c)
        cell.fill, cell.font, cell.border = HEADER_FILL, HEADER_FONT, HB
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
    for r in range(2, mr + 1):
        is_tot = (total_row is not None and r == total_row)
        for c in range(1, mc + 1):
            cell = ws.cell(r, c)
            cell.border = TB if is_tot else THIN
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
                cell.font, cell.fill = DEFISIT_FONT, DEFISIT_FILL
                cell.alignment = Alignment(horizontal="center", vertical="center")
            elif cell.value == "Surplus":
                cell.font = SURPLUS_FONT
                cell.alignment = Alignment(horizontal="center", vertical="center")
            elif c in (1, 2, 4):
                cell.alignment = Alignment(horizontal="center", vertical="center")
            else:
                cell.alignment = Alignment(horizontal="left", vertical="center")
    for col in ws.columns:
        L = get_column_letter(col[0].column)
        w = 0
        for cell in col:
            v = str(cell.value or '')
            if cell.number_format == FMT_RP and isinstance(cell.value, (int, float)):
                v = f"Rp{abs(round(cell.value)):,}".replace(',', '.')
            w = max(w, len(v))
        ws.column_dimensions[L].width = max(w + 4, 12)


style(ws1, [5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15], total_row=total_row)
style(ws2, [5, 6, 7, 8, 9])
style(ws3, [8, 9])

wb_out.save(f_out_final)
print("OK ->", f_out_final)
try:
    wb_out.save(f_out_rangkuman)
    print("OK ->", f_out_rangkuman)
except Exception as e:
    print("rangkuman locked:", e)

print("\nTOTAL SALDO AWAL      : Rp {:,.0f}".format(tot["sa"]))
print("TOTAL SETORAN         : Rp {:,.0f}".format(tot["setor_tot"]))
print("TOTAL UMP             : Rp {:,.0f}".format(tot["ump_tot"]))
print("TOTAL SISA KAS        : Rp {:,.0f}".format(tot["sisa_tot"]))
print("TOTAL LPJ             : Rp {:,.0f}".format(tot["lpj"]))
print("SISA UMP BELUM LPJ    : Rp {:,.0f}".format(tot["belum_lpj"]))
print("\nNTT yang dipindah dari KLL/ULL -> DAERAH:")
grand_ntt = 0.0
for k, v in sorted(ntt_moved.items(), key=lambda kv: -kv[1]):
    grand_ntt += v
    print(f"  {k:38s} Rp {v:14,.0f}")
print(f"  {'TOTAL':38s} Rp {grand_ntt:14,.0f}")
print("\nACEH dikecualikan:", aceh_excluded)
