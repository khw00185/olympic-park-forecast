"""세 센터 강좌 파일을 한 형식으로 정리해 화면용 JSON 과 공사에 돌려줄 통합 CSV 를 만든다.

입력: data/hub/raw/<번호>.csv(fetch_courses.py)
출력: public/data/courses.json, public/data/courses-latest.csv, public/data/courses-YYYY-MM.csv

정리 규칙(봇 셋이 세 파일 전체 행을 돌려 확인한 것):
 1) 어느 달 강좌인가: 수영장은 '시작월'(전 행 1일, 매달 새 행). 일산·분당은 유효기간(일산 '시작종료일자', 분당 '시작일'~'종료일')이
    그 달에 걸치면 그 달 강좌. 일산 '시작월' 칸은 개설 월이 아님(전 행 1일이 아닌 22~26일 날짜, 시작종료일자 첫 달과 같은 행 4,215/18,036)이라 버림, 분당 '시작월일'도 버림.
 2) 종료일 9999-12-31 은 '종료일 미정'(빈칸). 1990-01-01 시작은 제외.
 3) 시각 '09:00-09:50'(분당)은 '~'로 통일, 시작·끝으로 나눔.
 4) 분당 칸 이름 맞추기(종목/금액->월수강료/강습반->대상). 종목 빈칸은 강좌명에서. 강좌명 앞뒤 ★ 지움.
 5) 요일 칸이 7일인데 강좌명 괄호에 요일이 있으면 강좌명 쪽. 칸 시각이 4시간 넘는데 강좌명에 'HH:MM~HH:MM'이 있으면 강좌명 쪽.
    강좌명에 'M.D~M.D' 기간이 있으면 그날 끝(종료일 9999 여도). 괄호 친 (토)는 덤(토요일 자유수영 등)이라 횟수에서 뺌.
 6) 같은 달 같은 강좌번호 여러 줄: 내용이 같으면 하나로, 수강료만 다르면 '수강료 여러 개'로 묶음.
 7) 수강료 빈칸은 '문의'(0원으로 두지 않음).
 8) 신청 링크는 세 파일 모두 https://www.ksponco.or.kr/spm 하나뿐(반별 링크 없음).
 화면에서는 학교 단체 전용 반(강좌명에 '단체')만 뺀다. 통합 CSV 에는 모두 남긴다.
 9) 화면용 반 이름(nm)·나이(age)·장소(place)·강사(tch)·안내(notes)는 tidy_names.py 규칙으로 원문에서 나눈다(원문 name 은 그대로).
"""
import csv, json, re, sys, pathlib, statistics, collections, datetime as dt
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from tidy_names import tidy  # noqa: E402
from holidays import HOLIDAYS  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / 'data' / 'hub' / 'raw'
PUB = ROOT / 'public' / 'data'
APPLY = 'https://www.ksponco.or.kr/spm'
WD = '월화수목금토일'

CENTERS = [
    dict(id='pool', name='올림픽수영장', file='15101610', area='서울 송파구 올림픽공원', intro='올림픽수영장'),
    dict(id='ilsan', name='일산올림픽스포츠센터', short='일산', file='15114776', area='경기 고양시', intro='일산올림픽스포츠센터'),
    dict(id='bundang', name='분당올림픽스포츠센터', short='분당', file='15118652', area='경기 성남시', intro='분당올림픽스포츠센터'),
]
CSV_COLS = ['센터', '강좌번호', '서브번호', '개설월', '시작일', '종료일', '종목', '강좌명', '시작시각', '끝시각', '요일', '대상', '정원', '월수강료', '신청링크']


def read(i):
    return list(csv.DictReader(open(RAW / f'{i}.csv', encoding='cp949', newline='')))


def clean_name(s):
    s = re.sub(r'^[★☆\s]+|[★☆\s]+$', '', s or '')
    return re.sub(r'\s+', ' ', s).strip()


FIN = re.compile(r'오리발\s*=?\s*((?:[월화수목금토일][.,·/\s]?)+)')


def fin_days(name):
    """'오리발=화.금' 은 수업 요일이 아니라 수업 중 오리발을 쓰는 요일(예: '연수1(화목)/오리발=목')."""
    m = FIN.search(name)
    return ''.join(sorted({c for c in m.group(1) if c in WD}, key=WD.index)) if m else ''


def name_days(name):
    """강좌명 속 수업 요일: '(화목)', '(월수금)', '(월~금)', '/화목/', '화.금', '월수금' 등. 오리발 요일은 뺀다."""
    name = FIN.sub(' ', name)
    for m in re.finditer(r'(?<![가-힣])([월화수목금토일](?:[.,·]?[월화수목금토일])+)(?![가-힣])', name):
        g = ''.join(c for c in m.group(1) if c in WD)
        if len(set(g)) == len(g):
            return ''.join(sorted(set(g), key=WD.index))
    for m in re.finditer(r'[\(/\[]([월화수목금토일~,·\s]{1,13})[\)/\]]', name):
        g = m.group(1).replace(' ', '').replace(',', '').replace('·', '')
        if '~' in g:
            a, _, b = g.partition('~')
            if len(a) == 1 and len(b) == 1 and a in WD and b in WD:
                return WD[WD.index(a):WD.index(b) + 1]
            continue
        if g and all(c in WD for c in g):
            return ''.join(sorted(set(g), key=WD.index))
    return ''


def parse_days(field, name):
    field = field or ''
    extra = ''.join(c for c in re.findall(r'\(([월화수목금토일])\)', field))
    main = ''.join(c for c in re.sub(r'\([월화수목금토일]\)', '', field) if c in WD)
    main = ''.join(sorted(set(main), key=WD.index))
    if len(main) == 7:
        nd = name_days(name)
        if nd:
            return nd, ''
    return main, extra


def hhmm(s):
    m = re.match(r'\s*(\d{1,2}):(\d{2})', s or '')
    return f'{int(m.group(1)):02d}:{m.group(2)}' if m else ''


def split_time(s):
    s = (s or '').replace('-', '~')
    a, _, b = s.partition('~')
    return hhmm(a), hhmm(b)


def span_min(a, b):
    return (int(b[:2]) * 60 + int(b[3:5])) - (int(a[:2]) * 60 + int(a[3:5]))


def to_int(s):
    s = (s or '').strip().replace(',', '')
    return int(s) if re.fullmatch(r'\d+', s) else None


LEVELS = ['기초', '초급', '중급', '고급', '상급', '연수', '자유수영', '자유', '소수정예']
LEVELS_ORDER = [('자유수영' if lv == '자유' else lv) for lv in LEVELS]


def level_of(sport, name):
    if '수영' not in sport:
        return ''
    for lv in LEVELS:
        if lv in name:
            return '자유수영' if lv == '자유' else lv
    return ''


def months_between(a, b):
    return a[:7] <= b[:7]


def normalize(c, rows, sports_known):
    """센터별 원본 행 -> 통일된 행(월 판정 전). 반환: 리스트(dict)."""
    out = []
    for r in rows:
        if c['id'] == 'bundang':
            start, end = r['시작일'][:10], r['종료일'][:10]
            sport, fee, target, sub = (r['종목'] or '').strip(), r['금액'], r['강습반'], ''
        else:
            se = (r['시작종료일자'] or '').split('~')
            start, end = se[0].strip()[:10], (se[1].strip()[:10] if len(se) > 1 else '')
            sport, fee, target, sub = r['강좌코드명'].strip(), r['강좌금액'], r['강습반'], r['강좌서브번호']
        if start.startswith('1990'):
            continue
        name = clean_name(r['강좌명'])
        if not sport:
            sport = next((s for s in sports_known if s and s in name), '기타')
        t0, t1 = split_time(r['시작종료시간'])
        # 칸 시각이 하루 종일(06:00~21:50 등)인데 강좌명에 실제 수업 시각이 있으면 이름 쪽('11:00~11:40화목')
        nt = re.search(r'(\d{1,2}):(\d{2})\s*~\s*(\d{1,2}):(\d{2})', name)
        if nt and t0 and t1 and span_min(t0, t1) >= 240:
            t0, t1 = f'{int(nt[1]):02d}:{nt[2]}', f'{int(nt[3]):02d}:{nt[4]}'
        # 강좌명에 기간이 적힌 단기 반('7.27~8.14')은 그 기간이 끝나면 끝(분당 방학특강: 종료일 칸이 9999 로 남아 있음)
        pe = re.search(r'(?<![\d.])(\d{1,2})\.(\d{1,2})\s*~\s*(\d{1,2})\.(\d{1,2})(?![\d.])', name)
        if pe and start[:4].isdigit():
            try:
                y = int(start[:4]); e = dt.date(y + (int(pe[3]) < int(pe[1])), int(pe[3]), int(pe[4]))
                if not end or end.startswith('9999') or e.isoformat() < end:
                    end = e.isoformat()
            except ValueError:
                pass
        days, extra = parse_days(r['요일'], name)
        out.append(dict(center=c['id'], no=r['강좌번호'].strip(), sub=(sub or '').strip(),
                        month=(r['시작월'][:7] if c['id'] == 'pool' else ''), start=start,
                        end='' if end.startswith('9999') else end, sport=sport, name=name, t0=t0, t1=t1,
                        days=days, extra=extra, target=(target or '').strip(), cap=to_int(r['정원']), fee=to_int(fee),
                        raw_days=r['요일']))
    return out


def in_month(r, m):
    # 수영장의 수영 반은 매달 그 달 시작월 행이 새로 올라온다. 수영 외 종목(필라테스·TRX 등)은 기간이 열린 행
    # (2026-01~9999-12-31)으로 남아 있어 일산·분당처럼 시작~종료가 그 달에 걸치면 포함한다.
    # 헬스PT(신규 방문접수만)와 방학특강은 뺀다.
    if r['center'] == 'pool':
        if r['sport'] == '수영':
            return r['month'] == m
        if '헬스PT' in r['sport'].replace(' ', '') or '헬스PT' in r['name'].replace(' ', '') or '방학특강' in r['name'] or '방학특강' in r['sport']:
            return False
    end = r['end'] or '9999-12'
    return r['start'][:7] <= m <= end[:7]


def month_rows(rows, m):
    """그 달 강좌를 강좌번호로 묶는다(규칙 6)."""
    g = collections.OrderedDict()
    for r in rows:
        if in_month(r, m):
            g.setdefault(r['no'], []).append(r)
    res, mixed = [], 0
    for no, rs in g.items():
        rs.sort(key=lambda x: x['start'], reverse=True)  # 가장 최근 시작 행을 대표로
        base = dict(rs[0])
        same = [x for x in rs if (x['name'], x['t0'], x['t1'], x['days']) == (base['name'], base['t0'], base['t1'], base['days'])]
        if len(same) != len(rs):
            mixed += 1
        fees = sorted({x['fee'] for x in same if x['fee'] is not None})
        base['fees'] = fees
        base['subs'] = sorted({x['sub'] for x in same if x['sub']}, key=lambda s: int(s) if s.isdigit() else 0)
        res.append(base)
    return res, mixed


def time_band(t0):
    if not t0:
        return ''
    h = int(t0[:2])
    return 'dawn' if h < 7 else 'am' if h < 12 else 'pm' if h < 18 else 'eve'


def target_group(t):
    if t == '성인여성' or t == '주부' or '(여)' in t:
        return 'women'
    if t in ('어린이', '유아'):
        return 'kids'
    if t.startswith('청소년'):
        return 'teen'
    if t in ('성인남여및청소년', '전체'):
        return 'all'
    return 'adult'


def target_label(t):
    """대상 칸 값을 화면 말로: '성인남여'→'성인', '성인남여및청소년'→'성인·청소년', '전체'→'누구나', '성인여성'→'성인 여성'.
    특정 대상(주부·어린이·유아 등)은 그대로 둔다."""
    out = []
    for p in re.split(r'및|,|/', t or ''):
        p = p.strip()
        if not p:
            continue
        if p in ('전체', '누구나'):
            p = '누구나'
        p = re.sub(r'(남여|남녀)$', '', p) or p
        p = re.sub(r'^성인(여성|남성)$', r'성인 \1', p)
        if p not in out:
            out.append(p)
    return '·'.join(out)


def prev_month(m):
    d = dt.date(int(m[:4]), int(m[5:7]), 1) - dt.timedelta(days=1)
    return d.strftime('%Y-%m')


SRC = ['15101610', '15114776', '15118652', '15144839', '15147992']


def main():
    sys.stdout.reconfigure(encoding='utf-8')
    # 원본이 하나라도 없으면(받기 실패, 러너에는 이전 원본이 없음) 아무것도 쓰지 않고 이전 courses.json·CSV 를 그대로 둔다
    missing = [i for i in SRC if not (RAW / f'{i}.csv').exists()]
    if missing:
        print(f"::warning::강좌 원본 없음 {','.join(missing)}: 이전 courses.json 유지(이번에는 만들지 않음)")
        return
    code_rows = read('15144839')
    sports_known = sorted({r['종목명'].strip() for r in code_rows}, key=len, reverse=True)
    intro = collections.defaultdict(dict)
    for r in read('15147992'):
        intro[r['스포츠센터'].strip()][r['강좌명'].strip()] = r['링크주소'].strip()

    allrows = {}
    for c in CENTERS:
        allrows[c['id']] = normalize(c, read(c['file']), sports_known)
    # 보여 줄 달 = 수영장 파일의 마지막 개설월(매달 다음 달 분이 미리 올라옴)
    M = max(r['month'] for r in allrows['pool'] if r['month'])
    P = prev_month(M)

    classes, gone_all, centers_out, csv_rows, log = [], [], [], [], {}
    for c in CENTERS:
        rows = allrows[c['id']]
        cur, mixed = month_rows(rows, M)
        prv, _ = month_rows(rows, P)
        # 직전 달 자료가 반쯤 빠진 달이면 비교를 끈다(최근 6개월 행 수 중앙값의 70% 미만)
        hist = []
        mm = P
        for _ in range(6):
            mm = prev_month(mm)
            hist.append(len(month_rows(rows, mm)[0]))
        med = statistics.median([h for h in hist if h] or [0])
        compare = bool(prv) and (not med or len(prv) >= 0.7 * med)
        pmap = {r['no']: r for r in prv}
        n_new = n_fee = n_sched = 0
        intro_map = intro.get(c['intro'], {})
        for r in cur:
            r_old = pmap.get(r['no'])
            ch = []
            if compare:
                if not r_old:
                    ch.append('new'); n_new += 1
                else:
                    if r_old['fees'] != r['fees']:
                        ch.append('fee'); n_fee += 1
                    if (r_old['days'], r_old['t0'], r_old['t1']) != (r['days'], r['t0'], r['t1']):
                        ch.append('sched'); n_sched += 1
            hidden = '단체' in r['name']
            link = intro_map.get(r['sport']) or next((v for k, v in intro_map.items() if k and (k in r['sport'] or r['sport'] in k)), '')
            item = dict(c=c['id'], no=r['no'], sport=r['sport'], name=r['name'], lv=level_of(r['sport'], r['name']),
                        t0=r['t0'], t1=r['t1'], band=time_band(r['t0']), days=r['days'], extra=r['extra'], fin=fin_days(r['name']),
                        target=r['target'], tg=target_group(r['target']), cap=r['cap'], fees=r['fees'], ch=ch, intro=link)
            if ch and r_old:
                item['was'] = dict(fees=r_old['fees'], days=r_old['days'], t0=r_old['t0'], t1=r_old['t1'])
            # 화면용: 다듬은 이름·대상 말, 원문에서 나눈 나이·장소·강사·안내
            td = tidy(r['name'], r['sport'])
            item['nm'] = td['nm']
            item['tl'] = target_label(r['target'])
            for k, v in (('age', td['age']), ('place', td['place']), ('tch', td['teacher']), ('notes', td['notes']), ('st', td['status'])):
                if v:
                    item[k] = v
            # 강좌명에 '(토.자유수영)'·'토일자유'처럼 자유 이용만 하는 요일이 있으면 수업 요일과 나눠 보여 준다
            fr = ''.join(ch for ch in td['free'] if ch in r['days']) if not r['extra'] else ''
            if fr and fr != r['days']:
                item['dd'] = ''.join(ch for ch in r['days'] if ch not in fr)
                item['dx'] = fr
            if r['extra'] or fr:
                item['xl'] = '자유수영' if (c['id'] == 'pool' or '수영' in r['sport']) else '자유 이용'
            if hidden:
                item['hide'] = 1
            classes.append(item)
            for fee in (r['fees'] or [None]):
                csv_rows.append({'센터': c['name'], '강좌번호': r['no'], '서브번호': ','.join(r['subs']), '개설월': M,
                                 '시작일': r['start'], '종료일': r['end'], '종목': r['sport'], '강좌명': r['name'],
                                 '시작시각': r['t0'], '끝시각': r['t1'],
                                 '요일': ','.join(r['days']) + (f",({','.join(r['extra'])})" if r['extra'] else ''),
                                 '대상': r['target'], '정원': '' if r['cap'] is None else r['cap'],
                                 '월수강료': '문의' if fee is None else fee, '신청링크': APPLY})
        cur_nos = {r['no'] for r in cur}
        gone = [dict(c=c['id'], no=r['no'], sport=r['sport'], name=r['name'], nm=tidy(r['name'], r['sport'])['nm'], t0=r['t0'], days=r['days']) for r in prv if r['no'] not in cur_nos] if compare else []
        gone_all += gone
        shown = [x for x in classes if x['c'] == c['id'] and not x.get('hide')]
        fees = [x['fees'][0] for x in shown if x['fees']]
        centers_out.append(dict(id=c['id'], name=c['name'], short=c.get('short', c['name']), area=c['area'], apply=APPLY,
                                n=len(shown), compare=compare, prevRows=len(prv), medianRows=med,
                                changes=dict(new=n_new, fee=n_fee, sched=n_sched, gone=len(gone)),
                                changed=sum(1 for x in shown if x['ch']) if compare else 0,
                                # 수영 단계 칩: 이 센터 수영 반에 실제로 있는 단계만, 단계 순서대로
                                levels=[lv for lv in dict.fromkeys(LEVELS_ORDER) if any(x['sport'] == '수영' and x['lv'] == lv for x in shown)],
                                feeMedian=statistics.median(fees) if fees else None,
                                sports=[s for s, _ in collections.Counter(x['sport'] for x in shown).most_common()]))
        log[c['id']] = dict(rows=len(cur), prev=len(prv), mixed=mixed, hidden=sum(1 for x in classes if x['c'] == c['id'] and x.get('hide')))

    srcmeta = {}
    for i in SRC:
        p = RAW / f'{i}.json'
        srcmeta[i] = json.load(open(p, encoding='utf-8')) if p.exists() else {}
    out = dict(month=M, prev=P, built=dt.datetime.now(dt.timezone(dt.timedelta(hours=9))).strftime('%Y-%m-%d'),
               centers=centers_out, classes=classes, gone=gone_all, sources=srcmeta,
               csv=f'data/courses-{M}.csv',
               # 그 달 공휴일(수업 횟수에서 뺌)
               holidays=sorted(h for h in HOLIDAYS if h.startswith(M)))
    PUB.mkdir(parents=True, exist_ok=True)
    (PUB / 'courses.json').write_text(json.dumps(out, ensure_ascii=False, separators=(',', ':')), encoding='utf-8')
    for fn in (f'courses-{M}.csv', 'courses-latest.csv'):
        with open(PUB / fn, 'w', encoding='utf-8-sig', newline='') as f:
            w = csv.DictWriter(f, CSV_COLS); w.writeheader(); w.writerows(csv_rows)
    for old in PUB.glob('courses-20*.csv'):
        if old.name != f'courses-{M}.csv':
            old.unlink()
    print('courses month', M, 'prev', P, 'csv rows', len(csv_rows))
    for c in centers_out:
        print(' ', c['id'], c['n'], 'compare', c['compare'], c['changes'], 'fee median', c['feeMedian'], log[c['id']])


if __name__ == '__main__':
    main()
