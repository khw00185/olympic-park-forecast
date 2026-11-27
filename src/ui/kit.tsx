import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from 'react-router-dom';
import { ICONS } from './icons';
import type { Lvl, Status, V2, FcDay, Ev } from '../data';
import { LV, lvClass, md, num, sortEv, venueOf, shortTitle } from '../logic';

const EXTRA: Record<string, string> = {
  chev: '<path d="M9.5 5.5L16 12l-6.5 6.5"/>',
  chat: '<path d="M5 17.5V7a2.5 2.5 0 0 1 2.5-2.5h9A2.5 2.5 0 0 1 19 7v6.5a2.5 2.5 0 0 1-2.5 2.5H9z"/><path d="M9 9.5h6"/><path d="M9 12.5h3.5"/>',
  spike: '<path d="M3.5 17l5-5 3 3 4.5-8 4.5 6"/><path d="M3.5 20.5h17"/>',
  pen: '<path d="M5 19l1-4 9.5-9.5a2.1 2.1 0 0 1 3 3L9 18z"/><path d="M13.5 7.5l3 3"/>',
  star: '<path d="M12 4.5l2.3 4.7 5.2.8-3.8 3.6.9 5.1-4.6-2.4-4.6 2.4.9-5.1L4.5 10l5.2-.8z"/>',
  bell: '<path d="M6.5 16.5V11a5.5 5.5 0 0 1 11 0v5.5l1.5 1.5H5z"/><path d="M10 20.5h4"/>',
  link: '<path d="M10 14l4-4"/><path d="M8.5 11.5l-2 2a3 3 0 0 0 4.2 4.2l2-2"/><path d="M15.5 12.5l2-2a3 3 0 0 0-4.2-4.2l-2 2"/>',
};

export function Ic({ n, s = 20, className = '', style }: { n: string; s?: number; className?: string; style?: React.CSSProperties }) {
  const body = ICONS[n] || EXTRA[n] || '';
  return <svg className={'ic ' + className} width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.75} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={style} dangerouslySetInnerHTML={{ __html: body }} />;
}

/** 3칸 계기: 색을 못 가려도 칸 수로 읽힌다 */
export function Meter({ lvl, h = 18, className = '' }: { lvl: Lvl; h?: number; className?: string }) {
  const w = h * 0.86, bw = w * 0.26, gap = (w - bw * 3) / 2;
  return (
    <svg className={'meter ' + className} width={w} height={h} viewBox={`0 0 ${w} ${h}`} role="img" aria-label={`혼잡 ${lvl + 1}/3 ${LV[lvl]}`}>
      {[0.45, 0.72, 1].map((k, i) => <rect key={i} x={i * (bw + gap)} y={h * (1 - k)} width={bw} height={h * k} rx={bw * 0.34} className={i <= lvl ? 'on' : 'off'} />)}
    </svg>
  );
}

/** 단계 칩: 색 + 칸 계기 + (선택) 글자 */
export function LvChip({ lvl, text = false }: { lvl: Lvl; text?: boolean }) {
  return <span className={'lvchip ' + lvClass(lvl)}><Meter lvl={lvl} h={13} />{text && <span>{LV[lvl]}</span>}</span>;
}

/** ⓘ: 자세한 숫자는 눌러야 나온다 */
export function Info({ children, label = '자세히', light = false }: { children: ReactNode; label?: string; light?: boolean }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    const close = (e: Event) => { const el = ref.current; if (el && el.open && !el.contains(e.target as Node)) el.open = false; };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);
  return (
    <details className={'info' + (light ? ' light' : '')} ref={ref}>
      <summary aria-label={label}><Ic n="info" s={22} /></summary>
      <div className="pop" role="note">{children}</div>
    </details>
  );
}

/** 손가락·마우스를 올리면 그 칸 숫자: data-tip 속성을 가진 요소 어디서나 */
export function TipLayer() {
  const [t, setT] = useState<{ x: number; y: number; s: string } | null>(null);
  useEffect(() => {
    const find = (e: Event) => (e.target as Element | null)?.closest?.('[data-tip]') as HTMLElement | null;
    const show = (e: PointerEvent) => {
      const el = find(e); if (!el) { setT(null); return; }
      const r = el.getBoundingClientRect();
      setT({ x: r.left + r.width / 2, y: r.top, s: el.getAttribute('data-tip') || '' });
    };
    const hide = () => setT(null);
    document.addEventListener('pointerover', show); document.addEventListener('pointerdown', show);
    window.addEventListener('scroll', hide, { passive: true });
    return () => { document.removeEventListener('pointerover', show); document.removeEventListener('pointerdown', show); window.removeEventListener('scroll', hide); };
  }, []);
  if (!t) return null;
  const vw = document.documentElement.clientWidth;
  const left = Math.min(Math.max(t.x, 90), vw - 90);
  return <div className="tip" style={{ left, top: Math.max(t.y - 8, 8) }} role="status">{t.s}</div>;
}

/** 자료 기준일: status.json 기준(파이프라인 a94525e 로직과 같음). 실패한 자료가 있으면 그 날짜를 덧붙인다 */
export function DataRef({ status, V }: { status: Status | null; V: V2 }) {
  const ref = status?.ref || V.cut;
  let t = `자료 기준일 ${md(ref)}`;
  if (status && status.failed && status.failed.length) {
    const d = status.failed.map((f) => f.data_as_of).filter(Boolean).sort()[0] || ref;
    t += ` · 일부 자료를 받아오지 못해 ${md(d as string)} 자료로 표시`;
  }
  return <p className="dataref" role="status">{t}</p>;
}

export function Card({ children, className = '', title, icon, info, to, label }: { children?: ReactNode; className?: string; title?: ReactNode; icon?: string; info?: ReactNode; to?: string; label?: string }) {
  const head = (title || info) && (
    <div className="cap">{icon && <Ic n={icon} s={18} />}<span>{title}</span>{to && <Ic n="chev" s={16} className="chev" />}{info && <span className="cap-i">{info}</span>}</div>
  );
  return (
    <section className={'card ' + className} aria-label={label}>
      {to ? <Link to={to} className="cap-link">{head}</Link> : head}
      {children}
    </section>
  );
}

/** 노선 표지 */
const LINE: Record<string, string> = { '5': '#8b5fb0', '8': '#e6186c', '9': '#a8926a' };
export function LineBadge({ l }: { l: string }) { return <span className="ln" style={{ background: LINE[l] }}>{l}</span>; }

/** 주간 색 블록 줄 */
export function WeekStrip({ days, sel, onPick, hrefFor }: { days: FcDay[]; sel?: string; onPick?: (d: string) => void; hrefFor?: (d: string) => string }) {
  return (
    <div className="week" role="list">
      {days.map((d) => {
        const inner = (<><span className="wd">{d.wd}</span><span className="blk"><Meter lvl={d.lvl} h={18} /></span><span className="dn">{+d.d.slice(8)}</span></>);
        const p = { className: `day ${lvClass(d.lvl)}${d.d === sel ? ' sel' : ''}`, 'data-tip': `${md(d.d)} ${d.wd} · ${LV[d.lvl]} · 예상 ${num(d.pred)}명`, 'aria-label': `${md(d.d)} ${d.wd} ${LV[d.lvl]}`, role: 'listitem' };
        return hrefFor ? <Link key={d.d} to={hrefFor(d.d)} {...p}>{inner}</Link> : <button key={d.d} type="button" {...p} aria-pressed={d.d === sel} onClick={() => onPick && onPick(d.d)}>{inner}</button>;
      })}
    </div>
  );
}

/** 공연 줄: 아이콘 · 시각 · 짧은 이름 · 장소 */
export function EventRows({ ev, linkTo }: { ev: Ev[]; linkTo?: (e: Ev) => string }) {
  if (!ev.length) return <p className="empty"><Ic n="check" s={18} />공연 없음</p>;
  return (
    <ul className="evs">
      {sortEv(ev).map((e, i) => {
        const v = venueOf(e);
        const body = (<><span className={'evi' + (e.v === 'dome' ? ' dark' : '')}><Ic n={v.icon} s={22} /></span><b className="t num">{e.t || '–'}</b><span className="nm">{shortTitle(e.title)}</span><span className="vn">{v.name}</span>{linkTo && <Ic n="chev" s={16} className="chev" />}</>);
        return <li key={e.seq + i}>{linkTo ? <Link to={linkTo(e)} title={e.title}>{body}</Link> : <div title={e.title}>{body}</div>}</li>;
      })}
    </ul>
  );
}

export function MenuRow({ icon, title, to, href, sub }: { icon: string; title: string; to?: string; href?: string; sub?: ReactNode }) {
  const body = (<><span className="mi"><Ic n={icon} s={22} /></span><span className="mt">{title}</span>{sub && <span className="ms">{sub}</span>}<Ic n="chev" s={18} className="chev" /></>);
  return <li>{to ? <Link to={to}>{body}</Link> : <a href={href} target="_blank" rel="noopener noreferrer">{body}</a>}</li>;
}

export function Tag({ children, kind = 'off' }: { children: ReactNode; kind?: 'off' | 'ai' | 'rule' }) { return <span className={'tag ' + kind}>{children}</span>; }

export function Loading() { return <div className="loading" aria-busy="true"><span /></div>; }
