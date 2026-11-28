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
dst = R.parent / 'public' / 'v5.json'
tmp = dst.with_name(dst.name + '.tmp')
tmp.write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8', newline='')
os.replace(tmp, dst)
print('v5.json', dst.stat().st_size)
