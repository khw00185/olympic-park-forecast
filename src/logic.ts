import type { V2, FcDay, Ev, Lvl, Hourly } from './data';
import { CONFIG } from './config';

export const LV = ['평소', '붐빔', '매우 붐빔'] as const;
export const LVC = ['good', 'warn', 'crit'] as const;
export const lvClass = (l: Lvl) => LVC[l];

export const num = (n: number) => Math.round(n).toLocaleString('ko-KR');
export const pct = (x: number, d = 1) => (x * 100).toFixed(d);
export const md = (iso: string) => { const p = iso.split('-'); return `${+p[1]}.${+p[2]}`; };
export const WDN = '일월화수목금토';
export const wdOf = (iso: string) => WDN[new Date(iso + 'T00:00:00').getDay()];
export const mdw = (iso: string) => `${md(iso)} ${wdOf(iso)}`;
export const chun = (n: number) => (n / 1000).toFixed(1); // 천 명 단위

/** 공연 없는 같은 요일구분 이름 */
export const usualName = (dt: FcDay['dt']) => ({ sat: '공연 없는 토요일', sun: '공연 없는 일요일', fri: '공연 없는 금요일', hol: '공연 없는 공휴일', wd: '공연 없는 평일' })[dt];

/** 공연장 짧은 이름 · 아이콘 */
export const VENUE: Record<string, { name: string; icon: string; order: number }> = {
  dome: { name: 'KSPO DOME', icon: 'dome', order: 0 },
  hb: { name: '핸드볼경기장', icon: 'hall', order: 1 },
  hall: { name: '올림픽홀', icon: 'hall', order: 2 },
  art: { name: '우리금융아트홀', icon: 'hall', order: 3 },
  muse: { name: '뮤즈라이브', icon: 'hall', order: 4 },
  out: { name: '88잔디마당', icon: 'out', order: 5 },
  etc: { name: '기타', icon: 'ticket', order: 6 },
};
export const venueOf = (e: Ev) => VENUE[e.v] || VENUE.etc;

/** 공연 제목을 화면용으로 줄임: 투어·연도·괄호·따옴표 꼬리를 떼고 앞부분만. 원제목은 상세 화면에 그대로. */
export function shortTitle(t: string): string {
  let s = t.replace(/[〈<《(\[].*$/, '').replace(/[‘'"“].*$/, '');
  s = s.replace(/\b(19|20)\d\d\b/g, '').replace(/\b(\d+(ST|ND|RD|TH))\b/gi, '');
  s = s.replace(/(WORLD|ASIA|TOUR|CONCERT|IN SEOUL|SEOUL|LIVE|단독콘서트|콘서트|아시아 투어|투어|월드).*$/i, '').replace(/[:\-·]+\s*$/, '');
  s = s.replace(/^KB\s+/, '').replace(/\s+/g, ' ').trim();
  if (s.length < 2) s = t.slice(0, 18);
  return s.length > 18 ? s.slice(0, 17) + '…' : s;
}

export const sortEv = (ev: Ev[]) => [...ev].sort((a, b) => a.t.localeCompare(b.t) || venueOf(a).order - venueOf(b).order);
export const domeEv = (d: FcDay | { ev: Ev[] }) => sortEv(d.ev.filter((e) => e.v === 'dome')).pop();
export const domeStart = (d: { ev: Ev[] }) => { const e = domeEv(d as FcDay); return e && e.t ? parseInt(e.t, 10) : null; };

/** 겹침: 같은 날 2곳 이상에서 공연·행사(운영자 알림 규칙, ⓘ에 적음) */
export const venuesOf = (ev: Ev[]) => Array.from(new Set(ev.map((e) => e.v)));
export const overlaps = (ev: Ev[]) => venuesOf(ev).length >= 2;

export interface DayProfile {
  arr: number[]; ret: number[]; mcRet: number[] | null; usualArr: number[] | null; usualRet: number[] | null;
  basis: string; key: string | null; exact: boolean; start: number | null; peakLo?: number; peakHi?: number;
}

/** 그날 시간대 그림에 쓸 인원(명/시간, 5호선 올림픽공원역). 시간대 배수는 만들지 않는다. */
export function profileFor(V: V2, d: FcDay | { dt: string; ev: Ev[] }): DayProfile | null {
  const H: Hourly = V.hourly; const s = domeStart(d);
  const weekend = d.dt === 'sat' || d.dt === 'sun' || d.dt === 'hol';
  const g = weekend ? H.grp.off : d.dt === 'fri' ? H.grp.fri : null;
  const gn = (k: string) => (g ? (g[k] as number[]) : null);
  if (s !== null) {
    const keys = Object.keys(H.bystart).map(Number).sort((a, b) => a - b);
    const k = keys.reduce((best, x) => (Math.abs(x - s) < Math.abs(best - s) ? x : best), keys[0]);
    const b = H.bystart[String(k)];
    return { arr: b.off, ret: b.on, mcRet: b.mc, usualArr: gn('op_off_none'), usualRet: gn('op_on_none'), basis: `${k}시 시작 돔 공연 날 ${b.n}일`, key: String(k), exact: k === s, start: s, peakLo: b.peakLo, peakHi: b.peakHi };
  }
  if (!g) return null;
  return { arr: gn('op_off_none')!, ret: gn('op_on_none')!, mcRet: gn('mc_on_none'), usualArr: null, usualRet: null, basis: `돔 공연 없는 ${weekend ? '주말' : '금요일'} ${g.nNone}일`, key: null, exact: true, start: null };
}

export const RUSH = CONFIG.RUSH; // 한 시간 이만큼 이상이면 '몰림'(src/config.ts)

/** 가장 많은 시각을 포함해 500명 이상이 이어지는 구간. 없으면 null */
export function peakRun(hours: number[], v: number[]): { from: number; to: number; max: number; at: number } | null {
  let i = 0; v.forEach((x, j) => { if (x > v[i]) i = j; });
  if (v[i] < RUSH) return null;
  let a = i, b = i;
  while (a > 0 && v[a - 1] >= RUSH) a--;
  while (b < v.length - 1 && v[b + 1] >= RUSH) b++;
  return { from: hours[a], to: hours[b], max: v[i], at: hours[i] };
}
export const runLabel = (r: { from: number; to: number } | null) => (r ? (r.from === r.to ? `${r.from}시` : `${r.from}~${r.to}시`) : '');

/** '오늘' 한 줄: 자료에서 만든다(하드코딩 금지). */
export function todayLine(V: V2, d: FcDay): string {
  const parts: string[] = [];
  const dome = domeEv(d);
  if (dome) parts.push(`${dome.t} ${venueOf(dome).name} 공연`);
  else if (d.ev.length) parts.push(`공연·행사 ${venuesOf(d.ev).length}곳`);
  else parts.push('큰 공연 없음');
  const p = profileFor(V, d);
  if (p && dome) { const r = peakRun(V.hourly.hours, p.ret); if (r) parts.push(`귀가 ${r.at}시 몰림`); }
  if (d.mj) parts.push('연휴');
  return parts.join(' · ');
}

export interface Alert { d: string; kind: 'crit' | 'overlap' | 'spike'; lvl: Lvl; tags: string[]; icons: string[]; to: string }

/** 운영자 알림: 매우 붐빔·겹침(예보 8일) + 최근 2주 예측 초과(급증) */
export function alertsFor(V: V2): Alert[] {
  const out: Alert[] = [];
  for (const d of V.forecast) {
    const ov = overlaps(d.ev);
    if (d.lvl < 2 && !ov) continue;
    const tags: string[] = [];
    const p = profileFor(V, d); const r = p && domeEv(d) ? peakRun(V.hourly.hours, p.ret) : null;
    if (r) tags.push(`귀가 ${r.at}시`);
    if (ov) tags.push(`${venuesOf(d.ev).length}곳 겹침`);
    if (d.mj) tags.push('연휴');
    out.push({ d: d.d, kind: d.lvl >= 2 ? 'crit' : 'overlap', lvl: d.lvl, tags, icons: venuesOf(d.ev).map((v) => (VENUE[v] || VENUE.etc).icon), to: `/day/${d.d}` });
  }
  const cut = new Date(V.cut + 'T00:00:00').getTime();
  for (const s of V.spikes) {
    const t = new Date(s.d + 'T00:00:00').getTime();
    if (cut - t <= 14 * 864e5 && t <= cut) out.push({ d: s.d, kind: 'spike', lvl: 1, tags: [`+${num(s.a - s.p)}명`], icons: [], to: '/spikes' });
  }
  return out;
}

export const dayOf = (V: V2, iso: string) => (V.days && V.days.find((x) => x.d === iso)) || V.forecast.find((x) => x.d === iso);
/** 한국 시간 오늘 'YYYY-MM-DD' */
export const todayKST = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
export const addDays = (iso: string, n: number) => new Date(Date.parse(iso + 'T00:00:00Z') + n * 864e5).toISOString().slice(0, 10);
/** 자료에 없는 날(빌드 범위 밖)도 요일·요일구분만으로 빈 날을 만든다 */
export function dayAt(V: V2, iso: string): FcDay {
  const f = dayOf(V, iso); if (f) return f;
  const w = new Date(iso + 'T00:00:00Z').getUTCDay(); const wd = '일월화수목금토'[w];
  const dt: FcDay['dt'] = V.hol26?.includes(iso) ? 'hol' : w === 6 ? 'sat' : w === 0 ? 'sun' : w === 5 ? 'fri' : 'wd';
  return { d: iso, wd, dt, cls: 'none', pred: 0, lo: 0, hi: 0, usual: 0, mj: 0, ratio: 1, rlo: 1, rhi: 1, lvl: 0, ev: [] };
}
