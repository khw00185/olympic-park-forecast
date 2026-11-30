"""올림픽공원역(5호선 2556·9호선 4136)·몽촌토성역(8호선 2814) 막차 시각 → public/data/lasttrain.json.
서울 열린데이터광장 '서울교통공사 역별 막차 시간표'(SearchLastTrainTimeByIDService). SEOUL_KEY 필요(없으면 건너뜀).
역·요일(1 평일, 2 토요일, 3 휴일)·방향(1 상행/내선, 2 하행/외선)마다 1건, 사이 2초. 방면(종착역)마다 가장 늦은 열차만 남긴다."""
import json, os, pathlib, sys, time, urllib.request, collections

OUT = pathlib.Path(__file__).resolve().parents[2] / 'public' / 'data' / 'lasttrain.json'
ST = [('2556', '올림픽공원', '5호선'), ('4136', '올림픽공원', '9호선'), ('2814', '몽촌토성', '8호선')]


def main():
    key = os.environ.get('SEOUL_KEY', '').strip()
    if not key:
        print('lasttrain: SEOUL_KEY 없음, 건너뜀'); return
    out = []; work = ''
    for cd, nm, line in ST:
        for wk in '123':
            for io in '12':
                u = f'http://openapi.seoul.go.kr:8088/{key}/json/SearchLastTrainTimeByIDService/1/200/{cd}/{wk}/{io}/'
                try:
                    d = json.loads(urllib.request.urlopen(u, timeout=40).read().decode('utf-8'))
                    rows = d['SearchLastTrainTimeByIDService']['row']
                except Exception as e:
                    print('lasttrain', cd, wk, io, 'FAIL', type(e).__name__); time.sleep(2); continue
                best = collections.defaultdict(str)
                for r in rows:
                    best[r['SUBWAYENAME']] = max(best[r['SUBWAYENAME']], r['LEFTTIME'][:5])
                    work = max(work, (r.get('WORK_DTTM') or '')[:10])
                for dest, t in sorted(best.items(), key=lambda x: x[1]):
                    out.append({'st': nm, 'line': line, 'wk': int(wk), 'dir': int(io), 'dest': dest, 't': t})
                time.sleep(2)
    if len(out) < 6:
        print('lasttrain: 결과가 적어 이전 파일 유지', len(out)); return
    OUT.write_text(json.dumps({'source': '서울 열린데이터광장 서울교통공사 역별 막차 시간표', 'asOf': work, 'rows': out}, ensure_ascii=False, indent=0), encoding='utf-8', newline='')
    print('lasttrain:', len(out), '줄')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
