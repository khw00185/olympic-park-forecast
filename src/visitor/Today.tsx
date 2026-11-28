import { Link } from 'react-router-dom';
import { useApp, VPage } from '../ui/shell';
import { Card, Info, Meter, WeekStrip, EventRows, Ic, Tag } from '../ui/kit';
import { DayLanes, StationMap } from '../ui/charts';
import { LV, lvClass, num, pct, usualName, profileFor, peakRun, runLabel, todayLine, dayOf, domeEv } from '../logic';

function Persons({ ratio }: { ratio: number }) {
  const base = 10, today = Math.max(1, Math.min(25, Math.round(ratio * 10)));
  const extra = Math.max(0, today - base);
  const P = ({ dim }: { dim?: boolean }) => <svg className={dim ? 'base' : 'ext'} viewBox="0 0 16 22" aria-hidden="true"><circle cx="8" cy="4.6" r="3.6" /><path d="M1.2 21.5v-4a6.8 6.8 0 0 1 13.6 0v4z" /></svg>;
  return (
    <div className="iso" role="img" aria-label={`평소 ${base}명일 때 오늘 ${today}명`}>
      <div className="iso-base">{Array.from({ length: base }, (_, i) => <P key={i} dim />)}</div>
      {extra > 0 && <div className="iso-ext" style={{ ['--x' as string]: extra, flex: `${extra} 1 0` }}>{Array.from({ length: extra }, (_, i) => <P key={i} />)}</div>}
    </div>
  );
}

export default function Today() {
  const { V, date, setDate } = useApp();
  const d = dayOf(V, date) || V.forecast[0];
  const p = profileFor(V, d);
  const H = V.hourly.hours;
  const ar = p ? peakRun(H, p.arr) : null, rr = p ? peakRun(H, p.ret) : null;
  const dome = !!domeEv(d);
  const S = V.score;
  const park = Math.max(...Object.values(V.park.maxEv));
  const parkWhen = (() => { const k = Object.keys(V.park.maxEv).sort()[0] || ''; return k ? `${+k.slice(0, 4)}년 ${+k.slice(5, 7)}월` : ''; })();
  const info = (
    <Info>
      <b>{LV[d.lvl]}</b> = 올림픽공원역 하루 하차 예상 {num(d.pred)}명 (80% 범위 {num(d.lo)}~{num(d.hi)}명)<br />
      {d.ratio}배 = 예상 ÷ 기준 {num(d.usual)}명. 기준 = 2024~25년 같은 달 {usualName(d.dt)}(공연·행사 없는 날) 하차 가운데값에 최근 8주 보정<br />
      예보 평균 오차 {pct(S.d)}% (지난 {S.n}일)<br />
      {p && <>시간대 = {p.basis}의 가운데값(5호선 올림픽공원역){!p.exact && ` · 오늘 시작 ${p.start}시와 가장 가까운 자료`}<br /></>}
      주차 = 실시간 자료 연결 전(참고: {parkWhen} 행사 날 최대 {num(park)}대, 예보 아님)
    </Info>
  );
  return (
    <VPage info={info} wide>
      <div className="today">
        <section className={'hero ' + lvClass(d.lvl)} aria-label={`오늘 혼잡: ${LV[d.lvl]}`}>
          <div className="r1"><Meter lvl={d.lvl} h={40} className="big" /><span className="lv">{LV[d.lvl]}</span></div>
          <Persons ratio={d.ratio} />
          <div className="isolab"><span>{usualName(d.dt)} 대비</span><b className="num">{d.ratio}배</b></div>
          <p className="say">{todayLine(V, d)}</p>
        </section>

        {p ? (
          <Card className="a-lanes" to="/hours" title="시간대" icon="clock" label="도착·귀가 시간대">
            <DayLanes hours={H} arr={p.arr} ret={p.ret} ev={d.ev} arrLabel={runLabel(ar)} retLabel={rr ? `${rr.at}시` : ''} />
          </Card>
        ) : (
          <Card className="a-lanes" title="시간대" icon="clock"><p className="empty muted"><Tag>준비 중</Tag>평일 시간대 자료</p></Card>
        )}

        <div className="two">
          <Card className="a-stn" to="/return" title="지하철" icon="train"><StationMap V={V} dome={dome} /></Card>
          <Card className="a-park" title="주차" icon="parking" info={<Info label="주차 자세히">실시간 주차 자료 연결 뒤 켭니다.<br />참고: {parkWhen} 행사 날 동시 주차 최대 {num(park)}대, 다른 날 최대 {num(V.park.maxOther)}대 — <b>참고, 예보 아님</b></Info>}>
            <div className="pk off"><div className="pkbar"><i /></div><Tag>준비 중</Tag></div>
          </Card>
        </div>

        <Card className="a-week" label="이번 주"><WeekStrip days={V.forecast} sel={d.d} onPick={setDate} /></Card>

        <Card className="a-evs" to="/shows" title="공연" icon="ticket"><EventRows ev={d.ev} linkTo={(e) => `/shows/${e.seq}`} /></Card>

        <nav className="quick a-quick" aria-label="바로가기">
          <Link to="/ask"><Ic n="chat" s={20} />질문하기</Link>
          <Link to="/score"><Ic n="target" s={20} />얼마나 맞나</Link>
        </nav>
      </div>
    </VPage>
  );
}
