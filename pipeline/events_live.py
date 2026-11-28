"""올림픽공원 공연·행사 월별 공개 목록(ksponco.or.kr eventInfoListAjax.es) 원본 JSON -> events_2024_2026.csv 와 같은 행.
고정 CSV(2024-01~2026-10, ../ksponco/analysis/events_collect.py)와 같은 해석 규칙. 원본은 pipeline/inputs/events_live/YYYYMM.json
(pipeline/fetchers/fetch_events.py 가 daily-build 때 이번 달·다음 달을 받아 교체)."""
import json, re, collections, datetime as dt, pathlib
WD = '월화수목금토일'
def venue(p):
    p = p.replace(' ', '').upper(); vs = []
    if 'KSPODOME' in p or '체조경기장' in p: vs.append('KSPO DOME')
    if '올림픽홀' in p: vs.append('올림픽홀')
    if '핸드볼' in p or '라이브아레나' in p: vs.append('핸드볼(티켓링크 라이브 아레나)')
    if '우리금융' in p: vs.append('우리금융아트홀')
    if '뮤즈라이브' in p: vs.append('뮤즈라이브')
    if '88잔디' in p or '수변무대' in p: vs.append('88잔디마당·수변무대')
    return vs or ['기타/미상']
TOK = re.compile(r'(?P<date>(?:(?P<y>\d{4})년\s*)?(?P<m>\d{1,2})월\s*(?P<d>\d{1,2})일?(?:\s*[\(（][월화수목금토일]?[\)）])?|(?:(?P<yd>\d{4})\.\s*)?(?P<md>\d{1,2})\.(?P<dd>\d{1,2})\.?(?:\s*[\(（][월화수목금토일A-Z]{0,3}[\)）])?)'
                 r'|(?P<wd>(?<![가-힣])[월화수목금토일](?![가-힣]))'
                 r'|(?P<t1>(?P<ap>오전|오후)\s*(?P<h1>\d{1,2})시(?:\s*(?P<mi1>\d{1,2})분)?)'
                 r'|(?P<t2>(?P<h2>\d{1,2}):(?P<mi2>\d{2})(?::\d{2})?\s*(?P<ap2>[PpAa][Mm])?)'
                 r'|(?P<t3>(?P<h3>\d{1,2})\s*(?P<ap3>[PpAa][Mm]))'
                 r'|(?P<t4>(?P<h4>\d{1,2})시)')
def parse_tm(tm, b):
    exp = collections.defaultdict(list); wk = collections.defaultdict(list); dflt = []; pend = []; closed = False
    tm = re.sub(r'(?<![가-힣])([월화수목금토일]{2,7})(?![가-힣])', lambda x: ' '.join(x.group(1)), tm)   # '수목금 19시' -> '수 목 금 19시'
    for m in TOK.finditer(tm):
        if m['date']:
            if closed: pend, closed = [], False
            yy = m['y'] or m['yd']; y = int(yy) if yy else b.year
            try: dd = dt.date(y, int(m['m'] or m['md']), int(m['d'] or m['dd']))
            except ValueError: continue
            if not yy and dd < b - dt.timedelta(60): dd = dd.replace(year=y + 1)
            pend.append(('d', dd))
        elif m['wd']:
            if closed: pend, closed = [], False
            elif any(k == 'd' for k, _ in pend): pend = [x for x in pend if x[0] != 'd']
            pend.append(('w', WD.index(m['wd'])))
        else:
            if m['t1']: h = int(m['h1']) % 12 + (12 if m['ap'] == '오후' else 0); mi = int(m['mi1'] or 0)
            elif m['t2']:
                h = int(m['h2']); mi = int(m['mi2'])
                if m['ap2'] and m['ap2'].lower() == 'pm' and h < 12: h += 12
            elif m['t3']:
                h = int(m['h3']); mi = 0
                if m['ap3'].lower() == 'pm' and h < 12: h += 12
            else: h = int(m['h4']); mi = 0
            if h > 24: continue
            # 공연 시작은 낮 10시 전이 없다: '6시'·'5:00'처럼 오전/오후가 없으면 오후로 본다(명시된 '오전'·AM 은 그대로)
            if h < 10 and not m['ap'] and not (m['ap2'] or m['ap3'] or '').lower() == 'am': h += 12
            ts = f"{h % 24:02d}:{mi:02d}"
            if pend:
                for k, v in pend: (exp if k == 'd' else wk)[v].append(ts)
                closed = True
            else: dflt.append(ts)
    return exp, wk, dflt
def rows(folder, after):
    """after(포함 안 함) 뒤 날짜의 행만. 같은 공연은 evtSeq 로 한 번만."""
    items = {}
    for f in sorted(pathlib.Path(folder).glob('*.json')):
        try: data = json.loads(f.read_text(encoding='utf-8'))
        except ValueError: continue
        for part in data:
            for it in part: items[it['evtSeq']] = it
    out = []
    for sq, it in sorted(items.items()):
        if it.get('delYn') == 'Y': continue
        b = dt.date.fromisoformat(it['beginDt'][:10]); e = dt.date.fromisoformat(it['endDt'][:10])
        exp, wk, dflt = parse_tm(it.get('tm') or '', b); n = (e - b).days + 1; long = n > 14; days = {}
        for i in range(n):
            d = b + dt.timedelta(i)
            if d in exp: days[d] = exp[d]
            elif wk and d.weekday() in wk: days[d] = wk[d.weekday()]
        if not days or (not wk and not long and n <= 7 and b in exp and e in exp):
            for i in range(n):
                d = b + dt.timedelta(i)
                if d not in days and not wk: days[d] = dflt or (exp[e] if e in exp else exp[b] if b in exp else [])
        for d, ts in sorted(days.items()):
            if d <= after: continue
            for v in venue(it.get('plc') or ''):
                out.append(dict(date=d.isoformat(), venue=v, start_time=ts[0] if ts else '', run_days=str(n), evtSeq=str(sq), title=(it.get('title') or '').strip()))
    out.sort(key=lambda r: (r['date'], r['venue'], r['evtSeq']))
    return out
