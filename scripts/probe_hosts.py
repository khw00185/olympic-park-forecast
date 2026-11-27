"""러너(해외 IP)에서 data.go.kr·서울 열린데이터가 막히는지 보려고 호스트별 HTTP 상태만 기록한다(키 사용 안 함, 항상 종료코드 0)."""
import os, urllib.request, urllib.error
HOSTS = ['https://www.data.go.kr/', 'https://apis.data.go.kr/', 'https://data.seoul.go.kr/', 'http://openapi.seoul.go.kr:8088/', 'https://www.ksponco.or.kr/']
out = []
for h in HOSTS:
    try:
        r = urllib.request.urlopen(urllib.request.Request(h, headers={'User-Agent': 'ollpark-probe'}), timeout=20); s = str(r.status)
    except urllib.error.HTTPError as e: s = f'HTTP {e.code}'
    except Exception as e: s = type(e).__name__
    out.append(f'{h} -> {s}'); print(out[-1])
if os.environ.get('GITHUB_STEP_SUMMARY'):
    with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as f: f.write('### 호스트 접속 점검(러너)\n```\n' + '\n'.join(out) + '\n```\n')
