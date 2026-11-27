/* 올팍예보 공통 스크립트: 틀(머리·메뉴), 숫자 표기, SVG 차트. 외부 묶음 없음. 숫자는 모두 data-v2.js에서 온다. */
(function () {
  const D = window.V2;
  const $ = (s, r) => (r || document).querySelector(s);
  const h = (html) => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
  const NF = new Intl.NumberFormat('ko-KR', { maximumFractionDigits: 0 });
  const n0 = (v) => NF.format(Math.round(v));
  const man = (v) => (v >= 10000 ? (v / 10000).toFixed(1).replace(/\.0$/, '') + '만' : n0(v));   // 21126 -> 2.1만
  const pct = (v, d = 1) => (v * 100).toFixed(d) + '%';
  const WD = '일월화수목금토';
  const dparse = (s) => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d); };
  const md = (s) => { const d = dparse(s); return (d.getMonth() + 1) + '/' + d.getDate(); };
  const mdw = (s) => { const d = dparse(s); return (d.getMonth() + 1) + '월 ' + d.getDate() + '일(' + WD[d.getDay()] + ')'; };
  const VEN = { dome: 'KSPO DOME', hb: '핸드볼경기장', hall: '올림픽홀', art: '우리금융아트홀', out: '88잔디마당', muse: '뮤즈라이브', etc: '기타' };
  const LV = ['평소 수준', '붐빔', '매우 붐빔'];
  const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
  const short = (t, n = 26) => { t = t.replace(/[〈<\[［].*$/, '').replace(/^20\d\d\s*/, '').trim() || t; return t.length > n ? t.slice(0, n - 1) + '…' : t; };

  /* 아이콘 한 벌: 24 격자, 선 굵기 1.75, 둥근 끝 */
  const IC = {
    home: '<path d="M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4.5v-5h-5v5H5a1 1 0 0 1-1-1z"/>',
    ticket: '<path d="M4 8a2 2 0 0 1 2-2h12a2 2 0 0 1 2 2v2a2 2 0 0 0 0 4v2a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-2a2 2 0 0 0 0-4z"/><path d="M14 6v12" stroke-dasharray="2 2"/>',
    train: '<rect x="6" y="4" width="12" height="13" rx="3"/><path d="M6 11h12M9 20l1.5-3M15 20l-1.5-3M9.5 14h.01M14.5 14h.01"/>',
    check: '<rect x="5" y="4" width="14" height="16" rx="1.5"/><path d="m8.5 12 2.5 2.5 4.5-5"/>',
    cal: '<rect x="4" y="5.5" width="16" height="14.5" rx="2"/><path d="M4 10h16M8.5 3.5v4M15.5 3.5v4"/>',
    chart: '<path d="M4 20V5M4 20h16M8 16v-4M12 16V8M16 16v-6"/>',
    alert: '<path d="M12 4 21.5 20h-19zM12 10.5v4M12 17.3v.2"/>',
    info: '<circle cx="12" cy="12" r="9"/><path d="M12 11v5.5M12 7.6v.2"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    over: '<path d="M4 20h16M12 16V4.5M7 9.5l5-5 5 5"/>',
  };
  const ico = (k) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${IC[k]}</svg>`;
  const LOGO = '<svg width="28" height="28" viewBox="0 0 28 28" aria-hidden="true"><rect width="28" height="28" rx="6" fill="var(--accent)"/><path d="M6.5 19c2.3-6 4.8-9 7.5-9s5.2 3 7.5 9" fill="none" stroke="var(--on-accent)" stroke-width="2.2" stroke-linecap="round"/><circle cx="14" cy="16.6" r="1.9" fill="var(--on-accent)"/></svg>';

  const VIS = [['index.html', '홈', 'home'], ['event.html', '공연별 예보', 'ticket'], ['return.html', '귀가 안내', 'train'], ['score.html', '예측 성적표', 'check']];
  const OPS = [['ops.html', '충돌 알림판', 'cal'], ['ops-review.html', '사후 성적·빈 날', 'chart'], ['score.html?ops', '예측 성적표', 'check']];

  function shell(page, mode) {
    const items = mode === 'ops' ? OPS : VIS;
    const cur = (f) => (f.split('?')[0] === page ? ' aria-current="page"' : '');
    document.body.classList.toggle('ops', mode === 'ops');
    const main = $('main'); if (main && !main.id) main.id = 'main';
    const top = h(`<header class="top"><div class="top-in">
      <a class="logo" href="${mode === 'ops' ? 'ops.html' : 'index.html'}" translate="no">${LOGO}<span>올팍예보</span><small>${mode === 'ops' ? '운영자' : '올림픽공원 인파 예보'}</small></a>
      <nav class="nav" aria-label="주 메뉴">${items.map(([f, t]) => `<a href="${f}"${cur(f)}>${t}</a>`).join('')}</nav>
      <span class="sp"></span>
      <div class="seg" role="group" aria-label="화면 전환"><a href="index.html"${mode !== 'ops' ? ' aria-current="true"' : ''}>관람객</a><a href="ops.html"${mode === 'ops' ? ' aria-current="true"' : ''}>운영자</a></div>
    </div></header>`);
    const demo = h(`<div class="demo"><div><p><b>시연 화면</b> · 기준일 ${mdw(D.base)} 고정.<span class="demo-more"> 공개된 역 자료가 2026-10-31까지라 그 안의 하루를 골랐습니다. 역 실제 인원은 ${D.lag}일 늦게 나와 ${md(D.cut)}까지만 반영.</span></p><button type="button" aria-expanded="false">자세히</button></div></div>`);
    const db = $('button', demo);
    db.addEventListener('click', () => { const o = demo.classList.toggle('open'); db.setAttribute('aria-expanded', o); db.textContent = o ? '접기' : '자세히'; });
    document.body.prepend(demo); document.body.prepend(top);
    document.body.prepend(h('<a class="skip" href="#main">본문으로 건너뛰기</a>'));
    document.body.append(h(`<nav class="tabbar" aria-label="아래 메뉴">${items.map(([f, t, i]) => `<a href="${f}"${cur(f)}>${ico(i)}<span>${t.replace('공연별 예보', '공연별').replace('예측 성적표', '성적표').replace('충돌 알림판', '알림판').replace('사후 성적·빈 날', '성적·빈 날')}</span></a>`).join('')}</nav>`));
    const side = $('.side');
    if (side) { side.setAttribute('aria-label', '운영자 메뉴'); side.innerHTML = `<h2>운영자 메뉴</h2>${OPS.map(([f, t, i]) => `<a href="${f}"${cur(f)}>${ico(i)}${t}</a>`).join('')}<h2>준비 중</h2><span class="dim">${ico('cal')}일정 직접 입력 내보내기</span><span class="dim">${ico('chart')}공연 날 주차·출차</span>`; }
  }

  /* ----- 말풍선: 손가락·마우스를 올렸을 때만 ----- */
  let tipEl;
  function tip(ev, html) {
    if (!tipEl) { tipEl = h('<div class="tip" role="status"></div>'); document.body.append(tipEl); }
    if (!html) { tipEl.style.opacity = 0; return; }
    tipEl.innerHTML = html; tipEl.style.opacity = 1;
    const w = tipEl.offsetWidth, hh = tipEl.offsetHeight, W = document.documentElement.clientWidth;
    const x = Math.max(6, Math.min(W - w - 6, ev.clientX - w / 2)); let y = ev.clientY - hh - 12; if (y < 6) y = ev.clientY + 16;
    tipEl.style.left = x + 'px'; tipEl.style.top = y + 'px';
  }
  function responsive(el, draw) {
    let last = 0; const run = () => { const w = Math.floor(el.clientWidth); if (w && w !== last) { last = w; draw(w); } };
    run();
    if (window.ResizeObserver) new ResizeObserver(run).observe(el);
  }
  const niceMax = (v) => { const p = Math.pow(10, Math.floor(Math.log10(v))); const m = v / p; return [1, 1.5, 2, 2.5, 3, 4, 5, 6, 8, 10].find((s) => m <= s) * p; };

  /* 시간대 묶음 막대: series=[{name,values,color}], hl=[강조할 시]. 세로축은 0에서 시작, 단위는 왼쪽 위에 적는다.
     값 표기는 가장 큰 막대 하나만. 강조는 색 면이 아니라 회색 바탕 + 굵은 눈금 글자. */
  function hourBars(el, o) {
    responsive(el, (W) => {
      const H = Math.max(210, Math.min(280, W * 0.5)), L = 48, R = 6, T = 40, B = 30, n = o.hours.length;
      const max = niceMax(Math.max(...o.series.flatMap((s) => s.values)) * 1.05), pw = (W - L - R) / n, y = (v) => T + (H - T - B) * (1 - v / max);
      const bw = Math.max(3, Math.min(16, (pw - 6) / o.series.length - 1));
      let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label || '')}">`;
      s += `<text x="0" y="14">${esc(o.unit || '명(한 시간 동안)')}</text>`;
      (o.hl || []).forEach((hr) => { const i = o.hours.indexOf(hr); if (i >= 0) s += `<rect x="${L + i * pw}" y="${T - 22}" width="${pw}" height="${H - T - B + 22}" fill="var(--bg-sub)"/>`; });
      for (const g of [0, .5, 1]) s += `<line x1="${L}" x2="${W - R}" y1="${y(max * g)}" y2="${y(max * g)}" stroke="${g ? 'var(--line)' : 'var(--ctl)'}" stroke-width="1"/><text x="${L - 8}" y="${y(max * g) + 5}" text-anchor="end">${n0(max * g)}</text>`;
      const step = pw < 20 ? 4 : pw < 27 ? 3 : pw < 42 ? 2 : 1;
      o.hours.forEach((hr, i) => {
        const cx = L + i * pw + pw / 2, tot = o.series.length * (bw + 2) - 2;
        o.series.forEach((se, k) => { const v = se.values[i], yy = y(v), x = cx - tot / 2 + k * (bw + 2); s += `<rect x="${x}" y="${yy}" width="${bw}" height="${H - B - yy}" fill="${se.color}"/>`; });
        const hl = o.hl || [], isHl = hl.includes(hr), edge = hr === hl[0] || hr === hl[hl.length - 1], nearHl = hl.some((x) => Math.abs(x - hr) < step);
        if (isHl ? (step === 1 || edge) : ((hr - o.hours[0]) % step === 0 && !nearHl)) s += `<text x="${cx}" y="${H - 8}" text-anchor="middle"${isHl ? ' style="fill:var(--ink);font-weight:700"' : ''}>${hr}시</text>`;
        s += `<rect data-i="${i}" x="${L + i * pw}" y="${T - 22}" width="${pw}" height="${H - T - B + 22}" fill="transparent"/>`;
      });
      const top = o.series[o.series.length - 1].values; (o.hl || []).slice().sort((p, q) => top[o.hours.indexOf(q)] - top[o.hours.indexOf(p)]).slice(0, 1).forEach((hr) => { const i = o.hours.indexOf(hr), v = top[i]; s += `<text x="${Math.min(W - 34, Math.max(L + 34, L + i * pw + pw / 2))}" y="${Math.max(T - 6, y(v) - 7)}" text-anchor="middle" style="fill:var(--ink);font-weight:700">${n0(v)}명</text>`; });
      el.innerHTML = s + '</svg>';
      el.querySelectorAll('rect[data-i]').forEach((r) => {
        const i = +r.dataset.i, show = (e) => tip(e, `<b>${o.hours[i]}시대</b><br>` + o.series.map((se) => `${se.name} ${n0(se.values[i])}명`).join('<br>') + (o.series.length === 2 && o.series[0].values[i] ? `<br>평소의 ${(o.series[1].values[i] / o.series[0].values[i]).toFixed(1)}배` : ''));
        r.addEventListener('pointermove', show); r.addEventListener('pointerdown', show); r.addEventListener('pointerleave', () => tip());
      });
    });
  }

  /* 날짜 선 그래프: 실제(진한 회색 실선), 예측(파란 선), 80% 범위(옅은 띠 + 점선 테두리) */
  function dayLines(el, rows, o) {
    responsive(el, (W) => {
      const H = Math.max(240, Math.min(340, W * 0.36)), L = 48, R = 10, T = 32, B = 30, n = rows.length;
      const max = niceMax(Math.max(...rows.map((r) => Math.max(r.a, r.p))) * 1.02), x = (i) => L + (W - L - R) * i / (n - 1), y = (v) => T + (H - T - B) * (1 - Math.min(v, max) / max);
      let s = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${esc(o.label)}">`;
      s += `<text x="0" y="14">${esc(o.unit || '하루 하차 인원(명)')}</text>`;
      for (const g of [0, .25, .5, .75, 1]) s += `<line x1="${L}" x2="${W - R}" y1="${y(max * g)}" y2="${y(max * g)}" stroke="${g ? 'var(--line)' : 'var(--ctl)'}"/><text x="${L - 8}" y="${y(max * g) + 5}" text-anchor="end">${g ? man(max * g) : 0}</text>`;
      const ms = W < 560 ? 2 : 1;
      rows.forEach((r, i) => { if (r.d.endsWith('-01') && (+r.d.slice(5, 7) - 1) % ms === 0) s += `<text x="${x(i)}" y="${H - 8}">${+r.d.slice(5, 7)}월</text><line x1="${x(i)}" x2="${x(i)}" y1="${H - B}" y2="${H - B + 5}" stroke="var(--ctl)"/>`; });
      const wb = rows.map((r, i) => [i, r]).filter(([, r]) => r.hi != null);
      if (wb.length) {
        s += `<path d="M${wb.map(([i, r]) => `${x(i)} ${y(r.hi)}`).join('L')}L${wb.slice().reverse().map(([i, r]) => `${x(i)} ${y(r.lo)}`).join('L')}z" fill="var(--accent)" opacity=".13"/>`;
        s += `<path d="M${wb.map(([i, r]) => `${x(i)} ${y(r.hi)}`).join('L')}" fill="none" stroke="var(--accent)" stroke-width="1" stroke-dasharray="3 3" opacity=".55"/><path d="M${wb.map(([i, r]) => `${x(i)} ${y(r.lo)}`).join('L')}" fill="none" stroke="var(--accent)" stroke-width="1" stroke-dasharray="3 3" opacity=".55"/>`;
      }
      s += `<path d="M${rows.map((r, i) => `${x(i)} ${y(r.p)}`).join('L')}" fill="none" stroke="var(--accent)" stroke-width="1.8" stroke-linejoin="round"/>`;
      s += `<path d="M${rows.map((r, i) => `${x(i)} ${y(r.a)}`).join('L')}" fill="none" stroke="var(--ink)" stroke-width="1.3" stroke-linejoin="round"/>`;
      s += `<line class="cx" y1="${T}" y2="${H - B}" stroke="var(--ink3)" stroke-dasharray="3 3" visibility="hidden"/><rect class="hit" x="${L}" y="${T}" width="${W - L - R}" height="${H - T - B}" fill="transparent"/>`;
      el.innerHTML = s + '</svg>';
      const hit = $('.hit', el), cx = $('.cx', el), CN = { dome: '돔 공연 날', small: '소형 공연만', none: '공연 없음', hb: '핸드볼 공연' };
      const mv = (e) => { const b = hit.getBoundingClientRect(); const i = Math.max(0, Math.min(n - 1, Math.round((e.clientX - b.left) / b.width * (n - 1)))), r = rows[i];
        cx.setAttribute('x1', x(i)); cx.setAttribute('x2', x(i)); cx.setAttribute('visibility', 'visible');
        tip(e, `<b>${mdw(r.d)}</b> · ${CN[r.c]}<br>실제 ${n0(r.a)}명<br>예측 ${n0(r.p)}명 (${r.a > r.p ? '+' : ''}${Math.round((r.a / r.p - 1) * 100)}%)` + (r.hi ? `<br>범위 ${n0(r.lo)}~${n0(r.hi)}` : '')); };
      hit.addEventListener('pointermove', mv); hit.addEventListener('pointerdown', mv); hit.addEventListener('pointerleave', () => { tip(); cx.setAttribute('visibility', 'hidden'); });
    });
  }

  /* 범위 막대: 80% 범위(옅은 띠) + 예측(파란 막대) (+ 실제 = 검은 마름모) */
  function rangeBar(lo, hi, p, max, actual) {
    const q = (v) => Math.max(0, Math.min(100, v / max * 100)).toFixed(1);
    return `<div class="range"><i style="left:${q(lo)}%;width:${(q(hi) - q(lo)).toFixed(1)}%"></i><b style="left:${q(p)}%"></b>${actual != null ? `<u style="left:${q(actual)}%"></u>` : ''}</div>`;
  }

  window.OP2 = { D, $, h, n0, man, pct, md, mdw, dparse, VEN, LV, esc, short, shell, tip, hourBars, dayLines, rangeBar, ico, WD };
})();
