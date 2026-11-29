import { useEffect, useState, type ReactNode } from 'react';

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

/** location.hash 를 화면 상태로 쓴다(뒤로 가기 = 이전 화면). */
const listScroll = { y: 0 };
export function useHash(): [string, (h: string) => void] {
  const [h, setH] = useState(() => decodeURIComponent(location.hash.slice(1)));
  useEffect(() => {
    const on = () => {
      const next = decodeURIComponent(location.hash.slice(1));
      setH(next);
      // 상세는 맨 위에서, 목록으로 돌아오면 보던 자리로
      requestAnimationFrame(() => window.scrollTo(0, next ? 0 : listScroll.y));
    };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  }, []);
  return [h, (x: string) => { listScroll.y = window.scrollY; location.hash = x; }];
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

export function Sheet({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  useEffect(() => {
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', k); document.body.style.overflow = ''; };
  }, [onClose]);
  return (
    <>
      <div className="sheet-bg" onClick={onClose} />
      <div className="sheet" role="dialog" aria-label={title}>
        <div className="grab" />
        <h3>{title}</h3>
        {children}
      </div>
    </>
  );
}

export type Opt = { v: string; label: string; sub?: string };

export function Picker({ title, opts, value, onPick, onClose }: { title: string; opts: Opt[]; value: string; onPick: (v: string) => void; onClose: () => void }) {
  return (
    <Sheet title={title} onClose={onClose}>
      {opts.map((o) => (
        <button key={o.v} className="opt" role="radio" aria-checked={o.v === value} onClick={() => { onPick(o.v); onClose(); }}>
          <span>{o.label}{o.sub && <span className="sub"> · {o.sub}</span>}</span>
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
