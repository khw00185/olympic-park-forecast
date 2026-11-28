// public/park.json (pipeline/build_park.py 가 빌드 때 계산) 을 읽는다. 화면에는 숫자를 굽지 않는다.
export type Slot = [string | number, number, number]; // [시각 또는 상대 분, 이 공연, 평소]
export interface Ref { date: string; wd: string; title: string; venue: string; start: string; end: string; surge: string; surge_off: number; others: number; others_list: string[]; remain: number; dist: number; same_venue: boolean; same_wd: boolean; same_genre: boolean }
export interface Show {
  id: string; date: string; wd: string; venue: string; title: string; start: string; end: string; nd: number; nd_filled: boolean;
  day_no: number; run: number; genre: string; link: string;
  pred: number; base_label: string; shared_from?: string; range: [number, number]; surge: string; others: number; others_list: string[];
  live_first: { date: string; wd: string; at: string; target: string; value: number; comp_same: boolean } | null;
  ref: Ref; alts: { date: string; title: string; venue: string; start: string; remain: number }[];
  arr: Slot[]; exit: Slot[]; cum: [number, number][];
  sub: number | null; sub_ref_base: number | null; sub_mult: number | null; sub_base: number | null; sub_wtype: string; sub_ref_wtype: string;
  weather: { sky: string; tmn: number; tmx: number; pop: number } | null;
}
export interface Past {
  date: string; wd: string; venue: string; title: string; start: string; end: string; nd_used: number; nd_filled: boolean; genre: string;
  day_no: number; run: number; remain: number; lead: boolean; surge: string; surge_off: number; others: number; others_list: string[]; base: number | null; base_label: string; mult: number | null;
  sub: number | null; sub_base: number | null; sub_mult: number | null;
}
export interface ValRow { date: string; venue: string; title: string; group: string[]; actual: number; pred: number; ref: string; err: number; start_changed?: boolean; comp_diff?: boolean }
export interface ValSum { n: number; median_abs: number; within30: number }
export interface Park {
  built: string; today: string;
  parking: { id: string; name: string; period: string; rows: number; dup: number; dup_pct: number; unit: string; gates: boolean };
  levels: { high: number; low: number };
  past: Past[]; upcoming: Show[];
  validation: { similar: ValSum | null; cont: ValSum | null; rows_similar: ValRow[]; rows_cont: ValRow[] };
  weather_src: { src: string; base: string } | null;
  subway: { src: string; base: Record<string, number> };
  live: { id: string; url: string };
  surge_off: { q1: number; med: number; q3: number; min: number; max: number };
  live_log: { n: number; first: string | null; last: string | null };
}

export async function loadPark(): Promise<Park> {
  const r = await fetch(location.pathname.includes('/ops') ? '../park.json' : './park.json', { cache: 'no-cache' });
  if (!r.ok) throw new Error('park.json ' + r.status);
  return r.json();
}

export const fmt = (n: number) => Math.round(n).toLocaleString('ko-KR');
export const round10 = (n: number) => Math.round(n / 10) * 10;
export const md = (d: string) => `${+d.slice(5, 7)}/${+d.slice(8, 10)}`;
export type Level = 'high' | 'mid' | 'low';
export const level = (p: Park, n: number): Level => (n >= p.levels.high ? 'high' : n <= p.levels.low ? 'low' : 'mid');
export const levelWord: Record<Level, string> = { high: '많음', mid: '보통', low: '적음' };

/** 값이 최댓값의 80% 이상인 연속 칸 중 가장 긴 구간 [시작 index, 끝 index] */
export function peakRun(vals: number[]): [number, number] {
  const mx = Math.max(...vals);
  let best: [number, number] = [vals.indexOf(mx), vals.indexOf(mx)];
  let s = -1;
  vals.forEach((v, i) => {
    if (v >= 0.8 * mx) { if (s < 0) s = i; if (i - s > best[1] - best[0]) best = [s, i]; }
    else s = -1;
  });
  return best;
}
export const addMin = (hhmm: string, m: number) => {
  const t = (+hhmm.slice(0, 2) * 60 + +hhmm.slice(3)) + m;
  return `${String(Math.floor(((t % 1440) + 1440) % 1440 / 60)).padStart(2, '0')}:${String(((t % 60) + 60) % 60).padStart(2, '0')}`;
};

export async function liveParking(url: string): Promise<number | null> {
  try {
    const r = await fetch(url, { cache: 'no-store' });
    const j = await r.json();
    const v = Array.isArray(j) ? j[0]?.parking_sum : null;
    return typeof v === 'number' ? v : null;
  } catch { return null; }
}
