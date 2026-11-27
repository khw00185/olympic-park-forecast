import { useApp, VPage, SITE } from '../ui/shell';
import { Card, Info, MenuRow, Tag, Ic } from '../ui/kit';
import { num, pct, md, dayOf } from '../logic';

export function More() {
  const { V, date } = useApp();
  const w = V.weather[date];
  return (
    <VPage title="더보기" back date={false}>
      <Card><ul className="menu">
        <MenuRow icon="train" title="역·귀가" to="/return" />
        <MenuRow icon="chat" title="질문하기" to="/ask" />
        <MenuRow icon="target" title="예보가 얼마나 맞나" to="/score" sub={<span className="num">{pct(V.score.d)}%</span>} />
      </ul></Card>
      {w && (
        <Card title="날씨" icon={w.rain >= 1 ? 'rain' : 'sun'} info={<Info>지난 기록(Open-Meteo, 송파)으로 보여 주는 안내용 값입니다. 날씨 예보가 아닙니다.</Info>}>
          <div className="wx num"><b>{Math.round(w.tmax)}°</b><span className="muted">{Math.round(w.tmin)}°</span><span className="rainv"><Ic n="rain" s={18} />{w.rain}mm</span><Tag>안내용</Tag></div>
        </Card>
      )}
      <Card title="준비 중" icon="clock"><ul className="plain">
        <li><Ic n="parking" s={18} />실시간 주차 <Tag>준비 중</Tag></li>
        <li><Ic n="ticket" s={18} />공연 자료 자동 연결 <Tag>준비 중</Tag></li>
      </ul></Card>
      <Card title="공지" icon="bell"><ul className="menu">
        {V.notices.map((n) => <MenuRow key={n.url} icon="link" title={n.title} href={n.url} sub={<span className="num">{md(n.d)}</span>} />)}
      </ul></Card>
      <p className="about muted">{SITE.name} · 공공데이터(서울 열린데이터광장, 공공데이터포털, 한국체육산업개발)로 만든 예보</p>
    </VPage>
  );
}

export function Score() {
  const { V, date } = useApp();
  const S = V.score;
  const rows = [
    { n: SITE.shortName, v: S.d, mae: S.dMae, me: true },
    { n: '공연 정보 없이', v: S.b, mae: S.bMae },
    { n: '지난주 같은 요일', v: S.w, mae: S.wMae },
    { n: '늘 같은 값', v: S.k, mae: S.kMae },
  ];
  const mx = Math.max(...rows.map((r) => r.v));
  const d = dayOf(V, date);
  return (
    <VPage title="얼마나 맞나" back date={false} info={<Info>평균 오차 = 예측이 실제 하루 하차 인원에서 빗나간 정도(낮을수록 좋음). 시험 {S.n}일, 하루 평균 {num(S.mean)}명. 사람 수로는 하루 평균 약 {num(Math.round(S.dMae / 100) * 100)}명 차이.<br />80% 범위 안에 실제가 들어온 날 {S.cov}/{S.covN}일.<br />돔 공연 날은 평균 오차 {pct(S.bycls.dome.d)}%로 가장 어렵습니다.</Info>}>
      <section className="card scorehero">
        <span className="cap"><Ic n="target" s={18} />평균 오차</span>
        <div className="flow num"><span className="from">{pct(S.b)}%</span><Ic n="chev" s={22} /><b>{pct(S.d)}%</b></div>
        <p className="muted">공연 정보를 넣기 전 → 후</p>
      </section>
      <Card title="다른 방법과 비교" icon="result">
        <ul className="hbars">
          {rows.map((r) => (
            <li key={r.n} className={r.me ? 'me' : ''} data-tip={`${r.n} · 평균 오차 ${pct(r.v)}% · 하루 ${num(r.mae)}명`}>
              <span className="nm">{r.n}</span><span className="tr"><i style={{ width: `${(r.v / mx) * 100}%` }} /></span><b className="num">{pct(r.v)}%</b>
            </li>
          ))}
        </ul>
      </Card>
      {d && <p className="muted center num">오늘 예보 범위 {num(d.lo)}~{num(d.hi)}명</p>}
    </VPage>
  );
}
