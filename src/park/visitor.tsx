import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './park.css';
import type { Park, Show } from './data';
import { addMin, fmt, level, levelWord, liveParking, loadPark, md, peakRun, round10 } from './data';
import { Bars, Source, dlabel } from './parts';

const STEPS = ['남은 차', '도착', '나올 때', '지하철', '오늘'];

function useHash() {
  const [h, setH] = useState(location.hash);
  useEffect(() => { const f = () => { setH(location.hash); window.scrollTo(0, 0); }; addEventListener('hashchange', f); return () => removeEventListener('hashchange', f); }, []);
  return h;
}

function App() {
  const [p, setP] = useState<Park | null>(null);
  const [err, setErr] = useState('');
  const h = useHash();
  useEffect(() => { loadPark().then(setP).catch((e) => setErr(String(e))); }, []);
  if (err) return <div className="app"><p className="q" style={{ marginTop: 40 }}>자료를 불러오지 못했습니다.</p></div>;
  if (!p) return <div className="app" />;
  const m = h.match(/^#\/s\/([^/]+)(?:\/(\d))?/);
  const s = m && p.upcoming.find((u) => u.id === m[1]);
  if (s) return <ShowView p={p} s={s} step={Math.min(+(m![2] || 0), STEPS.length - 1)} />;
  return <List p={p} />;
}

function List({ p }: { p: Park }) {
  const byDay = new Map<string, Show[]>();
  p.upcoming.forEach((u) => byDay.set(u.date, [...(byDay.get(u.date) || []), u]));
  return (
    <div className="app">
      <div className="top"><span className="ttl">올팍 공연 주차</span></div>
      <h1 className="h1">어느 공연에<br />가세요?</h1>
      <div className="legend">
        <span>공연 끝날 무렵 공원 주차</span>
        <span><i style={{ background: 'var(--high)' }} />많음</span>
        <span><i style={{ background: 'var(--mid)' }} />보통</span>
        <span><i style={{ background: 'var(--low)' }} />적음</span>
      </div>
      {[...byDay].map(([d, list]) => (
        <div className="day" key={d}>
          <div className="day-h">{d === p.today ? '오늘 · ' : ''}{dlabel(d, list[0].wd)}</div>
          {list.map((u) => (
            <button className="show" key={u.id} onClick={() => (location.hash = `#/s/${u.id}`)}>
              <span className="tm">{u.start}</span>
              <span className="nm"><b>{u.title}</b><span>{u.venue}{u.others ? ` · 같은 시간 공연 ${u.others + 1}개` : ''}</span></span>
              <span className={'pill ' + level(p, u.pred)}>{levelWord[level(p, u.pred)]}</span>
            </button>
          ))}
        </div>
      ))}
      {!p.upcoming.length && <p className="q">올라온 공연이 없습니다.</p>}
    </div>
  );
}

function ShowView({ p, s, step }: { p: Park; s: Show; step: number }) {
  const go = (k: number) => (location.hash = `#/s/${s.id}/${k}`);
  const Body = [Remain, Arrive, Leave, Subway, Today][step];
  return (
    <div className="app">
      <div className="top">
        <button className="back" aria-label="뒤로" onClick={() => (step ? go(step - 1) : (location.hash = '#/'))}>‹</button>
        <span className="ttl" style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', maxWidth: '62%' }}>{s.venue}</span>
        <span className="sub">{md(s.date)} {s.wd} {s.start}</span>
      </div>
      <div className="steps">{STEPS.map((t, i) => <button key={t} aria-label={t} className={i === step ? 'on' : i < step ? 'done' : ''} onClick={() => go(i)} />)}</div>
      <div className="step-label">{step + 1}/{STEPS.length} · {STEPS[step]}</div>
      <Body p={p} s={s} />
      <div className="cta"><div>
        {step > 0 && <button className="ghost" onClick={() => go(step - 1)}>이전</button>}
        {step < STEPS.length - 1
          ? <button onClick={() => go(step + 1)}>{STEPS[step + 1]} 보기</button>
          : <button onClick={() => (location.hash = '#/')}>다른 공연</button>}
      </div></div>
    </div>
  );
}

function Remain({ p, s }: { p: Park; s: Show }) {
  const lv = level(p, s.pred);
  const all = p.past.filter((x) => x.lead).map((x) => x.remain);
  const lo = Math.min(...all), hi = Math.max(...all);
  const x = (n: number) => `${(100 * (n - lo)) / Math.max(hi - lo, 1)}%`;
  const v = p.validation;
  const lf = s.live_first;
  return (
    <>
      <p className="q">공연 끝나고 나갈 때 공원 주차장</p>
      <div className={'big ' + lv}>{levelWord[lv]}</div>
      <p className="q" style={{ marginTop: 6 }}>약 {fmt(s.range[0])}~{fmt(s.range[1])}대 · 공원 전체</p>
      <div className="chips">
        <span className="chip">{s.others ? `같은 시간 공연 ${s.others + 1}개` : '이 시간 이 공연만'}</span>
        <span className="chip">퇴장 시작 {s.surge}쯤</span>
      </div>
      <div className="card">
        <div className="card-h"><span>비슷한 공연 실측</span><span>{p.parking.period.slice(0, 7)}</span></div>
        <div style={{ fontSize: 15, fontWeight: 700 }}>{dlabel(s.ref.date, s.ref.wd)} {s.ref.title}</div>
        <div className="fine" style={{ marginTop: 2 }}>{s.ref.venue} {s.ref.start}{s.ref.others ? ` + ${s.ref.others_list.join(', ')}` : ' 단독'}</div>
        <div style={{ marginTop: 10, fontSize: 15 }}>퇴장 시작 {s.ref.surge}에 <b>{fmt(s.ref.remain)}대</b></div>
        <div className="strip" style={{ color: `var(--${lv})`, marginTop: 8 }}>
          <div className="axis" />
          {p.past.filter((q) => q.lead).map((q, i) => <div key={i} className="dot" style={{ left: x(q.remain) }} />)}
          <div className="dot me" style={{ left: x(s.ref.remain), background: 'currentColor' }} />
          <span className="lab" style={{ left: '0%', transform: 'none' }}>{fmt(lo)}</span>
          <span className="lab" style={{ left: '100%', transform: 'translateX(-100%)' }}>{fmt(hi)}대</span>
        </div>
        <div className="fine">지난 공연 날 {p.past.filter((q) => q.lead).length}일 중 위치</div>
      </div>
      {lf && (
        <div className="card">
          <div className="card-h"><span>첫날 실제(실시간 주차 기준)</span></div>
          <div style={{ fontSize: 15 }}>{dlabel(lf.date, lf.wd)} {lf.at} 주차 <b>{fmt(lf.value)}대</b></div>
          <div className="fine" style={{ marginTop: 4 }}>{lf.comp_same ? '같은 시간 공연 구성이 첫날과 같음' : '구성 다름: 같은 시간 다른 공연이 첫날과 다름'} · 위 2024 파일 숫자와 단위가 달라 섞지 않음</div>
        </div>
      )}
      <details className="more">
        <summary>어떻게 골랐나</summary>
        <div className="fine">
          <p>남은 차 = 그 시각 공원 주차장 전체에 있던 차(공연 하나가 아니라 같은 시간 열린 공연 전부의 합).</p>
          {s.shared_from && <p>같은 시간 {s.shared_from} 공연과 공원 주차를 함께 쓰므로 그 공연 기준 값을 같이 씀(나갈 때·지하철도 같음).</p>}
          <p>비슷한 공연 = 같은 시간 공원 공연 수를 먼저 맞추고, 다음으로 공연장·요일·시작 시각·장르. 같은 점: {[s.ref.others === s.others && '동시 공연 수', s.ref.same_venue && '공연장', s.ref.same_wd && '요일', s.ref.start === s.start && '시작 시각', s.ref.same_genre && '장르'].filter(Boolean).join('·') || '없음'}.</p>
          {s.alts.length > 0 && <p>범위 = 가장 비슷한 3회: {fmt(s.ref.remain)}대 / {s.alts.map((a) => `${md(a.date)} ${a.venue} ${fmt(a.remain)}대`).join(' / ')}.</p>}
          <p>가수·공연별 차이는 아직 반영 못 함(2025 공연 전체 자료 받은 뒤 검증).{v.similar && ` 지난 공연 날 ${v.similar.n}일(같은 시간 공연은 하나로)을 다른 날 공연으로 맞혀 보면 오차 중앙값 ${Math.round(v.similar.median_abs)}%.`}{v.cont && ` 연속 공연 둘째 날을 첫날 값으로 보면 ${Math.round(v.cont.median_abs)}%(${v.cont.n}일).`}</p>
          <p>퇴장 시작 = 예정 종료(시작+공연 시간 {s.nd}분{s.nd_filled ? ', 비어 있어 같은 공연장 중앙값' : ''}) 30분 전~150분 뒤 10분당 출차가 가장 많은 칸에서 거슬러 올라가 최댓값 절반 이상이 이어진 첫 시각. 이 공연은 근거 공연의 간격({s.ref.surge_off >= 0 ? '+' : ''}{s.ref.surge_off}분)을 예정 종료 {s.end}에 더함.</p>
          {lf && <p>첫날 실제 = 실시간 주차현황 {p.live.id}를 30분마다 쌓은 값 중 첫날 퇴장 시작 추정 {lf.target}에 가장 가까운(20분 안) 값.</p>}
        </div>
      </details>
      <Source p={p} />
    </>
  );
}

function Arrive({ p, s }: { p: Park; s: Show }) {
  const labels = s.arr.map((a) => String(a[0]));
  const [a, b] = peakRun(s.arr.map((x) => x[1]));
  const startIdx = labels.indexOf(s.start.slice(0, 4) + '0');
  const mx = Math.max(...s.arr.map((x) => x[1]));
  return (
    <>
      <p className="q">차가 가장 몰리는 도착 시각</p>
      <div className="big high" style={{ fontSize: 38 }}>{labels[a]}~{addMin(labels[b], 10)}</div>
      <div className="chips">
        <span className="chip strong">{labels[a]} 전 도착</span>
        <span className="chip">10분에 최대 {fmt(mx)}대</span>
      </div>
      <div className="card">
        <div className="card-h"><span>10분당 들어온 차</span><span>{md(s.ref.date)} 실측</span></div>
        <Bars slots={s.arr} labels={labels} mark={startIdx >= 0 ? startIdx : undefined} markLabel="시작" />
      </div>
      <Source p={p} extra={<p>근거 공연 {dlabel(s.ref.date, s.ref.wd)} {s.ref.title}의 시작 3시간 전~30분 뒤 10분당 입차를 이 공연 시작 시각({s.start})에 맞춰 옮김. 평소 = {s.base_label} 같은 시각 중앙값.</p>} />
    </>
  );
}

function Leave({ p, s }: { p: Park; s: Show }) {
  const labels = s.exit.map((a) => String(a[0]));
  const [a, b] = peakRun(s.exit.map((x) => x[1]));
  const endIdx = labels.indexOf(s.end.slice(0, 4) + '0');
  const after = addMin(labels[b], 10);
  const pick = [20, 40, 60, 90].map((m) => s.cum.find((c) => c[0] === m)).filter(Boolean) as [number, number][];
  return (
    <>
      <p className="q">공연 끝나고 차가 몰리는 시간</p>
      <div className="big high" style={{ fontSize: 38 }}>{labels[a]}~{after}</div>
      <div className="chips"><span className="chip strong">{after} 이후 출발하면 몰림 지남</span></div>
      <div className="card">
        <div className="card-h"><span>10분당 나간 차</span><span>{md(s.ref.date)} 실측</span></div>
        <Bars slots={s.exit} labels={labels} mark={endIdx >= 0 ? endIdx : undefined} markLabel="예정 종료" />
        <p className="fine" style={{ margin: '8px 0 0' }}>실제 퇴장 몰림은 보통 예정 종료 {p.surge_off.q1 <= 0 ? '무렵' : p.surge_off.q1 + '분'}~{p.surge_off.q3}분 뒤(지난 {p.past.length}회 가운데 절반)</p>
      </div>
      <div className="card">
        <div className="card-h"><span>퇴장 시작({s.surge}) 때 있던 차 중 빠져나간 비율</span></div>
        <div className="cum">
          {pick.map(([m, v]) => (
            <div key={m}><b>{Math.round(v)}%</b><span>{addMin(s.surge, m)}</span><div className="meter"><i style={{ width: `${v}%` }} /></div></div>
          ))}
        </div>
      </div>
      <Source p={p} extra={<p>근거 공연 {dlabel(s.ref.date, s.ref.wd)} {s.ref.title}의 종료 30분 전~150분 뒤 10분당 출차를 이 공연 종료 시각({s.end})에 맞춰 옮김. 빠져나간 비율 = 퇴장 시작 때 주차장에 있던 차 중 그 시각까지 나간 차.</p>} />
    </>
  );
}

function Subway({ p, s }: { p: Park; s: Show }) {
  if (!s.sub || !s.sub_ref_base) return <p className="q">이 공연과 비슷한 공연 날의 지하철 자료가 없습니다.</p>;
  const mx = Math.max(s.sub, s.sub_ref_base);
  return (
    <>
      <p className="q">끝나고 올림픽공원역(5호선) 타는 사람, 20~22시</p>
      <div className="big" style={{ color: 'var(--blue)' }}>{fmt(round10(s.sub))}<small>명</small></div>
      <p className="q" style={{ marginTop: 6 }}>공연 없는 {s.sub_ref_wtype}요일 {fmt(s.sub_ref_base)}명</p>
      <div className="card">
        <div className="card-h"><span>두 시간 승차 인원</span></div>
        <div className="hb"><span className="t">공연 날</span><span className="track"><i className="me" style={{ width: `${(100 * s.sub) / mx}%` }} /></span><span className="v">{fmt(s.sub)}명</span></div>
        <div className="hb"><span className="t">평소 {s.sub_ref_wtype}</span><span className="track"><i style={{ width: `${(100 * s.sub_ref_base) / mx}%` }} /></span><span className="v">{fmt(s.sub_ref_base)}명</span></div>
      </div>
      <Source p={p} extra={<p>{p.subway.src}. 공연 날 = 근거 공연 {dlabel(s.ref.date, s.ref.wd)}. 평소 = 2024년 큰 공연장 공연이 없는 {s.sub_ref_wtype}요일 중앙값. 9호선은 자료에 없음.</p>} />
    </>
  );
}

function Today({ p, s }: { p: Park; s: Show }) {
  const [now, setNow] = useState<number | null | undefined>(undefined);
  useEffect(() => { liveParking(p.live.url).then(setNow); }, [p.live.url]);
  const w = s.weather;
  return (
    <>
      <p className="q">지금 상황</p>
      <div className="now">
        <div className="card">
          <b>{now === undefined ? '…' : now === null ? '–' : fmt(now)}</b>{now ? <small style={{ fontWeight: 700 }}>대</small> : null}
          <span>{now ? <i className="dotlive" /> : null}지금 주차 대수</span>
        </div>
        <div className="card">
          <b>{w ? `${Math.round(w.tmn)}° / ${Math.round(w.tmx)}°` : '–'}</b>
          <span>{w ? `${md(s.date)} ${w.sky} · 비 ${w.pop}%` : `${md(s.date)} 예보 전`}</span>
        </div>
      </div>
      <div className="card">
        <div className="card-h"><span>이 공연 한눈에</span></div>
        <div className="duo">
          <div><span className="fine">나갈 때 공원 주차</span><b>{levelWord[level(p, s.pred)]}</b></div>
          <div><span className="fine">퇴장 시작</span><b>{s.surge}쯤</b></div>
        </div>
        {s.link && <p className="fine" style={{ margin: '12px 0 0' }}><a href={s.link} target="_blank" rel="noreferrer">예매 페이지 ↗</a></p>}
      </div>
      <Source p={p} extra={<><p>지금 주차 대수: 한국체육산업개발 실시간 주차현황 {p.live.id}(공원 전체 합계 1칸). 열 때마다 새로 받음.</p>{p.weather_src && <p>날씨: {p.weather_src.src}, 발표 {p.weather_src.base}. 사흘 안 공연만 표시.</p>}</>} />
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
