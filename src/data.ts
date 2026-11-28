// 자료: 파이프라인(pipeline/build.py)이 매일 만드는 public/data-v2.js(window.V2)와 status.json 을 실행 중에 읽는다.
// 화면 코드는 빌드 결과물에 숫자를 굽지 않는다. 자료 파일만 바뀌어도 화면이 따라 바뀐다.

export type Lvl = 0 | 1 | 2;
export interface Ev { v: string; venue: string; t: string; title: string; seq: string; run: number }
export interface FcDay { d: string; wd: string; dt: 'wd' | 'fri' | 'sat' | 'sun' | 'hol'; cls: string; pred: number; lo: number; hi: number; usual: number; mj: number; ratio: number; rlo: number; rhi: number; lvl: Lvl; ev: Ev[] }
export interface CalDay { d: string; cls: string; pred: number; actual?: number; lvl: Lvl; past: number; over?: number; hol: number; mj: number; ev: Ev[] }
export interface Daily { d: string; a: number; p: number; b: number; w: number; c: string }
export interface Spike { d: string; wd: string; a: number; p: number; hi: number; c: string; x: number }
export interface PostDay { d: string; wd: string; t: string; p: number; lo: number; hi: number; a: number; x5: number; x9: number; x8: number }
export interface Post { seq: string; title: string; days: PostDay[] }
export interface Demand { d: string; wd: string; key: string; n: number; basis: string; extra: number; none: number; idx: number }
export interface Prof { [k: string]: number[] | number | string }
export interface Hourly {
  hours: number[];
  grp: Record<'off' | 'fri', Prof & { nDome: number; nNone: number; years?: string }>;
  bystart: Record<string, { n: number; nOff: number; on: number[]; mc: number[]; off: number[]; peakLo: number; peakHi: number }>;
  late?: { op: { base: number; dome: number }; mc: { base: number; dome: number } };
}
export interface ClsScore { n: number; d: number; b: number; w: number; maeD: number; maeW: number }
export interface Score {
  n: number; mean: number; d: number; dMae: number; b: number; bMae: number; w: number; wMae: number; k: number; kMae: number;
  cov: number; covN: number; domeCov: number; domeCovN: number; bycls: Record<'dome' | 'small' | 'none', ClsScore>;
  bymon: { m: number; d: number; b: number; w: number }[]; week: number;
}
export interface V2 {
  lag: number; base: string; cut: string;
  /** 예시일(site.config.json exampleDate)이 있는 달 1일부터 빌드일+45일까지 날마다(일정·요일구분). 화면은 진짜 오늘(한국 시간)로 연다 */
  days?: FcDay[]; today?: string; hol26?: string[]; T: number[]; score: Score; forecast: FcDay[]; cal: CalDay[]; daily: Daily[]; spikes: Spike[]; post: Post[];
  stx: Record<'l5' | 'l8' | 'l9' | 'hs', { extra: number; mean: number }>;
  /** 토·일만: 2026 돔 공연 토·일 하루 승차 - 같은 요일 돔·핸드볼 없는 토·일 가운데값(가운데값). n=돔 날 수, nb=비교일 수 */
  stxWe: Record<'l5' | 'l8' | 'l9' | 'hs', { extra: number; n: number; nb: Record<string, number> }>; demand: Demand[]; demMax: number; hourly: Hourly;
  swim: Record<string, Record<string, number>>; swimN: number; swimMon: string; spc: Record<string, Record<string, number>>;
  weather: Record<string, { rain: number; tmax: number; tmin: number }>; notices: { title: string; d: string; url: string }[];
  park: { hours: number[]; wd: number[][]; wdN: number; maxOther: number; maxEv: Record<string, number> };
}
export interface Status { build_time: string; ref: string; base: string; data_as_of: Record<string, string | null>; failed: { id: string; name: string; data_as_of: string | null }[] }

declare global { interface Window { V2?: V2; OLLPARK?: { ASK_WORKER_URL?: string } } }

function script(src: string): Promise<void> {
  return new Promise((ok, no) => {
    const s = document.createElement('script');
    s.src = src; s.onload = () => ok(); s.onerror = () => no(new Error('load ' + src));
    document.head.appendChild(s);
  });
}

export interface Loaded { V: V2; status: Status | null; workerUrl: string }

/** root: 자료 파일이 있는 곳(관람객 앱 '.', 운영자 앱 '..'). */
export async function loadAll(root: string): Promise<Loaded> {
  const [, status] = await Promise.all([
    script(`${root}/data-v2.js`),
    fetch(`${root}/status.json`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : null)).catch(() => null),
    script(`${root}/config.js`).catch(() => undefined),
  ]);
  if (!window.V2) throw new Error('data-v2.js 에 V2 가 없음');
  return { V: window.V2, status, workerUrl: (window.OLLPARK && window.OLLPARK.ASK_WORKER_URL) || '' };
}
