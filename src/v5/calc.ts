// v5 화면 계산. 자료: public/v5.json(시간대 사람 수·강좌·잔디시설) + data-v2.js(예보 날짜·일정·역 자료).
// 시간대는 사람 수(명/시간)만 쓴다. 배수는 만들지 않는다.
import type { V2, FcDay, Ev } from '../data';
import { sortEv, shortTitle, dayOf } from '../logic';
import { CONFIG } from '../config';

export interface Prof { n: number; off: number[]; on: number[]; mcOn?: number[] }
export interface Course { k: string; n: string; t: string; cap: number; w: string; who: string; won: number; m?: string }
export interface R9 { on: number[]; off: number[]; months: number; first: string; last: string; src: string }
export interface WxDay { d: string; sky: string; rain: string | null; tmn: number | null; tmx: number | null; pop: number; rainH: number[] }
export interface V5 {
  hourly: { hours: number[]; years: string; src: string; g: Record<'we' | 'hol' | 'wd', Record<string, Prof>>; r9?: R9 };
  courses: { pool: { src: string; link: string; months: Record<string, Course[]> }; center: { src: string; month: string; rows: Course[] } };
  /** 기상청 단기예보(올림픽공원 격자). 파이프라인이 못 받았으면 없음 */
  weather?: { nx: number; ny: number; base: string; src: string; grid_src: string; days: WxDay[] };
  /** 공연정보 API 요일·달 회차(공연이 몰리는 때 기준선). 파이프라인이 못 받았으면 없음 */
  perfSeason?: { wd: number[]; mo: number[]; nWd: number; nMo: number; nShow: number; y0: number | null; y1: number | null; total: number; src: string };
  /** 공사 연차보고서 월별 입장객·시설별 월회원(합계 검산 통과 때만) */
  annual?: { year: number; doc: string; url: string; visitors: { page: string; total: number; months: number[] }; members: { page: string; byFacility: Record<string, number[]> } };
  lawn: { src: string; rows: { n: string; rng: string; always: boolean; link: string }[]; closed: { n: string; rng: string } | null };
}

export const SHOW_H = [10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20, 21, 22];
/** 한 시간에 올림픽공원역(5호선)에서 내리는 사람: 300명 미만 한산, 500명 미만 보통, 그 이상 붐빔 */
export const CUT = CONFIG.CUT;
export const LVN = ['한산', '보통', '붐빔'] as const;
export type L3 = 0 | 1 | 2;
export const lv = (v: number): L3 => (v < CUT[0] ? 0 : v < CUT[1] ? 1 : 2);

const GN = { we: '토·일', hol: '평일 공휴일', wd: '평일' } as const;
export const grpOf = (d: FcDay): 'we' | 'hol' | 'wd' => (d.dt === 'sat' || d.dt === 'sun' ? 'we' : d.dt === 'hol' ? 'hol' : 'wd');
export const hh = (t: string) => (t ? parseInt(t.slice(0, 2), 10) : NaN);
export const mins = (t: string) => (t ? parseInt(t.slice(0, 2), 10) * 60 + parseInt(t.slice(3, 5) || '0', 10) : NaN);
export const domeOf = (d: FcDay) => sortEv(d.ev.filter((e) => e.v === 'dome'))[0];

export interface DayP { off: number[]; on: number[]; mcOn?: number[]; n: number; label: string; base: Prof | null; baseN: number; dome: Ev | undefined; start: number | null }

/** 그날 쓸 시간대 묶음: 같은 요일구분에서 돔 공연 시작 시각이 같은 날(10일 이상) > 돔 공연 날 전체 > 돔·핸드볼 없는 날 */
export function dayProf(X: V5, d: FcDay): DayP | null {
  const H = X.hourly; const gk = grpOf(d); let g = H.g[gk]; let gname: string = GN[gk];
  const dome = domeOf(d); const start = dome ? hh(dome.t) : null;
  if (dome && !g.dome && gk === 'hol') { g = H.g.we; gname = GN.we; }
  const pick = (k: string) => (g[k] ? { p: g[k], k } : null);
  const sel = dome ? (pick('dome' + String(start).padStart(2, '0')) || pick('dome')) : pick('base');
  if (!sel) return null;
  const base0 = dome ? (g.base || null) : null;
  // 9호선 자료(r9)가 있으면 5호선 가운데값에 시간마다 (1+9호선/5호선 비율)을 곱해 더한다(몽촌토성 mcOn 은 그대로)
  const r9 = H.r9; const add = (a: number[], r: number[]) => (r9 ? a.map((v, i) => Math.round(v * (1 + (r[i] || 0)))) : a);
  const p = { ...sel.p, off: add(sel.p.off, r9?.off || []), on: add(sel.p.on, r9?.on || []) };
  const base = base0 && { ...base0, off: add(base0.off, r9?.off || []), on: add(base0.on, r9?.on || []) };
  sel.p = p;
  const what = !dome ? '돔·핸드볼 공연 없는 날' : sel.k === 'dome' ? '돔 공연 날' : `${start}시 시작 돔 공연 날`;
  return { off: sel.p.off, on: sel.p.on, mcOn: sel.p.mcOn, n: sel.p.n, label: `${H.years} ${gname} 중 ${what} ${sel.p.n}일 가운데값`, base, baseN: base ? base.n : 0, dome, start };
}
export const at = (X: V5, arr: number[], h: number) => arr[X.hourly.hours.indexOf(h)] ?? 0;
/** 올림픽공원역 이름: 9호선 자료가 붙었으면 '5·9호선' */
export const opLines = (X: V5) => (X.hourly.r9 ? '5·9호선' : '5호선');
export const opName = (X: V5) => `올림픽공원역(${opLines(X)})`;
/** 9호선 각주: 붙었을 때는 추정 방법, 없을 때는 빠졌다는 안내 */
export const r9Note = (X: V5) => (X.hourly.r9 ? `9호선은 ${X.hourly.r9.src}(${X.hourly.r9.first.slice(0, 4)}.${X.hourly.r9.first.slice(4)}~${X.hourly.r9.last.slice(0, 4)}.${X.hourly.r9.last.slice(4)}, ${X.hourly.r9.months}개월)를 5호선 숫자에 곱해 더한 추정이에요(월 합계라 돔 공연 날만 따로 못 나눔).` : '9호선은 시간대 자료가 없어 빠져 있어요.');
/** 귀가 시각: 돔 공연 시작 + 3시간(2025 검증에서 5호선 승차가 가장 몰린 시각 규칙, 40일 중 28일 정확·40일 모두 1시간 안쪽). 23시를 넘지 않음 */
/** KSPO DOME에서 역까지 걸어서(OpenStreetMap 도보 경로, routing.openstreetmap.de, 2026-11-28 1회씩 측정. 돔 건물 지점 기준이라 출구에 따라 다름) */
export const WALK = CONFIG.WALK;
export const walkLine = `도보: 몽촌토성역(8호선) 약 ${WALK.mc.min}분(${WALK.mc.km}km) · 올림픽공원역(5·9호선) 약 ${WALK.op.min}분(${WALK.op.km}km)`;
/** 귀가 시각 두 역 나란히(권유 없이 숫자만): '<시>시 5호선 +<명>명 · 도보 <분>분 / 몽촌토성 +<명>명 · 도보 <분>분' */
export const retPair = (h: number, d5: number, d8: number, l5 = '5호선') => `${h}시 ${l5} ${sg(d5)}명 · 도보 ${WALK.op.min}분 / 몽촌토성 ${sg(d8)}명 · 도보 ${WALK.mc.min}분`;
export const walkSrc = 'KSPO DOME에서 역까지 도보 시간: OpenStreetMap 도보 경로(routing.openstreetmap.de) 기준, 출구·걸음에 따라 다름.';
export const retHour = (start: number) => Math.min(23, start + CONFIG.RET_OFFSET_H);

/** 일정 칩: 시작 1시간 전 한 시간 동안 내리는 사람으로 정한 붐빔 */
export function evLevel(X: V5, P: DayP, e: Ev): { h: number; v: number; l: L3 } | null {
  const m = mins(e.t); if (Number.isNaN(m)) return null;
  const h = Math.floor((m - 60) / 60); if (h < X.hourly.hours[0]) return null;
  const v = at(X, P.off, h); return { h, v, l: lv(v) };
}

/** 붐비는 시간 덩어리(가장 많은 시각을 포함하는 '붐빔' 연속 구간), 한산한 아침(10시부터 이어지는 '한산') */
export function peakRun(X: V5, arr: number[]) {
  const vs = SHOW_H.map((h) => at(X, arr, h)); const mx = Math.max(...vs); const i = vs.indexOf(mx);
  let a = i, b = i;
  if (lv(mx) === 2) { while (a > 0 && lv(vs[a - 1]) === 2) a--; while (b < vs.length - 1 && lv(vs[b + 1]) === 2) b++; }
  return { from: SHOW_H[a], to: SHOW_H[b], max: mx, at: SHOW_H[i], busy: lv(mx) === 2 };
}
export function quietUntil(X: V5, arr: number[]): number | null {
  let k = 0; while (k < SHOW_H.length && lv(at(X, arr, SHOW_H[k])) === 0) k++;
  return k === 0 ? null : SHOW_H[k] ?? null;
}
export const rng = (a: number, b: number) => (a === b ? `${a}시` : `${a}~${b}시`);

/** 일정 분류: 88잔디마당 등 야외에서 제목에 축제·페스티벌이 있으면 축제, 나머지는 공연 */
export const kindOf = (e: Ev) => (/페스티벌|축제|festival/i.test(e.title) ? '축제' : '공연');
export const nice = (e: Ev) => shortTitle(e.title);
/** 같은 일정이 다음 날에도 있나(예보·달력 자료) */
export function alsoNext(V: V2, d: FcDay, e: Ev): boolean {
  const nx = new Date(d.d + 'T00:00:00'); nx.setDate(nx.getDate() + 1);
  const iso = `${nx.getFullYear()}-${String(nx.getMonth() + 1).padStart(2, '0')}-${String(nx.getDate()).padStart(2, '0')}`;
  const day = dayOf(V, iso) || V.cal.find((x) => x.d === iso);
  return !!day && day.ev.some((x) => x.seq === e.seq);
}

/** 그날 열려 있는 잔디시설(15143220 개방 기간) */
export function lawnsOpen(X: V5, iso: string) {
  const md = iso.slice(5);
  return X.lawn.rows.filter((r) => { if (r.always) return true; const m = r.rng.match(/(\d\d-\d\d)\s*~\s*(\d\d-\d\d)/); return !!m && md >= m[1] && md <= m[2]; });
}

/** 돔 공연 토·일 역별 하루 타는 사람(2026, 돔·핸드볼 없는 토·일 대비): data-v2 stxWe */
export const STN = [
  { k: 'l8', line: '8', name: '몽촌토성', color: '#E6186C' },
  { k: 'hs', line: '9', name: '한성백제', color: '#A8926A' },
  { k: 'l5', line: '5', name: '올림픽공원 5호선', color: '#8B50A4' },
  { k: 'l9', line: '9', name: '올림픽공원 9호선', color: '#A8926A' },
] as const;
/** 줄어들면 여유, 2,000명 미만 늘면 보통, 그 이상 붐빔. 늘어난 역에는 '여유'를 붙이지 않는다 */
export const stnLevel = (extra: number): L3 => (extra <= 0 ? 0 : extra < CONFIG.STN_BUSY ? 1 : 2);
/** 귀가 시각 h 한 시간 동안 평소(같은 요일구분 돔·핸드볼 없는 날)보다 더 타는 사람: 5호선 올림픽공원 vs 8호선 몽촌토성(OA-12921 2024~25 가운데값).
 * 화면은 권유 없이 두 역 숫자와 도보 시간만 나란히 보여 준다(retPair). */
export function ret8(X: V5, P: DayP, h: number) {
  if (!P.base || !P.mcOn || !P.base.mcOn) return null;
  const d5 = at(X, P.on, h) - at(X, P.base.on, h), d8 = at(X, P.mcOn, h) - at(X, P.base.mcOn, h);
  return { d5, d8, calm: d8 < d5 };
}
export const STL = ['여유', '보통', '붐빔'] as const;

export const nextMonth = (iso: string) => { const y = +iso.slice(0, 4), m = +iso.slice(5, 7); return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, '0')}`; };
export const won = (n: number) => (n >= 10000 ? `${(n / 10000).toFixed(n % 10000 ? 1 : 0)}만원` : `${n.toLocaleString('ko-KR')}원`);
export const fmt = (n: number) => Math.round(n).toLocaleString('ko-KR');
/** 부호 붙인 사람 수: +1,234 / -1 */
export const sg = (n: number) => (n >= 0 ? '+' : '-') + fmt(Math.abs(n));
export const longDate = (d: FcDay) => `${+d.d.slice(5, 7)}월 ${+d.d.slice(8)}일 ${d.wd}`;

/** 그날 날씨(기상청 단기예보에 그 날짜가 있을 때만) */
export const wxOf = (X: V5, iso: string) => X.weather?.days.find((w) => w.d === iso) || null;
/** 비 오는 시각 덩어리: [15,16,17] -> '15~17시' */
export const rainSpan = (hs: number[]) => (hs.length ? rng(hs[0], hs[hs.length - 1]) : '');
