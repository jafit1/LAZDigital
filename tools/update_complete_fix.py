# tools/update_complete_fix.py
import openpyxl
from openpyxl.styles import Font, PatternFill, Alignment, Border, Side
from openpyxl.utils import get_column_letter

f_complete = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\RANGKUMAN_SALDO_KLL_ULL_DAERAH_2026.xlsx"
wb = openpyxl.load_workbook(f_complete)

HEADER_FILL = PatternFill(start_color="FFE2E8F0", end_color="FFE2E8F0", fill_type="solid")
HEADER_FONT = Font(name="Segoe UI", size=10, bold=True, color="FF000000")

TOTAL_FILL = PatternFill(start_color="FFF1F5F9", end_color="FFF1F5F9", fill_type="solid")
TOTAL_FONT = Font(name="Segoe UI", size=10, bold=True, color="FF0F172A")

DEFISIT_FILL = PatternFill(start_color="FFFEE2E2", end_color="FFFEE2E2", fill_type="solid")
DEFISIT_FONT = Font(name="Segoe UI", size=10, bold=True, color="FFDC2626")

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

for ws in wb.worksheets:
    max_r = ws.max_row
    max_c = ws.max_column
    if max_r < 1:
        continue

    ws.freeze_panes = "A2"
    if ws.views.sheetView:
        ws.views.sheetView[0].topLeftCell = "A1"

    ws.row_dimensions[1].height = 28
    for c in range(1, max_c + 1):
        cell = ws.cell(row=1, column=c)
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.border = HEADER_BORDER
        cell.alignment = Alignment(horizontal="center", vertical="center", wrap_text=True)

    for r in range(2, max_r + 1):
        is_total = (r == max_r and ("Ringkasan" in ws.title or "Duplikat" in ws.title))
        ws.row_dimensions[r].height = 20
        for c in range(1, max_c + 1):
            cell = ws.cell(row=r, column=c)
            val = str(cell.value or "").strip()
            cell.border = TOTAL_BORDER if is_total else THIN_BORDER

            if c in [1, 2, 4]:
                cell.alignment = Alignment(horizontal="center", vertical="center")
            elif c == 3:
                cell.alignment = Alignment(horizontal="left", vertical="center")
            elif c == max_c and ("Ringkasan" in ws.title or "Duplikat" in ws.title):
                cell.alignment = Alignment(horizontal="center", vertical="center")
            elif val.startswith("Rp") or val.startswith("-Rp"):
                cell.alignment = Alignment(horizontal="right", vertical="center")
            else:
                cell.alignment = Alignment(horizontal="left", vertical="center")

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

    for col in ws.columns:
        col_letter = get_column_letter(col[0].column)
        max_len = max(len(str(cell.value or "")) for cell in col)
        ws.column_dimensions[col_letter].width = max(max_len + 4, 12)

wb.save(f_complete)
print("RANGKUMAN complete updated with black-on-gray headers!")
