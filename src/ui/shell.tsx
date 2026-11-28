import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { NavLink, Link, useLocation, useNavigate } from 'react-router-dom';
import site from '../../site.config.json';
import { loadAll, type Loaded } from '../data';
import { Ic, DataRef, TipLayer, Loading } from './kit';
import { mdw, todayKST } from '../logic';

export const SITE = site;

interface Ctx extends Loaded { date: string; setDate: (d: string) => void }
const C = createContext<Ctx | null>(null);
export const useApp = () => { const c = useContext(C); if (!c) throw new Error('no ctx'); return c; };

export function DataProvider({ root, children }: { root: string; children: ReactNode }) {
  const [L, setL] = useState<Loaded | null>(null);
  const [err, setErr] = useState('');
  const [date, setDate] = useState('');
  useEffect(() => { loadAll(root).then((x) => { setL(x); setDate(todayKST()); }).catch((e) => setErr(String(e.message || e))); }, [root]);
  if (err) return <div className="fatal" role="alert">자료를 불러오지 못했습니다. 잠시 후 다시 열어 주세요.</div>;
  if (!L) return <Loading />;
  return <C.Provider value={{ ...L, date, setDate }}>{children}</C.Provider>;
}

/** 화면 바뀔 때 맨 위로 + 문서 제목 */
export function usePageTitle(t: string, ops = false, full?: string) {
  const loc = useLocation();
  useEffect(() => { window.scrollTo(0, 0); }, [loc.pathname]);
  useEffect(() => { document.title = full || `${t} · ${SITE.name}${ops ? ' ' + SITE.opsSuffix : ''}`; }, [t, ops, full]);
}

export interface NavItem { to: string; label: string; icon: string; end?: boolean }

export function TabBar({ items }: { items: NavItem[] }) {
  return (
    <nav className="tabbar" aria-label="메뉴" style={{ gridTemplateColumns: `repeat(${items.length},1fr)` }}>
      {items.map((it) => <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => (isActive ? 'on' : '')}><Ic n={it.icon} s={24} /><span>{it.label}</span></NavLink>)}
    </nav>
  );
}

/** 관람객 화면 틀: 머리(로고 또는 뒤로 + 제목 · 날짜 · ⓘ) + 본문 + 메뉴 */
export function VPage({ title, back, info, date = true, children, wide = false }: { title?: string; back?: boolean; info?: ReactNode; date?: boolean; children: ReactNode; wide?: boolean }) {
  const { V, status, date: d } = useApp();
  const nav = useNavigate();
  usePageTitle(title || '오늘');
  return (
    <div className="app v">
      <header className="top">
        {back ? <button type="button" className="back" onClick={() => (window.history.length > 1 ? nav(-1) : nav('/'))} aria-label="뒤로"><Ic n="back" s={24} /></button> : <Link to="/" className="logo">{SITE.name}</Link>}
        {title && back && <h1 className="ttl">{title}</h1>}
        <nav className="topnav" aria-label="메뉴">{VNAV.map((it) => <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => (isActive ? 'on' : '')}><Ic n={it.icon} s={18} />{it.label}</NavLink>)}</nav>
        <span className="sp" />
        {date && <span className="datechip num">{mdw(d)}</span>}
        {info}
      </header>
      <main className={wide ? 'wide' : ''}>
        {children}
        <DataRef status={status} V={V} />
      </main>
      <TabBar items={VNAV} />
      <TipLayer />
    </div>
  );
}
export const VNAV: NavItem[] = [
  { to: '/', label: '오늘', icon: 'today', end: true },
  { to: '/hours', label: '시간대', icon: 'clock' },
  { to: '/shows', label: '공연', icon: 'ticket' },
  { to: '/more', label: '더보기', icon: 'more' },
];

/** 운영자 화면 틀: 넓으면 옆 메뉴, 좁으면 아래 메뉴 4칸 */
export const ONAV: NavItem[] = [
  { to: '/board', label: '알림판', icon: 'board' },
  { to: '/calendar', label: '달력', icon: 'cal' },
  { to: '/review', label: '결과', icon: 'result' },
  { to: '/score', label: '오차', icon: 'target' },
  { to: '/spikes', label: '급증', icon: 'spike' },
  { to: '/vacancy', label: '빈 날', icon: 'star' },
  { to: '/input', label: '일정 입력', icon: 'pen' },
];
const ONAV_M: NavItem[] = [ONAV[0], ONAV[1], ONAV[2], { to: '/menu', label: '더보기', icon: 'more' }];

export function OPage({ title, chip, info, back, children }: { title: string; chip?: ReactNode; info?: ReactNode; back?: boolean; children: ReactNode }) {
  const { V, status } = useApp();
  const nav = useNavigate();
  usePageTitle(title, true);
  return (
    <div className="app o">
      <aside className="side" aria-label="운영 메뉴">
        <Link to="/" className="logo">{SITE.shortName}<small>{SITE.opsSuffix}</small></Link>
        <nav>{ONAV.map((it) => <NavLink key={it.to} to={it.to} end={it.end} className={({ isActive }) => (isActive ? 'on' : '')}><Ic n={it.icon} s={22} /><span>{it.label}</span></NavLink>)}</nav>
      </aside>
      <div className="col">
        <header className="top">
          {back && <button type="button" className="back" onClick={() => (window.history.length > 1 ? nav(-1) : nav('/'))} aria-label="뒤로"><Ic n="back" s={24} /></button>}
          <h1 className="ttl">{title}</h1>
          {chip && <span className="datechip num">{chip}</span>}
          <span className="sp" />
          {info}
        </header>
        <main>
          {children}
          <DataRef status={status} V={V} />
        </main>
      </div>
      <TabBar items={ONAV_M} />
      <TipLayer />
    </div>
  );
}
