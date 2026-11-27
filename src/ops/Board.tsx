import { Link } from 'react-router-dom';
import { useApp, OPage } from '../ui/shell';
import { Card, Info, Ic, Meter, LvChip } from '../ui/kit';
import { LV, lvClass, num, pct, md, chun, VENUE, venuesOf, overlaps, sortEv, shortTitle, alertsFor, wdOf } from '../logic';

export default function Board() {
  const { V } = useApp();
  const F = V.forecast;
  const crit = F.filter((d) => d.lvl === 2);
  const ov = F.filter((d) => overlaps(d.ev));
  const top = F.reduce((a, b) => (b.pred > a.pred ? b : a));
  const vs = Object.keys(VENUE).filter((v) => F.some((d) => d.ev.some((e) => e.v === v))).sort((a, b) => VENUE[a].order - VENUE[b].order);
  const pmax = Math.max(...F.map((d) => d.pred));
  const alerts = alertsFor(V);
  const S = V.score;
  return (
    <OPage title="알림판" chip={`${md(F[0].d)} – ${md(F[F.length - 1].d)}`} info={<Info>예보 {F.length}일. 단계는 올림픽공원역 하루 하차 예상으로 정합니다.<br />겹침 = 같은 날 2곳 이상에서 공연·행사.<br />급증 = 예측 80% 범위 상한을 넘은 날(최근 2주).</Info>}>
      <div className="tiles">
        <Link className="card tile" to="/calendar">
          <span className="cap"><Meter lvl={2} h={14} />매우 붐빔</span>
          <b className="num">{crit.length}<small>일</small></b>
          <span className="mini">{F.map((d) => <i key={d.d} className={lvClass(d.lvl)} style={{ height: `${30 + 70 * (d.pred / pmax)}%` }} data-tip={`${md(d.d)} ${d.wd} ${LV[d.lvl]}`} />)}</span>
        </Link>
        <div className="card tile">
          <span className="cap"><Ic n="alert" s={16} />겹침</span>
          <b className="num">{ov.length}<small>일</small></b>
          <span className="vicons">{Array.from(new Set(ov.flatMap((d) => venuesOf(d.ev)))).map((v) => <span key={v} className="evi dark sm" data-tip={VENUE[v].name}><Ic n={VENUE[v].icon} s={16} /></span>)}</span>
        </div>
        <div className="card tile">
          <span className="cap"><Ic n="crowd" s={16} />최대 <span className="num">{md(top.d)} {top.wd}</span></span>
          <b className="num">{num(top.pred)}<small>명</small></b>
        </div>
        <Link className="card tile" to="/score">
          <span className="cap"><Ic n="target" s={16} />평균 오차</span>
          <b className="num">{pct(S.d)}<small>%</small></b>
          <span className="sub num">하루 약 {num(Math.round(S.dMae / 100) * 100)}명</span>
        </Link>
      </div>

      <div className="boardgrid">
        <Card className="sched" label="공연장 × 날짜">
          <div className="scrollx">
            <div className="sg" style={{ gridTemplateColumns: `112px repeat(${F.length}, minmax(64px,1fr))` }}>
              <span />
              {F.map((d) => (
                <Link key={d.d} to={`/day/${d.d}`} className={'sh ' + lvClass(d.lvl)}>
                  <span className="num">{d.wd} {+d.d.slice(8)}</span><Meter lvl={d.lvl} h={13} />
                  {overlaps(d.ev) && <span className="w" data-tip={`${venuesOf(d.ev).length}곳 겹침`}><Ic n="alert" s={13} />{venuesOf(d.ev).length}</span>}
                </Link>
              ))}
              {vs.map((v) => (
                <div key={v} className="row" style={{ display: 'contents' }}>
                  <span className="vh"><Ic n={VENUE[v].icon} s={18} />{VENUE[v].name}</span>
                  {F.map((d) => {
                    const es = sortEv(d.ev.filter((e) => e.v === v)); const o = overlaps(d.ev);
                    return <span key={d.d} className={'cell' + (es.length ? (v === 'dome' ? ' dome' : ' ev') : '') + (o && es.length ? ' ov' : '')}>{es.slice(0, 1).map((e) => <span key={e.seq} title={e.title}><b className="num">{e.t}</b><small>{shortTitle(e.title)}</small></span>)}</span>;
                  })}
                </div>
              ))}
              <span className="vh"><Ic n="crowd" s={18} />예상 인원</span>
              {F.map((d) => <span key={d.d} className="pcell" data-tip={`${num(d.pred)}명 (${num(d.lo)}~${num(d.hi)})`}><i className={lvClass(d.lvl)} style={{ height: `${8 + 22 * (d.pred / pmax)}px` }} /><b className="num">{chun(d.pred)}<small>천</small></b></span>)}
            </div>
          </div>
        </Card>
        <Card className="alerts" title={`알림 ${alerts.length}`} icon="alert">
          <ul className="alist">
            {alerts.map((a) => (
              <li key={a.d + a.kind}>
                <Link to={a.to}>
                  <span className={'ab ' + (a.kind === 'spike' ? 'warn' : lvClass(a.lvl))}><Ic n={a.kind === 'spike' ? 'spike' : 'alert'} s={20} /></span>
                  <span className="at"><b className="num">{md(a.d)} {wdOf(a.d)}</b><span className="aic">{a.icons.map((ic, i) => <Ic key={i} n={ic} s={16} />)}{a.kind === 'spike' && <span className="num">{a.tags[0]}</span>}</span></span>
                  <span className="atags">{a.kind !== 'spike' ? a.tags.map((t) => <span key={t} className="pill">{t}</span>) : <span className="pill">예측 초과</span>}</span>
                </Link>
              </li>
            ))}
          </ul>
        </Card>
      </div>
      <p className="legend"><LvChip lvl={0} />{LV[0]}<LvChip lvl={1} />{LV[1]}<LvChip lvl={2} />{LV[2]}</p>
    </OPage>
  );
}
