import { Fragment, StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/ui.css';
import '../shared/brand.css';
import './school.css';
import { Landing } from './Landing';
import { Caret, Picker, WD, man, useJson, type Opt } from '../shared/ui';
import { Footer, Header, IArrow, ICheck, IChev, IData, ISchool, ISearch } from '../shared/brand';
import { neis, type School } from '../shared/neis';
import { KIND, ageOk, bornYear, dur, endMin, hm, judge, showDays, showName, toMin, type Course, type St } from '../shared/judge';

/** 강좌 상세로 갔다가 돌아왔을 때 보던 그대로(조건·펼침·스크롤) 보여 주려고 이 탭에만 잠깐 남긴다. */
type View = { sc: School; grade: number; margin: string; mode?: Mode; prep?: string; center: string | null; mixed: boolean; showNo: boolean; showWk: boolean; adj: number; y: number };
/** 학교 → 센터 이동 시간(분), /api/route */
type Mode = 'transit' | 'walk' | 'car';
type Route = { ok: boolean; src: string; modes: Mode[]; centers: Record<string, Partial<Record<Mode, number | null>>> };
const MODE_L: Record<Mode, string> = { transit: '대중교통', walk: '도보', car: '자동차' };
const PREP: Opt[] = [{ v: '0', label: '바로 출발' }, { v: '10', label: '10분' }, { v: '20', label: '20분' }];
/** 첫 화면(/)과 /school/ 둘 다 이 화면. 다른 화면·자료로 가는 경로의 기준. */
const BASE = /\/school\/?$/.test(location.pathname) ? '../' : './';
/** 공사 수강신청 페이지의 카드(/card/)에서 왔을 때: 머리·바닥 메뉴 없이 결과만, 돌아가기는 수강신청으로. */
const EMBED = new URLSearchParams(location.search).get('embed') === '1';
const SPM = 'https://www.ksponco.or.kr/spm';
const LESSON = 'https://www.ksponco.or.kr/spm/lesson/index.do';
if (EMBED) document.documentElement.classList.add('emb');
const V0: View | null = (() => { try { return JSON.parse(sessionStorage.getItem('schoolView') || 'null'); } catch { return null; } })();
/** 뒤로가기로 돌아왔거나, 상세의 '학교 맞춤 결과로' 버튼으로 왔을 때만 되살린다. */
const BACK = (performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined)?.type === 'back_forward' || (() => { try { const b = sessionStorage.getItem('schoolBack') === '1'; sessionStorage.removeItem('schoolBack'); return b; } catch { return false; } })();

type Center = { id: string; name: string; short: string };
type Data = { month: string; built: string; centers: Center[]; classes: Course[]; holidays?: string[] };
type Sched = { AA_YMD: string; EVENT_NM: string; SBTR_DD_SC_NM: string; [k: string]: string };
/** 사용자가 직접 고른 학교만 최근 목록(이 기기, 3곳)에 남긴다. 예전에 자동으로 다시 열던 저장값은 지운다. */
type Recent = { s: School; g: number };
function readRecent(): Recent[] {
  try { localStorage.removeItem('school'); localStorage.removeItem('grade'); return JSON.parse(localStorage.getItem('recentSchools') || '[]'); } catch { return []; }
}
function saveRecent(s: School, g: number): Recent[] {
  const next = [{ s, g }, ...readRecent().filter((x) => x.s.SD_SCHUL_CODE !== s.SD_SCHUL_CODE)].slice(0, 3);
  try { localStorage.setItem('recentSchools', JSON.stringify(next)); } catch { /* 기억 못 해도 그대로 */ }
  return next;
}

const ymd = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
const iso = (s: string) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
const md = (s: string) => `${Number(s.slice(4, 6))}.${Number(s.slice(6, 8))}`;
const wdOf = (s: string) => (new Date(iso(s) + 'T00:00:00').getDay() + 6) % 7;
const GK = ['ONE', 'TW', 'THREE', 'FR', 'FIV', 'SIX'];
/** 일정 이름에서 '(1일차)', '2일차' 같은 꼬리를 떼어 같은 일정끼리 묶는다. */
const evName = (n: string) => n.replace(/\s*[(\[]?\s*\d+\s*일\s*차\s*[)\]]?\s*$/, '').trim();
/** 같은 일정이 며칠 이어지면(주말이 끼어도, 3일 안쪽 간격) 한 덩어리로. */
function runsOf<T extends { AA_YMD: string; EVENT_NM: string; k: string }>(list: T[]): (T & { name: string; to?: string })[] {
  const t = (x: string) => Date.parse(iso(x));
  const out: (T & { name: string; to?: string })[] = [];
  for (const e of [...list].sort((a, b) => a.AA_YMD.localeCompare(b.AA_YMD))) {
    const name = evName(e.EVENT_NM);
    const p = out.find((x) => x.name === name && x.k === e.k && (t(e.AA_YMD) - t(x.to ?? x.AA_YMD)) / 864e5 <= 3);
    if (p) { if (e.AA_YMD > (p.to ?? p.AA_YMD)) p.to = e.AA_YMD; } else out.push({ ...e, name });
  }
  return out;
}
const span = (e: { AA_YMD: string; to?: string }) => (e.to ? `${md(e.AA_YMD)} ~ ${md(e.to)}` : md(e.AA_YMD));

// 공휴일(성탄절 등)은 학교 자료가 아니어도 아는 날이라 따로 뺀다. 나머지는 그 학교만의 날.
type Kind = 'holiday' | 'off' | 'exam' | 'trip' | 'vac' | 'etc';
/** NEIS 학사일정 이름 → 종류. 지난 시험 날 시간표를 보면 3교시로 끝났다(서현중 4·7·9월, 오마중 4·6·7·10월).
 *  그래서 시험·방학식류는 '일찍 끝나는 날'(수업에 갈 수 있음)이고, 빠질 수 있는 날은 하루 종일·늦게 끝나는 행사(trip)뿐이다. */
function kindOf(e: Sched): Kind {
  const n = e.EVENT_NM;
  if (e.SBTR_DD_SC_NM === '공휴일') return 'holiday';
  if (e.SBTR_DD_SC_NM === '휴업일' || /휴업|개교기념/.test(n)) return 'off';
  if (/방학식|종업식|졸업식|개학식|입학식|시업식/.test(n)) return 'vac';
  if (/지필|고사|정기시험|중간평가|기말평가/.test(n)) return 'exam';
  if (/체험학습|현장체험|직업체험|진로체험|수학여행|수련|캠프|야영|소풍|답사|축제|체육대회|운동회|한마당|음악제/.test(n) || (/[가-힣]{2,}제$/.test(n) && !/(문제|과제|경제|법제|체제)$/.test(n))) return 'trip';
  return 'etc';
}
const KLABEL: Record<Kind, string> = { holiday: '공휴일', off: '학교 쉬는 날', exam: '시험 · 일찍 끝남', trip: '종일 행사', vac: '일찍 끝남', etc: '' };
/** 일정 이름·내용이 '1,3학년 서현제', '3학년 2차 지필평가', 내용 '1,2학년'처럼 학년을 적었으면 그 학년만. */
function gradeOk(e: Sched, g: number) {
  if (!g) return true;
  for (const t of [e.EVENT_NM, e.EVENT_CNTNT || '']) {
    const m = t.match(/^\s*([1-6](?:\s*[,·]\s*[1-6])*)\s*학년/);
    if (m && !m[1].includes(String(g))) return false;
  }
  return true;
}
const MARGIN: Opt[] = [{ v: '30', label: '30분', sub: '걸어서 가까움' }, { v: '45', label: '45분' }, { v: '60', label: '1시간' }, { v: '90', label: '1시간 30분' }];
const GRP: Record<number, [string, string]> = {
  1: ['자유이용', '운영 시간 안에 아무 때나 가는 반이에요'],
  2: ['그 밖의 청소년 반', ''],
  3: ['못 가는 반', '하교가 늦어요'],
  4: ['주말 반', '학교 시간과 상관없이 갈 수 있어요'],
};
// 첫 예시: 화·목 7교시라 하교가 늦은 중학교(센터 근처 실제 학교). 누르면 NEIS 에서 그 학교를 바로 읽는다.
const EXAMPLES = [
  { label: '중학교 2학년', sub: '분당', code: '7551020', grade: 2 },
  { label: '중학교 1학년', sub: '일산', code: '7621026', grade: 1 },
  { label: '초등학교 3학년', sub: '송파', code: '7130128', grade: 3 },
];
const STL: Record<St, string> = { ok: '여유', tight: '빠듯', no: '못 감' };

function App() {
  const { data: d } = useJson<Data>(`${BASE}data/courses.json`);
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ total: number; rows: School[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  // 학교는 자동으로 다시 열지 않는다. 강좌 상세에서 뒤로 돌아온 때만 보던 결과를 되살린다.
  const b0 = BACK && V0?.sc && !location.search && !EMBED ? V0 : null;
  const [sc, setSc] = useState<School | null>(b0 ? b0.sc : null);
  const [grade, setGrade] = useState(b0 ? b0.grade : 0);
  const [mine, setMine] = useState(!!b0); // 사용자가 직접 고른 학교인가(예시 버튼은 아님)
  const [recent, setRecent] = useState<Recent[]>(readRecent);
  const [periods, setPeriods] = useState<(number | null)[] | null>(null);
  const [monthly, setMonthly] = useState(false); // 강좌 달 시간표로 정했나
  const [lateDays, setLateDays] = useState<string[]>([]); // 그 달 평소보다 늦게 끝나는 날(YYYYMMDD)
  const [sched, setSched] = useState<Sched[] | null>(null);
  const v0 = b0;
  const [margin, setMargin] = useState(v0?.margin ?? '30'); // 이동 시간을 못 받았을 때만 쓰는 선택
  const [mode, setMode] = useState<Mode | ''>(v0?.mode ?? '');
  const [prep, setPrep] = useState(v0?.prep ?? '10');
  const [route, setRoute] = useState<Route | null | undefined>(undefined); // undefined = 불러오는 중, null = 못 받음
  const [center, setCenter] = useState<string | null>(v0 ? v0.center : null); // null = 학교 주소로 자동
  const [mixed, setMixed] = useState(v0?.mixed ?? false);
  const [showNo, setShowNo] = useState(v0?.showNo ?? false);
  const [showWk, setShowWk] = useState(v0?.showWk ?? false);
  const [adj, setAdjRaw] = useState(v0?.adj ?? 0);
  const akey = sc ? `adj:${sc.SD_SCHUL_CODE}:${grade}` : '';
  // ±10분 맞춘 값은 그 학교·학년으로 이 기기에 기억(새로고침·다음 방문에도 그대로)
  useEffect(() => { if (!akey) return; try { setAdjRaw(Number(localStorage.getItem(akey) || 0)); } catch { setAdjRaw(0); } }, [akey]);
  const setAdj = (v: number) => { setAdjRaw(v); try { if (v) localStorage.setItem(akey, String(v)); else localStorage.removeItem(akey); } catch { /* 저장 못 해도 화면은 그대로 */ } };
  const restoreY = useRef(v0 ? v0.y : -1);
  const [sheet, setSheet] = useState('');
  const seq = useRef(0);

  const kind = sc ? KIND[sc.SCHUL_KND_SC_NM] : undefined;
  const tgs = sc?.SCHUL_KND_SC_NM === '초등학교' ? ['kids', 'teen'] : ['teen'];

  async function search(given?: string) {
    const name = (given ?? q).trim();
    if (name.length < 2) return;
    setBusy(true); setErr('');
    try { setFound(await neis<School>('schoolInfo', { SCHUL_NM: name })); } catch { setErr('학교 정보를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.'); }
    setBusy(false);
  }
  function choose(s: School, g = 0, own = true) {
    setSc(s); setGrade(g); setMine(own); setPeriods(null); setSched(null); setFound(null); setCenter(null); setShowNo(false);
    if (own) setRecent(saveRecent(s, g));
  }
  async function example(code: string, g: number) {
    setBusy(true); setErr('');
    try { const r = await neis<School>('schoolInfo', { SD_SCHUL_CODE: code }); if (r.rows[0]) choose(r.rows[0], g, false); } catch { setErr('학교 정보를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.'); }
    setBusy(false);
  }

  // 학교 주소로 가까운 센터를 고르되, 그 센터에 맞는 반(어린이·청소년)이 없으면 세 센터 모두.
  const autoCenter = useMemo(() => {
    if (!sc || !d) return '';
    const a = sc.ORG_RDNMA || '';
    const c = /고양|파주|김포/.test(a) ? 'ilsan' : /성남|용인|광주시|수원/.test(a) ? 'bundang' : /서울|하남|구리/.test(a) ? 'pool' : '';
    return c && d.classes.some((x) => x.c === c && !x.hide && tgs.includes(x.tg)) ? c : '';
  }, [sc, d]); // eslint-disable-line react-hooks/exhaustive-deps
  const ctr = center ?? autoCenter;

  // 시간표: 강좌는 한 달 단위로 등록하므로 강좌가 열리는 달의 평일 전부를 하루씩 불러 '전체 건수' = 그날 교시 수(1반 기준).
  // 요일마다 그 달 가장 흔한 교시 수(같으면 늦은 쪽)가 대표 → 시험·단축수업 주가 끌어내리지 않는다. 대표보다 많은 날은 '늦게 끝나는 날'.
  // 그 달 자료가 아직 없는 요일만 최근 3주로 채운다.
  useEffect(() => {
    if (!sc || !kind || !grade || !d) return;
    const my = ++seq.current;
    setPeriods(null); setLateDays([]); if (mine) setRecent(saveRecent(sc, grade));
    (async () => {
      const base = { ATPT_OFCDC_SC_CODE: sc.ATPT_OFCDC_SC_CODE, SD_SCHUL_CODE: sc.SD_SCHUL_CODE, GRADE: String(grade), CLASS_NM: '1' };
      const read = (days: Date[]) => Promise.all(days.map(async (day) => {
        try { const r = await neis(kind.svc, { ...base, ALL_TI_YMD: ymd(day) }); return { day: ymd(day), wd: (day.getDay() + 6) % 7, p: r.total ? Math.min(r.total, 7) : 0 }; } catch { return { day: ymd(day), wd: (day.getDay() + 6) % 7, p: 0 }; }
      }));
      const y = Number(d.month.slice(0, 4)), m = Number(d.month.slice(5, 7)), last = new Date(y, m, 0).getDate();
      const inMonth = Array.from({ length: last }, (_, i) => new Date(y, m - 1, i + 1)).filter((x) => x.getDay() % 6 !== 0);
      const got = (await read(inMonth)).filter((x) => x.p > 0);
      const mode = (ps: number[]) => { const c: Record<number, number> = {}; ps.forEach((x) => { c[x] = (c[x] || 0) + 1; }); return ps.length ? Number(Object.keys(c).sort((a, b) => c[+b] - c[+a] || +b - +a)[0]) : null; };
      const rep: (number | null)[] = [0, 1, 2, 3, 4].map((wd) => mode(got.filter((x) => x.wd === wd).map((x) => x.p)));
      const fromMonth = rep.filter((x) => x).length >= 4;
      if (rep.some((x) => !x)) {
        const now = new Date(), recent: Date[] = [];
        for (let k = 1; k <= 21; k++) { const x = new Date(now); x.setDate(now.getDate() - k); if (x.getDay() % 6 !== 0) recent.push(x); }
        const r2 = (await read(recent)).filter((x) => x.p > 0);
        rep.forEach((v, wd) => { if (!v) rep[wd] = mode(r2.filter((x) => x.wd === wd).map((x) => x.p)); });
      }
      if (my === seq.current) {
        setPeriods(rep); setMonthly(fromMonth);
        setLateDays(got.filter((x) => rep[x.wd] && x.p > rep[x.wd]!).map((x) => x.day));
      }
    })();
  }, [sc, grade, d?.month]); // eslint-disable-line react-hooks/exhaustive-deps

  // 학교 → 세 센터 이동 시간(도보·대중교통·자동차). 서버가 키를 들고 부르고 학교별로 캐시한다.
  useEffect(() => {
    if (!sc) return;
    let dead = false; setRoute(undefined);
    const q = new URLSearchParams({ code: sc.SD_SCHUL_CODE, addr: sc.ORG_RDNMA || '', name: sc.SCHUL_NM });
    fetch(`${BASE}api/route?${q}&v=4`).then((r) => (r.ok ? r.json() : null)).then((j: Route | null) => { if (!dead) setRoute(j && j.ok ? j : null); }).catch(() => { if (!dead) setRoute(null); });
    return () => { dead = true; };
  }, [sc]);

  // 학사일정: 강좌가 열리는 달. 한 주씩 나눠 부른다(5줄 제한, 넘치면 반으로 쪼갬).
  useEffect(() => {
    if (!sc || !d) return;
    let dead = false; setSched(null);
    (async () => {
      const y = Number(d.month.slice(0, 4)), m = Number(d.month.slice(5, 7));
      const lastDay = new Date(y, m, 0).getDate();
      const base = { ATPT_OFCDC_SC_CODE: sc.ATPT_OFCDC_SC_CODE, SD_SCHUL_CODE: sc.SD_SCHUL_CODE };
      const p2 = (n: number) => String(n).padStart(2, '0');
      const all: Sched[] = [];
      const range = async (a: number, b: number) => {
        try {
          const r = await neis<Sched>('SchoolSchedule', { ...base, AA_FROM_YMD: `${y}${p2(m)}${p2(a)}`, AA_TO_YMD: `${y}${p2(m)}${p2(b)}` });
          if (r.total > r.rows.length && b > a) { const mid = Math.floor((a + b) / 2); await range(a, mid); await range(mid + 1, b); } else all.push(...r.rows);
        } catch { /* 그 주는 건너뜀 */ }
      };
      const weeks: [number, number][] = [];
      for (let a = 1; a <= lastDay; a += 7) weeks.push([a, Math.min(lastDay, a + 6)]);
      await Promise.all(weeks.map(([a, b]) => range(a, b)));
      if (!dead) setSched(all.sort((x, z) => x.AA_YMD.localeCompare(z.AA_YMD)));
    })();
    return () => { dead = true; };
  }, [sc, d]);

  const ends = useMemo(() => (kind && periods ? periods.map((p) => (p ? endMin(kind, p) + adj : null)) : null), [kind, periods, adj]);
  // 평일 일정만, 그 학년에 해당하는 것만(토요휴업일은 뺌)
  const evs = useMemo(() => (sched ?? []).filter((e) => e.EVENT_NM !== '토요휴업일' && wdOf(e.AA_YMD) < 5 && (!grade || e[`${GK[grade - 1]}_GRADE_EVENT_YN`] !== 'N') && gradeOk(e, grade)).map((e) => ({ ...e, k: kindOf(e) })), [sched, grade]);
  const own = evs.filter((e) => e.k !== 'holiday');
  const hol = evs.filter((e) => e.k === 'holiday');
  const ownRuns = useMemo(() => runsOf(own), [own]); // eslint-disable-line react-hooks/exhaustive-deps

  // 이동 수단: 고른 것 → 대중교통 → 자동차
  const md0: Mode | '' = !route ? '' : mode && route.modes.includes(mode) ? mode
    : route.modes.includes('transit') ? 'transit'
    : route.modes.includes('car') ? 'car' : route.modes[0];
  const result = useMemo(() => {
    if (!d || !ends || !sc) return null; // 이동 시간은 도착하는 대로 다시 계산(그동안은 기본 이동 시간)
    const mgOf = (cid: string) => {
      const t = route && md0 ? route.centers[cid]?.[md0] : null;
      return t != null ? t + Number(prep) : Number(margin);
    };
    const y = Number(d.month.slice(0, 4)), m = Number(d.month.slice(5, 7)), lastDay = new Date(y, m, 0).getDate();
    const cnt = [0, 0, 0, 0, 0, 0, 0];
    const off = new Set(d.holidays ?? []); // 공휴일은 수업 없음
    for (let i = 1; i <= lastDay; i++) if (!off.has(`${d.month}-${String(i).padStart(2, '0')}`)) cnt[(new Date(y, m - 1, i).getDay() + 6) % 7]++;
    // 학생 출생연도(학년도 기준)와 반 이름의 나이 표기('19년생~14년생', '초등3~6' 등)가 안 맞는 반은 뺀다.
    const born = bornYear(y, m, sc.SCHUL_KND_SC_NM, grade);
    const cand = d.classes.filter((c) => !c.hide && c.t0 && c.days && (tgs.includes(c.tg) || (mixed && c.tg === 'all')) && (!ctr || c.c === ctr));
    const pool = cand.filter((c) => ageOk(c, born, sc.SCHUL_KND_SC_NM));
    const out = pool.map((c) => {
      const mg = mgOf(c.c);
      const j = judge(c, ends, mg);
      // 이동만 1시간 30분이 넘는 센터는 평일엔 못 가는 반으로
      const tm = route && md0 ? route.centers[c.c]?.[md0] : undefined; // null = 그 수단 경로 없음(너무 멂)
      const far = route && md0 ? tm == null || tm > 90 : false;
      const { slack, wd, fr } = j;
      const st: St = far && j.wd >= 0 ? 'no' : j.st;
      const g = far && j.wd >= 0 ? 3 : j.g;
      const total = [...c.days].reduce((a, ch) => a + (cnt[WD.indexOf(ch)] ?? 0), 0);
      const on = (k: (typeof evs)[number]) => c.days.includes(WD[wdOf(k.AA_YMD)]);
      const hit = own.filter((e) => e.k === 'trip' && on(e)); // 빠질 수 있는 날: 종일·늦게 끝나는 행사만
      const early = own.filter((e) => (e.k === 'exam' || e.k === 'vac') && on(e)); // 일찍 끝나는 날: 갈 수 있음
      const hday = hol.filter(on);
      const lateOn = lateDays.filter((x) => c.days.includes(WD[wdOf(x)])); // 평소보다 늦게 끝나는 날
      return { ...c, st, slack, wd, total, hit, early, hday, lateOn, fr, g, mg, far };
    });
    const rank = { ok: 0, tight: 1, no: 2 };
    out.sort((a, b) => a.g - b.g || rank[a.st] - rank[b.st] || a.c.localeCompare(b.c) || a.t0.localeCompare(b.t0) || a.name.localeCompare(b.name));
    return { list: out, aged: cand.length - pool.length, n: { wk: out.filter((x) => x.g === 4).length, ok: out.filter((x) => x.st === 'ok' && x.g < 3).length, tight: out.filter((x) => x.st === 'tight' && x.g < 3).length, no: out.filter((x) => x.g === 3).length, free: out.filter((x) => x.g === 1).length, noage: out.filter((x) => x.g === 2).length } };
  }, [d, ends, sc, grade, margin, ctr, mixed, evs, lateDays, route, md0, prep]); // eslint-disable-line react-hooks/exhaustive-deps

  const mon = d ? `${Number(d.month.slice(5, 7))}월` : '';
  const cname = (id: string) => d?.centers.find((c) => c.id === id)?.short ?? id;
  const centerOpts: Opt[] = [{ v: '', label: '세 센터 모두' }, ...(d?.centers ?? []).map((c) => ({ v: c.id, label: c.short }))];
  const shown = result ? result.list.filter((c) => (c.g === 4 ? showWk : c.g === 3 ? showNo : true)) : [];

  // 첫 화면에서 넘어온 주소: ?q=학교이름(바로 찾기), ?ex=학교코드&g=학년(예시 바로 열기)
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    const ex = p.get('ex'), name = (p.get('q') || '').trim();
    if (ex) { setSc(null); example(ex, Number(p.get('g') || 0)); } else if (name.length >= 2) { setSc(null); setQ(name); search(name); }
    if (ex || name) history.replaceState(null, '', location.pathname + (EMBED ? '?embed=1' : ''));
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const go = result ? result.n.ok + result.n.tight : 0;

  // 상세에서 돌아왔으면 목록이 다 그려진 뒤(학사일정까지) 보던 자리로
  useEffect(() => {
    if (restoreY.current < 0 || !result || !sched) return;
    const y = restoreY.current; restoreY.current = -1;
    requestAnimationFrame(() => window.scrollTo(0, y));
  }, [result, sched]);
  const remember = () => {
    if (!sc) return;
    const v: View = { sc, grade, margin, mode: mode || undefined, prep, center, mixed, showNo, showWk, adj, y: window.scrollY };
    try { sessionStorage.setItem('schoolView', JSON.stringify(v)); } catch { /* 저장 못 해도 이동은 그대로 */ }
  };
  const pct = (n: number) => (result && result.list.length ? `${(n / result.list.length) * 100}%` : '0%');
  const who = sc?.SCHUL_KND_SC_NM === '초등학교' ? '어린이·청소년' : '청소년';

  return (
    <div className="sch">
      {EMBED ? (
        <>
          <a className="eback" href={SPM}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M19 12H5M11 6l-6 6 6 6" /></svg>수강신청으로 돌아가기</a>
          <div className="wrap narrow etitle"><p>올림픽수영장 · 일산 · 분당 스포츠센터</p><h1>학교 끝나고 갈 수 있는 반</h1></div>
        </>
      ) : <Header home={BASE} />}

      {!sc && !found && !EMBED && (
        <Landing c={d as unknown as Parameters<typeof Landing>[0]['c']} busy={busy} onSearch={(n) => { setQ(n); search(n); }} below={<>
          {recent.length > 0 && (
            <div className="recent">
              <p>최근 찾은 학교</p>
              <div className="chips">
                {recent.map((x) => <button key={x.s.SD_SCHUL_CODE} className="chip" onClick={() => choose(x.s, x.g)}>{x.s.SCHUL_NM}{x.g ? ` ${x.g}학년` : ''}</button>)}
              </div>
            </div>
          )}
          {err && <p className="warn">{err}</p>}
        </>} />
      )}
      {!sc && EMBED && busy && !found && <main className="wrap narrow"><div className="hold"><span className="spin" /><b>학교를 불러오고 있어요</b></div></main>}
      {!sc && (found || (EMBED && !busy)) && (
        <main className="wrap narrow find">
          <p className="step">학교 맞춤 운동반 <i>1 / 2</i></p>
          <h1>다니는 학교를<br />알려 주세요</h1>
          <p className="lead">학교 시간표에 맞춰, 수업 끝나고 다닐 수 있는 반만 골라 드려요.</p>
          <form className="ask" onSubmit={(e) => { e.preventDefault(); search(); }}>
            <label className="in"><ISearch /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="학교 이름" inputMode="search" enterKeyHint="search" aria-label="학교 이름" /></label>
            <button className="bt pri" disabled={busy || q.trim().length < 2}>{busy ? '찾는 중' : '찾기'}</button>
          </form>
          {!found && recent.length > 0 && (
            <div className="recent">
              <p>최근 찾은 학교</p>
              <div className="chips">
                {recent.map((x) => <button key={x.s.SD_SCHUL_CODE} className="chip" onClick={() => choose(x.s, x.g)}>{x.s.SCHUL_NM}{x.g ? ` ${x.g}학년` : ''}</button>)}
              </div>
            </div>
          )}
          {err && <p className="warn">{err}</p>}
          {found && found.rows.length === 0 && <p className="warn">그 이름의 학교가 없어요. 줄임말 대신 &lsquo;OO중학교&rsquo;처럼 전체 이름으로 넣어 보세요.</p>}
          {found && found.rows.length > 0 && (
            <ul className="slist">
              {found.rows.filter((s) => KIND[s.SCHUL_KND_SC_NM]).map((s) => (
                <li key={s.SD_SCHUL_CODE}><button onClick={() => choose(s)}><span className="ic"><ISchool /></span><span><b>{s.SCHUL_NM}</b><small>{s.ORG_RDNMA}</small></span><IChev /></button></li>
              ))}
              {found.total > found.rows.length && <li className="more">같은 이름이 {found.total}곳이에요. 이름을 더 길게 넣어 주세요.</li>}
            </ul>
          )}
          {!found && !EMBED && (
            <>
              <h2 className="sub">센터 근처 학교로 먼저 보기</h2>
              <ul className="slist">
                {EXAMPLES.map((x) => (
                  <li key={x.code}><button disabled={busy} onClick={() => example(x.code, x.grade)}><span className="ic"><ISchool /></span><span><b>{x.label}</b><small>{x.sub} · 이번 주 실제 시간표로</small></span><IChev /></button></li>
                ))}
              </ul>
              <ul className="assure">
                <li><ICheck />가입·로그인 없이 바로</li>
                <li><ICheck />교육부 NEIS 시간표·학사일정</li>
                <li><ICheck />{mon || '이번 달'} 올림픽수영장·일산·분당 수업표</li>
              </ul>
            </>
          )}
        </main>
      )}

      {sc && kind && (
        <main>
          <div className="who">
            <div className="wrap narrow">
              <button className="scbar" onClick={() => { setSc(null); setQ(''); }}>
                <span className="ic"><ISchool /></span>
                <span><b>{sc.SCHUL_NM}</b><small>{sc.ORG_RDNMA}</small></span><em>학교 바꾸기</em>
              </button>
              <div className="grades" role="group" aria-label="학년">
                {Array.from({ length: kind.grades }, (_, i) => (
                  <button key={i} aria-pressed={grade === i + 1} onClick={() => setGrade(i + 1)}>{i + 1}학년</button>
                ))}
              </div>
            </div>
          </div>

          <div className="wrap narrow">
            {!grade && <div className="hold"><p className="step">학교 맞춤 운동반 <i>2 / 2</i></p><b>몇 학년인가요?</b>학년마다 끝나는 시각이 달라요.</div>}
            {grade > 0 && !periods && <div className="hold"><span className="spin" /><b>{mon} 시간표를 읽고 있어요</b>교육부 NEIS에서 바로 가져와요.</div>}

            {grade > 0 && periods && ends && (
              <>
                {result && (
                  <section className="sum">
                    <p className="k">{sc.SCHUL_NM} {grade}학년 · {mon} {who} 반 {result.list.length}개 가운데</p>
                    <h1>평일 하교 뒤 갈 수 있는 반 <strong className="num">{go}</strong>개</h1>
                    {result.list.length > 0 && (
                      <>
                        <div className="bar" aria-hidden="true"><i className="ok" style={{ width: pct(result.n.ok) }} /><i className="tight" style={{ width: pct(result.n.tight) }} /><i className="no" style={{ width: pct(result.n.no) }} /><i className="wk" style={{ width: pct(result.n.wk) }} /></div>
                        <ul className="leg num">
                          <li className="ok"><i />여유 <b>{result.n.ok}</b></li>
                          <li className="tight"><i />빠듯 <b>{result.n.tight}</b></li>
                          <li className="no"><i />못 감 <b>{result.n.no}</b></li>
                          {result.n.wk > 0 && <li className="wk"><i />주말 반 <b>{result.n.wk}</b></li>}
                        </ul>
                      </>
                    )}
                  </section>
                )}

                <section className="blk">
                  <h2>{monthly ? `${mon} ` : ''}요일별 하교 시각</h2>
                  <div className="week">
                    {ends.slice(0, 5).map((e, i) => (
                      <div key={i} className={`${e ? '' : 'na'} ${periods[i] === 7 ? 'late' : ''}`}><span>{WD[i]}</span><b className="num">{e ? hm(e) : '–'}</b><small>{periods[i] ? `${periods[i]}교시` : '수업 없음'}</small></div>
                    ))}
                  </div>
                  <div className="adj">
                    <button onClick={() => setAdj(adj - 10)} aria-label="10분 이르게">−10분</button>
                    <span>{adj === 0 ? '하교 시각 맞추기' : `${adj > 0 ? '+' : ''}${adj}분 맞춤`}</span>
                    <button onClick={() => setAdj(adj + 10)} aria-label="10분 늦게">+10분</button>
                  </div>
                </section>

                {sched && (
                  <section className="blk">
                    <h2>{mon} 이 학교 일정 <span>NEIS 학사일정</span></h2>
                    {own.length > 0 ? (
                      <ul className="evs">
                        {ownRuns.map((e, i) => (
                          <li key={i} className={e.k}><span className="num">{e.to ? `${md(e.AA_YMD)} ~ ${md(e.to)}` : `${md(e.AA_YMD)} ${WD[wdOf(e.AA_YMD)]}`}</span><b>{e.name}</b>{KLABEL[e.k] && <em>{KLABEL[e.k]}</em>}</li>
                        ))}
                      </ul>
                    ) : <p className="hint">{mon}에 평일 학교 행사·시험·휴업일이 없어요.</p>}
                    {hol.length > 0 && <p className="hint">공휴일 {hol.map((e) => `${md(e.AA_YMD)} ${e.EVENT_NM}`).join(' · ')}</p>}
                  </section>
                )}

                {result && (
                  <section className="blk list">
                    <h2>갈 수 있는 반</h2>
                    {route && md0 && (
                      <div className="modes" role="group" aria-label="이동 수단">
                        {route.modes.map((m) => {
                          const ts = (ctr ? [ctr] : Object.keys(route.centers)).map((id) => route.centers[id]?.[m]).filter((x): x is number => x != null);
                          return (
                            <button key={m} aria-pressed={m === md0} onClick={() => setMode(m)}>
                              <b>{MODE_L[m]}</b>
                              <small className="num">{ts.length ? (ctr ? dur(ts[0]) : `${dur(Math.min(...ts))}부터`) : '–'}</small>
                            </button>
                          );
                        })}
                      </div>
                    )}
                    {route && md0 && !ctr && (
                      <p className="mtimes num">{Object.keys(route.centers).filter((id) => route.centers[id]?.[md0] != null).map((id) => `${cname(id)} ${dur(route.centers[id][md0]!)}`).join(' · ')}</p>
                    )}
                    <div className="chips opts">
                      {route === undefined ? (
                        <span className="chip loading">이동 시간 찾는 중</span>
                      ) : route && md0 ? (
                        <button className="chip set" onClick={() => setSheet('prep')}>출발 준비 {PREP.find((m) => m.v === prep)!.label}<Caret /></button>
                      ) : (
                        <button className="chip set" onClick={() => setSheet('margin')}>학교에서 센터까지 {MARGIN.find((m) => m.v === margin)!.label}<Caret /></button>
                      )}
                      <button className={`chip ${ctr ? 'set' : ''}`} onClick={() => setSheet('center')}>{ctr ? cname(ctr) : '세 센터 모두'}<Caret /></button>
                      <button className="chip" aria-pressed={mixed} onClick={() => setMixed(!mixed)}>성인과 함께 듣는 반도</button>
                    </div>
                    {route && route.src !== 'kakao' && <p className="mtimes">길찾기 <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">© OpenStreetMap</a></p>}
                    <div className="clist">
                      {shown.map((c, idx) => (<Fragment key={c.c + c.no}>
                        {(idx === 0 ? c.g > 0 : shown[idx - 1].g !== c.g) && GRP[c.g] && <h3 className="grp">{GRP[c.g][0]} <span>{GRP[c.g][1]}</span></h3>}
                        {(() => { const body = (<>
                          <div className="ct num">{c.t0}<small>~{c.t1}</small></div>
                          <div className="cb">
                            <b>{showName(c)}</b>
                            <span>{cname(c.c)} · {showDays(c)}{c.age?.length ? ` · ${c.age.join(' · ')}` : ''}{c.fees.length ? ` · ${man(c.fees[0])}원` : ''}</span>
                            <span className="why">
                              <i className={`stt ${c.st}`}>{STL[c.st]}</i>
                              {c.wd < 0 ? '주말 반'
                                : c.far && md0 ? (route!.centers[c.c]?.[md0] == null ? (md0 === 'walk' ? '걸어서 가기엔 너무 멀어요' : md0 === 'transit' ? '대중교통 경로가 없어요' : '차로 가는 경로가 없어요') : `${md0 === 'transit' ? '대중교통으로' : md0 === 'walk' ? '걸어서' : '차로'} ${dur(route!.centers[c.c]![md0]!)} 걸려요`)
                                : c.fr ? (c.fr.days.length
                                  ? `${c.fr.all ? '' : `${c.fr.days.map((i) => WD[i]).join('·')}만 · `}${WD[c.wd]} ${hm(Math.max(toMin(c.t0), ends[c.wd]! + c.mg))} 도착 → ${c.t1}까지 ${dur(c.fr.min)}`
                                  : `도착하면 ${c.t1} 마감까지 30분이 안 남아요`)
                                : c.slack >= c.mg ? `${WD[c.wd]} ${hm(ends[c.wd]!)} 하교 → ${hm(ends[c.wd]! + c.mg)} 도착, ${dur(c.slack - c.mg) === '0분' ? '바로' : `${dur(c.slack - c.mg)} 뒤`} 시작` : `${WD[c.wd]} ${hm(ends[c.wd]!)} 하교 → ${hm(ends[c.wd]! + c.mg)} 도착, 수업 시작 ${c.t0}`}
                            </span>
                            {c.hit.length > 0 && !c.fr && (
                              <span className="hits">
                                <strong>{mon} 수업 {c.total}회 중 학교 종일 행사와 겹칠 수 있는 날 {c.hit.length}회</strong>
                                {runsOf(c.hit).map((h, i) => <em key={i} className={h.k}>{span(h)} {h.name}</em>)}
                              </span>
                            )}
                            {c.hit.length === 0 && sched && !c.fr && <span className="hits none">{mon} 수업 {c.total}회, 학교 종일 행사와 겹치는 날 없음</span>}
                            {c.early.length > 0 && !c.fr && <span className="hits none">{[...new Set(c.early.map((h) => (h.k === 'exam' ? '시험' : evName(h.EVENT_NM))))].join('·')} 날({runsOf(c.early).map(span).join(' · ')})은 학교가 일찍 끝나요</span>}
                            {c.lateOn.length > 0 && <span className="hits none">평소보다 늦게 끝나는 날 {c.lateOn.map(md).join(" · ")}</span>}
                          </div>
                        </>);
                        return EMBED ? (
                          <div className={`ccard ecard ${c.st}`}>
                            <div className="erow">{body}</div>
                            {c.g < 3 && <div className="eapply">
                              <p className="efind-h">신청 화면에서 이 반을 고르세요</p>
                              <dl className="efind">
                                <div><dt>센터</dt><dd>{d?.centers.find((x) => x.id === c.c)?.name ?? cname(c.c)}</dd></div>
                                <div><dt>종목</dt><dd>{c.sport}</dd></div>
                                <div><dt>요일</dt><dd>{showDays(c)}</dd></div>
                                <div><dt>시간</dt><dd className="num">{c.t0}~{c.t1}</dd></div>
                              </dl>
                              <a className="eapply-bt" href={LESSON} target="_blank" rel="noopener">공사 수강신청에서 이 반 신청하기<IArrow /></a>
                            </div>}
                          </div>
                        ) : (
                          <a className={`ccard ${c.st}`} href={`${BASE}class/?c=${c.c}&from=school#${encodeURIComponent(`c=${c.c}-${c.no}`)}`} onClick={remember}>
                            {body}
                            <IChev />
                          </a>
                        ); })()}
                      </Fragment>))}
                      {result.n.no > 0 && <button className="morebtn" onClick={() => setShowNo(!showNo)}>{showNo ? '못 가는 반 접기' : `하교가 늦어 못 가는 반 ${result.n.no}개 보기`}</button>}
                      {result.n.wk > 0 && <button className="morebtn" onClick={() => setShowWk(!showWk)}>{showWk ? '주말 반 접기' : `주말 반 ${result.n.wk}개 보기`}</button>}
                      {result.list.length > 0 && result.list.every((c) => c.g >= 3) && md0 && <div className="hold"><b>{md0 === 'transit' ? '대중교통으로는' : md0 === 'walk' ? '걸어서는' : '차로는'} 평일에 다닐 수 있는 반이 없어요</b>다른 이동 수단을 골라 보세요.</div>}
                      {result.list.length === 0 && <div className="hold"><b>맞는 반이 없어요</b>&lsquo;성인과 함께 듣는 반도&rsquo;를 켜거나 센터를 바꿔 보세요.</div>}
                    </div>
                  </section>
                )}

                {!EMBED && <section className="basis">
                  <h2>이 결과는 이렇게 나왔어요</h2>
                  <ul>
                    <li><ISchool /><span><b>교육부 학교 시간표·학사일정</b>NEIS에서 이 학교의 이번 주 시간표와 {mon} 학사일정을 바로 불러와요.</span></li>
                    <li><IData /><span><b>한국체육산업개발 공식 수업 정보</b>올림픽수영장·일산·분당 스포츠센터의 {mon} 수업을 매일 아침 새로 받아요.</span></li>
                  </ul>
                </section>}
              </>
            )}
          </div>
        </main>
      )}

      {!EMBED && <Footer base={BASE} built={d?.built} />}

      {sheet === 'prep' && <Picker title="출발 전 준비 시간" opts={PREP} value={prep} onPick={setPrep} onClose={() => setSheet('')} />}
      {sheet === 'margin' && <Picker title="학교에서 센터까지" opts={MARGIN} value={margin} onPick={setMargin} onClose={() => setSheet('')} />}
      {sheet === 'center' && <Picker title="어느 센터" opts={centerOpts} value={ctr} onPick={setCenter} onClose={() => setSheet('')} />}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
