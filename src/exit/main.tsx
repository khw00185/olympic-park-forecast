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

/** 그 밤, 시작 뒤 off 분에 나서면: 몰림 전(-1) / 몰림 중(앞에 남은 차 수) / 풀린 뒤(0) */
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
  const off = i * d.bin - d.pre, v = n.bins[i];
  if (v >= 0.8 * d.cap * d.bin) return 3;
  if (n.surge && off >= n.surge[0] && off < n.surge[1]) return 2;
  if (v >= 1.5 * Math.max(n.base[i], 1) && v >= 0.3 * d.cap * d.bin) return 1;
  return 0;
}

function App() {
  const { data: d, error } = useJson<Exit>('../data/exit.json');
  const { data: r } = useJson<Rent>('../data/rent.json');
  const [pick, setPick] = useState('');
  const [sheet, setSheet] = useState('');
  const [off, setOff] = useState<number | null>(null);

  const shows = useMemo(() => (r ? r.events.filter((e) => e.v === 'dome' && e.s && e.s >= '14:00' && e.d >= todayKST()).slice(0, 12) : []), [r]);
  const show = shows.find((s) => s.d === pick) ?? shows[0];
  const s0 = show ? toMin(show.s) : 18 * 60;
  const lo = 120, hi = 330;
  const live = !!show && show.d === todayKST();
  useEffect(() => {
    if (!show) return;
    const n = nowKST(); const cur = n.getUTCHours() * 60 + n.getUTCMinutes() - s0;
    setOff(live && cur >= lo && cur <= hi ? Math.round(cur / 5) * 5 : 180);
  }, [show?.d]); // eslint-disable-line react-hooks/exhaustive-deps

  if (error) return <div className="page"><Top title="퇴장 길잡이" /><div className="empty"><b>자료를 불러오지 못했어요</b>잠시 뒤 다시 열어 주세요.</div></div>;
  if (!d || !r || off === null && shows.length > 0) return <div className="page"><Top title="퇴장 길잡이" /></div>;
  const o = off ?? 180;
  const N = d.nights.length;
  const res = d.nights.map((n) => ahead(n, o, d));
  const inN = res.filter((x) => x.st === 'in');
  const before = res.filter((x) => x.st === 'before').length;
  const after = res.filter((x) => x.st === 'after' || x.st === 'none').length;
  const cars = Math.round(med(inN.map((x) => x.cars)) / 10) * 10;
  const mins = Math.max(1, Math.round(cars / d.cap));
  const tone = inN.length * 2 >= N ? 'bad' : inN.length > 0 ? 'mid' : 'good';
  const surges = d.nights.filter((n) => n.surge).map((n) => n.surge!);
  const s1 = Math.min(...surges.map((x) => x[0])), e1 = Math.max(...surges.map((x) => x[1]));
  const cells = (hi - lo) / d.bin;
  const iOf = (m: number) => (m + d.pre) / d.bin;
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
      ) : <div className="showbar"><span className="stitle">앞으로 잡힌 KSPO DOME 저녁 공연이 없어요. 18:00 시작으로 볼게요.</span></div>}

      <section className={`ans ${tone}`}>
        <div className="q">{live ? '지금' : ''} <b className="num">{hm(s0 + o)}</b>에 차를 빼면</div>
        {tone === 'good' ? (
          <div className="big">{after >= before ? '출구 풀림' : '몰리기 전'}</div>
        ) : (
          <div className="big num">앞에 약 {cars.toLocaleString()}<small>대</small></div>
        )}
        <div className="sub">
          {tone === 'good'
            ? (after >= before ? `지난 DOME 저녁 공연 ${N}번 모두 이 시각엔 몰림이 끝나 있었어요` : `지난 ${N}번 중 ${before}번은 이 시각에 아직 몰리기 전이었어요`)
            : <>다 빠지는 데 <b className="num">약 {mins}분</b> · 지난 DOME 저녁 공연 {N}번 중 <b className="num">{inN.length}번</b>이 이 시각에 몰림</>}
        </div>
        <input className="slider" type="range" min={lo} max={hi} step={5} value={o} onChange={(e) => setOff(Number(e.target.value))} aria-label="차를 빼는 시각" />
        <div className="ticks num"><span>{hm(s0 + lo)}</span><span>공연 시작 {show ? show.s : '18:00'} 기준</span><span>{hm(s0 + hi)}</span></div>
      </section>

      <section className="sec">
        <div className="label">지난 KSPO DOME 저녁 공연 {N}번, 출구가 몰린 시각</div>
        <div className="strip">
          {d.nights.map((n) => (
            <div className="srow" key={n.date}>
              <span className="sd num">{Number(n.date.slice(5, 7))}.{Number(n.date.slice(8, 10))} {WD[(new Date(n.date + 'T00:00:00+09:00').getDay() + 6) % 7]}</span>
              <div className="cells">
                {Array.from({ length: cells }, (_, k) => <i key={k} className={`l${level(n, iOf(lo) + k, d)}`} />)}
                <em style={{ left: `${((o - lo) / (hi - lo)) * 100}%` }} />
              </div>
            </div>
          ))}
          <div className="legend"><span><i className="l3" />꽉 참(1분 {Math.round(d.cap * 0.8)}대 이상)</span><span><i className="l2" />몰림</span><span><i className="l0" />평소</span></div>
        </div>
        <p className="note">몰림은 공연 시작 <b className="num">{Math.floor(s1 / 60)}시간 {s1 % 60 ? `${s1 % 60}분` : ''}</b> 뒤부터 시작됐고, 늦어도 <b className="num">{hm(s0 + e1)}</b>({Math.floor(e1 / 60)}시간 {e1 % 60}분 뒤)에는 풀렸어요. 출구는 1분에 최대 <b className="num">{Math.round(d.cap)}대</b>까지 나갔어요.</p>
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
            <p>공사가 연 입출차 기록은 차 1대가 들어온 시각·나간 시각 1줄이에요. 줄을 선 시간은 기록에 없어서, 출구로 <b>실제 나간 차 수</b>로 봤어요.</p>
            <ul>
              <li><b>평소</b>: DOME 공연이 없는 날 같은 시각 5분 동안 나간 차의 중앙값(공연 없는 밤 최대 5분 {Math.round(d.quietPeak)}대).</li>
              <li><b>몰림</b>: 평소의 2배 이상이면서 5분 {Math.round(d.cap * 0.45 * d.bin)}대 이상.</li>
              <li><b>꽉 참</b>: 5분 {Math.round(d.cap * 0.8 * d.bin)}대 이상. 기록에서 가장 많이 나간 속도(1분 {d.cap}대)의 80%.</li>
              <li><b>앞에 약 n대</b>: 그 시각부터 몰림이 끝날 때까지 실제로 나간 차(몰렸던 날의 중앙값). <b>약 n분</b>은 그걸 1분 {d.cap}대로 나눈 추정이에요.</li>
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
            <p className="dim">문(북2·남2·동2) 구분은 2024년 7월 파일에 없어요. 2025년 전체구역 기록이 연결되면 공연 날 수가 늘고 문별로 나눠져요.</p>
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
  const a = sub?.rows[`olympic5|0|${wk}|dome`], b = sub?.rows[`olympic5|0|${wk}|nodome`];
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
            <div className="legend"><span><i className="l3" />DOME 저녁 공연 날 {a.n}일 평균</span><span><i className="l0" />그 밖의 {WDN[wk]} {b.n}일</span></div>
            <p className="dim">{sub!.source} {sub!.from.slice(0, 4)}~{sub!.to.slice(0, 4)}. 9호선은 이 자료에 없어요.</p>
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
