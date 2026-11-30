"""공사 2025 입출차 전체구역(공공데이터포털 15159093 = 문화데이터광장 API_CPM_008, 약 241만 줄)을 전부 받아
data/hub/raw/parking_2025.csv.gz 로 둔다(줄: 입차시각, 출차시각, 출구 문). CULTURE_SERVICE_KEY 필요.
조회조건이 pageNo·numOfRows 뿐이라 쪽을 차례로 넘긴다(1000줄씩, 쪽 사이 0.6초). 중간에 끊기면 받은 데까지 저장.
  python -I pipeline/hub/fetch_parking_all.py [최대쪽수]"""
import gzip, html, os, pathlib, re, sys, time, urllib.request, urllib.parse

RAW = pathlib.Path(__file__).resolve().parents[2] / 'data' / 'hub' / 'raw'
URL = 'https://api.kcisa.kr/openapi/API_CPM_008/request'
T = r'(\d{4}-\d\d-\d\d \d\d:\d\d(?::\d\d)?)'
PAT = re.compile(r'입차시간\s*:\s*' + T + r'\s*,\s*출구\s*:\s*([^,"<]*?)\s*,\s*출차시간\s*:\s*' + T)


def main():
    key = os.environ.get('CULTURE_SERVICE_KEY', '').strip()
    if not key:
        print('parking_all: CULTURE_SERVICE_KEY 없음, 건너뜀'); return
    maxp = int(sys.argv[1]) if len(sys.argv) > 1 else 4000
    RAW.mkdir(parents=True, exist_ok=True)
    n = 0; fails = 0; total = None
    tmp = RAW / 'parking_2025.csv.gz.tmp'
    with gzip.open(tmp, 'wt', encoding='utf-8', newline='') as out:
        for page in range(1, maxp + 1):
            u = URL + '?' + urllib.parse.urlencode(dict(serviceKey=key, numOfRows=1000, pageNo=page))
            try:
                req = urllib.request.Request(u, headers={'Accept': 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; olympicpark-hub/1.0)'})
                body = html.unescape(urllib.request.urlopen(req, timeout=90).read().decode('utf-8', 'replace'))
            except Exception as e:
                fails += 1; print('page', page, 'FAIL', type(e).__name__)
                if fails >= 5:
                    break
                time.sleep(10); continue
            if page == 1:
                m = re.search(r'totalCount\D{0,4}(\d+)', body); total = int(m.group(1)) if m else None
                print('totalCount', total, body[:300].replace(key, '***'))
            rows = PAT.findall(body)
            if not rows:
                print('page', page, '0줄 → 끝'); break
            for a, g, b in rows:
                out.write(f'{a},{b},{g.split("출구")[0].strip()}\n')
            n += len(rows)
            if page % 100 == 0:
                print('page', page, n, flush=True)
            if total and n >= total:
                break
            time.sleep(0.6)
    if n > 100000:
        tmp.replace(RAW / 'parking_2025.csv.gz'); print('parking_all: 저장', n, '줄')
    else:
        print('parking_all: 줄 수가 적어 저장하지 않음', n)


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
