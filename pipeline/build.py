# 올팍예보 빌드: pipeline/inputs/ (고정 입력) -> public/data-v2.js + public/forecast.json
# 실행: python -I pipeline/build.py        (저장소 루트에서; 인증키 없이도 동작)
# 모델은 원본 analysis/export_site_v2.py 와 같은 계산(G5 공연 규모 승수 5그룹 + 8주 보정, 자료 4일 지연). 입출력 경로만 바뀜.
import os, csv, sys, glob, json, re, math, datetime as dt, statistics as st, collections
sys.stdout.reconfigure(encoding='utf-8')
BASE = dt.date.fromisoformat(os.environ.get('BASE_DATE') or json.load(open(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'site.config.json'), encoding='utf-8'))['exampleDate'])   # 큰 공연 날 예시 = 모델 기준일(site.config.json)
LAG = 4
import pathlib, os
HERE = pathlib.Path(__file__).resolve().parent; ROOT = HERE.parent; IN = HERE / 'inputs'; PUB = ROOT / 'public'
sys.path.insert(0, str(HERE))
from holidays_kr import HOL   # 2024~26 목록 + 2026-05-01 노동절 공휴일(LABOR_DAY=0 이면 뺌)
WD = '월화수목금토일'
op = collections.defaultdict(int); board = collections.defaultdict(lambda: collections.defaultdict(int))
if True:
    for r in csv.reader(open(IN / 'subway_daily.csv', encoding='utf-8', newline='')):
        if len(r) < 5 or r[0] == 'date': continue
        d = dt.date(int(r[0][:4]), int(r[0][4:6]), int(r[0][6:8]))
        for key in ('올림픽공원', '몽촌토성', '한성백제'):
            if key in r[2]: board[r[1] + ' ' + key][d] += int(r[3])
        if '올림픽공원' in r[2]: op[d] += int(r[4])
days = sorted(op)
dtp = lambda d: 'hol' if d in HOL else {5: 'sat', 6: 'sun', 4: 'fri'}.get(d.weekday(), 'wd')
isoff = lambda d: dtp(d) in ('sat', 'sun', 'hol')
V = {'KSPO DOME': 'dome', '핸드볼(티켓링크 라이브 아레나)': 'hb', '올림픽홀': 'hall', '우리금융아트홀': 'art', '88잔디마당·수변무대': 'out', '뮤즈라이브': 'muse', '기타/미상': 'etc'}
EVR = list(csv.DictReader(open(IN / 'events_2024_2026.csv', encoding='utf-8')))
# 고정 CSV 끝(2026-10-31) 뒤는 daily-build 가 받는 월별 공개 목록(pipeline/inputs/events_live)으로 잇는다. 역 자료가 10-31까지라 모델 숫자는 안 바뀜.
import events_live
_evEnd = dt.date.fromisoformat(max(r['date'] for r in EVR))
EVR += events_live.rows(IN / 'events_live', _evEnd)
# 공연정보 오픈API(3037877, fetchers/fetch_all.py 가 last_good/3037877.json 으로 추림): 고정 CSV 끝 뒤 날짜만, 홈페이지 목록과 같은 날·같은 공연장·비슷한 제목이면 뺀다.
# 2026-11 현재 이 API 는 2024년 공연까지라 더해지는 행이 없다(자료가 새로 올라오면 자동으로 더해짐).
def _nt(t): return re.sub(r'[^0-9a-z가-힣]', '', t.lower())
def _dup(a, rows):
    na = _nt(a['title'])
    return any(r['date'] == a['date'] and r['venue'] == a['venue'] and (na[:8] == _nt(r['title'])[:8] or na in _nt(r['title']) or _nt(r['title']) in na) for r in rows)
_api = IN.parent / 'last_good' / '3037877.json'
API_EV = [r for r in (json.loads(_api.read_text(encoding='utf-8')).get('rows', []) if _api.exists() else []) if r['date'] > _evEnd.isoformat() and r['venue'] in V]
API_ADD = [r for r in API_EV if not _dup(r, EVR)]
print('공연정보 API 행: 창 안', len(API_EV), '중복 아님', len(API_ADD))
EVR += API_ADD
ev = collections.defaultdict(lambda: collections.defaultdict(int)); evrows = collections.defaultdict(list)
for r in EVR:
    d = dt.date.fromisoformat(r['date']); ev[d][V[r['venue']]] += 1; evrows[d].append(r)
def cls(d):
    e = ev.get(d, {})
    if e.get('dome'): return 'dome'
    if e.get('hb'): return 'hb'
    if e.get('hall') or e.get('art') or e.get('out'): return 'small'
    return 'none'
from holidays_kr import MJ   # 명절 연휴(설·추석, 대체 포함) 목록은 holidays_kr.py 한 곳에
mjtag = lambda d: int(d in MJ and cls(d) != 'dome')
tr = [d for d in days if d.year < 2026]; va = [d for d in days if d.year == 2026]
def mk_base(train, mask=None):
    g = collections.defaultdict(list); g2 = collections.defaultdict(list)
    for d in train:
        if mask and not mask(d): continue
        g[(dtp(d), d.month)].append(op[d]); g2[dtp(d)].append(op[d])
    allm = st.median(op[d] for d in train)
    def f(d):
        if len(g[(dtp(d), d.month)]) >= 3: return st.median(g[(dtp(d), d.month)])
        if len(g2[dtp(d)]) >= 3: return st.median(g2[dtp(d)])
        return allm
    return f
base = mk_base(tr)
nb = mk_base(tr, lambda d: cls(d) == 'none'); cl = collections.defaultdict(list)
for d in tr:
    c = cls(d)
    if c != 'none': cl[(c, dtp(d))].append(op[d] / nb(d))
two = collections.defaultdict(list); cl2 = collections.defaultdict(list)
for (c, k_), v in cl.items(): two[(c, k_ in ('sat', 'sun', 'hol'))] += v; cl2[c] += v
def mult(c, d):
    v = cl[(c, dtp(d))]
    if len(v) < 4: v = two[(c, isoff(d))]
    if len(v) < 4: v = cl2[c]
    return st.median(v) if v else 1
def fD(d, c=None):
    c = c or cls(d); b = nb(d)
    return b if c == 'none' else b * mult(c, d)
def fac(predf, d, lag, window=56):
    rs = [op[x] / predf(x) for x in (d - dt.timedelta(k) for k in range(lag, lag + window)) if x in op and predf(x) > 0]
    return st.median(rs) if rs else 1
pD = {d: fD(d) * fac(fD, d, LAG) for d in va}; pB = {d: base(d) * fac(base, d, LAG) for d in va}
const = st.median(op[d] for d in tr); pW = {d: op.get(d - dt.timedelta(7), const) for d in va}
mape = lambda p, ds=va: st.mean(abs(op[d] - p[d]) / op[d] for d in ds)
mae = lambda p, ds=va: st.mean(abs(op[d] - p[d]) for d in ds)
print('검산 D %.1f%% %d / B %.1f%% %d / W %.1f%% %d' % (mape(pD) * 100, mae(pD), mape(pB) * 100, mae(pB), mape(pW) * 100, mae(pW)))

def q(v, p): v = sorted(v); return v[min(len(v) - 1, max(0, int(math.ceil(p * (len(v) + 1))) - 1))]
def band(d, upto):
    """직전 90일(upto 이전) 실제/예측 비의 10·90% 분위, 돔/비돔 따로"""
    k = cls(d) == 'dome'
    hist = [op[x] / pD[x] for x in va if x <= upto and (d - x).days <= 90 + (d - upto).days - LAG and (cls(x) == 'dome') == k]
    hist = [op[x] / pD[x] for x in va if x <= upto and 0 <= (upto - x).days <= 90 - LAG and (cls(x) == 'dome') == k]
    if len(hist) < 15: return None
    return q(hist, .1), q(hist, .9)
cov = n = 0; dcov = dn = 0; daily = []
for d in va:
    b = band(d, d - dt.timedelta(LAG)); row = dict(d=d.isoformat(), a=op[d], p=round(pD[d]), b=round(pB[d]), w=round(pW[d]), c=cls(d))
    if b:
        lo, hi = pD[d] * b[0], pD[d] * b[1]; row['lo'] = round(lo); row['hi'] = round(hi); n += 1; cov += lo <= op[d] <= hi
        if cls(d) == 'dome': dn += 1; dcov += lo <= op[d] <= hi
    daily.append(row)
print('범위 포함률 %d/%d = %.0f%%' % (cov, n, cov / n * 100)); print('돔 날 범위 포함률 %d/%d = %.1f%%' % (dcov, dn, dcov / dn * 100))
hd_ = sorted((d, op[d] / nb(d), op[d], round(nb(d))) for d in tr if cls(d) == 'dome' and d in HOL); print('학습 공휴일 돔 날 실제/평소기준', [(x[0].isoformat(), round(x[1], 2)) for x in hd_]); print('2025-10-05', [x for x in hd_ if x[0] == dt.date(2025, 10, 5)])
bycls = {}
for c in ('dome', 'small', 'none'):
    ds = [d for d in va if cls(d) == c]; bycls[c] = dict(n=len(ds), d=mape(pD, ds), b=mape(pB, ds), w=mape(pW, ds), maeD=mae(pD, ds), maeW=mae(pW, ds))
pD8 = {d: fD(d) * fac(fD, d, 8) for d in va}; print('일주일 전(지연 8일) %.1f%%' % (mape(pD8) * 100))
dome_va = [d for d in va if cls(d) == 'dome']
hdm = [d for d in dome_va if d in HOL]; nh = [d for d in dome_va if d not in HOL]
print('돔 공휴일', len(hdm), round(mape(pD, hdm) * 100, 1), '비공휴일', round(mape(pD, nh) * 100, 1), '지난주', round(mape(pW, hdm) * 100, 1), round(mape(pW, nh) * 100, 1))
bymon = [dict(m=m, d=mape(pD, [d for d in va if d.month == m]), b=mape(pB, [d for d in va if d.month == m]), w=mape(pW, [d for d in va if d.month == m])) for m in range(1, 11)]
print('구분', {k: (v['n'], round(v['d'] * 100, 1), round(v['w'] * 100, 1)) for k, v in bycls.items()})
# 3단계 기준: 2024~25년 하루 하차 인원 3등분
trv = sorted(op[d] for d in tr); T1, T2 = trv[len(trv) // 3], trv[2 * len(trv) // 3]
print('3단계 기준', T1, T2)
# --- 기준일부터 예보 ---
cut = BASE - dt.timedelta(LAG)
def evlist(d):
    return [dict(v=V[r['venue']], venue=r['venue'], t=r['start_time'], title=r['title'], seq=r['evtSeq'], run=int(r['run_days'] or 0)) for r in evrows.get(d, [])]
LV = lambda d: (lambda m: 0 if m < 1.1 else 1 if m < 1.4 else 2)(fD(d) / nb(d))
def fc_day(d):
    f0 = fac(fD, d, (d - cut).days) if d > cut else fac(fD, d, LAG)
    p = fD(d) * f0; usual = nb(d) * f0; b = band(d, cut) or (0.8, 1.3)
    return dict(d=d.isoformat(), wd=WD[d.weekday()], dt=dtp(d), cls=cls(d), pred=round(p), lo=round(p * b[0]), hi=round(p * b[1]), usual=round(usual),
                mj=mjtag(d), ratio=round(p / usual, 2), rlo=round(p * b[0] / usual, 2), rhi=round(p * b[1] / usual, 2),
                lvl=LV(d), ev=evlist(d))
fc = [fc_day(BASE + dt.timedelta(i)) for i in range(8)]
# 화면이 진짜 오늘(한국 시간)로 열 수 있게: 예시일이 있는 달 1일부터 오늘+45일까지 날마다 같은 형식(일정·요일구분). 큰 공연 날 예시(BASE)도 포함.
TODAY = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)).date()
_d = BASE.replace(day=1); alld = []
while _d <= max(TODAY, BASE) + dt.timedelta(45): alld.append(fc_day(_d)); _d += dt.timedelta(1)
print('days', alld[0]['d'], '~', alld[-1]['d'], '오늘', TODAY, '오늘 일정', [(e['venue'], e['t'], e['title'][:20]) for e in next(x for x in alld if x['d'] == TODAY.isoformat())['ev']])
for x in fc: print(x['d'], x['wd'], x['cls'], x['pred'], x['lo'], x['hi'], x['usual'], x['ratio'], x['lvl'], op.get(dt.date.fromisoformat(x['d'])))
# 달력(기준일이 있는 달 전체): 날마다 구분·예측·단계
cal = []
d = BASE.replace(day=1); _calEnd = (d + dt.timedelta(days=32)).replace(day=1) - dt.timedelta(1)
while d <= _calEnd:
    if d <= cut: p = pD[d]; x = dict(d=d.isoformat(), cls=cls(d), pred=round(p), actual=op[d], lvl=LV(d), past=1, over=int(any(r['d'] == d.isoformat() and 'hi' in r and r['a'] > r['hi'] for r in daily)), hol=int(d in HOL), mj=mjtag(d), ev=evlist(d))
    else:
        y = fc_day(d); x = dict(d=d.isoformat(), cls=y['cls'], pred=y['pred'], lvl=y['lvl'], past=0, hol=int(d in HOL), mj=mjtag(d), ev=y['ev'])
    cal.append(x); d += dt.timedelta(1)
# --- 급증 감지: 실제가 예측 범위 위로 벗어난 날(기준일에 볼 수 있는 날까지) ---
spikes = [dict(d=r['d'], wd=WD[dt.date.fromisoformat(r['d']).weekday()], a=r['a'], p=r['p'], hi=r['hi'], c=r['c'], x=round(r['a'] / r['p'], 2)) for r in daily if 'hi' in r and r['a'] > r['hi'] and r['d'] <= cut.isoformat()]
print('범위 위로 벗어난 날', len(spikes), '그중 공연 없는 날', sum(s['c'] == 'none' for s in spikes), [s['d'] for s in spikes if s['c'] == 'none'])
# --- 공연별 사후 성적(최근 돔 공연, 기준일에 실제가 나온 것) ---
nonemed = {}
for k, s in board.items():
    g = collections.defaultdict(list)
    for d in va:
        if cls(d) == 'none' and d in s and d <= cut: g['off' if isoff(d) else 'wd'].append(s[d])
    nonemed[k] = {a: st.median(v) for a, v in g.items()}
print('역 목록', list(board))
K5 = next(k for k in board if '5호선' in k and '올림픽' in k); K9 = next(k for k in board if '9호선' in k and '올림픽' in k); K8 = next(k for k in board if '몽촌' in k)
post = collections.OrderedDict()
for d in va:
    if cls(d) != 'dome' or d > cut or d < cut - dt.timedelta(60): continue
    r = next(r for r in evrows[d] if V[r['venue']] == 'dome'); g = 'off' if isoff(d) else 'wd'
    b = next(x for x in daily if x['d'] == d.isoformat())
    e = post.setdefault(r['evtSeq'], dict(seq=r['evtSeq'], title=r['title'], days=[]))
    e['days'].append(dict(d=d.isoformat(), wd=WD[d.weekday()], t=r['start_time'], p=b['p'], lo=b.get('lo'), hi=b.get('hi'), a=b['a'],
                          x5=round(board[K5][d] - nonemed[K5][g]), x9=round(board[K9][d] - nonemed[K9][g]), x8=round(board[K8][d] - nonemed[K8][g])))
post = list(post.values())
for e in post: print(e['title'][:30], [(x['d'], x['p'], x['a'], x['x5'], x['x9']) for x in e['days']])
# 역별 돔 날 추가 승차(2026 전체, adv_station 5번과 같은 식)
stx = {}
for k, s in board.items():
    g = collections.defaultdict(list)
    for d in va:
        if cls(d) == 'none': g[dtp(d)].append(s[d])
    ex = [s[d] - st.median(g[dtp(d)]) for d in va if cls(d) == 'dome']
    stx[k] = dict(extra=round(st.median(ex)), mean=round(st.mean(s[d] for d in va)))
print(stx)
# 토·일만: 돔 공연 토·일 vs 돔·핸드볼 없는 토·일(같은 요일 가운데값, 공휴일 제외). 평일 출퇴근이 섞이지 않게(v5 '어느 역으로').
# 2026 공연 전혀 없는 토·일은 이틀뿐이라 비교일은 시간대 그림과 같은 기준(돔·핸드볼 없는 날, 소형 공연은 포함)
stxWe = {}
for k, s in board.items():
    g = collections.defaultdict(list)
    for d in va:
        if cls(d) in ('none', 'small') and dtp(d) in ('sat', 'sun'): g[dtp(d)].append(s[d])
    dd = [d for d in va if cls(d) == 'dome' and dtp(d) in ('sat', 'sun') and g[dtp(d)]]
    ex = [s[d] - st.median(g[dtp(d)]) for d in dd]
    kk = 'l5' if k == K5 else 'l9' if k == K9 else 'l8' if k == K8 else 'hs'
    stxWe[kk] = dict(extra=round(st.median(ex)), n=len(dd), nb={w: len(v) for w, v in g.items()})
print('stxWe', stxWe)
# --- 빈 날 우선순위용 수요 지수: 같은 요일구분x달 돔 공연 날의 역 추가 하차(전 기간, 기준일에 보이는 자료) ---
seen = [d for d in days if d <= cut]
nbm = collections.defaultdict(list); dmm = collections.defaultdict(list)
for d in seen:
    key = ('off' if isoff(d) else 'fri' if dtp(d) == 'fri' else 'wd')
    if cls(d) == 'none': nbm[key].append(op[d])
    if cls(d) == 'dome': dmm[(key, d.month)].append(op[d]); dmm[(key, 0)].append(op[d])
def demand(d):
    key = ('off' if isoff(d) else 'fri' if dtp(d) == 'fri' else 'wd')
    v = dmm[(key, d.month)]; basis = '같은 달'
    if len(v) < 3: v = dmm[(key, 0)]; basis = '전체 달'
    return dict(d=d.isoformat(), wd=WD[d.weekday()], key=key, n=len(v), basis=basis, extra=round(st.median(v) - st.median(nbm[key])), none=round(st.median(nbm[key])))
# 빈 날 후보: 기준일 다음 날부터 70일 중 돔·핸드볼 공연이 없는 날, 수요(같은 요일구분x달 돔 날 추가 하차)가 큰 순 8일
_pool = [BASE + dt.timedelta(i) for i in range(1, 71)]
cand = sorted([d for d in _pool if cls(d) in ('none', 'small')], key=lambda d: (-demand(d)['extra'], d))[:8]
cand.sort()
dem = [demand(d) for d in cand]; mx = max(x['extra'] for x in [demand(dt.date(BASE.year, m, dd)) for m in range(1, 13) for dd in (3, 4, 5, 6, 7, 8, 9)])
for x in dem: x['idx'] = round(100 * x['extra'] / mx); print(x)
demtab = {}
for key in ('off', 'fri', 'wd'):
    for m in range(1, 13):
        v = dmm[(key, m)]; basis = '같은 달'
        if len(v) < 3: v = dmm[(key, 0)]; basis = '전체 달'
        demtab[f'{key}{m}'] = dict(n=len(v), basis=basis, extra=round(st.median(v) - st.median(nbm[key])), none=round(st.median(nbm[key])))
mx = max(v['extra'] for v in demtab.values())
for x in dem: x['idx'] = round(100 * x['extra'] / mx)
print('demand max', mx, {k: v['extra'] for k, v in demtab.items()})
# --- 시간대별(2025, 서울교통공사 5·8호선) ---
HOL25 = {d for d in HOL if d.year == 2025}
hdt = lambda d: 'off' if (d in HOL25 or d.weekday() >= 5) else ('fri' if d.weekday() == 4 else 'wd')
rows = list(csv.reader(open(IN / 'subway_hourly_2025.csv', encoding='utf-8', newline='')))[1:]
HC = {h: h + 1 for h in range(6, 24)}
S = collections.defaultdict(dict)
for r in rows:
    if '올림픽공원' in r[4] or '몽촌토성' in r[4]:
        S[(r[4].split('(')[0], r[5])][dt.date.fromisoformat(r[1])] = {h: int(r[c].replace(',', '') or 0) for h, c in HC.items()}
hd = sorted(S[('올림픽공원', '승차')]); HRS = list(range(6, 24))
def prof(stn, kind, ds): return [round(st.median(S[(stn, kind)][d][h] for d in ds)) for h in HRS]
grp = {}
for g in ('off', 'fri'):
    a = [d for d in hd if cls(d) == 'dome' and hdt(d) == g]; b = [d for d in hd if cls(d) == 'none' and hdt(d) == g]
    grp[g] = dict(nDome=len(a), nNone=len(b), **{f'{s}_{k}_{c}': prof(sn, kn, ds) for s, sn in (('op', '올림픽공원'), ('mc', '몽촌토성')) for k, kn in (('on', '승차'), ('off', '하차')) for c, ds in (('dome', a), ('none', b))})
    print(g, len(a), len(b))
def dome_start(d):
    ts = [r['start_time'] for r in evrows[d] if V[r['venue']] == 'dome' and r['start_time']]
    return int(max(ts)[:2]) if ts else None
bystart = {}
for sh in (17, 18, 19):
    ds = [d for d in hd if cls(d) == 'dome' and dome_start(d) == sh]
    pk = sorted(S[('올림픽공원', '승차')][d][sh + 3] for d in ds)
    bystart[sh] = dict(n=len(ds), nOff=sum(hdt(d) == 'off' for d in ds), on=prof('올림픽공원', '승차', ds), mc=prof('몽촌토성', '승차', ds), off=prof('올림픽공원', '하차', ds),
                       peakLo=pk[len(pk) // 10], peakHi=pk[len(pk) * 9 // 10])
    print('start', sh, bystart[sh]['n'], bystart[sh]['nOff'], bystart[sh]['on'][11:], pk[len(pk) // 10], pk[len(pk) * 9 // 10])
hourly = dict(hours=HRS, grp=grp, bystart=bystart)
_hf = IN / 'hourly_frozen.json'   # 주말 기준선(2024~2025)과 21~23시 합계: 고정 입력이 있으면 그것을 쓴다(시간대 배수는 만들지 않음)
if _hf.exists():
    _h = json.load(open(_hf, encoding='utf-8')); hourly['grp']['off'] = _h['off']; hourly['late'] = _h['late']
# --- 강좌 정원(상한): 수영장 15101610, 스포츠센터 15110953. 기준 달 개설 강좌, 요일 x 시작 시각 ---
def courses(path, mcol, tcol, ccol, wcol):
    rr = list(csv.reader(open(path, encoding='utf-8', newline='')))[1:]
    mons = sorted({r[mcol] for r in rr}); mon = BASE.replace(day=1).isoformat()
    if mon not in mons: mon = max(m for m in mons if m <= mon)
    out = collections.defaultdict(int); n = 0
    for r in rr:
        if r[mcol] != mon: continue
        m = re.match(r'(\d{1,2}):', r[tcol])
        if not m or not r[ccol].isdigit(): continue
        n += 1
        for w in re.findall('[월화수목금토일]', r[wcol]): out[(w, int(m.group(1)))] += int(r[ccol])
    return {w: {h: out[(w, h)] for h in range(5, 23) if out[(w, h)]} for w in WD}, n, mon
swim, nsw, msw = courses(IN / 'courses_15101610.csv', 0, 1, 2, 3)
spc, nsp, msp = courses(IN / 'courses_15110953.csv', 0, 1, 2, 3)
print('수영장', nsw, msw, swim['토']); print('스포츠센터', nsp, msp, spc['토'])
# --- 날씨(시연용 과거 기록), 공지, 주차 근거 ---
wx = json.load(open(IN / 'weather_openmeteo.json', encoding='utf-8'))
weather = {t: dict(rain=p, tmax=a, tmin=b) for t, p, a, b in zip(wx['time'], wx['precipitation_sum'], wx['temperature_2m_max'], wx['temperature_2m_min']) if BASE.isoformat() <= t <= (BASE + dt.timedelta(7)).isoformat()}
print(weather)
nr = list(csv.reader(open(IN / 'notices_15090715.csv', encoding='utf-8', newline='')))
notices = [dict(title=r[0], d=r[1], url=r[2]) for r in nr[1:4]]; print(notices)
old = json.load(open(IN / 'park_frozen.json', encoding='utf-8'))   # 실시간 주차(15168686) 연동 전까지 고정
park = dict(hours=old['hours'], wd=[x[:3] for x in old['wd']], wdN=old['wdN'], maxOther=old['maxOther'], maxEv=old['maxEv'])
print('park', park['maxOther'], park['maxEv'])
_mn = [op[d] / nb(d) for d in sorted(MJ) if cls(d) == 'none']; _e = lambda d: abs(op[d] - pD[d]) / op[d]
chu = dict(d='2026-09-26', ratio=round(op[dt.date(2026, 9, 26)] / nb(dt.date(2026, 9, 26)), 2), err=_e(dt.date(2026, 9, 26)), noneMin=round(min(_mn), 2), noneMax=round(max(_mn), 2), noneN=len(_mn), d925=_e(dt.date(2026, 9, 25)))
print('chuseok', chu)
pK = {d: const for d in va}; print('늘 같은 값 %.1f%% %d' % (mape(pK) * 100, mae(pK)))
OUT = dict(lag=LAG, base=BASE.isoformat(), cut=cut.isoformat(), T=[T1, T2],
           score=dict(n=len(va), mean=round(st.mean(op[d] for d in va)), d=mape(pD), dMae=mae(pD), b=mape(pB), bMae=mae(pB), w=mape(pW), wMae=mae(pW), k=mape(pK), kMae=mae(pK), cov=cov, covN=n, chu=chu, domeCov=dcov, domeCovN=dn, bycls=bycls, bymon=bymon, week=mape(pD8), domeHol=dict(n=len(hdm), d=mape(pD, hdm), w=mape(pW, hdm)), domeNon=dict(n=len(nh), d=mape(pD, nh), w=mape(pW, nh)),
                     mults={k: [round(st.median(cl[('dome', k)]), 2), len(cl[('dome', k)])] for k in ('wd', 'fri', 'sat', 'sun', 'hol')}),
           forecast=fc, days=alld, today=TODAY.isoformat(), cal=cal, daily=daily, spikes=spikes, post=post, stxWe=stxWe, stx={('l5' if k == K5 else 'l9' if k == K9 else 'l8' if k == K8 else 'hs'): v for k, v in stx.items()},
           demand=dem, demTab=demtab, demMax=mx, hol26=sorted(d.isoformat() for d in HOL if d.year == 2026), hourly=hourly, swim=swim, swimN=nsw, swimMon=msw, spc=spc, spcN=nsp, spcMon=msp, weather=weather, notices=notices, park=park,
           mult=1)
PUB.mkdir(exist_ok=True)
def atomic(path, text):   # 임시 파일에 쓰고 교체: 중간에 죽어도 기존 파일이 반쯤 덮이지 않음
    tmp = path.with_name(path.name + '.tmp'); tmp.write_text(text, encoding='utf-8', newline=''); os.replace(tmp, path)
# --- 상태 파일: 자료 기준일과 받기 실패 목록 ---
lg = IN.parent / 'last_good' / 'status.json'
api = json.loads(lg.read_text(encoding='utf-8')) if lg.exists() else {}
asof = {'subway(OA-12914)': max(days).isoformat(), 'subway_hourly(15143845)': max(S[('올림픽공원', '승차')]).isoformat(), 'weather(open-meteo)': max(wx['time']),
        'notices(15090715)': max(n['d'] for n in notices)}
# API 기준일 = 받은 자료 안에서 가장 늦은 날짜·연도(latest). 받은 시각(last_ok)과 따로 적는다.
for num, v in api.items(): asof['api %s %s' % (num, v['name'])] = v.get('latest')
apis = {num: dict(name=v['name'], ok=v.get('ok'), fetched=(v.get('last_ok') or '')[:16] or None, latest=v.get('latest'), usable=v.get('usable'), total=v.get('total')) for num, v in api.items() if v.get('attempted')}
failed = [dict(id=num, name=v['name'], error=v.get('error'), http=v.get('http'), data_as_of=(v.get('last_ok') or '')[:10] or None) for num, v in api.items() if v.get('attempted') and not v.get('ok')]
STATUS = dict(build_time=dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ'), ref=cut.isoformat(), base=BASE.isoformat(), data_as_of=asof, apis=apis, failed=failed)
atomic(PUB / 'status.json', json.dumps(STATUS, ensure_ascii=False, indent=1))
atomic(PUB / 'data-v2.js', 'window.V2=' + json.dumps(OUT, ensure_ascii=False, separators=(',', ':')) + ';')
# 공개 JSON: 예보 + 성적표(챗 릴레이도 이 파일 숫자만 근거로 답함)
FC = {k: OUT[k] for k in ('lag', 'base', 'cut', 'T', 'forecast', 'cal', 'spikes', 'score')}
FC['note'] = '하루 올림픽공원역 하차 인원 예측(80% 범위). pred/lo/hi/usual 는 명, ratio 는 공연 없는 같은 요일구분 대비 배수. lvl 0=평소 1=붐빔 2=매우 붐빔.'
atomic(PUB / 'forecast.json', json.dumps(FC, ensure_ascii=False, separators=(',', ':')))
print('wrote public/data-v2.js, forecast.json, status.json; failed sources:', [f['id'] for f in failed])
