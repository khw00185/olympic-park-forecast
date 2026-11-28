import { useState } from 'react';
import { Shell, useDay, useV5, Place, Svg } from './shell';
import { nextMonth, won, type Course } from './calc';

const IC = { pool: 'M3 16c2 0 2-1.5 4.5-1.5S9.5 16 12 16s2.5-1.5 4.5-1.5S19 16 21 16 M3 20c2 0 2-1.5 4.5-1.5S9.5 20 12 20s2.5-1.5 4.5-1.5S19 20 21 20 M8 13V5a2 2 0 0 1 4 0 M16 13V5a2 2 0 0 0-4 0', cls: 'M13 4a2 2 0 1 0 0 .1 M8 21l3-6 3 2v4 M11 15l-1-5 5-2 3 3 M10 10l-4 2' };
const weekend = (w: string) => /(^|,)\s*(토|일)\s*(,|$)/.test(w);
const hr = (t: string) => t.slice(0, 2);

function groups(rows: Course[], by: (c: Course) => string) {
  const m = new Map<string, Course[]>();
  rows.forEach((c) => { const k = by(c); if (!m.has(k)) m.set(k, []); m.get(k)!.push(c); });
  return [...m.entries()].sort((a, b) => b[1].length - a[1].length);
}

function Group({ name, rows, ic, link }: { name: string; rows: Course[]; ic: 'pool' | 'cls'; link?: string }) {
  const ts = rows.map((c) => c.t).filter(Boolean).sort(); const ps = rows.map((c) => c.won).filter((x) => x > 0);
  return (
    <details className="x-grp">
      <summary className="x-row">
        <div className={'x-ic ' + ic}><Svg d={IC[ic]} /></div>
        <div className="t"><b>{name}</b><span>{rows.length}개 반{ts.length ? ` · ${hr(ts[0])}~${hr(ts[ts.length - 1])}시 시작` : ''}{ps.length ? ` · 월 ${won(Math.min(...ps))}부터` : ''}</span></div>
        <div className="r"><span className="x-lk">보기 ›</span></div>
      </summary>
      <div className="x-cl">
        {[...rows].sort((a, b) => a.t.localeCompare(b.t)).map((c, i) => (
          <div key={i}><span className="n">{c.n}<span>{c.t} · {c.w}{c.who ? ` · ${c.who}` : ''} · 정원 {c.cap}</span></span><span className="p">{c.won ? won(c.won) : ''}</span></div>
        ))}
        {link && <div><a className="x-lk" href={link} target="_blank" rel="noopener noreferrer">신청 사이트 ›</a></div>}
      </div>
    </details>
  );
}

/** 4. 다음 달 등록: 월 단위로 등록하는 강좌(그날 바로 하는 일이 아니라 '오늘'에서 뺌) */
export default function Courses() {
  const X = useV5(); const d = useDay(); const nm = nextMonth(d.d);
  const [wk, setWk] = useState(false);
  const pool = (X.courses.pool.months[nm] || []).filter((c) => !wk || weekend(c.w));
  const center = X.courses.center.rows.filter((c) => c.k && (!wk || weekend(c.w)));
  const cm = X.courses.center.month;
  return (
    <Shell title="다음 달 등록" foot={<>수영장: {X.courses.pool.src}, {+nm.slice(5)}월 시작 반. 스포츠센터: {X.courses.center.src}, {+cm.slice(0, 4)}년 {+cm.slice(5)}월 공개 목록 중 종료일 없이 계속 운영하는 반(그 뒤 파일에 전체 목록이 다시 올라오지 않음). 괄호 요일 (토)는 원본 표기 그대로.{X.annual && <> 월회원: {X.annual.doc} {X.annual.members.page}.</>}</>}>
      <div className="x-top"><Place>올림픽공원 안 체육시설</Place><h1 className="x-h1">{+nm.slice(5)}월에 등록할 강좌</h1></div>
      <div className="x-chips">
        <button type="button" className={'x-chip' + (!wk ? ' on' : '')} onClick={() => setWk(false)}>전체</button>
        <button type="button" className={'x-chip' + (wk ? ' on' : '')} onClick={() => setWk(true)}>토·일에 하는 반</button>
      </div>
      <div className="x-list">
        {pool.length > 0 && <>
          <div className="x-sec">올림픽수영장 · {+nm.slice(5)}월 시작{X.annual?.members.byFacility['수영장'] && <span style={{ fontWeight: 600 }}> · {X.annual.year}년 {+nm.slice(5)}월 월회원 {X.annual.members.byFacility['수영장'][+nm.slice(5) - 1].toLocaleString('ko-KR')}명</span>}</div>
          {groups(pool, (c) => `${c.k}${c.who ? ' · ' + c.who : ''}`).map(([k, rs]) => <Group key={k} name={k} rows={rs} ic="pool" link={X.courses.pool.link} />)}
        </>}
        {center.length > 0 && <>
          <div className="x-sec">올림픽스포츠센터 · 매달 이어지는 반</div>
          {groups(center, (c) => c.k).map(([k, rs]) => <Group key={k} name={k} rows={rs} ic="cls" />)}
        </>}
        {!pool.length && !center.length && <div className="x-empty" style={{ margin: '8px 0' }}><b>조건에 맞는 강좌가 없어요</b></div>}
      </div>
    </Shell>
  );
}
