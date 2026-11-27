# 개발자 로컬 전용: 원본 덤프(data/raw, 저장소에 없음)에서 파이프라인이 쓰는 최소 열·행만 pipeline/inputs/ 로 추려 낸다.
# 사용: python -I pipeline/extract_inputs.py <ksponco 작업 폴더>   (공개 저장소 CI 에서는 실행하지 않음)
import csv, glob, json, sys, pathlib, io
SRC = pathlib.Path(sys.argv[1]); OUT = pathlib.Path(__file__).resolve().parent / 'inputs'; OUT.mkdir(exist_ok=True)
def dec(b):
    try: return b.decode('utf-8-sig')
    except UnicodeDecodeError: return b.decode('cp949')
def wr(name, rows, hdr):
    with open(OUT / name, 'w', encoding='utf-8', newline='') as f:
        w = csv.writer(f, lineterminator='\n'); w.writerow(hdr); w.writerows(rows)
# 1) 서울 지하철 월별 승하차(OA-12914): 올림픽공원·몽촌토성·한성백제 역 행만, 파일(월) 순서 유지
rows = []
for fn in sorted(glob.glob(str(SRC / 'data/raw/subway/s20*.csv'))):
    for r in csv.reader(dec(open(fn, 'rb').read()).splitlines()[1:]):
        if len(r) >= 5 and any(k in r[2] for k in ('올림픽공원', '몽촌토성', '한성백제')): rows.append(r[:5])
wr('subway_daily.csv', rows, ['date', 'line', 'station', 'board', 'alight'])
# 2) 서울교통공사 시간대별(2025, 15143845 계열): 올림픽공원·몽촌토성 행만
rr = list(csv.reader(open(SRC / 'data/raw/subway_hourly/seoulmetro_hourly_2025.csv', encoding='cp949', newline='')))
wr('subway_hourly_2025.csv', [r for r in rr[1:] if '올림픽공원' in r[4] or '몽촌토성' in r[4]], rr[0])
# 3) 강좌(수영장 15101610, 스포츠센터 15110953): 기준 달 이전 최신 달 행의 시작월·시간·정원·요일만
for num, name in (('15101610', 'swim'), ('15110953', 'spc')):
    rr = list(csv.reader(open(SRC / f'data/raw/files/{num}.csv', encoding='cp949', errors='replace', newline='')))[1:]
    mons = sorted({r[3] for r in rr}); mon = '2026-09-01' if '2026-09-01' in mons else max(m for m in mons if m <= '2026-09-01')
    wr(f'courses_{num}.csv', [[r[3], r[6], r[7], r[8]] for r in rr if r[3] == mon], ['month', 'time', 'cap', 'weekday'])
# 4) 공지(15090715) 상위 3건, 날씨(Open-Meteo), 공휴일, 주차 근거(frozen), 공연 목록
nr = list(csv.reader(open(SRC / 'data/raw/files/15090715.csv', encoding='cp949', errors='replace', newline='')))
wr('notices_15090715.csv', [[r[2], r[3], r[5]] for r in nr[1:4]], ['title', 'date', 'url'])
wx = json.load(open(SRC / 'data/raw/weather/openmeteo_daily_2024_2026.json', encoding='utf-8'))['daily']
json.dump({k: wx[k] for k in ('time', 'precipitation_sum', 'temperature_2m_max', 'temperature_2m_min')}, open(OUT / 'weather_openmeteo.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
old = json.loads(open(SRC / 'site/data-forecast.js', encoding='utf-8').read()[len('window.OP='):-1])['park']
json.dump({k: old[k] for k in ('hours', 'wd', 'wdN', 'maxOther', 'maxEv')}, open(OUT / 'park_frozen.json', 'w'), separators=(',', ':'))
ev = list(csv.DictReader(open(SRC / 'data/events_2024_2026.csv', encoding='utf-8-sig')))
wr('events_2024_2026.csv', [[r[k] for k in ('date', 'venue', 'start_time', 'run_days', 'evtSeq', 'title')] for r in ev], ['date', 'venue', 'start_time', 'run_days', 'evtSeq', 'title'])
print('ok')
