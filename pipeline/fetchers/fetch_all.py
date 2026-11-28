"""data.go.kr 오픈API 수집기(자리표). 키는 환경변수로만 읽는다(인자·파일·로그에 쓰지 않음).
키: API마다 전용 환경변수(ENDPOINTS 의 넷째 칸, 예 DATA_GO_KR_KEY_PERFORMANCE)를 먼저 읽고, 없으면 공통 DATA_GO_KR_KEY.
'%'가 든 Encoding 키를 넣어도 먼저 unquote 해 Decoding 키로 바꿔 쓴다(요청 때 한 번만 인코딩됨).
실패해도 빌드를 막지 않는다(종료코드 0):
 - 임시 파일에 받고, HTTP 200 + 형식(JSON/XML) 검증 + API 오류 응답 아님 일 때만 pipeline/last_good/<번호>.json|xml 을 교체한다.
 - 하나라도 실패하면 이전 파일을 그대로 두고 pipeline/last_good/status.json 에 상태(http, 오류 종류, last_ok)를 기록한다.
 - 키가 없으면 'skipped'(실패 아님)로 기록하고 고정 입력으로 빌드한다.
요청변수·응답 필드는 활용신청 후에야 확인되므로 ENDPOINTS 의 주소는 신청 뒤 포털 '요청 주소'로 교체해야 한다.
시험용: 환경변수 FETCH_URL_<번호> 로 주소를, LAST_GOOD_DIR 로 저장 폴더를 덮어쓸 수 있다."""
import os, sys, json, pathlib, tempfile, datetime as dt, urllib.parse, urllib.request, urllib.error
import xml.etree.ElementTree as ET
OUT = pathlib.Path(os.environ.get('LAST_GOOD_DIR') or pathlib.Path(__file__).resolve().parent.parent / 'last_good')
# 공사 API 3개는 data.go.kr 에서 '외부 연계(LINK)'라 실제 주소는 문화공공데이터광장 api.kcisa.kr (data.go.kr selectApiLinkUrl 로 확인, 2026-11-28)
ENDPOINTS = {   # 번호: (이름, 요청 주소 - TODO: 활용신청 후 확인, 추가 쿼리, 전용 키 환경변수)
    '3037877': ('공연정보', 'https://api.kcisa.kr/openapi/service/rest/meta/KSCperf', {'numOfRows': '100', 'pageNo': '1'}, 'DATA_GO_KR_KEY_PERFORMANCE'),
    '3074924': ('입장객', 'https://api.kcisa.kr/openapi/service/rest/meta12/getKSCD0801', {'numOfRows': '100', 'pageNo': '1'}, 'DATA_GO_KR_KEY_VISITORS'),
    '15168686': ('실시간 주차', 'https://apis.data.go.kr/TODO-15168686', {}, None),   # 키 없는 공사 주소로 대신 수집(fetch_parking.py)
    '15015212': ('대관', 'https://api.kcisa.kr/openapi/service/rest/meta12/getKSCD0803', {'numOfRows': '100', 'pageNo': '1'}, 'DATA_GO_KR_KEY_RENTAL'),
    '15059122': ('스포츠센터 월회원 이용현황', 'https://api.kcisa.kr/openapi/service/rest/meta12/getKSCD0802', {'numOfRows': '100', 'pageNo': '1'}, 'DATA_GO_KR_KEY_MEMBERS'),
    'weather': ('기상청 단기예보', 'https://apis.data.go.kr/TODO-weather', {}, 'DATA_GO_KR_KEY_WEATHER'),
}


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


def validate(body):
    """(확장자, 오류 또는 None). 200 이어도 data.go.kr 은 오류를 본문으로 돌려주는 경우가 있어 확인한다."""
    if not body.strip(): return None, 'empty'
    try:
        j = json.loads(body.decode('utf-8'))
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


def fetch(num, key):
    name, url, extra, _ = ENDPOINTS[num]
    url = os.environ.get(f'FETCH_URL_{num}', url)
    st = dict(name=name, attempted=True, http=None, ok=False, error=None, last_try=now())
    if 'TODO' in url: st.update(attempted=False, error='endpoint-not-set'); return st
    q = urllib.parse.urlencode({'serviceKey': key, 'type': 'json', **extra})
    try:
        with urllib.request.urlopen(url + ('&' if '?' in url else '?') + q, timeout=30) as r:
            st['http'] = r.status; body = r.read()
    except urllib.error.HTTPError as e: st.update(http=e.code, error='http-error'); return st
    except Exception as e: st.update(error=type(e).__name__); return st     # 키가 메시지에 섞이지 않게 예외 종류만
    if st['http'] != 200: st['error'] = 'http-not-200'; return st
    ext, err = validate(body)
    if err: st['error'] = err; return st
    OUT.mkdir(parents=True, exist_ok=True)
    fd, tmp = tempfile.mkstemp(dir=OUT, suffix='.tmp')
    with os.fdopen(fd, 'wb') as f: f.write(body)
    for old in OUT.glob(f'{num}.*'):
        if old.suffix != '.' + ext: old.unlink()
    os.replace(tmp, OUT / f'{num}.{ext}')           # 검증을 통과한 뒤에만 last-good 교체
    st.update(ok=True, last_ok=st['last_try'], bytes=len(body)); return st


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    sp = OUT / 'status.json'
    try: prev = json.loads(sp.read_text(encoding='utf-8'))
    except Exception: prev = {}
    cur, lines = {}, []
    nkeys = 0
    for num, (name, _, _, _) in ENDPOINTS.items():
        key, src = key_for(num); nkeys += bool(key)
        if not key: st = dict(name=name, attempted=False, ok=False, error='no-key', last_try=now())
        else:
            try: st = fetch(num, key)
            except Exception as e: st = dict(name=name, attempted=True, ok=False, error='internal ' + type(e).__name__, last_try=now())
        if not st.get('ok') and prev.get(num, {}).get('last_ok'): st['last_ok'] = prev[num]['last_ok']; st['file_kept'] = True
        if src: st['key_env'] = src    # 어느 환경변수 이름을 썼는지만(값 아님)
        cur[num] = st
        tag = 'ok' if st.get('ok') else ('skip' if not st.get('attempted') else 'FAIL')
        lines.append(f"{tag} {num} {name}: key={src or '-'} http={st.get('http')} error={st.get('error')} last_ok={st.get('last_ok')}")
    sp.write_text(json.dumps(cur, ensure_ascii=False, indent=1), encoding='utf-8')
    print('\n'.join(lines))
    if not nkeys: print('data.go.kr 키 없음 -> 수집 건너뜀, 고정 입력으로 빌드')
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as f: f.write('### API 수집 결과\n```\n' + '\n'.join(lines) + '\n```\n')
    return 0


if __name__ == '__main__': sys.exit(main())
