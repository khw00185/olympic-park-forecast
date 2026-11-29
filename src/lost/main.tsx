import { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/ui.css';
import './lost.css';
import { IconOut, Top, dayLabel, shortDay, useHash, useJson } from '../shared/ui';

type Item = { id: string; d: string; item: string; qty: number; place: string; desc: string; note: string; cat: string; center: string; back: number; police: string; pon?: string; post: string };
type CenterInfo = { name: string; phone: string; phones: string };
type Data = { built: string; centers: Record<string, CenterInfo>; cats: { id: string; name: string }[]; items: Item[]; transfers: { frm: string; to: string; on: string; police: string }[]; posts: number; source: { board: string; openapi: string } };

const LOST112 = 'https://www.lost112.go.kr';
const HOURS = '09:00~19:00 (12~13시 쉬는 시간)';
const PERIODS = [{ v: 7, label: '1주' }, { v: 30, label: '1개월' }, { v: 90, label: '3개월' }, { v: 0, label: '전체' }];

function todayKST() {
  const t = new Date(Date.now() + 9 * 3600e3);
  return t.toISOString().slice(0, 10);
}
const daysAgo = (iso: string, today: string) => Math.round((Date.parse(today) - Date.parse(iso)) / 86400e3);

type St = 'keep' | 'maybe' | 'police' | 'back';
function status(it: Item, today: string): St {
  if (it.back) return 'back';
  if (it.police) return 'police';
  return daysAgo(it.d, today) > 30 ? 'maybe' : 'keep';
}
const ST_LABEL: Record<St, string> = { keep: '보관 중', maybe: '경찰서로 갔을 수 있음', police: '경찰서로 넘어감', back: '주인 찾음' };

function Detail({ d, it, onBack, today }: { d: Data; it: Item; onBack: () => void; today: string }) {
  const st = status(it, today);
  const c = d.centers[it.center];
  const post = `${d.source.board}&act=view&list_no=${it.post}`;
  return (
    <div className="page detail">
      <Top title="습득물" back={onBack} />
      <section className="lhead">
        <span className={`st ${st}`}>{ST_LABEL[st]}</span>
        <h2>{it.item}{it.qty > 1 && <small> {it.qty}개</small>}</h2>
        <dl>
          <div><dt>주운 날</dt><dd className="num">{dayLabel(it.d)}</dd></div>
          <div><dt>주운 곳</dt><dd>{it.place || '-'}</dd></div>
          {it.desc && <div><dt>확인 방법</dt><dd>{it.desc}</dd></div>}
          {c && <div><dt>보관</dt><dd>{c.name}</dd></div>}
        </dl>
      </section>
      <section className="sec lact">
        {st === 'keep' && c && (
          <>
            <a className="btn primary" href={`tel:${c.phone}`}>{c.name} 전화 <span className="num">{c.phones}</span></a>
            <p className="fine">{HOURS}. 주운 날부터 1개월 보관한 뒤 경찰서로 넘겨요.</p>
          </>
        )}
        {st === 'police' && (
          <>
            <div className="note">{it.pon ? `${shortDay(it.pon)}에 ` : ''}{it.police}로 넘어갔어요.</div>
            <a className="btn primary" href={LOST112} target="_blank" rel="noopener">경찰청 LOST112에서 찾기 <IconOut /></a>
          </>
        )}
        {st === 'maybe' && c && (
          <>
            <div className="note">주운 지 1개월이 지나 경찰서로 넘어갔을 수 있어요.</div>
            <a className="btn primary" href={LOST112} target="_blank" rel="noopener">경찰청 LOST112에서 찾기 <IconOut /></a>
            <a className="btn ghost" href={`tel:${c.phone}`}>{c.name}에 물어보기</a>
          </>
        )}
        {st === 'back' && <div className="note">이미 주인에게 돌아간 물건이에요.</div>}
        <a className="srclink" href={post} target="_blank" rel="noopener">공사 유실물센터 원래 글 보기 <IconOut size={13} /></a>
      </section>
    </div>
  );
}

function App() {
  const { data: d, error } = useJson<Data>('../data/lost.json');
  const [hash, go] = useHash();
  const [q, setQ] = useState('');
  const [cat, setCat] = useState('');
  const [period, setPeriod] = useState(90);
  const [hideBack, setHideBack] = useState(true);
  const today = todayKST();

  const list = useMemo(() => {
    if (!d) return [];
    const words = q.trim().split(/\s+/).filter(Boolean);
    return d.items.filter((it) =>
      (!cat || it.cat === cat) &&
      (!period || daysAgo(it.d, today) <= period) &&
      (!hideBack || !it.back) &&
      words.every((w) => (it.item + ' ' + it.place + ' ' + it.desc).includes(w)));
  }, [d, q, cat, period, hideBack, today]);

  if (error) return <div className="page"><Top title="분실물 찾기" /><div className="empty"><b>자료를 불러오지 못했어요</b>잠시 뒤 다시 열어 주세요.</div></div>;
  if (!d) return <div className="page"><Top title="분실물 찾기" /></div>;
  if (hash.startsWith('i=')) {
    const it = d.items.find((x) => `i=${x.id}` === hash);
    if (it) return <Detail d={d} it={it} today={today} onBack={() => history.back()} />;
  }

  const keep = d.items.filter((it) => status(it, today) === 'keep').length;
  const groups: [string, Item[]][] = [];
  list.forEach((it) => {
    const g = groups[groups.length - 1];
    if (g && g[0] === it.d) g[1].push(it); else groups.push([it.d, [it]]);
  });
  const backN = d.items.filter((it) => it.back).length;

  return (
    <div className="page">
      <Top title="분실물 찾기" />
      <div className="search sec">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><circle cx="11" cy="11" r="7" /><path d="M20 20l-3.5-3.5" /></svg>
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="물건이나 장소 (예: 지갑, 평화의문)" aria-label="물건이나 장소 검색" />
      </div>
      <div className="chips cats">
        <button className="chip" aria-pressed={!cat} onClick={() => setCat('')}>전체</button>
        {d.cats.filter((c) => d.items.some((it) => it.cat === c.id)).map((c) => (
          <button key={c.id} className="chip" aria-pressed={cat === c.id} onClick={() => setCat(cat === c.id ? '' : c.id)}>{c.name}</button>
        ))}
      </div>
      <div className="sec prow">
        <div className="seg2">
          {PERIODS.map((p) => <button key={p.v} aria-pressed={period === p.v} onClick={() => setPeriod(p.v)}>{p.label}</button>)}
        </div>
      </div>
      <div className="sec lsum">
        <div className="count"><b className="num">{list.length}</b>개</div>
        <span className="keepn">지금 보관 중 <b className="num">{keep}</b></span>
      </div>

      <div className="llist">
        {groups.map(([day, items]) => (
          <section key={day}>
            <h3 className="num">{dayLabel(day)}</h3>
            {items.map((it) => {
              const st = status(it, today);
              return (
                <button key={it.id} className="lrow" onClick={() => go(`i=${it.id}`)}>
                  <span className="lname">{it.item}{it.qty > 1 && <small> ×{it.qty}</small>}</span>
                  <span className="lplace">{it.place}</span>
                  <span className={`st ${st}`}>{ST_LABEL[st]}</span>
                </button>
              );
            })}
          </section>
        ))}
        {list.length === 0 && <div className="empty"><b>찾는 물건이 목록에 없어요</b>안내센터에 직접 물어보거나 LOST112에서 찾아보세요.</div>}
      </div>
      {backN > 0 && <div className="sec"><button className="linkbtn" onClick={() => setHideBack(!hideBack)}>{hideBack ? `주인 찾은 물건 ${backN}개도 보기` : '주인 찾은 물건 숨기기'}</button></div>}

      <section className="sec ask">
        <h4>목록에 없다면</h4>
        {Object.values(d.centers).map((c) => (
          <a key={c.name} className="callrow" href={`tel:${c.phone}`}><span>{c.name}</span><b className="num">{c.phones}</b></a>
        ))}
        <a className="callrow" href={LOST112} target="_blank" rel="noopener"><span>1개월이 지났다면 경찰청 LOST112</span><IconOut /></a>
        <p className="fine">{HOURS}</p>
      </section>

      <footer className="foot">
        <p>자료: <a href={d.source.board} target="_blank" rel="noopener">공사 유실물센터 게시판</a>의 습득물 공고 {d.posts}개 글에 든 표를 물건 한 줄씩으로 풀었어요. 같은 내용이 공공데이터포털 <a href={d.source.openapi} target="_blank" rel="noopener">유실물 정보(15038496)</a>로도 열려 있어요. 매일 새 글만 받아요. 마지막 확인 {d.built}.</p>
      </footer>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
