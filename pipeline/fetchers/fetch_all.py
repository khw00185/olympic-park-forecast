"""data.go.kr·문화공공데이터광장 오픈API 수집기. 키는 환경변수로만 읽는다(인자·파일·로그에 쓰지 않음).
키: API마다 전용 환경변수(ENDPOINTS 의 넷째 칸, 예 DATA_GO_KR_KEY_PERFORMANCE)를 먼저 읽고, 없으면 공통 DATA_GO_KR_KEY.
'%'가 든 Encoding 키를 넣어도 먼저 unquote 해 Decoding 키로 바꿔 쓴다(요청 때 한 번만 인코딩됨).
실패해도 빌드를 막지 않는다(종료코드 0):
 - 받은 응답이 HTTP 200 + 형식 검증 + API 오류 응답 아님 일 때만 파싱해 pipeline/last_good/<번호>.json(화면용으로 추린 행)을 교체한다.
 - 실패하면 이전 파일을 그대로 두고 pipeline/last_good/status.json 에 상태(http, 오류 종류, last_ok)를 기록한다.
 - 키가 없으면 'skipped'(실패 아님)로 기록하고 고정 입력으로 빌드한다.
각 API 상태에는 자료 안에서 찾은 가장 늦은 날짜·연도(latest)와 화면에 쓸 수 있는 행 수(usable)를 같이 적는다.
2026-11-28 확인(keycheck scan): 공사 API 4개(api.kcisa.kr)는 누리집 보관 자료라
 공연정보 3037877 은 2024년 공연까지(2,502건), 대관 15015212 는 2013~2022 제목·장소만(날짜 없음),
 입장객 3074924·월회원 15059122 은 경영백서 쪽 주소뿐 숫자 칸이 없다. 그래서 파서는 '올해 이후 날짜가 있는 행'만 화면으로 넘기고,
 없으면 화면은 기존 원천(홈페이지 월별 목록·고정 입력)을 그대로 쓴다.
시험용: 환경변수 FETCH_URL_<번호> 로 주소를, LAST_GOOD_DIR 로 저장 폴더를 덮어쓸 수 있다."""
import os, re, sys, json, math, collections, time, pathlib, tempfile, datetime as dt, urllib.parse, urllib.request, urllib.error
import xml.etree.ElementTree as ET
sys.stdout.reconfigure(encoding='utf-8')
HERE = pathlib.Path(__file__).resolve().parent
OUT = pathlib.Path(os.environ.get('LAST_GOOD_DIR') or HERE.parent / 'last_good')
SITE = json.loads((HERE.parent.parent / 'site.config.json').read_text(encoding='utf-8'))
KMA = 'https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getVilageFcst'
# 공사 API 3개는 data.go.kr 에서 '외부 연계(LINK)'라 실제 주소는 문화공공데이터광장 api.kcisa.kr (data.go.kr selectApiLinkUrl 로 확인, 2026-11-28)
ENDPOINTS = {   # 번호: (이름, 요청 주소, 첫 쪽 쿼리, 전용 키 환경변수)
    '3037877': ('공연정보', 'https://api.kcisa.kr/openapi/service/rest/meta/KSCperf', {'numOfRows': '1000', 'pageNo': '1'}, 'DATA_GO_KR_KEY_PERFORMANCE'),
    '3074924': ('입장객', 'https://api.kcisa.kr/openapi/service/rest/meta12/getKSCD0801', {'numOfRows': '100', 'pageNo': '1'}, 'DATA_GO_KR_KEY_VISITORS'),
    '15168686': ('실시간 주차', 'https://apis.data.go.kr/TODO-15168686', {}, None),   # 키 없는 공사 주소로 대신 수집(fetch_parking.py)
    '15015212': ('대관', 'https://api.kcisa.kr/openapi/service/rest/meta12/getKSCD0803', {'numOfRows': '1000', 'pageNo': '1'}, 'DATA_GO_KR_KEY_RENTAL'),
    '15059122': ('스포츠센터 월회원 이용현황', 'https://api.kcisa.kr/openapi/service/rest/meta12/getKSCD0802', {'numOfRows': '100', 'pageNo': '1'}, 'DATA_GO_KR_KEY_MEMBERS'),
    'weather': ('기상청 단기예보', KMA, {}, 'DATA_GO_KR_KEY_WEATHER'),
}
ALL_PAGES = {'3037877'}   # 전부 받는 API(1000행씩, 2,502건이면 3번). 나머지는 첫 쪽만(구조·최신 여부 확인용)
PAUSE = 2                 # 같은 API 쪽 사이 초


def key_for(num):
    """(키, 어디서 읽었는지). 전용 → 공통 순. '%'가 있으면 Decoding 키로 바꾼다. 값은 돌려주기만 하고 찍지 않는다."""
    env = ENDPOINTS[num][3]
    for name in ([env] if env else []) + ['DATA_GO_KR_KEY']:
        k = os.environ.get(name, '').strip()
        if k:
            if '%' in k: k = urllib.parse.unquote(k)
            if os.environ.get('GITHUB_ACTIONS'): print(f'::add-mask::{k}')   # 바꾼 값도 Actions 로그에서 가림(이 줄 자체는 로그에 안 보임)
            return k, name
    return '', None
now = lambda: dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
kst_now = lambda: dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)


def validate(body):
    """(확장자, 오류 또는 None). 200 이어도 data.go.kr 은 오류를 본문으로 돌려주는 경우가 있어 확인한다."""
    if not body.strip(): return None, 'empty'
    try:
        j = json.loads(body.decode('utf-8'))
        if isinstance(j, dict) and 'OpenAPI_ServiceResponse' in j: return 'json', 'api-error ' + str(j['OpenAPI_ServiceResponse'].get('cmmMsgHeader', {}).get('returnReasonCode'))
        hdr = j.get('response', {}).get('header', {}) if isinstance(j, dict) else {}
        rc = hdr.get('resultCode')
        if rc not in (None, '00', '0', '0000', 'INFO-000'): return 'json', f'api-error {rc}'
        if 'SERVICE_KEY_IS_NOT_REGISTERED' in body.decode('utf-8'): return 'json', 'api-error service-key'
        return 'json', None
    except ValueError: pass
    try: root = ET.fromstring(body)
    except ET.ParseError: return None, 'parse-error'
    reason = root.findtext('.//returnReasonCode')
    if root.tag == 'OpenAPI_ServiceResponse' or reason not in (None, '00'): return 'xml', 'api-error ' + (reason or root.tag)
    rc = root.findtext('.//resultCode')
    if rc not in (None, '00', '0000'): return 'xml', f'api-error {rc}'
    return 'xml', None


def items_of(body, ext):
    """(전체 건수, 행 목록). JSON·XML 모두 response/body/items/item."""
    if ext == 'json':
        b = (json.loads(body.decode('utf-8')).get('response') or {}).get('body') or {}
        it = b.get('items') or {}; it = it.get('item', []) if isinstance(it, dict) else it
        it = [it] if isinstance(it, dict) else (it or [])
        return int(b.get('totalCount') or len(it)), [{k: ('' if v is None else str(v)).strip() for k, v in x.items()} for x in it]
    root = ET.fromstring(body)
    return int(root.findtext('.//totalCount') or 0), [{c.tag: (c.text or '').strip() for c in x} for x in root.iter('item')]


class Fail(Exception):
    def __init__(self, http, error): self.http, self.error = http, error


def call(url, key, q):
    full = url + ('&' if '?' in url else '?') + urllib.parse.urlencode({'serviceKey': key, **q})
    try:
        with urllib.request.urlopen(urllib.request.Request(full, headers={'User-Agent': 'ollpark-build'}), timeout=60) as r: http, body = r.status, r.read()
    except urllib.error.HTTPError as e: raise Fail(e.code, 'http-error')
    except Exception as e: raise Fail(None, type(e).__name__)     # 키가 메시지에 섞이지 않게 예외 종류만
    if http != 200: raise Fail(http, 'http-not-200')
    ext, err = validate(body)
    if err: raise Fail(http, err)
    return ext, body


# ---------- 파서: 원본 행 -> 화면용 ----------
YEAR = re.compile(r'(?<!\d)(20[0-3]\d)(?!\d)')


def parse_perf(rows):
    """공연정보: 제목에 연도가 있는 행만 날짜를 정할 수 있다(temporalCoverage 는 '9.21(토) 18:00' 처럼 연도가 없고 regDate 는 일괄 등록일).
    events_live.parse_tm(홈페이지 목록과 같은 규칙)으로 날짜·시각을 풀어 행으로 만든다."""
    sys.path.insert(0, str(HERE.parent)); import events_live as EL
    out, years = [], []
    for i, r in enumerate(rows):
        ys = YEAR.findall(r.get('title', '')); years += [int(y) for y in ys]
        tm = r.get('temporalCoverage', '')
        if len(set(ys)) != 1 or tm in ('', '.', '-'): continue
        exp, wk, dflt = EL.parse_tm(tm, dt.date(int(ys[0]), 1, 1))
        for d, ts in sorted(exp.items()):
            if d.year != int(ys[0]): continue
            for v in EL.venue(r.get('spatial', '') + ' ' + r.get('subjectKeyword', '')):
                out.append(dict(date=d.isoformat(), venue=v, start_time=ts[0] if ts else '', run_days='1', evtSeq=f'api3037877-{i}', title=r.get('title', '')))
    latest = max([x['date'] for x in out] or [None]) if out else (f'{max(years)}' if years else None)
    return dict(rows=out, season=season(rows)), latest


MD = re.compile(r'(?<![\d.])(?:(20\d\d)\s*[.년]\s*)?(\d{1,2})\s*[.월]\s*(\d{1,2})(?![\d:])\s*일?\s*(?:[(（]\s*([월화수목금토일]))?')
WDM = re.compile(r'[(（]\s*([월화수목금토일])\s*[)）]')


def season(rows):
    """공연이 어느 요일·달에 몰리나(기준선). temporalCoverage 의 '(토)' 같은 요일 표시를 회차로, 'M.D' 날짜를 달로 센다(연도가 없어도 셀 수 있음).
    같은 공연 안 같은 날짜·요일은 한 번. 연도 범위는 센 공연 제목의 연도(3건 이상인 해부터)로 적는다."""
    wd = [0] * 7; mo = [0] * 12; nshow = 0; ys = collections.Counter()
    for r in rows:
        tm = r.get('temporalCoverage', '')
        if tm in ('', '.', '-') or '주간행사' in r.get('title', ''): continue
        ds = {(int(m), int(d)) for _, m, d, _ in MD.findall(tm) if 1 <= int(m) <= 12 and 1 <= int(d) <= 31}
        ws = WDM.findall(tm)
        if not ds and not ws: continue
        nshow += 1; ys.update(set(int(y) for y in YEAR.findall(r.get('title', ''))))
        for m, _ in ds: mo[m - 1] += 1
        for w in ws: wd['월화수목금토일'.index(w)] += 1     # 같은 요일이 여러 번(주말 2주 등)이면 그만큼 회차
    yy = sorted(y for y, n in ys.items() if n >= 3)
    return dict(wd=wd, mo=mo, nWd=sum(wd), nMo=sum(mo), nShow=nshow, y0=yy[0] if yy else None, y1=yy[-1] if yy else None, total=len(rows),
                src='국민체육진흥공단 올림픽공원 공연정보 오픈API(data.go.kr 3037877, api.kcisa.kr)')


def parse_rental(rows):
    """대관: 제목·장소만(날짜 칸 없음) -> 날짜가 없어 화면에 못 쓴다. 제목 연도로 자료 범위만 잰다."""
    ys = [int(y) for r in rows for y in YEAR.findall(r.get('title', ''))]
    keep = [dict(title=r.get('title', ''), venue=r.get('spatial', ''), date=None) for r in rows]
    return dict(rows=keep, dated=0), (str(max(ys)) if ys else None)


def parse_stat(rows):
    """입장객·월회원: 숫자 칸이 있으면(값 필드 이름 후보) 월별 숫자로, 없으면 행 이름·출처 연도만 남긴다."""
    NUM = ('value', 'cnt', 'count', 'num', 'extent', 'person')
    ys = [int(y) for r in rows for y in YEAR.findall(r.get('description', '') + ' ' + r.get('url', ''))]
    vals = [dict(title=r.get('title', ''), v=r[k]) for r in rows for k in NUM if re.fullmatch(r'[\d,]+', r.get(k, ''))]
    return dict(values=vals, names=sorted({r.get('title', '') for r in rows})[:50]), (str(max(ys)) if ys else None)


# ---------- 기상청 단기예보 ----------
def kma_grid(lat, lon):
    """위경도 -> 기상청 5km 격자(단기예보 활용가이드 람베르트 정각원추도법 상수)."""
    RE, GRID, S1, S2, OLON, OLAT, XO, YO = 6371.00877, 5.0, 30.0, 60.0, 126.0, 38.0, 43, 136
    D = math.pi / 180; re_ = RE / GRID; s1, s2, ol, oa = S1 * D, S2 * D, OLON * D, OLAT * D
    sn = math.log(math.cos(s1) / math.cos(s2)) / math.log(math.tan(math.pi / 4 + s2 / 2) / math.tan(math.pi / 4 + s1 / 2))
    sf = math.tan(math.pi / 4 + s1 / 2) ** sn * math.cos(s1) / sn; ro = re_ * sf / math.tan(math.pi / 4 + oa / 2) ** sn
    ra = re_ * sf / math.tan(math.pi / 4 + lat * D / 2) ** sn; th = lon * D - ol
    th = th - 2 * math.pi if th > math.pi else th + 2 * math.pi if th < -math.pi else th
    return int(ra * math.sin(th * sn) + XO + .5), int(ro - ra * math.cos(th * sn) + YO + .5)


def kma_base(t):
    """그날 02시 발표(발표 뒤 10분부터 제공). 늦은 발표는 지나간 시각이 빠져 그날 최저·최고 기온이 비므로, 하루 전체가 든 02시 것을 쓴다.
    02:10 전이면 전날 23시 발표."""
    t = t - dt.timedelta(minutes=10)
    if t.hour < 2: return (t - dt.timedelta(days=1)).strftime('%Y%m%d'), '2300'
    return t.strftime('%Y%m%d'), '0200'


SKY = {'1': '맑음', '3': '구름많음', '4': '흐림'}
PTY = {'1': '비', '2': '비/눈', '3': '눈', '4': '소나기'}


def parse_weather(rows, nx, ny, bd, bt):
    by = {}
    for r in rows:
        d = f"{r['fcstDate'][:4]}-{r['fcstDate'][4:6]}-{r['fcstDate'][6:]}"; h = int(r['fcstTime'][:2])
        by.setdefault(d, {}).setdefault(h, {})[r['category']] = r['fcstValue']
    days = []
    for d, hrs in sorted(by.items()):
        day = [hrs[h] for h in sorted(hrs) if 9 <= h <= 21]   # 공원에 있을 낮 시간
        if len(day) < 13: continue          # 9~21시가 다 들어 있는 날만(발표 범위 끝 날은 일부 시각만 있어 최저·최고가 틀림)
        tmp = [float(x['TMP']) for x in hrs.values() if x.get('TMP')]
        tmn = next((float(x['TMN']) for x in hrs.values() if x.get('TMN')), min(tmp) if tmp else None)
        tmx = next((float(x['TMX']) for x in hrs.values() if x.get('TMX')), max(tmp) if tmp else None)
        pty = [x.get('PTY', '0') for x in day if x.get('PTY', '0') != '0']
        sky = [x.get('SKY') for x in day if x.get('SKY')]
        main = SKY.get(max(set(sky), key=sky.count) if sky else '', '')       # 낮(9~21시) 하늘 상태 중 가장 많은 것
        rain = PTY.get(max(set(pty), key=pty.count)) if pty else None           # 비·눈이 오는 시각이 있으면 그 종류
        pop = max([int(x.get('POP', 0) or 0) for x in day] or [0])
        rain_h = sorted(h for h in hrs if 9 <= h <= 21 and hrs[h].get('PTY', '0') != '0')
        days.append(dict(d=d, sky=main, rain=rain, tmn=tmn, tmx=tmx, pop=pop, rainH=rain_h, hours=len(day)))
    return dict(nx=nx, ny=ny, base=f'{bd[:4]}-{bd[4:6]}-{bd[6:]} {bt[:2]}:00', days=days,
                src=f"기상청 단기예보 조회서비스(data.go.kr 15084084) 격자 {nx},{ny}", grid_src=SITE['park']['src']), (days[-1]['d'] if days else None)


# ---------- 수집 ----------
def fetch(num, key):
    name, url, q0, _ = ENDPOINTS[num]
    url = os.environ.get(f'FETCH_URL_{num}', url)
    st = dict(name=name, attempted=True, http=None, ok=False, error=None, last_try=now())
    if 'TODO' in url: st.update(attempted=False, error='endpoint-not-set'); return st
    try:
        if num == 'weather':
            nx, ny = kma_grid(SITE['park']['lat'], SITE['park']['lon']); bd, bt = kma_base(kst_now())
            ext, body = call(url, key, {'dataType': 'JSON', 'numOfRows': '1000', 'pageNo': '1', 'base_date': bd, 'base_time': bt, 'nx': str(nx), 'ny': str(ny)})
            tot, rows = items_of(body, ext); st['http'] = 200
            data, latest = parse_weather(rows, nx, ny, bd, bt)
        else:
            ext, body = call(url, key, q0); tot, rows = items_of(body, ext); st['http'] = 200
            if num in ALL_PAGES:
                n = int(q0['numOfRows'])
                for p in range(2, (tot + n - 1) // n + 1):
                    time.sleep(PAUSE); e2, b2 = call(url, key, {**q0, 'pageNo': str(p)}); rows += items_of(b2, e2)[1]
            data, latest = {'3037877': parse_perf, '15015212': parse_rental}.get(num, parse_stat)(rows)
            data['total'] = tot
    except Fail as f: st.update(http=f.http, error=f.error); return st
    if not rows: st['error'] = 'no-rows'; return st
    data.update(fetched=now(), rows_got=len(rows))
    OUT.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=OUT, suffix='.tmp')
    with os.fdopen(fd, 'w', encoding='utf-8') as f: f.write(json.dumps(data, ensure_ascii=False, indent=0))
    for old in OUT.glob(f'{num}.*'):
        if old.suffix not in ('.json', '.tmp'): old.unlink()          # 예전 원본(xml) 정리
    os.replace(tmp, OUT / f'{num}.json')           # 검증·파싱을 통과한 뒤에만 last-good 교체
    # usable: 공연정보는 오늘(한국 시간) 이후 날짜 행 수, 기상청은 하루 전체가 있는 날 수, 통계는 숫자 칸 수
    usable = sum(r['date'] >= kst_now().date().isoformat() for r in data['rows']) if num == '3037877' else len(data['days']) if num == 'weather' else len(data.get('values', [])) if 'values' in data else 0
    st.update(ok=True, last_ok=st['last_try'], rows=len(rows), total=data.get('total', len(rows)), latest=latest, usable=usable); return st


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    sp = OUT / 'status.json'
    try: prev = json.loads(sp.read_text(encoding='utf-8'))
    except Exception: prev = {}
    cur, lines = {}, []
    nkeys = 0
    for i, (num, (name, _, _, _)) in enumerate(ENDPOINTS.items()):
        key, src = key_for(num); nkeys += bool(key)
        if not key: st = dict(name=name, attempted=False, ok=False, error='no-key', last_try=now())
        else:
            if i: time.sleep(PAUSE)
            try: st = fetch(num, key)
            except Exception as e: st = dict(name=name, attempted=True, ok=False, error='internal ' + type(e).__name__, last_try=now())
        if not st.get('ok') and prev.get(num, {}).get('last_ok'):
            for k in ('last_ok', 'latest', 'usable', 'total'):
                if k in prev[num]: st[k] = prev[num][k]
            st['file_kept'] = True
        if src: st['key_env'] = src    # 어느 환경변수 이름을 썼는지만(값 아님)
        cur[num] = st
        tag = 'ok' if st.get('ok') else ('skip' if not st.get('attempted') else 'FAIL')
        lines.append(f"{tag} {num} {name}: key={src or '-'} http={st.get('http')} error={st.get('error')} rows={st.get('rows')} latest={st.get('latest')} usable={st.get('usable')} last_ok={st.get('last_ok')}")
    sp.write_text(json.dumps(cur, ensure_ascii=False, indent=1), encoding='utf-8')
    print('\n'.join(lines))
    if not nkeys: print('data.go.kr 키 없음 -> 수집 건너뜀, 고정 입력으로 빌드')
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as f: f.write('### API 수집 결과\n```\n' + '\n'.join(lines) + '\n```\n')
    return 0


if __name__ == '__main__': sys.exit(main())
