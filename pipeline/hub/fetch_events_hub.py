"""올림픽공원 공연·행사 월별 공개 목록(ksponco.or.kr 홈페이지, 로그인·키 없음)을 이번 달부터 8달 뒤까지(한국 시간) 받아
data/hub/events/YYYYMM.json 을 교체한다. 실패하거나 0건이면 이전 파일 유지(종료코드 0). 요청 간 3~5초."""
import json, time, random, pathlib, datetime as dt, urllib.request

OUT = pathlib.Path(__file__).resolve().parents[2] / 'data' / 'hub' / 'events'
URL = 'https://www.ksponco.or.kr/olympicpark/eventInfo/eventInfoListAjax.es'


def months():
    t = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)).date().replace(day=1)
    out = []
    for _ in range(9):  # 이번 달부터 8달 뒤까지(대관 날짜 고르기에서 앞으로 잡힌 공연을 봄)
        out.append(t.strftime('%Y%m')); t = (t + dt.timedelta(days=32)).replace(day=1)
    return out


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    for i, ym in enumerate(months()):
        if i:
            time.sleep(random.uniform(3, 5))
        try:
            req = urllib.request.Request(URL, data=json.dumps({'nowYM': ym, 'plcCd': ''}).encode(),
                                         headers={'Content-Type': 'application/json', 'User-Agent': 'Mozilla/5.0 (compatible; olympicpark-hub/1.0)'})
            with urllib.request.urlopen(req, timeout=30) as r:
                data = json.loads(r.read().decode('utf-8'))
            assert isinstance(data, list) and all(isinstance(p, list) for p in data)
            n = sum(len(p) for p in data)
            if n == 0 and (OUT / f'{ym}.json').exists():
                print('events', ym, '0건이라 이전 파일 유지'); continue
            tmp = OUT / f'{ym}.json.tmp'
            tmp.write_text(json.dumps(data, ensure_ascii=False, indent=0), encoding='utf-8', newline='')
            tmp.replace(OUT / f'{ym}.json'); print('events', ym, n, '건')
        except Exception as e:
            print('events', ym, 'FAIL', type(e).__name__)


if __name__ == '__main__':
    main()
