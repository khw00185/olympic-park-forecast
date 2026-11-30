import { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/ui.css';
import './rent.css';
import { IconBack, IconOut, IconRight, Sheet, Top, WD, dayLabel, useJson } from '../shared/ui';

type Ev = { d: string; v: string; t: string; s: string };
type Sub = { source: string; from: string; to: string; hours: number[]; rows: Record<string, { n: number; on: number[] }> };
type Rent = {
  built: string; names: Record<string, string>; events: Ev[]; eventsTo: string;
  kopis: { built: string; source: string; items: { title: string; from: string; to: string; venue: string; area: string }[] } | null;
  parkMonth: { years: [number, number]; avg: number[]; rank: number[] } | null;
  park: { nights: number; from: string; to: string; cap: number; quietPeak: number; bin: number; peak: [number, number, number]; surgeMin: [number, number] | null; surgeNights: number; fullNights: number; fullMax: number } | null;
  subway: Sub | null;
  rain: { source: string; years: [number, number]; wetMm: number; days: Record<string, [number, number, number, number]> } | null;
};

const VEN = [['dome', 'KSPO DOME'], ['handball', '핸드볼경기장'], ['hall', '올림픽홀'], ['lawn', '88잔디마당']] as const;
const BIG = ['dome', 'handball', 'hall', 'lawn'];
const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const wdKey = (iso: string) => { const g = new Date(iso + 'T00:00:00').getDay(); return g === 6 ? 'sat' : g === 0 ? 'sun' : 'wk'; };
const WDN: Record<string, string> = { wk: '평일', sat: '토요일', sun: '일요일' };
const addDays = (iso: string, n: number) => { const d = new Date(iso + 'T00:00:00'); d.setDate(d.getDate() + n); return isoOf(d); };

function firstPick(today: string) {
  const d = new Date(today + 'T00:00:00'); d.setDate(d.getDate() + 60);
  while (d.getDay() !== 6) d.setDate(d.getDate() + 1);
  return isoOf(d);
}

function App() {
  const { data: r, error } = useJson<Rent>('../data/rent.json');
  const today = isoOf(new Date());
  const [v, setV] = useState('dome');
  const [date, setDate] = useState(() => firstPick(today));
  const [ym, setYm] = useState(() => firstPick(today).slice(0, 7));
  const [sheet, setSheet] = useState('');

  const byDay = useMemo(() => {
    const m = new Map<string, Ev[]>();
    r?.events.forEach((e) => { if (BIG.includes(e.v)) m.set(e.d, [...(m.get(e.d) ?? []), e]); });
    return m;
  }, [r]);

  if (error) return <div className="page"><Top title="대관 날짜 고르기" /><div className="empty"><b>자료를 불러오지 못했어요</b></div></div>;
  if (!r) return <div className="page"><Top title="대관 날짜 고르기" /></div>;

  const same = byDay.get(date) ?? [];
  const mine = same.filter((e) => e.v === v);
  const others = same.filter((e) => e.v !== v);
  const near = [addDays(date, -1), addDays(date, 1)].flatMap((x) => (byDay.get(x) ?? []).filter((e) => e.v === v));
  const kop = r.kopis ? r.kopis.items.filter((k) => k.from <= date && date <= k.to && k.from >= addDays(date, -6)) : null;
  const beyond = date > r.eventsTo;
  const tone = mine.length ? 'bad' : others.length || (kop && kop.length) ? 'mid' : 'good';
  const month = Number(date.slice(5, 7));
  const wk = wdKey(date);
  const sub = r.subway;
  // 달로 쪼개면 표본이 며칠뿐이라(예: 1월 토요일 4일) 요일로만 묶는다. 어느 쪽이든 MIN_N 일 미만이면 숫자를 내지 않는다.
  const MIN_N = 20;
  const pickRow = (kind: string) => { const a = sub?.rows[`olympic5|0|${wk}|${kind}`]; return a && a.n >= MIN_N ? a : null; };
  const sd = pickRow('dome'), sn = pickRow('nodome');
  const peakH = sd ? sd.on.reduce((b, x, i) => (i >= 12 && x > sd.on[b] ? i : b), 12) : 15;
  const rain = r.rain?.days[date.slice(5)];
  const outdoor = v === 'lawn';
  const rainPct = rain ? Math.round((rain[0] / rain[1]) * 100) : null;

  // 달력
  const y = Number(ym.slice(0, 4)), m = Number(ym.slice(5, 7));
  const first = new Date(y, m - 1, 1); const lead = (first.getDay() + 6) % 7; const nDays = new Date(y, m, 0).getDate();
  const move = (k: number) => { const d = new Date(y, m - 1 + k, 1); setYm(isoOf(d).slice(0, 7)); };

  return (
    <div className="page rent">
      <Top title="대관 날짜 고르기" />
      <div className="chips">
        {VEN.map(([id, nm]) => <button key={id} className="chip" aria-pressed={v === id} onClick={() => setV(id)}>{nm}{id === 'lawn' ? ' · 야외' : ''}</button>)}
      </div>

      <section className="cal">
        <div className="calhead">
          <button onClick={() => move(-1)} disabled={ym <= today.slice(0, 7)} aria-label="이전 달"><IconBack /></button>
          <b className="num">{y}년 {m}월</b>
          <button className="next" onClick={() => move(1)} aria-label="다음 달"><IconBack /></button>
        </div>
        <div className="grid wd">{[...WD].map((w) => <span key={w}>{w}</span>)}</div>
        <div className="grid">
          {Array.from({ length: lead }, (_, i) => <span key={'x' + i} />)}
          {Array.from({ length: nDays }, (_, i) => {
            const iso = `${ym}-${String(i + 1).padStart(2, '0')}`; const es = byDay.get(iso) ?? [];
            const me = es.some((e) => e.v === v); const ot = es.some((e) => e.v !== v);
            return (
              <button key={iso} className={`day ${iso === date ? 'sel' : ''} ${me ? 'me' : ot ? 'ot' : ''}`} disabled={iso < today} onClick={() => setDate(iso)}>
                <span className="num">{i + 1}</span><i />
              </button>
            );
          })}
        </div>
        <div className="legend"><span><i className="me" />이 공연장에 공연 있음</span><span><i className="ot" />공원 안 다른 공연장</span></div>
      </section>

      <section className={`verdict ${tone}`}>
        <div className="vq num">{dayLabel(date)} · {r.names[v]}</div>
        <div className="vbig">{mine.length ? '이미 공연이 잡힌 날' : others.length ? `공원 안 공연 ${others.length}건과 겹침` : kop && kop.length ? `주변 큰 공연 ${kop.length}건과 겹침` : '겹치는 공연 없음'}</div>
        {beyond && <div className="vsub">공사 공연 목록은 {r.eventsTo}까지 올라와 있어요. 그 뒤 날짜는 아직 알 수 없어요.</div>}
        {!beyond && !mine.length && near.length > 0 && <div className="vsub">앞뒤 날 이 공연장에 공연이 있어요(무대 설치·철수 날짜 확인).</div>}
      </section>

      <section className="sec facts">
        <button className="fact" onClick={() => setSheet('ev')}>
          <i className={`dot ${mine.length ? 'bad' : same.length || (kop && kop.length) ? 'mid' : 'good'}`} />
          <span><b>같은 날 공연</b><small>{same.length ? same.map((e) => r.names[e.v]).filter((x, i, a) => a.indexOf(x) === i).join(' · ') : '공원 안 없음'}{kop ? ` · 잠실·고척 등 ${kop.length}건` : ''}</small></span>
          <em className="num">{same.length + (kop?.length ?? 0)}<small>건</small></em><IconRight />
        </button>

        {r.park && (
          <button className="fact" onClick={() => setSheet('park')}>
            <i className={`dot ${v === 'dome' || same.some((e) => e.v === 'dome') ? 'bad' : same.length ? 'mid' : 'good'}`} />
            <span><b>그날 밤 주차장 출구</b><small>{v === 'dome' || same.some((e) => e.v === 'dome') ? `DOME 저녁 공연 밤 ${r.park.nights}번 실측 · 끝나고 몰림` : 'DOME 공연이 없으면 평소 수준'}</small></span>
            <em className="num">{v === 'dome' || same.some((e) => e.v === 'dome') ? <>{r.park.surgeMin ? `${r.park.surgeMin[0]}~${r.park.surgeMin[1]}` : '-'}<small>분</small></> : <>{Math.round(r.park.quietPeak)}<small>대/5분</small></>}</em><IconRight />
          </button>
        )}

        {sub && !(sd && sn) && (
          <div className="fact minor"><i className="dot none" /><span><b>올림픽공원역 5호선 승차</b><small>{WDN[wk]} 기록이 {MIN_N}일이 안 돼 숫자를 내지 않아요</small></span></div>
        )}
        {sd && sn && (
          <button className="fact" onClick={() => setSheet('subway')}>
            <i className={`dot ${sd.on[peakH] > sn.on[peakH] * 3 ? 'mid' : 'good'}`} />
            <span><b>올림픽공원역 5호선 {sub!.hours[peakH]}시대 승차</b><small>{WDN[wk]} DOME 공연 날 {sd.n}일 평균 · 공연 없는 {WDN[wk]} {sn.n}일은 {sn.on[peakH].toLocaleString()}명</small></span>
            <em className="num">{sd.on[peakH].toLocaleString()}<small>명</small></em><IconRight />
          </button>
        )}

        {rain && (
          <button className={`fact ${outdoor ? '' : 'minor'}`} onClick={() => setSheet('rain')}>
            <i className={`dot ${!outdoor ? 'none' : rainPct! >= 35 ? 'bad' : rainPct! >= 20 ? 'mid' : 'good'}`} />
            <span><b>비 온 날{outdoor ? '' : ' (실내라 참고)'}</b><small>지난 {r.rain!.years[1] - r.rain!.years[0] + 1}년 이 날짜 앞뒤 일주일 {rain[1]}일 중 {rain[0]}일</small></span>
            <em className="num">{rainPct}<small>%</small></em><IconRight />
          </button>
        )}

        {r.parkMonth && r.parkMonth.avg[month - 1] != null && (
          <div className="fact minor">
            <i className="dot none" />
            <span><b>{month}월 공원 주차</b><small>{r.parkMonth.years[0]}~{r.parkMonth.years[1]} 평균 · 12달 중 {r.parkMonth.rank[month - 1]}번째로 많은 달</small></span>
            <em className="num">{(r.parkMonth.avg[month - 1] / 10000).toFixed(1)}<small>만 대</small></em>
          </div>
        )}
      </section>

      <section className="sec">
        <div className="label">공사 공식 자료</div>
        <ul className="ways">
          <li><a href="https://www.ksponco.or.kr/olympicpark/board.es?mid=a20601000000&bid=0045&act=view&list_no=85937" target="_blank" rel="noopener"><span><b>공연장 디지털 트윈</b><small>KSPO DOME·핸드볼경기장 무대 배치 3D</small></span><IconOut /></a></li>
          <li><a href="https://www.ksponco.or.kr/menu.es?mid=a10405050100" target="_blank" rel="noopener"><span><b>대관·시설 자료</b><small>평면도·좌석배치도·실감형 콘텐츠</small></span><IconOut /></a></li>
        </ul>
      </section>

      <footer className="foot">
        <p>자료: 올림픽공원 홈페이지 공연 일정(매일 새로 받음, {r.eventsTo}까지){r.kopis ? ', KOPIS 공연예술통합전산망' : ''}, 공공데이터포털 한국체육산업개발 입출차 정보·월별주차현황, 서울교통공사 역별 시간대별 승하차인원(올림픽공원역 5호선), {r.rain?.source.split(',')[0]}. 마지막 확인 {r.built}.</p>
        <p>앞날의 관객 수·혼잡을 예측하지 않아요. 잡힌 일정과 지난 기록만 보여 줘요.{r.kopis ? '' : ' 잠실·고척 등 공원 밖 공연장은 KOPIS 키를 연결하면 함께 나와요.'}</p>
      </footer>

      {sheet === 'ev' && (
        <Sheet title={`${dayLabel(date)} 공연`} onClose={() => setSheet('')}>
          <div className="why">
            {same.length === 0 && <p>올림픽공원 공연장에 잡힌 공연이 없어요.</p>}
            <ul className="evl">{same.map((e, i) => <li key={i}><span className="vn">{r.names[e.v]}</span><b>{e.t}</b><em className="num">{e.s}</em></li>)}</ul>
            {kop && kop.length > 0 && <><div className="mini">공원 밖 큰 공연장 (KOPIS)</div><ul className="evl">{kop.map((k, i) => <li key={i}><span className="vn">{k.venue}</span><b>{k.title}</b><em className="num">{k.from.slice(5)}~{k.to.slice(5)}</em></li>)}</ul></>}
            <p className="dim">공원 안 공연장은 주차장(북2·남2·동2문)과 올림픽공원역·몽촌토성역을 같이 써요.</p>
          </div>
        </Sheet>
      )}
      {sheet === 'park' && r.park && (
        <Sheet title="주차장 출구 실측" onClose={() => setSheet('')}>
          <div className="why">
            <div className="kv"><span>평소 밤 5분 최대</span><b className="num">{Math.round(r.park.quietPeak)}대</b></div>
            <div className="kv"><span>DOME 저녁 공연 밤 5분 최대</span><b className="num">{r.park.peak[0]}~{r.park.peak[2]}대</b></div>
            <div className="kv"><span>끝난 뒤 몰림이 이어진 시간</span><b className="num">{r.park.surgeMin ? `${r.park.surgeMin[0]}~${r.park.surgeMin[1]}분` : '-'}</b></div>
            <div className="kv"><span>출구가 꽉 찬 밤(10분 이상)</span><b className="num">{r.park.nights}번 중 {r.park.fullNights}번 · 최대 {r.park.fullMax}분</b></div>
            <div className="kv"><span>출구가 내보낸 최대 속도</span><b className="num">1분 {r.park.cap}대</b></div>
            <p className="dim">한국체육산업개발 입출차 정보 {r.park.from}~{r.park.to}의 KSPO DOME 저녁 공연 {r.park.nights}번. 차 1대의 출차 시각을 5분 단위로 센 값이에요.</p>
            <a className="out" href="../exit/">공연 날 밤 시각별로 보기 <IconRight /></a>
          </div>
        </Sheet>
      )}
      {sheet === 'subway' && sd && sn && (
        <Sheet title={`올림픽공원역(5호선) ${WDN[wk]} 승차`} onClose={() => setSheet('')}>
          <div className="why">
            <div className="hbars">
              {[17, 18, 19, 20, 21, 22, 23].map((h) => { const mx = Math.max(...sd.on.slice(11), ...sn.on.slice(11)); return (
                <div className="hb" key={h}><span className="num">{h}시</span><div><i className="dome" style={{ width: `${(sd.on[h - 6] / mx) * 100}%` }} /><i style={{ width: `${(sn.on[h - 6] / mx) * 100}%` }} /></div><b className="num">{sd.on[h - 6].toLocaleString()}</b></div>
              ); })}
            </div>
            <div className="legend"><span><i className="me" />DOME 저녁 공연 날 {sd.n}일 평균</span><span><i />DOME 공연 없는 {WDN[wk]} {sn.n}일 평균</span></div>
            <p className="dim">{sub!.source} {sub!.from.slice(0, 4)}~{sub!.to.slice(0, 4)}. 달 구분 없이 {WDN[wk]}끼리 묶었고, {MIN_N}일이 안 되는 묶음은 숫자를 내지 않아요. 5호선 개찰구만 센 값이고 9호선 올림픽공원역은 이 자료에 없어요.</p>
          </div>
        </Sheet>
      )}
      {sheet === 'rain' && rain && (
        <Sheet title="지난 해 같은 때 비" onClose={() => setSheet('')}>
          <div className="why">
            <div className="kv"><span>앞뒤 일주일({rain[1]}일) 중 비 온 날</span><b className="num">{rain[0]}일 · {rainPct}%</b></div>
            <div className="kv"><span>바로 그 날짜({Number(date.slice(5, 7))}.{Number(date.slice(8, 10))})에 비 온 해</span><b className="num">{rain[3]}번 중 {rain[2]}번</b></div>
            <p className="dim">{r.rain!.source}. 하루 강수 {r.rain!.wetMm}mm 이상을 비 온 날로 셌어요. 예보가 아니라 지난 기록이에요.</p>
          </div>
        </Sheet>
      )}
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
