"""site/ (원본 작업 폴더) -> public/ 복사. 몇 번이든 다시 실행해도 같은 결과(멱등).
사용: python -I scripts/sync_site.py [원본 site 폴더]   (기본: ../ksponco/site)
 - 6개 화면 HTML + v2.css + v2.js 만 복사. data-v2.js 는 pipeline/build.py 가 만든다. _old, data.js, data-forecast.js 는 쓰지 않으므로 제외.
 - index.html 의 질문 상자에 AI 중계(Worker) 호출을 붙이기 위해 </body> 앞에 config.js, ask.js 를 끼워 넣는다(원본은 건드리지 않음)."""
import sys, pathlib, shutil
ROOT = pathlib.Path(__file__).resolve().parent.parent; PUB = ROOT / 'public'
SRC = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / 'ksponco' / 'site'
PAGES = ['index.html', 'event.html', 'return.html', 'ops.html', 'ops-review.html', 'score.html']
INJECT = '<script src="config.js"></script>\n<script src="ask.js"></script>\n'
PUB.mkdir(exist_ok=True)
for f in PAGES + ['v2.css', 'v2.js']:
    b = (SRC / f).read_bytes()
    if f == 'index.html':
        t = b.decode('utf-8'); assert t.count('</body>') == 1
        b = t.replace('</body>', INJECT + '</body>').encode('utf-8')
    (PUB / f).write_bytes(b); print('synced', f, len(b))
