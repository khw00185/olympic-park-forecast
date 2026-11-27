// 질문 상자: Worker URL 이 설정돼 있을 때만 AI 중계를 호출하고, 아니면 index.html 의 예시 답변 동작을 그대로 둔다.
(function () {
  var URL_ = (window.OLLPARK || {}).ASK_WORKER_URL;
  var form = document.getElementById('askF'), box = document.getElementById('ans'), inp = document.getElementById('askI');
  if (!URL_ || !form || !box || !inp) return;
  var tag = document.querySelector('.ask .tag'); if (tag) tag.textContent = 'AI 답변';
  function esc(s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); }
  var busy = false;
  form.addEventListener('submit', function (e) {
    e.preventDefault(); e.stopImmediatePropagation();
    var q = inp.value.trim(); if (!q || busy) return;
    busy = true; box.innerHTML = '<div class="q">' + esc(q) + '</div><p>답변을 만드는 중입니다…</p>';
    fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: q }) })
    .then(function (r) { return r.json().catch(function () { return {}; }); }).then(function (j) {
      box.innerHTML = '<div class="q">' + esc(q) + '</div><p>' + esc(j.answer || j.message || '지금은 답변을 만들 수 없습니다. 아래 예시 질문이나 예보 화면을 확인해 주세요.') + '</p><p class="lim">숫자는 우리 예보 계산값이고 AI는 문장만 씁니다. AI 답변은 틀릴 수 있습니다.</p>';
    }).catch(function () {
      box.innerHTML = '<div class="q">' + esc(q) + '</div><p>답변 서버에 연결하지 못했습니다. 예시 질문을 눌러 보세요.</p>';
    }).then(function () { busy = false; });
  }, true);
})();
