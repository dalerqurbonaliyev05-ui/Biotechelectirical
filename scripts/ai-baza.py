#!/usr/bin/env python3
"""AI yordamchi bilim bazasi: Excel -> JSON.

Manba (o'zgartiriladigan fayl): ai-yordamchi/bilim/savol-javob.xlsx, "Savol-javob" varag'i.
Natija (saytga chiqadigan fayl): api/_ai/baza.json — uni qo'lda tahrirlamang.

Ishga tushirish:  python3 scripts/ai-baza.py        (openpyxl kerak)
Tekshirish:       python3 scripts/ai-baza.py --tekshir   (JSON Excel bilan mosligini tekshiradi)
"""
import json, os, sys
from openpyxl import load_workbook

ILDIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
EXCEL = os.path.join(ILDIZ, 'ai-yordamchi', 'bilim', 'savol-javob.xlsx')
JSON_ = os.path.join(ILDIZ, 'api', '_ai', 'baza.json')
USTUNLAR = ['№', 'Savol', 'Javob', "Kalit so'zlar", 'Mavzu', 'Manba (kitob)', 'Kitob ID', 'Bet']


def oqi():
    wb = load_workbook(EXCEL, read_only=True, data_only=True)
    ws = wb['Savol-javob']
    qatorlar = ws.iter_rows(values_only=True)
    sarlavha = [str(c or '').strip() for c in next(qatorlar)]
    if sarlavha[:len(USTUNLAR)] != USTUNLAR:
        sys.exit(f'Ustunlar kutilganidek emas: {sarlavha}')
    natija = []
    for n, q in enumerate(qatorlar, start=2):
        _, savol, javob, kalit, mavzu, kitob, kid, bet = (list(q) + [None] * 8)[:8]
        if not savol or not javob:
            continue
        y = {'s': str(savol).strip(), 'j': str(javob).strip(), 'k': str(kalit or '').strip(),
             'm': str(mavzu or '').strip()}
        if kitob: y['t'] = str(kitob).strip()
        if kid: y['id'] = str(kid).strip()
        if bet not in (None, ''):
            try: y['b'] = int(bet)
            except (TypeError, ValueError): sys.exit(f'{n}-qator: "Bet" butun son bo\'lishi kerak')
        natija.append(y)
    return natija


def main():
    baza = oqi()
    matn = json.dumps(baza, ensure_ascii=False, separators=(',', ':'))
    if '--tekshir' in sys.argv:
        joriy = open(JSON_, encoding='utf-8').read().strip()
        if joriy != matn:
            sys.exit('api/_ai/baza.json eskirgan: python3 scripts/ai-baza.py ni ishga tushiring')
        print(f'OK: {len(baza)} ta yozuv')
        return
    with open(JSON_, 'w', encoding='utf-8') as f:
        f.write(matn + '\n')
    print(f'{len(baza)} ta savol-javob -> {os.path.relpath(JSON_, ILDIZ)}')


if __name__ == '__main__':
    main()
