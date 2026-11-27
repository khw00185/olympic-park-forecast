import { useLayoutEffect, useRef, useState } from 'react';
import type { Ev, V2 } from '../data';
import { num, sortEv, venueOf, RUSH } from '../logic';
import { ICONS } from './icons';

const Use = ({ n, x, y, s, color }: { n: string; x: number; y: number; s: number; color: string }) => (
  <svg x={x} y={y} width={s} height={s} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={1.9} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" dangerouslySetInnerHTML={{ __html: ICONS[n] || '' }} />
);

const hl = (v: number, peak: number | null) => peak !== null && v >= RUSH;

/** 그림 폭 = 실제 칸 폭(글자가 화면 크기에 따라 커지지 않게) */
export function useW(def = 340): [React.RefObject<HTMLDivElement>, number] {
  const ref = useRef<HTMLDivElement>(null); const [w, setW] = useState(def);
  useLayoutEffect(() => {
    const el = ref.current; if (!el) return;
    const set = () => setW(Math.max(240, Math.min(900, Math.round(el.clientWidth || def))));
    set(); const ro = new ResizeObserver(set); ro.observe(el); return () => ro.disconnect();
  }, [def]);
  return [ref, w];
}

/** 시간대 막대(명/시간). 막대 = 그날, 점선 = 평소(있을 때). 500명 이상만 진하게. 배수는 쓰지 않는다. */
export function HourBars({ hours, vals, usual, yAxis = true, h = 150, label, pin, arrow, tip, peakText }: {
  hours: number[]; vals: number[]; usual?: number[] | null; yAxis?: boolean; h?: number; label?: boolean;
  pin?: { hour: number; icon: string } | null; arrow?: { from: number; to: number } | null; tip: (hour: number, v: number, u?: number) => string; peakText?: string;
}) {
  const [ref, W] = useW(); const L = yAxis ? 34 : 4, R = 6, T = pin ? 46 : 26, B = 22;
  const top = Math.max(...vals, ...(usual || []), RUSH * 1.2);
  const step = top > 1500 ? 1000 : 500; const ymax = Math.ceil(top / step) * step;
  const cw = (W - L - R) / hours.length, bw = Math.max(cw - 4, 3);
  const y = (v: number) => T + (h - T - B) * (1 - v / ymax);
  const x = (i: number) => L + i * cw + (cw - bw) / 2;
  const xh = (hour: number) => L + (hour - hours[0]) * cw + cw / 2;
  let mi = 0; vals.forEach((v, i) => { if (v > vals[mi]) mi = i; });
  const peak = vals[mi] >= RUSH ? mi : null;
  const ticks: number[] = []; for (let t = 0; t <= ymax; t += step) ticks.push(t);
  return (
    <div ref={ref} className="fitw"><svg className="bars" viewBox={`0 0 ${W} ${h}`} role="img" aria-label={`시간대별 인원, 가장 많은 ${hours[mi]}시 ${num(vals[mi])}명`}>
      {yAxis && ticks.map((t) => (<g key={t}><line x1={L} x2={W - R} y1={y(t)} y2={y(t)} className="grid" /><text x={L - 6} y={y(t) + 4} textAnchor="end" className="ax">{num(t)}</text></g>))}
      {!yAxis && <line x1={L} x2={W - R} y1={y(0)} y2={y(0)} className="grid" />}
      {vals.map((v, i) => (
        <rect key={i} x={x(i)} y={y(v)} width={bw} height={Math.max(y(0) - y(v), 2)} rx={Math.min(4, bw / 3)} className={hl(v, peak) ? 'bar hi' : 'bar'} />
      ))}
      {usual && <path className="usual" d={usual.map((u, i) => `${i ? 'L' : 'M'}${L + i * cw} ${y(u)}H${L + (i + 1) * cw}`).join('')} />}
      {label && peak !== null && (() => { const lx = Math.min(Math.max(x(peak) + bw / 2, L + 30), W - 34); return <text x={lx} y={y(vals[peak]) - 7} textAnchor="middle" className="vlab">{peakText || `${num(vals[peak])}명`}</text>; })()}
      {pin && (() => { const px = xh(pin.hour) - cw / 2; return (<g><line x1={px} x2={px} y1={30} y2={y(0)} className="pinline" /><circle cx={px} cy={18} r={13} className="pindot" /><Use n={pin.icon} x={px - 8} y={10} s={16} color="#fff" /></g>); })()}
      {arrow && pin && (() => { const a = xh(arrow.from) - cw / 2 + 16, b = xh(arrow.to) - 4; return b - a > 20 ? (<g className="arrow"><line x1={a} x2={b} y1={18} y2={18} /><path d={`M${b - 6} 13l6 5-6 5`} /><text x={(a + b) / 2} y={11} textAnchor="middle">+{arrow.to - arrow.from}시간</text></g>) : null; })()}
      {hours.map((hr, i) => (hr % 3 === 0 ? <text key={hr} x={L + i * cw} y={h - 6} textAnchor="middle" className="ax">{hr}</text> : null))}
      <text x={W - R} y={h - 6} textAnchor="end" className="ax">{hours[hours.length - 1] + 1}</text>
      {vals.map((v, i) => <rect key={'h' + i} x={L + i * cw} y={T - 10} width={cw} height={h - T - B + 10} className="hit" data-tip={tip(hours[i], v, usual ? usual[i] : undefined)} />)}
    </svg></div>
  );
}

/** 오늘 화면의 하루 띠: 공연 시작 핀 + 도착·귀가 두 줄 */
export function DayLanes({ hours, arr, ret, ev, arrLabel, retLabel }: { hours: number[]; arr: number[]; ret: number[]; ev: Ev[]; arrLabel: string; retLabel: string }) {
  const [ref, W] = useW(); const L = 44, R = 6, PH = ev.length ? 62 : 8, LH = W > 500 ? 92 : 64, G = 14, B = 20;
  const H = PH + LH * 2 + G + B;
  const cw = (W - L - R) / hours.length, bw = Math.max(cw - 3, 3);
  const xh = (hr: number, m = 0) => L + (hr + m / 60 - hours[0]) * cw;
  const mx = Math.max(...arr, ...ret, RUSH * 1.3);
  const evs = sortEv(ev).filter((e) => e.t).slice(0, 4);
  const n = evs.length, slot = (W - L - R) / Math.max(n, 1), chipW = Math.min(slot - 8, 86);
  const lane = (vals: number[], y0: number, label: string, icon: string, peakTxt: string) => {
    let mi = 0; vals.forEach((v, i) => { if (v > vals[mi]) mi = i; });
    const runs = vals.map((v) => v >= RUSH);
    const fi = runs.indexOf(true), li = runs.lastIndexOf(true);
    return (
      <g>
        <Use n={icon} x={6} y={y0 + LH - 44} s={18} color="#15161a" />
        <text x={6} y={y0 + LH - 10} className="lanelab">{label}</text>
        <line x1={L} x2={W - R} y1={y0 + LH} y2={y0 + LH} className="grid" />
        {vals.map((v, i) => { const hh = Math.max((LH - 18) * (v / mx), 3); return <rect key={i} x={L + i * cw + (cw - bw) / 2} y={y0 + LH - hh} width={bw} height={hh} rx={3} className={v >= RUSH ? 'bar hi' : 'bar'} />; })}
        {fi >= 0 && <text x={Math.min(Math.max(L + ((fi + li + 1) / 2) * cw, L + 26), W - 30)} y={y0 + LH - (LH - 18) * (vals[mi] / mx) - 6} textAnchor="middle" className="vlab blue">{peakTxt}</text>}
        {vals.map((v, i) => <rect key={'h' + i} x={L + i * cw} y={y0} width={cw} height={LH} className="hit" data-tip={`${label} ${hours[i]}시 · ${num(v)}명`} />)}
      </g>
    );
  };
  const dome = evs.find((e) => e.v === 'dome');
  return (
    <div ref={ref} className="fitw"><svg className="lanes" viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`도착 ${arrLabel}, 귀가 ${retLabel}`}>
      {evs.map((e, i) => {
        const cx = L + slot * i + slot / 2, hr = parseInt(e.t, 10), mm = parseInt(e.t.slice(3), 10) || 0, tx = xh(hr, mm);
        const dark = e.v === 'dome';
        return (
          <g key={i} data-tip={`${e.t} ${venueOf(e).name}`}>
            <path d={`M${cx} 32V40H${tx}V${PH - 4}`} className={dark ? 'conn dark' : 'conn'} />
            <rect x={cx - chipW / 2} y={2} width={chipW} height={30} rx={15} className={dark ? 'chip dark' : 'chip'} />
            <Use n={venueOf(e).icon} x={cx - chipW / 2 + 9} y={9} s={16} color={dark ? '#fff' : '#15161a'} />
            <text x={cx - chipW / 2 + 30} y={22} className={dark ? 'chiptx dark' : 'chiptx'}>{e.t}</text>
          </g>
        );
      })}
      {dome && (() => { const hr = parseInt(dome.t, 10), mm = parseInt(dome.t.slice(3), 10) || 0; const tx = xh(hr, mm); return <line x1={tx} x2={tx} y1={PH - 4} y2={PH + LH * 2 + G} className="pinline" />; })()}
      {lane(arr, PH, '도착', 'in', arrLabel)}
      {lane(ret, PH + LH + G, '귀가', 'outgo', retLabel)}
      {hours.map((hr, i) => (hr % 6 === 0 ? <text key={hr} x={L + i * cw} y={H - 4} textAnchor="middle" className="ax">{hr}</text> : null))}
      <text x={W - R} y={H - 4} textAnchor="end" className="ax">{hours[hours.length - 1] + 1}</text>
    </svg></div>
  );
}

/** 공원 약도 위 세 역: 초록 체크 = 한산, 빨간 원 = 몰림. 공연 날 역별 추가 승차(stx)로 정한다 */
export function StationMap({ V, dome, big = false }: { V: V2; dome: boolean; big?: boolean }) {
  const s = V.stx;
  const good = (x: number) => !dome || x <= 0;
  const st = (cx: number, cy: number, ok: boolean, tip: string, r = 13) => ok
    ? <g data-tip={tip}><circle cx={cx} cy={cy} r={r} fill="#fff" stroke="#0ca30c" strokeWidth={2.5} /><Use n="check" x={cx - 7.5} y={cy - 7.5} s={15} color="#0a7a0a" /></g>
    : <g data-tip={tip}><circle cx={cx} cy={cy} r={r + 7} fill="#d03b3b" opacity={0.16} /><circle cx={cx} cy={cy} r={r + 4} fill="#d03b3b" /><Use n="crowd" x={cx - 10} y={cy - 10} s={20} color="#fff" /></g>;
  const badge = (x: number, y: number, l: string, c: string) => <g><circle cx={x} cy={y} r={6.5} fill={c} /><text x={x} y={y + 3.4} textAnchor="middle" className="lnum">{l}</text></g>;
  const sign = (n: number) => (n > 0 ? '+' : '') + num(n);
  const opBusy = dome && s.l9.extra + s.l5.extra > 0;
  return (
    <svg className={'stn' + (big ? ' big' : '')} viewBox="0 0 196 140" role="img" aria-label={`역: 몽촌토성 ${good(s.l8.extra) ? '한산' : '몰림'}, 한성백제 ${good(s.hs.extra) ? '한산' : '몰림'}, 올림픽공원 ${opBusy ? '몰림' : '보통'}`}>
      <path d="M58 38c14-16 44-22 68-12 22 9 34 28 28 50-5 20-26 32-50 34-24 2-46-8-54-28-6-15-4-32 8-44z" fill="#e4f0df" />
      <path d="M38 30 L160 70 M160 70 L62 112" stroke="#fff" strokeWidth={5} strokeLinecap="round" fill="none" opacity={0.9} />
      <Use n="dome" x={102} y={50} s={20} color="#5d7a55" />
      {st(34, 30, good(s.l8.extra), `몽촌토성(8호선) 공연 날 승차 ${sign(s.l8.extra)}명`)}
      {badge(19, 53.8, '8', '#e6186c')}<text x={30} y={58} className="slab">몽촌토성</text>
      {st(56, 110, good(s.hs.extra), `한성백제(9호선) 공연 날 승차 ${sign(s.hs.extra)}명`)}
      {badge(83, 119.8, '9', '#a8926a')}<text x={94} y={124} className="slab">한성백제</text>
      {st(160, 66, !opBusy, `올림픽공원 9호선 ${sign(s.l9.extra)}명 · 5호선 ${sign(s.l5.extra)}명`, 13)}
      {badge(111, 103.8, '5', '#8b5fb0')}{badge(126, 103.8, '9', '#a8926a')}<text x={137} y={108} className="slab">올림픽공원</text>
    </svg>
  );
}

/** 예측 범위 막대(80%) + 예측 눈금 + (있으면) 실제 */
export function RangeBar({ lo, hi, pred, actual, max }: { lo: number; hi: number; pred: number; actual?: number; max: number }) {
  const p = (v: number) => `${Math.min(100, (v / max) * 100)}%`;
  return (
    <div className="range" data-tip={`범위 ${num(lo)}~${num(hi)}명 · 예측 ${num(pred)}명${actual ? ` · 실제 ${num(actual)}명` : ''}`}>
      <span className="rb" style={{ left: p(lo), width: `calc(${p(hi)} - ${p(lo)})` }} />
      {actual !== undefined && <span className="ra" style={{ width: p(actual) }} />}
      <span className="rp" style={{ left: p(pred) }} />
    </div>
  );
}

/** 선 그래프: 실제(실선) 대 예측(점선) */
export function LineChart({ rows, h = 150 }: { rows: { d: string; a: number; p: number }[]; h?: number }) {
  const [ref, W] = useW(); const L = 4, R = 40, T = 10, B = 22;
  const mx = Math.max(...rows.map((r) => Math.max(r.a, r.p))) * 1.08;
  const x = (i: number) => L + (i / Math.max(rows.length - 1, 1)) * (W - L - R);
  const y = (v: number) => T + (h - T - B) * (1 - v / mx);
  const path = (k: 'a' | 'p') => rows.map((r, i) => `${i ? 'L' : 'M'}${x(i).toFixed(1)} ${y(r[k]).toFixed(1)}`).join('');
  const last = rows[rows.length - 1];
  const cw = (W - L - R) / rows.length;
  return (
    <div ref={ref} className="fitw"><svg className="line" viewBox={`0 0 ${W} ${h}`} role="img" aria-label={`최근 ${rows.length}일 실제와 예측`}>
      <line x1={L} x2={W - R} y1={y(0) } y2={y(0)} className="grid" />
      <path d={path('p')} className="lp" /><path d={path('a')} className="la" />
      <circle cx={x(rows.length - 1)} cy={y(last.a)} r={3} className="dot" />
      <text x={W - R + 6} y={y(last.a) + 4} className="ax strong">실제</text>
      <text x={L} y={h - 6} className="ax">{rows[0].d.slice(5).replace('-', '.')}</text>
      <text x={W - R} y={h - 6} textAnchor="end" className="ax">{last.d.slice(5).replace('-', '.')}</text>
      {rows.map((r, i) => <rect key={i} x={x(i) - cw / 2} y={T} width={cw} height={h - T - B} className="hit" data-tip={`${r.d.slice(5).replace('-', '.')} 실제 ${num(r.a)} · 예측 ${num(r.p)}명`} />)}
    </svg></div>
  );
}
