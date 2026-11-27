import { useEffect, useState, type FormEvent } from 'react';
import { useApp, OPage } from '../ui/shell';
import { Card, Info, Ic, MenuRow, Tag } from '../ui/kit';
import { RangeBar, LineChart } from '../ui/charts';
import { num, pct, md, wdOf, shortTitle, VENUE } from '../logic';

const CLS: Record<string, string> = { dome: '돔 공연', small: '작은 공연', none: '공연 없음', hb: '핸드볼' };

export function Spikes() {
  const { V } = useApp();
  const rows = [...V.spikes].sort((a, b) => b.d.localeCompare(a.d));
  const mx = Math.max(...rows.map((r) => r.a));
  return (
    <OPage title="급증 감지" chip={`${rows.length}일`} info={<Info>실제 하차가 예측 80% 범위 상한을 넘은 날. 게시 일정 = 공개 공연 목록 기준 그날 분류.<br />막대 = 실제, 세로 눈금 = 예측, 옅은 띠 = 범위.</Info>}>
      <Card>
        <ul className="spk">
          {rows.map((r) => (
            <li key={r.d}>
              <span className="dd num">{md(r.d)} <small>{r.wd}</small></span>
              <span className={'pill ' + (r.c === 'none' ? 'warn' : '')}>{CLS[r.c] || r.c}</span>
              <RangeBar lo={0} hi={r.hi} pred={r.p} actual={r.a} max={mx} />
              <b className="num sx crit">+{num(r.a - r.p)}</b>
            </li>
          ))}
        </ul>
      </Card>
    </OPage>
  );
}

export function Review() {
  const { V } = useApp();
  const mx = Math.max(...V.post.flatMap((p) => p.days.map((d) => Math.max(d.a, d.p))));
  return (
    <OPage title="공연 날 결과" info={<Info>막대 = 실제 하차, 세로 눈금 = 예측. 오른쪽 % = (실제 − 예측) ÷ 예측.<br />5·9·8 = 공연 날 역별 추가 승차(명).</Info>}>
      <div className="grid2">
        {V.post.map((p) => (
          <Card key={p.seq} title={shortTitle(p.title)} icon="dome">
            <ul className="rev">
              {p.days.map((d) => { const e = (d.a - d.p) / d.p; return (
                <li key={d.d} data-tip={`예측 ${num(d.p)} · 실제 ${num(d.a)}명 · 9호선 +${num(d.x9)} · 5호선 +${num(d.x5)} · 8호선 ${num(d.x8)}`}>
                  <span className="dd num">{md(d.d)} <small>{d.wd}</small></span>
                  <span className="t num">{d.t}</span>
                  <RangeBar lo={d.lo} hi={d.hi} pred={d.p} actual={d.a} max={mx} />
                  <b className={'num sx ' + (Math.abs(e) > 0.15 ? 'crit' : '')}>{e > 0 ? '+' : ''}{Math.round(e * 100)}%</b>
                </li>); })}
            </ul>
          </Card>
        ))}
      </div>
    </OPage>
  );
}

export function Vacancy() {
  const { V } = useApp();
  const rows = [...V.demand].sort((a, b) => b.extra - a.extra);
  return (
    <OPage title="빈 날 우선순위" info={<Info>공연이 없는 날에 돔 공연을 유치하면 역 하차가 늘어날 인원(과거 같은 요일구분 돔 공연 날의 평균 증가, {"'같은 달'"}은 같은 달 자료, {"'전체 달'"}은 표본이 적어 모든 달). 표본 = 그 평균에 쓴 날 수.</Info>}>
      <Card>
        <ul className="vac">
          {rows.map((r, i) => (
            <li key={r.d} data-tip={`${r.basis} ${r.n}일 · 평소 ${num(r.none)}명`}>
              <span className="rk num">{i + 1}</span>
              <span className="dd num">{md(r.d)} <small>{r.wd}</small></span>
              <span className="tr"><i style={{ width: `${(r.extra / V.demMax) * 100}%` }} /></span>
              <b className="num">+{num(r.extra)}</b>
              <span className="muted num n">{r.n}일</span>
            </li>
          ))}
        </ul>
      </Card>
    </OPage>
  );
}

interface Own { id: string; d: string; t: string; v: string; title: string; n: string }
const KEY = 'ops-own-events';
const readOwn = (): Own[] => { try { return JSON.parse(localStorage.getItem(KEY) || '[]'); } catch { return []; } };

export function Input() {
  const { V } = useApp();
  const [list, setList] = useState<Own[]>([]);
  const [f, setF] = useState({ d: V.base, t: '18:00', v: 'hall', title: '', n: '' });
  useEffect(() => setList(readOwn()), []);
  const save = (l: Own[]) => { setList(l); try { localStorage.setItem(KEY, JSON.stringify(l)); } catch { /* 저장 불가: 화면에만 */ } };
  const add = (e: FormEvent) => { e.preventDefault(); if (!f.title.trim()) return; save([...list, { ...f, title: f.title.trim(), id: String(Date.now()) }].sort((a, b) => (a.d + a.t).localeCompare(b.d + b.t))); setF({ ...f, title: '', n: '' }); };
  return (
    <OPage title="일정 입력" info={<Info>공개 목록에 없는 대관·체육 행사를 적어 둡니다. 이 기기 브라우저에만 저장되고 예보 계산에는 아직 쓰지 않습니다.</Info>}>
      <div className="grid2">
        <Card title="새 일정" icon="pen">
          <form className="form" onSubmit={add}>
            <label>날짜<input type="date" value={f.d} onChange={(e) => setF({ ...f, d: e.target.value })} required /></label>
            <label>시작<input type="time" value={f.t} onChange={(e) => setF({ ...f, t: e.target.value })} required /></label>
            <label>장소<select value={f.v} onChange={(e) => setF({ ...f, v: e.target.value })}>{Object.entries(VENUE).map(([k, x]) => <option key={k} value={k}>{x.name}</option>)}</select></label>
            <label>행사명<input value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} maxLength={60} required /></label>
            <label>예상 인원<input inputMode="numeric" pattern="[0-9]*" value={f.n} onChange={(e) => setF({ ...f, n: e.target.value.replace(/\D/g, '') })} placeholder="명" /></label>
            <button className="btn pri">추가</button>
          </form>
        </Card>
        <Card title={`넣은 일정 ${list.length}`} icon="cal" info={<Tag>이 기기에만 저장</Tag>}>
          {list.length ? (
            <ul className="own">{list.map((o) => (
              <li key={o.id}><span className="dd num">{md(o.d)} <small>{wdOf(o.d)}</small></span><b className="num">{o.t}</b><span className="nm">{o.title}</span><span className="muted">{VENUE[o.v]?.name}{o.n && ` · ${num(+o.n)}명`}</span>
                <button type="button" className="x" aria-label="지우기" onClick={() => save(list.filter((x) => x.id !== o.id))}>×</button></li>
            ))}</ul>
          ) : <p className="empty muted">아직 없음</p>}
        </Card>
      </div>
    </OPage>
  );
}

export function OScore() {
  const { V } = useApp();
  const S = V.score;
  const recent = V.daily.filter((d) => d.d <= V.cut).slice(-45);
  const groups = [['dome', '돔 공연 날'], ['small', '작은 공연 날'], ['none', '공연 없는 날']] as const;
  const mx = Math.max(...groups.map(([k]) => Math.max(S.bycls[k].d, S.bycls[k].w)));
  const covP = S.cov / S.covN;
  return (
    <OPage title="예측 오차" info={<Info>평균 오차 = 예측이 실제 하루 하차에서 빗나간 비율의 평균(낮을수록 좋음). 시험 {S.n}일. 사람 수 평균 오차 하루 {num(S.dMae)}명.<br />비교: 공연 정보 없이 {pct(S.b)}%, 지난주 같은 요일 {pct(S.w)}%, 늘 같은 값 {pct(S.k)}%.</Info>}>
      <div className="tiles">
        <div className="card tile"><span className="cap"><Ic n="target" s={16} />평균 오차</span><b className="num">{pct(S.d)}<small>%</small></b><span className="sub num">하루 {num(S.dMae)}명</span></div>
        <div className="card tile"><span className="cap"><Ic n="result" s={16} />공연 정보 없이</span><b className="num muted">{pct(S.b)}<small>%</small></b><span className="sub num">하루 {num(S.bMae)}명</span></div>
        <div className="card tile ringt"><span className="cap">80% 범위 안</span><span className="rrow"><b className="num">{S.cov}<small>/{S.covN}일</small></b>
          <svg className="ring" viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="18" className="rb" /><circle cx="22" cy="22" r="18" className="rf" strokeDasharray={`${covP * 113.1} 113.1`} /></svg></span></div>
        <div className="card tile"><span className="cap"><Ic n="dome" s={16} />돔 공연 날 범위 안</span><b className="num">{S.domeCov}<small>/{S.domeCovN}일</small></b></div>
      </div>
      <div className="grid2">
        <Card title={`최근 ${recent.length}일`} icon="result" info={<Info>실선 = 실제, 점선 = 예측(올림픽공원역 하루 하차).</Info>}><LineChart rows={recent} /></Card>
        <Card title="어떤 날이 어렵나" icon="target">
          <ul className="hbars dual">
            {groups.map(([k, n]) => (
              <li key={k} data-tip={`${n} ${S.bycls[k].n}일 · 우리 ${pct(S.bycls[k].d)}% · 지난주 같은 요일 ${pct(S.bycls[k].w)}%`}>
                <span className="nm">{n}</span>
                <span className="tr"><i style={{ width: `${(S.bycls[k].d / mx) * 100}%` }} /><i className="w" style={{ width: `${(S.bycls[k].w / mx) * 100}%` }} /></span>
                <b className="num">{pct(S.bycls[k].d)}%</b>
              </li>
            ))}
          </ul>
          <p className="legend"><span className="lg bar" style={{ background: "var(--blue)" }} />우리 예보<span className="lg bar grey" />지난주 같은 요일</p>
        </Card>
      </div>
    </OPage>
  );
}

export function OMenu() {
  return (
    <OPage title="더보기">
      <Card><ul className="menu">
        <MenuRow icon="target" title="예측 오차" to="/score" />
        <MenuRow icon="spike" title="급증 감지" to="/spikes" />
        <MenuRow icon="star" title="빈 날 우선순위" to="/vacancy" />
        <MenuRow icon="pen" title="일정 입력" to="/input" />
      </ul></Card>
    </OPage>
  );
}
