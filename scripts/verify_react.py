"""빌드 결과(dist)를 vite preview 로 띄워 모든 화면을 340~1920px 8개 폭으로 열고 가로 넘침·콘솔 오류를 센다.
휴대폰(393)·데스크탑(1280) 화면은 스크린샷으로 남긴다. AI 질문 칸은 가짜 Worker 로 실제 호출·상한·꺼짐 대체를 시험한다.
사용: npm run build && python -I scripts/verify_react.py [스크린샷 폴더]   (playwright 필요)"""
import sys, subprocess, time, pathlib, json, urllib.request, shutil
from playwright.sync_api import sync_playwright
sys.stdout.reconfigure(encoding='utf-8')
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = pathlib.Path(sys.argv[1]) if len(sys.argv) > 1 else ROOT.parent / 'ksponco' / 'screenshots' / 'react'
OUT.mkdir(parents=True, exist_ok=True)
PORT = 4173; BASE = f'http://127.0.0.1:{PORT}/'
SCREENS = [
    ('v-today', '#/'), ('v-hours', '#/hours'), ('v-shows', '#/shows'), ('v-show-detail', '#/shows/5139'), ('v-return', '#/return'),
    ('v-ask', '#/ask'), ('v-more', '#/more'), ('v-score', '#/score'),
    ('o-board', 'ops/#/'), ('o-calendar', 'ops/#/calendar'), ('o-day', 'ops/#/day/2026-09-19'), ('o-spikes', 'ops/#/spikes'),
    ('o-review', 'ops/#/review'), ('o-vacancy', 'ops/#/vacancy'), ('o-input', 'ops/#/input'), ('o-score', 'ops/#/score'), ('o-menu', 'ops/#/menu'),
]
WIDTHS = [340, 360, 393, 768, 1024, 1280, 1440, 1920]
SHOT = {393: 'phone', 1280: 'desktop'}
npm = shutil.which('npm') or 'npm'
srv = subprocess.Popen([npm, 'run', 'preview'], cwd=ROOT, stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL, shell=sys.platform == 'win32')
for _ in range(60):
    try: urllib.request.urlopen(BASE, timeout=1); break
    except Exception: time.sleep(0.5)
# 넘침 검사: body 의 overflow-x:hidden 을 풀고 문서 폭을 잰다. 안쪽 가로 스크롤 상자(.scrollx) 안은 제외.
OVF = """() => { document.body.style.overflowX='visible'; document.documentElement.style.overflowX='visible';
 const vw=document.documentElement.clientWidth; const sw=document.documentElement.scrollWidth; const bad=[];
 for (const el of document.querySelectorAll('body *')) { if (el.closest('.scrollx')||el.closest('.tip')) continue; const r=el.getBoundingClientRect(); if (r.width && r.right>vw+0.5) bad.push((el.className&&el.className.baseVal!==undefined?el.className.baseVal:el.className)+'|'+el.tagName+'|'+Math.round(r.right)); if (bad.length>4) break; }
 document.body.style.overflowX=''; document.documentElement.style.overflowX=''; return {vw, sw, bad}; }"""
fail = 0; rows = []
try:
    with sync_playwright() as p:
        b = p.chromium.launch()
        for name, path in SCREENS:
            for w in WIDTHS:
                ctx = b.new_context(viewport={'width': w, 'height': 900 if w > 600 else 852}, device_scale_factor=2 if w in SHOT else 1, locale='ko-KR')
                pg = ctx.new_page(); errs = []
                pg.on('console', lambda m: errs.append(m.text) if m.type == 'error' else None)
                pg.on('pageerror', lambda e: errs.append(str(e)))
                pg.on('response', lambda r: errs.append(f'HTTP {r.status} {r.url}') if r.status >= 400 else None)
                pg.goto(BASE + path); pg.wait_for_selector('main', timeout=10000); pg.wait_for_timeout(350)
                o = pg.evaluate(OVF)
                ovf = o['sw'] > o['vw'] or o['bad']
                errs = [e for e in errs if 'cdn.jsdelivr' not in e]
                ok = not ovf and not errs
                if not ok: fail += 1; print('FAIL', name, w, o, errs[:3])
                rows.append(dict(screen=name, w=w, overflow=bool(ovf), errors=len(errs)))
                if w in SHOT:   # 전체 길이 캡처에서는 고정 메뉴를 문서 맨 아래로 옮겨 찍는다(화면 가운데 끼지 않게)
                    pg.add_style_tag(content='.app{position:relative}.tabbar{position:absolute}')
                    pg.screenshot(path=str(OUT / f'{name}_{SHOT[w]}.png'), full_page=True)
                ctx.close()
        # AI 질문: (1) Worker 미설정 → 예시 답 (2) 가짜 Worker 정상 → AI 답 (3) 상한 초과 → 예시 답 (4) Worker 꺼짐 → 예시 답
        def ask(init, route, expect):
            ctx = b.new_context(viewport={'width': 393, 'height': 852}); pg = ctx.new_page()
            if init: pg.route('**/config.js', lambda r: r.fulfill(status=200, content_type='text/javascript', body=init))
            if route: pg.route('https://worker.test/**', route)
            pg.goto(BASE + '#/ask'); pg.wait_for_selector('#askI'); pg.fill('#askI', '몇 시에 가면 덜 붐벼?'); pg.press('#askI', 'Enter'); pg.wait_for_timeout(600)
            t = pg.inner_text('.answer'); ok = expect in t; ctx.close(); return ok, t[:80].replace('\n', ' ')
        cfg = "window.OLLPARK={ASK_WORKER_URL:'https://worker.test/'}"
        H = {'access-control-allow-origin': '*'}
        cases = [
            ('no-worker', None, None, '예시 답'),
            ('worker-ok', cfg, lambda r: r.fulfill(status=200, content_type='application/json', headers=H, body=json.dumps({'answer': '가짜 AI 답변입니다'})), '가짜 AI 답변'),
            ('worker-capped', cfg, lambda r: r.fulfill(status=200, content_type='application/json', headers=H, body=json.dumps({'message': '한도', 'capped': True})), '한도가 다 찼어요'),
            ('worker-429', cfg, lambda r: r.fulfill(status=429, content_type='application/json', headers=H, body='{"message":"x"}'), '잠시 뒤'),
            ('worker-down', cfg, lambda r: r.abort(), '쓸 수 없어'),
        ]
        for n, init, route, exp in cases:
            ok, t = ask(init, route, exp); print('ask', n, 'OK' if ok else 'FAIL', t); fail += not ok
        b.close()
finally:
    srv.terminate()
    if sys.platform == 'win32': subprocess.run(['taskkill', '/F', '/T', '/PID', str(srv.pid)], capture_output=True)
(OUT / '_verify.json').write_text(json.dumps(rows, ensure_ascii=False, indent=0), encoding='utf-8')
print(f'화면 {len(SCREENS)}개 × 폭 {len(WIDTHS)}개 = {len(rows)}회, 실패 {fail}건. 스크린샷: {OUT}')
sys.exit(1 if fail else 0)
