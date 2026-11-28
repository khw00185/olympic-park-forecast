import type { Park, Slot } from './data';
import { fmt, md, peakRun } from './data';

/** 10분 막대. 몰림 구간(최댓값 80% 이상 연속)은 빨강, 평소 값은 검은 선. */
export function Bars({ slots, labels, mark, markLabel, color = 'hot' }: { slots: Slot[]; labels: string[]; mark?: number; markLabel?: string; color?: 'hot' | 'blue' }) {
  const vals = slots.map((s) => s[1]);
  const mx = Math.max(...vals, ...slots.map((s) => s[2]), 1);
  const [a, b] = peakRun(vals);
  const tickIdx = [0, Math.floor(slots.length / 3), Math.floor((2 * slots.length) / 3), slots.length - 1];
  return (
    <div>
      <div className="bars" role="img" aria-label="10분당 대수 막대그래프">
        {slots.map((s, i) => (
          <div key={i} className={'b' + (i >= a && i <= b ? ' ' + color : '')} style={{ height: `${(100 * s[1]) / mx}%` }} title={`${labels[i]} ${s[1]}대`}>
            <div className="base" style={{ bottom: `calc(${(100 * s[2]) / Math.max(s[1], 1)}% - 1px)`, display: s[2] > 0 && s[1] > 0 ? 'block' : 'none' }} />
          </div>
        ))}
        {mark !== undefined && (
          <div className="mark" style={{ left: `${(100 * (mark + 0.5)) / slots.length}%` }}><span>{markLabel}</span></div>
        )}
      </div>
      <div className="ticks">{tickIdx.map((i) => <span key={i}>{labels[i]}</span>)}</div>
      <div className="key"><span><i style={{ background: color === 'hot' ? 'var(--high)' : 'var(--blue)' }} />몰림</span><span><i style={{ background: 'var(--bar)' }} />10분당 대수</span><span><i className="ln" />평소</span></div>
    </div>
  );
}

export function Source({ p, extra }: { p: Park; extra?: React.ReactNode }) {
  return (
    <details className="more">
      <summary>자료</summary>
      <div className="fine">
        {extra}
        <p>입출차: {p.parking.name} {p.parking.id} · {p.parking.period} · {fmt(p.parking.rows)}행.</p>
        {p.parking.dup > 0 && <p>※ 입차일·입차·출차가 완전히 같은 행 {fmt(p.parking.dup)}개({p.parking.dup_pct}%)는 중복인지 확인하지 못해 포함한 값.</p>}
        <p>공연 시작 시각·공연 시간: 올림픽공원 홈페이지 공연 목록. 계산 {p.built}.</p>
      </div>
    </details>
  );
}

export const dlabel = (d: string, wd: string) => `${md(d)} ${wd}`;
