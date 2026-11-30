import { StrictMode, useEffect, useMemo, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/ui.css';
import './school.css';
import { Caret, IconRight, Picker, Sheet, Top, WD, man, useJson, type Opt } from '../shared/ui';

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

const KIND: Record<string, { svc: string; grades: number; len: number; lunchAfter: number; lunch: number; label: string }> = {
  초등학교: { svc: 'elsTimetable', grades: 6, len: 40, lunchAfter: 4, lunch: 50, label: '초' },
  중학교: { svc: 'misTimetable', grades: 3, len: 45, lunchAfter: 4, lunch: 60, label: '중' },
  고등학교: { svc: 'hisTimetable', grades: 3, len: 50, lunchAfter: 4, lunch: 60, label: '고' },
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

type Kind = 'off' | 'exam' | 'trip' | 'vac' | 'etc';
function kindOf(e: Sched): Kind {
  const n = e.EVENT_NM;
  if (/방학식|방학$|겨울방학|여름방학|종업식/.test(n)) return 'vac';
  if (/고사|평가|시험/.test(n)) return 'exam';
  if (/체험|수학여행|수련|캠프|소풍|야영|답사/.test(n)) return 'trip';
  if (/휴업일|공휴일/.test(e.SBTR_DD_SC_NM) || /휴업|개교기념/.test(n)) return 'off';
  return 'etc';
}
const KLABEL: Record<Kind, string> = { off: '쉬는 날', exam: '시험', trip: '학교 행사', vac: '방학', etc: '' };

const MARGIN: Opt[] = [{ v: '30', label: '30분', sub: '걸어서 가까움' }, { v: '45', label: '45분' }, { v: '60', label: '1시간' }, { v: '90', label: '1시간 30분' }];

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
  const [center, setCenter] = useState('');
  const [mixed, setMixed] = useState(false);
  const [adj, setAdj] = useState(0);
  const [sheet, setSheet] = useState('');
  const seq = useRef(0);

  const kind = sc ? KIND[sc.SCHUL_KND_SC_NM] : undefined;

  async function search() {
    const name = q.trim();
    if (name.length < 2) return;
    setBusy(true); setErr('');
    try { setFound(await neis<School>('schoolInfo', { SCHUL_NM: name })); } catch { setErr('학교 정보를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.'); }
    setBusy(false);
  }
  function choose(s: School) {
    setSc(s); setGrade(0); setPeriods(null); setSched(null); setFound(null);
    localStorage.setItem('school', JSON.stringify(s)); localStorage.removeItem('grade');
    const a = s.ORG_RDNMA || '';
    setCenter(/고양|파주|김포/.test(a) ? 'ilsan' : /성남|용인|광주시|수원/.test(a) ? 'bundang' : /서울|하남|구리/.test(a) ? 'pool' : '');
  }

  // 시간표: 이번 주(주말이면 지난주) 월~금, 1반 기준. 하루씩 불러 '전체 건수' = 그날 교시 수.
  useEffect(() => {
    if (!sc || !kind || !grade) return;
    const my = ++seq.current;
    setPeriods(null); localStorage.setItem('grade', String(grade));
    (async () => {
      const now = new Date(); const dow = (now.getDay() + 6) % 7;
      const mon = new Date(now); mon.setDate(now.getDate() - dow - (dow >= 5 ? 0 : 0));
      const base = { ATPT_OFCDC_SC_CODE: sc.ATPT_OFCDC_SC_CODE, SD_SCHUL_CODE: sc.SD_SCHUL_CODE, GRADE: String(grade), CLASS_NM: '1' };
      const get = async (off: number) => {
        const out: (number | null)[] = [];
        for (let i = 0; i < 5; i++) {
          const day = new Date(mon); day.setDate(mon.getDate() + i + off);
          try { const r = await neis(kind.svc, { ...base, ALL_TI_YMD: ymd(day) }); out.push(r.total ? Math.min(r.total, 7) : null); } catch { out.push(null); }
        }
        return out;
      };
      let p = await get(0); let w = new Date(mon);
      if (p.filter((x) => x).length < 4) { // 방학·행사 주간이면 한 주 앞(그래도 없으면 두 주 앞)
        for (const off of [-7, -14]) {
          const p2 = await get(off);
          if (p2.filter((x) => x).length > p.filter((x) => x).length) { p = p2; w = new Date(mon); w.setDate(mon.getDate() + off); }
          if (p.filter((x) => x).length >= 4) break;
        }
      }
      if (my === seq.current) { setPeriods(p); setWeek(`${w.getMonth() + 1}.${w.getDate()}`); }
    })();
  }, [sc, grade]); // eslint-disable-line react-hooks/exhaustive-deps

  // 학사일정: 강좌가 열리는 달. 한 주씩 나눠 부른다(5줄 제한).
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
      for (let a = 1; a <= lastDay; a += 7) await range(a, Math.min(lastDay, a + 6));
      if (!dead) setSched(all.sort((x, z) => x.AA_YMD.localeCompare(z.AA_YMD)));
    })();
    return () => { dead = true; };
  }, [sc, d]);

  const ends = useMemo(() => (kind && periods ? periods.map((p) => (p ? endMin(kind, p) + adj : null)) : null), [kind, periods, adj]);
  const evs = useMemo(() => (sched ?? []).filter((e) => e.EVENT_NM !== '토요휴업일' && wdOf(e.AA_YMD) < 5 && (!grade || e[`${GK[grade - 1]}_GRADE_EVENT_YN`] !== 'N')).map((e) => ({ ...e, k: kindOf(e) })), [sched, grade]);
  const vacFrom = evs.find((e) => e.k === 'vac')?.AA_YMD;

  const result = useMemo(() => {
    if (!d || !ends || !sc) return null;
    const mg = Number(margin);
    const tgs = sc.SCHUL_KND_SC_NM === '초등학교' ? ['kids', 'teen'] : ['teen'];
    const pool = d.classes.filter((c) => !c.hide && c.t0 && c.days && (tgs.includes(c.tg) || (mixed && c.tg === 'all')) && (!center || c.c === center));
    const ok: (Course & { hit: { d: string; n: string; k: Kind }[] })[] = []; let late = 0;
    for (const c of pool) {
      const t = toMin(c.t0);
      const fits = [...c.days].every((ch) => { const i = WD.indexOf(ch); if (i >= 5) return true; const e = ends[i]; return e == null || t >= e + mg; });
      if (!fits) { late++; continue; }
      const hit = evs.filter((e) => (e.k === 'trip' || e.k === 'exam') && c.days.includes(WD[wdOf(e.AA_YMD)])).map((e) => ({ d: e.AA_YMD, n: e.EVENT_NM, k: e.k }));
      ok.push({ ...c, hit });
    }
    ok.sort((a, b) => a.c.localeCompare(b.c) || a.t0.localeCompare(b.t0) || a.name.localeCompare(b.name));
    return { ok, late };
  }, [d, ends, sc, margin, center, mixed, evs]);

  const mon = d ? `${Number(d.month.slice(5, 7))}월` : '';
  const cname = (id: string) => d?.centers.find((c) => c.id === id)?.short ?? id;
  const centerOpts: Opt[] = [{ v: '', label: '세 센터 모두' }, ...(d?.centers ?? []).map((c) => ({ v: c.id, label: c.short }))];

  return (
    <div className="page school">
      <Top title="학교 맞춤 운동반" />

      {!sc && (
        <section className="find">
          <h2>학교 이름을 넣으면<br />하교 뒤 갈 수 있는 반만 보여 드려요</h2>
          <form onSubmit={(e) => { e.preventDefault(); search(); }}>
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="예: 방이초" inputMode="search" enterKeyHint="search" aria-label="학교 이름" />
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
                    <div key={i} className={e ? '' : 'na'}><span>{WD[i]}</span><b className="num">{e ? hm(e) : '–'}</b><small>{periods[i] ? `${periods[i]}교시` : '수업 없음'}</small></div>
                  ))}
                </div>
                <div className="adj">
                  <button onClick={() => setAdj(adj - 10)} aria-label="10분 이르게">−10분</button>
                  <span>{adj === 0 ? '9시 시작·표준 수업시간으로 계산' : `${adj > 0 ? '+' : ''}${adj}분 고침`}</span>
                  <button onClick={() => setAdj(adj + 10)} aria-label="10분 늦게">+10분</button>
                </div>
              </section>

              {evs.length > 0 && (
                <section className="sec">
                  <div className="label">{mon} 학사일정</div>
                  <ul className="evs">
                    {evs.map((e, i) => (
                      <li key={i} className={e.k}><span className="num">{md(e.AA_YMD)} {WD[wdOf(e.AA_YMD)]}</span><b>{e.EVENT_NM}</b>{KLABEL[e.k] && <em>{KLABEL[e.k]}</em>}</li>
                    ))}
                  </ul>
                  {vacFrom && <p className="hint">{md(vacFrom)}부터는 방학이라 낮 시간 반도 갈 수 있어요.</p>}
                </section>
              )}
              {sched && evs.length === 0 && <section className="sec"><p className="hint">{mon}에 평일 학교 행사·휴업일이 없어요.</p></section>}

              <div className="chips opts">
                <button className="chip set" onClick={() => setSheet('margin')}>이동·준비 {MARGIN.find((m) => m.v === margin)!.label}<Caret /></button>
                <button className={`chip ${center ? 'set' : ''}`} onClick={() => setSheet('center')}>{center ? cname(center) : '세 센터 모두'}<Caret /></button>
                <button className="chip" aria-pressed={mixed} onClick={() => setMixed(!mixed)}>성인과 함께 듣는 반도</button>
              </div>

              {result && (
                <section className="sec">
                  <div className="count"><b className="num">{result.ok.length}</b>개 반 · {mon}{result.late > 0 && <span>하교가 늦어 못 가는 반 {result.late}개는 뺐어요</span>}</div>
                  <div className="clist">
                    {result.ok.map((c) => (
                      <a key={c.c + c.no} className="ccard" href={`../class/?c=${c.c}#${encodeURIComponent(`c=${c.c}-${c.no}`)}`}>
                        <div className="ct num">{c.t0}<small>~{c.t1}</small></div>
                        <div className="cb">
                          <b>{c.name}</b>
                          <span>{cname(c.c)} · {c.days.split('').join('·')}{c.fees.length ? ` · ${man(c.fees[0])}원` : ''}</span>
                          {c.hit.map((h, i) => <em key={i} className={h.k}>{md(h.d)} {h.n}</em>)}
                        </div>
                        <IconRight />
                      </a>
                    ))}
                    {result.ok.length === 0 && <div className="empty"><b>맞는 반이 없어요</b>이동 시간을 줄이거나 '성인과 함께 듣는 반도'를 켜 보세요.</div>}
                  </div>
                </section>
              )}
            </>
          )}
        </>
      )}

      <footer className="foot">
        <p>자료: 교육부 NEIS 학교기본정보·시간표·학사일정(실시간), 공공데이터포털 한국체육산업개발 올림픽수영장·일산·분당 강좌정보{d ? `(${mon}분, ${d.built} 확인)` : ''}.</p>
        <p>NEIS에는 종 치는 시각이 없어요. 하교 시각은 그 주 교시 수에 9시 시작, 수업 {kind ? kind.len : 40}분, 쉬는 시간 10분, 4교시 뒤 점심을 넣어 계산한 추정이고 1반 기준이에요. 방과후 수업·돌봄은 들어 있지 않아요.</p>
        <p><a href="../class/">조건으로 전체 강좌 고르기</a></p>
      </footer>

      {sheet === 'margin' && <Picker title="학교에서 센터까지" opts={MARGIN} value={margin} onPick={setMargin} onClose={() => setSheet('')} />}
      {sheet === 'center' && <Picker title="어느 센터" opts={centerOpts} value={center} onPick={setCenter} onClose={() => setSheet('')} />}
      {sheet === 'x' && <Sheet title="" onClose={() => setSheet('')}>{null}</Sheet>}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
