// 올림픽공원역 실시간 도착(서울 열린데이터광장 '지하철 실시간 도착정보').
// 키(SEOUL_SUBWAY_KEY)는 Cloudflare Pages 비밀값으로만 두고 브라우저에는 결과만 보낸다. 키가 없으면 { ok:false }.
const LINE = { 1005: '5호선', 1008: '8호선', 1009: '9호선' };

export async function onRequestGet({ env }) {
  const key = env.SEOUL_SUBWAY_KEY || env.SEOUL_KEY;
  const head = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=20' };
  if (!key) return new Response(JSON.stringify({ ok: false, why: 'nokey' }), { headers: head });
  try {
    const rows = [];
    for (const st of ['올림픽공원', '몽촌토성']) {
      const u = `http://swopenapi.seoul.go.kr/api/subway/${key}/json/realtimeStationArrival/0/20/${encodeURIComponent(st)}`;
      const j = await fetch(u, { cf: { cacheTtl: 20 } }).then((r) => r.json());
      for (const x of j.realtimeArrivalList || []) {
        rows.push({ st, line: LINE[x.subwayId] || '', to: x.trainLineNm, msg: x.arvlMsg2, sec: Number(x.barvlDt) || 0, at: x.recptnDt });
      }
    }
    if (!rows.length) return new Response(JSON.stringify({ ok: false, why: 'empty' }), { headers: head });
    rows.sort((a, b) => a.st.localeCompare(b.st) || a.line.localeCompare(b.line) || a.sec - b.sec);
    const at = (rows[0].at || '').slice(11, 16);
    return new Response(JSON.stringify({ ok: true, at, rows: rows.map(({ at: _a, ...r }) => ({ ...r, line: `${r.st === '몽촌토성' ? '몽촌토성 ' : ''}${r.line}` })) }), { headers: head });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, why: 'error' }), { headers: head });
  }
}
