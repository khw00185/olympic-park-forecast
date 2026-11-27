import { Link, useParams } from 'react-router-dom';
import { useApp, OPage } from '../ui/shell';
import { Card, Info, LvChip, EventRows } from '../ui/kit';
import { RangeBar, useW } from '../ui/charts';
import { LV, lvClass, num, md, mdw, wdOf, sortEv, venueOf, profileFor, peakRun, runLabel, overlaps, venuesOf, RUSH } from '../logic';
import type { CalDay, FcDay, V2 } from '../data';

export function Calendar() {
  const { V } = useApp();
  const C = V.cal;
  const first = new Date(C[0].d + 'T00:00:00');
  const pad = (first.getDay() + 6) % 7; // 월요일 시작
  const mon = +C[0].d.slice(5, 7);
  return (
    <OPage title="달력" chip={`${mon}월`} info={<Info>칸 색 = 단계(올림픽공원역 하루 하차). 지난 날은 실제, 남은 날은 예측.<br />점 = 그날 공연장 수. 검은 점 = 실제가 예측 범위를 넘은 날.</Info>}>
      <Card className="calcard" label={`${mon}월 달력`}>
        <div className="cal">
          {'월화수목금토일'.split('').map((w) => <span key={w} className="cwd">{w}</span>)}
          {Array.from({ length: pad }, (_, i) => <span key={'p' + i} />)}
          {C.map((d) => (
            <Link key={d.d} to={`/day/${d.d}`} className={'cd ' + lvClass(d.lvl) + (d.d === V.base ? ' sel' : '') + (d.past ? ' past' : '')}
              data-tip={`${md(d.d)} ${wdOf(d.d)} · ${LV[d.lvl]} · ${d.past && d.actual ? `실제 ${num(d.actual)}` : `예상 ${num(d.pred)}`}명`}>
              <span className="num">{+d.d.slice(8)}</span>
              <span className="dots">{venuesOf(d.ev).slice(0, 3).map((v) => <i key={v} />)}</span>
              {d.over ? <i className="over" /> : null}
            </Link>
          ))}
        </div>
        <p className="legend"><LvChip lvl={0} />{LV[0]}<LvChip lvl={1} />{LV[1]}<LvChip lvl={2} />{LV[2]}<span className="odot" />예측 초과</p>
      </Card>
    </OPage>
  );
}

/** 하루 시간대 띠: 공연 시작 · 도착 · 귀가 · 수영장 강좌 정원을 같은 시간 축에 */
function DayBand({ V, d }: { V: V2; d: FcDay | CalDay & { dt?: string } }) {
  const H = V.hourly.hours; const wd = wdOf(d.d);
  const dt = (d as FcDay).dt || (wd === '토' ? 'sat' : wd === '일' ? 'sun' : wd === '금' ? 'fri' : 'wd');
  const p = profileFor(V, { dt, ev: d.ev });
  const swim = V.swim[wd] || {};
  const [ref, W] = useW(560); const L = W < 420 ? 70 : 96, R = 8, RH = 34, cw = (W - L - R) / H.length;
  const rows: { name: string; icon: string; vals: number[]; cls: string; unit: string }[] = [];
  if (p) { rows.push({ name: '도착', icon: 'in', vals: p.arr, cls: 'blue', unit: '명' }); rows.push({ name: '귀가', icon: 'outgo', vals: p.ret, cls: 'blue', unit: '명' }); }
  rows.push({ name: '수영장', icon: 'clock', vals: H.map((h) => swim[String(h)] || 0), cls: 'green', unit: '명 정원' });
  const evs = sortEv(d.ev).filter((e) => e.t);
  const EH = Math.max(evs.length, 1) * 26 + 8;
  const Ht = EH + rows.length * (RH + 6) + 22;
  const xh = (t: string) => L + (parseInt(t, 10) + (parseInt(t.slice(3), 10) || 0) / 60 - H[0]) * cw;
  return (
    <div ref={ref} className="fitw"><svg className="band" viewBox={`0 0 ${W} ${Ht}`} role="img" aria-label="하루 시간대 띠">
      {H.map((h, i) => (h % 3 === 0 ? <line key={h} x1={L + i * cw} x2={L + i * cw} y1={0} y2={Ht - 18} className="grid v" /> : null))}
      {evs.map((e, i) => { const x = xh(e.t); const y = 6 + i * 26; return (
        <g key={i} data-tip={`${e.t} ${venueOf(e).name} · ${e.title}`}>
          <text x={8} y={y + 15} className="rl">{W < 420 ? venueOf(e).name.replace('KSPO ', '').replace('88', '') : venueOf(e).name}</text>
          <rect x={x} y={y} width={Math.min(3 * cw, W - R - x)} height={20} rx={6} className={e.v === 'dome' ? 'evb dark' : 'evb'} />
          <text x={x + 6} y={y + 14} className={e.v === 'dome' ? 'evt dark' : 'evt'}>{e.t}</text>
        </g>); })}
      {!evs.length && <text x={8} y={20} className="rl muted">공연 없음</text>}
      {rows.map((r, ri) => { const y0 = EH + ri * (RH + 6); const mx = Math.max(...r.vals, RUSH); return (
        <g key={r.name}>
          <text x={8} y={y0 + RH - 10} className="rl">{r.name}</text>
          {r.vals.map((v, i) => { const hh = v ? Math.max(RH * (v / mx), 2) : 0; return <rect key={i} x={L + i * cw + 1} y={y0 + RH - hh} width={cw - 2} height={hh} rx={2} className={'bb ' + r.cls + (r.cls === 'blue' && v >= RUSH ? ' hi' : '')} data-tip={`${r.name} ${H[i]}시 · ${num(v)}${r.unit}`} />; })}
        </g>); })}
      {H.map((h, i) => (h % 3 === 0 ? <text key={h} x={L + i * cw} y={Ht - 4} textAnchor="middle" className="ax">{h}</text> : null))}
    </svg></div>
  );
}

export function Day() {
  const { date = '' } = useParams();
  const { V } = useApp();
  const f = V.forecast.find((x) => x.d === date);
  const c = V.cal.find((x) => x.d === date);
  const d = (f || c) as FcDay | CalDay | undefined;
  if (!d) return <OPage title="날짜" back><Card><p className="empty muted">자료 없음</p></Card></OPage>;
  const wd = wdOf(d.d);
  const dt = f ? f.dt : wd === '토' ? 'sat' : wd === '일' ? 'sun' : wd === '금' ? 'fri' : 'wd';
  const p = profileFor(V, { dt, ev: d.ev });
  const H = V.hourly.hours;
  const ar = p ? peakRun(H, p.arr) : null, rr = p ? peakRun(H, p.ret) : null;
  const swim = V.swim[wd] || {};
  const swimHit = ar ? H.filter((h) => h >= ar.from && h <= ar.to && (swim[String(h)] || 0) > 0) : [];
  const facts: string[] = [];
  if (ar) facts.push(`도착 ${runLabel(ar)}`);
  if (rr) facts.push(`귀가 ${rr.at}시`);
  if (overlaps(d.ev)) facts.push(`${venuesOf(d.ev).length}곳 겹침`);
  if (swimHit.length) facts.push(`수영장 강좌 ${swimHit[0]}~${swimHit[swimHit.length - 1] + 1}시 겹침`);
  const actual = (c && c.past && c.actual) || undefined;
  return (
    <OPage title="날짜 상세" chip={mdw(d.d)} back info={<Info>도착·귀가 = 5호선 올림픽공원역, {p ? p.basis : '자료 없음'}의 가운데값(명/시간). 진한 칸 = 한 시간 500명 이상.<br />수영장 = 그 요일 개설 강좌 정원 합(상한, {V.swimMon.slice(0, 7)}).</Info>}>
      <div className="dayhead card">
        <LvChip lvl={d.lvl} text />
        <b className="num big">{num(actual || d.pred)}<small>명</small></b>
        <span className="muted">{actual ? '실제' : '예상'}</span>
        {f && <RangeBar lo={f.lo} hi={f.hi} pred={f.pred} max={f.hi * 1.1} />}
      </div>
      {facts.length > 0 && <p className="facts">{facts.map((x) => <span key={x} className="pill">{x}</span>)}</p>}
      <Card title="하루 시간대" icon="clock"><DayBand V={V} d={d as FcDay} /></Card>
      <Card title="공연" icon="ticket"><EventRows ev={d.ev} /></Card>
    </OPage>
  );
}
