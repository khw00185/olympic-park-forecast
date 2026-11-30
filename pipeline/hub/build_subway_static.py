"""서울교통공사 역별 일별 시간대별 승하차인원(공공데이터포털 파일, 연 1회 공개) → data/hub/static/subway.json
용량이 커서(연 25MB) 저장소에 원본을 두지 않고, 손으로 한 번 돌려 작은 요약만 올린다.
  python -I pipeline/hub/build_subway_static.py <seoulmetro_hourly_2024.csv> <seoulmetro_hourly_2025.csv>
요약: 올림픽공원(5호선)·몽촌토성(8호선) 역의 시간대별 승차 인원을
  (평일/토/일) × (KSPO DOME 저녁 공연 날 / 그 밖의 날) 로 나눈 평균과 날 수(n).
  달별로는 나누지 않는다(1월 토요일 4일처럼 표본이 너무 작아짐). 5호선만 있고 9호선 올림픽공원역은 이 파일에 없다.
"""
import csv, json, sys, pathlib, collections, datetime as dt
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from build_exit import load_events

OUT = pathlib.Path(__file__).resolve().parents[2] / 'data' / 'hub' / 'static' / 'subway.json'
ST = {'2556': 'olympic5', '2814': 'mongchon8'}
HOURS = list(range(6, 24))  # 06-07 … 23-24


def main():
    ev = load_events()
    acc = collections.defaultdict(lambda: [0] * (len(HOURS) + 1))
    span = ['9', '0']
    for f in sys.argv[1:]:
        with open(f, encoding='cp949', newline='') as fh:
            r = csv.reader(fh); next(r)
            for row in r:
                if row[3] not in ST or row[5] != '승차' or not row[1]:
                    continue
                d = dt.date.fromisoformat(row[1]); es = ev.get(row[1], [])
                dome = any(e['v'] == 'dome' and e['start'] >= '14:00' for e in es)
                kind = 'dome' if dome else 'nodome'
                wd = 'sat' if d.weekday() == 5 else 'sun' if d.weekday() == 6 else 'wk'
                span = [min(span[0], row[1]), max(span[1], row[1])]
                for key in ((ST[row[3]], 0, wd, kind),):  # 달로 쪼개면 며칠뿐이라 요일로만 묶는다(0 = 한 해 전체)
                    a = acc[key]; a[-1] += 1
                    for i, h in enumerate(HOURS):
                        a[i] += int(row[7 + h - 6] or 0)  # 7번째 칸 = 06-07시
    out = {'source': '서울교통공사_역별 일별 시간대별 승하차인원(공공데이터포털 파일)', 'from': span[0], 'to': span[1], 'hours': HOURS, 'rows': {}}
    for (s, m, wd, kind), a in sorted(acc.items()):
        out['rows'][f'{s}|{m}|{wd}|{kind}'] = {'n': a[-1], 'on': [round(x / a[-1]) for x in a[:-1]]}
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8', newline='')
    for k in ('olympic5|0|sat|nodome', 'olympic5|0|sat|dome', 'olympic5|0|wk|nodome', 'olympic5|0|wk|dome', 'olympic5|0|sun|dome'):
        print(k, out['rows'].get(k))


if __name__ == '__main__':
    main()
