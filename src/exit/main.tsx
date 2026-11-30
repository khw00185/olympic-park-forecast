import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/ui.css';
import '../shared/brand.css';
import './exit.css';
import { Caret, IconOut, Picker, Sheet, WD, shortDay, useJson } from '../shared/ui';
import { Footer, Header, IChev } from '../shared/brand';

type Night = {
  date: string; title: string; start: string; run: number | null; others: string[]; bins: number[]; base: number[];
  peak: number; peakAt: number; surge: [number, number] | null; surgeCars: number; full: number; fullFrom: number | null; fullTo: number | null;
  showCars: number; p50: number | null; p90: number | null; gates: Record<string, number> | null;
};
type Exit = { built: string; bin: number; cap: number; pre: number; quietPeak: number; quietDays: number; nights: Night[]; sources: { id: string; name: string; rows: number; from: string; to: string }[] };
type Sub = { source: string; from: string; to: string; hours: number[]; rows: Record<string, { n: number; on: number[] }> };
type Rent = { events: { d: string; v: string; t: string; s: string }[]; subway: Sub | null };
type Last = { source: string; asOf: string; rows: { st: string; line: string; wk: number; dir: number; dest: string; t: string }[] };
type Arr = { ok: boolean; at?: string; rows?: { line: string; to: string; msg: string; sec: number }[] };

const nowKST = () => new Date(Date.now() + 9 * 3600e3);
const todayKST = () => nowKST().toISOString().slice(0, 10);
const hm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(((m % 60) + 60) % 60).padStart(2, '0')}`;
const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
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
function level(n: Night, i: number, d: Exit) {
  const off = i * d.bin - d.pre, v = n.bins[i] ?? 0;
  if (v >= 0.8 * d.cap * d.bin) return 3;
  if (n.surge && off >= n.surge[0] && off < n.surge[1]) return 2;
  if (v >= 1.5 * Math.max(n.base[i] ?? 0, 1) && v >= 0.3 * d.cap * d.bin) return 1;
  return 0;
}

const WAITS = [0, 10, 20, 30, 40];
const LATER = 20; // 첫 화면 둘째 줄: 20분 뒤
// KSPO DOME → 올림픽공원역: 카카오맵 걷기 길찾기(2026-11-30 확인) 675m, 시속 4km 기준 10분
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
  const [why, setWhy] = useState(false);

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
  const late = later.out - now.out; // 쉬다 나가면 출구를 몇 분 늦게 나가나
  const maxM = Math.max(...rows.map((q) => q.m), 1);
  const lo = -20, hi = 70, cells = (hi - lo) / d.bin;
  const src0 = d.sources[0];
  const ym = src0 ? `${Number(src0.from.slice(0, 4))}년 ${Number(src0.from.slice(5, 7))}월 ` : '';
  const openCar = (x: number) => { setW(x); setWhy(false); setSheet('car'); };

  return (
    <div className="ex">
      <Header home="../" school="../school/" here="sub" />
      <main className="wrap narrow">
      <p className="step">퇴장 길잡이</p>
      {show ? (
        <button className="showbar" onClick={() => setSheet('show')}>
          <span className="num">{shortDay(show.d)} {show.s}</span>
          <span className="stitle">{show.t}</span>
          <Caret />
        </button>
      ) : <div className="showbar"><span className="stitle">앞으로 잡힌 KSPO DOME 저녁 공연이 없어요</span></div>}

      <section className="hero">
        <h1 className="num">{late > 0 ? <>{LATER}분 쉬다 나가도 <b>{late}분만 늦어요</b></> : <>{LATER}분 쉬다 나가도 <b>늦지 않아요</b></>}</h1>
        <p className="num">출구 줄은 보통 {now.q}분에서 {later.q}분으로 줄어요</p>
      </section>

      <ul className="choices">
        <li><button onClick={() => openCar(0)}>
          <i className="ic"><IcCar /></i>
          <span className="ct"><b>바로 나가기</b><small className="num">출구 줄 <u>{now.text}</u></small></span>
          <em className="num"><small>끝나고</small>{now.out}분 뒤 출구</em><IChev />
        </button></li>
        <li><button onClick={() => openCar(LATER)}>
          <i className="ic"><IcWait /></i>
          <span className="ct"><b>{LATER}분 쉬다 나가기</b><small className="num">출구 줄 <u className="good">{later.text}</u></small></span>
          <em className="num"><small>끝나고</small>{later.out}분 뒤 출구</em><IChev />
        </button></li>
        <li><button onClick={() => setSheet('subway')}>
          <i className="ic"><IcTrain /></i>
          <span className="ct"><b>지하철 타기</b><small>올림픽공원역 5·9호선</small></span>
          <em className="num"><small>역까지</small>걸어서 {WALK.min}분</em><IChev />
        </button></li>
      </ul>

      <p className="basis">
        {ym}KSPO DOME 저녁 공연 {N}번의 출차 기록이에요. 실제와 다를 수 있어요.{' '}
        <button onClick={() => { setWhy(true); setSheet('car'); }}>어떻게 계산했나요</button>
      </p>
      </main>
      <Footer base="../" />

      {sheet === 'show' && <Picker title="어느 공연" opts={shows.map((s) => ({ v: s.d, label: `${shortDay(s.d)} ${s.s}`, sub: s.t.length > 22 ? s.t.slice(0, 22) + '…' : s.t }))} value={show?.d ?? ''} onPick={setPick} onClose={() => setSheet('')} />}
      {sheet === 'car' && (
        <Sheet title="언제 나갈까" onClose={() => setSheet('')}>
          <div className="car">
            <p className="cq">공연 끝나고 <b>{wlabel(w)}</b> 나가면</p>
            <div className="cbig num">끝나고 {cur.out}분 뒤 출구</div>
            <p className="crange num">{cur.x > 0 ? `${cur.x}분 쉬고 ` : ''}출구 줄 보통 {cur.m >= 1 ? cur.text : cur.hi >= 1 ? '거의 없음' : '없음'}{cur.hi >= 1 ? ` · 지난 ${N}번은 줄 ${cur.lo}~${cur.hi}분` : ''}</p>
            <div className="kbars">
              {rows.map((q) => (
                <button key={q.x} aria-pressed={q.x === w} onClick={() => setW(q.x)}>
                  <span>{wlabel(q.x)}</span>
                  <span className="kb"><i style={{ width: `${Math.max(3, (q.m / maxM) * 100)}%` }} /></span>
                  <b className="num">{q.out}분 뒤 출구<small>줄 {q.text}</small></b>
                </button>
              ))}
            </div>
            <button className="whybtn" aria-expanded={why} onClick={() => setWhy(!why)}>어떻게 계산했나요 <Caret /></button>
            {why && (
              <div className="why">
                <p>공사가 연 입출차 기록은 차 1대가 들어온 시각·나간 시각 1줄이에요. 공연이 끝난 시각과 줄 선 시간은 기록에 없어서, 출구로 <b>실제 나간 차 수</b>로 봤어요.</p>
                <ul>
                  <li><b>바로(0분)</b>: 공연 뒤 출차가 몰리기 시작한 때. 실제 끝난 시각보다 주차장까지 걸어 나오는 만큼 늦어요.</li>
                  <li><b>n분</b>: 그때부터 몰림이 끝날 때까지 나간 차 수를 가장 빨리 나간 속도(1분 {d.cap}대)로 나눈 값. 줄 맨 뒤에 섰다고 본 추정이에요.</li>
                  <li><b>출구 나감</b>: 쉰 시간 + 줄. 바로 나가는 쪽이 늘 가장 먼저 나가고, 쉬면 줄에 서 있는 시간만 줄어요.</li>
                  <li><b>보통</b>: 지난 공연 {N}번의 가운데 값. 바로 나가면 앞에 약 {(Math.round((now.m * d.cap) / 10) * 10).toLocaleString()}대.</li>
                  <li><b>몰림</b>: 공연 없는 날 같은 시각의 2배 이상이면서 5분 {Math.round(d.cap * 0.45 * d.bin)}대 이상. <b>꽉 참</b>: 5분 {Math.round(d.cap * 0.8 * d.bin)}대 이상.</li>
                </ul>
                <div className="strip">
                  {nights.map((n) => (
                    <div className="srow" key={n.date}>
                      <span className="sd num">{Number(n.date.slice(5, 7))}.{Number(n.date.slice(8, 10))} {WD[(new Date(n.date + 'T00:00:00+09:00').getDay() + 6) % 7]}</span>
                      <div className="cells">
                        {Array.from({ length: cells }, (_, k) => <i key={k} className={`l${level(n, (n.surge![0] + lo + d.pre) / d.bin + k, d)}`} />)}
                        <em style={{ left: `${((w - lo) / (hi - lo)) * 100}%` }} />
                      </div>
                    </div>
                  ))}
                  <div className="axis num">
                    {[0, 30, 60].map((x) => <span key={x} style={{ left: `${((x - lo) / (hi - lo)) * 100}%` }}>{x === 0 ? '바로' : `${x}분`}</span>)}
                  </div>
                  <div className="legend"><span><i className="l3" />꽉 참</span><span><i className="l2" />몰림</span><span><i className="l0" />평소</span></div>
                </div>
                <table className="ntab num">
                  <thead><tr><th>날짜</th><th>시작</th><th>몰린 시각</th><th>5분 최대</th></tr></thead>
                  <tbody>
                    {nights.map((n) => (
                      <tr key={n.date}><td>{n.date.slice(2).replace(/-/g, '.')}</td><td>{n.start}</td>
                        <td>{hm(toMin(n.start) + n.surge![0])}~{hm(toMin(n.start) + n.surge![1])}</td><td>{n.peak}대</td></tr>
                    ))}
                  </tbody>
                </table>
                <p className="dim">자료: 공공데이터포털 {d.sources.map((s) => `${s.name.replace('한국체육산업개발_', '')}(${s.from.slice(0, 7)}, ${s.rows.toLocaleString()}대)`).join(', ')}, 올림픽공원 홈페이지 공연 일정. 관객 수는 예측하지 않아요. 마지막 계산 {d.built}.</p>
              </div>
            )}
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
  const ra = sub?.rows[`olympic5|0|${wk}|dome`], rb = sub?.rows[`olympic5|0|${wk}|nodome`];
  const a = ra && rb && ra.n >= 20 && rb.n >= 20 ? ra : undefined, b = a ? rb : undefined; // 20일 미만 묶음은 숫자를 내지 않음
  const hrs = [19, 20, 21, 22, 23];
  const mx = a && b ? Math.max(...hrs.map((h) => Math.max(a.on[h - 6], b.on[h - 6]))) : 1;
  const lastRows = last ? last.rows.filter((x) => x.st === '올림픽공원' && x.wk ===(wk === 'wk' ? 1 : wk === 'sat' ? 2 : 3)) : [];
  return (
    <Sheet title="지하철 타기" onClose={onClose}>
      <div className="why">
        <p className="cq">KSPO DOME에서 올림픽공원역까지</p>
        <div className="cbig num">걸어서 {WALK.min}분</div>
        <p className="crange num">{WALK.m}m · 카카오맵 걷기 길찾기 기준</p>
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
            <p className="dim">{last!.source}, {last!.asOf} 확인. 행선지마다 가장 늦은 열차예요.</p>
          </>
        )}
        {a && b && (
          <>
            <div className="mini">올림픽공원역(5호선)에서 탄 사람 · {WDN[wk]}</div>
            <div className="hbars">
              {hrs.map((h) => (
                <div className="hb" key={h}>
                  <span className="num">{h}시</span>
                  <div><i className="dome" style={{ width: `${(a.on[h - 6] / mx) * 100}%` }} /><i style={{ width: `${(b.on[h - 6] / mx) * 100}%` }} /></div>
                  <b className="num">{a.on[h - 6].toLocaleString()}</b>
                </div>
              ))}
            </div>
            <div className="legend"><span><i className="l3" />DOME 저녁 공연 날 {a.n}일 평균</span><span><i className="l0" />DOME 공연 없는 {WDN[wk]} {b.n}일 평균</span></div>
            <p className="dim">{sub!.source} {sub!.from.slice(0, 4)}~{sub!.to.slice(0, 4)}. 5호선 개찰구만 센 값이고 9호선은 이 자료에 없어요.</p>
          </>
        )}
        <a className="out" href="https://map.naver.com/p/search/올림픽공원역" target="_blank" rel="noopener">지금 도착하는 열차 보기 <IconOut /></a>
      </div>
    </Sheet>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
