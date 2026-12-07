# tools/format_excel_merah.py
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

files_to_style = [
    r"C:\Users\T14s G1 AMD R5 4560U\Downloads\RANGKUMAN_SALDO_KLL_ULL_DAERAH_2026.xlsx",
    r"C:\Users\T14s G1 AMD R5 4560U\Downloads\RINGKASAN_SALDO_KLL_2026_FORMAT_RP.xlsx"
]

# Color palette with explicit FF alpha (100% solid opacity)
# Header: Dark Green LAZISMU with crisp solid white bold text
HEADER_FILL = PatternFill(start_color="FF14532D", end_color="FF14532D", fill_type="solid")
HEADER_FONT = Font(name="Segoe UI", size=10, bold=True, color="FFFFFFFF")

# Total row: Light slate with bold dark text
TOTAL_FILL = PatternFill(start_color="FFF1F5F9", end_color="FFF1F5F9", fill_type="solid")
TOTAL_FONT = Font(name="Segoe UI", size=10, bold=True, color="FF0F172A")

# Negative / Defisit: Soft light-red fill with bold red text
DEFISIT_FILL = PatternFill(start_color="FFFEE2E2", end_color="FFFEE2E2", fill_type="solid")
DEFISIT_FONT = Font(name="Segoe UI", size=10, bold=True, color="FFDC2626")

# Normal text
NORMAL_FONT = Font(name="Segoe UI", size=10, bold=False, color="FF0F172A")
STATUS_SURPLUS_FONT = Font(name="Segoe UI", size=10, bold=True, color="FF16A34A")

THIN_BORDER = Border(
    left=Side(style='thin', color='FFCBD5E1'),
    right=Side(style='thin', color='FFCBD5E1'),
    top=Side(style='thin', color='FFCBD5E1'),
    bottom=Side(style='thin', color='FFCBD5E1')
)

DOUBLE_BOTTOM = Border(
    left=Side(style='thin', color='FFCBD5E1'),
    right=Side(style='thin', color='FFCBD5E1'),
    top=Side(style='thin', color='FF0F172A'),
    bottom=Side(style='double', color='FF0F172A')
)

for file_path in files_to_style:
    print(f"Memproses berkas: {file_path}")
    wb = openpyxl.load_workbook(file_path)

    for ws in wb.worksheets:
        max_r = ws.max_row
        max_c = ws.max_column
        if max_r < 1:
            continue

        print(f"  Formatting sheet '{ws.title}' ({max_r} baris, {max_c} kolom)...")

        # Set freeze panes at A2 and ensure top-left view is at A1
        ws.freeze_panes = "A2"
        if ws.views.sheetView:
            ws.views.sheetView[0].topLeftCell = "A1"

        # 1. Header Styling (Row 1)
        ws.row_dimensions[1].height = 28
        for col_idx in range(1, max_c + 1):
            cell = ws.cell(row=1, column=col_idx)
            cell.fill = HEADER_FILL
            cell.font = HEADER_FONT
            cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)
            cell.border = THIN_BORDER

        # 2. Data Rows Styling
        for row_idx in range(2, max_r + 1):
            is_total_row = (row_idx == max_r and ("Ringkasan" in ws.title or "Duplikat" in ws.title))
            ws.row_dimensions[row_idx].height = 20

            for col_idx in range(1, max_c + 1):
                cell = ws.cell(row=row_idx, column=col_idx)
                val = str(cell.value or "").strip()
                cell.border = DOUBLE_BOTTOM if is_total_row else THIN_BORDER

                # Alignment rules
                if col_idx == 1:
                    cell.alignment = Alignment(horizontal="center", vertical="center")
                elif col_idx in [2, 4]:
                    cell.alignment = Alignment(horizontal="center", vertical="center")
                elif col_idx == 3:
                    cell.alignment = Alignment(horizontal="left", vertical="center")
                elif col_idx == max_c and ("Ringkasan" in ws.title or "Duplikat" in ws.title):
                    cell.alignment = Alignment(horizontal="center", vertical="center")
                elif val.startswith("Rp") or val.startswith("-Rp"):
                    cell.alignment = Alignment(horizontal="right", vertical="center")
                else:
                    cell.alignment = Alignment(horizontal="left", vertical="center")

                # Color formatting
                if is_total_row:
                    cell.fill = TOTAL_FILL
                    cell.font = TOTAL_FONT
                    if val.startswith("-Rp") or val == "Defisit":
                        cell.font = DEFISIT_FONT
                else:
                    if val.startswith("-Rp") or val == "Defisit":
                        cell.fill = DEFISIT_FILL
                        cell.font = DEFISIT_FONT
                    elif val == "Surplus":
                        cell.font = STATUS_SURPLUS_FONT
                    else:
                        cell.font = NORMAL_FONT

        # Auto fit column widths nicely
        for col in ws.columns:
            col_letter = get_column_letter(col[0].column)
            max_len = 0
            for cell in col:
                v_str = str(cell.value or "")
                if len(v_str) > max_len:
                    max_len = len(v_str)
            ws.column_dimensions[col_letter].width = max(max_len + 4, 12)

    wb.save(file_path)
    print(f"  Selesai dan tersimpan rapi: {file_path}")

print("Semua berkas berhasil diperbaiki dengan warna solid dan teks header jelas!")
