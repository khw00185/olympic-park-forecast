"""올림픽공원 실시간 주차(키 없음, 공사 공개 주소 2곳)를 한 번 읽어 로그에 한 줄 더한다. 실패해도 종료코드 0.
- 화면 페이지 https://www.ksponco.or.kr/online/main/parking.do : '실시간 주차대수(동2문·남2문·북2문): N 대 주차 중 / M대 가능'
- 숫자 주소   https://www.ksponco.or.kr/online/main/parkingorsApi.do?apiKey=PARKING21803504 : [{"parking_sum": N}]
  (apiKey 는 공사 공공데이터 개방 페이지에 공개된 값, 비밀 아님)
응답에 갱신 시각 칸이 없어 읽은 시각(한국 시간)을 함께 적는다. 주차장별 값은 없고 세 주차장 합 하나뿐.
N 이 '주차 중'인지 '빈자리'인지 시간대별로 확인하려고 쌓는다(낮·행사 때 오르면 주차 중).
출력: pipeline/inputs/parking_log/YYYYMM.csv  (kst, api_sum, page_parked, page_capacity, lots). 두 요청 사이 3초."""
import json, re, time, pathlib, datetime as dt, urllib.request, sys
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else pathlib.Path(__file__).resolve().parent.parent / 'inputs' / 'parking_log'
PAGE = 'https://www.ksponco.or.kr/online/main/parking.do'
API = 'https://www.ksponco.or.kr/online/main/parkingorsApi.do?apiKey=PARKING21803504'
RX = re.compile(r'실시간 주차대수\(([^)]*)\)\s*:\s*<strong[^>]*>\s*([\d,]+)\s*대\s*</strong>\s*주차 중\s*/\s*([\d,]+)\s*대')
def get(u):
    req = urllib.request.Request(u, headers={'User-Agent': 'ollpark-build'})
    with urllib.request.urlopen(req, timeout=30) as r: return r.read().decode('utf-8', 'replace')
def main():
    now = dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)
    api = parked = cap = lots = ''
    try: api = int(json.loads(get(API))[0]['parking_sum'])
    except Exception as e: print('parking api FAIL', type(e).__name__)
    time.sleep(3)
    try:
        m = RX.search(get(PAGE))
        if m: lots, parked, cap = m.group(1), int(m.group(2).replace(',', '')), int(m.group(3).replace(',', ''))
        else: print('parking page: 문구 못 찾음')
    except Exception as e: print('parking page FAIL', type(e).__name__)
    if api == '' and parked == '': return
    OUT.mkdir(parents=True, exist_ok=True)
    f = OUT / f'{now:%Y%m}.csv'
    new = not f.exists()
    with f.open('a', encoding='utf-8', newline='') as w:
        if new: w.write('kst,api_sum,page_parked,page_capacity,lots\n')
        w.write(f'{now:%Y-%m-%dT%H:%M},{api},{parked},{cap},{lots}\n')
    print('parking', now.strftime('%H:%M'), api, parked, cap, lots)
if __name__ == '__main__': main()
