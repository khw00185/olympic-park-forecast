"""대관 날짜 고르기 자료(public/data/rent.json) 만들기. 전부 이미 받은 자료를 모으기만 한다.

- events: 오늘 이후 올림픽공원 공연장 공연(공사 홈페이지 월별 공개 목록, data/hub/events)
- kopis: 같은 기간 잠실·고척 등 큰 공연장 대중음악 공연(data/hub/kopis.json, KOPIS 키가 있을 때만)
- parkMonth: 달마다 올림픽공원 주차 대수(공공데이터포털 15131671 월별주차현황, 있는 해 평균)와 12달 가운데 순위
- park: 지난 KSPO DOME 저녁 공연 밤의 출차 몰림 실측 요약(public/data/exit.json = 15138735·15159093)
- subway: 올림픽공원역(5호선)·몽촌토성역(8호선) 시간대별 승차, DOME 저녁 공연 날/그 밖의 날(data/hub/static/subway.json)
- rain: 최근 10년 같은 날짜 앞뒤 일주일의 비 온 날 비율(data/hub/static/rain.json)
"""
import csv, json, pathlib, statistics as st, datetime as dt, collections, sys
sys.path.insert(0, str(pathlib.Path(__file__).parent))
from build_exit import load_events, VENUES

ROOT = pathlib.Path(__file__).resolve().parents[2]
HUB = ROOT / 'data' / 'hub'
OUT = ROOT / 'public' / 'data' / 'rent.json'
NAME = {'dome': 'KSPO DOME', 'handball': '핸드볼경기장', 'hall': '올림픽홀', 'lawn': '88잔디마당', 'art': '우리금융아트홀', 'muse': '뮤즈라이브'}


def read(p):
    try:
        return json.loads(p.read_text(encoding='utf-8'))
    except Exception:
        return None


def main():
    today = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)).date().isoformat()
    ev = load_events()
    events = [{'d': d, 'v': e['v'], 't': e['title'], 's': e['start']} for d in sorted(ev) if d >= today for e in ev[d]]
    last = max([d for d in ev] or [today])

    pm = None
    f = HUB / 'raw' / '15131671.csv'
    if f.exists():
        by = collections.defaultdict(list); years = set()
        with open(f, encoding='cp949', newline='') as fh:
            r = csv.reader(fh); next(r)
            for y, m, place, n in r:
                if place.strip() == '올림픽공원':
                    by[int(m.replace('월', ''))].append(int(n)); years.add(int(y))
        avg = {m: round(st.mean(v)) for m, v in by.items()}
        rank = {m: i + 1 for i, (m, _) in enumerate(sorted(avg.items(), key=lambda x: -x[1]))}
        pm = {'years': [min(years), max(years)], 'avg': [avg.get(m) for m in range(1, 13)], 'rank': [rank.get(m) for m in range(1, 13)]}
    else:
        old = read(OUT)
        pm = old.get('parkMonth') if old else None

    ex = read(ROOT / 'public' / 'data' / 'exit.json'); park = None
    if ex and ex.get('nights'):
        ns = ex['nights']; sg = [n for n in ns if n['surge']]
        park = {
            'nights': len(ns), 'from': ns[0]['date'], 'to': ns[-1]['date'], 'cap': ex['cap'], 'quietPeak': ex['quietPeak'], 'bin': ex['bin'],
            'peak': [min(n['peak'] for n in ns), st.median([n['peak'] for n in ns]), max(n['peak'] for n in ns)],
            'surgeMin': [min(n['surge'][1] - n['surge'][0] for n in sg), max(n['surge'][1] - n['surge'][0] for n in sg)] if sg else None,
            'surgeNights': len(sg), 'fullNights': sum(1 for n in ns if n['full'] >= 10), 'fullMax': max(n['full'] for n in ns),
            'sources': ex['sources'],
        }

    out = {
        'built': today, 'names': NAME, 'events': events, 'eventsTo': last,
        'kopis': read(HUB / 'kopis.json'), 'parkMonth': pm, 'park': park,
        'subway': read(HUB / 'static' / 'subway.json'), 'rain': read(HUB / 'static' / 'rain.json'),
    }
    OUT.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8', newline='')
    print('rent: 앞으로 공연', len(events), '건(~%s)' % last, 'kopis', len(out['kopis']['items']) if out['kopis'] else None, 'parkMonth', pm and pm['years'], 'park', park and park['nights'])


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
