"""서울 열린데이터 '지하철 호선별 역별 시간대별 승하차 인원'(OA-12252, CardSubwayTime, 월 단위 시간대 합계)에서
올림픽공원역 5호선·9호선 행만 골라 pipeline/inputs/seoul_hourly_op/YYYYMM.json 으로 저장한다.
키는 환경변수 SEOUL_DATA_KEY 로만 읽는다(인자·파일·로그에 쓰지 않음). 키가 없으면 아무것도 안 하고 통과(종료코드 항상 0).
받는 달: inputs/hourly_v5.json 의 years(예 '2024~2025') 전체. 이미 받은 달은 다시 받지 않는다. 요청 간 1초."""
import os, json, time, pathlib, urllib.request
R = pathlib.Path(__file__).resolve().parent.parent; OUT = R / 'inputs' / 'seoul_hourly_op'
def months():
    ys = json.loads((R / 'inputs' / 'hourly_v5.json').read_text(encoding='utf-8'))['years']
    a, b = (int(x) for x in ys.split('~'))
    return [f'{y}{m:02d}' for y in range(a, b + 1) for m in range(1, 13)]
def pick(rows, mm):
    out = []
    for r in rows:
        ln, st = str(r.get('SBWY_ROUT_LN_NM', '')), str(r.get('STTN', ''))
        if '올림픽공원' not in st: continue
        line = '9' if '9호선' in ln else '5' if '5호선' in ln else None
        if not line: continue
        out.append(dict(mm=mm, line=line, ln=ln, st=st, on=[round(float(r.get(f'HR_{h}_GET_ON_NOPE') or 0)) for h in range(24)],
                        off=[round(float(r.get(f'HR_{h}_GET_OFF_NOPE') or 0)) for h in range(24)]))
    return out
def main():
    key = os.environ.get('SEOUL_DATA_KEY', '').strip()
    if not key: print('seoul9 skip: SEOUL_DATA_KEY 없음(5호선만 표시)'); return
    OUT.mkdir(parents=True, exist_ok=True); n = 0
    for mm in months():
        f = OUT / f'{mm}.json'
        if f.exists(): continue
        if n: time.sleep(1)
        n += 1
        try:
            with urllib.request.urlopen(f'http://openapi.seoul.go.kr:8088/{key}/json/CardSubwayTime/1/1000/{mm}/', timeout=30) as r: j = json.loads(r.read().decode('utf-8'))
            body = j.get('CardSubwayTime') or {}
            code = (body.get('RESULT') or j.get('RESULT') or {}).get('CODE')
            if code != 'INFO-000': print('seoul9', mm, 'FAIL', code); continue
            rows = pick(body.get('row') or [], mm)
            if not any(x['line'] == '9' for x in rows) or not any(x['line'] == '5' for x in rows): print('seoul9', mm, 'FAIL 올림픽공원 5·9호선 행 없음'); continue
            tmp = f.with_name(f.name + '.tmp'); tmp.write_text(json.dumps(rows, ensure_ascii=False), encoding='utf-8', newline=''); tmp.replace(f)
            print('seoul9', mm, 'ok', [(x['ln'], x['st']) for x in rows])
        except Exception as e: print('seoul9', mm, 'FAIL', type(e).__name__)   # 키가 섞인 주소·메시지는 찍지 않음
if __name__ == '__main__': main()
