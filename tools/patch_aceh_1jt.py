# tools/patch_aceh_1jt.py
# Koreksi bedah: Rp1.000.000 tanggal 28 Sep 2026 (Kas SEP baris 261) dipindah dari
# ULL Masjid Baiturrahman Aceh ke DAERAH Bantul, sesuai master sheet Himpun r2219
# (DAERAH Bantul / IT Kemanusiaan / Gempa NTT).
import shutil
import openpyxl
from openpyxl.styles import Font, Alignment, Border, Side, PatternFill

f_final = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\SALDO_KLL_ULL_DAERAH_2026_FINAL.xlsx"
f_rang = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\RANGKUMAN_SALDO_KLL_ULL_DAERAH_2026.xlsx"

MUT = 1_000_000

wb = openpyxl.load_workbook(f_final)
ws = wb['Rekap Saldo KLL 2026']

row_aceh = row_daerah = None
for r in range(2, ws.max_row + 1):
    nama = str(ws.cell(r, 3).value or '')
    if nama == 'ULL Masjid Baiturrahman Aceh':
        row_aceh = r
    elif nama == 'DAERAH Bantul':
        row_daerah = r

print("row aceh:", row_aceh, "row daerah:", row_daerah)


def fix_row(r, delta):
    sa = ws.cell(r, 5).value or 0
    setor_okt = (ws.cell(r, 6).value or 0) + delta
    ump_okt = ws.cell(r, 7).value or 0
    setor_nov = ws.cell(r, 9).value or 0
    ump_nov = ws.cell(r, 10).value or 0
    setor_tot = (ws.cell(r, 11).value or 0) + delta
    ump_tot = ws.cell(r, 12).value or 0
    lpj = ws.cell(r, 14).value or 0

    ws.cell(r, 6).value = setor_okt
    ws.cell(r, 8).value = sa + setor_okt - ump_okt
    ws.cell(r, 11).value = setor_tot
    ws.cell(r, 13).value = sa + setor_tot - ump_tot
    ws.cell(r, 15).value = ump_tot - lpj
    ws.cell(r, 16).value = "Surplus" if (sa + setor_tot - ump_tot) >= 0 else "Defisit"
    print(f"  row {r}: setoran s.d Okt {setor_okt:,} | sisa Okt {sa + setor_okt - ump_okt:,} | "
          f"setoran tot {setor_tot:,} | sisa akhir {sa + setor_tot - ump_tot:,}")


fix_row(row_aceh, -MUT)
fix_row(row_daerah, +MUT)

# ---- catatan di sheet 2
ws2 = wb['Detail Mutasi ULL Aceh']
ws2.append([])
notes = [
    "CATATAN KOREKSI",
    "1. Rp1.000.000 tanggal 28 Sep 2026 (Jurnal Kas SEP baris 261 - 'Infak Terikat ULL Masjid baiturrahman Aceh') "
    "DIKELUARKAN dari saldo ULL Masjid Baiturrahman Aceh.",
    "   Master sheet Himpun baris 2219 membukukan nominal tersebut sebagai DAERAH Bantul / IT Kemanusiaan / Gempa NTT, "
    "sehingga menjadi dana DAERAH, bukan saldo operasional ULL.",
    "2. Saldo ULL Masjid Baiturrahman Aceh setelah koreksi: Rp10.597.160 per 31 Okt 2026 "
    "dan Rp14.517.160 per 7 Nov 2026.",
    "3. Dana 'Infak Terikat Nusa Tenggara Timur / Gempa NTT' lain yang disalurkan lewat kanal KLL/ULL "
    "juga milik DAERAH Bantul, bukan saldo kantor tersebut.",
]
for n in notes:
    c = ws2.cell(ws2.max_row + 1 if ws2.max_row else 1, 1) if False else None
    ws2.append([n])

# styling ringan untuk catatan
thin = Side(style="thin", color="FF000000")
for r in range(ws2.max_row - len(notes) + 1, ws2.max_row + 1):
    cell = ws2.cell(r, 1)
    cell.alignment = Alignment(horizontal="left", vertical="center", wrap_text=False)

wb.save(f_final)
print("patched:", f_final)

try:
    shutil.copyfile(f_final, f_rang)
    print("synced :", f_rang)
except Exception as e:
    print("rangkuman locked:", e)
