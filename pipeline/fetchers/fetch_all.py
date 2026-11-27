"""data.go.kr 오픈API 수집기(자리표). 키는 환경변수 DATA_GO_KR_KEY 로만 읽는다(인자·파일·로그에 쓰지 않음).
실패해도 빌드를 막지 않는다(종료코드 0):
 - 임시 파일에 받고, HTTP 200 + 형식(JSON/XML) 검증 + API 오류 응답 아님 일 때만 pipeline/last_good/<번호>.json|xml 을 교체한다.
 - 하나라도 실패하면 이전 파일을 그대로 두고 pipeline/last_good/status.json 에 상태(http, 오류 종류, last_ok)를 기록한다.
 - 키가 없으면 'skipped'(실패 아님)로 기록하고 고정 입력으로 빌드한다.
요청변수·응답 필드는 활용신청 후에야 확인되므로 ENDPOINTS 의 주소는 신청 뒤 포털 '요청 주소'로 교체해야 한다.
시험용: 환경변수 FETCH_URL_<번호> 로 주소를, LAST_GOOD_DIR 로 저장 폴더를 덮어쓸 수 있다."""
import os, sys, json, pathlib, tempfile, datetime as dt, urllib.parse, urllib.request, urllib.error
import xml.etree.ElementTree as ET
OUT = pathlib.Path(os.environ.get('LAST_GOOD_DIR') or pathlib.Path(__file__).resolve().parent.parent / 'last_good')
ENDPOINTS = {   # 번호: (이름, 요청 주소 - TODO: 활용신청 후 확인, 추가 쿼리)
    '3037877': ('공연정보', 'https://apis.data.go.kr/TODO-3037877', {}),
    '3074924': ('입장객', 'https://apis.data.go.kr/TODO-3074924', {}),
    '15168686': ('실시간 주차', 'https://apis.data.go.kr/TODO-15168686', {}),
    '15015212': ('대관', 'https://apis.data.go.kr/TODO-15015212', {}),
}
now = lambda: dt.datetime.now(dt.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')


def validate(body):
    """(확장자, 오류 또는 None). 200 이어도 data.go.kr 은 오류를 본문으로 돌려주는 경우가 있어 확인한다."""
    if not body.strip(): return None, 'empty'
    try:
        j = json.loads(body.decode('utf-8'))
        hdr = j.get('response', {}).get('header', {}) if isinstance(j, dict) else {}
        rc = hdr.get('resultCode')
        if rc not in (None, '00', '0', 'INFO-000'): return 'json', f'api-error {rc}'
        if 'SERVICE_KEY_IS_NOT_REGISTERED' in body.decode('utf-8'): return 'json', 'api-error service-key'
        return 'json', None
    except ValueError: pass
    try: root = ET.fromstring(body)
    except ET.ParseError: return None, 'parse-error'
    reason = root.findtext('.//returnReasonCode')
    if root.tag == 'OpenAPI_ServiceResponse' or reason not in (None, '00'): return 'xml', 'api-error ' + (reason or root.tag)
    rc = root.findtext('.//resultCode')
    if rc not in (None, '00'): return 'xml', f'api-error {rc}'
    return 'xml', None


def fetch(num, key):
    name, url, extra = ENDPOINTS[num]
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
    key = os.environ.get('DATA_GO_KR_KEY', '').strip()
    OUT.mkdir(parents=True, exist_ok=True)
    sp = OUT / 'status.json'
    try: prev = json.loads(sp.read_text(encoding='utf-8'))
    except Exception: prev = {}
    cur, lines = {}, []
    for num, (name, _, _) in ENDPOINTS.items():
        if not key: st = dict(name=name, attempted=False, ok=False, error='no-key', last_try=now())
        else:
            try: st = fetch(num, key)
            except Exception as e: st = dict(name=name, attempted=True, ok=False, error='internal ' + type(e).__name__, last_try=now())
        if not st.get('ok') and prev.get(num, {}).get('last_ok'): st['last_ok'] = prev[num]['last_ok']; st['file_kept'] = True
        cur[num] = st
        tag = 'ok' if st.get('ok') else ('skip' if not st.get('attempted') else 'FAIL')
        lines.append(f"{tag} {num} {name}: http={st.get('http')} error={st.get('error')} last_ok={st.get('last_ok')}")
    sp.write_text(json.dumps(cur, ensure_ascii=False, indent=1), encoding='utf-8')
    print('\n'.join(lines))
    if not key: print('DATA_GO_KR_KEY 없음 -> 수집 건너뜀, 고정 입력으로 빌드')
    if os.environ.get('GITHUB_STEP_SUMMARY'):
        with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as f: f.write('### API 수집 결과\n```\n' + '\n'.join(lines) + '\n```\n')
    return 0


if __name__ == '__main__': sys.exit(main())
