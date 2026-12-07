# tools/generate_fix_excel.py
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

f_source = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\Telegram Desktop\DATA-transaksi (1).xlsx"
f_out = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\RINGKASAN_SALDO_KLL_2026_FIX.xlsx"

print("Membaca berkas sumber...")
wb_src = openpyxl.load_workbook(f_source)
ws_analisa = wb_src['Analisa']

# Kumpulkan per kantor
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
            "kas_awal": 0,
            "umk_awal": 0,
            "himpun": 0,
            "amil": 0,
            "salur": 0,
            "umk_akhir": 0,
            "kas_akhir": 0
        }
    
    def to_num(val):
        if val is None or val == "":
            return 0
        try:
            return float(str(val).replace(",", ".").replace(" ", "").replace("Rp", ""))
        except:
            return 0

    dk = data_kantor[k]
    dk["kas_awal"] += to_num(row[5])
    dk["umk_awal"] += to_num(row[4])
    dk["himpun"] += to_num(row[6])
    dk["amil"] += to_num(row[7])
    dk["salur"] += to_num(row[8])
    dk["umk_akhir"] += to_num(row[9])
    dk["kas_akhir"] += to_num(row[10])

def fmt_rp(val):
    n = round(val)
    if n == 0:
        return "Rp0"
    if n < 0:
        return f"-Rp{abs(n):,}".replace(",", ".")
    return f"Rp{n:,}".replace(",", ".")

# Urutkan surplus tertinggi ke terendah
sorted_kantor = sorted(data_kantor.values(), key=lambda x: x["kas_akhir"], reverse=True)

# Buat workbook baru
wb_new = openpyxl.Workbook()
ws = wb_new.active
ws.title = "Ringkasan Saldo KLL 2026"

# Header columns
headers = [
    "No",
    "Kode Kantor",
    "Nama Kantor / Entitas Konsolidasi",
    "Tipe Entitas",
    "Saldo Kas Awal (1 Jan 2026)",
    "Sisa UMK Awal (1 Jan 2026)",
    "Total Hak Awal (Kas + UMK)",
    "Penghimpunan (Setoran)",
    "Hak Amil",
    "Hak Bersih (Himpun - Amil)",
    "Penyaluran Program",
    "Sisa UMK Akhir (Belum LPJ)",
    "Saldo Kas Akhir (Tersedia)",
    "Total Hak Akhir (Kas + UMK Belum LPJ)",
    "Status Saldo"
]

ws.append(headers)

tot = {k: 0 for k in ["kas_awal", "umk_awal", "hak_awal", "himpun", "amil", "hak_bersih", "salur", "umk_akhir", "kas_akhir", "hak_akhir"]}

for idx, k in enumerate(sorted_kantor, 1):
    hak_awal = k["kas_awal"] + k["umk_awal"]
    hak_bersih = k["himpun"] - k["amil"]
    hak_akhir = k["kas_akhir"] + k["umk_akhir"]
    status = "Surplus" if k["kas_akhir"] >= 0 else "Defisit"

    tot["kas_awal"] += k["kas_awal"]
    tot["umk_awal"] += k["umk_awal"]
    tot["hak_awal"] += hak_awal
    tot["himpun"] += k["himpun"]
    tot["amil"] += k["amil"]
    tot["hak_bersih"] += hak_bersih
    tot["salur"] += k["salur"]
    tot["umk_akhir"] += k["umk_akhir"]
    tot["kas_akhir"] += k["kas_akhir"]
    tot["hak_akhir"] += hak_akhir

    ws.append([
        idx,
        k["kode"],
        k["nama"],
        k["tipe"],
        fmt_rp(k["kas_awal"]),
        fmt_rp(k["umk_awal"]),
        fmt_rp(hak_awal),
        fmt_rp(k["himpun"]),
        fmt_rp(k["amil"]),
        fmt_rp(hak_bersih),
        fmt_rp(k["salur"]),
        fmt_rp(k["umk_akhir"]),
        fmt_rp(k["kas_akhir"]),
        fmt_rp(hak_akhir),
        status
    ])

# Baris Total
ws.append([
    "",
    "TOTAL",
    "SEMUA KLL, ULL, DAN DAERAH BANTUL",
    "32 Entitas",
    fmt_rp(tot["kas_awal"]),
    fmt_rp(tot["umk_awal"]),
    fmt_rp(tot["hak_awal"]),
    fmt_rp(tot["himpun"]),
    fmt_rp(tot["amil"]),
    fmt_rp(tot["hak_bersih"]),
    fmt_rp(tot["salur"]),
    fmt_rp(tot["umk_akhir"]),
    fmt_rp(tot["kas_akhir"]),
    fmt_rp(tot["hak_akhir"]),
    "Surplus" if tot["kas_akhir"] >= 0 else "Defisit"
])

# STYLING
# 1. Header: Light Slate Gray background with BOLD BLACK TEXT (100% visible guaranteed!)
HEADER_FILL = PatternFill(start_color="FFE2E8F0", end_color="FFE2E8F0", fill_type="solid")
HEADER_FONT = Font(name="Segoe UI", size=10, bold=True, color="FF000000")

# Total Row
TOTAL_FILL = PatternFill(start_color="FFF1F5F9", end_color="FFF1F5F9", fill_type="solid")
TOTAL_FONT = Font(name="Segoe UI", size=10, bold=True, color="FF0F172A")

# Defisit / Minus
DEFISIT_FILL = PatternFill(start_color="FFFEE2E2", end_color="FFFEE2E2", fill_type="solid")
DEFISIT_FONT = Font(name="Segoe UI", size=10, bold=True, color="FFDC2626")

# Surplus
SURPLUS_FONT = Font(name="Segoe UI", size=10, bold=False, color="FF0F172A")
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
    top=Side(style='thin', color='FF0F172A'),
    bottom=Side(style='double', color='FF0F172A')
)

max_r = ws.max_row
max_c = ws.max_column

# Freeze pane
ws.freeze_panes = "A2"
if ws.views.sheetView:
    ws.views.sheetView[0].topLeftCell = "A1"

# Style row 1 (Header)
ws.row_dimensions[1].height = 28
for c in range(1, max_c + 1):
    cell = ws.cell(row=1, column=c)
    cell.fill = HEADER_FILL
    cell.font = HEADER_FONT
    cell.border = HEADER_BORDER
    cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)

# Style data rows
for r in range(2, max_r + 1):
    is_total = (r == max_r)
    ws.row_dimensions[r].height = 20
    for c in range(1, max_c + 1):
        cell = ws.cell(row=r, column=c)
        val = str(cell.value or "").strip()
        cell.border = TOTAL_BORDER if is_total else THIN_BORDER

        # Alignment
        if c in [1, 2, 4]:
            cell.alignment = Alignment(horizontal="center", vertical="center")
        elif c == 3:
            cell.alignment = Alignment(horizontal="left", vertical="center")
        elif c == max_c:
            cell.alignment = Alignment(horizontal="center", vertical="center")
        elif val.startswith("Rp") or val.startswith("-Rp"):
            cell.alignment = Alignment(horizontal="right", vertical="center")
        else:
            cell.alignment = Alignment(horizontal="left", vertical="center")

        # Color
        if is_total:
            cell.fill = TOTAL_FILL
            cell.font = TOTAL_FONT
        else:
            if val.startswith("-Rp") or val == "Defisit":
                cell.fill = DEFISIT_FILL
                cell.font = DEFISIT_FONT
            elif val == "Surplus":
                cell.font = STATUS_SURPLUS_FONT
            else:
                cell.font = SURPLUS_FONT

# Set column widths nicely
for col in ws.columns:
    col_letter = get_column_letter(col[0].column)
    max_len = max(len(str(cell.value or "")) for cell in col)
    ws.column_dimensions[col_letter].width = max(max_len + 4, 12)

wb_new.save(f_out)
print(f"Berkas FIX berhasil disimpan di: {f_out}")
