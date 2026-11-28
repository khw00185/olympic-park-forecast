"""문화데이터광장 659 = data.go.kr 15159093 '2025 올림픽공원 입출차 전체구역' 수집기.

- 키: 환경변수 CULTURE_SERVICE_KEY (GitHub Secret). 없으면 건너뜀(종료코드 0). 키 값은 어디에도 찍지 않는다.
- 주소: https://api.kcisa.kr/openapi/API_CPM_008/request?serviceKey=..&numOfRows=..&pageNo=..
- 조회 조건이 pageNo·numOfRows 뿐(날짜 필터 없음)이라:
  1) 첫 실행: numOfRows 1000/5000/10000 을 차례로 시험해 실제로 그만큼 오는 가장 큰 값을 고른다.
  2) 첫 페이지·가운데·마지막 페이지의 입차 시각으로 행이 시간순(오름/내림)인지 본다.
  3) 시간순이면 2025년 큰 공연장 공연 날마다 그 날짜가 든 페이지를 이분 탐색으로 찾아 그 날 페이지부터 받는다.
     시간순이 아니면 1쪽부터 차례로 받는다.
- 요청 간 3초. 받은 페이지는 바로 캐시(inputs/culture659/page_N.json.gz)해 다시 돌리면 이어받는다.
- 한 번 실행에 요청 상한 MAX_REQ(기본 300, 개발 계정 하루 1,000건).
- 행은 DESCRIPTION 미리보기 형식 "입구:…, 입차시간:…, 출구:…, 출차시간:…" 을 파싱해 [입구, 입차, 출구, 출차] 로만 저장.
"""
import csv, gzip, json, os, re, sys, time, pathlib, datetime as dt, urllib.request, urllib.parse
ROOT = pathlib.Path(__file__).resolve().parent.parent
CACHE = ROOT / 'inputs' / 'culture659'
STATE = CACHE / 'state.json'
URL = 'https://api.kcisa.kr/openapi/API_CPM_008/request'
DESC = re.compile(r'입구\s*:\s*(?P<gi>[^,]*),\s*입차시간\s*:\s*(?P<ti>[\d\- :]+),\s*출구\s*:\s*(?P<go>[^,]*),\s*출차시간\s*:\s*(?P<to>[\d\- :]+)')
MAIN = ('KSPO DOME', '올림픽홀', '핸드볼(티켓링크 라이브 아레나)')
KEY = (os.environ.get('CULTURE_SERVICE_KEY') or '').strip()
def _max_req():
    try: n = int(str(os.environ.get('MAX_REQ') or '300').strip())
    except ValueError: n = 300
    return max(1, min(n, 1000))   # 개발 계정 하루 1,000건을 넘기지 않음


MAX_REQ = _max_req()
GAP = 3.0
_req = 0
_last = 0.0


class Budget(Exception): pass


def call(page, rows):
    """한 페이지를 받아 (items, totalCount). 실패는 예외(메시지에 키 없음)."""
    global _req, _last
    if _req >= MAX_REQ: raise Budget()
    wait = GAP - (time.time() - _last)
    if wait > 0: time.sleep(wait)
    _req += 1; _last = time.time()
    if '%' in KEY: key = urllib.parse.unquote(KEY)
    else: key = KEY
    q = urllib.parse.urlencode({'serviceKey': key, 'numOfRows': rows, 'pageNo': page})
    req = urllib.request.Request(f'{URL}?{q}', headers={'Accept': 'application/json', 'User-Agent': 'ollpark-build'})
    try:
        with urllib.request.urlopen(req, timeout=120) as r: body = r.read().decode('utf-8', 'replace')
    except Exception as e:
        raise RuntimeError(f'HTTP {getattr(e, "code", "")} {type(e).__name__}') from None
    return parse(body)


def parse(body):
    b = body.strip()
    if b.startswith('{'):
        j = json.loads(b)
        resp = j.get('response', j)
        hdr = resp.get('header', {})
        code = str(hdr.get('resultCode', '00'))
        if code not in ('00', '0000', '0'): raise RuntimeError(f'API 오류 {code} {hdr.get("resultMsg", "")}'[:120])
        body_ = resp.get('body', {})
        items = body_.get('items') or []
        if isinstance(items, dict): items = items.get('item') or []
        if isinstance(items, dict): items = [items]
        return items, int(body_.get('totalCount') or 0)
    # XML
    import xml.etree.ElementTree as ET
    root = ET.fromstring(b)
    code = (root.findtext('.//resultCode') or '00').strip()
    if code not in ('00', '0000', '0'): raise RuntimeError(f'API 오류 {code} {(root.findtext(".//resultMsg") or "")[:80]}')
    items = [{c.tag: (c.text or '') for c in it} for it in root.iter('item')]
    return items, int(root.findtext('.//totalCount') or 0)


def compact(items):
    out = []
    for it in items:
        m = DESC.search(it.get('DESCRIPTION') or it.get('description') or '')
        if m: out.append([m['gi'].strip(), m['ti'].strip(), m['go'].strip(), m['to'].strip()])
    return out


def load_state():
    try: return json.loads(STATE.read_text(encoding='utf-8'))
    except (OSError, ValueError): return {}


def save_state(s):
    tmp = STATE.with_suffix('.tmp'); tmp.write_text(json.dumps(s, ensure_ascii=False, indent=1), encoding='utf-8'); tmp.replace(STATE)


def page_path(n): return CACHE / f'page_{n}.json.gz'


def get_page(n, st):
    """캐시에 있으면 캐시, 없으면 받아서 캐시. [[입구, 입차, 출구, 출차], ...]"""
    p = page_path(n)
    if p.exists():
        with gzip.open(p, 'rt', encoding='utf-8') as f: return json.load(f)
    items, total = call(n, st['rows'])
    rows = compact(items)
    if total: st['total'] = total
    tmp = p.with_suffix('.tmp')
    with gzip.open(tmp, 'wt', encoding='utf-8') as f: json.dump(rows, f, ensure_ascii=False, separators=(',', ':'))
    tmp.replace(p)
    st.setdefault('raw_items', {})[str(n)] = len(items)
    save_state(st)
    return rows


def t_of(rows, last=False):
    xs = [r[1] for r in rows if r[1]]
    return (xs[-1] if last else xs[0]) if xs else None


def show_days_2025():
    days = set()
    with open(ROOT / 'inputs' / 'events_2024_2026.csv', encoding='utf-8-sig') as f:
        for d in csv.DictReader(f):
            if d['date'].startswith('2025') and d['venue'] in MAIN: days.add(d['date'])
    return sorted(days)


def main():
    if not KEY:
        print('culture659: CULTURE_SERVICE_KEY 없음 → 건너뜀'); return
    CACHE.mkdir(parents=True, exist_ok=True)
    st = load_state()
    try:
        # 1) 한 번에 받는 양
        if 'rows' not in st:
            best = None
            for n in (1000, 5000, 10000):
                try:
                    items, total = call(1, n)
                    print(f'culture659: numOfRows {n} → {len(items)}행 (총 {total})')
                    if len(items) >= min(n, total or n) * 0.99: best = n; st['total'] = total
                    else: break
                except Budget: raise
                except Exception as e:
                    print(f'culture659: numOfRows {n} 실패 {e}'); break
            if not best: print('culture659: 첫 페이지도 못 받음 → 다음 실행에 다시'); return
            st['rows'] = best; st['pages'] = -(-st['total'] // best); save_state(st)
        P = st['pages']
        # 2) 시간순인지
        if 'order' not in st:
            a, m, z = get_page(1, st), get_page(max(1, P // 2), st), get_page(P, st)
            ts = [t_of(a), t_of(a, True), t_of(m), t_of(m, True), t_of(z), t_of(z, True)]
            inner = all(r == sorted(r) for r in ([x[1] for x in a], [x[1] for x in z])) if a and z else False
            inner_desc = all(r == sorted(r, reverse=True) for r in ([x[1] for x in a], [x[1] for x in z])) if a and z else False
            if None in ts: order = 'unknown'
            elif ts == sorted(ts) and inner: order = 'asc'
            elif ts == sorted(ts, reverse=True) and inner_desc: order = 'desc'
            else: order = 'unknown'
            st['order'] = order; st['probe'] = ts; save_state(st)
            print('culture659: 정렬', order, '첫/가운데/끝 페이지 입차 시각', ts)
        order = st['order']
        # 3) 받기
        if order in ('asc', 'desc'):
            days = show_days_2025()
            done = set(st.get('days_done', []))
            for d in days:
                if d in done: continue
                # 그 날 00:00 ~ 다음 날 06:00(밤 출차 포함)이 든 페이지를 이분 탐색으로 찾아 이어서 받는다.
                key = d + ' 00:00:00'
                end = (dt.date.fromisoformat(d) + dt.timedelta(1)).isoformat() + ' 06:00:00'
                def mn(r): xs = [x[1] for x in r if x[1]]; return min(xs) if xs else None
                def mx(r): xs = [x[1] for x in r if x[1]]; return max(xs) if xs else None
                # asc: 처음으로 max >= key 인 페이지 / desc: 처음으로 min <= end 인 페이지
                hit = (lambda r: (mx(r) or '') >= key) if order == 'asc' else (lambda r: (mn(r) or '9') <= end)
                lo, hi = 1, P
                while lo < hi:
                    mid = (lo + hi) // 2
                    if hit(get_page(mid, st)): hi = mid
                    else: lo = mid + 1
                n = lo
                while n <= P:
                    r = get_page(n, st)
                    if order == 'asc' and (mn(r) or '') > end: break
                    if order == 'desc' and (mx(r) or '9') < key: break
                    n += 1
                done.add(d); st['days_done'] = sorted(done); save_state(st)
                print('culture659:', d, '받음, 요청', _req)
        else:
            n = st.get('next_page', 1)
            while n <= P:
                get_page(n, st); n += 1; st['next_page'] = n; save_state(st)
    except Budget:
        print(f'culture659: 이번 실행 요청 상한 {MAX_REQ}건 도달 → 다음 실행에 이어받음')
    except Exception as e:
        print('culture659: 중단', str(e)[:160])
    finally:
        if st: save_state(st)
        print('culture659: 이번 실행 요청', _req, '캐시 페이지', len(list(CACHE.glob('page_*.json.gz'))))
        report(st)


def report(st):
    """실행 요약: 로그와 GITHUB_STEP_SUMMARY 에 같은 표. 키는 넣지 않는다."""
    days = show_days_2025()
    done = [d for d in st.get('days_done', []) if d in set(days)]
    order = st.get('order', '아직 모름')
    pages = st.get('pages')
    cached = len(list(CACHE.glob('page_*.json.gz')))
    if order not in ('asc', 'desc') and pages:   # 차례로 받는 경우: 받은 페이지 기준
        prog = f"{max(0, st.get('next_page', 1) - 1)}/{pages}쪽 (시간순 아님 → 1쪽부터 차례로)"
    else:
        prog = f'{len(done)}/{len(days)}일'
    lines = [
        ('numOfRows', st.get('rows', '아직 모름')),
        ('총 행 수', st.get('total', '아직 모름')),
        ('총 페이지', pages or '아직 모름'),
        ('시간순', order),
        ('이번 실행 요청', f'{_req} / 상한 {MAX_REQ}'),
        ('캐시 페이지', cached),
        ('2025 큰 공연장 공연 날 받음', prog),
        ('남은 공연 날', len(days) - len(done)),
    ]
    for k, v in lines: print(f'culture659: {k} = {v}')
    out = os.environ.get('GITHUB_STEP_SUMMARY')
    if out:
        try:
            with open(out, 'a', encoding='utf-8') as f:
                f.write('### 659 입출차 수집(15159093)\n\n| 항목 | 값 |\n|---|---|\n')
                for k, v in lines: f.write(f'| {k} | {v} |\n')
                f.write('\n')
        except OSError: pass


if __name__ == '__main__':
    main()
