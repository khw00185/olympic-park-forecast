"""data.go.kr 오픈API 자리표(stub) 수집기. 키는 환경변수 DATA_GO_KR_KEY 로만 읽는다(인자·파일·로그에 쓰지 않음).
키가 없으면 전부 건너뛰고 종료코드 0 -> 빌드는 pipeline/inputs/ 의 고정 파일을 그대로 쓴다.
받은 응답은 pipeline/fetched/<번호>.json (gitignore) 에 저장만 한다. 모델 입력으로 연결하는 어댑터는 아직 없음(INPUTS.md 참고).
요청변수·응답 필드는 활용신청 후에야 확인되므로 ENDPOINTS 의 주소는 신청 뒤 포털 '요청 주소'로 교체해야 한다."""
import os, sys, json, pathlib, urllib.parse, urllib.request
OUT = pathlib.Path(__file__).resolve().parent.parent / 'fetched'
ENDPOINTS = {   # 번호: (이름, 요청 주소 - TODO: 활용신청 후 확인, 추가 쿼리)
    '3037877': ('공연정보', 'https://apis.data.go.kr/TODO-3037877', {}),
    '3074924': ('입장객', 'https://apis.data.go.kr/TODO-3074924', {}),
    '15168686': ('실시간 주차', 'https://apis.data.go.kr/TODO-15168686', {}),
    '15015212': ('대관', 'https://apis.data.go.kr/TODO-15015212', {}),
}
def fetch(num, key):
    name, url, extra = ENDPOINTS[num]
    if 'TODO' in url: return f'[skip] {num} {name}: 요청 주소 미설정(활용신청 후 입력)'
    q = urllib.parse.urlencode({'serviceKey': key, 'type': 'json', **extra})
    try:
        with urllib.request.urlopen(url + '?' + q, timeout=30) as r: body = r.read()
        OUT.mkdir(exist_ok=True); (OUT / f'{num}.json').write_bytes(body)
        return f'[ok] {num} {name}: {len(body)} bytes'
    except Exception as e:   # 키가 메시지에 섞이지 않게 예외 종류만 출력
        return f'[fail] {num} {name}: {type(e).__name__} (고정 입력 사용)'
def main():
    key = os.environ.get('DATA_GO_KR_KEY', '').strip()
    if not key:
        print('DATA_GO_KR_KEY 없음 -> API 수집 건너뜀, 고정 입력으로 빌드'); return 0
    for num in ENDPOINTS: print(fetch(num, key))
    return 0
if __name__ == '__main__': sys.exit(main())
