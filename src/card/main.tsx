import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { KIND } from '../shared/judge';
import { neis, type School } from '../shared/neis';
import './card.css';

/** 공사 수강신청 페이지에 iframe·링크로 붙는 카드. '반 찾기'를 누르면 결과 페이지(/school/?embed=1)가 위 창에서 열린다. */
const RESULT = new URL('../school/', location.href).href;

function Card() {
  const [q, setQ] = useState('');
  const [sc, setSc] = useState<School | null>(null);
  const [list, setList] = useState<School[] | null>(null);
  const [more, setMore] = useState(false);
  const [grade, setGrade] = useState(0);
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const seq = useRef(0);
  const grades = sc ? KIND[sc.SCHUL_KND_SC_NM].grades : 3;

  async function find(name: string) {
    const my = ++seq.current;
    setBusy(true);
    try {
      const r = await neis<School>('schoolInfo', { SCHUL_NM: name });
      if (my !== seq.current) return null;
      const rows = r.rows.filter((s) => KIND[s.SCHUL_KND_SC_NM]);
      setList(rows); setMore(r.total > r.rows.length);
      return { rows, more: r.total > r.rows.length };
    } catch {
      if (my === seq.current) setMsg('학교 정보를 불러오지 못했어요. 잠시 뒤 다시 해 주세요.');
      return null;
    } finally { if (my === seq.current) setBusy(false); }
  }
  // 이름을 넣으면 잠깐 뒤 학교 목록
  useEffect(() => {
    if (sc) return;
    const n = q.trim();
    if (n.length < 2) { setList(null); return; }
    const t = setTimeout(() => { find(n); }, 350);
    return () => clearTimeout(t);
  }, [q, sc]); // eslint-disable-line react-hooks/exhaustive-deps
  // 바깥 페이지가 iframe 높이를 맞추고 싶을 때 쓰는 알림
  useEffect(() => {
    if (parent === window || typeof ResizeObserver === 'undefined') return;
    const send = () => parent.postMessage({ type: 'school-card-height', height: Math.ceil(document.querySelector('form')?.getBoundingClientRect().height ?? 0) + 2 }, '*');
    const ro = new ResizeObserver(send); ro.observe(document.body);
    return () => ro.disconnect();
  }, []);

  const pick = (s: School) => { setSc(s); setQ(s.SCHUL_NM); setList(null); setMsg(''); if (grade > KIND[s.SCHUL_KND_SC_NM].grades) setGrade(0); };

  async function go() {
    setMsg('');
    let s = sc;
    if (!s) {
      const n = q.trim();
      if (n.length < 2) { setMsg('학교 이름을 넣어 주세요.'); return; }
      const r = await find(n);
      if (!r) return;
      if (r.rows.length === 0) { setMsg('그 이름의 학교가 없어요. ‘OO중학교’처럼 전체 이름으로 넣어 보세요.'); return; }
      if (r.rows.length > 1 || r.more) { setMsg('목록에서 학교를 골라 주세요.'); return; }
      s = r.rows[0]; pick(s);
    }
    if (!grade || grade > KIND[s.SCHUL_KND_SC_NM].grades) { setMsg('학년을 골라 주세요.'); return; }
    const url = `${RESULT}?embed=1&ex=${s.SD_SCHUL_CODE}&g=${grade}`;
    try { window.top!.location.href = url; } catch { window.open(url, '_blank', 'noopener'); }
  }

  return (
    <form className="card" onSubmit={(e) => { e.preventDefault(); go(); }}>
      <span className="badge"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 10l9-5 9 5-9 5-9-5z" /><path d="M7 12.5V17c1.5 1.3 3.2 2 5 2s3.5-.7 5-2v-4.5" /></svg>학생 전용</span>
      <h1>학교 끝나고 갈 수 있는 반 찾기</h1>
      <p className="lead">학교와 학년만 넣으면 하교 시간에 맞는 반이 바로 나와요.</p>
      <label className="in">
        <svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></svg>
        <input value={q} onChange={(e) => { setQ(e.target.value); setSc(null); setMsg(''); }} placeholder="학교 이름 (예: 서현중)" aria-label="학교 이름" autoComplete="off" enterKeyHint="search" />
        {busy && <i className="spin" aria-hidden="true" />}
      </label>
      {list && !sc && (
        <ul className="pick">
          {list.slice(0, 4).map((s) => <li key={s.SD_SCHUL_CODE}><button type="button" onClick={() => pick(s)}><b>{s.SCHUL_NM}</b><small>{s.ORG_RDNMA}</small></button></li>)}
          {list.length === 0 && !busy && <li className="none">그 이름의 학교가 없어요</li>}
          {more && <li className="none">더 있어요. 이름을 길게 넣어 주세요</li>}
        </ul>
      )}
      <p className="gl">학년</p>
      <div className="grades" role="group" aria-label="학년">
        {Array.from({ length: grades }, (_, i) => <button type="button" key={i} aria-pressed={grade === i + 1} onClick={() => { setGrade(i + 1); setMsg(''); }}>{i + 1}학년</button>)}
      </div>
      {msg && <p className="msg" role="alert">{msg}</p>}
      <button className="go" type="submit">반 찾기<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12h14M13 6l6 6-6 6" /></svg></button>
    </form>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><Card /></StrictMode>);
