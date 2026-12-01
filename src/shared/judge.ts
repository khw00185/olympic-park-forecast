// 학교 맞춤 운동반 판정 규칙. 학교 맞춤 화면과 첫 화면의 예시가 같은 규칙으로 계산되게 한 곳에 둔다.
import { WD } from './ui';

export type Course = {
  c: string; no: string; sport: string; name: string; t0: string; t1: string; days: string; extra?: string; target: string; tg: string; fees: number[]; hide?: number;
  /** 화면용(파이프라인 tidy_names.py): 다듬은 이름, 대상 말, 나이, 자유 이용 요일을 나눈 요일(dd·dx)과 그 이름(xl). 판정은 원문 name·days 로 한다. */
  nm?: string; tl?: string; age?: string[]; dd?: string; dx?: string; xl?: string;
};
/** 화면에 보일 반 이름 */
export const showName = (c: Course) => c.nm || c.name;
/** 화면에 보일 요일: '화·목 · 토 자유수영' */
export const showDays = (c: Course) => {
  const x = c.dx ?? c.extra ?? '';
  return [...(c.dd ?? c.days)].join('·') + (x ? ` · ${[...x].join('·')} ${c.xl ?? '자유 이용'}` : '');
};
export type St = 'ok' | 'tight' | 'no';

export const KIND: Record<string, { svc: string; grades: number; len: number; lunchAfter: number; lunch: number }> = {
  초등학교: { svc: 'elsTimetable', grades: 6, len: 40, lunchAfter: 4, lunch: 50 },
  중학교: { svc: 'misTimetable', grades: 3, len: 45, lunchAfter: 4, lunch: 60 },
  고등학교: { svc: 'hisTimetable', grades: 3, len: 50, lunchAfter: 4, lunch: 60 },
};
/** 교시 수 → 끝나는 시각(분). 9시 시작, 쉬는 시간 10분, 4교시 뒤 점심. 학교마다 다르므로 화면에서 '추정'으로 적고 고칠 수 있게 한다. */
export function endMin(k: (typeof KIND)[string], p: number) {
  if (p <= 0) return 0;
  return 9 * 60 + p * k.len + (p - 1) * 10 + (p > k.lunchAfter ? k.lunch - 10 : 0);
}
export const hm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
export const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
/** 분 → '55분', '1시간 50분', '2시간'. */
export const dur = (n: number) => (n < 60 ? `${n}분` : `${Math.floor(n / 60)}시간${n % 60 ? ` ${n % 60}분` : ''}`);

/** 자유이용: 정해진 시작 시각에 맞춰 가는 수업이 아니라 운영 시간 안에 아무 때나 가는 반(헬스 매일 06:00~21:50, 스케이트 월자유 2시간 등). */
export const isFree = (c: Course) => toMin(c.t1) - toMin(c.t0) >= 100 && /자유|헬스|매일/.test(c.name);
/** 반 이름에 나이·학년 표기가 하나도 없는 반(대상 칸만 '청소년'). 신청 전에 확인이 필요해 아래로 내린다. */
export const noAge = (c: Course) => !/\d{2}\s*년|\d\s*세|세\s*이상|어린이|청소년|학생|초등|초\d|중등|중학|고등|중고|유아|아동|키즈|주니어/.test(c.name);
export const FREE_OK = 60; // 자유이용: 도착한 뒤 60분 넘게 남으면 여유, 30분 넘으면 빠듯
export const TIGHT = 30; // 이동·준비 시간을 빼고 남는 여유가 30분 미만이면 '빠듯'

/** 학년도 기준 출생연도. 1~2월은 앞 해 학년도. */
export function bornYear(y: number, m: number, kind: string, grade: number) {
  const ay = m <= 2 ? y - 1 : y;
  return kind === '초등학교' ? ay - 6 - grade : kind === '중학교' ? ay - 12 - grade : ay - 15 - grade;
}
/** 학생 출생연도와 반 이름의 나이 표기('19년생~14년생', '초등3~6' 등)가 맞는지. */
export function ageOk(c: Course, born: number, kind: string) {
  const el = kind === '초등학교';
  // 출생연도 범위: '19년생~14년생', '17년~08년생', '(19~14년생)', '19 ~ 14년생 ' 등(앞 숫자의 '년(생)'은 없어도 됨)
  const r = c.name.match(/(\d{2})\s*(?:년\s*생?)?\s*[~∼～\-–]\s*(\d{2})\s*년/);
  if (r) { const a = 2000 + Number(r[1]), z = 2000 + Number(r[2]); if (born < Math.min(a, z) || born > Math.max(a, z)) return false; }
  // 아래로만 막힌 표기: '13년생 이상', '13세이상(13년생)', '7세이상(19년생)' → 그 해나 그보다 먼저 태어난 학생만
  const lo = c.name.match(/(\d{2})\s*년\s*생\s*\)?\s*이상/) || c.name.match(/세\s*이상\s*[(/[]?\s*(\d{2})\s*년\s*생/);
  if (!r && lo && born > 2000 + Number(lo[1])) return false;
  const hasEl = /초등|초\d/.test(c.name), hasUp = /중등|중학|고등|중고/.test(c.name);
  if (!el && hasEl && !hasUp) return false;
  if (el && hasUp && !hasEl) return false;
  return true;
}

/** 요일별 하교 시각(분, 월~금)과 이동·준비 시간으로 한 반을 판정한다. wd < 0 이면 평일 수업이 없는 반(주말 반). */
export function judge(c: Course, ends: (number | null)[], mg: number) {
  const t = toMin(c.t0), free = isFree(c);
  let slack = Infinity, wd = -1, st: St;
  let fr: { days: number[]; all: boolean; min: number } | null = null;
  const wds = [...c.days].map((ch) => WD.indexOf(ch)).filter((i) => i >= 0 && i < 5 && ends[i] != null);
  if (free && wds.length) {
    // 자유이용: 시작 시각이 아니라 '하교 + 이동 뒤 도착해서 문 닫을 때까지 남는 시간'으로 본다.
    const rem = wds.map((i) => ({ i, r: toMin(c.t1) - Math.max(t, ends[i]! + mg) }));
    const use = rem.filter((x) => x.r >= TIGHT);
    const lo = use.reduce((a, x) => (x.r < a.r ? x : a), use[0] ?? rem[0]);
    fr = { days: use.map((x) => x.i), all: use.length === rem.length, min: use.length ? lo.r : 0 };
    wd = lo.i; slack = lo.r;
    st = !use.length ? 'no' : fr.all && fr.min >= FREE_OK ? 'ok' : 'tight';
  } else {
    wds.forEach((i) => { if (t - ends[i]! < slack) { slack = t - ends[i]!; wd = i; } });
    st = slack === Infinity || slack >= mg + TIGHT ? 'ok' : slack >= mg ? 'tight' : 'no';
  }
  // 묶음: 0 수업 / 1 자유이용 / 2 이름에 나이 표기 없음 / 3 못 감 / 4 주말만
  const g = wd < 0 ? 4 : st === 'no' ? 3 : c.tg !== 'all' && noAge(c) ? 2 : free ? 1 : 0;
  return { st, slack, wd, fr, free, g };
}
