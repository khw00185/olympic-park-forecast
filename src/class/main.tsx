import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/ui.css';
import '../shared/brand.css';
import './class.css';
import { Footer, Header, IChev } from '../shared/brand';
import { Caret, IconBack, IconOut, Picker, Sheet, WD, man, readQuery, shortDay, useHash, useJson, useQuerySync, won, type Opt } from '../shared/ui';

type Course = {
  c: string; no: string; sport: string; name: string; lv: string; t0: string; t1: string; band: string;
  days: string; extra: string; fin?: string; target: string; tg: string; cap: number | null; fees: number[]; ch: string[]; intro: string;
  was?: { name: string; fees: number[]; days: string; t0: string; t1: string }; ev?: string[]; hide?: number;
};
type Center = { id: string; name: string; short: string; area: string; apply: string; n: number; compare: boolean; changes: Record<string, number>; feeMedian: number | null; sports: string[] };
type Ev = { date: string; venue: string; title: string; time: string };
type Data = { month: string; prev: string; built: string; centers: Center[]; classes: Course[]; gone: { c: string; no: string; sport: string; name: string; t0: string; days: string }[]; events: Ev[]; sources: Record<string, { file?: string; modified?: string }>; csv: string };

const mon = (m: string) => `${Number(m.slice(5, 7))}월`;
const daysText = (d: string) => (d === '월화수목금' ? '월~금' : d === '월화수목금토일' ? '매일' : d === '월화수목금토' ? '월~토' : d.split('').join('·'));
const shortName = (c: Course) => c.name
  .replace(/^\s*(\(재등록만\)\s*)?\d{1,2}\s*시\s*/, '$1')
  .replace(/^\(\d*월?\s*신설\)\s*/, '')
  .replace(/[-.,·/\s]*오리발\s*=?\s*(?:[월화수목금토일][.,·/\s]*)*[월화수목금토일]/, '')
  .replace(/[.,·/\s]+\)/g, ')')
  .replace(/\s*\(\s*\)/g, '')
  .trim() || c.name;

const FREQ: Opt[] = [
  { v: '', label: '전체' }, { v: '12', label: '주 1~2회' }, { v: '34', label: '주 3~4회' }, { v: '5', label: '주 5회 이상' }, { v: 'wk', label: '주말반', sub: '토·일만' },
];
const BAND: Opt[] = [
  { v: '', label: '전체' }, { v: 'dawn', label: '새벽', sub: '7시 전' }, { v: 'am', label: '오전', sub: '7~12시' }, { v: 'pm', label: '오후', sub: '12~18시' }, { v: 'eve', label: '저녁', sub: '18시부터' },
];
const WHO: Opt[] = [
  { v: '', label: '전체' }, { v: 'adult', label: '성인' }, { v: 'women', label: '여성 전용' }, { v: 'teen', label: '청소년' }, { v: 'kids', label: '어린이·유아' },
];
const FEE: Opt[] = [
  { v: '', label: '전체' }, { v: 'a', label: '5만 원 미만' }, { v: 'b', label: '5만~10만 원' }, { v: 'c', label: '10만~15만 원' }, { v: 'd', label: '15만 원 이상' }, { v: 'ask', label: '수강료 문의', sub: '파일에 금액이 없음' },
];
const LEVELS = ['기초', '초급', '중급', '고급', '상급', '연수', '자유수영', '소수정예'];

function okFreq(c: Course, f: string) {
  if (!f) return true;
  const n = c.days.length;
  if (f === 'wk') return n > 0 && [...c.days].every((d) => d === '토' || d === '일');
  if (f === '12') return n >= 1 && n <= 2;
  if (f === '34') return n >= 3 && n <= 4;
  return n >= 5;
}
function okWho(c: Course, w: string) {
  if (!w) return true;
  if (w === 'adult') return c.tg === 'adult' || c.tg === 'all';
  if (w === 'teen') return c.tg === 'teen' || c.tg === 'all';
  return c.tg === w;
}
function okFee(c: Course, f: string) {
  if (!f) return true;
  if (f === 'ask') return c.fees.length === 0;
  if (!c.fees.length) return false;
  const v = c.fees[0];
  return f === 'a' ? v < 50000 : f === 'b' ? v >= 50000 && v < 100000 : f === 'c' ? v >= 100000 && v < 150000 : v >= 150000;
}

function ChangeTags({ c, full }: { c: Course; full?: boolean }) {
  if (!c.ch.length) return null;
  const w = c.was;
  return (
    <>
      {c.ch.includes('new') && <span className="tag new">새 반</span>}
      {c.ch.includes('fee') && w && <span className="tag fee num">{w.fees.length ? man(w.fees[0]) : '문의'} → {c.fees.length ? man(c.fees[0]) : '문의'}</span>}
      {c.ch.includes('sched') && <span className="tag sched">{w && w.days !== c.days ? '요일 바뀜' : '시간 바뀜'}</span>}
      {c.ch.includes('name') && (full || c.ch.length === 1) && <span className="tag name">이름 바뀜</span>}
    </>
  );
}
const EvTag = ({ n }: { n: number }) => (n ? <span className="tag warn num">공연 {n}일</span> : null);

const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** 06:00~21:50 처럼 4시간 넘게 열려 있는 반(헬스·골프 자유 이용 등)은 시간 묶음 말고 따로 모은다. */
const isFree = (c: Course) => !!(c.t0 && c.t1 && mins(c.t1) - mins(c.t0) >= 240);
const hourRange = (c: Course) => `${Number(c.t0.slice(0, 2))}~${Number(c.t1.slice(0, 2)) + (c.t1.slice(3) === '00' ? 0 : 1)}시`;
const hourShort = (t: string) => (t.endsWith(':00') ? `${Number(t.slice(0, 2))}시` : `${Number(t.slice(0, 2))}:${t.slice(3)}`);

/** 이름·요일·대상이 같고 시간만 다른 반은 한 묶음(수영장 '월자유수영'은 시간대 9개). 목록 순서는 첫 시간대 기준. */
function byName(list: Course[]): Course[][] {
  const m = new Map<string, Course[]>();
  list.forEach((c) => {
    const k = `${shortName(c)}|${c.days}|${c.target}`;
    m.set(k, [...(m.get(k) ?? []), c]);
  });
  return [...m.values()];
}

function FeeCol({ cs }: { cs: Course[] }) {
  const fs = [...new Set(cs.flatMap((c) => c.fees))].sort((a, b) => a - b);
  if (!fs.length) return <div className="cfee num"><span className="ask">문의</span></div>;
  return <div className="cfee num"><b>{won(fs[0])}</b><span>{fs.length > 1 ? '원부터' : '원'}</span></div>;
}

function Meta({ c }: { c: Course }) {
  return (
    <div className="cmeta">
      <span>{daysText(c.days)}{c.extra && <em> +{c.extra}</em>}</span>
      <span className="dot" />
      <span>{c.target || '대상 미기재'}</span>
      {c.fin && <><span className="dot" /><span>오리발 {c.fin.split('').join('·')}</span></>}
    </div>
  );
}

function Card({ c, onOpen }: { c: Course; onOpen: () => void }) {
  const hasTags = c.ch.length > 0 || !!c.ev?.length;
  return (
    <button className="ccard" onClick={onOpen}>
      <div className="ctime num">{isFree(c) ? <b className="sm">{hourRange(c)}</b> : <><b>{c.t0 || '--:--'}</b><span>{c.t1 && `~${c.t1}`}</span></>}</div>
      <div className="cmid">
        <div className="cname">{shortName(c)}</div>
        <Meta c={c} />
        {hasTags && <span className="tags"><ChangeTags c={c} /><EvTag n={c.ev?.length ?? 0} /></span>}
      </div>
      <FeeCol cs={[c]} />
    </button>
  );
}

/** 같은 반 여러 시간대: 접어 두고, 펼쳐서 시간을 고른다. */
function GroupCard({ cs, open, onToggle, onOpen }: { cs: Course[]; open: boolean; onToggle: () => void; onOpen: (c: Course) => void }) {
  const c = cs[0];
  const chN = cs.filter((x) => x.ch.some((y) => y !== 'name')).length;
  const evN = cs.filter((x) => x.ev?.length).length;
  return (
    <div className={`gcard ${open ? 'open' : ''}`}>
      <button className="ccard" onClick={onToggle} aria-expanded={open}>
        <div className="ctime num">{isFree(c) ? <b className="sm">{hourRange(c)}</b> : <b>{c.t0}</b>}<span className="more">{cs.length}개 <Caret /></span></div>
        <div className="cmid">
          <div className="cname">{shortName(c)}</div>
          <Meta c={c} />
          {!open && <div className="tline num">{[...new Set(cs.map((x) => hourShort(x.t0)))].join(' · ')}</div>}
          {(chN > 0 || evN > 0) && !open && (
            <span className="tags">
              {chN > 0 && <span className="tag sched">달라진 반 {chN}</span>}
              {evN > 0 && <span className="tag warn">공연 겹침 {evN}개</span>}
            </span>
          )}
        </div>
        <FeeCol cs={cs} />
      </button>
      {open && (
        <div className="slots">
          {cs.map((x) => (
            <button key={x.no} className="slot" onClick={() => onOpen(x)}>
              <span className="num st0">{x.t0}<small>~{x.t1}</small></span>
              <span className="stags"><ChangeTags c={x} /><EvTag n={x.ev?.length ?? 0} /></span>
              <span className="num sfee">{x.fees.length ? won(x.fees[0]) : '문의'}</span>
              <IChev />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

async function copyText(t: string) {
  try { await navigator.clipboard.writeText(t); return true; } catch { /* 아래로 */ }
  const ta = document.createElement('textarea');
  ta.value = t; ta.style.position = 'fixed'; ta.style.opacity = '0';
  document.body.appendChild(ta); ta.select();
  let ok = false;
  try { ok = document.execCommand('copy'); } catch { ok = false; }
  ta.remove();
  return ok;
}

/** 공사 수강신청은 반마다 주소가 없어 첫 화면으로만 갈 수 있다 → 찾을 때 쓸 정보를 먼저 보여 주고 복사. */
function ApplySheet({ center, c, onClose }: { center: Center; c: Course; onClose: () => void }) {
  const [done, setDone] = useState(false);
  const rows: [string, string][] = [
    ['센터', center.name], ['종목', c.sport], ['반 이름', c.name], ['시간', `${daysText(c.days)} ${c.t0}~${c.t1}`], ['강좌번호', c.no],
  ];
  const text = rows.map(([k, v]) => `${k}: ${v}`).join('\n');
  return (
    <Sheet title="이 반 찾아 신청하기" onClose={onClose}>
      <div className="sec">
        <dl className="ainfo">
          {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className={k === '강좌번호' || k === '시간' ? 'num' : ''}>{v}</dd></div>)}
        </dl>
        <div className="aact">
          <button className="btn ghost" onClick={() => copyText(text).then(setDone)}>{done ? '복사했어요' : '반 정보 복사'}</button>
          <a className="btn primary" href={center.apply} target="_blank" rel="noopener">공사 수강신청으로 <IconOut /></a>
        </div>
        <p className="fine">신청 화면에서 센터·종목을 고른 뒤 위 반 이름과 시간을 찾으세요.</p>
      </div>
    </Sheet>
  );
}

function Detail({ d, c, onBack, backLabel }: { d: Data; c: Course; onBack: () => void; backLabel?: string }) {
  const center = d.centers.find((x) => x.id === c.c)!;
  const [apply, setApply] = useState(false);
  const evs = (c.ev ?? []).map((day) => ({ day, list: d.events.filter((e) => e.date === day) }));
  const w = c.was;
  return (
    <div className="cl detail">
      <Header home="../" school="../school/" here="sub" />
      <main className="cmain">
      <button className="backrow" onClick={onBack}><IconBack />{backLabel ?? `${center.short === center.name ? center.name : `${center.short} 스포츠센터`} 강좌 목록`}</button>
      <section className="dhead">
        <div className="dsport">{c.sport}{c.lv && ` · ${c.lv}`}</div>
        <h2>{shortName(c)}</h2>
        <div className="dtime num">{c.t0}<small>~{c.t1}</small></div>
        <div className="week">
          {[...WD].map((x) => (
            <span key={x} className={c.days.includes(x) ? 'on' : c.extra.includes(x) ? 'opt' : ''}>{x}</span>
          ))}
        </div>
        {(c.fin || c.extra) && (
          <p className="hint">
            {c.extra && `${[...c.extra].join('·')}요일 자유수영 포함`}
            {c.fin && c.extra && ' · '}
            {c.fin && `오리발 ${c.fin.split('').join('·')}요일`}
          </p>
        )}
      </section>
      <section className="dstats">
        <div><span>월 수강료</span><b className="num">{c.fees.length ? c.fees.map((f) => won(f)).join(' / ') : '문의'}</b>{c.fees.length > 0 && <small>원</small>}</div>
        <div><span>정원</span><b className="num">{c.cap ?? '-'}</b><small>명</small></div>
        <div><span>대상</span><b className="small">{c.target || '-'}</b></div>
      </section>
      {c.ch.length > 0 && w && (
        <section className="dbox">
          <h4>{mon(d.prev)}과 달라진 점</h4>
          {c.ch.includes('fee') && <p className="row"><span>수강료</span><b className="num">{w.fees.map(won).join('/') || '문의'} → {c.fees.map(won).join('/') || '문의'}원</b></p>}
          {c.ch.includes('sched') && <p className="row"><span>요일·시간</span><b>{daysText(w.days)} {w.t0} → {daysText(c.days)} {c.t0}</b></p>}
          {c.ch.includes('name') && <p className="row"><span>반 이름</span><b>{w.name} → {c.name}</b></p>}
        </section>
      )}
      {c.ch.includes('new') && (
        <section className="dbox"><h4>{mon(d.month)}에 새로 생긴 반</h4><p className="muted">{mon(d.prev)} 파일에 없던 강좌번호예요.</p></section>
      )}
      {evs.length > 0 && (
        <section className="dbox warnbox">
          <h4>공연 있는 날 <b className="num">{evs.length}일</b></h4>
          <p className="muted">수업 시간이 공연 전후와 겹쳐요. 수영장 주차장(P4)이 붐빌 수 있어요.</p>
          <ul className="evlist">
            {evs.map(({ day, list }) => (
              <li key={day}><span className="num">{shortDay(day)}</span><span>{list.map((e) => `${e.venue}${e.time ? ` ${e.time}` : ''}`).join(', ')}</span></li>
            ))}
          </ul>
        </section>
      )}
      <section className="sec dact">
        <button className="btn primary" onClick={() => setApply(true)}>수강신청 하러 가기</button>
        {c.intro && <a className="btn ghost" href={c.intro} target="_blank" rel="noopener">{c.sport} 소개 보기 <IconOut /></a>}
      </section>
      </main>
      <Footer base="../" built={d.built} />
      {apply && <ApplySheet center={center} c={c} onClose={() => setApply(false)} />}
    </div>
  );
}

function EventSheet({ d, onClose }: { d: Data; onClose: () => void }) {
  const y = Number(d.month.slice(0, 4)), m = Number(d.month.slice(5, 7));
  const first = (new Date(y, m - 1, 1).getDay() + 6) % 7;
  const n = new Date(y, m, 0).getDate();
  const evDays = new Set(d.events.map((e) => Number(e.date.slice(8, 10))));
  const cells = [...Array(first).fill(0), ...Array.from({ length: n }, (_, i) => i + 1)];
  const byDay = new Map<string, Ev[]>();
  d.events.forEach((e) => byDay.set(e.date, [...(byDay.get(e.date) ?? []), e]));
  return (
    <Sheet title={`${mon(d.month)} 공연 날`} onClose={onClose}>
      <div className="sec">
        <p className="muted" style={{ margin: '0 0 12px' }}>KSPO DOME·티켓링크 라이브 아레나 공연 날엔 수영장 주차장(P4)이 붐빌 수 있어요.</p>
        <div className="cal">
          {[...WD].map((x) => <span key={x} className="h">{x}</span>)}
          {cells.map((v, i) => <span key={i} className={v && evDays.has(v) ? 'ev num' : 'num'}>{v || ''}</span>)}
        </div>
        <ul className="evlist tall">
          {[...byDay.entries()].map(([day, list]) => (
            <li key={day}><span className="num">{shortDay(day)}</span><span>{list.map((e, i) => <span key={i} className="evt">{e.title}<em>{e.venue}{e.time && ` · ${e.time}`}</em></span>)}</span></li>
          ))}
        </ul>
      </div>
    </Sheet>
  );
}

const Q0 = readQuery();
/** 학교 맞춤 결과에서 강좌를 눌러 왔으면 상세의 뒤로가기는 그 결과 화면으로. (주소의 from 은 첫 동기화 때 지워지므로 처음에 읽어 둔다) */
const FROM_SCHOOL = Q0.get('from') === 'school';
const toSchool = () => { if (document.referrer && new URL(document.referrer).pathname.endsWith('/school/')) history.back(); else { try { sessionStorage.setItem('schoolBack', '1'); } catch { /* 없음 */ } location.href = '../school/'; } };
const pickOpt = (opts: Opt[], v: string | null) => (v && opts.some((o) => o.v === v) ? v : '');

function App() {
  const { data: d, error } = useJson<Data>('../data/courses.json');
  const [hash, go, back] = useHash();
  const [center, setCenter] = useState(Q0.get('c') || 'pool');
  const [sport, setSport] = useState(Q0.get('s') || '');
  const [freq, setFreq] = useState(pickOpt(FREQ, Q0.get('f')));
  const [band, setBand] = useState(pickOpt(BAND, Q0.get('t')));
  const [who, setWho] = useState(pickOpt(WHO, Q0.get('w')));
  const [fee, setFee] = useState(pickOpt(FEE, Q0.get('p')));
  const [onlyCh, setOnlyCh] = useState(Q0.get('ch') === '1');
  const [sheet, setSheet] = useState('');
  const [openG, setOpenG] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState('');
  useQuerySync({ c: center === 'pool' ? '' : center, s: sport, f: freq, t: band, w: who, p: fee, ch: onlyCh ? '1' : '' }, [center, sport, freq, band, who, fee, onlyCh, sheet, hash]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t); }, [toast]);

  // 주소에 없는 센터면 수영장으로
  useEffect(() => { if (d && !d.centers.some((x) => x.id === center)) setCenter('pool'); }, [d, center]);

  const base = useMemo(() => (d ? d.classes.filter((c) => c.c === center && !c.hide) : []), [d, center]);
  const list = useMemo(() => {
    const isPool = center === 'pool';
    return base
      .filter((c) => !sport || (isPool ? c.lv === sport : c.sport === sport))
      .filter((c) => okFreq(c, freq) && (!band || c.band === band) && okWho(c, who) && okFee(c, fee))
      .filter((c) => !onlyCh || c.ch.some((x) => x !== 'name'))
      .sort((a, b) => (a.t0 + a.name).localeCompare(b.t0 + b.name));
  }, [base, center, sport, freq, band, who, fee, onlyCh]);

  if (error) return <div className="cl"><Header home="../" school="../school/" here="sub" /><main className="cmain"><div className="empty"><b>자료를 불러오지 못했어요</b>잠시 뒤 다시 열어 주세요.</div></main></div>;
  if (!d) return <div className="cl"><Header home="../" school="../school/" here="sub" /><main className="cmain" /></div>;

  if (hash.startsWith('c=')) {
    const c = d.classes.find((x) => `c=${x.c}-${x.no}` === hash);
    if (c) return FROM_SCHOOL && !history.state?.fromList ? <Detail d={d} c={c} onBack={toSchool} backLabel="학교 맞춤 결과로" /> : <Detail d={d} c={c} onBack={back} />;
  }

  const ce = d.centers.find((x) => x.id === center) ?? d.centers[0];
  const isPool = center === 'pool';
  const facetOf = (id: string) => {
    const cs = d.classes.filter((c) => c.c === id && !c.hide);
    return id === 'pool' ? LEVELS.filter((l) => cs.some((c) => c.lv === l)) : d.centers.find((x) => x.id === id)!.sports.filter((s) => cs.some((c) => c.sport === s));
  };
  const facet = facetOf(center);
  const chg = base.filter((c) => c.ch.some((x) => x !== 'name')).length;
  const gone = d.gone.filter((g) => g.c === center);
  const evN = new Set(d.events.map((e) => e.date)).size;
  const pick = (k: string, opts: Opt[], v: string) => (v ? opts.find((o) => o.v === v)?.label ?? k : k);
  const resetAll = () => { setSport(''); setFreq(''); setBand(''); setWho(''); setFee(''); setOnlyCh(false); };
  const switchCenter = (id: string) => {
    if (id === center) return;
    setCenter(id); setOpenG({});
    const dropped: string[] = [];
    if (sport && !facetOf(id).includes(sport)) { dropped.push(sport); setSport(''); }
    const nb = d.classes.filter((c) => c.c === id && !c.hide && c.ch.some((x) => x !== 'name')).length;
    if (onlyCh && !nb) { dropped.push('달라진 반'); setOnlyCh(false); }
    if (dropped.length) setToast(`'${dropped.join("', '")}' 조건은 이 센터에 없어 풀었어요`);
  };

  const timed = list.filter((c) => !isFree(c));
  const free = list.filter(isFree);
  const renderGroups = (cs: Course[]) => byName(cs).map((g) => {
    const k = `${g[0].c}-${g[0].no}`;
    return g.length > 1
      ? <GroupCard key={k} cs={g} open={!!openG[k]} onToggle={() => setOpenG({ ...openG, [k]: !openG[k] })} onOpen={(c) => go(`c=${c.c}-${c.no}`)} />
      : <Card key={k} c={g[0]} onOpen={() => go(`c=${g[0].c}-${g[0].no}`)} />;
  });

  return (
    <div className="cl">
      <Header home="../" school="../school/" here="sub" />
      <main className="cmain">
      <div className="ptitle"><h1>강좌 고르기</h1><span>{mon(d.month)} 강좌</span></div>
      <div className="stick">
        <div className="seg" role="tablist">
          {d.centers.map((x) => (
            <button key={x.id} role="tab" aria-selected={x.id === center} onClick={() => switchCenter(x.id)}>
              {x.id === 'pool' ? '올림픽수영장' : x.short}
            </button>
          ))}
        </div>
        <div className="filters">
          <div className="chips">
            <button className={`chip ${freq ? 'set' : ''}`} onClick={() => setSheet('freq')}>{pick('요일', FREQ, freq)}<Caret /></button>
            <button className={`chip ${band ? 'set' : ''}`} onClick={() => setSheet('band')}>{pick('시간', BAND, band)}<Caret /></button>
            <button className={`chip ${who ? 'set' : ''}`} onClick={() => setSheet('who')}>{pick('대상', WHO, who)}<Caret /></button>
            <button className={`chip ${fee ? 'set' : ''}`} onClick={() => setSheet('fee')}>{pick('수강료', FEE, fee)}<Caret /></button>
          </div>
          <div className="chips facet">
            <button className="chip" aria-pressed={!sport} onClick={() => setSport('')}>{isPool ? '모든 수준' : '모든 종목'}</button>
            {facet.map((s) => <button key={s} className="chip" aria-pressed={sport === s} onClick={() => setSport(sport === s ? '' : s)}>{s}</button>)}
          </div>
        </div>
      </div>

      <div className="sumrow sec">
        <div className="count"><b className="num">{list.length}</b>개 반</div>
        {ce.compare && chg > 0 && (
          <button className={`chchip ${onlyCh ? 'on' : ''}`} onClick={() => setOnlyCh(!onlyCh)}>
            {mon(d.prev)}과 달라진 반 <b className="num">{chg}</b>
          </button>
        )}
      </div>

      {isPool && evN > 0 && (
        <button className="evbar" onClick={() => setSheet('ev')}>
          <span className="evdot" />
          <span>{mon(d.month)} 공연 날 <b className="num">{evN}일</b> · 주차장이 붐빌 수 있어요</span>
          <IChev />
        </button>
      )}

      <div className="list">
        {renderGroups(timed)}
        {free.length > 0 && (
          <div className="tgroup">
            <div className="thead"><b>자유 이용</b><span>정해진 시간 안에 아무 때나 · {free.length}개</span></div>
            {renderGroups(free)}
          </div>
        )}
        {list.length === 0 && (
          <div className="empty"><b>맞는 반이 없어요</b><button className="linkbtn" onClick={resetAll}>조건 모두 풀기</button></div>
        )}
      </div>

      {ce.compare && (gone.length > 0 || chg === 0) && (
        <div className="sec gone">
          {chg === 0 && <p>{mon(d.prev)}과 비교해 수강료·요일·시간이 바뀐 반은 없어요{ce.changes.name ? ` (반 이름만 바뀐 반 ${ce.changes.name}개)` : ''}.</p>}
          {gone.length > 0 && <button className="linkbtn" onClick={() => setSheet('gone')}>{mon(d.prev)}에 있다가 없어진 반 {gone.length}개</button>}
        </div>
      )}
      {!ce.compare && <div className="sec gone"><p>{mon(d.prev)} 파일이 평소보다 많이 비어 있어 달라진 점 표시는 껐어요.</p></div>}

      <footer className="foot">
        <a className="csv" href={`../${d.csv}`} download>
          <span><b>세 센터 통합 강좌표</b><br />{mon(d.month)} · 한 형식으로 정리한 CSV</span><span className="dl">받기</span>
        </a>
        <p>
          자료: 공공데이터포털 <a href="https://www.data.go.kr/data/15101610/fileData.do" target="_blank" rel="noopener">올림픽수영장</a>·
          <a href="https://www.data.go.kr/data/15114776/fileData.do" target="_blank" rel="noopener">일산</a>·
          <a href="https://www.data.go.kr/data/15118652/fileData.do" target="_blank" rel="noopener">분당</a> 강좌정보,
          <a href="https://www.data.go.kr/data/15147992/fileData.do" target="_blank" rel="noopener"> 종목 소개</a>,
          공연 일정은 올림픽공원 홈페이지. 매달 자동으로 새 파일을 받아요. 마지막 확인 {d.built}.
        </p>
        <p>잔여석은 공개 자료에 없어요. 정원은 최대 인원이에요.</p>
      </footer>
      </main>
      <Footer base="../" built={d.built} />

      {sheet === 'freq' && <Picker title="일주일에 몇 번" opts={FREQ} value={freq} onPick={setFreq} onClose={() => setSheet('')} />}
      {sheet === 'band' && <Picker title="시작 시간" opts={BAND} value={band} onPick={setBand} onClose={() => setSheet('')} />}
      {sheet === 'who' && <Picker title="누가 배우나요" opts={WHO} value={who} onPick={setWho} onClose={() => setSheet('')} />}
      {sheet === 'fee' && <Picker title="월 수강료" opts={FEE} value={fee} onPick={setFee} onClose={() => setSheet('')} />}
      {sheet === 'ev' && <EventSheet d={d} onClose={() => setSheet('')} />}
      {sheet === 'gone' && (
        <Sheet title={`${mon(d.month)}에 없는 반`} onClose={() => setSheet('')}>
          <ul className="gonelist">
            {gone.map((g) => <li key={g.no}><span className="num">{g.t0}</span><span>{g.name}</span></li>)}
          </ul>
        </Sheet>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
