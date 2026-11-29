"""올림픽공원 유실물센터 게시판(ksponco.or.kr, bid=0051, 로그인·키 없음)에서 습득물 공고 글을 받아
data/hub/lost_posts/<글번호>.html 로 본문만 저장한다. 이미 받은 글은 다시 받지 않는다(이어받기).

- 사람 속도: 요청 사이 3~5초. 목록 1쪽(10건)부터 보고, 한 쪽이 전부 이미 받은 글이면 멈춘다.
- 처음 한 번은 --all 로 끝 쪽까지(약 30쪽, 300건) 받는다. 매일 예약 실행은 보통 목록 1쪽 + 새 글 몇 개.
- 문화데이터광장 키(CULTURE_SERVICE_KEY)가 있으면 오픈API(15038496, KSClost)로도 받아 같은 폴더에 api_<번호>.html 로 둔다.
  키가 없으면 그 단계는 건너뛴다. 어느 쪽이 실패해도 종료코드는 0(이전 파일 유지).
"""
import os, re, sys, json, time, random, html, pathlib, urllib.request, urllib.parse

ROOT = pathlib.Path(__file__).resolve().parents[2]
OUT = ROOT / 'data' / 'hub' / 'lost_posts'
BASE = 'https://www.ksponco.or.kr/olympicpark/board.es'
Q = dict(mid='a20711020100', bid='0051')
UA = {'User-Agent': 'Mozilla/5.0 (compatible; olympicpark-hub/1.0; public data contest demo)'}


def nap():
    time.sleep(random.uniform(3, 5))


def get(url, data=None):
    req = urllib.request.Request(url, data=data, headers=UA)
    with urllib.request.urlopen(req, timeout=40) as r:
        return r.read().decode('utf-8', 'replace')


def list_page(n):
    t = get(BASE + '?' + urllib.parse.urlencode(dict(Q, nPage=n)))
    nos = []
    for m in re.finditer(r'goView\(&#39;(\d+)&#39;\)', t):
        if m.group(1) not in nos:
            nos.append(m.group(1))
    total = re.search(r'현재 페이지\s*\d+\s*/\s*(\d+)', re.sub(r'<[^>]+>', ' ', t))
    return nos, int(total.group(1)) if total else None


def view(no):
    t = get(BASE + '?' + urllib.parse.urlencode(dict(Q, act='view', list_no=no)))
    title = re.search(r'<div class="title">(.*?)</div>', t, re.S)
    date = re.search(r'<li class="date"><strong>Date</strong><span>([^<]+)</span>', t)
    i = t.find('<div class="view_cont">')
    j = t.find('<div class="btn_area">', i)
    if i < 0 or not title:
        raise ValueError('본문을 찾지 못함')
    meta = dict(list_no=no, title=html.unescape(title.group(1).strip()), posted=date.group(1).strip() if date else '',
                url=BASE + '?' + urllib.parse.urlencode(dict(Q, act='view', list_no=no)))
    return '<!--META ' + json.dumps(meta, ensure_ascii=False) + ' -->\n' + t[i:j]


def fetch_site(all_pages):
    have = {p.stem for p in OUT.glob('*.html')}
    n, last, new = 1, None, 0
    while True:
        try:
            nos, total = list_page(n)
        except Exception as e:
            print('lost list', n, 'FAIL', type(e).__name__); return new
        last = total or last
        fresh = [x for x in nos if x not in have]
        for no in fresh:
            nap()
            try:
                (OUT / f'{no}.html').write_text(view(no), encoding='utf-8')
                have.add(no); new += 1
                print('lost view', no, 'ok', flush=True)
            except Exception as e:
                print('lost view', no, 'FAIL', type(e).__name__, flush=True)
        if not nos or (not fresh and not all_pages) or (last and n >= last):
            break
        n += 1
        nap()
    print('lost site: 새 글', new, '/ 마지막 쪽', last)
    return new


def fetch_api():
    """문화데이터광장 오픈API(15038496). 키가 생기면 자동으로 쓰인다. 응답 description 이 게시판 본문과 같은 HTML 이다."""
    key = os.environ.get('CULTURE_SERVICE_KEY', '').strip()
    if not key:
        print('lost api: CULTURE_SERVICE_KEY 없음, 건너뜀'); return 0
    new = 0
    for page in range(1, 40):
        try:
            u = 'https://api.kcisa.kr/openapi/service/rest/meta/KSClost?' + urllib.parse.urlencode(dict(serviceKey=key, numOfRows=50, pageNo=page))
            body = get(u)
        except Exception as e:
            print('lost api page', page, 'FAIL', type(e).__name__); break
        items = re.findall(r'<item>(.*?)</item>', body, re.S)
        if not items:
            break
        for it in items:
            def f(tag):
                m = re.search(rf'<{tag}>(.*?)</{tag}>', it, re.S)
                return html.unescape(m.group(1)).strip() if m else ''
            uci = f('uci')
            no = re.sub(r'\D', '', uci.split('.')[-1]) if uci else ''
            if not no or (OUT / f'{no}.html').exists() or (OUT / f'api_{no}.html').exists():
                continue
            meta = dict(list_no=no, title=f('title'), posted=f('regDate'), url='', source='culture.go.kr KSClost')
            (OUT / f'api_{no}.html').write_text('<!--META ' + json.dumps(meta, ensure_ascii=False) + ' -->\n' + f('description'), encoding='utf-8')
            new += 1
        time.sleep(1)
    print('lost api: 새 글', new)
    return new


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    OUT.mkdir(parents=True, exist_ok=True)
    try:
        fetch_api()
    except Exception as e:
        print('lost api FAIL', type(e).__name__)
    try:
        fetch_site('--all' in sys.argv)
    except Exception as e:
        print('lost site FAIL', type(e).__name__)
