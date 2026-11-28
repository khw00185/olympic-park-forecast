"""v5 화면 자료: pipeline/inputs/hourly_v5.json(시간대 사람 수, ../ksponco/v5/hourly_site.py 고정본)과
courses_v5.json(강좌)·lawn_15143220.json(잔디시설, 둘 다 ../ksponco/v5/courses_site.py 고정본)을 public/v5.json 하나로 묶는다.
날짜별 계산(그날 묶음 고르기, 한산·보통·붐빔)은 화면(src/v5/calc.ts)이 data-v2.js 의 예보 날짜·일정으로 한다.
배수는 만들지 않는다(사람 수만)."""
import json, os, pathlib
R = pathlib.Path(__file__).resolve().parent
IN = R / 'inputs'
out = {'hourly': json.loads((IN / 'hourly_v5.json').read_text(encoding='utf-8')),
       'courses': json.loads((IN / 'courses_v5.json').read_text(encoding='utf-8')),
       'lawn': json.loads((IN / 'lawn_15143220.json').read_text(encoding='utf-8'))}
# 9호선(OA-12252 월별 시간대 합계, fetchers/fetch_seoul9.py 가 키 있을 때 받음): 시간마다 9호선/5호선 비율.
# 일별 자료가 아니라 돔 공연 날만 따로 못 나누므로, 화면은 5호선 가운데값에 (1+비율)을 곱한 추정으로 더한다. 파일이 없으면 r9 없음(5호선만).
S9 = IN / 'seoul_hourly_op'
rows9 = [r for f in sorted(S9.glob('*.json')) for r in json.loads(f.read_text(encoding='utf-8'))] if S9.exists() else []
mm = sorted({r['mm'] for r in rows9 if r['line'] == '9'} & {r['mm'] for r in rows9 if r['line'] == '5'})
if mm:
    hrs = out['hourly']['hours']
    def tot(line, k, h): return sum(r[k][h] for r in rows9 if r['line'] == line and r['mm'] in mm)
    out['hourly']['r9'] = dict(on=[round(tot('9', 'on', h) / max(1, tot('5', 'on', h)), 3) for h in hrs], off=[round(tot('9', 'off', h) / max(1, tot('5', 'off', h)), 3) for h in hrs],
                               months=len(mm), first=mm[0], last=mm[-1], src='서울 열린데이터 지하철 호선별 역별 시간대별 승하차(OA-12252) 올림픽공원역 9호선/5호선 월 합계 비율')
    print('r9', out['hourly']['r9'])
# 기상청 단기예보(fetchers/fetch_all.py -> last_good/weather.json): 올림픽공원 격자 날별 하늘·기온·강수확률. 없으면 칸을 안 보임.
WX = R / 'last_good' / 'weather.json'
if WX.exists():
    w = json.loads(WX.read_text(encoding='utf-8'))
    out['weather'] = {k: w[k] for k in ('nx', 'ny', 'base', 'days', 'src', 'grid_src')}
    print('weather', w['base'], [d['d'] for d in w['days']])
# 공연정보 API(last_good/3037877.json season): 공연이 몰리는 요일·달 기준선(매 빌드 때 API 행에서 다시 센 것)
PF = R / 'last_good' / '3037877.json'
if PF.exists():
    sea = json.loads(PF.read_text(encoding='utf-8')).get('season')
    if sea and sea.get('nWd'): out['perfSeason'] = sea; print('perfSeason', sea['y0'], sea['y1'], sea['nWd'], sea['wd'])
# 공사 연차보고서(inputs/annual_report.json, 웹진 쪽에서 옮겨 적은 월별 입장객·시설별 월회원): 표의 합계와 맞을 때만 싣는다(옮겨 적기 오류 방지).
AR = IN / 'annual_report.json'
if AR.exists():
    a = json.loads(AR.read_text(encoding='utf-8')); v, m = a['visitors'], a['members']
    ok = sum(v['months']) == v['total'] and all(sum(m['byFacility'][k]) == t for k, t in m['totals'].items())         and [sum(x[i] for x in m['byFacility'].values()) for i in range(12)] == m['subtotal']
    if ok: out['annual'] = a; print('annual', a['year'], v['total'])
    else: print('annual_report.json 합계 불일치 -> 싣지 않음')
dst = R.parent / 'public' / 'v5.json'
tmp = dst.with_name(dst.name + '.tmp')
tmp.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8', newline='')
os.replace(tmp, dst)
print('v5.json', dst.stat().st_size)
