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
// 바깥 호출은 4초 넘으면 버린다(느린 하나 때문에 전체가 늦지 않게)
const T = () => AbortSignal.timeout(4000);

const errs = [];
// 카카오 응답 오류는 코드·메시지만 남긴다(키는 남기지 않음)
const kjson = async (r, what) => { const j = await r.json().catch(() => ({})); if (!r.ok) errs.push(`${what} ${r.status} ${j.errorType || j.code || ''} ${(j.message || j.msg || '').slice(0, 80)}`.trim()); return j; };
async function kakaoGeo(key, addr, name) {
  const h = { Authorization: `KakaoAK ${key}` };
  const a = await fetch(`https://dapi.kakao.com/v2/local/search/address.json?query=${encodeURIComponent(addr)}`, { headers: h, signal: T() }).then((r) => kjson(r, 'geo'));
  const d = a.documents && a.documents[0];
  if (d) return { x: +d.x, y: +d.y };
  if (a.errorType) return null; // 권한 없음 등: 같은 이유로 키워드 검색도 안 됨
  const k = await fetch(`https://dapi.kakao.com/v2/local/search/keyword.json?query=${encodeURIComponent(name)}`, { headers: h, signal: T() }).then((r) => kjson(r, 'kw'));
  const p = k.documents && k.documents[0];
  return p ? { x: +p.x, y: +p.y } : null;
}
async function kakaoRoutes(key, o) {
  const h = { Authorization: `KakaoAK ${key}` };
  const q = (c) => `start_x=${o.x}&start_y=${o.y}&end_x=${c.x}&end_y=${c.y}`;
  const out = {};
  await Promise.all(Object.entries(CENTERS).map(async ([id, c]) => {
    const [t, w, car] = await Promise.all([
      fetch(`https://dapi.kakao.com/v2/routing/publictraffic?${q(c)}`, { headers: h, signal: T() }).then((r) => kjson(r, 'transit')).catch(() => null),
      fetch(`https://dapi.kakao.com/v2/routing/walk?${q(c)}`, { headers: h, signal: T() }).then((r) => kjson(r, 'walk')).catch(() => null),
      fetch(`https://apis-navi.kakaomobility.com/v1/directions?origin=${o.x},${o.y}&destination=${c.x},${c.y}`, { headers: h, signal: T() }).then((r) => kjson(r, 'car')).catch(() => null),
    ]);
    const tt = t && t.status === 'OK' && t.routes?.length ? Math.min(...t.routes.map((r) => r.properties.totalTime)) : null;
    const ww = w && w.status === 'OK' ? w.route?.properties?.totalTime : null;
    const cc = car && car.routes?.[0]?.result_code === 0 ? car.routes[0].summary.duration : null;
    out[id] = { transit: min(tt), walk: min(ww), car: min(cc) };
  }));
  return out;
}

async function osmGeo(addr, name) {
  const s = async (q) => fetch(`https://nominatim.openstreetmap.org/search?format=json&limit=5&countrycodes=kr&q=${encodeURIComponent(q)}`, { headers: UA, signal: T() }).then((r) => r.json()).catch(() => []);
  // 학교 이름이 가장 정확(학교 건물). 같은 이름 학교가 여러 곳이면 주소 쪽 구·시 이름이 들어간 것
  const gu = (addr.match(/\S+[구군]/) || addr.match(/\S+시/) || [''])[0];
  const n = (await s(name)).filter((p) => p.type === 'school' || p.class === 'amenity');
  const pick = n.find((p) => gu && p.display_name.includes(gu)) || (n.length === 1 ? n[0] : null);
  if (pick) return { x: +pick.lon, y: +pick.lat };
  const a = await s(addr);
  return a[0] ? { x: +a[0].lon, y: +a[0].lat } : n[0] ? { x: +n[0].lon, y: +n[0].lat } : null;
}
async function osmTable(o, prof, mode) {
  const ids = Object.keys(CENTERS);
  const pts = [o, ...ids.map((k) => CENTERS[k])].map((p) => `${p.x},${p.y}`).join(';');
  const j = await fetch(`https://routing.openstreetmap.de/${prof}/table/v1/${mode}/${pts}?sources=0`, { headers: UA, signal: T() }).then((r) => r.json()).catch(() => null);
  const d = j && j.code === 'Ok' ? j.durations[0].slice(1) : [];
  return Object.fromEntries(ids.map((id, i) => [id, min(d[i])]));
}

export async function onRequestGet({ request, env }) {
  const t0 = Date.now(), ms = {};
  const u = new URL(request.url);
  const code = u.searchParams.get('code') || '', addr = u.searchParams.get('addr') || '', name = u.searchParams.get('name') || '';
  if (!addr && !name) return new Response(JSON.stringify({ ok: false, why: 'noaddr' }), { headers: HEAD });
  const key = env.KAKAO_REST_KEY;
  const kv = env.ROUTES; // Workers KV(있으면): 학교별 결과를 오래 보관
  const kk = `r5:${key ? 'k' : 'o'}:${code || addr}`;
  errs.length = 0;
  if (kv) {
    const hit = await kv.get(kk);
    if (hit) return new Response(hit, { headers: { ...HEAD, 'x-cache': 'kv', 'cache-control': 'public, max-age=86400' } });
  }
  try {
    // 좌표: 카카오 → 안 되면 OpenStreetMap
    const o = (key && await kakaoGeo(key, addr, name).catch(() => null)) || await osmGeo(addr, name).catch(() => null);
    ms.geo = Date.now() - t0;
    if (!o) return new Response(JSON.stringify({ ok: false, why: 'nogeo', errs }), { headers: HEAD });
    // 경로: 카카오(대중교통·도보·자동차)와 OpenStreetMap 도보를 동시에. 자동차는 카카오가 없을 때만 OpenStreetMap
    const kc = key ? await kakaoRoutes(key, o).catch(() => ({})) : {};
    const has = (m) => Object.values(kc).some((c) => c && c[m] != null);
    // 카카오 도보가 없을 때만 OpenStreetMap 도보
    const ow = has('walk') ? {} : await osmTable(o, 'routed-foot', 'foot');
    ms.route = Date.now() - t0;
    const centers = {};
    const needC = !has('car');
    const oc = needC ? await osmTable(o, 'routed-car', 'driving') : null;
    for (const id of Object.keys(CENTERS)) {
      const c = kc[id] || {};
      centers[id] = { transit: c.transit ?? null, walk: has('walk') ? c.walk ?? null : ow[id], car: needC ? oc[id] : c.car ?? null };
    }
    const src = key && (has('transit') || has('walk') || has('car')) ? (has('walk') && !needC ? 'kakao' : 'mixed') : 'osm';
    const modes = ['transit', 'walk', 'car'].filter((m) => Object.values(centers).some((c) => c[m] != null));
    ms.total = Date.now() - t0;
    if (!modes.length) return new Response(JSON.stringify({ ok: false, why: 'noroute', errs, ms }), { headers: HEAD });
    const full = src === 'kakao' && modes.length === 3;
    const body = JSON.stringify({ ok: true, src, modes, centers, errs: errs.slice(0, 6), ms });
    // 카카오 세 수단이 다 되면 30일, 일부만 되면 1일 보관(카카오 설정이 바뀌면 다음 날 새로 받음)
    if (kv) await kv.put(kk, body, { expirationTtl: full ? 2592000 : 86400 }).catch(() => {});
    return new Response(body, { headers: { ...HEAD, 'cache-control': `public, max-age=${full ? 2592000 : 3600}` } });
  } catch (e) {
    return new Response(JSON.stringify({ ok: false, why: 'error' }), { headers: HEAD });
  }
}
