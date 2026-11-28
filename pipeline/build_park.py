"""공연 날 주차·귀가 예측 빌드 -> public/park.json (화면 숫자는 전부 여기서 계산, 하드코딩 없음).

입력
- 입출차: pipeline/inputs/culture659/ 캐시(15159093, 2025, 키 필요)가 공연 날을 담고 있으면 그것, 없으면
  pipeline/inputs/parking_15138735.csv.gz (15138735, 2024-07 한 달, 키 없이 받은 파일).
- 과거 공연: pipeline/inputs/events_hist/YYYYMM.json (올림픽공원 홈페이지 공연 목록 원본, 시작 시각·ndTm)
- 다가올 공연: pipeline/inputs/events_live/YYYYMM.json (daily-build 가 이번 달·다음 달 교체)
- 지하철: pipeline/inputs/subway_olpark_2024.csv (서울교통공사 역별 시간대 승하차 2024 중 올림픽공원(5호선) 행만)
- 날씨: pipeline/last_good/weather.json (기상청 단기예보 15084084, fetch_all.py)

정의
- 종료 = 시작 + ndTm(공연 시간). ndTm 이 비면 같은 공연장 과거 공연 ndTm 중앙값.
- 남은 차 = 입차 <= 종료 < 출차 인 차 수(공원 주차장 전체 합계, 공연장별 아님).
- 평소 = 큰 공연장(돔·올림픽홀·핸드볼) 공연이 없는 같은 요일 유형(평일/주말) 날의 같은 시각 값 중앙값.
- 예측: 연속 공연 둘째 날부터는 첫날 실측, 첫 공연은 가장 비슷한 과거 공연(공연장·요일·시작 시각·장르) 실측.
"""
import csv, gzip, json, re, sys, statistics as st, datetime as dt, collections, pathlib
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import events_live

ROOT = pathlib.Path(__file__).resolve().parent
INP = ROOT / 'inputs'
OUT = ROOT.parent / 'public' / 'park.json'
MAIN = ['KSPO DOME', '올림픽홀', '핸드볼(티켓링크 라이브 아레나)']
SHORT = {'KSPO DOME': 'KSPO DOME', '올림픽홀': '올림픽홀', '핸드볼(티켓링크 라이브 아레나)': '티켓링크 라이브 아레나'}
WD = '월화수목금토일'
KST = dt.timezone(dt.timedelta(hours=9))


# ---------- 입출차 ----------
def load_15138735():
    raw = []
    with gzip.open(INP / 'parking_15138735.csv.gz', 'rt', encoding='cp949') as f:
        r = csv.reader(f); next(r)
        for a in r: raw.append(tuple(a[:3]))
    c = collections.Counter(raw)
    dup = sum(v - 1 for v in c.values() if v > 1)
    P = lambda s: dt.datetime.strptime(s, '%Y-%m-%d %H:%M')
    rows = []
    for a in raw:
        try: i, o = P(a[1]), P(a[2])
        except ValueError: continue
        if o >= i: rows.append((i, o))
    days = sorted({i.date() for i, _ in rows if i.year == 2024 and i.month == 7})
    meta = dict(id='15138735', name='한국체육산업개발 올림픽공원 입출차 정보(파일)', period='2024-07-01~2024-07-31',
                rows=len(raw), dup=dup, dup_pct=round(100 * dup / len(raw), 1), unit='분', gates=False)
    return rows, days, meta


def load_659():
    """culture659 캐시(fetch_culture659.py)를 읽는다. 공연 날이 담긴 2025 자료가 있으면 (rows, days, meta), 없으면 None."""
    d = INP / 'culture659'
    if not d.exists(): return None
    rows = []; gates = []
    for f in sorted(d.glob('page_*.json.gz')):   # fetch_culture659.py 캐시: [[입구, 입차, 출구, 출차], ...]
        try:
            with gzip.open(f, 'rt', encoding='utf-8') as fh: items = json.load(fh)
        except (OSError, ValueError): continue
        for gi, ti, go, to in items:
            try: i = dt.datetime.fromisoformat(ti).replace(second=0); o = dt.datetime.fromisoformat(to).replace(second=0)
            except ValueError: continue
            rows.append((i, o)); gates.append((gi, go))
    rows = [(i, o) for i, o in rows if i.year == 2025 and o >= i]
    if len(rows) < 10000: return None
    # 받은 페이지에 그 날 하루가 다 들어 있는 날만 '자료 있는 날'로 씀(fetch_culture659 state.json days_done)
    try: done = set(json.loads((d / 'state.json').read_text(encoding='utf-8')).get('days_done', []))
    except (OSError, ValueError): done = set()
    days = sorted({i.date() for i, _ in rows if str(i.date()) in done}) or sorted({i.date() for i, _ in rows})
    meta = dict(id='15159093', name='한국체육산업개발 올림픽공원 입출차 전체구역(문화데이터광장 659)',
                period=f'{days[0]}~{days[-1]}', rows=len(rows), dup=0, dup_pct=0, unit='초', gates=True)
    return rows, days, meta


DESC = re.compile(r'입구\s*:\s*(?P<gi>[^,]*),\s*입차시간\s*:\s*(?P<ti>[\d\- :]+),\s*출구\s*:\s*(?P<go>[^,]*),\s*출차시간\s*:\s*(?P<to>[\d\- :]+)')
def parse_659(s):
    m = DESC.search(s)
    if not m: return None
    try:
        ti = dt.datetime.fromisoformat(m['ti'].strip()); to = dt.datetime.fromisoformat(m['to'].strip())
    except ValueError: return None
    return m['gi'].strip(), ti.replace(second=0), m['go'].strip(), to.replace(second=0)


# ---------- 공연 ----------
def load_items(folder):
    items = {}
    for f in sorted(pathlib.Path(folder).glob('*.json')):
        try: data = json.loads(f.read_text(encoding='utf-8'))
        except ValueError: continue
        for part in data:
            for it in part: items[it['evtSeq']] = it
    return items


def nd_min(s):
    m = re.search(r'(\d+)\s*분', s or '')
    if m: return int(m[1])
    m = re.search(r'(\d+)\s*시간', s or '')
    return int(m[1]) * 60 if m else None


def genre(title):
    t = title.upper()
    if re.search(r'팬\s*미팅|FAN\s*MEETING|FANMEETING|FAN\s*CON|팬콘', t): return '팬미팅'
    if re.search(r'뮤지컬|MUSICAL|가족', t): return '뮤지컬'
    if re.search(r'대회|리그|경기|CUP|CHAMPIONSHIP|MATCH|E-?SPORTS|LCK', t): return '경기'
    return '콘서트'


def shows_from(folder, after, before=None):
    items = load_items(folder)
    out = []
    for r in events_live.rows(folder, after):
        if r['venue'] not in MAIN or not r['start_time']: continue
        d = dt.date.fromisoformat(r['date'])
        if before and d > before: continue
        it = items.get(int(r['evtSeq'])) or {}
        out.append(dict(date=r['date'], venue=r['venue'], start=r['start_time'], seq=int(r['evtSeq']),
                        title=r['title'], nd=nd_min(it.get('ndTm')), link=it.get('evtLink') or ''))
    # 같은 공연(evtSeq) 안에서 몇 번째 날인지
    by = collections.defaultdict(list)
    for s in out: by[(s['seq'], s['venue'])].append(s)
    for v in by.values():
        v.sort(key=lambda s: s['date'])
        for k, s in enumerate(v): s['day_no'] = k + 1; s['run'] = len(v); s['first'] = v[0]['date']
    return out


def wtype(d): return '평일' if d.weekday() < 5 else WD[d.weekday()]
def wgroup(d): return '평일' if d.weekday() < 5 else '주말'


def main():
    today = dt.datetime.now(KST).date()
    src = load_659() or load_15138735()
    rows, pdays, meta = src
    pset = set(pdays)
    # 10분 칸 집계
    ent = collections.Counter(); ext = collections.Counter()
    for i, o in rows:
        ent[i.replace(minute=i.minute // 10 * 10)] += 1; ext[o.replace(minute=o.minute // 10 * 10)] += 1
    rows_by_day = collections.defaultdict(list)
    for i, o in rows: rows_by_day[i.date()].append((i, o))

    def present(T):
        """T 시각에 주차장에 있던 차들의 출차 시각 목록(입차 <= T < 출차, 7일 넘게 머문 차는 제외)."""
        return [o for k in range(8) for i, o in rows_by_day[T.date() - dt.timedelta(k)] if i <= T < o]

    def occ(T): return len(present(T))

    hist_all = shows_from(INP / 'events_hist', dt.date(2000, 1, 1))
    for s in hist_all:
        if s['nd'] is None: pass
    nd_med = {v: st.median([s['nd'] for s in hist_all if s['venue'] == v and s['nd']] or [120]) for v in MAIN}
    hist = [s for s in hist_all if dt.date.fromisoformat(s['date']) in pset]
    big_days = collections.Counter(s['date'] for s in hist_all)
    quiet = [d for d in pdays if str(d) not in big_days]

    def mins(t): return int(t[:2]) * 60 + int(t[3:])
    def conc(s, pool):
        """같은 날 시작 시각이 2시간 안인 다른 큰 공연장 공연(공원 전체 주차는 이 공연들의 합)."""
        return [x for x in pool if x['date'] == s['date'] and x is not s and x['venue'] != s['venue'] and abs(mins(x['start']) - mins(s['start'])) <= 120]

    def end_of(s):
        S = dt.datetime.fromisoformat(f"{s['date']} {s['start']}")
        nd = s['nd'] or nd_med[s['venue']]
        return S, S + dt.timedelta(minutes=nd), nd

    def qpool(d):
        # 같은 요일 유형의 공연 없는 날. 그런 날이 자료에 없으면(2024-07 은 주말마다 공연) 공연 없는 평일.
        return [q for q in quiet if wgroup(q) == wgroup(d)] or quiet
    def base_label(d):
        return ('공연 없는 ' + wgroup(d)) if any(wgroup(q) == wgroup(d) for q in quiet) else '공연 없는 평일'

    base_cache = {}
    def baseline_occ(d, hhmm):
        k = (wgroup(d), hhmm)
        if k not in base_cache:
            vals = [occ(dt.datetime.combine(q, dt.time(*map(int, hhmm.split(':'))))) for q in qpool(d)]
            base_cache[k] = st.median(vals) if vals else None
        return base_cache[k]

    def slot_base(counter, d, hhmm):
        vals = [counter[dt.datetime.combine(q, dt.time(*map(int, hhmm.split(':'))))] for q in qpool(d)]
        return st.median(vals) if vals else 0

    # ---------- 지하철 ----------
    sub = {}
    for fn in sorted(INP.glob('subway_olpark_*.csv')):
        with open(fn, encoding='utf-8') as f:
            r = csv.reader(f); h = next(r); i20, i21 = (next(k for k, x in enumerate(h) if re.match(rf'{a_}\D+{a_ + 1}', x)) for a_ in (20, 21))  # '20시-21시' 또는 '20-21시간대'
            for a in r:
                if a[5] == '승차': sub[a[1]] = int(a[i20] or 0) + int(a[i21] or 0)
    ev_csv_days = set()
    with open(INP / 'events_2024_2026.csv', encoding='utf-8-sig') as f:
        for d in csv.DictReader(f):
            if d['venue'] in MAIN: ev_csv_days.add(d['date'])
    sub_quiet = collections.defaultdict(list)
    for d, v in sub.items():
        if d not in ev_csv_days and d[:4] == meta['period'][:4]: sub_quiet[wtype(dt.date.fromisoformat(d))].append(v)
    sub_base = {k: st.median(v) for k, v in sub_quiet.items()}

    # ---------- 과거 공연 실측 ----------
    past = []
    for s in hist:
        d = dt.date.fromisoformat(s['date']); S, E, nd = end_of(s)
        hh = E.strftime('%H:%M')
        # 도착: 시작 3시간 전 ~ 시작 30분 뒤, 10분 칸
        S0 = S.replace(minute=S.minute // 10 * 10)
        arr = []
        for k in range(-18, 4):
            t = S0 + dt.timedelta(minutes=10 * k)
            arr.append([k * 10, ent[t], slot_base(ent, d, t.strftime('%H:%M'))])
        # 출차: 종료 30분 전 ~ 종료 150분 뒤
        E0 = E.replace(minute=E.minute // 10 * 10)
        exi = []
        for k in range(-3, 16):
            t = E0 + dt.timedelta(minutes=10 * k)
            exi.append([k * 10, ext[t], slot_base(ext, d, t.strftime('%H:%M'))])
        # 실제 퇴장 시작 = 예정 종료 30분 전~150분 뒤 10분 출차 최댓값 칸에서, 최댓값 절반 이상이 끊김 없이 이어진 첫 칸.
        # '끝날 때 남은 차'는 예정 종료가 아니라 이 시각 기준(예정 종료는 실제 퇴장보다 앞서기 때문).
        ev = [v for _, v, _ in exi]; ki = ev.index(max(ev))
        while ki > 0 and ev[ki - 1] >= 0.5 * max(ev): ki -= 1   # 최댓값 칸에서 거슬러 올라가 절반 이상이 이어진 첫 칸
        T = E0 + dt.timedelta(minutes=10 * (ki - 3)); off = int((T - E).total_seconds() // 60)
        pres = present(T); n = len(pres)
        b = baseline_occ(d, T.strftime('%H:%M'))
        cum = [[m, round(100 * sum(1 for o in pres if o <= T + dt.timedelta(minutes=m)) / n, 1) if n else 0] for m in range(0, 181, 10)]
        sb = sub_base.get(wtype(d))
        past.append(dict(s, wd=WD[d.weekday()], end=hh, surge=T.strftime('%H:%M'), surge_off=off, nd_used=nd, nd_filled=s['nd'] is None, genre=genre(s['title']),
                         others=len(conc(s, hist)), others_list=[SHORT[x['venue']] + ' ' + x['start'] for x in conc(s, hist)], remain=n, base=b, base_label=base_label(d), mult=round(n / b, 1) if b else None,
                         arr=arr, exit=exi, cum=cum,
                         sub=sub.get(s['date']), sub_base=sb, sub_mult=round(sub[s['date']] / sb, 1) if s['date'] in sub and sb else None))

    def dist(a, b):
        da, db = dt.date.fromisoformat(a['date']), dt.date.fromisoformat(b['date'])
        sa = int(a['start'][:2]) * 60 + int(a['start'][3:]); sb_ = int(b['start'][:2]) * 60 + int(b['start'][3:])
        return round(4 * abs(a['others'] - b['others']) + (0 if a['venue'] == b['venue'] else 3) + (0 if wtype(da) == wtype(db) else 1)
                     + abs(sa - sb_) / 60 + (0 if genre(a['title']) == genre(b['title']) else 1), 2)

    def similar(s, pool):
        c = sorted((dist(s, p), p['date'], p['venue'], k) for k, p in enumerate(pool) if p['seq'] != s['seq'])
        return [(pool[k], dd) for dd, _, _, k in c]

    # ---------- 검증 ----------
    # 단위 = 그날 같은 시간(시작 2시간 안) 공원 전체. 같은 묶음 공연은 실제 값이 하나라 날짜(묶음)마다 한 번만 센다.
    # 묶음 대표 = 다가올 공연 예측과 같은 순서(KSPO DOME > 티켓링크 라이브 아레나 > 올림픽홀), 근거 후보에서 같은 날은 뺀다.
    PRI_V = {'KSPO DOME': 0, '핸드볼(티켓링크 라이브 아레나)': 1, '올림픽홀': 2}
    leads = []
    for p in past:
        grp = [v for v in past if v['date'] == p['date'] and abs(mins(v['start']) - mins(p['start'])) <= 120]
        lead = min(grp, key=lambda v: (PRI_V.get(v['venue'], 9), v['start']))
        if lead is p: leads.append((p, grp))
        p['lead'] = lead is p
    val_sim = []; val_cont = []
    for p, grp in leads:
        sm = similar(p, [x for x in past if x['date'] != p['date']])
        if sm:
            q = sm[0][0]
            val_sim.append(dict(date=p['date'], venue=SHORT[p['venue']], title=p['title'], group=[SHORT[x['venue']] + ' ' + x['start'] for x in grp], actual=p['remain'], pred=q['remain'],
                                ref=f"{q['date']} {q['title']}", err=round(100 * (q['remain'] - p['remain']) / p['remain'], 0)))
        if p['day_no'] > 1:
            f0 = next((x for x in past if x['seq'] == p['seq'] and x['venue'] == p['venue'] and x['day_no'] == 1), None)
            if f0 and sorted(f0['others_list'] and [o.split(' ')[0] for o in f0['others_list']]) != sorted(p['others_list'] and [o.split(' ')[0] for o in p['others_list']]):
                f0 = dict(f0, comp_diff=True)
            if f0:
                val_cont.append(dict(date=p['date'], venue=SHORT[p['venue']], title=p['title'], group=[SHORT[x['venue']] + ' ' + x['start'] for x in grp], actual=p['remain'], pred=f0['remain'],
                                     ref=f"{f0['date']} 첫날", err=round(100 * (f0['remain'] - p['remain']) / p['remain'], 0),
                                     start_changed=f0['start'] != p['start'], comp_diff=bool(f0.get('comp_diff'))))
    def summ(v):
        if not v: return None
        a = sorted(abs(x['err']) for x in v)
        return dict(n=len(v), median_abs=st.median(a), within30=sum(1 for x in a if x <= 30))
    validation = dict(similar=summ(val_sim), cont=summ(val_cont), rows_similar=val_sim, rows_cont=val_cont)

    # ---------- 다가올 공연 예측 ----------
    weather = {}
    try:
        w = json.loads((ROOT / 'last_good' / 'weather.json').read_text(encoding='utf-8'))
        weather = {d['d']: dict(sky=d['sky'], tmn=d['tmn'], tmx=d['tmx'], pop=d['pop']) for d in w.get('days', [])}
        wsrc = dict(src=w.get('src'), base=w.get('base'))
    except (OSError, ValueError): wsrc = None
    up_all = shows_from(INP / 'events_live', dt.date(2000, 1, 1))
    up = [x for x in up_all if dt.date.fromisoformat(x['date']) >= today]
    # 실시간 주차 15168686 기록(parking-log 브랜치, 30분 간격): 연속 공연 첫날 실제 퇴장 시작 무렵 값
    live = []
    for f in sorted((INP / 'parking_live').glob('*.csv')):
        with open(f, encoding='utf-8') as fh:
            for r_ in csv.DictReader(fh):
                try: live.append((dt.datetime.fromisoformat(r_['kst']), int(r_['api_sum'])))
                except (ValueError, KeyError, TypeError): pass
    def live_near(T, tol=20):
        c = [(abs((t - T).total_seconds()), t, v) for t, v in live if abs((t - T).total_seconds()) <= tol * 60]
        return min(c) if c else None
    upcoming = []
    for x in up_all:
        x['others_list'] = [SHORT[y['venue']] + ' ' + y['start'] for y in conc(x, up_all)]; x['others'] = len(x['others_list'])
    for s in up:
        d = dt.date.fromisoformat(s['date']); S, E, nd = end_of(s)
        sm = similar(s, past)
        if not sm: continue
        q, dd = sm[0]
        T = E + dt.timedelta(minutes=q['surge_off'])
        lf = None
        if s['day_no'] > 1:
            f0 = next((x for x in up_all if x['seq'] == s['seq'] and x['venue'] == s['venue'] and x['day_no'] == 1), None)
            if f0:
                _, E_f, _ = end_of(f0); smf = similar(f0, past)
                if smf:
                    Tf = E_f + dt.timedelta(minutes=smf[0][0]['surge_off']); hit = live_near(Tf)
                    if hit: lf = dict(comp_same=sorted(v.split(' ')[0] for v in f0['others_list']) == sorted(v.split(' ')[0] for v in s['others_list']), date=f0['date'], wd=WD[dt.date.fromisoformat(f0['date']).weekday()], at=hit[1].strftime('%H:%M'), target=Tf.strftime('%H:%M'), value=hit[2])
        rng = [p_['remain'] for p_, _ in sm[:3]]
        E10 = E.replace(minute=E.minute // 10 * 10)
        sb = sub_base.get(wtype(d))
        # 운영자용: 그날 10분 단위 입차·출차 예상(근거 공연의 시작·종료 기준 상대 시각을 이 공연 시각에 옮김)
        S0 = S.replace(minute=S.minute // 10 * 10)
        arr = [[(S0 + dt.timedelta(minutes=m)).strftime('%H:%M'), v, bb] for m, v, bb in q['arr']]
        exi = [[(E10 + dt.timedelta(minutes=m)).strftime('%H:%M'), v, bb] for m, v, bb in q['exit']]
        upcoming.append(dict(id=f"{s['date']}-{s['seq']}-{MAIN.index(s['venue'])}", date=s['date'], wd=WD[d.weekday()],
            venue=SHORT[s['venue']], title=s['title'], start=s['start'], end=E.strftime('%H:%M'), nd=nd, nd_filled=s['nd'] is None,
            day_no=s['day_no'], run=s['run'], genre=genre(s['title']), link=s['link'],
            pred=q['remain'], base_label=base_label(d), live_first=lf, others=s['others'], others_list=s['others_list'],
            surge=T.strftime('%H:%M'), range=[min(rng) // 100 * 100, -(-max(rng) // 100) * 100],
            ref=dict(date=q['date'], wd=q['wd'], title=q['title'], venue=SHORT[q['venue']], start=q['start'], end=q['end'], surge=q['surge'], surge_off=q['surge_off'], remain=q['remain'], others=q['others'], others_list=q['others_list'], dist=dd,
                     same_venue=q['venue'] == s['venue'], same_wd=wtype(dt.date.fromisoformat(q['date'])) == wtype(d), same_genre=q['genre'] == genre(s['title'])),
            alts=[dict(date=p['date'], title=p['title'], venue=SHORT[p['venue']], start=p['start'], remain=p['remain']) for p, _ in sm[1:3]],
            arr=arr, exit=exi, cum=q['cum'],
            sub=q['sub'], sub_ref_base=q['sub_base'], sub_mult=q['sub_mult'], sub_base=sb, sub_wtype=wtype(d), sub_ref_wtype=wtype(dt.date.fromisoformat(q['date'])),
            weather=weather.get(s['date'])))
    upcoming.sort(key=lambda u: (u['date'], u['start']))
    # 단위가 공원 전체라 같은 시간(시작 2시간 안) 공연끼리는 같은 값: 묶음 안 KSPO DOME > 티켓링크 라이브 아레나 > 올림픽홀 순 공연의 근거를 같이 쓴다.
    PRI = {'KSPO DOME': 0, '티켓링크 라이브 아레나': 1, '올림픽홀': 2}
    SHARE = ('pred', 'range', 'surge', 'ref', 'alts', 'exit', 'cum', 'sub', 'sub_ref_base', 'sub_mult', 'sub_ref_wtype')
    for u in upcoming:
        grp = [v for v in upcoming if v['date'] == u['date'] and abs(mins(v['start']) - mins(u['start'])) <= 120]
        lead = min(grp, key=lambda v: (PRI.get(v['venue'], 9), v['start']))
        if lead is not u: u['shared_from'] = lead['venue'] + ' ' + lead['start']; u.update({k: lead[k] for k in SHARE})
    vals = sorted(p['remain'] for p in past if p['lead'])   # 같은 시간 묶음은 공원 값이 하나라 날짜(묶음)마다 한 번
    offs = sorted(p['surge_off'] for p in past)
    qs = st.quantiles(offs, n=4) if len(offs) > 1 else [offs[0]] * 3
    out = dict(built=dt.datetime.now(KST).strftime('%Y-%m-%d %H:%M'), today=str(today), parking=meta,
               levels=dict(high=vals[int(len(vals) * 2 / 3)] if vals else 0, low=vals[int(len(vals) / 3)] if vals else 0),
               past=[{k: v for k, v in p.items() if k not in ('link',)} | {'venue': SHORT[p['venue']]} for p in past],
               upcoming=upcoming, validation=validation, weather_src=wsrc,
               surge_off=dict(q1=int(qs[0]), med=int(qs[1]), q3=int(qs[2]), min=offs[0], max=offs[-1]),
               live_log=dict(n=len(live), first=live[0][0].strftime('%Y-%m-%d %H:%M') if live else None, last=live[-1][0].strftime('%Y-%m-%d %H:%M') if live else None),
               subway=dict(src=f'서울교통공사 역별 시간대별 승하차({meta["period"][:4]}), 5호선 올림픽공원역 승차 20~22시 합', base=sub_base),
               live=dict(id='15168686', url='https://www.ksponco.or.kr/online/main/parkingorsApi.do?apiKey=PARKING21803504'))
    tmp = OUT.with_suffix('.tmp'); tmp.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    tmp.replace(OUT)
    print('park.json', meta['id'], 'past', len(past), 'upcoming', len(upcoming), 'val', validation['similar'], validation['cont'])
    for p in past: print(' ', p['date'], p['start'], p['end'], '퇴장시작', p['surge'], p['surge_off'], p['remain'])


if __name__ == '__main__': main()
