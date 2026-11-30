"""퇴장 길잡이 자료(public/data/exit.json) 만들기.

재료
- 공사 입출차 기록: 차 1대 1줄 [입차일시, 출차일시].
  · data/hub/raw/15138735.csv (공공데이터포털 파일, 2024-07 한 달, 분 단위, 문 구분 없음)
  · data/hub/raw/parking_2025.csv.gz (있을 때만: 15159093 전체구역, fetch_parking_all.py 가 문화데이터광장 키로 받음)
- 공연 일정: data/hub/events/YYYYMM.json (올림픽공원 홈페이지 월별 공개 목록)

계산(예측 없음. 같은 공연장 지난 공연 날의 실측만)
- 처리량 C: 5분 칸 출차 수 가운데 가장 큰 6칸의 중앙값 ÷ 5 (1분에 몇 대까지 나갔나).
- 평소선: KSPO DOME 공연이 없던 날의 5분 칸별 중앙값(평일/주말 따로. 2024-07 은 평일 22일·주말 2일).
- 공연 날 밤: KSPO DOME 공연 시작 뒤 60분~6시간 사이.
  · 몰림 = 5분 칸 출차가 평소선의 2배 이상이면서 C의 45% 이상.  · 꽉 참 = C의 80% 이상.
  · 관객 차 = 시작 4시간 전~시작 30분 뒤에 들어와서 시작 60분 뒤 이후에 나간 차.
- 화면의 '앞에 약 n대' = 그 시각부터 몰림이 끝날 때까지 실제로 나간 차 수(지난 공연 날들의 중앙값),
  '약 n분' = n ÷ C. 줄을 직접 잰 값이 아니라 출차 기록으로 미룬 추정(상한)이다.
"""
import csv, gzip, json, pathlib, statistics as st, datetime as dt, collections, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from event_days import event_days

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / 'data' / 'hub' / 'raw'
EVD = ROOT / 'data' / 'hub' / 'events'
OUT = ROOT / 'public' / 'data' / 'exit.json'
BIN = 5
VENUES = [('KSPO DOME', 'dome'), ('핸드볼', 'handball'), ('올림픽홀', 'hall'), ('88잔디마당', 'lawn'), ('우리금융아트홀', 'art'), ('뮤즈라이브', 'muse')]
BIG = {'dome', 'handball', 'hall', 'lawn'}


def venue_id(plc):
    for k, v in VENUES:
        if k in (plc or ''):
            return v
    return ''


def load_events():
    """날짜 -> [{v, title, start, run}] (같은 공연이 여러 달 파일에 겹치면 한 번만)"""
    seen = set(); days = collections.defaultdict(list)
    for f in sorted(EVD.glob('*.json')):
        try:
            data = json.loads(f.read_text(encoding='utf-8'))
        except Exception:
            continue
        for page in data:
            for it in page:
                if it.get('evtSeq') in seen or it.get('delYn') == 'Y':
                    continue
                seen.add(it.get('evtSeq'))
                v = venue_id(it.get('plc'))
                if not v:
                    continue
                try:
                    ed = event_days(it)
                except Exception:
                    continue
                if len(ed) > 14:
                    continue  # 장기 공연(뮤지컬 등)은 날짜별 몰림을 따지지 않음
                run = ''.join(ch for ch in (it.get('ndTm') or '') if ch.isdigit())
                for d, t in ed.items():
                    days[d].append({'v': v, 'title': ' '.join((it.get('title') or '').split()), 'start': t, 'run': int(run) if run and 30 <= int(run) <= 400 else None})
    return days


def load_records():
    recs = []; src = []
    f = RAW / '15138735.csv'
    if f.exists():
        n = 0
        with open(f, encoding='cp949', newline='') as fh:
            r = csv.reader(fh); next(r)
            for row in r:
                try:
                    recs.append((dt.datetime.strptime(row[1], '%Y-%m-%d %H:%M'), dt.datetime.strptime(row[2], '%Y-%m-%d %H:%M'), '')); n += 1
                except Exception:
                    pass
        src.append({'id': '15138735', 'name': '한국체육산업개발_올림픽공원 입출차 정보', 'rows': n, 'from': '2024-07-01', 'to': '2024-07-31'})
    g = RAW / 'parking_2025.csv.gz'
    if g.exists():
        n = 0; lo = '9'; hi = '0'
        with gzip.open(g, 'rt', encoding='utf-8', newline='') as fh:
            for row in csv.reader(fh):
                try:
                    a = dt.datetime.strptime(row[0][:16], '%Y-%m-%d %H:%M'); b = dt.datetime.strptime(row[1][:16], '%Y-%m-%d %H:%M')
                except Exception:
                    continue
                recs.append((a, b, row[2] if len(row) > 2 else '')); n += 1
                lo = min(lo, row[1][:10]); hi = max(hi, row[1][:10])
        src.append({'id': '15159093', 'name': '한국체육산업개발_올림픽공원 입출차 정보(전체구역)', 'rows': n, 'from': lo, 'to': hi})
    return recs, src


def hm(m):
    return f'{(m // 60) % 24:02d}:{m % 60:02d}'


def main():
    recs, src = load_records()
    if not recs:
        print('exit: 입출차 원본 없음 → 이전 exit.json 유지'); return
    ev = load_events()
    # 날짜별 5분 칸 출차 수(0시부터 30시까지: 자정 넘긴 출차는 전날 밤에 이어 붙임)
    NB = 30 * 60 // BIN
    outc = collections.defaultdict(lambda: [0] * NB)
    gate = collections.defaultdict(collections.Counter)
    for a, b, g in recs:
        d = b.date(); m = b.hour * 60 + b.minute
        outc[d][m // BIN] += 1
        if m < 360:
            outc[d - dt.timedelta(1)][(m + 1440) // BIN] += 1
        if g:
            gate[d if m >= 360 else d - dt.timedelta(1)][g] += 1
    days = sorted(d for d in outc if sum(outc[d][:288]) > 500)
    allbins = sorted((c for d in days for c in outc[d][:288]), reverse=True)
    C = st.median(allbins[:6]) / BIN
    def is_event(d):
        return any(e['v'] in BIG for e in ev.get(d.isoformat(), []))
    base = {}
    for wk in (0, 1):
        ds = [d for d in days if (d.weekday() >= 5) == bool(wk) and not any(e['v'] == 'dome' for e in ev.get(d.isoformat(), []))]
        base[wk] = [st.median([outc[d][i] for d in ds]) if ds else 0 for i in range(NB)]
        base[f'n{wk}'] = len(ds)

    by_day = collections.defaultdict(list)
    for a, b, g in recs:
        by_day[a.date()].append((a, b))

    nights = []
    for d in days:
        es = ev.get(d.isoformat(), [])
        dome = [e for e in es if e['v'] == 'dome' and e['start']]
        if not dome:
            continue
        e = dome[0]
        s0 = int(e['start'][:2]) * 60 + int(e['start'][3:])
        if s0 < 14 * 60:
            continue  # 낮 공연은 저녁 공연과 섞지 않음
        b = base[int(d.weekday() >= 5)]
        lo, hi = (s0 + 60) // BIN, min(NB, (s0 + 360) // BIN)
        row = outc[d]
        surge = [i for i in range(lo, hi) if row[i] >= 2 * max(b[i], 1) and row[i] >= 0.45 * C * BIN]
        full = [i for i in range(lo, hi) if row[i] >= 0.8 * C * BIN]
        # 몰림 구간: 가장 큰 칸을 포함해 이어진 덩어리(한 칸 끊김은 이어 붙임)
        pk = max(range(lo, hi), key=lambda i: row[i])
        seg = [pk] if pk in surge else []
        if seg:
            i = pk
            while (i - 1 in surge) or (i - 2 in surge): i -= 1 if i - 1 in surge else 2; seg.append(i)
            i = pk
            while (i + 1 in surge) or (i + 2 in surge): i += 1 if i + 1 in surge else 2; seg.append(i)
        a0, a1 = (min(seg), max(seg) + 1) if seg else (None, None)
        start_dt = dt.datetime.combine(d, dt.time(s0 // 60, s0 % 60))
        show = [(a, o) for a, o in by_day[d] if start_dt - dt.timedelta(hours=4) <= a <= start_dt + dt.timedelta(minutes=30) and o >= start_dt + dt.timedelta(minutes=60) and o < start_dt + dt.timedelta(hours=10)]
        offs = sorted(int((o - start_dt).total_seconds() // 60) for a, o in show)
        q = lambda p: offs[min(len(offs) - 1, int(len(offs) * p))] if offs else None
        g = gate.get(d)
        nights.append({
            'date': d.isoformat(), 'title': e['title'], 'start': e['start'], 'run': e['run'],
            'others': [x['v'] for x in es if x['v'] != 'dome' and x['v'] in BIG],
            'bins': row[(s0 - 60) // BIN:(s0 + 420) // BIN],  # 시작 60분 전부터 7시간 뒤까지
            'base': [round(x, 1) for x in b[(s0 - 60) // BIN:(s0 + 420) // BIN]],
            'peak': max(row[lo:hi]), 'peakAt': pk * BIN - s0,
            'surge': [a0 * BIN - s0, a1 * BIN - s0] if seg else None,
            'surgeCars': sum(row[a0:a1]) if seg else 0,
            'full': len(full) * BIN, 'fullFrom': (min(full) * BIN - s0) if full else None, 'fullTo': ((max(full) + 1) * BIN - s0) if full else None,
            'showCars': len(offs), 'p50': q(.5), 'p90': q(.9),
            'gates': dict(g.most_common(8)) if g else None,
        })

    # 평소 밤(공연 없는 날) 17~24시 5분 칸 최대의 중앙값
    quiet = [max(outc[d][204:288]) for d in days if not is_event(d)]
    out = {
        'built': (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)).strftime('%Y-%m-%d'),
        'bin': BIN, 'cap': round(C, 1), 'pre': 60,
        'quietPeak': st.median(quiet) if quiet else None, 'quietDays': len(quiet),
        'baseDays': [base['n0'], base['n1']],
        'nights': nights, 'sources': src,
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8', newline='')
    print('exit: C=%.1f대/분, 평소 밤 5분 최대 %s대, 공연 밤 %d' % (C, out['quietPeak'], len(nights)))
    for n in nights:
        print(' ', n['date'], n['start'], 'peak', n['peak'], '+%d' % n['peakAt'], 'surge', n['surge'], n['surgeCars'], 'full', n['full'], n['fullFrom'], n['fullTo'], 'show', n['showCars'], n['p50'], n['p90'], n['others'], n['title'][:20])


if __name__ == '__main__':
    main()
