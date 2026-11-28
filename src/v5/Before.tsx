import { useState } from 'react';
import { useApp } from '../ui/shell';
import { sortEv, todayKST, addDays, dayAt } from '../logic';
import { Shell, DayChips, useDay, useV5, Place } from './shell';
import { CUT, ret8, retHour, retPair, walkLine, walkSrc, dayProf, at, lv, LVN, mins, nice, fmt, sg, longDate, kindOf, opName, opLines, r9Note } from './calc';

/** 3. 공연 전 남는 시간: 도착 시각 고르기 → 남는 시간 → 그 사이 공원 실제 일정 → 돌아갈 때 */
export default function Before() {
  const { V, setDate } = useApp(); const X = useV5(); const d = useDay(); const P = dayProf(X, d);
  const show = P?.dome;
  const [arr, setArr] = useState<number | null>(null);
  if (!P || !show || P.start === null) {
    // 오늘(한국 시간)부터 3주 안의 돔 공연 날, 최대 4개
    const t = todayKST();
    const next = Array.from({ length: 21 }, (_, i) => dayAt(V, addDays(t, i))).filter((x) => x.d !== d.d && x.ev.some((e) => e.v === 'dome')).slice(0, 4);
    return (
      <Shell title="공연 전">
        <div className="x-top"><Place>{longDate(d)}</Place><h1 className="x-h1">공연 전 남는 시간</h1><DayChips /></div>
        <div className="x-empty"><b>이날은 돔 공연이 없어요</b>{next.length ? '돔 공연 있는 날을 골라 보세요.' : '3주 안에 돔 공연이 없어요.'}</div>
        <div className="x-list" style={{ marginTop: 8 }}>
          {next.map((x) => { const e = sortEv(x.ev.filter((v) => v.v === 'dome'))[0]; return (
            <button key={x.d} type="button" className="x-row" style={{ width: '100%', textAlign: 'left' }} onClick={() => setDate(x.d)}>
              <div className="t"><b>{nice(e)}</b><span>{longDate(x)} · {e.t}</span></div><div className="r"><span className="x-lk">보기 ›</span></div>
            </button>); })}
        </div>
      </Shell>
    );
  }
  const st = P.start; const smin = mins(show.t);
  const opts = [st - 4, st - 3, st - 2, st - 1];
  const a = arr !== null && opts.includes(arr) ? arr : st - 3;
  const left = smin - a * 60; const lh = Math.floor(left / 60), lm = left % 60;
  const others = sortEv(d.ev.filter((e) => e !== show && e.t && mins(e.t) < smin));
  // 돌아갈 때: 공연 시작 뒤 5호선 타는 사람이 가장 많은 시각
  const rh = retHour(st);
  const rv = at(X, P.on, rh); const R8 = ret8(X, P, rh); const rb = P.base ? at(X, P.base.on, rh) : null;
  return (
    <Shell title="공연 전" foot={<>
      도착 시각 아래 색: 그 시각 한 시간 {opName(X)} 내리는 사람({CUT[0]}명 미만 한산, {CUT[1]}명 이상 붐빔). {P.label}. 출처 서울교통공사 역별 일별 시간대별 승하차(서울 열린데이터 OA-12921).
      돌아갈 때: 공연 시작+3시간인 {rh}시 한 시간 올림픽공원역 {opLines(X)} 타는 사람 {fmt(rv)}명{rb !== null ? `(비교일 ${fmt(rb)}명)` : ''}, {P.label}.{R8 && <> 같은 {rh}시 평소보다 더 타는 사람: 몽촌토성 8호선 {sg(R8.d8)}명, 올림픽공원 {opLines(X)} {sg(R8.d5)}명.</>} {walkSrc} {r9Note(X)} 일정: 올림픽공원 공연정보.
    </>}>
      <div className="x-top">
        <Place>{nice(show)} · {show.venue} {show.t} · {longDate(d)}</Place>
        <div style={{ display: 'flex', alignItems: 'flex-end', justifyContent: 'space-between', marginTop: 10 }}>
          <div><div className="x-cap">공연 전 남는 시간</div><div className="x-big num" style={{ marginTop: 6 }}>{lh}<small>시간</small>{lm ? <> {lm}<small>분</small></> : null}</div></div>
          <div style={{ textAlign: 'right' }}><div className="x-cap">도착</div><div className="num" style={{ fontSize: 20, fontWeight: 800, marginTop: 4 }}>{a}:00</div></div>
        </div>
      </div>
      <div className="x-seg" role="radiogroup" aria-label="도착 시각">
        {opts.map((h) => { const l = lv(at(X, P.off, h)); return (
          <button key={h} type="button" role="radio" aria-checked={h === a} className={h === a ? 'on' : ''} onClick={() => setArr(h)}>{h}시<i className={'l' + l} aria-label={LVN[l]} /></button>); })}
      </div>
      <div className="x-tl">
        <div className="x-ti plain"><div className="dot" /><div className="box"><div className="tm num">{a}:00</div><div className="w">
          <b>{opName(X)} 도착</b>
          <span>이 시간 {fmt(at(X, P.off, a))}명 내림 · {LVN[lv(at(X, P.off, a))]}</span>
        </div></div></div>
        {/* 도착 전에 시작한 일정은 '도착했을 때 열려 있는 것'으로 도착 바로 아래에 묶는다(시각이 거꾸로 읽히지 않게) */}
        {others.some((e) => mins(e.t) < a * 60) && <div className="x-tlsec">도착했을 때 열려 있는 것</div>}
        {others.filter((e) => mins(e.t) < a * 60).map((e) => (
          <div className="x-ti" key={e.seq}><div className="dot g" /><div className="box"><div className="tm now">진행 중</div><div className="w">
            <b>{nice(e)}</b><span>{e.venue} · {kindOf(e)} · {e.t} 시작 · 끝나는 시각은 공고에 없어요</span>
          </div><span className="x-real">실제 일정</span></div></div>))}
        {others.filter((e) => mins(e.t) >= a * 60).map((e) => (
          <div className="x-ti" key={e.seq}><div className="dot g" /><div className="box"><div className="tm num">{e.t}</div><div className="w">
            <b>{nice(e)}</b><span>{e.venue} · {kindOf(e)}</span>
          </div><span className="x-real">실제 일정</span></div></div>))}
        <div className="x-ti plain"><div className="dot o" /><div className="box"><div className="tm num">{show.t}</div><div className="w"><b>공연 시작</b><span>{show.venue}</span></div></div></div>
      </div>
      <div className="x-card" style={{ marginTop: 8, display: 'flex', alignItems: 'center', gap: 14, padding: '14px 18px' }}>
        <div style={{ flex: 1 }}>
          <div className="x-cap">돌아갈 때</div>
          <div style={{ fontSize: 16, fontWeight: 800, marginTop: 3 }}>{rh}시 귀가 몰림 · {fmt(rv)}명</div>
          <div style={{ fontSize: 12.5, color: 'var(--sub)', marginTop: 2, fontWeight: 500 }}>
            {opName(X)} 타는 사람{rb !== null ? `, 돔 공연 없는 날은 ${fmt(rb)}명` : ''}<br />{R8 ? `평소보다 더 타는 사람: ${retPair(rh, R8.d5, R8.d8, opLines(X))}` : walkLine}
          </div>
        </div>
        <span className={'x-pill l' + lv(rv)}>{rh}시</span>
      </div>
    </Shell>
  );
}
