"""커밋 전 점검: 작업 트리와 git 이력에서 키처럼 생긴 문자열과 금지 경로를 찾는다. 걸리면 종료코드 1.
사용: python -I scripts/check_secrets.py [추가로 볼 폴더, 예: dist]   (저장소 루트 어디서든)"""
import re, subprocess, sys, pathlib, fnmatch
sys.stdout.reconfigure(encoding="utf-8")
ROOT = pathlib.Path(__file__).resolve().parent.parent
PATTERNS = {
    'Anthropic 키': r'sk-ant-[A-Za-z0-9_\-]{20,}', 'OpenAI류 키': r'sk-[A-Za-z0-9]{32,}', 'GitHub 토큰': r'gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,}',
    'AWS 키': r'AKIA[0-9A-Z]{16}', 'Google 키': r'AIza[0-9A-Za-z_\-]{35}', 'Cloudflare 토큰 대입': r'(?i)cloudflare[_-]?(api[_-]?)?token\s*[=:]\s*["\']?[A-Za-z0-9_\-]{30,}',
    '개인키': r'-----BEGIN [A-Z ]*PRIVATE KEY-----',
    '키 대입(값 40자+)': r'(?i)\b(service[_-]?key|api[_-]?key|secret|DATA_GO_KR_KEY|SEOUL_DATA_KEY|ANTHROPIC_API_KEY)\b["\']?\s*[=:]\s*["\']?[A-Za-z0-9%+/=_\-]{40,}',
    'data.go.kr 키 쿼리': r'(?i)serviceKey=[A-Za-z0-9%+/=]{30,}',
    '서울 열린데이터 키 주소': r'openapi\.seoul\.go\.kr:8088/(?!sample/)(?!\{)[A-Za-z0-9]{20,}/',
}
FORBID = ['data/raw/*', '*/data/raw/*', '*.env', '.env', '.env.*', '*.pem', '*.key', '*.p12', '.dev.vars', 'secrets/*']
SKIP_SELF = {'scripts/check_secrets.py'}   # 이 파일의 정규식 자체는 제외
def git(*a): return subprocess.run(['git', '-C', str(ROOT), *a], capture_output=True, text=True, encoding='utf-8', errors='replace').stdout
bad = []
# 1) 작업 트리(추적·미추적, .gitignore 제외)
files = [f for f in git('ls-files', '-co', '--exclude-standard').splitlines() if f]
for f in files:
    if any(fnmatch.fnmatch(f, p) for p in FORBID): bad.append(f'금지 경로: {f}')
    if f in SKIP_SELF: continue
    p = ROOT / f
    if not p.is_file() or p.stat().st_size > 5_000_000: continue
    t = p.read_text(encoding='utf-8', errors='ignore')
    for name, rx in PATTERNS.items():
        if re.search(rx, t): bad.append(f'{name}: {f}')
# 1-2) 추가 폴더(빌드 결과 dist 등, .gitignore 대상이라 위에서 빠짐)
for extra in sys.argv[1:]:
    for p in (ROOT / extra).rglob('*'):
        if not p.is_file() or p.stat().st_size > 5_000_000: continue
        t = p.read_text(encoding='utf-8', errors='ignore'); files.append(str(p.relative_to(ROOT)))
        for name, rx in PATTERNS.items():
            if re.search(rx, t): bad.append(f'{name}: {p.relative_to(ROOT)}')
# 2) 이력: 모든 커밋의 경로와 추가된 줄
if git('rev-parse', '--git-dir').strip():
    paths = set(git('log', '--all', '--name-only', '--pretty=format:').splitlines())
    for f in sorted(x for x in paths if x):
        if any(fnmatch.fnmatch(f, p) for p in FORBID): bad.append(f'이력에 금지 경로: {f}')
    for name, rx in PATTERNS.items():
        out = git('log', '--all', '-G' + rx, '--pretty=format:%h', '--', '.', ':!scripts/check_secrets.py').split()
        if out: bad.append(f'이력에 {name}: 커밋 {", ".join(out[:5])}')
n_commits = len(git('rev-list', '--all').split())
print(f'검사: 파일 {len(files)}개, 커밋 {n_commits}개, 패턴 {len(PATTERNS)}종, 금지 경로 {len(FORBID)}종')
if bad: print('발견 %d건' % len(bad)); [print(' -', b) for b in bad]; sys.exit(1)
print('OK: 키 형태 문자열·금지 경로 없음')
