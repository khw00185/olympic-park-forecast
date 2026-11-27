"""site/ (원본 작업 폴더) -> public/ 복사. 몇 번이든 다시 실행해도 같은 결과(멱등).
사용: python -I scripts/sync_site.py [원본 site 폴더]   (기본: ../ksponco/site)
 - 6개 화면 HTML 과 화면이 불러오는 로컬 css/js(v2.css, v2.js, home.css 등)만 복사. data-v2.js 는 pipeline/build.py 가 만든다. _old, data.js, data-forecast.js 는 쓰지 않으므로 제외.
 - index.html 의 질문 상자에 AI 중계(Worker) 호출을 붙이기 위해 </body> 앞에 config.js, ask.js 를, 모든 화면에는 status.js(자료 기준일 표시)를 끼워 넣는다(원본은 건드리지 않음)."""
import sys, pathlib, shutil, re
ROOT = pathlib.Path(__file__).resolve().parent.parent; PUB = ROOT / 'public'
SRC = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / 'ksponco' / 'site'
PAGES = ['index.html', 'event.html', 'return.html', 'ops.html', 'ops-review.html', 'score.html']
STATUS_TAG = '<script src="status.js"></script>\n'
ASK_TAG = '<script src="config.js"></script>\n<script src="ask.js"></script>\n'
PUB.mkdir(exist_ok=True)
OWN = {'data-v2.js', 'config.js', 'ask.js', 'status.js'}   # 빌드/저장소가 만드는 파일은 복사 대상이 아님
assets = set()
for pg in PAGES:   # 화면이 실제로 불러오는 로컬 css/js/이미지를 자동으로 따라간다(원본에 새 파일이 생겨도 누락 없음)
    for m in re.findall(r'(?:href|src)="([^"#:?]+\.(?:css|js|svg|png|jpg|webp|woff2?))"', (SRC / pg).read_text(encoding='utf-8')):
        if m not in OWN and not m.startswith('/') and '..' not in m: assets.add(m)
for f in PAGES + sorted(assets):
    b = (SRC / f).read_bytes()
    if f.endswith('.html'):
        t = b.decode('utf-8'); assert t.count('</body>') == 1
        b = t.replace('</body>', STATUS_TAG + (ASK_TAG if f == 'index.html' else '') + '</body>').encode('utf-8')
    (PUB / f).write_bytes(b); print('synced', f, len(b))
