import { Link } from 'react-router-dom';
import { usePageTitle } from '../ui/shell';
import { sortEv } from '../logic';
import { DayChips, useDay, useV5 } from './shell';
import { HourBars } from './When';
import { ret8, retHour, retPair, walkLine, walkSrc, dayProf, at, fmt, sg, longDate, nice, kindOf, rng, type V5, type DayP, opName, opLines, r9Note } from './calc';

/** 돔 공연 날 평소(같은 요일구분 돔·핸드볼 없는 날)보다 더 내리는/타는 사람 */
function extra(X: V5, P: DayP) {
  if (!P.base || P.start === null) return null;
  const st = P.start; const H = X.hourly.hours;
  const dOff = (h: number) => at(X, P.off, h) - at(X, P.base!.off, h);
  const dOn = (h: number) => at(X, P.on, h) - at(X, P.base!.on, h);
  // 도착: 공연 1시간 전부터 거꾸로, 한 시간 50명 넘게 더 내리는 동안
  let a = st - 1; while (a - 1 >= H[0] && dOff(a - 1) > 50) a--;
  const arrH = H.filter((h) => h >= a && h <= st - 1); const arrSum = arrH.reduce((s, h) => s + Math.max(0, dOff(h)), 0);
  const peakA = arrH.reduce((b, h) => (dOff(h) > dOff(b) ? h : b), arrH[0]);
  const after = H.filter((h) => h >= st); const ret = Math.max(after[0], retHour(st));
  const bars = H.filter((h) => h >= a && h <= Math.min(23, ret + 1));
  return { a, b: st - 1, arrSum, peakA, peakAv: dOff(peakA), ret, retV: dOn(ret), bars, dOff, dOn };
}

function ExtraBars({ E }: { E: NonNullable<ReturnType<typeof extra>> }) {
  const W = 340, H0 = 96, top = 40, bw = 20; const n = E.bars.length; const gap = (W - n * bw) / n;
  const v = E.bars.map((h) => Math.max(0, h > E.b ? E.dOn(h) : E.dOff(h))); const max = Math.max(...v, 1);
  return (
    <svg className="v5chart" viewBox={`0 0 ${W} ${top + H0 + 20}`} role="img" aria-label={E.bars.map((h, i) => `${h}시 +${v[i]}명`).join(', ')}>
      {E.bars.map((h, i) => {
        const x = gap / 2 + i * (bw + gap); const hh = Math.max(3, (v[i] / max) * H0); const ret = h > E.b; const c = ret ? '#1B2A44' : h === E.peakA ? '#E2672B' : '#F2B48F';
        return <g key={h}><rect x={x} y={top + H0 - hh} width={bw} height={hh} rx={5} fill={c} /><text x={x + bw / 2} y={top + H0 + 15} textAnchor="middle" fontSize={11} fontWeight={600} fill="#6B7280">{h}</text>
          {(h === E.peakA || h === E.ret) && <text x={x + bw / 2} y={top + H0 - hh - 5} textAnchor="middle" fontSize={11.5} fontWeight={800} fill={c}>+{fmt(v[i])}</text>}</g>;
      })}
      <text x={4} y={12} fontSize={11} fontWeight={700} fill="#E2672B">도착(내리는 사람)</text>
      <text x={W - 4} y={12} textAnchor="end" fontSize={11} fontWeight={700} fill="#1B2A44">귀가(타는 사람)</text>
    </svg>
  );
}

/** 운영자 /ops 첫 화면: 그날 공원에서 기다리는 사람 + 시간별 배치 제안 */
export default function Ops() {
  usePageTitle('공원에서 기다리는 사람', true);
  const X = useV5(); const d = useDay(); const P = dayProf(X, d);
  const E = P ? extra(X, P) : null; const R8 = E && P ? ret8(X, P, E.ret) : null;
  const park = sortEv(d.ev.filter((e) => e.v === 'out' || kindOf(e) === '축제'));
  return (
    <div className="v5 ops"><div className="v5c">
      <div className="x-top">
        <span className="x-url">/ops · 운영자용</span>
        <h1 className="x-h1" style={{ marginTop: 10 }}>{longDate(d)}<br />{E ? '공원에서 기다리는 사람' : '공원 시간대 사람 수'}</h1>
        <DayChips />
      </div>
      {E && P ? <>
        <div className="x-card">
          <div className="x-cap">평소보다 더 내리는 사람 (올림픽공원역 {opLines(X)})</div>
          <div style={{ marginTop: 6 }}><span className="x-big num" style={{ fontSize: 36 }}>+{fmt(E.arrSum)}</span><span style={{ fontSize: 14, color: 'var(--sub)', fontWeight: 700 }}> 명 · {rng(E.a, E.b)}</span></div>
          <div style={{ fontSize: 11, color: 'var(--mute)', fontWeight: 600, marginTop: 4 }}>{nice(P.dome!)} {P.dome!.t} · {X.hourly.years} 가운데값 · 해마다 차이 큼</div>
          <ExtraBars E={E} />
        </div>
        <div className="x-card" style={{ padding: '14px 18px' }}>
          <div className="x-cap" style={{ marginBottom: 6 }}>이 시간에 배치 제안</div>
          <div className="x-sug"><div className="when num" style={{ color: 'var(--orange)' }}>{E.peakA}시</div><div className="what">
            <b>{park.length ? `${park[0].venue} 메인 순서` : '평화의문·역 출구 현장 안내'}</b>
            <span>도착이 가장 많은 시간 · 평소보다 +{fmt(E.peakAv)}명{park.length ? ` · ${nice(park[0])} ${park[0].t} 시작` : ''}</span>
          </div></div>
          <div className="x-sug"><div className="when num" style={{ color: 'var(--orange)' }}>{E.ret}시</div><div className="what">
            <b>{E.ret}시 올림픽공원역 5호선 승강장 쪽 안내 인력</b>
            <span>귀가 몰림(공연 시작+3시간) · 평소보다 더 타는 사람<br />{R8 ? retPair(E.ret, E.retV, R8.d8, opLines(X)) : `${opLines(X)} +${fmt(E.retV)}명 · ${walkLine}`}</span>
          </div></div>
        </div>
      </> : P ? (
        <div className="x-card">
          <div className="x-cap">{opName(X)} 내리는 사람 · 한 시간</div>
          <HourBars X={X} P={P} />
        </div>
      ) : <div className="x-empty"><b>이날 시간대 자료가 없어요</b></div>}
      <div className="x-opsnav"><Link to="/board">알림판</Link><Link to="/calendar">달력</Link><Link to="/review">공연 날 결과</Link><Link to="/score">예측 오차</Link><Link to="/menu">더보기</Link></div>
      <p className="v5foot">{E && P && <>+{fmt(E.arrSum)} = {rng(E.a, E.b)} 올림픽공원역 {opLines(X)} 내리는 사람 합계, +{fmt(E.retV)} = {E.ret}시 한 시간 {opLines(X)} 타는 사람{R8 ? `, ${sg(R8.d8)} = 같은 ${E.ret}시 몽촌토성 8호선 타는 사람` : ''}, 모두 {P.dome!.t} 시작 돔 공연 날 − 비교일. </>}서울교통공사 역별 일별 시간대별 승하차(서울 열린데이터 OA-12921) 올림픽공원역 5호선·몽촌토성역 8호선. {walkSrc} {P?.label}{P?.base ? ` − 같은 요일구분 돔·핸드볼 없는 날 ${P.baseN}일 가운데값` : ''}. {r9Note(X)} 일정: 올림픽공원 공연정보.</p>
    </div></div>
  );
}
