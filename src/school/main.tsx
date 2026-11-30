import { Fragment, StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/ui.css';
import '../shared/brand.css';
import './school.css';
import { Caret, Picker, WD, man, useJson, type Opt } from '../shared/ui';
import { Footer, Header, IArrow, ICheck, IChev, IClock, IData, ISchool, ISearch } from '../shared/brand';

type Course = { c: string; no: string; sport: string; name: string; t0: string; t1: string; days: string; target: string; tg: string; fees: number[]; hide?: number };
type Center = { id: string; name: string; short: string };
type Data = { month: string; built: string; centers: Center[]; classes: Course[] };
type School = { ATPT_OFCDC_SC_CODE: string; SD_SCHUL_CODE: string; SCHUL_NM: string; SCHUL_KND_SC_NM: string; ORG_RDNMA: string; LCTN_SC_NM: string };
type Sched = { AA_YMD: string; EVENT_NM: string; SBTR_DD_SC_NM: string; [k: string]: string };

const NEIS = 'https://open.neis.go.kr/hub/';
/** 교육부 NEIS 공개 API. 인증키 없이 부르면 한 번에 5줄까지만 주므로, 줄 대신 '전체 건수'를 읽거나 날짜를 좁혀 부른다. */
async function neis<T>(svc: string, q: Record<string, string>): Promise<{ total: number; rows: T[] }> {
  const u = NEIS + svc + '?' + new URLSearchParams({ Type: 'json', pIndex: '1', pSize: '5', ...q });
  const j = await fetch(u).then((r) => r.json());
  const b = j[svc];
  if (!b) return { total: 0, rows: [] };
  return { total: b[0].head[0].list_total_count as number, rows: (b[1]?.row ?? []) as T[] };
}

const KIND: Record<string, { svc: string; grades: number; len: number; lunchAfter: number; lunch: number }> = {
  초등학교: { svc: 'elsTimetable', grades: 6, len: 40, lunchAfter: 4, lunch: 50 },
  중학교: { svc: 'misTimetable', grades: 3, len: 45, lunchAfter: 4, lunch: 60 },
  고등학교: { svc: 'hisTimetable', grades: 3, len: 50, lunchAfter: 4, lunch: 60 },
};
/** 교시 수 → 끝나는 시각(분). 9시 시작, 쉬는 시간 10분, 4교시 뒤 점심. 학교마다 다르므로 화면에서 '추정'으로 적고 고칠 수 있게 한다. */
function endMin(k: (typeof KIND)[string], p: number) {
  if (p <= 0) return 0;
  return 9 * 60 + p * k.len + (p - 1) * 10 + (p > k.lunchAfter ? k.lunch - 10 : 0);
}
const hm = (m: number) => `${Math.floor(m / 60)}:${String(m % 60).padStart(2, '0')}`;
const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const ymd = (d: Date) => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
const iso = (s: string) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
const md = (s: string) => `${Number(s.slice(4, 6))}.${Number(s.slice(6, 8))}`;
const wdOf = (s: string) => (new Date(iso(s) + 'T00:00:00').getDay() + 6) % 7;
const GK = ['ONE', 'TW', 'THREE', 'FR', 'FIV', 'SIX'];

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
/** 자유이용: 정해진 시작 시각에 맞춰 가는 수업이 아니라 운영 시간 안에 아무 때나 가는 반(헬스 매일 06:00~21:50, 스케이트 월자유 2시간 등). */
const isFree = (c: Course) => toMin(c.t1) - toMin(c.t0) >= 100 && /자유|헬스|매일/.test(c.name);
/** 반 이름에 나이·학년 표기가 하나도 없는 반(대상 칸만 '청소년'). 신청 전에 확인이 필요해 아래로 내린다. */
const noAge = (c: Course) => !/\d{2}\s*년|\d\s*세|세\s*이상|어린이|청소년|학생|초등|초\d|중등|중학|고등|중고|유아|아동|키즈|주니어/.test(c.name);
const FREE_OK = 60; // 자유이용: 도착한 뒤 60분 넘게 남으면 여유, 30분 넘으면 빠듯

const MARGIN: Opt[] = [{ v: '30', label: '30분', sub: '걸어서 가까움' }, { v: '45', label: '45분' }, { v: '60', label: '1시간' }, { v: '90', label: '1시간 30분' }];
const GRP: Record<number, [string, string]> = {
  1: ['자유이용', '운영 시간 안에 아무 때나 가는 반이에요'],
  2: ['나이 표기가 없는 반', '대상 칸에는 청소년으로 적혀 있어요'],
  3: ['못 가는 반', '하교가 늦어요'],
  4: ['주말 반', '학교 시간과 상관없이 갈 수 있어요'],
};
const TIGHT = 30; // 이동·준비 시간을 빼고 남는 여유가 30분 미만이면 '빠듯'
// 첫 예시: 화·목 7교시라 하교가 늦은 중학교(센터 근처 실제 학교). 누르면 NEIS 에서 그 학교를 바로 읽는다.
const EXAMPLES = [
  { label: '서현중 2학년', sub: '분당', code: '7551020', grade: 2 },
  { label: '오마중 1학년', sub: '일산', code: '7621026', grade: 1 },
  { label: '방이초 3학년', sub: '송파', code: '7130128', grade: 3 },
];
type St = 'ok' | 'tight' | 'no';
const STL: Record<St, string> = { ok: '여유', tight: '빠듯', no: '못 감' };

function App() {
  const { data: d } = useJson<Data>('../data/courses.json');
  const [q, setQ] = useState('');
  const [found, setFound] = useState<{ total: number; rows: School[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [sc, setSc] = useState<School | null>(() => { try { return JSON.parse(localStorage.getItem('school') || 'null'); } catch { return null; } });
  const [grade, setGrade] = useState(() => Number(localStorage.getItem('grade') || 0));
  const [periods, setPeriods] = useState<(number | null)[] | null>(null);
  const [week, setWeek] = useState('');
  const [sched, setSched] = useState<Sched[] | null>(null);
  const [margin, setMargin] = useState('45');
  const [center, setCenter] = useState<string | null>(null); // null = 학교 주소로 자동
  const [mixed, setMixed] = useState(false);
  const [showNo, setShowNo] = useState(false);
  const [showWk, setShowWk] = useState(false);
  const [adj, setAdj] = useState(0);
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
  function choose(s: School, g = 0) {
    setSc(s); setGrade(g); setPeriods(null); setSched(null); setFound(null); setCenter(null); setShowNo(false); setAdj(0);
    localStorage.setItem('school', JSON.stringify(s)); if (!g) localStorage.removeItem('grade');
  }
  async function example(code: string, g: number) {
    setBusy(true); setErr('');
    try { const r = await neis<School>('schoolInfo', { SD_SCHUL_CODE: code }); if (r.rows[0]) choose(r.rows[0], g); } catch { setErr('학교 정보를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.'); }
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

  // 시간표: 이번 주(자료가 비면 한두 주 앞) 월~금, 1반 기준. 하루씩 불러 '전체 건수' = 그날 교시 수.
  useEffect(() => {
    if (!sc || !kind || !grade) return;
    const my = ++seq.current;
    setPeriods(null); localStorage.setItem('grade', String(grade));
    (async () => {
      const now = new Date(); const dow = (now.getDay() + 6) % 7;
      const mon = new Date(now); mon.setDate(now.getDate() - dow);
      const base = { ATPT_OFCDC_SC_CODE: sc.ATPT_OFCDC_SC_CODE, SD_SCHUL_CODE: sc.SD_SCHUL_CODE, GRADE: String(grade), CLASS_NM: '1' };
      const get = (off: number) => Promise.all([0, 1, 2, 3, 4].map(async (i) => {
        const day = new Date(mon); day.setDate(mon.getDate() + i + off);
        try { const r = await neis(kind.svc, { ...base, ALL_TI_YMD: ymd(day) }); return r.total ? Math.min(r.total, 7) : null; } catch { return null; }
      }));
      const n = (p: (number | null)[]) => p.filter((x) => x).length;
      let p = await get(0); let w = new Date(mon);
      for (const off of [-7, -14]) {
        if (n(p) >= 4) break;
        const p2 = await get(off);
        if (n(p2) > n(p)) { p = p2; w = new Date(mon); w.setDate(mon.getDate() + off); }
      }
      if (my === seq.current) { setPeriods(p); setWeek(`${w.getMonth() + 1}.${w.getDate()}`); }
    })();
  }, [sc, grade]); // eslint-disable-line react-hooks/exhaustive-deps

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

  const result = useMemo(() => {
    if (!d || !ends || !sc) return null;
    const mg = Number(margin);
    const y = Number(d.month.slice(0, 4)), m = Number(d.month.slice(5, 7)), lastDay = new Date(y, m, 0).getDate();
    const cnt = [0, 0, 0, 0, 0, 0, 0];
    for (let i = 1; i <= lastDay; i++) cnt[(new Date(y, m - 1, i).getDay() + 6) % 7]++;
    // 학생 출생연도(학년도 기준)와 반 이름의 나이 표기('19년생~14년생', '초등3~6' 등)가 안 맞는 반은 뺀다.
    const ay = m <= 2 ? y - 1 : y;
    const el = sc.SCHUL_KND_SC_NM === '초등학교', mid = sc.SCHUL_KND_SC_NM === '중학교';
    const born = el ? ay - 6 - grade : mid ? ay - 12 - grade : ay - 15 - grade;
    const ageOk = (c: Course) => {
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
    };
    const cand = d.classes.filter((c) => !c.hide && c.t0 && c.days && (tgs.includes(c.tg) || (mixed && c.tg === 'all')) && (!ctr || c.c === ctr));
    const pool = cand.filter(ageOk);
    const out = pool.map((c) => {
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
      const total = [...c.days].reduce((a, ch) => a + (cnt[WD.indexOf(ch)] ?? 0), 0);
      const on = (k: (typeof evs)[number]) => c.days.includes(WD[wdOf(k.AA_YMD)]);
      const hit = own.filter((e) => e.k === 'trip' && on(e)); // 빠질 수 있는 날: 종일·늦게 끝나는 행사만
      const early = own.filter((e) => (e.k === 'exam' || e.k === 'vac') && on(e)); // 일찍 끝나는 날: 갈 수 있음
      const hday = hol.filter(on);
      // 묶음: 0 수업 / 1 자유이용 / 2 이름에 나이 표기 없음 / 3 못 감 / 4 주말만
      const g = wd < 0 ? 4 : st === 'no' ? 3 : c.tg !== 'all' && noAge(c) ? 2 : free ? 1 : 0;
      return { ...c, st, slack, wd, total, hit, early, hday, fr, g };
    });
    const rank = { ok: 0, tight: 1, no: 2 };
    out.sort((a, b) => a.g - b.g || rank[a.st] - rank[b.st] || a.c.localeCompare(b.c) || a.t0.localeCompare(b.t0) || a.name.localeCompare(b.name));
    return { list: out, aged: cand.length - pool.length, n: { wk: out.filter((x) => x.g === 4).length, ok: out.filter((x) => x.st === 'ok' && x.g < 3).length, tight: out.filter((x) => x.st === 'tight' && x.g < 3).length, no: out.filter((x) => x.g === 3).length, free: out.filter((x) => x.g === 1).length, noage: out.filter((x) => x.g === 2).length } };
  }, [d, ends, sc, grade, margin, ctr, mixed, evs]); // eslint-disable-line react-hooks/exhaustive-deps

  const mon = d ? `${Number(d.month.slice(5, 7))}월` : '';
  const cname = (id: string) => d?.centers.find((c) => c.id === id)?.short ?? id;
  const centerOpts: Opt[] = [{ v: '', label: '세 센터 모두' }, ...(d?.centers ?? []).map((c) => ({ v: c.id, label: c.short }))];
  const shown = result ? result.list.filter((c) => (c.g === 4 ? showWk : c.g === 3 ? showNo : true)) : [];

  // 첫 화면에서 넘어온 주소: ?q=학교이름(바로 찾기), ?ex=학교코드&g=학년(예시 바로 열기)
  useEffect(() => {
    const p = new URLSearchParams(location.search);
    const ex = p.get('ex'), name = (p.get('q') || '').trim();
    if (ex) { setSc(null); example(ex, Number(p.get('g') || 0)); } else if (name.length >= 2) { setSc(null); setQ(name); search(name); }
    if (ex || name) history.replaceState(null, '', location.pathname);
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const go = result ? result.n.ok + result.n.tight : 0;
  const pct = (n: number) => (result && result.list.length ? `${(n / result.list.length) * 100}%` : '0%');
  const who = sc?.SCHUL_KND_SC_NM === '초등학교' ? '어린이·청소년' : '청소년';

  return (
    <div className="sch">
      <Header home="../" here="school" />

      {!sc && (
        <main className="wrap narrow find">
          <p className="step">학교 맞춤 운동반 <i>1 / 2</i></p>
          <h1>아이가 다니는 학교를<br />알려 주세요</h1>
          <p className="lead">그 학교 시간표로 하교 시각을 계산해서, 끝나고 갈 수 있는 반만 가려 드려요.</p>
          <form className="ask" onSubmit={(e) => { e.preventDefault(); search(); }}>
            <label className="in"><ISearch /><input value={q} onChange={(e) => setQ(e.target.value)} placeholder="학교 이름 (예: 서현중)" inputMode="search" enterKeyHint="search" aria-label="학교 이름" /></label>
            <button className="bt pri" disabled={busy || q.trim().length < 2}>{busy ? '찾는 중' : '찾기'}</button>
          </form>
          {err && <p className="warn">{err}</p>}
          {found && found.rows.length === 0 && <p className="warn">그 이름의 학교가 없어요. 줄임말 대신 &lsquo;서현중학교&rsquo;처럼 넣어 보세요.</p>}
          {found && found.rows.length > 0 && (
            <ul className="slist">
              {found.rows.filter((s) => KIND[s.SCHUL_KND_SC_NM]).map((s) => (
                <li key={s.SD_SCHUL_CODE}><button onClick={() => choose(s)}><span className="ic"><ISchool /></span><span><b>{s.SCHUL_NM}</b><small>{s.ORG_RDNMA}</small></span><IChev /></button></li>
              ))}
              {found.total > found.rows.length && <li className="more">같은 이름이 {found.total}곳이에요. 이름을 더 길게 넣어 주세요.</li>}
            </ul>
          )}
          {!found && (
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
                <li><ICheck />{mon || '이번 달'} 올림픽수영장·일산·분당 강좌표</li>
              </ul>
            </>
          )}
        </main>
      )}

      {sc && kind && (
        <main>
          <div className="who">
            <div className="wrap narrow">
              <button className="scbar" onClick={() => { setSc(null); setQ(''); localStorage.removeItem('school'); }}>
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
            {grade > 0 && !periods && <div className="hold"><span className="spin" /><b>이번 주 시간표를 읽고 있어요</b>교육부 NEIS에서 바로 가져와요.</div>}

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
                  <h2>요일별 하교 시각 <span>추정 · {week} 주 시간표</span></h2>
                  <div className="week">
                    {ends.slice(0, 5).map((e, i) => (
                      <div key={i} className={`${e ? '' : 'na'} ${periods[i] === 7 ? 'late' : ''}`}><span>{WD[i]}</span><b className="num">{e ? hm(e) : '–'}</b><small>{periods[i] ? `${periods[i]}교시` : '수업 없음'}</small></div>
                    ))}
                  </div>
                  <div className="adj">
                    <button onClick={() => setAdj(adj - 10)} aria-label="10분 이르게">−10분</button>
                    <span>{adj === 0 ? '실제와 다르면 10분씩 고쳐 주세요' : `${adj > 0 ? '+' : ''}${adj}분 고침`}</span>
                    <button onClick={() => setAdj(adj + 10)} aria-label="10분 늦게">+10분</button>
                  </div>
                </section>

                {sched && (
                  <section className="blk">
                    <h2>{mon} 이 학교 일정 <span>NEIS 학사일정</span></h2>
                    {own.length > 0 ? (
                      <ul className="evs">
                        {own.map((e, i) => (
                          <li key={i} className={e.k}><span className="num">{md(e.AA_YMD)} {WD[wdOf(e.AA_YMD)]}</span><b>{e.EVENT_NM}</b>{KLABEL[e.k] && <em>{KLABEL[e.k]}</em>}</li>
                        ))}
                      </ul>
                    ) : <p className="hint">{mon}에 평일 학교 행사·시험·휴업일이 없어요.</p>}
                    {hol.length > 0 && <p className="hint">공휴일 {hol.map((e) => `${md(e.AA_YMD)} ${e.EVENT_NM}`).join(' · ')}</p>}
                  </section>
                )}

                {result && (
                  <section className="blk list">
                    <h2>갈 수 있는 반</h2>
                    <div className="chips opts">
                      <button className="chip set" onClick={() => setSheet('margin')}>이동·준비 {MARGIN.find((m) => m.v === margin)!.label}<Caret /></button>
                      <button className={`chip ${ctr ? 'set' : ''}`} onClick={() => setSheet('center')}>{ctr ? cname(ctr) : '세 센터 모두'}<Caret /></button>
                      <button className="chip" aria-pressed={mixed} onClick={() => setMixed(!mixed)}>성인과 함께 듣는 반도</button>
                    </div>
                    <p className="hint">하교 뒤 이동·준비 시간을 빼고 30분 넘게 남으면 여유, 그 안이면 빠듯이에요. 시험 날은 일찍 끝나서 겹치는 날로 세지 않아요.{result.aged > 0 && ` 반 이름의 나이·학년이 안 맞는 ${result.aged}개는 뺐어요.`}</p>
                    <div className="clist">
                      {shown.map((c, idx) => (<Fragment key={c.c + c.no}>
                        {(idx === 0 ? c.g > 0 : shown[idx - 1].g !== c.g) && GRP[c.g] && <h3 className="grp">{GRP[c.g][0]} <span>{GRP[c.g][1]}</span></h3>}
                        <a className={`ccard ${c.st}`} href={`../class/?c=${c.c}#${encodeURIComponent(`c=${c.c}-${c.no}`)}`}>
                          <div className="ct num">{c.t0}<small>~{c.t1}</small></div>
                          <div className="cb">
                            <b>{c.name}</b>
                            <span>{cname(c.c)} · {c.days.split('').join('·')}{c.fees.length ? ` · ${man(c.fees[0])}원` : ''}</span>
                            <span className="why">
                              <i className={`stt ${c.st}`}>{STL[c.st]}</i>
                              {c.wd < 0 ? '주말 반'
                                : c.fr ? (c.fr.days.length
                                  ? `${c.fr.all ? '' : `${c.fr.days.map((i) => WD[i]).join('·')}만 · `}${WD[c.wd]} ${hm(Math.max(toMin(c.t0), ends[c.wd]! + Number(margin)))} 도착 → ${c.t1}까지 ${c.fr.min}분`
                                  : `도착하면 ${c.t1} 마감까지 30분이 안 남아요`)
                                : c.slack >= 0 ? `${WD[c.wd]} ${hm(ends[c.wd]!)} 하교 → ${c.slack}분 뒤 시작` : `${WD[c.wd]} ${hm(ends[c.wd]!)} 하교, 수업이 ${-c.slack}분 먼저 시작`}
                            </span>
                            {c.hit.length > 0 && !c.fr && (
                              <span className="hits">
                                <strong>{mon} 수업 {c.total}회 중 학교 종일 행사와 겹칠 수 있는 날 {c.hit.length}회</strong>
                                {c.hit.map((h, i) => <em key={i} className={h.k}>{md(h.AA_YMD)} {h.EVENT_NM}</em>)}
                              </span>
                            )}
                            {c.hit.length === 0 && sched && !c.fr && <span className="hits none">{mon} 수업 {c.total}회, 학교 종일 행사와 겹치는 날 없음</span>}
                            {c.early.length > 0 && !c.fr && <span className="hits none">{[...new Set(c.early.map((h) => (h.k === 'exam' ? '시험' : h.EVENT_NM)))].join('·')} 날({c.early.map((h) => md(h.AA_YMD)).join(' · ')})은 학교가 일찍 끝나요</span>}
                            {c.g === 2 && <span className="hits none">반 이름에 나이·학년 표기가 없어요. 신청 전에 대상을 확인해 주세요.</span>}
                            {c.hday.length > 0 && <span className="hits none">공휴일 {c.hday.map((h) => md(h.AA_YMD)).join(' · ')}은 센터 휴강 여부 확인</span>}
                          </div>
                          <IChev />
                        </a>
                      </Fragment>))}
                      {result.n.no > 0 && <button className="morebtn" onClick={() => setShowNo(!showNo)}>{showNo ? '못 가는 반 접기' : `하교가 늦어 못 가는 반 ${result.n.no}개 보기`}</button>}
                      {result.n.wk > 0 && <button className="morebtn" onClick={() => setShowWk(!showWk)}>{showWk ? '주말 반 접기' : `주말 반 ${result.n.wk}개 보기`}</button>}
                      {result.list.length === 0 && <div className="hold"><b>맞는 반이 없어요</b>&lsquo;성인과 함께 듣는 반도&rsquo;를 켜거나 센터를 바꿔 보세요.</div>}
                    </div>
                  </section>
                )}

                <section className="basis">
                  <h2>이 결과는 이렇게 계산했어요</h2>
                  <ul>
                    <li><IData /><span><b>자료</b>교육부 NEIS 학교기본정보·시간표·학사일정(지금 불러옴), 공공데이터포털 한국체육산업개발 올림픽수영장·일산·분당 강좌정보{d ? `(${mon}분, ${d.built} 확인)` : ''}</span></li>
                    <li><IClock /><span><b>하교 시각은 추정</b>NEIS에는 종 치는 시각이 없어요. 그 주 교시 수에 9시 시작, 수업 {kind.len}분, 쉬는 시간 10분, 4교시 뒤 점심을 넣어 계산했고 1반 기준이에요. 방과후 수업·돌봄은 들어 있지 않아요.</span></li>
                  </ul>
                  <a className="bt line" href="../class/">조건으로 전체 강좌 고르기<IArrow /></a>
                </section>
              </>
            )}
          </div>
        </main>
      )}

      <Footer base="../" built={d?.built} />

      {sheet === 'margin' && <Picker title="학교에서 센터까지" opts={MARGIN} value={margin} onPick={setMargin} onClose={() => setSheet('')} />}
      {sheet === 'center' && <Picker title="어느 센터" opts={centerOpts} value={ctr} onPick={setCenter} onClose={() => setSheet('')} />}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
