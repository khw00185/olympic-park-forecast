"""공사 API 4개(api.kcisa.kr) 내용 훑기(수동 keycheck scan=true): 필드 채움 수·연도 분포·최신 행만 찍는다. 키 값은 찍지 않는다.
요청 소량: 공연·대관은 1000행씩 전체(4번), 입장객·월회원은 전체에서 고르게 6쪽씩(1000행) - 사이 2초."""
import os, re, sys, json, time, collections, urllib.parse, urllib.request, pathlib
import xml.etree.ElementTree as ET
sys.stdout.reconfigure(encoding='utf-8')
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent.parent / 'pipeline' / 'fetchers'))
import fetch_all as F
def get(url, key, page, n=1000):
    q = urllib.parse.urlencode({'serviceKey': key, 'numOfRows': str(n), 'pageNo': str(page)})
    with urllib.request.urlopen(urllib.request.Request(url + '?' + q, headers={'User-Agent': 'ollpark-scan'}), timeout=60) as r: t = r.read().decode('utf-8', 'replace')
    root = ET.fromstring(t); time.sleep(2)
    return int(root.findtext('.//totalCount') or 0), [{c.tag: (c.text or '').strip() for c in it} for it in root.iter('item')]
out = []
for num in ('3037877', '15015212', '3074924', '15059122'):
    name, url, _, _ = F.ENDPOINTS[num]; key, _ = F.key_for(num)
    if not key: out.append(f'{num}: 키 없음'); continue
    try:
        tot, rows = get(url, key, 1)
        pages = (tot + 999) // 1000
        want = range(2, pages + 1) if num in ('3037877', '15015212') else sorted({max(2, round(pages * f)) for f in (.2, .4, .6, .8, 1.0)})
        for p in want: rows += get(url, key, p)[1]
    except Exception as e: out.append(f'{num}: 실패 {type(e).__name__}'); continue
    fill = collections.Counter(k for r in rows for k, v in r.items() if v and v not in ('.', '-'))
    yrs = collections.Counter(m for r in rows for m in re.findall(r'(20[0-2]\d)', r.get('title', '') + ' ' + r.get('description', '')[:200] + ' ' + r.get('temporal', '') + r.get('temporalCoverage', '')))
    out.append(f'== {num} {name}: total={tot} got={len(rows)} fill={dict(fill)}')
    out.append(f'   연도(제목·설명·기간): {sorted(yrs.items())}')
    for k in ('extent', 'temporal', 'temporalCoverage', 'spatial', 'spatialCoverage', 'subjectKeyword', 'subjectCategory', 'person', 'alternativeTitle', 'sourceTitle', 'referenceIdentifier', 'contributor'):
        c = collections.Counter(r.get(k, '')[:60] for r in rows if r.get(k)); 
        if c: out.append(f'   {k} top: {c.most_common(8)}')
    rec = [r for r in rows if re.search(r'202[4-6]', r.get('title', '') + r.get('temporalCoverage', '') + r.get('temporal', ''))][:8]
    for r in rec: out.append('   recent: ' + json.dumps({k: v[:120] for k, v in r.items() if v and k != 'description'}, ensure_ascii=False))
    if num in ('3074924', '15059122'):
        for r in rows[::max(1, len(rows) // 6)][:6]: out.append('   sample: ' + json.dumps({k: v[:120] for k, v in r.items() if v}, ensure_ascii=False))
print('\n'.join(out))
if os.environ.get('GITHUB_STEP_SUMMARY'):
    with open(os.environ['GITHUB_STEP_SUMMARY'], 'a', encoding='utf-8') as f: f.write('### API 훑기\n```\n' + '\n'.join(out) + '\n```\n')
