"""KOPIS(공연예술통합전산망) 공연목록 → data/hub/kopis.json. KOPIS_KEY 필요(없으면 건너뜀, 이전 파일 유지).
오늘부터 8달 뒤까지 서울(11)·경기(41)·인천(28)의 대중음악(CCCD) 공연 가운데 큰 공연장(잠실·고척·월드컵·인스파이어·고양 등)만 남긴다.
올림픽공원 안 공연장은 공사 홈페이지 목록을 쓰므로 여기서 뺀다. 요청은 한 달·지역마다 1건(사이 2초)."""
import html, json, os, pathlib, re, sys, time, urllib.request, urllib.parse, datetime as dt

OUT = pathlib.Path(__file__).resolve().parents[2] / 'data' / 'hub' / 'kopis.json'
BIGV = ['잠실', '종합운동장', '고척', '월드컵경기장', '인스파이어', '킨텍스', 'KINTEX', '장충체육관', '실내체육관', '아레나', '화정체육관', '평화의전당', '주경기장']
PARK = ['올림픽공원', 'KSPO', '올림픽홀', '핸드볼', '티켓링크 라이브 아레나', '우리금융아트홀', '88잔디', '뮤즈라이브']


def field(it, t):
    m = re.search(rf'<{t}>(.*?)</{t}>', it, re.S)
    return html.unescape(m.group(1)).replace('<![CDATA[', '').replace(']]>', '').strip() if m else ''


def main():
    key = os.environ.get('KOPIS_KEY', '').strip()
    if not key:
        print('kopis: KOPIS_KEY 없음, 건너뜀'); return
    today = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)).date()
    rows = {}; ok = 0; a = today.replace(day=1)
    for _ in range(9):
        b = (a + dt.timedelta(days=32)).replace(day=1) - dt.timedelta(days=1)
        for area in ('11', '41', '28'):
            for page in range(1, 6):
                q = urllib.parse.urlencode(dict(service=key, stdate=a.strftime('%Y%m%d'), eddate=b.strftime('%Y%m%d'), cpage=page, rows=100, shcate='CCCD', signgucode=area))
                try:
                    x = urllib.request.urlopen('http://www.kopis.or.kr/openApi/restful/pblprfr?' + q, timeout=60).read().decode('utf-8', 'replace')
                except Exception as e:
                    print('kopis', a, area, 'FAIL', type(e).__name__); break
                if '<returncode>' in x:
                    print('kopis 오류 응답', re.sub(r'\s+', ' ', x)[:200]); return
                ok += 1
                items = re.findall(r'<db>(.*?)</db>', x, re.S)
                for it in items:
                    v = field(it, 'fcltynm')
                    if any(p in v for p in PARK) or not any(p in v for p in BIGV):
                        continue
                    rows[field(it, 'mt20id')] = {'title': field(it, 'prfnm'), 'from': field(it, 'prfpdfrom').replace('.', '-'), 'to': field(it, 'prfpdto').replace('.', '-'), 'venue': v, 'area': field(it, 'area')}
                time.sleep(2)
                if len(items) < 100:
                    break
        a = b + dt.timedelta(days=1)
    if not ok:
        print('kopis: 응답 없음 → 이전 파일 유지'); return
    out = {'built': today.isoformat(), 'source': 'KOPIS 공연예술통합전산망 공연목록(대중음악, 서울·경기·인천 큰 공연장)', 'items': sorted(rows.values(), key=lambda r: r['from'])}
    OUT.write_text(json.dumps(out, ensure_ascii=False, indent=0), encoding='utf-8', newline='')
    print('kopis:', len(rows), '건')


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    main()
