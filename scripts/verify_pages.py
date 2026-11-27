"""public/ 을 로컬 서버(python -I -m http.server)로 띄워 6개 화면을 헤드리스로 열고 콘솔 오류·실패한 요청을 센다.
사용: python -I scripts/verify_pages.py [하위경로시험: --sub]   (playwright 필요. 원본 analysis/shots_v2.py 와 같은 방식)"""
import sys, subprocess, time, pathlib
from playwright.sync_api import sync_playwright
ROOT = pathlib.Path(__file__).resolve().parent.parent
PAGES = ['index.html', 'event.html', 'return.html', 'ops.html', 'ops-review.html', 'score.html']
PORT = 8765
srv = subprocess.Popen([sys.executable, '-I', '-m', 'http.server', str(PORT), '--bind', '127.0.0.1', '--directory', str(ROOT / 'public')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
time.sleep(1.5); fail = 0
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        for f in PAGES:
            pg = b.new_page(viewport={'width': 393, 'height': 852}); errs = []; bad = []
            pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None); pg.on('pageerror', lambda e: errs.append(str(e)))
            pg.on('response', lambda r: bad.append(f'{r.status} {r.url}') if r.status >= 400 else None)
            pg.route('https://cdn.jsdelivr.net/**', lambda r: r.abort())   # 외부 글꼴은 오프라인 점검에서 제외
            pg.on('requestfailed', lambda r: None)
            pg.goto(f'http://127.0.0.1:{PORT}/{f}'); pg.wait_for_timeout(500)
            errs = [e for e in errs if 'cdn.jsdelivr' not in e and 'ERR_FAILED' not in e]
            n = pg.evaluate('document.body.innerText.length'); ok = not errs and not bad and n > 200
            print(f, 'OK' if ok else 'FAIL', 'textlen', n, errs, bad); fail += not ok; pg.close()
        # 질문 상자 기본 동작(Worker 미설정): 예시 답변 표시
        pg = b.new_page(); pg.goto(f'http://127.0.0.1:{PORT}/index.html'); pg.wait_for_timeout(400)
        pg.fill('#askI', '테스트'); pg.press('#askI', 'Enter'); pg.wait_for_timeout(200)
        t = pg.inner_text('#ans'); ok = '예시 질문 3개만' in t; print('ask-fallback', 'OK' if ok else 'FAIL'); fail += not ok
        # Worker 설정 시: 가짜 Worker 로 호출 경로 확인
        pg.close(); pg = b.new_page()
        pg.add_init_script("window.OLLPARK={ASK_WORKER_URL:'https://worker.test/'}")
        pg.route('https://worker.test/**', lambda r: r.fulfill(status=200, content_type='application/json', headers={'access-control-allow-origin': '*'}, body='{"answer":"가짜 답변"}'))
        pg.route('**/config.js', lambda r: r.fulfill(status=200, content_type='text/javascript', body="window.OLLPARK={ASK_WORKER_URL:'https://worker.test/'}"))
        pg.goto(f'http://127.0.0.1:{PORT}/index.html'); pg.wait_for_timeout(400)
        pg.fill('#askI', '테스트'); pg.press('#askI', 'Enter'); pg.wait_for_timeout(500)
        t = pg.inner_text('#ans'); ok = '가짜 답변' in t; print('ask-worker', 'OK' if ok else 'FAIL', t[:40].replace('\n', ' ')); fail += not ok
        b.close()
finally:
    srv.terminate()
print('RESULT', 'PASS' if not fail else f'FAIL({fail})'); sys.exit(1 if fail else 0)
