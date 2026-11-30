import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/ui.css';
import '../shared/brand.css';
import './exit.css';
import { Caret, IconOut, Picker, Sheet, shortDay, useJson } from '../shared/ui';
import { Footer, Header, IChev } from '../shared/brand';

type Night = {
  date: string; title: string; start: string; run: number | null; others: string[]; bins: number[]; base: number[];
  peak: number; peakAt: number; surge: [number, number] | null; surgeCars: number; full: number; fullFrom: number | null; fullTo: number | null;
  showCars: number; p50: number | null; p90: number | null; gates: Record<string, number> | null;
};
type Exit = { built: string; bin: number; cap: number; pre: number; quietPeak: number; quietDays: number; nights: Night[]; sources: { id: string; name: string; rows: number; from: string; to: string }[] };
type Sub = { source: string; from: string; to: string; hours: number[]; rows: Record<string, { n: number; on: number[] }>; source9?: { source: string; from: string; to: string } };
type Rent = { events: { d: string; v: string; t: string; s: string }[]; subway: Sub | null };
type Last = { source: string; asOf: string; rows: { st: string; line: string; wk: number; dir: number; dest: string; t: string }[] };
type Arr = { ok: boolean; at?: string; rows?: { line: string; to: string; msg: string; sec: number }[] };

const nowKST = () => new Date(Date.now() + 9 * 3600e3);
const todayKST = () => nowKST().toISOString().slice(0, 10);
const hm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(((m % 60) + 60) % 60).padStart(2, '0')}`;
const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
/** 기다림 문구: 1분 넘으면 '약 N분', 아니면 null */
const waitTxt = (q: { m: number; q: number }) => (q.m >= 1 ? `약 ${q.q}분` : null);
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };
const wdKey = (iso: string) => { const g = new Date(iso + 'T00:00:00+09:00').getDay(); return g === 6 ? 'sat' : g === 0 ? 'sun' : 'wk'; };
const clock = (t: string) => (Number(t.slice(0, 2)) >= 24 ? `${String(Number(t.slice(0, 2)) - 24).padStart(2, '0')}${t.slice(2)}` : t);
const WDN: Record<string, string> = { wk: '평일', sat: '토요일', sun: '일요일' };

/** 그 밤, 공연 시작 뒤 off 분에 나서면: 몰림 전 / 몰림 중(그때부터 몰림이 끝날 때까지 나간 차 수) / 풀린 뒤 */
function ahead(n: Night, off: number, d: Exit) {
  if (!n.surge) return { st: 'none' as const, cars: 0 };
  if (off < n.surge[0]) return { st: 'before' as const, cars: 0 };
  if (off >= n.surge[1]) return { st: 'after' as const, cars: 0 };
  const i0 = Math.floor((off + d.pre) / d.bin), i1 = (n.surge[1] + d.pre) / d.bin;
  let cars = 0;
  for (let i = i0; i < i1; i++) cars += n.bins[i] ?? 0;
  return { st: 'in' as const, cars };
}

const WAITS = [0, 10, 20, 30, 40];
const LATER = 20; // 첫 화면 둘째 줄: 20분 뒤
// KSPO DOME → 올림픽공원역: 카카오맵 걷기 길찾기(2026-11-30) 675m, 시속 4km 기준 10분
const WALK = { min: 10, m: 675 };
const wlabel = (x: number) => (x === 0 ? '바로' : `${x}분 뒤`);

const IcCar = () => (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><path d="M4 16v-3.2l1.7-4.4A2 2 0 0 1 7.6 7h8.8a2 2 0 0 1 1.9 1.4l1.7 4.4V16M4 16h16M4 16v2M20 16v2M7.5 13h.01M16.5 13h.01" /></svg>);
const IcWait = () => (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><circle cx="12" cy="12" r="8.5" /><path d="M12 7.5V12l3 2" /></svg>);
const IcTrain = () => (<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round"><rect x="6" y="3.5" width="12" height="13" rx="3" /><path d="M6 11h12M9.5 13.8h.01M14.5 13.8h.01M8.5 20l1.5-3.5M15.5 20L14 16.5" /></svg>);

function App() {
  const { data: d, error } = useJson<Exit>('../data/exit.json');
  const { data: r } = useJson<Rent>('../data/rent.json');
  const [pick, setPick] = useState('');
  const [sheet, setSheet] = useState('');
  const [w, setW] = useState(0);

  const shows = useMemo(() => (r ? r.events.filter((e) => e.v === 'dome' && e.s && e.s >= '14:00' && e.d >= todayKST()).slice(0, 12) : []), [r]);
  const show = shows.find((s) => s.d === pick) ?? shows[0];

  if (error) return <div className="ex"><Header home="../" school="../school/" here="sub" /><main className="wrap narrow"><div className="hold"><b>자료를 불러오지 못했어요</b>잠시 뒤 다시 열어 주세요.</div></main></div>;
  if (!d || !r) return <div className="ex"><Header home="../" school="../school/" here="sub" /><main className="wrap narrow" /></div>;
  const nights = d.nights.filter((n) => n.surge);
  const N = nights.length;
  // 공연이 끝난 시각은 기록에 없다. 지난 공연 밤마다 '차가 몰려 나오기 시작한 때'(몰림 시작)를 0분으로 놓는다.
  // x분 뒤에 나서면: 그때부터 몰림이 끝날 때까지 실제로 나간 차 ÷ 1분 최대 출차(cap). 이미 풀린 밤은 0분. 밤들의 중앙값이 '보통'.
  const at = (x: number) => {
    const mins = nights.map((n) => ahead(n, n.surge![0] + x, d).cars / d.cap);
    const m = med(mins), lo = Math.round(Math.min(...mins)), hi = Math.round(Math.max(...mins));
    // out = 공연 끝나고 몇 분 뒤에 출구를 나가나(쉰 시간 + 줄). 밤마다 x 는 같으니 가운데 값도 x + m.
    return { x, m, lo, hi, q: Math.round(m), out: Math.round(x + m), text: m >= 1 ? `${Math.round(m)}분` : hi >= 1 ? '거의 없음' : '없음' };
  };
  const rows = WAITS.map(at);
  const now = at(0), later = at(LATER), cur = at(w);
  const maxM = Math.max(...rows.map((q) => q.m), 1);
  // 끝나는 시각은 일정에 없다. 지난 공연 밤마다 시작에서 출차가 몰리기 시작한 때까지의 가운데 값(이 화면의 '공연 끝' 0분)을 더한다.
  const endOff = Math.round(med(nights.map((n) => n.surge![0])) / 5) * 5;
  const span = (s: string) => `${s}~${hm(toMin(s) + endOff)}`;
  const nowW = waitTxt(now), laterW = waitTxt(later), curW = waitTxt(cur);
  const openCar = (x: number) => { setW(x); setSheet('car'); };

  return (
    <div className="ex">
      <Header home="../" />
      <main className="wrap narrow">
      <p className="step">가장 덜 막히는 퇴장 시간, 지난 공연 기록으로 찾아 드려요</p>
      {show ? (
        <button className="showbar" onClick={() => setSheet('show')}>
          <span className="num">{shortDay(show.d)} {span(show.s)}</span>
          <span className="stitle">{show.t}</span>
          <Caret />
        </button>
      ) : <div className="showbar"><span className="stitle">앞으로 잡힌 KSPO DOME 저녁 공연이 없어요</span></div>}

      <section className="hero">
        <h1 className="num">{LATER}분 쉬다 나가면<br />{laterW ? <>출구에서 <b>{laterW}만 기다려요</b></> : <><b>기다리지 않고</b> 나가요</>}</h1>
        <p className="num">{nowW ? `공연 끝나자마자 나가면 출구에서 ${nowW} 기다려요` : '공연 끝나자마자 나가도 거의 기다리지 않아요'}</p>
      </section>

      <ul className="choices">
        <li><button onClick={() => openCar(0)}>
          <i className="ic"><IcCar /></i>
          <span className="ct"><b>바로 나가기</b><small>공연 끝나자마자 출발</small></span>
          <em className="num"><small>출구에서</small>{nowW ? `${nowW} 대기` : '대기 거의 없음'}</em><IChev />
        </button></li>
        <li><button onClick={() => openCar(LATER)}>
          <i className="ic"><IcWait /></i>
          <span className="ct"><b>{LATER}분 쉬다 나가기</b><small>근처에서 쉬었다 출발</small></span>
          <em className={`num${(later.m < now.m) ? ' good' : ''}`}><small>출구에서</small>{laterW ? `${laterW} 대기` : '대기 거의 없음'}</em><IChev />
        </button></li>
        <li><button onClick={() => setSheet('subway')}>
          <i className="ic"><IcTrain /></i>
          <span className="ct"><b>지하철 타기</b><small>올림픽공원역 5·9호선</small></span>
          <em className="num"><small>역까지</small>걸어서 {WALK.min}분</em><IChev />
        </button></li>
      </ul>
      </main>
      <Footer base="../" />

      {sheet === 'show' && <Picker title="어느 공연" opts={shows.map((s) => ({ v: s.d, label: `${shortDay(s.d)} ${span(s.s)}`, desc: s.t }))} value={show?.d ?? ''} onPick={setPick} onClose={() => setSheet('')} />}
      {sheet === 'car' && (
        <Sheet title="언제 나갈까" onClose={() => setSheet('')}>
          <div className="car">
            <p className="cq">공연 끝나고 <b>{wlabel(w)}</b> 출발하면</p>
            <div className="cbig num">{curW ? `출구에서 ${curW} 대기` : '거의 기다리지 않아요'}</div>
            {cur.hi >= 1 && <p className="crange num">지난 공연 {N}번은 {cur.lo}~{cur.hi}분</p>}
            <div className="kbars">
              {rows.map((q) => (
                <button key={q.x} aria-pressed={q.x === w} onClick={() => setW(q.x)}>
                  <span>{wlabel(q.x)}</span>
                  <span className="kb"><i style={{ width: `${Math.max(3, (q.m / maxM) * 100)}%` }} /></span>
                  <b className="num">{waitTxt(q) ?? '거의 없음'}</b>
                </button>
              ))}
            </div>
          </div>
        </Sheet>
      )}
      {sheet === 'subway' && <SubwaySheet date={show?.d ?? todayKST()} sub={r.subway} onClose={() => setSheet('')} />}
    </div>
  );
}

function useApi<T>(url: string) {
  const [v, setV] = useState<T | null | false>(null);
  useEffect(() => {
    fetch(url, { cache: 'no-store' }).then((x) => (x.ok ? x.json() : Promise.reject())).then((j) => setV(j && j.ok ? j : false)).catch(() => setV(false));
  }, [url]);
  return v;
}

function SubwaySheet({ date, sub, onClose }: { date: string; sub: Sub | null; onClose: () => void }) {
  const arr = useApi<Arr>('../api/subway');
  const { data: last } = useJson<Last>('../data/lasttrain.json');
  const wk = wdKey(date);
  // 5·9호선 따로. 20일 미만 묶음은 숫자를 내지 않음
  const pair = (ln: string) => { const a = sub?.rows[`olympic${ln}|0|${wk}|dome`], b = sub?.rows[`olympic${ln}|0|${wk}|nodome`]; return a && b && a.n >= 20 && b.n >= 20 ? { ln, a, b } : null; };
  const lines = ['5', '9'].map(pair).filter((x): x is NonNullable<ReturnType<typeof pair>> => !!x);
  const hrs = [19, 20, 21, 22, 23];
  const mx = Math.max(1, ...lines.flatMap(({ a, b }) => hrs.map((h) => Math.max(a.on[h - 6], b.on[h - 6]))));
  const lastRows = last ? last.rows.filter((x) => x.st === '올림픽공원' && x.wk ===(wk === 'wk' ? 1 : wk === 'sat' ? 2 : 3)) : [];
  return (
    <Sheet title="지하철 타기" onClose={onClose}>
      <div className="why">
        <p className="cq">KSPO DOME에서 올림픽공원역까지</p>
        <div className="cbig num">걸어서 {WALK.min}분</div>
        <p className="crange num">{WALK.m}m</p>
        {arr && arr.rows && (
          <>
            <div className="mini">지금 올림픽공원역 도착 <span className="num dim">{arr.at}</span></div>
            <ul className="arr">{arr.rows.slice(0, 6).map((x, i) => <li key={i}><span className="ln">{x.line}</span><span>{x.to}</span><b>{x.msg}</b></li>)}</ul>
          </>
        )}
        {lastRows.length > 0 && (
          <>
            <div className="mini">{WDN[wk]} 막차 <span className="dim">올림픽공원역 출발</span></div>
            <ul className="arr">{lastRows.map((x, i) => <li key={i}><span className="ln">{x.line}</span><span>{x.dest}행</span><b className="num">{clock(x.t)}</b></li>)}</ul>
          </>
        )}
        {lines.length > 0 && (
          <>
            <div className="mini">공연 날 vs 공연 없는 {WDN[wk]}, 올림픽공원역 승차 인원</div>
            {lines.map(({ ln, a, b }) => (
              <div className="hline" key={ln}>
                <p className="hl">{ln}호선</p>
                <div className="hbars">
                  {hrs.map((h) => (
                    <div className="hb" key={h}>
                      <span className="num">{h}시</span>
                      <div><i className="dome" style={{ width: `${(a.on[h - 6] / mx) * 100}%` }} /><i style={{ width: `${(b.on[h - 6] / mx) * 100}%` }} /></div>
                      <b className="num">{a.on[h - 6].toLocaleString()}</b>
                    </div>
                  ))}
                </div>
              </div>
            ))}
            <div className="legend"><span><i className="l3" />DOME 저녁 공연 날 {lines[0].a.n}일 평균</span><span><i className="l0" />공연 없는 {WDN[wk]} {lines[0].b.n}일 평균</span></div>
          </>
        )}
        <a className="out" href="https://map.naver.com/p/search/올림픽공원역" target="_blank" rel="noopener">지금 도착하는 열차 보기 <IconOut /></a>
      </div>
    </Sheet>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
