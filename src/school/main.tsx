import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/ui.css';
import './school.css';
import { Caret, IconRight, Picker, Top, WD, man, useJson, type Opt } from '../shared/ui';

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
function kindOf(e: Sched): Kind {
  const n = e.EVENT_NM;
  if (e.SBTR_DD_SC_NM === '공휴일') return 'holiday';
  if (/방학|종업식|졸업식/.test(n)) return 'vac';
  if (/고사|지필|시험/.test(n)) return 'exam';
  if (/체험|수학여행|수련|캠프|소풍|야영|답사|축제|체육대회|운동회/.test(n)) return 'trip';
  if (e.SBTR_DD_SC_NM === '휴업일' || /휴업|개교기념/.test(n)) return 'off';
  return 'etc';
}
const KLABEL: Record<Kind, string> = { holiday: '공휴일', off: '학교 쉬는 날', exam: '시험', trip: '학교 행사', vac: '일찍 끝남', etc: '' };

const MARGIN: Opt[] = [{ v: '30', label: '30분', sub: '걸어서 가까움' }, { v: '45', label: '45분' }, { v: '60', label: '1시간' }, { v: '90', label: '1시간 30분' }];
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
  const [adj, setAdj] = useState(0);
  const [sheet, setSheet] = useState('');
  const seq = useRef(0);

  const kind = sc ? KIND[sc.SCHUL_KND_SC_NM] : undefined;
  const tgs = sc?.SCHUL_KND_SC_NM === '초등학교' ? ['kids', 'teen'] : ['teen'];

  async function search() {
    const name = q.trim();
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
  const evs = useMemo(() => (sched ?? []).filter((e) => e.EVENT_NM !== '토요휴업일' && wdOf(e.AA_YMD) < 5 && (!grade || e[`${GK[grade - 1]}_GRADE_EVENT_YN`] !== 'N')).map((e) => ({ ...e, k: kindOf(e) })), [sched, grade]);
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
      const t = toMin(c.t0);
      let slack = Infinity, wd = -1;
      [...c.days].forEach((ch) => { const i = WD.indexOf(ch); const e = i < 5 ? ends[i] : null; if (e != null && t - e < slack) { slack = t - e; wd = i; } });
      const st: St = slack === Infinity || slack >= mg + TIGHT ? 'ok' : slack >= mg ? 'tight' : 'no';
      const total = [...c.days].reduce((a, ch) => a + (cnt[WD.indexOf(ch)] ?? 0), 0);
      const on = (k: (typeof evs)[number]) => c.days.includes(WD[wdOf(k.AA_YMD)]);
      const hit = own.filter((e) => e.k !== 'etc' && on(e));
      const hday = hol.filter(on);
      return { ...c, st, slack, wd, total, hit, hday };
    });
    const rank = { ok: 0, tight: 1, no: 2 };
    out.sort((a, b) => rank[a.st] - rank[b.st] || a.c.localeCompare(b.c) || a.t0.localeCompare(b.t0) || a.name.localeCompare(b.name));
    return { list: out, aged: cand.length - pool.length, n: { ok: out.filter((x) => x.st === 'ok').length, tight: out.filter((x) => x.st === 'tight').length, no: out.filter((x) => x.st === 'no').length } };
  }, [d, ends, sc, grade, margin, ctr, mixed, evs]); // eslint-disable-line react-hooks/exhaustive-deps

  const mon = d ? `${Number(d.month.slice(5, 7))}월` : '';
  const cname = (id: string) => d?.centers.find((c) => c.id === id)?.short ?? id;
  const centerOpts: Opt[] = [{ v: '', label: '세 센터 모두' }, ...(d?.centers ?? []).map((c) => ({ v: c.id, label: c.short }))];
  const shown = result ? result.list.filter((c) => showNo || c.st !== 'no') : [];

  return (
    <div className="page school">
      <Top title="학교 맞춤 운동반" />

      {!sc && (
        <section className="find">
          <h2>학교 이름을 넣으면<br />하교 뒤 갈 수 있는 반을 가려 드려요</h2>
          <form onSubmit={(e) => { e.preventDefault(); search(); }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="예: 서현중" inputMode="search" enterKeyHint="search" aria-label="학교 이름" />
            <button className="btn primary" disabled={busy || q.trim().length < 2}>{busy ? '찾는 중' : '찾기'}</button>
          </form>
          {err && <p className="warn">{err}</p>}
          {found && found.rows.length === 0 && <p className="warn">그 이름의 학교가 없어요.</p>}
          {found && found.rows.length > 0 && (
            <ul className="slist">
              {found.rows.filter((s) => KIND[s.SCHUL_KND_SC_NM]).map((s) => (
                <li key={s.SD_SCHUL_CODE}><button onClick={() => choose(s)}><span><b>{s.SCHUL_NM}</b><small>{s.ORG_RDNMA}</small></span><IconRight /></button></li>
              ))}
              {found.total > found.rows.length && <li className="more">같은 이름이 {found.total}곳이에요. 이름을 더 길게 넣어 주세요.</li>}
            </ul>
          )}
          {!found && (
            <>
              <div className="label">바로 보기</div>
              <ul className="slist">
                {EXAMPLES.map((x) => (
                  <li key={x.code}><button disabled={busy} onClick={() => example(x.code, x.grade)}><span><b>{x.label}</b><small>{x.sub} · 실제 시간표·학사일정으로</small></span><IconRight /></button></li>
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {sc && kind && (
        <>
          <button className="scbar" onClick={() => { setSc(null); setQ(''); localStorage.removeItem('school'); }}>
            <span><b>{sc.SCHUL_NM}</b><small>{sc.ORG_RDNMA}</small></span><em>바꾸기</em>
          </button>
          <div className="chips grades">
            {Array.from({ length: kind.grades }, (_, i) => (
              <button key={i} className="chip" aria-pressed={grade === i + 1} onClick={() => setGrade(i + 1)}>{i + 1}학년</button>
            ))}
          </div>

          {!grade && <div className="empty"><b>학년을 골라 주세요</b>학년마다 끝나는 시각이 달라요.</div>}
          {grade > 0 && !periods && <div className="empty">시간표를 읽는 중…</div>}

          {grade > 0 && periods && ends && (
            <>
              <section className="sec">
                <div className="label">하교 시각 <span>추정 · {week} 주 시간표</span></div>
                <div className="week">
                  {ends.slice(0, 5).map((e, i) => (
                    <div key={i} className={`${e ? '' : 'na'} ${periods[i] === 7 ? 'late' : ''}`}><span>{WD[i]}</span><b className="num">{e ? hm(e) : '–'}</b><small>{periods[i] ? `${periods[i]}교시` : '수업 없음'}</small></div>
                  ))}
                </div>
                <div className="adj">
                  <button onClick={() => setAdj(adj - 10)} aria-label="10분 이르게">−10분</button>
                  <span>{adj === 0 ? '9시 시작·표준 수업시간으로 계산' : `${adj > 0 ? '+' : ''}${adj}분 고침`}</span>
                  <button onClick={() => setAdj(adj + 10)} aria-label="10분 늦게">+10분</button>
                </div>
              </section>

              {sched && (
                <section className="sec">
                  <div className="label">{mon} 이 학교만의 일정 <span>NEIS 학사일정</span></div>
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

              <div className="chips opts">
                <button className="chip set" onClick={() => setSheet('margin')}>이동·준비 {MARGIN.find((m) => m.v === margin)!.label}<Caret /></button>
                <button className={`chip ${ctr ? 'set' : ''}`} onClick={() => setSheet('center')}>{ctr ? cname(ctr) : '세 센터 모두'}<Caret /></button>
                <button className="chip" aria-pressed={mixed} onClick={() => setMixed(!mixed)}>성인과 함께 듣는 반도</button>
              </div>

              {result && (
                <section className="sec">
                  <div className="tally num">
                    <span className="ok"><b>{result.n.ok}</b>여유</span>
                    <span className="tight"><b>{result.n.tight}</b>빠듯</span>
                    <span className="no"><b>{result.n.no}</b>못 감</span>
                  </div>
                  <p className="hint">{mon} {sc.SCHUL_KND_SC_NM === '초등학교' ? '어린이·청소년' : '청소년'} 반 {result.list.length}개. 하교 뒤 이동·준비 시간을 빼고 30분 넘게 남으면 여유, 그 안이면 빠듯이에요.{result.aged > 0 && ` 반 이름의 나이·학년이 안 맞는 ${result.aged}개는 뺐어요.`}</p>
                  <div className="clist">
                    {shown.map((c) => (
                      <a key={c.c + c.no} className={`ccard ${c.st}`} href={`../class/?c=${c.c}#${encodeURIComponent(`c=${c.c}-${c.no}`)}`}>
                        <div className="ct num">{c.t0}<small>~{c.t1}</small></div>
                        <div className="cb">
                          <b>{c.name}</b>
                          <span>{cname(c.c)} · {c.days.split('').join('·')}{c.fees.length ? ` · ${man(c.fees[0])}원` : ''}</span>
                          <span className="why">
                            <i className={`st ${c.st}`}>{STL[c.st]}</i>
                            {c.wd >= 0 ? (c.slack >= 0 ? `${WD[c.wd]} ${hm(ends[c.wd]!)} 하교 → ${c.slack}분 뒤 시작` : `${WD[c.wd]} ${hm(ends[c.wd]!)} 하교, 수업이 ${-c.slack}분 먼저 시작`) : '주말 반'}
                          </span>
                          {c.hit.length > 0 && (
                            <span className="hits">
                              <strong>{mon} 수업 {c.total}회 중 학교 일정과 겹침 {c.hit.length}회</strong>
                              {c.hit.map((h, i) => <em key={i} className={h.k}>{md(h.AA_YMD)} {h.EVENT_NM}</em>)}
                            </span>
                          )}
                          {c.hit.length === 0 && sched && <span className="hits none">{mon} 수업 {c.total}회, 학교 일정과 겹치는 날 없음</span>}
                          {c.hday.length > 0 && <span className="hits none">공휴일 {c.hday.map((h) => md(h.AA_YMD)).join(' · ')}은 센터 휴강 여부 확인</span>}
                        </div>
                        <IconRight />
                      </a>
                    ))}
                    {result.n.no > 0 && <button className="morebtn" onClick={() => setShowNo(!showNo)}>{showNo ? '못 가는 반 접기' : `하교가 늦어 못 가는 반 ${result.n.no}개 보기`}</button>}
                    {result.list.length === 0 && <div className="empty"><b>맞는 반이 없어요</b>'성인과 함께 듣는 반도'를 켜거나 센터를 바꿔 보세요.</div>}
                  </div>
                </section>
              )}
            </>
          )}
        </>
      )}

      <footer className="foot">
        <p>자료: 교육부 NEIS 학교기본정보·시간표·학사일정(실시간), 공공데이터포털 한국체육산업개발 올림픽수영장·일산·분당 강좌정보{d ? `(${mon}분, ${d.built} 확인)` : ''}.</p>
        <p>NEIS에는 종 치는 시각이 없어요. 하교 시각은 그 주 교시 수에 9시 시작, 수업 {kind ? kind.len : 45}분, 쉬는 시간 10분, 4교시 뒤 점심을 넣어 계산한 추정이고 1반 기준이에요. 방과후 수업·돌봄은 들어 있지 않아요.</p>
        <p><a href="../class/">조건으로 전체 강좌 고르기</a></p>
      </footer>

      {sheet === 'margin' && <Picker title="학교에서 센터까지" opts={MARGIN} value={margin} onPick={setMargin} onClose={() => setSheet('')} />}
      {sheet === 'center' && <Picker title="어느 센터" opts={centerOpts} value={ctr} onPick={setCenter} onClose={() => setSheet('')} />}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
