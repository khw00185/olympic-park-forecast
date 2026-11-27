// 자료 기준일과 받기 실패 안내: status.json 을 읽어 본문 맨 위에 작은 줄로 보여 준다. 읽지 못하면 아무것도 하지 않는다.
(function () {
  var main = document.querySelector('main'); if (!main) return;
  fetch('status.json').then(function (r) { return r.ok ? r.json() : null; }).then(function (s) {
    if (!s || !s.ref) return;
    var md = function (iso) { var p = String(iso).split('-'); return +p[1] + '/' + +p[2]; };
    var el = document.createElement('p'); el.className = 'data-ref'; el.setAttribute('role', 'status');
    el.style.cssText = 'margin:8px 0;font-size:13px;opacity:.75';
    var t = '자료 기준일 ' + md(s.ref);
    if (s.failed && s.failed.length) {
      var d = s.failed.map(function (f) { return f.data_as_of; }).filter(Boolean).sort()[0] || s.ref;
      t += ' · 일부 자료를 받아오지 못해 ' + md(d) + ' 자료로 표시';
    }
    el.textContent = t; main.insertBefore(el, main.firstChild);
  }).catch(function () {});
})();
