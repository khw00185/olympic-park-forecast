"""과거 같은 날 강수 → data/hub/static/rain.json (야외 공연장 대관 날짜 고르기용).
1순위: 기상청 종관기상관측(ASOS) 일자료(공공데이터포털 15059093, 서울 108 지점). DATA_GO_KR_KEY 가 있고 활용신청이 돼 있을 때.
2순위: Open-Meteo 과거 날씨(키 없음, ERA5 재분석, 올림픽공원 좌표). 기상청 키가 안 되면 이걸로.
최근 10년. 날짜(MM-DD)마다 '그날 ±3일(7일) 가운데 하루 강수 1mm 이상이던 날 비율'과 '바로 그 날짜에 비 온 해 수'."""
import json, os, pathlib, time, urllib.request, urllib.parse, collections, datetime as dt

OUT = pathlib.Path(__file__).resolve().parents[2] / 'data' / 'hub' / 'static' / 'rain.json'
Y1 = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)).year - 1
Y0 = Y1 - 9


def get(url):
    req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 (compatible; olympicpark-hub/1.0)'})
    with urllib.request.urlopen(req, timeout=60) as r:
        return json.loads(r.read().decode('utf-8'))


def kma(key):
    days = {}
    for y in range(Y0, Y1 + 1):
        q = urllib.parse.urlencode({'serviceKey': key, 'numOfRows': 400, 'pageNo': 1, 'dataType': 'JSON', 'dataCd': 'ASOS', 'dateCd': 'DAY', 'startDt': f'{y}0101', 'endDt': f'{y}1231', 'stnIds': '108'})
        d = get('http://apis.data.go.kr/1360000/AsosDalyInfoService/getWthrDataList?' + q)
        items = d['response']['body']['items']['item']
        for it in items:
            days[it['tm']] = float(it.get('sumRn') or 0)
        time.sleep(3)
    assert len(days) > 3500
    return days, f'기상청 종관기상관측(ASOS) 일자료, 서울(108) {Y0}~{Y1}'


def openmeteo():
    d = get(f'https://archive-api.open-meteo.com/v1/archive?latitude=37.52&longitude=127.12&start_date={Y0}-01-01&end_date={Y1}-12-31&daily=precipitation_sum&timezone=Asia%2FSeoul')
    days = {t: (v or 0) for t, v in zip(d['daily']['time'], d['daily']['precipitation_sum'])}
    assert len(days) > 3500
    return days, f'Open-Meteo 과거 날씨(ERA5 재분석), 올림픽공원 좌표 {Y0}~{Y1}'


def main():
    days = src = None
    key = os.environ.get('DATA_GO_KR_KEY', '').strip()
    if key:
        try:
            days, src = kma(key)
        except Exception as e:
            print('rain: 기상청 실패', type(e).__name__)
    if days is None:
        try:
            days, src = openmeteo()
        except Exception as e:
            print('rain: Open-Meteo 실패', type(e).__name__, '→ 이전 파일 유지'); return
    win = collections.defaultdict(lambda: [0, 0]); same = collections.defaultdict(lambda: [0, 0])
    for iso, mm in days.items():
        d = dt.date.fromisoformat(iso); wet = mm >= 1
        same[iso[5:]][0] += wet; same[iso[5:]][1] += 1
        for k in range(-3, 4):
            t = (d + dt.timedelta(k)).isoformat()[5:]
            win[t][0] += wet; win[t][1] += 1
    out = {'source': src, 'years': [Y0, Y1], 'wetMm': 1, 'days': {k: [win[k][0], win[k][1], same[k][0], same[k][1]] for k in sorted(win)}}
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8', newline='')
    print('rain:', src, len(out['days']), '일', '7-20', out['days']['07-20'], '10-10', out['days']['10-10'])


if __name__ == '__main__':
    main()
