import { useApp, VPage } from '../ui/shell';
import { Card, Info, LineBadge, Ic } from '../ui/kit';
import { StationMap } from '../ui/charts';
import { num, dayOf, domeEv, profileFor, peakRun } from '../logic';

export default function Return() {
  const { V, date } = useApp();
  const d = dayOf(V, date) || V.forecast[0];
  const dome = !!domeEv(d);
  const p = profileFor(V, d);
  const rr = p && dome ? peakRun(V.hourly.hours, p.ret) : null;
  const s = V.stx;
  const rows = [
    { name: '올림픽공원', lines: ['5', '9'], extra: s.l5.extra + s.l9.extra, tip: `5호선 ${num(s.l5.extra)} · 9호선 ${num(s.l9.extra)}` },
    { name: '몽촌토성', lines: ['8'], extra: s.l8.extra, tip: '' },
    { name: '한성백제', lines: ['9'], extra: s.hs.extra, tip: '' },
  ];
  const mx = Math.max(...rows.map((r) => Math.abs(r.extra)));
  const late = V.hourly.late;
  return (
    <VPage title="역·귀가" back info={<Info>돔 공연 날 역별 승차가 평소보다 얼마나 늘었나(명, 2024~2025 돔 공연 날 평균). 초록 체크 = 줄거나 그대로, 빨강 = 늘어남.<br />귀가 몰리는 시각은 <b>5호선 기준</b>(9호선 시간대 자료 없음){p?.peakLo !== undefined && <>, 그 시각 승차 80% 범위 {num(p.peakLo)}~{num(p.peakHi!)}명</>}.</Info>}>
      <div className="grid2">
        <Card label="역 약도"><StationMap V={V} dome={dome} big /></Card>
        <div className="stack">
          {rr && (
            <Card className="retcard" label="귀가 몰리는 시각">
              <div className="hhead"><span className="cap"><Ic n="outgo" s={18} />귀가 몰림</span><b className="big num blue">{rr.at}시</b></div>
              <p className="muted num">5호선 올림픽공원역 {num(rr.max)}명/시간</p>
            </Card>
          )}
          <Card title={dome ? '공연 날 승차 변화' : '역'} icon="train">
            <ul className="stlist">
              {rows.map((r) => (
                <li key={r.name} data-tip={r.tip || undefined}>
                  <span className="lns">{r.lines.map((l) => <LineBadge key={l} l={l} />)}</span>
                  <b>{r.name}</b>
                  {dome ? (<><span className="sbar"><i className={r.extra > 0 ? 'crit' : 'good'} style={{ width: `${(Math.abs(r.extra) / mx) * 100}%` }} /></span>
                    <span className={'num sx ' + (r.extra > 0 ? 'crit' : 'good')}>{r.extra > 0 ? '+' : ''}{num(r.extra)}</span></>) : <Ic n="check" s={20} className="okc" />}
                </li>
              ))}
            </ul>
          </Card>
          {dome && late && (
            <Card title="21~23시 승차" icon="clock" info={<Info>21~23시 두 시간 합계. 돔 공연 주말 대 돔 공연 없는 주말 가운데값.</Info>}>
              <ul className="stlist">
                {[{ n: '올림픽공원', a: late.op.base, b: late.op.dome }, { n: '몽촌토성', a: late.mc.base, b: late.mc.dome }].map((x) => (
                  <li key={x.n}><b>{x.n}</b><span className="num muted">{num(x.a)}</span><Ic n="chev" s={14} /><span className="num sx">{num(x.b)}명</span></li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </VPage>
  );
}
