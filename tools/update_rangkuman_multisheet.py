# tools/update_rangkuman_multisheet.py
import openpyxl

f_source_wb = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\RINGKASAN_SALDO_KLL_2026_REVISI_BENAR.xlsx"
f_target_wb = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\RANGKUMAN_SALDO_KLL_ULL_DAERAH_2026.xlsx"

wb_src = openpyxl.load_workbook(f_source_wb)
wb_tgt = openpyxl.load_workbook(f_target_wb)

# Replace sheet 1 in target with the corrected sheet 1
if "Ringkasan KLL ULL & Daerah" in wb_tgt.sheetnames:
    del wb_tgt["Ringkasan KLL ULL & Daerah"]
if "Duplikat Ringkasan (Format Rp)" in wb_tgt.sheetnames:
    del wb_tgt["Duplikat Ringkasan (Format Rp)"]

# Copy sheets from source
for sname in wb_src.sheetnames:
    ws_from = wb_src[sname]
    ws_to = wb_tgt.create_sheet(title=sname, index=0 if sname == "Rekap Saldo KLL (Setor - UMP)" else 1)
    
    for row in ws_from.iter_rows():
        for cell in row:
            tgt_cell = ws_to.cell(row=cell.row, column=cell.column, value=cell.value)
            tgt_cell.font = cell.font.copy()
            tgt_cell.fill = cell.fill.copy()
            tgt_cell.border = cell.border.copy()
            tgt_cell.alignment = cell.alignment.copy()
            tgt_cell.number_format = cell.number_format

    for col in ws_from.columns:
        col_letter = openpyxl.utils.get_column_letter(col[0].column)
        ws_to.column_dimensions[col_letter].width = ws_from.column_dimensions[col_letter].width

    ws_to.row_dimensions[1].height = ws_from.row_dimensions[1].height
    ws_to.freeze_panes = "A2"
    if ws_to.views.sheetView:
        ws_to.views.sheetView[0].topLeftCell = "A1"

wb_tgt.save(f_target_wb)
print("RANGKUMAN multi-sheet workbook successfully updated with the corrected formula!")
