// 학교 → 세 센터 이동 시간(분). 운동반 찾기 결과 화면이 하교 뒤 도착 시각을 계산할 때 쓴다.
// GET /api/route?code=학교코드&addr=도로명주소&name=학교이름
// - KAKAO_REST_KEY(Cloudflare Pages 비밀값)가 있으면 카카오: 주소→좌표(로컬 API), 대중교통·도보(카카오맵 경로 API), 자동차(카카오모빌리티 길찾기).
// - 키가 없으면 OpenStreetMap: 주소→좌표(Nominatim), 도보·자동차(FOSSGIS OSRM 서버의 table 한 번씩). 두 곳 모두 1초 1회·소량 사용 조건이라 결과를 캐시한다.
// 키는 브라우저로 나가지 않고, 같은 학교 결과는 30일 캐시.
const CENTERS = {
  pool: { x: 127.12664, y: 37.52090 }, // 올림픽수영장(서울 송파구 올림픽로 424)
  ilsan: { x: 126.77817, y: 37.65261 }, // 일산올림픽스포츠센터(고양시 일산동구 중앙로 1182)
  bundang: { x: 127.12911, y: 37.38133 }, // 분당올림픽스포츠센터(성남시 분당구 중앙공원로 35)
};
const UA = { 'User-Agent': 'olympark-undongban/1.0 (+https://olympic-park-forecast.pages.dev)' };
const HEAD = { 'content-type': 'application/json; charset=utf-8' };
const min = (sec) => (sec == null ? null : Math.max(1, Math.round(sec / 60)));

const errs = [];
// 카카오 응답 오류는 코드·메시지만 남긴다(키는 남기지 않음)
const kjson = async (r, what) => { const j = await r.json().catch(() => ({})); if (!r.ok) errs.push(`${what} ${r.status} ${j.errorType || j.code || ''} ${(j.message || j.msg || '').slice(0, 80)}`.trim()); return j; };
async function kakaoGeo(key, addr, name) {
  const h = { Authorization: `KakaoAK ${key}` };
  const a = await fetch(`https://dapi.kakao.com/v2/local/search/address.json?query=${encodeURIComponent(addr)}`, { headers: h }).then((r) => kjson(r, 'geo'));
  const d = a.documents && a.documents[0];
  if (d) return { x: +d.x, y: +d.y };
  const k = await fetch(`https://dapi.kakao.com/v2/local/search/keyword.json?query=${encodeURIComponent(name)}`, { headers: h }).then((r) => kjson(r, 'kw'));
  const p = k.documents && k.documents[0];
  return p ? { x: +p.x, y: +p.y } : null;
}
async function kakaoRoutes(key, o) {
  const h = { Authorization: `KakaoAK ${key}` };
  const q = (c) => `start_x=${o.x}&start_y=${o.y}&end_x=${c.x}&end_y=${c.y}`;
  const out = {};
  await Promise.all(Object.entries(CENTERS).map(async ([id, c]) => {
    const [t, w, car] = await Promise.all([
      fetch(`https://dapi.kakao.com/v2/routing/publictraffic?${q(c)}`, { headers: h }).then((r) => kjson(r, 'transit')).catch(() => null),
      fetch(`https://dapi.kakao.com/v2/routing/walk?${q(c)}`, { headers: h }).then((r) => kjson(r, 'walk')).catch(() => null),
      fetch(`https://apis-navi.kakaomobility.com/v1/directions?origin=${o.x},${o.y}&destination=${c.x},${c.y}`, { headers: h }).then((r) => kjson(r, 'car')).catch(() => null),
    ]);
    const tt = t && t.status === 'OK' && t.routes?.length ? Math.min(...t.routes.map((r) => r.properties.totalTime)) : null;
    const ww = w && w.status === 'OK' ? w.route?.properties?.totalTime : null;
    const cc = car && car.routes?.[0]?.result_code === 0 ? car.routes[0].summary.duration : null;
    out[id] = { transit: min(tt), walk: min(ww), car: min(cc) };
  }));
  return out;
}

async function osmGeo(addr, name) {
  const s = async (q) => fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=kr&q=${encodeURIComponent(q)}`, { headers: UA }).then((r) => r.json()).catch(() => []);
  const a = await s(addr);
  const base = a[0] ? { x: +a[0].lon, y: +a[0].lat } : null;
  await new Promise((r) => setTimeout(r, 1100)); // 1초 1회
  const n = (await s(name)).filter((p) => p.type === 'school' || p.class === 'amenity');
  // 학교 이름으로 찾은 곳 가운데 주소에서 3km 안의 것(같은 이름 학교가 여러 곳일 수 있음)
  const near = n.map((p) => ({ x: +p.lon, y: +p.lat })).filter((p) => !base || Math.hypot((p.x - base.x) * 88, (p.y - base.y) * 111) < 3);
  return near[0] || base;
}
async function osmRoutes(o) {
  const ids = Object.keys(CENTERS);
  const pts = [o, ...ids.map((k) => CENTERS[k])].map((p) => `${p.x},${p.y}`).join(';');
  const table = async (prof, mode) => {
    const j = await fetch(`https://routing.openstreetmap.de/${prof}/table/v1/${mode}/${pts}?sources=0`, { headers: UA }).then((r) => r.json()).catch(() => null);
    return j && j.code === 'Ok' ? j.durations[0].slice(1) : [];
  };
  const walk = await table('routed-foot', 'foot');
  await new Promise((r) => setTimeout(r, 1100));
  const car = await table('routed-car', 'driving');
  const out = {};
  ids.forEach((id, i) => { out[id] = { walk: min(walk[i]), car: min(car[i]) }; });
  return out;
}

export async function onRequestGet({ request, env }) {
  const u = new URL(request.url);
  const code = u.searchParams.get('code') || '', addr = u.searchParams.get('addr') || '', name = u.searchParams.get('name') || '';
  if (!addr && !name) return new Response(JSON.stringify({ ok: false, why: 'noaddr' }), { headers: HEAD });
  const key = env.KAKAO_REST_KEY;
  errs.length = 0;
  const cache = typeof caches !== 'undefined' ? caches.default : null;
  const ck = new Request(`https://route.cache/v2/${key ? 'k' : 'o'}/${encodeURIComponent(code || addr)}`);
  if (cache) { const hit = await cache.match(ck); if (hit) return hit; }
  try {
    // 좌표: 카카오 → 안 되면 OpenStreetMap
    const o = (key && await kakaoGeo(key, addr, name)) || await osmGeo(addr, name);
    if (!o) return new Response(JSON.stringify({ ok: false, why: 'nogeo', errs }), { headers: HEAD });
    // 경로: 카카오로 받은 수단은 그대로, 못 받은 도보·자동차는 OpenStreetMap 으로 채움
    const centers = key ? await kakaoRoutes(key, o) : {};
    const has = (m) => Object.values(centers).some((c) => c[m] != null);
    let src = key && (has('transit') || has('walk') || has('car')) ? 'kakao' : 'osm';
    const needW = !has('walk'), needC = !has('car');
    if (needW || needC) {
      const osm = await osmRoutes(o);
      for (const id of Object.keys(CENTERS)) {
        centers[id] = centers[id] || {};
        if (needW) centers[id].walk = osm[id].walk;
        if (needC) centers[id].car = osm[id].car;
      }
      if (src === 'kakao') src = 'mixed';
    }
    const modes = ['transit', 'walk', 'car'].filter((m) => Object.values(centers).some((c) => c[m] != null));
    if (!modes.length) return new Response(JSON.stringify({ ok: false, why: 'noroute', errs }), { headers: HEAD });
    const full = src === 'kakao' && modes.length === 3;
    const res = new Response(JSON.stringify({ ok: true, src, modes, centers, errs: errs.slice(0, 6) }), { headers: { ...HEAD, 'cache-control': `public, max-age=${full ? 2592000 : 1800}` } });
    if (cache) await cache.put(ck, res.clone()); // 일부만 받은 결과도 30분 캐시(카카오가 켜지면 곧 새로 받음)
    return res;
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, why: 'error' }), { headers: HEAD });
  }
}
