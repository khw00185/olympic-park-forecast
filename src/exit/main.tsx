import { StrictMode, useEffect, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/ui.css';
import './exit.css';
import { Caret, IconOut, IconRight, Picker, Sheet, Top, WD, shortDay, useJson } from '../shared/ui';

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
type Bike = { ok: boolean; at?: string; rows?: { name: string; bikes: number; racks: number; m: number }[] };

const nowKST = () => new Date(Date.now() + 9 * 3600e3);
const todayKST = () => nowKST().toISOString().slice(0, 10);
const hm = (m: number) => `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(((m % 60) + 60) % 60).padStart(2, '0')}`;
const toMin = (s: string) => Number(s.slice(0, 2)) * 60 + Number(s.slice(3, 5));
const med = (a: number[]) => { const s = [...a].sort((x, y) => x - y); return s.length ? (s.length % 2 ? s[(s.length - 1) / 2] : (s[s.length / 2 - 1] + s[s.length / 2]) / 2) : 0; };
const wdKey = (iso: string) => { const g = new Date(iso + 'T00:00:00+09:00').getDay(); return g === 6 ? 'sat' : g === 0 ? 'sun' : 'wk'; };
const WDN: Record<string, string> = { wk: '평일', sat: '토요일', sun: '일요일' };
const hmin = (m: number) => `${Math.floor(m / 60)}시간${m % 60 ? ` ${m % 60}분` : ''}`;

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

const WAITS = [0, 10, 20, 30, 40, 50];

function App() {
  const { data: d, error } = useJson<Exit>('../data/exit.json');
  const { data: r } = useJson<Rent>('../data/rent.json');
  const [pick, setPick] = useState('');
  const [sheet, setSheet] = useState('');
  const [w, setW] = useState(0);

  const shows = useMemo(() => (r ? r.events.filter((e) => e.v === 'dome' && e.s && e.s >= '14:00' && e.d >= todayKST()).slice(0, 12) : []), [r]);
  const show = shows.find((s) => s.d === pick) ?? shows[0];

  if (error) return <div className="page"><Top title="퇴장 길잡이" /><div className="empty"><b>자료를 불러오지 못했어요</b>잠시 뒤 다시 열어 주세요.</div></div>;
  if (!d || !r) return <div className="page"><Top title="퇴장 길잡이" /></div>;
  const nights = d.nights.filter((n) => n.surge);
  const N = nights.length;
  const s0 = show ? toMin(show.s) : 18 * 60;
  // 공연이 끝난 시각은 기록에 없다. 지난 공연 밤마다 '차가 몰려 나오기 시작한 때'(몰림 시작)를 0분으로 놓고 줄을 세운다.
  const starts = nights.map((n) => n.surge![0]);
  const outAt = Math.round(med(starts) / 5) * 5, outLo = Math.min(...starts), outHi = Math.max(...starts);
  const at = (x: number) => {
    const res = nights.map((n) => ahead(n, n.surge![0] + x, d));
    const inN = res.filter((q) => q.st === 'in');
    const cars = Math.round(med(inN.map((q) => q.cars)) / 10) * 10;
    return { k: inN.length, cars, mins: Math.max(1, Math.round(cars / d.cap)), tone: inN.length * 2 > N ? 'bad' : inN.length > 0 ? 'mid' : 'good' };
  };
  const rows = WAITS.map((x) => ({ x, ...at(x) }));
  const cur = rows.find((q) => q.x === w)!;
  const maxCars = Math.max(...rows.map((q) => q.cars), 1);
  const easy = rows.find((q) => q.tone !== 'bad');
  const lo = -20, hi = 70, cells = (hi - lo) / d.bin;
  const src = d.sources.map((s) => s.name.replace('한국체육산업개발_', '')).join(' · ');

  return (
    <div className="page exit">
      <Top title="퇴장 길잡이" />
      {show ? (
        <button className="showbar" onClick={() => setSheet('show')}>
          <span className="sdate num">{shortDay(show.d)}<b>{show.s}</b></span>
          <span className="stitle">{show.t}</span>
          <Caret />
        </button>
      ) : <div className="showbar"><span className="stitle">앞으로 잡힌 KSPO DOME 저녁 공연이 없어요.</span></div>}

      <section className={`ans ${cur.tone}`}>
        <div className="q">공연 끝나고 <b>{w === 0 ? '바로' : `${w}분 뒤`}</b> 차를 빼면</div>
        {cur.tone === 'good' ? <div className="big">출구 풀림</div> : <div className="big num">앞에 약 {cur.cars.toLocaleString()}<small>대</small></div>}
        <div className="sub">
          {cur.tone === 'good'
            ? `지난 DOME 저녁 공연 ${N}번 모두 이때는 몰림이 끝나 있었어요`
            : <>다 빠지는 데 <b className="num">약 {cur.mins}분</b>(추정) · 지난 DOME 저녁 공연 {N}번 중 <b className="num">{cur.k}번</b>이 이때 몰림</>}
        </div>
      </section>

      <section className="sec">
        <div className="label">끝나고 몇 분 뒤에 나갈까</div>
        <div className="waits">
          {rows.map((q) => (
            <button key={q.x} className={`wrow ${q.tone}`} aria-pressed={q.x === w} onClick={() => setW(q.x)}>
              <span className="wl">{q.x === 0 ? '바로' : `${q.x}분 뒤`}</span>
              <span className="wbar"><i style={{ width: `${q.tone === 'good' ? 0 : Math.max(4, (q.cars / maxCars) * 100)}%` }} /></span>
              <b className="num">{q.tone === 'good' ? '풀림' : `약 ${q.mins}분`}</b>
              <small className="num">{q.k}/{N}</small>
            </button>
          ))}
        </div>
        <p className="note">
          {easy && easy.x > 0 && <><b className="num">{easy.x}분</b> 기다리면 지난 {N}번 중 <b className="num">{N - easy.k}번</b>은 줄 없이 나갔어요. </>}
          오른쪽 작은 숫자는 그때 몰렸던 밤 수예요.
        </p>
        {show && <p className="note">이 공연은 <b className="num">{hm(s0 + outAt)}</b>쯤 차가 나오기 시작할 거예요(추정). 지난 {N}번은 공연 시작 {hmin(outLo)}~{hmin(outHi)} 뒤였어요.</p>}
      </section>

      <section className="sec">
        <div className="label">지난 KSPO DOME 저녁 공연 {N}번의 출구</div>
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
            {[0, 30, 60].map((x) => <span key={x} style={{ left: `${((x - lo) / (hi - lo)) * 100}%` }}>{x === 0 ? '끝' : `${x}분`}</span>)}
          </div>
          <div className="legend"><span><i className="l3" />꽉 참(1분 {Math.round(d.cap * 0.8)}대 이상)</span><span><i className="l2" />몰림</span><span><i className="l0" />평소</span></div>
        </div>
        <button className="linkbtn" onClick={() => setSheet('why')}>어떻게 계산했나요</button>
      </section>

      <section className="sec">
        <div className="label">차 말고</div>
        <ul className="ways">
          <li><button onClick={() => setSheet('subway')}><span><b>지하철</b><small>올림픽공원역 5·9호선 · 몽촌토성역 8호선</small></span><IconRight /></button></li>
          <li><button onClick={() => setSheet('bike')}><span><b>따릉이</b><small>공원 둘레 대여소 남은 자전거</small></span><IconRight /></button></li>
          <li><a href="../lost/"><span><b>두고 온 물건</b><small>공원 습득물 찾기</small></span><IconRight /></a></li>
        </ul>
      </section>

      <footer className="foot">
        <p>자료: 공공데이터포털 {src}({d.sources.map((s) => `${s.from.slice(0, 7)}${s.from.slice(0, 7) !== s.to.slice(0, 7) ? '~' + s.to.slice(0, 7) : ''} ${s.rows.toLocaleString()}대`).join(', ')}), 올림픽공원 홈페이지 공연 일정. 관객 수를 예측하지 않고 같은 공연장 지난 공연 날 기록만 보여 줘요. 마지막 계산 {d.built}.</p>
      </footer>

      {sheet === 'show' && <Picker title="어느 공연" opts={shows.map((s) => ({ v: s.d, label: `${shortDay(s.d)} ${s.s}`, sub: s.t.length > 22 ? s.t.slice(0, 22) + '…' : s.t }))} value={show?.d ?? ''} onPick={setPick} onClose={() => setSheet('')} />}
      {sheet === 'why' && (
        <Sheet title="어떻게 계산했나요" onClose={() => setSheet('')}>
          <div className="why">
            <p>공사가 연 입출차 기록은 차 1대가 들어온 시각·나간 시각 1줄이에요. 공연이 끝난 시각과 줄 선 시간은 기록에 없어서, 출구로 <b>실제 나간 차 수</b>로 봤어요.</p>
            <ul>
              <li><b>끝(0분)</b>: 공연 뒤 출차가 몰리기 시작한 때. 실제 끝난 시각보다 주차장까지 걸어 나오는 만큼 늦어요.</li>
              <li><b>평소</b>: DOME 공연이 없는 날 같은 시각 5분 동안 나간 차의 중앙값(공연 없는 밤 최대 5분 {Math.round(d.quietPeak)}대).</li>
              <li><b>몰림</b>: 평소의 2배 이상이면서 5분 {Math.round(d.cap * 0.45 * d.bin)}대 이상.</li>
              <li><b>꽉 참</b>: 5분 {Math.round(d.cap * 0.8 * d.bin)}대 이상. 기록에서 가장 많이 나간 속도(1분 {d.cap}대)의 80%.</li>
              <li><b>앞에 약 n대</b>: 그때부터 몰림이 끝날 때까지 실제로 나간 차(몰렸던 밤의 중앙값). <b>약 n분</b>은 그걸 1분 {d.cap}대로 나눈 추정이에요.</li>
            </ul>
            <table className="ntab num">
              <thead><tr><th>날짜</th><th>시작</th><th>몰린 시각</th><th>5분 최대</th><th>꽉 참</th></tr></thead>
              <tbody>
                {d.nights.map((n) => (
                  <tr key={n.date}><td>{n.date.slice(2).replace(/-/g, '.')}</td><td>{n.start}</td>
                    <td>{n.surge ? `${hm(toMin(n.start) + n.surge[0])}~${hm(toMin(n.start) + n.surge[1])}` : '-'}</td><td>{n.peak}대</td><td>{n.full ? `${n.full}분` : '-'}</td></tr>
                ))}
              </tbody>
            </table>
            <p className="dim">시작 시각은 공연마다 그날 실제 시작(금 19시, 토 17·18시, 일 16·17시)으로 맞췄어요. 문(북2·남2·동2) 구분은 2024년 7월 파일에 없어요.</p>
          </div>
        </Sheet>
      )}
      {sheet === 'subway' && <SubwaySheet date={show?.d ?? todayKST()} sub={r.subway} onClose={() => setSheet('')} />}
      {sheet === 'bike' && <BikeSheet onClose={() => setSheet('')} />}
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
  const lastRows = last ? last.rows.filter((x) => x.wk === (wk === 'wk' ? 1 : wk === 'sat' ? 2 : 3)) : [];
  return (
    <Sheet title="지하철" onClose={onClose}>
      <div className="why">
        {arr && arr.rows && (
          <>
            <div className="mini">지금 올림픽공원역 도착 <span className="num dim">{arr.at}</span></div>
            <ul className="arr">{arr.rows.slice(0, 6).map((x, i) => <li key={i}><span className="ln">{x.line}</span><span>{x.to}</span><b>{x.msg}</b></li>)}</ul>
          </>
        )}
        {lastRows.length > 0 && (
          <>
            <div className="mini">{WDN[wk]} 막차</div>
            <ul className="arr">{lastRows.map((x, i) => <li key={i}><span className="ln">{x.st} {x.line}</span><span>{x.dest}행</span><b className="num">{x.t}</b></li>)}</ul>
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
        {arr === false && lastRows.length === 0 && <p className="dim">실시간 도착과 막차는 서울 열린데이터광장 키를 연결하면 여기에 나와요. 지금은 아래 공식 안내로 확인해 주세요.</p>}
        <a className="out" href="https://map.naver.com/p/search/올림픽공원역" target="_blank" rel="noopener">올림픽공원역 시간표·가는 길 <IconOut /></a>
        <a className="out" href="https://map.naver.com/p/search/몽촌토성역" target="_blank" rel="noopener">몽촌토성역 시간표·가는 길 <IconOut /></a>
      </div>
    </Sheet>
  );
}

function BikeSheet({ onClose }: { onClose: () => void }) {
  const bk = useApi<Bike>('../api/bike');
  return (
    <Sheet title="따릉이" onClose={onClose}>
      <div className="why">
        {bk === null && <p className="dim">불러오는 중…</p>}
        {bk && bk.rows && (
          <>
            <div className="mini">KSPO DOME에서 가까운 대여소 <span className="num dim">{bk.at}</span></div>
            <ul className="arr">{bk.rows.slice(0, 10).map((x, i) => <li key={i}><span>{x.name.replace(/^\d+\.\s*/, '')}</span><span className="dim num">{x.m}m</span><b className={`num ${x.bikes === 0 ? 'zero' : ''}`}>{x.bikes}대</b></li>)}</ul>
            <p className="dim">서울 열린데이터광장 공공자전거 실시간 대여정보. 거리는 DOME에서 직선거리예요.</p>
          </>
        )}
        {bk === false && <p className="dim">대여소별 남은 자전거는 서울 열린데이터광장 키를 연결하면 여기에 나와요. 지금은 따릉이 지도에서 확인해 주세요.</p>}
        <a className="out" href="https://www.bikeseoul.com/app/station/moveStationRealtimeStatus.do" target="_blank" rel="noopener">따릉이 실시간 대여소 지도 <IconOut /></a>
      </div>
    </Sheet>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
