import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/ui.css';
import '../shared/brand.css';
import './class.css';
import { Footer, Header, IChev } from '../shared/brand';
import { Caret, IconBack, IconOut, Picker, Sheet, WD, man, readQuery, useHash, useJson, useQuerySync, won, type Opt } from '../shared/ui';

type Course = {
  c: string; no: string; sport: string; name: string; lv: string; t0: string; t1: string; band: string;
  days: string; extra: string; fin?: string; target: string; tg: string; cap: number | null; fees: number[]; ch: string[]; intro: string;
  was?: { fees: number[]; days: string; t0: string; t1: string }; hide?: number;
  /** 화면용(파이프라인 tidy_names.py): 다듬은 이름, 대상 말, 나이, 장소, 강사, 안내, 상태(폐강·재등록만) */
  nm?: string; tl?: string; age?: string[]; place?: string[]; tch?: string; notes?: string[]; st?: string[];
  /** 자유 이용만 하는 요일을 나눈 요일(dd: 수업, dx: 자유 이용)과 그 이름(xl: '자유수영'·'자유 이용') */
  dd?: string; dx?: string; xl?: string;
};
type Center = { id: string; name: string; short: string; area: string; apply: string; n: number; compare: boolean; changes: Record<string, number>; feeMedian: number | null; sports: string[]; levels?: string[] };
type Data = { month: string; prev: string; built: string; centers: Center[]; classes: Course[]; gone: { c: string; no: string; sport: string; name: string; nm?: string; t0: string; days: string }[] };

const mon = (m: string) => `${Number(m.slice(5, 7))}월`;
const daysText = (d: string) => (d === '월화수목금' ? '월~금' : d === '월화수목금토일' ? '매일' : d === '월화수목금토' ? '월~토' : d.split('').join('·'));
const nameOf = (c: Course) => c.nm || c.name;
const daysOf = (c: Course) => c.dd ?? c.days;
const extraOf = (c: Course) => c.dx ?? c.extra;
/** 같은 반인지 볼 때 공백·기호 차이는 무시('연수10 (여성전용)' = '연수10(여성전용)') */
const nameKey = (c: Course) => nameOf(c).replace(/[\s·.,()\-]/g, '');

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
  { v: '', label: '전체' }, { v: 'a', label: '5만 원 미만' }, { v: 'b', label: '5만~10만 원' }, { v: 'c', label: '10만~15만 원' }, { v: 'd', label: '15만 원 이상' }, { v: 'ask', label: '수강료 문의', sub: '센터에 문의' },
];
const SWIM = '수영';

function okFreq(c: Course, f: string) {
  if (!f) return true;
  const d = daysOf(c), n = d.length;
  if (f === 'wk') return n > 0 && [...d].every((x) => x === '토' || x === '일');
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

function ChangeTags({ c }: { c: Course }) {
  const w = c.was;
  return (
    <>
      {c.st?.map((s) => <span key={s} className={`tag st ${s === '폐강' ? 'closed' : ''}`}>{s}</span>)}
      {c.ch.includes('new') && <span className="tag new">새 반</span>}
      {c.ch.includes('fee') && w && <span className="tag fee num">{w.fees.length ? man(w.fees[0]) : '문의'} → {c.fees.length ? man(c.fees[0]) : '문의'}</span>}
      {c.ch.includes('sched') && <span className="tag sched">{w && w.days !== c.days ? '요일 바뀜' : '시간 바뀜'}</span>}
    </>
  );
}
const hasTags = (c: Course) => c.ch.length > 0 || !!c.st?.length;

const mins = (t: string) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3, 5));
/** 06:00~21:50 처럼 4시간 넘게 열려 있는 반(헬스·골프 자유 이용 등)은 시간 묶음 말고 따로 모은다. */
const isFree = (c: Course) => !!(c.t0 && c.t1 && mins(c.t1) - mins(c.t0) >= 240);
const hourRange = (c: Course) => `${Number(c.t0.slice(0, 2))}~${Number(c.t1.slice(0, 2)) + (c.t1.slice(3) === '00' ? 0 : 1)}시`;
const hourShort = (t: string) => (t.endsWith(':00') ? `${Number(t.slice(0, 2))}시` : `${Number(t.slice(0, 2))}:${t.slice(3)}`);

/** 이름(공백·기호 무시)·요일·대상이 같고 시간만 다른 반은 한 묶음(수영장 '월자유수영'은 시간대 9개). 목록 순서는 첫 시간대 기준. */
function byName(list: Course[]): Course[][] {
  const m = new Map<string, Course[]>();
  list.forEach((c) => {
    const k = `${nameKey(c)}|${daysOf(c)}|${extraOf(c)}|${c.target}`;
    m.set(k, [...(m.get(k) ?? []), c]);
  });
  return [...m.values()];
}

function FeeCol({ cs }: { cs: Course[] }) {
  const fs = [...new Set(cs.flatMap((c) => c.fees))].sort((a, b) => a - b);
  if (!fs.length) return <div className="cfee num"><span className="ask">문의</span></div>;
  return <div className="cfee num"><b>{won(fs[0])}</b><span>{fs.length > 1 ? '원부터' : '원'}</span></div>;
}

/** 요일 · (토 자유수영) · 대상 · 나이 */
function Meta({ c }: { c: Course }) {
  const x = extraOf(c);
  const bits = [
    daysText(daysOf(c)),
    x && `${[...x].join('·')} ${c.xl ?? '자유 이용'}`,
    c.tl || c.target || '',
    ...(c.age ?? []),
  ].filter(Boolean) as string[];
  return (
    <div className="cmeta">
      {bits.map((b, i) => <span key={i}>{b}</span>)}
    </div>
  );
}

function Card({ c, onOpen }: { c: Course; onOpen: () => void }) {
  return (
    <button className="ccard" onClick={onOpen}>
      <div className="ctime num">{isFree(c) ? <b className="sm">{hourRange(c)}</b> : <><b>{c.t0 || '--:--'}</b><span>{c.t1 && `~${c.t1}`}</span></>}</div>
      <div className="cmid">
        <div className="cname">{nameOf(c)}</div>
        <Meta c={c} />
        {hasTags(c) && <span className="tags"><ChangeTags c={c} /></span>}
      </div>
      <FeeCol cs={[c]} />
    </button>
  );
}

/** 묶음 안에서 시간대마다 다른 것(강사·장소)만 시간대 줄에 적는다. */
function slotNote(x: Course, cs: Course[]) {
  const diff = (f: (c: Course) => string) => new Set(cs.map(f)).size > 1 ? f(x) : '';
  return [diff((c) => c.tch ?? ''), diff((c) => (c.place ?? []).join(' · '))].filter(Boolean).join(' · ');
}

/** 같은 반 여러 시간대: 접어 두고, 펼쳐서 시간을 고른다. */
function GroupCard({ cs, open, onToggle, onOpen }: { cs: Course[]; open: boolean; onToggle: () => void; onOpen: (c: Course) => void }) {
  const c = cs[0];
  const free = isFree(c);
  const starts = [...new Set(cs.map((x) => x.t0))].sort();
  const chN = cs.filter((x) => x.ch.length).length;
  return (
    <div className={`gcard ${open ? 'open' : ''}`}>
      <button className="ccard" onClick={onToggle} aria-expanded={open}>
        <div className="ctime num">
          {free ? <b className="sm">{hourRange(c)}</b> : <><b>{starts[0]}</b>{starts.length > 1 && <span>~{starts[starts.length - 1]}</span>}</>}
          <span className="more">{cs.length}개 <Caret /></span>
        </div>
        <div className="cmid">
          <div className="cname">{nameOf(c)}</div>
          <Meta c={c} />
          {!open && !free && <div className="tline num">{starts.map(hourShort).join(' · ')}</div>}
          {chN > 0 && !open && <span className="tags"><span className="tag sched">달라진 반 {chN}</span></span>}
        </div>
        <FeeCol cs={cs} />
      </button>
      {open && (
        <div className="slots">
          {cs.map((x) => {
            const note = slotNote(x, cs);
            return (
              <button key={x.no} className="slot" onClick={() => onOpen(x)}>
                <span className="num st0">{x.t0}<small>~{x.t1}</small></span>
                <span className="stags">{note && <em className="snote">{note}</em>}<ChangeTags c={x} /></span>
                <span className="num sfee">{x.fees.length ? won(x.fees[0]) : '문의'}</span>
                <IChev />
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** 공사 수강신청에는 반마다 주소가 없다(로그인·센터 가입 뒤 한 화면에서 센터·종목을 골라 조회).
 *  그래서 수강신청 조회 화면으로 바로 보내고(로그인 안 했으면 공사 쪽이 첫 화면으로 돌려보냄), 그 센터의 종목 시간표·요금 페이지도 함께 연다. */
const LESSON = 'https://www.ksponco.or.kr/spm/lesson/index.do';
const SPORT_LIST: Record<string, string> = { pool: 'a50101000000', ilsan: 'a90101000000', bundang: 'b10101000000' };

function Detail({ d, c, onBack, backLabel }: { d: Data; c: Course; onBack: () => void; backLabel?: string }) {
  const center = d.centers.find((x) => x.id === c.c)!;
  const w = c.was;
  const days = daysOf(c), extra = extraOf(c);
  const info: [string, string][] = [
    ['강사', c.tch ?? ''],
    ['장소', (c.place ?? []).join(' · ')],
    ['안내', (c.notes ?? []).join(' · ')],
  ].filter(([, v]) => v) as [string, string][];
  return (
    <div className="cl detail">
      <Header home="../" school="../school/" here="sub" />
      <main className="cmain">
      <button className="backrow" onClick={onBack}><IconBack />{backLabel ?? `${center.short === center.name ? center.name : `${center.short} 스포츠센터`} 수업 목록`}</button>
      <section className="dhead">
        <div className="dsport">{c.sport}{c.lv && ` · ${c.lv}`}</div>
        <h2>{nameOf(c)}</h2>
        {!!c.st?.length && <span className="tags"><ChangeTags c={{ ...c, ch: [] }} /></span>}
        <div className="dtime num">{c.t0}<small>~{c.t1}</small></div>
        <div className="week">
          {[...WD].map((x) => (
            <span key={x} className={days.includes(x) ? 'on' : extra.includes(x) ? 'opt' : ''}>{x}</span>
          ))}
        </div>
        {(c.fin || extra) && (
          <p className="hint">
            {extra && `${[...extra].join('·')}요일 ${c.xl ?? '자유 이용'}`}
            {c.fin && extra && ' · '}
            {c.fin && `오리발 ${c.fin.split('').join('·')}요일`}
          </p>
        )}
      </section>
      <section className="dstats">
        <div><span>월 수강료</span><b className="num">{c.fees.length ? c.fees.map((f) => won(f)).join(' / ') : '문의'}</b>{c.fees.length > 0 && <small>원</small>}</div>
        <div><span>정원</span><b className="num">{c.cap ?? '-'}</b><small>명</small></div>
        <div><span>대상</span><b className="small">{c.tl || c.target || '-'}</b>{c.age?.map((a) => <em key={a} className="dage">{a}</em>)}</div>
      </section>
      {info.length > 0 && (
        <section className="dbox">
          {info.map(([k, v]) => <p key={k} className="row"><span>{k}</span><b>{v}</b></p>)}
        </section>
      )}
      {c.ch.length > 0 && w && (
        <section className="dbox">
          <h4>{mon(d.prev)}과 달라진 점</h4>
          {c.ch.includes('fee') && <p className="row"><span>수강료</span><b className="num">{w.fees.map(won).join('/') || '문의'} → {c.fees.map(won).join('/') || '문의'}원</b></p>}
          {c.ch.includes('sched') && <p className="row"><span>요일·시간</span><b>{daysText(w.days)} {w.t0} → {daysText(c.days)} {c.t0}</b></p>}
        </section>
      )}
      {c.ch.includes('new') && (
        <section className="dbox"><h4>{mon(d.month)}에 새로 생긴 반</h4><p className="muted">{mon(d.prev)}에는 없던 반이에요.</p></section>
      )}
      <section className="sec dact">
        <div className="findby">
          <p>신청 화면에서 이 반을 고르세요</p>
          <dl>
            <div><dt>센터</dt><dd>{center.name}</dd></div>
            <div><dt>종목</dt><dd>{c.sport}</dd></div>
            <div><dt>요일</dt><dd>{daysText(days)}</dd></div>
            <div><dt>시간</dt><dd className="num">{c.t0}~{c.t1}</dd></div>
          </dl>
        </div>
        <a className="btn primary" href={LESSON} target="_blank" rel="noopener">공사 수강신청에서 이 반 신청하기 <IconOut /></a>
        <a className="btn ghost" href={c.intro || `https://www.ksponco.or.kr/sports/courses?mid=${SPORT_LIST[c.c]}`} target="_blank" rel="noopener">{center.short} {c.intro ? c.sport : '종목'} 시간표·요금 보기 <IconOut /></a>
      </section>
      </main>
      <Footer base="../" built={d.built} />
    </div>
  );
}

const Q0 = readQuery();
/** 학교 맞춤 결과에서 강좌를 눌러 왔으면 상세의 뒤로가기는 그 결과 화면으로. (주소의 from 은 첫 동기화 때 지워지므로 처음에 읽어 둔다) */
const FROM_SCHOOL = Q0.get('from') === 'school';
const toSchool = () => { const home = location.pathname.replace(/class\/?$/, ''); const from = document.referrer ? new URL(document.referrer).pathname : ''; if (from === home || from === home + 'school/') history.back(); else { try { sessionStorage.setItem('schoolBack', '1'); } catch { /* 없음 */ } location.href = '../'; } };
const pickOpt = (opts: Opt[], v: string | null) => (v && opts.some((o) => o.v === v) ? v : '');

function App() {
  const { data: d, error } = useJson<Data>('../data/courses.json');
  const [hash, go, back] = useHash();
  const [center, setCenter] = useState(Q0.get('c') || 'pool');
  const [sport, setSport] = useState(Q0.get('s') || '');
  const [lv, setLv] = useState(Q0.get('l') || '');
  const [freq, setFreq] = useState(pickOpt(FREQ, Q0.get('f')));
  const [band, setBand] = useState(pickOpt(BAND, Q0.get('t')));
  const [who, setWho] = useState(pickOpt(WHO, Q0.get('w')));
  const [fee, setFee] = useState(pickOpt(FEE, Q0.get('p')));
  const [onlyCh, setOnlyCh] = useState(Q0.get('ch') === '1');
  const [sheet, setSheet] = useState('');
  const [openG, setOpenG] = useState<Record<string, boolean>>({});
  const [toast, setToast] = useState('');
  useQuerySync({ c: center === 'pool' ? '' : center, s: sport, l: sport === SWIM ? lv : '', f: freq, t: band, w: who, p: fee, ch: onlyCh ? '1' : '' }, [center, sport, lv, freq, band, who, fee, onlyCh, sheet, hash]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(''), 2600); return () => clearTimeout(t); }, [toast]);

  // 주소에 없는 센터면 수영장으로
  useEffect(() => { if (d && !d.centers.some((x) => x.id === center)) setCenter('pool'); }, [d, center]);
  // 예전 주소(?s=고급처럼 수영 단계를 종목 자리에 둔 것)는 수영 + 단계로
  useEffect(() => {
    if (!d || !sport || sport === SWIM) return;
    const ce = d.centers.find((x) => x.id === center);
    if (ce?.levels?.includes(sport) && !ce.sports.includes(sport)) { setLv(sport); setSport(SWIM); }
  }, [d, center, sport]);

  const base = useMemo(() => (d ? d.classes.filter((c) => c.c === center && !c.hide) : []), [d, center]);
  const list = useMemo(() => base
    .filter((c) => !sport || c.sport === sport)
    .filter((c) => sport !== SWIM || !lv || c.lv === lv)
    .filter((c) => okFreq(c, freq) && (!band || c.band === band) && okWho(c, who) && okFee(c, fee))
    .filter((c) => !onlyCh || c.ch.length > 0)
    .sort((a, b) => (a.t0 + nameOf(a)).localeCompare(b.t0 + nameOf(b))), [base, sport, lv, freq, band, who, fee, onlyCh]);

  if (error) return <div className="cl"><Header home="../" school="../school/" here="sub" /><main className="cmain"><div className="empty"><b>자료를 불러오지 못했어요</b>잠시 뒤 다시 열어 주세요.</div></main></div>;
  if (!d) return <div className="cl"><Header home="../" school="../school/" here="sub" /><main className="cmain" /></div>;

  if (hash.startsWith('c=')) {
    const c = d.classes.find((x) => `c=${x.c}-${x.no}` === hash);
    if (c) return FROM_SCHOOL && !history.state?.fromList ? <Detail d={d} c={c} onBack={toSchool} backLabel="학교 맞춤 결과로" /> : <Detail d={d} c={c} onBack={back} />;
  }

  const ce = d.centers.find((x) => x.id === center) ?? d.centers[0];
  const facetOf = (id: string) => {
    const cs = d.classes.filter((c) => c.c === id && !c.hide);
    return d.centers.find((x) => x.id === id)!.sports.filter((s) => cs.some((c) => c.sport === s));
  };
  const facet = facetOf(center);
  const levels = ce.levels ?? [];
  const chg = base.filter((c) => c.ch.length > 0).length;
  const gone = d.gone.filter((g) => g.c === center);
  const pick = (k: string, opts: Opt[], v: string) => (v ? opts.find((o) => o.v === v)?.label ?? k : k);
  const resetAll = () => { setSport(''); setLv(''); setFreq(''); setBand(''); setWho(''); setFee(''); setOnlyCh(false); };
  const pickSport = (s: string) => { setSport(sport === s ? '' : s); setLv(''); };
  const switchCenter = (id: string) => {
    if (id === center) return;
    setCenter(id); setOpenG({});
    const dropped: string[] = [];
    if (sport && !facetOf(id).includes(sport)) { dropped.push(sport); setSport(''); setLv(''); }
    else if (lv && !(d.centers.find((x) => x.id === id)?.levels ?? []).includes(lv)) { dropped.push(lv); setLv(''); }
    const nb = d.classes.filter((c) => c.c === id && !c.hide && c.ch.length > 0).length;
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
      <div className="ptitle"><h1>수업 고르기</h1><span>{mon(d.month)} 수업</span></div>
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
            <button className="chip" aria-pressed={!sport} onClick={() => { setSport(''); setLv(''); }}>모든 종목</button>
            {facet.map((s) => <button key={s} className="chip" aria-pressed={sport === s} onClick={() => pickSport(s)}>{s}</button>)}
          </div>
          {sport === SWIM && levels.length > 1 && (
            <div className="chips lvchips" aria-label="수영 단계">
              <button className="chip" aria-pressed={!lv} onClick={() => setLv('')}>모든 단계</button>
              {levels.map((l) => <button key={l} className="chip" aria-pressed={lv === l} onClick={() => setLv(lv === l ? '' : l)}>{l}</button>)}
            </div>
          )}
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
          {chg === 0 && <p>{mon(d.prev)}과 비교해 수강료·요일·시간이 바뀐 반은 없어요.</p>}
          {gone.length > 0 && <button className="linkbtn" onClick={() => setSheet('gone')}>{mon(d.prev)}에 있다가 없어진 반 {gone.length}개</button>}
        </div>
      )}
      </main>
      <Footer base="../" built={d.built} />

      {sheet === 'freq' && <Picker title="일주일에 몇 번" opts={FREQ} value={freq} onPick={setFreq} onClose={() => setSheet('')} />}
      {sheet === 'band' && <Picker title="시작 시간" opts={BAND} value={band} onPick={setBand} onClose={() => setSheet('')} />}
      {sheet === 'who' && <Picker title="누가 배우나요" opts={WHO} value={who} onPick={setWho} onClose={() => setSheet('')} />}
      {sheet === 'fee' && <Picker title="월 수강료" opts={FEE} value={fee} onPick={setFee} onClose={() => setSheet('')} />}
      {sheet === 'gone' && (
        <Sheet title={`${mon(d.month)}에 없는 반`} onClose={() => setSheet('')}>
          <ul className="gonelist">
            {gone.map((g) => <li key={g.no}><span className="num">{g.t0}</span><span>{g.nm || g.name}</span></li>)}
          </ul>
        </Sheet>
      )}
      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
