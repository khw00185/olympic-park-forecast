"""공연 공지의 '공연 기간(beginDt~endDt)'과 시간 문구(tm)에서 실제 공연 날짜와 시작 시각을 뽑는다.
(work/ksponco/analysis/events_collect.py 의 규칙을 그대로 옮김.) 시각을 못 뽑으면 ''."""
import re, collections, datetime as dt

WD = '월화수목금토일'
TOK = re.compile(r'(?P<date>(?:(?P<y>\d{4})년\s*)?(?P<m>\d{1,2})월\s*(?P<d>\d{1,2})일(?:\s*[\(（][월화수목금토일][\)）])?)'
                 r'|(?P<date2>(?:(?P<y2>\d{4})\.\s*)?(?P<m2>\d{1,2})\.\s*(?P<d2>\d{1,2})\.?(?=\s|\(|$))'
                 r'|(?P<wd>(?<![가-힣0-9])[월화수목금토일](?![가-힣]))'
                 r'|(?P<t1>(?P<ap>오전|오후)\s*(?P<h1>\d{1,2})시(?:\s*(?P<mi1>\d{1,2})분)?)'
                 r'|(?P<t2>(?P<h2>\d{1,2}):(?P<mi2>\d{2})(?::\d{2})?\s*(?P<ap2>[PpAa][Mm])?)'
                 r'|(?P<t3>(?P<h3>\d{1,2})\s*(?P<ap3>[PpAa][Mm]))'
                 r'|(?P<t4>(?P<h4>\d{1,2})시(?:\s*(?P<mi4>\d{1,2})분)?)')


def parse_tm(tm, b):
    exp = collections.defaultdict(list); wk = collections.defaultdict(list); dflt = []
    pend = []; closed = False
    for m in TOK.finditer(tm):
        if m['date'] or m['date2']:
            if closed: pend, closed = [], False
            yy, mm, ddd = (m['y'], m['m'], m['d']) if m['date'] else (m['y2'], m['m2'], m['d2'])
            y = int(yy) if yy else b.year
            try: dd = dt.date(y, int(mm), int(ddd))
            except ValueError: continue
            if not yy and dd < b - dt.timedelta(60): dd = dd.replace(year=y + 1)
            pend.append(('d', dd))
        elif m['wd']:
            if closed: pend, closed = [], False
            elif any(k == 'd' for k, _ in pend): pend = [x for x in pend if x[0] != 'd']
            pend.append(('w', WD.index(m['wd'])))
        else:
            if m['t1']:
                h = int(m['h1']) % 12 + (12 if m['ap'] == '오후' else 0); mi = int(m['mi1'] or 0)
            elif m['t2']:
                h = int(m['h2']); mi = int(m['mi2'])
                if m['ap2'] and m['ap2'].lower() == 'pm' and h < 12: h += 12
            elif m['t3']:
                h = int(m['h3']); mi = 0
                if m['ap3'].lower() == 'pm' and h < 12: h += 12
            else:
                h = int(m['h4']); mi = int(m['mi4'] or 0)
                if h < 10: h += 12  # '6시' 공연은 저녁
            if h > 24: continue
            ts = f'{h % 24:02d}:{mi:02d}'
            if pend:
                for k, v in pend: (exp if k == 'd' else wk)[v].append(ts)
                closed = True
            else: dflt.append(ts)
    return exp, wk, dflt


def event_days(it):
    b = dt.date.fromisoformat(it['beginDt']); e = dt.date.fromisoformat(it['endDt'])
    exp, wk, dflt = parse_tm(it.get('tm', '') or '', b)
    n = (e - b).days + 1
    days = {}
    for i in range(n):
        d = b + dt.timedelta(i)
        if d in exp: days[d] = exp[d]
        elif wk and d.weekday() in wk: days[d] = wk[d.weekday()]
    if not days and n <= 14:
        for i in range(n):
            days[b + dt.timedelta(i)] = dflt
    if n <= 7:  # 짧은 공연은 기간 안 모든 날 공연(문구가 틀려도 날짜는 빠뜨리지 않음)
        for i in range(n):
            d = b + dt.timedelta(i)
            days.setdefault(d, dflt)
    return {d.isoformat(): (ts[0] if ts else '') for d, ts in sorted(days.items())}
