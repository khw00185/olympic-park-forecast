import { useEffect, useRef, useState, type ReactNode } from 'react';

export const WD = '월화수목금토일';

export function useJson<T>(url: string): { data: T | null; error: boolean } {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState(false);
  useEffect(() => {
    fetch(url, { cache: 'no-cache' })
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then(setData)
      .catch(() => setError(true));
  }, [url]);
  return { data, error };
}

/** location.hash 를 화면 상태로 쓴다(상세 = #..., 뒤로 가기 = 목록). 목록 안에서 연 상세는 history 에 쌓고,
 *  공유 주소로 바로 연 상세에서 '뒤로'를 누르면 같은 페이지 목록으로 바꾼다(사이트 밖으로 나가지 않게). */
const listScroll = { y: 0 };
const readHash = () => decodeURIComponent(location.hash.slice(1));
export function useHash(): [string, (h: string) => void, () => void] {
  const [h, setH] = useState(readHash);
  useEffect(() => {
    const on = () => {
      const next = readHash();
      setH((prev) => {
        if (prev !== next) requestAnimationFrame(() => window.scrollTo(0, next ? 0 : listScroll.y));
        return next;
      });
    };
    window.addEventListener('popstate', on);
    window.addEventListener('hashchange', on);
    return () => { window.removeEventListener('popstate', on); window.removeEventListener('hashchange', on); };
  }, []);
  const go = (x: string) => {
    listScroll.y = window.scrollY;
    history.pushState({ fromList: 1 }, '', location.pathname + location.search + '#' + encodeURIComponent(x));
    setH(x);
    window.scrollTo(0, 0);
  };
  const back = () => {
    if (history.state && history.state.fromList) { history.back(); return; }
    history.replaceState(null, '', location.pathname + location.search);
    setH('');
    window.scrollTo(0, 0);
  };
  return [h, go, back];
}

/** 화면 조건을 주소 ?쿼리에 남긴다(새로고침·공유해도 그대로). 기본값과 같은 건 지운다. */
export function readQuery(): URLSearchParams { return new URLSearchParams(location.search); }
export function useQuerySync(vals: Record<string, string>, deps: unknown[]) {
  useEffect(() => {
    const q = new URLSearchParams();
    Object.entries(vals).forEach(([k, v]) => { if (v) q.set(k, v); });
    const qs = q.toString();
    const url = location.pathname + (qs ? '?' + qs : '') + location.hash;
    if (url !== location.pathname + location.search + location.hash) history.replaceState(history.state, '', url);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

export const IconBack = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M15 5l-7 7 7 7" /></svg>
);
export const IconRight = ({ size = 16 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round"><path d="M9 5l7 7-7 7" /></svg>
);
export const IconOut = ({ size = 15 }: { size?: number }) => (
  <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M14 4h6v6M20 4l-9 9M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5" /></svg>
);
export const Caret = () => (
  <svg className="caret" viewBox="0 0 10 10" fill="currentColor"><path d="M1 3h8L5 8z" /></svg>
);
export const Tick = () => (
  <svg className="tick" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round"><path d="M5 12.5l4.5 4.5L19 7.5" /></svg>
);

export function Top({ title, back, right }: { title: string; back?: () => void; right?: ReactNode }) {
  return (
    <header className="top">
      <button className="back" aria-label="뒤로" onClick={back ?? (() => { location.href = '../'; })}><IconBack /></button>
      <h1>{title}</h1>
      {right}
    </header>
  );
}

export const IconX = () => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round"><path d="M6 6l12 12M18 6L6 18" /></svg>
);

/** 바닥 시트. 열 때 history 에 한 칸 쌓아서 폰 뒤로 가기 = 시트만 닫힘. 닫기(X·바깥·Esc·고르기)도 그 칸을 되돌린다. */
let sheetSeq = 0;

/* 가로 칩 줄(.chips): 폰은 손가락으로, 데스크탑은 마우스로 끌거나 휠을 굴려 끝까지 넘긴다. 끝이 남았으면 가장자리를 흐리게(.more-l/.more-r). */
if (typeof window !== 'undefined' && !(window as unknown as { __chips?: 1 }).__chips) {
  (window as unknown as { __chips?: 1 }).__chips = 1;
  const edge = (el: HTMLElement) => {
    el.classList.toggle('more-l', el.scrollLeft > 2);
    el.classList.toggle('more-r', el.scrollLeft + el.clientWidth < el.scrollWidth - 2);
  };
  const all = () => document.querySelectorAll<HTMLElement>('.chips').forEach(edge);
  new MutationObserver(all).observe(document.documentElement, { childList: true, subtree: true });
  window.addEventListener('resize', all);
  document.addEventListener('scroll', (e) => { const t = e.target as HTMLElement; if (t.classList?.contains('chips')) edge(t); }, true);
  let drag: { el: HTMLElement; x: number; left: number; moved: boolean } | null = null;
  document.addEventListener('mousedown', (e) => {
    const el = (e.target as HTMLElement).closest<HTMLElement>('.chips');
    if (el && e.button === 0 && el.scrollWidth > el.clientWidth) drag = { el, x: e.clientX, left: el.scrollLeft, moved: false };
  });
  document.addEventListener('mousemove', (e) => {
    if (!drag) return;
    const dx = e.clientX - drag.x;
    if (Math.abs(dx) > 5) { drag.moved = true; drag.el.classList.add('dragging'); }
    if (drag.moved) drag.el.scrollLeft = drag.left - dx;
  });
  document.addEventListener('mouseup', () => {
    if (!drag) return;
    const d = drag; drag = null; d.el.classList.remove('dragging');
    if (d.moved) { const stop = (ev: Event) => { ev.stopPropagation(); ev.preventDefault(); }; window.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => window.removeEventListener('click', stop, true), 0); }
  });
  document.addEventListener('wheel', (e) => {
    const el = (e.target as HTMLElement).closest?.<HTMLElement>('.chips');
    if (!el || el.scrollWidth <= el.clientWidth || Math.abs(e.deltaX) > Math.abs(e.deltaY)) return;
    const max = el.scrollWidth - el.clientWidth;
    if ((e.deltaY < 0 && el.scrollLeft <= 0) || (e.deltaY > 0 && el.scrollLeft >= max)) return;
    el.scrollLeft += e.deltaY; e.preventDefault();
  }, { passive: false });
}
export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode | ((close: () => void) => ReactNode) }) {
  const id = useRef(0);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (!id.current) id.current = ++sheetSeq;
    if (!history.state || history.state.sheet !== id.current) {
      history.pushState({ ...(history.state || {}), sheet: id.current }, '', location.href);
    }
    const onPop = () => { if (!history.state || history.state.sheet !== id.current) closeRef.current(); };
    const k = (e: KeyboardEvent) => e.key === 'Escape' && history.back();
    window.addEventListener('popstate', onPop);
    window.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('popstate', onPop); window.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, []);
  const close = () => history.back();
  return (
    <>
      <div className="sheet-bg" onClick={close} />
      <div className="sheet" role="dialog" aria-label={title}>
        <div className="grab" />
        <div className="shead">
          <h3>{title}</h3>
          <button className="sx" aria-label="닫기" onClick={close}><IconX /></button>
        </div>
        {typeof children === 'function' ? children(close) : children}
      </div>
    </>
  );
}

export type Opt = { v: string; label: string; sub?: string; desc?: string };

export function Picker({ title, opts, value, onPick, onClose }: { title: string; opts: Opt[]; value: string; onPick: (v: string) => void; onClose: () => void }) {
  return (
    <Sheet title={title} onClose={onClose}>
      {(close) => opts.map((o) => (
        <button key={o.v} className="opt" role="radio" aria-checked={o.v === value} onClick={() => { onPick(o.v); close(); }}>
          <span>{o.label}{o.sub && <span className="sub"> · {o.sub}</span>}{o.desc && <span className="desc">{o.desc}</span>}</span>
          {o.v === value && <Tick />}
        </button>
      ))}
    </Sheet>
  );
}

export const won = (n: number) => n.toLocaleString('ko-KR');
export const man = (n: number) => (n % 10000 === 0 ? `${n / 10000}만` : `${(n / 10000).toFixed(1).replace(/\.0$/, '')}만`);

export function dayLabel(iso: string) {
  const d = new Date(iso + 'T00:00:00+09:00');
  return `${d.getMonth() + 1}월 ${d.getDate()}일 (${WD[(d.getDay() + 6) % 7]})`;
}
export function shortDay(iso: string) {
  const d = new Date(iso + 'T00:00:00+09:00');
  return `${d.getMonth() + 1}.${d.getDate()} ${WD[(d.getDay() + 6) % 7]}`;
}
