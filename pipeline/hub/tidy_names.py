"""강좌명 원문을 화면용으로 다듬는다. 원문(name)은 그대로 두고(운동반 찾기가 나이 판정에 씀) 따로 돌려준다.

원문에는 반 이름 말고도 시각·요일(이미 칸에 있음), 오리발 요일(fin 칸), 나이·출생연도, 레인·방 이름,
강사 이름, 할인·재등록·신설·폐강 표시, 준비물·이용 안내가 섞여 있다. 이름 하나하나를 고치지 않고 아래 규칙으로 나눈다.

 - 시각: 'HH시', 'HH시MM분', 'HH:MM', 'HH~HH시', 'HH시~HH:MM', 맨 앞 'HH ' 는 지운다('2시간' 같은 길이는 남김).
 - 요일: 요일 글자·'~'·구분점만으로 된 조각('화목', '(월~금)', '월.수', '/토/')과 '매일'은 지운다.
 - 오리발 요일, '*강사/공지사항참조', '(신설)' 은 지운다.
 - 나이: 'N세 이상', 'NN~NN년생', 'NN년생 이상/부터', '초등N~' 등은 age 로 옮긴다.
 - 장소: 메인풀·보조풀(레인 번호), '…룸', '…체육관', 'B2층…장', '…레인' 은 place 로 옮긴다.
 - 강사: 괄호 바로 뒤 맨 끝에 붙은 한글 2~3글자(방 이름 꼴 '…룸·관·장·풀·실' 제외)는 teacher 로 옮긴다.
 - 표시: 할인 없음·재등록만·폐강은 notes/status 로, 준비물·휴관·대상 설명 같은 안내 문장은 notes 로 옮긴다.
 - 남은 괄호 속 조각은 '·'로 잇고, 공백·기호를 정리한다.
"""
import re

WD = '월화수목금토일'
T = r'\d{1,2}(?:\s*시(?!간)(?:\s*\d{1,2}\s*분)?|:\d{2}\s*시?)'
TIME = re.compile(rf'(?:{T}|\d{{1,2}})\s*[~∼-]\s*{T}|{T}')
LEAD_NUM = re.compile(r'^\s*\d{1,2}\s+(?=[^\d\s])')
FIN = re.compile(r'[\s.,/-]*오리발\s*=?\s*(?:[월화수목금토일](?:\s*[.,·/]\s*|\s+(?=[월화수목금토일](?:[^가-힣]|$)))?)+')
AGE = [
    re.compile(r'\d{1,2}\s*세\s*이상\s*(?:\(\s*\d{2}\s*년\s*생?\s*\))?'),
    re.compile(r'\d{2}\s*년?\s*생?\s*[~∼]\s*\d{2}\s*년\s*생?'),
    re.compile(r'\d{2}\s*년\s*생\s*(?:이상|부터)'),
    re.compile(r'(?<![가-힣])(?:초등|초(?=\d))\s*\d?\s*(?:~\s*(?:(?:중|고)?\s*\d)?\s*)?(?:이상)?'),
    re.compile(r'(?<![\d~])\d{2}\s*년\s*생(?!\s*[~∼])'),
]
STATUS = [(re.compile(r'\(?\s*(?:합반으로\s*인한\s*)?폐강\.?\s*\)?'), '폐강'), (re.compile(r'\(\s*재등록만\s*\)'), '재등록만')]
DROP = [re.compile(r'\(\s*\d*\s*월?\s*신설\s*\)'), re.compile(r'\*?\s*강사\s*/?\s*공지사항\s*참조'), re.compile(r'\(?\s*주말\s*X\s*\)?', re.I)]
DISC = re.compile(r'[\[(]?\s*할인\s*(?:없음|제외|x)\s*[\])]?', re.I)
POOL = re.compile(r'\(?\s*(?:메인|보조)풀\s*[\d\s,~]*(?:,?\s*(?:메인|보조)풀\s*[\d\s,~]*)*\)?')
WEEKS = re.compile(r'(\d(?:\s*[.,]\s*\d)*)\s*주\s*([월화수목금토일])요일')
PLACE_TOKEN = re.compile(r'^(?:[A-Z]?\d층\S*장|\S*룸|\S*체육관|\S*레인)$')
NOTE_OUT = r'준비|필수|가능자|불가|휴관|상담|이용가능|배우|수업|※'
NOTE_WORDS = re.compile(NOTE_OUT + r'|평일|주말|공휴일')   # 괄호 안
NOTE_WORD = re.compile(NOTE_OUT)                          # 괄호 밖 낱말
TEACHER = re.compile(r'(?<=[)\]])\s*([가-힣]{2,3})\s*$')
NOT_TEACHER = re.compile(r'(?:룸|관|장|풀|실|반|급|부|생|자유|가능|필수|준비)$')
TARGET_WORDS = {'성인', '청소년', '어린이', '유아'}
SWIM_EXTRA = re.compile(r'\(\s*토\s*[.·,]\s*자유수영\s*\)')
FREE_PART = re.compile(r'^([월화수목금토일]+)자유$')
PHRASES = re.compile(r'강습\s*없이\s*자유|※\s*\S+')


def _is_days(s):
    s = re.sub(r'[\s~.,·/]|요일', '', s)
    return s == '' or s == '매일' or all(c in WD for c in s)


def _pretty_age(s):
    s = re.sub(r'\s+', '', s)
    m = re.fullmatch(r'(\d{2})년?생?[~∼](\d{2})년생?', s)
    if m:
        a, b = sorted([m[1], m[2]])
        return f'{a}~{b}년생'
    m = re.fullmatch(r'(\d{1,2})세이상(?:\(\d{2}년생?\))?', s)
    if m:
        return f'{m[1]}세 이상'
    m = re.fullmatch(r'(\d{2})년생(이상|부터)?', s)
    if m:
        return f'{m[1]}년생' + (' 이상' if m[2] == '이상' else '부터' if m[2] else '')
    m = re.fullmatch(r'(?:초등|초)(\d)?(~)?(?:(중|고)?(\d))?(이상)?', s)
    if m:
        a, tilde, sch, b, up = m.groups()
        if sch:
            return f'초{a or 1}~{sch}{b}'
        if a and b:
            return f'초등 {a}~{b}학년'
        if a and (tilde or up):
            return f'초등 {a}학년 이상'
        return f'초등 {a}학년' if a else '초등'
    return s


def _pretty_note(s):
    s = re.sub(r'^[\s※*"\-]+|[\s"\-]+$', '', s)
    s = re.sub(r'\s*,\s*', '·', s)
    s = re.sub(r'\s*/\s*', ', ', s)
    return re.sub(r'\s{2,}', ' ', s)


def _days_of(s):
    return ''.join(c for c in WD if c in s)


def tidy(name, sport=''):
    """반환: dict(nm, age[], place[], teacher, notes[], status[], free)  free = 자유 이용만 하는 요일('토', '토일')"""
    s = name.replace('"', ' ')
    if s.count('(') > s.count(')'):
        s += ')'
    out = dict(age=[], place=[], teacher='', notes=[], status=[], free='')

    def note(x):
        out['notes'].append(_pretty_note(x))
        return ' '

    for rx, label in STATUS:
        if rx.search(s):
            out['status'].append(label)
            s = rx.sub(' ', s)
    for rx in DROP:
        s = rx.sub(' ', s)
    if DISC.search(s):
        out['notes'].append('할인 없음')
        s = DISC.sub(' ', s)
    s = re.sub(r'(?:담당)?강사\s*상담\s*후\s*등록\s*가능', lambda m: note('강사 상담 후 등록'), s)
    m = TEACHER.search(s)
    if m and not NOT_TEACHER.search(m[1]) and not NOTE_WORDS.search(m[1]):
        out['teacher'] = m[1]
        s = s[:m.start()] + ' '
    if SWIM_EXTRA.search(s):
        out['free'] = '토'
        s = SWIM_EXTRA.sub(' ', s)
    s = FIN.sub(' ', s)
    for rx in AGE:
        for a in rx.findall(s):
            if a.strip():
                p = _pretty_age(a)
                if p not in out['age']:
                    out['age'].append(p)
        s = rx.sub(' ', s)
    # 같은 나이를 두 번 적은 것('16세 이상'+'10년생부터', '13세 이상'+'13년생')은 앞의 것만
    if any('세 이상' in x for x in out['age']):
        out['age'] = [x for x in out['age'] if not re.fullmatch(r'\d{2}년생(부터)?', x)]
    for p in POOL.findall(s):
        p = re.sub(r'\s+', '', p.strip('() ')).replace(',', '·')
        p = re.sub(r'(풀)(\d)', r'\1 \2', p)
        if p and p not in out['place']:
            out['place'].append(p)
    s = POOL.sub(' ', s)
    s = WEEKS.sub(lambda m: note(re.sub(r'\s*[.,]\s*', '·', m[1]) + f'주 {m[2]}요일'), s)

    # 괄호 속 안내 문장은 시각을 지우기 전에 뺀다('토요일은10시수업')
    def pre_note(m):
        parts = m.group(2).split('/')
        rest = [x for x in parts if not NOTE_WORDS.search(x)]
        for x in parts:
            if NOTE_WORDS.search(x):
                note(x)
        return f'{m.group(1)}{"/".join(rest)}{m.group(3)}' if rest else ' '
    s = re.sub(r'([(\[])([^()\[\]]*)([)\]])', pre_note, s)
    s = PHRASES.sub(lambda m: note(m[0]), s)
    s = LEAD_NUM.sub('', s)
    s = TIME.sub(' ', s)

    keep = []

    def part_kind(p, inside):
        p = p.strip(' -')
        if not p or _is_days(p):
            return 'drop', p
        if PLACE_TOKEN.match(p.replace(' ', '')):
            return 'place', p
        if (NOTE_WORDS if inside else NOTE_WORD).search(p):
            return 'note', p
        if inside and p in TARGET_WORDS:
            return 'drop', p
        f = FREE_PART.match(p.replace(' ', ''))
        if inside and f:
            out['free'] = _days_of(out['free'] + f[1])
            return 'drop', p
        return 'core', p

    def unbracket(m):
        parts = []
        for p in re.split(r'[./,]', m.group(1)):
            k, p = part_kind(p, True)
            if k == 'core':
                parts.append(p.strip())
            elif k == 'note':
                note(p)
            elif k == 'place':
                out['place'].append(p.strip())
        if not parts:
            return ' '
        keep.append('·'.join(parts))
        return f'\x01{len(keep) - 1}\x02'

    prev = None
    while prev != s:
        prev = s
        s = re.sub(r'[(\[]([^()\[\]]*)[)\]]', unbracket, s)
    s = re.sub(r'[()\[\]]', ' ', s)
    s = re.sub(r'(?<=[\x02가-힣A-Za-z0-9])-(?=[\x01가-힣A-Za-z])', ' ', s)   # '수구-그룹강습'

    toks = []
    for seg in s.split('/'):
        bare_seg = re.sub(r'\x01\d+\x02', '', seg).strip()
        if '\x01' not in seg and bare_seg in TARGET_WORDS:
            continue
        words = []
        for w in seg.split():
            bare = re.sub(r'\x01\d+\x02', '', w).strip('-')
            k, _ = part_kind(bare, False)
            if '\x01' in w:
                if k == 'drop' and bare:   # '월수금(초급)'처럼 요일에 붙은 괄호
                    w = w[w.index('\x01'):]
                words.append(w)
            elif k == 'core':
                words.append(w.rstrip('-'))
            elif k == 'place':
                out['place'].append(bare)
            elif k == 'note':
                note(bare)
        if words:
            toks.append(' '.join(words))
    s = ' · '.join(toks)
    s = re.sub(r'\x01(\d+)\x02', lambda m: f'({keep[int(m[1])]})', s)
    s = re.sub(r'\s+(?=\()', '', s)                    # '연수10 (여성전용)' → '연수10(여성전용)'
    s = re.sub(r'\)(?=[가-힣A-Za-z0-9])', ') ', s)     # ')2시간' → ') 2시간'
    s = re.sub(r'\(\s*\)', '', s)
    s = re.sub(r'(?<=\d)F(?![A-Za-z)])', '(F)', s)      # '고급1F' → '고급1(F)'
    s = re.sub(r'(?<=개월|[0-9]년)\s*이상', ' 이상', s)  # '12개월이상' → '12개월 이상'
    s = re.sub(r'\s{2,}', ' ', s)
    s = re.sub(r'^[\s\-–*※·.,/]+|[\s\-–*※·.,/]+$', '', s)
    # 종목 이름을 줄여 쓴 것('기구필라', '아쿠아')은 종목 이름으로
    base = re.match(r'[^(\s]+', s)
    sp = re.sub(r'\(.*', '', sport).strip()
    if base and sp and len(base[0]) >= 2 and len(sp) > len(base[0]) and sp.startswith(base[0]) and sp[len(base[0])] != ' ' and not s.startswith(sp):
        s = sp + s[len(base[0]):]
    out['nm'] = s or sport or name
    out['place'] = list(dict.fromkeys(p for p in out['place'] if p))
    out['notes'] = list(dict.fromkeys(n for n in out['notes'] if n))
    return out


if __name__ == '__main__':
    import sys, json
    sys.stdout.reconfigure(encoding='utf-8')
    for line in sys.stdin:
        line = line.rstrip('\n')
        if line:
            print(line, '=>', json.dumps(tidy(line), ensure_ascii=False))
