import { useApp, VPage } from '../ui/shell';
import { Card, Info, Ic, Tag } from '../ui/kit';
import { HourBars } from '../ui/charts';
import { num, profileFor, peakRun, runLabel, dayOf, domeEv, venueOf, RUSH } from '../logic';

export default function Hours() {
  const { V, date } = useApp();
  const d = dayOf(V, date) || V.forecast[0];
  const p = profileFor(V, d);
  const H = V.hourly.hours;
  if (!p) return <VPage title="시간대" back><Card><p className="empty muted"><Tag>준비 중</Tag>평일 시간대 자료</p></Card></VPage>;
  const ar = peakRun(H, p.arr), rr = peakRun(H, p.ret);
  const dome = domeEv(d);
  const g = V.hourly.grp.off;
  const ri = rr ? H.indexOf(rr.at) : -1;
  const opAt = ri >= 0 ? p.ret[ri] : 0, mcAt = ri >= 0 && p.mcRet ? p.mcRet[ri] : 0;
  const late = V.hourly.late;
  const info = (
    <Info>
      단위: 한 시간에 역에서 내리거나(도착) 타는(귀가) 사람 수, <b>5호선 올림픽공원역 기준</b>(9호선 시간대 자료 없음).<br />
      막대 = {p.basis}의 가운데값(2025년){!p.exact && ` · 오늘 시작 ${p.start}시와 가장 가까운 자료`}.<br />
      {p.usualArr && <>점선 = 돔 공연 없는 주말 {g.nNone}일{g.years ? `(${g.years})` : ''}. 막대와 기준 해가 다릅니다.<br /></>}
      진한 막대 = 한 시간 {RUSH}명 이상.<br />
      {p.peakLo !== undefined && rr && <>귀가 {rr.at}시 승차는 날마다 차이가 큽니다(80% 범위 {num(p.peakLo)}~{num(p.peakHi!)}명). 도착이 낮 행사와 겹치면 더 이를 수 있습니다.</>}
    </Info>
  );
  return (
    <VPage title="시간대" back info={info}>
      <div className="grid2">
        <Card className="hcard" label="도착 시간대">
          <div className="hhead"><span className="cap"><Ic n="in" s={18} />도착</span><b className="big num blue">{ar ? runLabel(ar) : '고름'}</b></div>
          <HourBars hours={H} vals={p.arr} usual={p.usualArr} label tip={(h, v, u) => `도착 ${h}시 · ${num(v)}명${u !== undefined ? ` (평소 ${num(u)}명)` : ''}`} />
        </Card>
        <Card className="hcard" label="귀가 시간대">
          <div className="hhead"><span className="cap"><Ic n="outgo" s={18} />귀가</span><b className="big num blue">{rr ? `${rr.at}시` : '고름'}</b></div>
          <HourBars hours={H} vals={p.ret} usual={p.usualRet} label h={170}
            pin={dome && p.start !== null ? { hour: p.start, icon: venueOf(dome).icon } : null}
            arrow={dome && p.start !== null && rr ? { from: p.start, to: rr.at } : null}
            tip={(h, v, u) => `귀가 ${h}시 · ${num(v)}명${u !== undefined ? ` (평소 ${num(u)}명)` : ''}`} />
        </Card>
      </div>
      <p className="legend"><span className="lg bar" />{p.usualArr ? '돔 공연 날' : '그날'}{p.usualArr && <><span className="lg dash" />돔 공연 없는 주말</>}<span className="muted">명/시간</span></p>
      {rr && p.mcRet && (
        <Card title={`${rr.at}시 승차`} icon="train" label="역별 승차 비교">
          <div className="circles">
            {[{ n: '올림픽공원', v: opAt }, { n: '몽촌토성', v: mcAt }].map((s) => {
              const mx = Math.max(opAt, mcAt); const r = 26 + 54 * Math.sqrt(s.v / mx); const busy = s.v === mx && opAt !== mcAt;
              return (
                <div key={s.n} className="cc" data-tip={`${s.n} ${rr.at}시 승차 ${num(s.v)}명`}>
                  <span className={'disc ' + (busy ? 'crit' : 'good')} style={{ width: r * 2, height: r * 2 }}><Ic n={busy ? 'crowd' : 'check'} s={busy ? 32 : 26} /></span>
                  <b className="num">{num(s.v)}명</b><span>{s.n}</span>
                </div>
              );
            })}
          </div>
          {late && dome && <p className="foot muted num" data-tip="21~23시 두 시간 합계, 돔 공연 주말 vs 없는 주말">21~23시 · 올림픽공원 {num(late.op.base)}→{num(late.op.dome)}명 · 몽촌토성 {num(late.mc.base)}→{num(late.mc.dome)}명</p>}
        </Card>
      )}
    </VPage>
  );
}
