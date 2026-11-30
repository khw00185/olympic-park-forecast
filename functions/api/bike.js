// KSPO DOME 둘레 따릉이 대여소의 남은 자전거(서울 열린데이터광장 '공공자전거 실시간 대여정보' bikeList).
// 키(SEOUL_KEY)는 Cloudflare Pages 비밀값. 서울 전체 대여소(약 2,700곳)를 1,000곳씩 받아 DOME 에서 1.5km 안만 남긴다.
// ?probe=1 은 공개 sample 키로 연결만 확인한다(앞 5곳).
const DOME = [37.5192, 127.1273]; // KSPO DOME

function dist(a, b, c, d) {
  const R = 6371000, r = Math.PI / 180;
  const x = (d - b) * r * Math.cos(((a + c) / 2) * r), y = (c - a) * r;
  return Math.round(Math.sqrt(x * x + y * y) * R);
}

export async function onRequestGet({ env, request }) {
  const head = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'public, max-age=60' };
  const probe = new URL(request.url).searchParams.get('probe');
  const key = probe ? 'sample' : env.SEOUL_KEY;
  if (!key) return new Response(JSON.stringify({ ok: false, why: 'nokey' }), { headers: head });
  try {
    const all = [];
    const pages = probe ? [[1, 5]] : [[1, 1000], [1001, 2000], [2001, 3000], [3001, 4000]];
    const got = await Promise.all(pages.map(([a, b]) => fetch(`http://openapi.seoul.go.kr:8088/${key}/json/bikeList/${a}/${b}/`, { cf: { cacheTtl: 60 } }).then((r) => r.json()).catch(() => null)));
    for (const j of got) for (const x of j?.rentBikeStatus?.row || []) all.push(x);
    if (!all.length) return new Response(JSON.stringify({ ok: false, why: 'empty' }), { headers: head });
    const rows = all
      .map((x) => ({ name: x.stationName, bikes: Number(x.parkingBikeTotCnt), racks: Number(x.rackTotCnt), m: dist(DOME[0], DOME[1], Number(x.stationLatitude), Number(x.stationLongitude)) }))
      .filter((x) => probe || x.m <= 1500)
      .sort((a, b) => a.m - b.m);
    const now = new Date(Date.now() + 9 * 3600e3).toISOString().slice(11, 16);
    return new Response(JSON.stringify({ ok: !probe && rows.length > 0, probe: probe ? all.length : undefined, at: now, rows }), { headers: head });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, why: 'error' }), { headers: head });
  }
}
