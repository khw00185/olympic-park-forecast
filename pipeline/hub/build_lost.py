"""유실물센터 공고 글(data/hub/lost_posts/*.html)의 표를 물건 한 줄씩으로 풀어 public/data/lost.json 을 만든다.

- 표 칸: 접수일자 / 품명 / 수량 / 습득장소 / 형상·모양·색채·품질·특징 / 비고. 접수일자 칸이 비면 바로 윗줄 날짜.
- 어느 안내센터 보관인지: 표 바로 앞 제목 '(평화의 광장 안내센터)' 또는 표 뒤 '※평화의 광장 습득물은' 문구.
- '습득물 이관 안내' 글('A ~ B 까지 습득물은 … C일자로 송파경찰서로 이관')로 경찰서로 넘어간 물건을 표시한다.
- 비고에 '반환'이 있으면 주인에게 돌아간 물건.
"""
import re, json, html, sys, pathlib, datetime as dt, collections

ROOT = pathlib.Path(__file__).resolve().parents[2]
POSTS = ROOT / 'data' / 'hub' / 'lost_posts'
PUB = ROOT / 'public' / 'data'

CENTERS = {
    'peace': dict(name='평화의광장 안내센터', phone='02-2180-3564', phones='02-2180-3564~5'),
    'meet': dict(name='만남의광장 안내센터', phone='02-2180-3566', phones='02-2180-3566'),
}
CATS = [
    ('wallet', '지갑·카드', ['지갑', '머니클립', '통장', '카드', '신분증', '면허증', '현금', '돈', '상품권', '여권']),
    ('device', '이어폰·전자기기', ['이어폰', '헤드셋', '스피커', 'MP3', 'mp3', '드론', '보청기', '리모컨', '에어팟', '버즈', '헤드폰', '워치', '시계', '충전기', '배터리', '카메라', '태블릿', '아이패드', '노트북', '전자']),
    ('phone', '휴대폰', ['휴대폰', '핸드폰', '휴대전화', '스마트폰', '아이폰', '갤럭시', '폰']),
    ('bag', '가방', ['가방', '핸드백', '백팩', '파우치', '쇼핑백', '크로스백', '캐리어']),
    ('cloth', '옷·모자·신발', ['옷', '의류', '자켓', '재킷', '점퍼', '패딩', '외투', '코트', '모자', '목도리', '머플러', '장갑', '신발', '운동화', '티셔츠', '바지', '조끼', '후드', '가디건', '셔츠']),
    ('key', '열쇠', ['열쇠', '키', '차키', 'key', 'KEY']),
    ('acc', '안경·장신구', ['안경', '선글라스', '썬글라스', '반지', '목걸이', '귀걸이', '팔찌', '헤어', '머리핀']),
    ('ride', '킥보드·자전거', ['킥보드', '자전거', '인라인', '보드', '유모차']),
]


def text(s):
    s = re.sub(r'<br\s*/?>', ' ', s or '')
    s = re.sub(r'<[^>]+>', ' ', s)
    return re.sub(r'\s+', ' ', html.unescape(s)).strip()


def cat_of(item):
    t = item.replace(' ', '')
    for cid, _, kws in CATS:
        if any(k in t for k in kws):
            return cid
    return 'etc'


def parse_date(s, fallback_year):
    m = re.search(r'(\d{4})\s*[/.\-년]\s*(\d{1,2})\s*[/.\-월]\s*(\d{1,2})', s)
    if m:
        try:
            return dt.date(int(m.group(1)), int(m.group(2)), int(m.group(3))).isoformat()
        except ValueError:
            return ''
    m = re.search(r'(\d{1,2})\s*[/.\-월]\s*(\d{1,2})', s)
    if m and fallback_year:
        try:
            return dt.date(fallback_year, int(m.group(1)), int(m.group(2))).isoformat()
        except ValueError:
            return ''
    return ''


def center_of(s):
    s = s.replace(' ', '')
    if '평화의광장' in s:
        return 'peace'
    if '만남의광장' in s:
        return 'meet'
    return ''


def rows_of(table):
    """표 -> 셀 문자열 2차원 배열(rowspan 펼침)."""
    out, carry = [], {}
    for tr in re.findall(r'<tr[^>]*>(.*?)</tr>', table, re.S):
        if '<th' in tr and '<td' not in tr:
            continue
        cells, col = [], 0
        tds = re.findall(r'<td([^>]*)>(.*?)</td>', tr, re.S)
        k = 0
        while k < len(tds) or col in carry:
            if col in carry:
                v, left = carry[col]
                cells.append(v)
                if left <= 1:
                    del carry[col]
                else:
                    carry[col] = (v, left - 1)
                col += 1
                continue
            attrs, body = tds[k]; k += 1
            v = text(body)
            rs = re.search(r'rowspan="?(\d+)', attrs)
            if rs and int(rs.group(1)) > 1:
                carry[col] = (v, int(rs.group(1)) - 1)
            cells.append(v)
            col += 1
        out.append(cells)
    return out


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    items, transfers, bad = [], [], []
    for f in sorted(POSTS.glob('*.html')):
        raw = f.read_text(encoding='utf-8')
        meta = json.loads(re.match(r'<!--META (.*?) -->', raw).group(1))
        body = raw[raw.find('-->') + 3:]
        posted = meta.get('posted', '')[:10]
        year = int(posted[:4]) if posted[:4].isdigit() else None
        title = meta.get('title', '')
        if '이관' in title:
            t = text(body)
            m = re.search(r'(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일\s*~\s*(?:(\d{4})\s*년\s*)?(\d{1,2})\s*월\s*(\d{1,2})\s*일', t)
            m1 = re.search(r'(\d{4})\s*년\s*(\d{1,2})\s*월\s*(\d{1,2})\s*일\s*까지', title + ' ' + t)
            to = re.search(r'(\d{1,2})\s*월\s*(\d{1,2})\s*일\s*자로\s*([가-힣]*경찰서)', t)
            if m:
                a = dt.date(int(m.group(1)), int(m.group(2)), int(m.group(3)))
                b = dt.date(int(m.group(4) or m.group(1)), int(m.group(5)), int(m.group(6)))
            elif m1:
                a, b = None, dt.date(int(m1.group(1)), int(m1.group(2)), int(m1.group(3)))
            else:
                bad.append((f.name, '이관 기간 못 읽음')); continue
            if b < (a or b):
                b = b.replace(year=b.year + 1)
            tdate = ''
            if to:
                tdate = dt.date(b.year + (int(to.group(1)) < b.month), int(to.group(1)), int(to.group(2))).isoformat()
            transfers.append(dict(frm=a.isoformat() if a else '', to=b.isoformat(), on=tdate or posted,
                                  police=to.group(3) if to else '경찰서', post=meta['list_no']))
            continue
        tables = list(re.finditer(r'<table.*?</table>', body, re.S))
        if not tables:
            bad.append((f.name, '표 없음')); continue
        for ti, tm in enumerate(tables):
            before = body[tables[ti - 1].end() if ti else 0:tm.start()]
            after = body[tm.end():tables[ti + 1].start() if ti + 1 < len(tables) else len(body)]
            h = re.findall(r'<h1[^>]*>(.*?)</h1>', before, re.S)
            cen = center_of(text(h[-1])) if h else ''
            cen = cen or center_of(text(after)[:120]) or center_of(text(before))
            last_date = ''
            for cells in rows_of(tm.group(0)):
                if len(cells) < 4:
                    continue
                cells = (cells + [''] * 6)[:6]
                d = parse_date(cells[0], year) or last_date
                last_date = d
                name = cells[1].strip()
                if not name or name in ('-', '없음'):
                    continue
                qty = re.sub(r'\D', '', cells[2]) or '1'
                note = cells[5]
                items.append(dict(d=d, item=name, qty=int(qty), place=cells[3], desc=cells[4], note=note,
                                  cat=cat_of(name), center=cen, back=1 if '반환' in note else 0,
                                  post=meta['list_no'], posted=posted))
    today = (dt.datetime.now(dt.timezone.utc) + dt.timedelta(hours=9)).date()
    for it in items:
        it['police'] = ''
        if it['back'] or not it['d']:
            continue
        for tr in transfers:
            if (not tr['frm'] or tr['frm'] <= it['d']) and it['d'] <= tr['to']:
                it['police'] = tr['police']; it['pon'] = tr['on']; break
    # 같은 물건이 두 글에 겹쳐 실린 경우(다음 글에 '반환 완료'로 다시 실림) 하나로
    seen = {}
    for it in sorted(items, key=lambda x: (x['posted'], x['post'])):
        k = (it['d'], it['item'], it['place'], it['center'], it['desc'])
        if k in seen:
            prev = seen[k]
            prev['back'] = prev['back'] or it['back']
            if it['note']:
                prev['note'] = it['note']
            continue
        seen[k] = it
    uniq = sorted(seen.values(), key=lambda x: (x['d'], x['post']), reverse=True)
    per = collections.Counter()
    for it in uniq:
        it.pop('posted', None)
        per[it['post']] += 1
        it['id'] = f"{it['post']}-{per[it['post']]}"
    out = dict(built=today.isoformat(), centers=CENTERS, cats=[dict(id=c, name=n) for c, n, _ in CATS] + [dict(id='etc', name='기타')],
               items=uniq, transfers=transfers, posts=len(list(POSTS.glob('*.html'))),
               source=dict(board='https://www.ksponco.or.kr/olympicpark/board.es?mid=a20711020100&bid=0051',
                           openapi='https://www.data.go.kr/data/15038496/openapi.do'))
    PUB.mkdir(parents=True, exist_ok=True)
    (PUB / 'lost.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    print('lost items', len(items), 'uniq', len(uniq), 'transfers', len(transfers), 'bad', bad[:10], len(bad))
    print(collections.Counter(i['cat'] for i in uniq).most_common())
    print(collections.Counter(i['center'] for i in uniq))


if __name__ == '__main__':
    main()
