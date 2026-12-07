# tools/analyze_aceh_ump.py
import openpyxl

f_bank = r"C:\Users\T14s G1 AMD R5 4560U\Downloads\JURNAL Bank 2026.xlsx"
wb_bank = openpyxl.load_workbook(f_bank, data_only=True)

ump_list = []
for sname in ['1','2','3','4','5','6','7','8','9','10','11']:
    ws = wb_bank[sname]
    cur_sec = ""
    for idx, r in enumerate(ws.iter_rows(values_only=True), 1):
        if not r or len(r) < 2: continue
        if (r[0] is None or r[0] == '') and r[1]:
            cur_sec = str(r[1]).strip().upper()
            continue
        txt = (str(r[1] or '') + ' ' + str(r[4] or '')).lower()
        d = float(r[2]) if isinstance(r[2], (int, float)) else 0.0
        if ("masjid baiturrahman aceh" in txt or "ull masjid aceh" in txt or "unit layanan masjid baiturrahman" in txt) and "sumatera" not in txt:
            if cur_sec.startswith("UMP") and "LPJ" not in cur_sec and d > 0:
                ump_list.append({"sheet": sname, "row": idx, "tgl": str(r[0])[:10], "nom": d, "uraian": r[4], "acc": r[1]})

print(f"Total UMP rows: {len(ump_list)}")
tot = 0
for u in ump_list:
    tot += u["nom"]
    print(f"{u['tgl']} | Sheet {u['sheet']:2s} | Rp {round(u['nom']):10,d} | Kum: Rp {round(tot):12,d} | {u['uraian']}")
