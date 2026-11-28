"""data.go.kr·문화공공데이터광장 서비스키 점검: API마다 한 번씩(사이 2초) 불러 결과코드만 찍는다. 키 값은 절대 찍지 않는다.
키는 pipeline/fetchers/fetch_all.py 의 key_for 와 같은 순서(전용 → DATA_GO_KR_KEY, '%' 있으면 unquote).
찍는 것: API, 쓴 환경변수 이름, HTTP, 결과코드·메시지, 건수, 첫 항목의 필드 이름. 실패해도 종료코드 0."""
import os, re, sys, json, time, datetime as dt, urllib.parse, urllib.request, urllib.error, pathlib
import xml.etree.ElementTree as ET
sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'pipeline' / 'fetchers'))
import fetch_all as F
kst = dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)
base = (kst - dt.timedelta(hours=3)).replace(minute=0)     # 단기예보 발표 02·05·08·11·14·17·20·23시, 3시간 전 가장 가까운 발표
bh = max([h for h in (2, 5, 8, 11, 14, 17, 20, 23) if h <= base.hour] or [23]); bd = base if base.hour >= 2 else base - dt.timedelta(days=1)
WEATHER = ('https://apis.data.go.kr/1360000/VilageFcstInfoService_2.0/getVilageFcst',
           {'dataType': 'JSON', 'numOfRows': '5', 'pageNo': '1', 'base_date': bd.strftime('%Y%m%d'), 'base_time': f'{bh:02d}00', 'nx': '62', 'ny': '126'})  # 송파구 격자
def summarize(body, key):
    t = body.decode('utf-8', 'replace').replace(key, '***') if key and len(key) >= 8 else body.decode('utf-8', 'replace')
    try:
        j = json.loads(t)
        if isinstance(j, dict) and 'OpenAPI_ServiceResponse' in j:
            h = j['OpenAPI_ServiceResponse'].get('cmmMsgHeader', {}); return f"code={h.get('returnReasonCode')} err={h.get('errMsg')} msg={h.get('returnAuthMsg')}"
        if isinstance(j, dict) and 'response' not in j: return 'raw=' + json.dumps(j, ensure_ascii=False)[:160]
        r = j.get('response', j) if isinstance(j, dict) else {}
        h = r.get('header', {}) or {}; b = r.get('body', {}) or {}
        items = (b.get('items') or {}); items = items.get('item', items) if isinstance(items, dict) else items
        first = items[0] if isinstance(items, list) and items else items if isinstance(items, dict) else {}
        return f"code={h.get('resultCode')} msg={h.get('resultMsg')} total={b.get('totalCount')} fields={list(first)[:25] if isinstance(first, dict) else '-'}"
    except ValueError: pass
    try: root = ET.fromstring(t)
    except ET.ParseError: return 'not-json-not-xml: ' + re.sub(r'\s+', ' ', re.sub(r'<[^>]+>', ' ', t))[:160]
    g = lambda k: root.findtext('.//' + k)
    if root.tag == 'OpenAPI_ServiceResponse' or g('returnReasonCode'):
        return f"code={g('returnReasonCode')} msg={g('returnAuthMsg')} err={g('errMsg')}"
    it = root.find('.//item')
    return f"code={g('resultCode')} msg={g('resultMsg')} total={g('totalCount')} fields={[c.tag for c in it][:25] if it is not None else '-'}"
def samples(num, url, extra, key):
    """KEYCHECK_SAMPLES=1: 첫 쪽·마지막 쪽 3행씩 값(필드당 300자)을 찍는다(공개 자료, 키 아님)."""
    def get(page, n):
        q = urllib.parse.urlencode({'serviceKey': key, **extra, 'numOfRows': str(n), 'pageNo': str(page)})
        with urllib.request.urlopen(urllib.request.Request(url + '?' + q, headers={'User-Agent': 'ollpark-keycheck'}), timeout=30) as r:
            t = r.read().decode('utf-8', 'replace')
        root = ET.fromstring(t)
        return int(root.findtext('.//totalCount') or 0), [{c.tag: (c.text or '')[:300] for c in it} for it in root.iter('item')]
    out = []
    try:
        tot, a = get(1, 3); time.sleep(2); _, b = get(max(1, (tot + 2) // 3), 3)
        for tag, rows in (('first', a), ('last', b)):
            for r in rows: out.append(f'  [{num} {tag}] ' + json.dumps({k: v for k, v in r.items() if v}, ensure_ascii=False))
    except Exception as e: out.append(f'  [{num}] sample fail {type(e).__name__}')
    return out
def main():
    rows = [(n, v[0], v[1], v[2]) for n, v in F.ENDPOINTS.items() if n != '15168686'] 
    out = []
    for i, (num, name, url, extra) in enumerate(rows):
        if num == 'weather': url, extra = WEATHER
        key, src = F.key_for(num)
        if i: time.sleep(2)
        if not key: out.append(f'{num} {name}: 키 없음'); continue
        if 'TODO' in url: out.append(f'{num} {name}: key={src} 요청 주소 미확인(호출 안 함)'); continue
        q = urllib.parse.urlencode({'serviceKey': key, **extra})
        try:
            with urllib.request.urlopen(urllib.request.Request(url + '?' + q, headers={'User-Agent': 'ollpark-keycheck'}), timeout=30) as r:
                out.append(f'{num} {name}: key={src} http={r.status} {summarize(r.read(), key)}')
            if os.environ.get('KEYCHECK_SAMPLES') and num != 'weather': time.sleep(2); out += samples(num, url, extra, key)
        except urllib.error.HTTPError as e:
            out.append(f'{num} {name}: key={src} http={e.code} {summarize(e.read(), key)}')
        except Exception as e: out.append(f'{num} {name}: key={src} 요청 실패 {type(e).__name__}')
    print('\n'.join(out))
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as f: f.write('### 키 점검\n```\n' + '\n'.join(out) + '\n```\n')
if __name__ == '__main__': main()
