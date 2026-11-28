import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './park.css';
import type { Park, Show } from './data';
import { addMin, fmt, level, loadPark, md, peakRun } from './data';
import { Bars, Source, dlabel } from './parts';

const ACTION = { high: '출구 증원', mid: '출구 보강', low: '평소대로' } as const;

const hm = (t: string) => +t.slice(0, 2) * 60 + +t.slice(3, 5);
function App() {
  const [p, setP] = useState<Park | null>(null);
  const [sel, setSel] = useState('');
  const [tab, setTab] = useState<'up' | 'past'>('up');
  useEffect(() => { loadPark().then((x) => { setP(x); setSel(x.upcoming[0]?.id || ''); }); }, []);
  if (!p) return <div className="app wide" />;
  const s = p.upcoming.find((u) => u.id === sel);
  return (
    <div className="app wide">
      <div className="top"><span className="ttl">올팍 주차 운영</span><span className="sub">계산 {p.built}</span></div>
      <div className="seg">
        <button className={tab === 'up' ? 'on' : ''} onClick={() => setTab('up')}>다가올 공연</button>
        <button className={tab === 'past' ? 'on' : ''} onClick={() => setTab('past')}>지난 공연 실측</button>
      </div>
      {tab === 'up' ? (
        <div className="ops-grid">
          <div className="scroll-x">
            <table className="ops-table fixed">
              <colgroup><col style={{ width: 56 }} /><col /><col style={{ width: 92 }} /></colgroup>
              <thead><tr><th>날짜</th><th>공연</th><th className="n">퇴장 때 주차</th></tr></thead>
              <tbody>
                {p.upcoming.map((u) => {
                  const lv = level(p, u.pred);
                  return (
                    <tr key={u.id} className={u.id === sel ? 'sel' : ''} onClick={() => setSel(u.id)}>
                      <td>{md(u.date)}<br /><span className="fine">{u.wd}</span></td>
                      <td><div className="t">{u.title}</div><span className="fine">{u.venue} {u.start} · 퇴장 {u.surge}{u.others ? ` · 동시 ${u.others + 1}개` : ''}</span></td>
                      <td className="n"><span className={'tag ' + lv}>{ACTION[lv]}</span><div className="fine" style={{ marginTop: 4 }}>{fmt(u.range[0])}~{fmt(u.range[1])}대</div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {s && <Day s={s} />}
        </div>
      ) : <PastTable p={p} />}
      <Source p={p} extra={<p>배치 기준: 지난 공연 날 {p.past.filter((q) => q.lead).length}일(같은 시간 공연은 하나로) 남은 차의 위 1/3({fmt(p.levels.high)}대 이상)=출구 증원, 아래 1/3({fmt(p.levels.low)}대 이하)=평소대로.</p>} />
    </div>
  );
}

function Day({ s }: { s: Show }) {
  const al = s.arr.map((a) => String(a[0])), el = s.exit.map((a) => String(a[0]));
  const [a1, a2] = peakRun(s.arr.map((x) => x[1]));
  const [e1, e2] = peakRun(s.exit.map((x) => x[1]));
  return (
    <div>
      <div className="card" style={{ marginTop: 0 }}>
        <div className="card-h"><span>{dlabel(s.date, s.wd)} · {s.venue} {s.start}~{s.end}</span></div>
        <div className="duo">
          <div className="card" style={{ background: 'var(--bg)' }}><span className="fine">입구 인력</span><b>{al[a1]}~{addMin(al[a2], 10)}</b><span className="fine">10분 최대 {fmt(Math.max(...s.arr.map((x) => x[1])))}대</span></div>
          <div className="card" style={{ background: 'var(--bg)' }}><span className="fine">출구 유도</span><b>{el[e1]}~{addMin(el[e2], 10)}</b><span className="fine">10분 최대 {fmt(Math.max(...s.exit.map((x) => x[1])))}대</span></div>
        </div>
      </div>
      <div className="card">
        <div className="card-h"><span>10분당 입차 예상</span></div>
        <Bars slots={s.arr} labels={al} mark={al.indexOf(s.start.slice(0, 4) + '0')} markLabel="시작" color="blue" />
      </div>
      <div className="card">
        <div className="card-h"><span>10분당 출차 예상</span></div>
        <Bars slots={s.exit} labels={el} mark={el.indexOf(s.end.slice(0, 4) + '0')} markLabel="예정 종료" />
      </div>
      <p className="fine" style={{ marginTop: 10 }}>근거: {dlabel(s.ref.date, s.ref.wd)} {s.ref.title}({s.ref.venue} {s.ref.start}) 실측을 이 공연 시각에 옮김. 다음으로 비슷한 공연 {s.alts.map((x) => `${md(x.date)} ${fmt(x.remain)}대`).join(', ')}.</p>
    </div>
  );
}

function PastTable({ p }: { p: Park }) {
  const v = p.validation;
  const days = p.past.filter((q) => q.lead);
  const subs = days.map((q) => q.sub || 0).sort((a, b) => a - b); const subHi = subs[Math.floor((subs.length * 2) / 3)];
  return (
    <>
      <div className="scroll-x">
        <table className="ops-table">
          <thead><tr><th>날짜</th><th>공연</th><th>퇴장 시작</th><th>공원 주차</th><th>지하철 20~22시</th><th>쏠림</th></tr></thead>
          <tbody>
            {days.map((q, i) => {
              const carHeavy = q.remain >= p.levels.high; const subHeavy = (q.sub || 0) >= subHi;
              return (
                <tr key={i}>
                  <td>{dlabel(q.date, q.wd)}</td>
                  <td><div className="t">{[q, ...p.past.filter((x) => !x.lead && x.date === q.date && Math.abs(hm(x.start) - hm(q.start)) <= 120)].map((x) => x.title).join(' / ')}</div><span className="fine">{q.venue} {q.start}{q.others ? ` + ${q.others_list.join(', ')}` : ''}</span></td>
                  <td>{q.surge}</td>
                  <td><b>{fmt(q.remain)}</b></td>
                  <td>{q.sub ? `${fmt(q.sub)}명` : '–'}</td>
                  <td>{carHeavy && <span className="tag high">차</span>} {subHeavy && <span className="tag low">지하철</span>}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <h2 style={{ fontSize: 16, marginTop: 28 }}>예측이 맞은 정도</h2>
      <div className="duo">
        {v.similar && <div className="card"><span className="fine">비슷한 과거 공연으로</span><b>오차 {Math.round(v.similar.median_abs)}%</b><span className="fine">{v.similar.n}일 중 30% 안 {v.similar.within30}일</span></div>}
        {v.cont && <div className="card"><span className="fine">연속 공연 첫날 값으로</span><b>오차 {Math.round(v.cont.median_abs)}%</b><span className="fine">{v.cont.n}일 중 30% 안 {v.cont.within30}일</span></div>}
      </div>
      <div className="scroll-x" style={{ marginTop: 12 }}>
        <table className="rows">
          <thead><tr><th>날짜</th><th>같은 시간 공연</th><th className="n">실제</th><th className="n">첫날 값</th><th className="n">오차</th></tr></thead>
          <tbody>{v.rows_cont.map((r, i) => <tr key={i}><td>{md(r.date)}</td><td>{r.group.map((g) => g.split(' ').slice(0, -1).join(' ')).join(' + ')}</td><td className="n">{fmt(r.actual)}</td><td className="n">{fmt(r.pred)}</td><td className={'n ' + (Math.abs(r.err) <= 30 ? 'err-ok' : 'err-bad')}>{r.err > 0 ? '+' : ''}{r.err}%{r.start_changed ? ' · 시각 바뀜' : ''}{r.comp_diff ? ' · 구성 다름' : ''}</td></tr>)}</tbody>
        </table>
      </div>
      <details className="more">
        <summary>비슷한 공연 예측 {v.rows_similar.length}일</summary>
        <table className="rows">
          <tbody>{v.rows_similar.map((r, i) => <tr key={i}><td>{md(r.date)} {r.group.map((g) => g.split(' ').slice(0, -1).join(' ')).join(' + ')}</td><td className="n">{fmt(r.actual)}</td><td className="n">{fmt(r.pred)}</td><td className={'n ' + (Math.abs(r.err) <= 30 ? 'err-ok' : 'err-bad')}>{r.err > 0 ? '+' : ''}{r.err}%</td></tr>)}</tbody>
        </table>
        <p className="fine">쏠림 = 지난 공연 날 중 위 1/3(차: 공원 주차 {fmt(p.levels.high)}대 이상, 지하철: {fmt(subHi)}명 이상).</p>
      </details>
    </>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
