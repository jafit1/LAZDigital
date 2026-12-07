# tools/build_perfect_excel.py
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

f_source = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"
f_out_resmi = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\RINGKASAN_SALDO_KLL_2026_RESMI.xlsx"
f_out_fix = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\RINGKASAN_SALDO_KLL_2026_FIX.xlsx"

print("Membaca berkas sumber DATA-transaksi (1).xlsx...")
wb_src = openpyxl.load_workbook(f_source, data_only=True)

# Helper untuk angka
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

# -------------------------------------------------------------
# STYLING DEFINITIONS (100% SAFE, VISIBLE, PROFESSIONAL)
# -------------------------------------------------------------
# Header: Bold Black text on light slate gray fill (NEVER INVISIBLE!)
HEADER_FILL = PatternFill(start_color="FFE2E8F0", end_color="FFE2E8F0", fill_type="solid")
HEADER_FONT = Font(name="Segoe UI", size=10, bold=True, color="FF000000")

# Total Row
TOTAL_FILL = PatternFill(start_color="FFF1F5F9", end_color="FFF1F5F9", fill_type="solid")
TOTAL_FONT = Font(name="Segoe UI", size=10, bold=True, color="FF000000")

# Negative numbers: Dark red text on soft light-red fill
DEFISIT_FILL = PatternFill(start_color="FFFEE2E2", end_color="FFFEE2E2", fill_type="solid")
DEFISIT_FONT = Font(name="Segoe UI", size=10, bold=True, color="FFDC2626")

# Normal text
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

# Number format string for Excel: Rp#,##0;[Red]-Rp#,##0;"Rp0"
FMT_RP = '"Rp"#,##0;[Red]"-Rp"#,##0;"Rp0"'

# -------------------------------------------------------------
# 1. TAB 1: RINGKASAN SALDO KLL & DAERAH (32 KANTOR)
# -------------------------------------------------------------
ws_analisa = wb_src['Analisa']
data_kantor = {}

for row in ws_analisa.iter_rows(min_row=2, values_only=True):
    if not row or not row[1]:
        continue
    k = str(row[1]).strip()
    kode = str(row[0] or '').strip()
    
    if k not in data_kantor:
        tipe = "Kantor Layanan (KLL)"
        if k.upper().startswith("DAERAH"):
            tipe = "Tingkat Daerah"
        elif k.upper().startswith("ULL"):
            tipe = "Unit Layanan (ULL)"
        
        data_kantor[k] = {
            "kode": kode,
            "nama": k,
            "tipe": tipe,
            "kas_awal": 0.0,
            "umk_awal": 0.0,
            "himpun": 0.0,
            "amil": 0.0,
            "salur": 0.0,
            "umk_akhir": 0.0,
            "kas_akhir": 0.0
        }
    
    dk = data_kantor[k]
    dk["kas_awal"] += to_num(row[5])
    dk["umk_awal"] += to_num(row[4])
    dk["himpun"] += to_num(row[6])
    dk["amil"] += to_num(row[7])
    dk["salur"] += to_num(row[8])
    dk["umk_akhir"] += to_num(row[9])
    dk["kas_akhir"] += to_num(row[10])

sorted_kantor = sorted(data_kantor.values(), key=lambda x: x["kas_akhir"], reverse=True)

wb_out = openpyxl.Workbook()
ws1 = wb_out.active
ws1.title = "Ringkasan Saldo KLL & Daerah"

headers1 = [
    "No",
    "Kode Kantor",
    "Nama Kantor / Entitas",
    "Tipe Entitas",
    "Saldo Kas Awal (1 Jan 2026)",
    "Sisa UMK Awal (1 Jan 2026)",
    "Total Hak Awal",
    "Penghimpunan (Setoran)",
    "Hak Amil",
    "Hak Bersih Setoran",
    "Penyaluran (LPJ Program)",
    "Sisa UMK di KLL (Belum LPJ)",
    "Saldo Kas Akhir di Daerah",
    "Total Hak Akhir (Kas + Sisa UMK)",
    "Status Saldo"
]

ws1.append(headers1)

tot1 = {k: 0.0 for k in ["kas_awal", "umk_awal", "hak_awal", "himpun", "amil", "hak_bersih", "salur", "umk_akhir", "kas_akhir", "hak_akhir"]}

for idx, k in enumerate(sorted_kantor, 1):
    hak_awal = k["kas_awal"] + k["umk_awal"]
    hak_bersih = k["himpun"] - k["amil"]
    hak_akhir = k["kas_akhir"] + k["umk_akhir"]
    status = "Surplus" if k["kas_akhir"] >= 0 else "Defisit"

    tot1["kas_awal"] += k["kas_awal"]
    tot1["umk_awal"] += k["umk_awal"]
    tot1["hak_awal"] += hak_awal
    tot1["himpun"] += k["himpun"]
    tot1["amil"] += k["amil"]
    tot1["hak_bersih"] += hak_bersih
    tot1["salur"] += k["salur"]
    tot1["umk_akhir"] += k["umk_akhir"]
    tot1["kas_akhir"] += k["kas_akhir"]
    tot1["hak_akhir"] += hak_akhir

    ws1.append([
        idx,
        k["kode"],
        k["nama"],
        k["tipe"],
        round(k["kas_awal"]),
        round(k["umk_awal"]),
        round(hak_awal),
        round(k["himpun"]),
        round(k["amil"]),
        round(hak_bersih),
        round(k["salur"]),
        round(k["umk_akhir"]),
        round(k["kas_akhir"]),
        round(hak_akhir),
        status
    ])

# Baris Total Tab 1
ws1.append([
    "",
    "TOTAL",
    "SEMUA KLL, ULL, DAN DAERAH BANTUL",
    "32 Entitas",
    round(tot1["kas_awal"]),
    round(tot1["umk_awal"]),
    round(tot1["hak_awal"]),
    round(tot1["himpun"]),
    round(tot1["amil"]),
    round(tot1["hak_bersih"]),
    round(tot1["salur"]),
    round(tot1["umk_akhir"]),
    round(tot1["kas_akhir"]),
    round(tot1["hak_akhir"]),
    "Surplus" if tot1["kas_akhir"] >= 0 else "Defisit"
])

# -------------------------------------------------------------
# 2. TAB 2: DUPLIKASI SHEET 1 ASLI ('Saldo Awal') BERKAS TELEGRAM
# -------------------------------------------------------------
ws2 = wb_out.create_sheet(title="Saldo Awal KLL per Pos Dana")
ws_sa_src = wb_src['Saldo Awal']

headers2 = [
    "No",
    "Tanggal",
    "Nama Kantor (Konsolidasi)",
    "Sumber / Pos Dana",
    "Kode Kantor",
    "ID Alias",
    "ID Dana",
    "Sisa UMK Awal (Rp)",
    "Saldo Kas Awal (Rp)"
]
ws2.append(headers2)

row_sa_idx = 1
tot_sa_umk = 0.0
tot_sa_kas = 0.0

for row in ws_sa_src.iter_rows(min_row=2, values_only=True):
    if not row or not row[1]:
        continue
    tgl_val = row[0]
    tgl_str = "2026-01-01"
    if hasattr(tgl_val, 'strftime'):
        tgl_str = tgl_val.strftime('%Y-%m-%d')
    
    umk_val = round(to_num(row[4]))
    kas_val = round(to_num(row[5]))
    tot_sa_umk += umk_val
    tot_sa_kas += kas_val

    ws2.append([
        row_sa_idx,
        tgl_str,
        str(row[1] or ''),
        str(row[2] or '').replace('_', ' '),
        str(row[6] or ''),
        str(row[7] or ''),
        str(row[8] or ''),
        umk_val,
        kas_val
    ])
    row_sa_idx += 1

# Total baris Tab 2
ws2.append([
    "",
    "TOTAL",
    "SEMUA KANTOR & POS DANA",
    "608 Baris",
    "",
    "",
    "",
    round(tot_sa_umk),
    round(tot_sa_kas)
])

# -------------------------------------------------------------
# 3. TAB 3: DUPLIKASI SHEET ANALISA POS DANA LENGKAP
# -------------------------------------------------------------
ws3 = wb_out.create_sheet(title="Analisa Pos Dana Lengkap")
headers3 = [
    "No",
    "Kode",
    "Nama Kantor (Konsolidasi)",
    "ID Alias",
    "Pos Dana",
    "ID Dana",
    "Sisa UMK Awal (Rp)",
    "Saldo Kas Awal (Rp)",
    "Penghimpunan (Rp)",
    "Hak Amil (Rp)",
    "Penyaluran (Rp)",
    "Sisa UMK Akhir (Rp)",
    "Saldo Kas Akhir (Rp)"
]
ws3.append(headers3)

row_a_idx = 1
tot3 = {k: 0.0 for k in ["umk_awal", "kas_awal", "himpun", "amil", "salur", "umk_akhir", "kas_akhir"]}

for row in ws_analisa.iter_rows(min_row=2, values_only=True):
    if not row or not row[1]:
        continue
    umk_aw = round(to_num(row[4]))
    kas_aw = round(to_num(row[5]))
    himp = round(to_num(row[6]))
    amil_val = round(to_num(row[7]))
    sal = round(to_num(row[8]))
    umk_ak = round(to_num(row[9]))
    kas_ak = round(to_num(row[10]))

    tot3["umk_awal"] += umk_aw
    tot3["kas_awal"] += kas_aw
    tot3["himpun"] += himp
    tot3["amil"] += amil_val
    tot3["salur"] += sal
    tot3["umk_akhir"] += umk_ak
    tot3["kas_akhir"] += kas_ak

    ws3.append([
        row_a_idx,
        str(row[0] or ''),
        str(row[1] or ''),
        str(row[2] or ''),
        str(row[3] or '').replace('_', ' '),
        str(row[3] or ''),
        umk_aw,
        kas_aw,
        himp,
        amil_val,
        sal,
        umk_ak,
        kas_ak
    ])
    row_a_idx += 1

# Total baris Tab 3
ws3.append([
    "",
    "TOTAL",
    "SEMUA KANTOR & POS DANA",
    "608 Baris",
    "",
    "",
    round(tot3["umk_awal"]),
    round(tot3["kas_awal"]),
    round(tot3["himpun"]),
    round(tot3["amil"]),
    round(tot3["salur"]),
    round(tot3["umk_akhir"]),
    round(tot3["kas_akhir"])
])

# -------------------------------------------------------------
# FUNGSI FORMATTING UNTUK SEMUA SHEET
# -------------------------------------------------------------
def format_sheet(ws, has_total=True, currency_cols=[]):
    max_r = ws.max_row
    max_c = ws.max_column
    
    ws.freeze_panes = "A2"
    if ws.views.sheetView:
        ws.views.sheetView[0].topLeftCell = "A1"

    # Row 1 (Header): BOLD BLACK TEXT ON LIGHT GRAY
    ws.row_dimensions[1].height = 28
    for c in range(1, max_c + 1):
        cell = ws.cell(row=1, column=c)
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.border = HEADER_BORDER
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)

    # Data Rows
    for r in range(2, max_r + 1):
        is_total = (has_total and r == max_r)
        ws.row_dimensions[r].height = 20
        
        for c in range(1, max_c + 1):
            cell = ws.cell(row=r, column=c)
            cell.border = TOTAL_BORDER if is_total else THIN_BORDER
            
            # Default font
            cell.font = TOTAL_FONT if is_total else NORMAL_FONT
            if is_total:
                cell.fill = TOTAL_FILL

            # Currency column formatting
            if c in currency_cols and isinstance(cell.value, (int, float)):
                cell.number_format = FMT_RP
                cell.alignment = Alignment(horizontal="right", vertical="center")
                # If negative, color text & cell red
                if cell.value < 0:
                    cell.font = DEFISIT_FONT
                    if not is_total:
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

    # Column widths
    for col in ws.columns:
        col_letter = get_column_letter(col[0].column)
        max_len = 0
        for cell in col:
            v = str(cell.value or '')
            if cell.number_format == FMT_RP and isinstance(cell.value, (int, float)):
                # Approximate formatted width: Rp 1.000.000
                v = f"Rp{abs(round(cell.value)):,}".replace(',', '.')
            if len(v) > max_len:
                max_len = len(v)
        ws.column_dimensions[col_letter].width = max(max_len + 4, 12)

# Format Sheet 1 (Currency cols: 5 to 14)
format_sheet(ws1, has_total=True, currency_cols=list(range(5, 15)))

# Format Sheet 2 (Currency cols: 8, 9)
format_sheet(ws2, has_total=True, currency_cols=[8, 9])

# Format Sheet 3 (Currency cols: 7 to 13)
format_sheet(ws3, has_total=True, currency_cols=list(range(7, 14)))

# Simpan ke f_out_resmi
wb_out.save(f_out_resmi)
print(f"Tersimpan berkas resmi di: {f_out_resmi}")

# Coba juga simpan ke f_out_fix
try:
    wb_out.save(f_out_fix)
    print(f"Tersimpan berkas fix di: {f_out_fix}")
except Exception as e:
    print(f"Berkas fix sedang dibuka di Excel: {e}")

print("SELESAI DENGAN SUKSES!")
