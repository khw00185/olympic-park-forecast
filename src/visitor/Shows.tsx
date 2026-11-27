import { Link, useParams } from 'react-router-dom';
import { useApp, VPage } from '../ui/shell';
import { Card, EventRows, Info, LvChip, Ic, Tag } from '../ui/kit';
import { RangeBar } from '../ui/charts';
import { LV, num, md, mdw, dayOf, sortEv, shortTitle, venueOf, profileFor, peakRun, domeEv } from '../logic';
import type { Ev } from '../data';

export function Shows() {
  const { V, date, setDate } = useApp();
  const d = dayOf(V, date) || V.forecast[0];
  return (
    <VPage title="공연" back>
      <Card title={mdw(d.d)} icon="ticket" label="그날 공연"><EventRows ev={d.ev} linkTo={(e) => `/shows/${e.seq}`} /></Card>
      <Card title="이번 주" icon="cal" label="이번 주 공연">
        <ul className="weeklist">
          {V.forecast.map((x) => (
            <li key={x.d}>
              <button type="button" className={x.d === d.d ? 'sel' : ''} onClick={() => setDate(x.d)} aria-pressed={x.d === d.d}>
                <span className="dd num">{md(x.d)} <small>{x.wd}</small></span>
                <LvChip lvl={x.lvl} />
                <span className="names">{x.ev.length ? sortEv(x.ev).map((e) => shortTitle(e.title)).filter((v, i, a) => a.indexOf(v) === i).join(' · ') : <span className="muted">공연 없음</span>}</span>
              </button>
            </li>
          ))}
        </ul>
      </Card>
    </VPage>
  );
}

export function ShowDetail() {
  const { seq } = useParams();
  const { V, setDate } = useApp();
  const fc = V.forecast.filter((d) => d.ev.some((e) => e.seq === seq));
  const cal = V.cal.filter((d) => d.ev.some((e) => e.seq === seq) && !fc.find((f) => f.d === d.d));
  const ev: Ev | undefined = fc.concat(cal as never[]).flatMap((d) => d.ev).find((e) => e.seq === seq);
  const post = V.post.find((p) => p.seq === seq);
  const title = ev ? ev.title : post ? post.title : '공연';
  const venue = ev ? venueOf(ev).name : 'KSPO DOME';
  const mx = Math.max(...fc.map((d) => d.hi), ...(post ? post.days.map((x) => Math.max(x.hi, x.a)) : [1]));
  return (
    <VPage title="공연" back date={false}>
      <section className="card showhead">
        <span className={'evi big' + (ev?.v === 'dome' || !ev ? ' dark' : '')}><Ic n={ev ? venueOf(ev).icon : 'dome'} s={28} /></span>
        <div><h2>{shortTitle(title)}</h2><p className="muted">{venue}</p><p className="full">{title}</p></div>
      </section>
      {fc.length > 0 && (
        <Card title="예보" icon="today" info={<Info>올림픽공원역 하루 하차 예상과 80% 범위(막대). 세로 눈금 = 예상. 귀가 시각은 5호선 기준.</Info>}>
          <ul className="showdays">
            {fc.map((d) => {
              const e = d.ev.find((x) => x.seq === seq)!; const p = profileFor(V, d); const r = p && domeEv(d)?.seq === seq ? peakRun(V.hourly.hours, p.ret) : null;
              return (
                <li key={d.d}>
                  <Link to="/hours" onClick={() => setDate(d.d)}>
                    <span className="dd num">{md(d.d)} <small>{d.wd}</small></span>
                    <span className="t num">{e.t}</span>
                    <LvChip lvl={d.lvl} text />
                    {r && <span className="ret num"><Ic n="outgo" s={16} />{r.at}시</span>}
                    <RangeBar lo={d.lo} hi={d.hi} pred={d.pred} max={mx} />
                  </Link>
                </li>
              );
            })}
          </ul>
        </Card>
      )}
      {cal.length > 0 && <Card title="이번 달 다른 날" icon="cal"><ul className="plain num">{cal.map((d) => <li key={d.d}>{mdw(d.d)} · {LV[d.lvl]}</li>)}</ul></Card>}
      {post && (
        <Card title="지난 공연 결과" icon="result" info={<Info>막대 = 실제 하차, 세로 눈금 = 예측, 옅은 띠 = 80% 범위.</Info>}>
          <ul className="showdays">
            {post.days.map((x) => (
              <li key={x.d}><div><span className="dd num">{md(x.d)} <small>{x.wd}</small></span><span className="t num">{x.t}</span><span className="num muted">{num(x.a)}명</span><RangeBar lo={x.lo} hi={x.hi} pred={x.p} actual={x.a} max={mx} /></div></li>
            ))}
          </ul>
        </Card>
      )}
      {!fc.length && !post && <Card><p className="empty muted"><Tag>준비 중</Tag>이 공연 예보</p></Card>}
    </VPage>
  );
}
