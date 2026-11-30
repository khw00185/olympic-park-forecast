"""서울교통공사 9호선 2_3단계 역별일별시간대별승하차인원(공공데이터포털 파일 15060424, 인증키 없이 받음, 분기 갱신)
→ data/hub/static/subway.json 에 올림픽공원(9호선, 역번호 4136) 줄을 더한다. 5호선 줄(build_subway_static.py)은 그대로 둔다.
  python -I pipeline/hub/build_subway9_static.py <l9_2024.csv> <l9_2025.csv>
칸: 연번, 날짜, 호선, 역번호, 역명, 구분(승차/하차), 00시-01시 … 23시-24시. 5호선과 같은 기간·같은 묶음(평일/토/일 × DOME 저녁 공연 날/그 밖의 날).
"""
import csv, json, sys, pathlib, collections, datetime as dt
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from build_exit import load_events

OUT = pathlib.Path(__file__).resolve().parents[2] / 'data' / 'hub' / 'static' / 'subway.json'
ST = {'4136': 'olympic9'}


def main():
    cur = json.loads(OUT.read_text(encoding='utf-8'))
    hours = cur['hours']
    ev = load_events()
    acc = collections.defaultdict(lambda: [0] * (len(hours) + 1))
    span = ['9', '0']
    for f in sys.argv[1:]:
        with open(f, encoding='cp949', newline='') as fh:
            r = csv.reader(fh); next(r)
            for row in r:
                if row[3] not in ST or row[5] not in ('승차', '순승차') or not row[1]:  # 9호선 파일은 '순승차'
                    continue
                d = dt.date.fromisoformat(row[1]); es = ev.get(row[1], [])
                dome = any(e['v'] == 'dome' and e['start'] >= '14:00' for e in es)
                wd = 'sat' if d.weekday() == 5 else 'sun' if d.weekday() == 6 else 'wk'
                span = [min(span[0], row[1]), max(span[1], row[1])]
                a = acc[(ST[row[3]], 0, wd, 'dome' if dome else 'nodome')]; a[-1] += 1
                for i, h in enumerate(hours):
                    a[i] += int(row[6 + h].replace(',', '') or 0)  # 6번째 칸 = 00-01시
    for k in [k for k in cur['rows'] if k.startswith('olympic9|')]:
        del cur['rows'][k]
    for (s, m, wd, kind), a in sorted(acc.items()):
        cur['rows'][f'{s}|{m}|{wd}|{kind}'] = {'n': a[-1], 'on': [round(x / a[-1]) for x in a[:-1]]}
    cur['source9'] = {'source': '서울교통공사_9호선 2_3단계 역별일별시간대별승하차인원(공공데이터포털 파일)', 'from': span[0], 'to': span[1]}
    OUT.write_text(json.dumps(cur, ensure_ascii=False, separators=(',', ':')), encoding='utf-8', newline='')
    for k in ('olympic9|0|wk|dome', 'olympic9|0|wk|nodome', 'olympic5|0|wk|dome', 'olympic5|0|wk|nodome'):
        print(k, cur['rows'].get(k))


if __name__ == '__main__':
    main()
