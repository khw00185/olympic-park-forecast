import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import { NavLink, Link } from 'react-router-dom';
import { useApp, usePageTitle } from '../ui/shell';
import { Loading } from '../ui/kit';
import type { FcDay } from '../data';
import { dayAt, todayKST, addDays } from '../logic';
import { CONFIG } from '../config';
import type { V5 } from './calc';
import './v5.css';

const X5 = createContext<V5 | null>(null);
export const useV5 = () => { const c = useContext(X5); if (!c) throw new Error('no v5'); return c; };

/** root: 자료 파일이 있는 곳(관람객 '.', 운영자 '..') */
export function V5Provider({ root, children }: { root: string; children: ReactNode }) {
  const [x, setX] = useState<V5 | null>(null); const [err, setErr] = useState(false);
  useEffect(() => { fetch(`${root}/v5.json`, { cache: 'no-cache' }).then((r) => (r.ok ? r.json() : Promise.reject())).then(setX).catch(() => setErr(true)); }, [root]);
  if (err) return <div className="fatal" role="alert">자료를 불러오지 못했습니다. 잠시 후 다시 열어 주세요.</div>;
  if (!x) return <Loading />;
  return <X5.Provider value={x}>{children}</X5.Provider>;
}

/** 현재 고른 날 */
export function useDay(): FcDay {
  const { V, date } = useApp();
  return dayAt(V, date || todayKST());
}
/** 오늘(한국 시간)부터 n일 */
export function useWeek(n = 8): FcDay[] {
  const { V } = useApp(); const t = todayKST();
  return Array.from({ length: n }, (_, i) => dayAt(V, addDays(t, i)));
}

const NAV = [
  { to: '/', label: '오늘', icon: 'M4 10.5 12 4l8 6.5V20H4z M9.5 20v-5.5h5V20', end: true },
  { to: '/when', label: '언제 갈까', icon: 'M12 3.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17z M12 7.5V12l3 2' },
  { to: '/before', label: '공연 전', icon: 'M5 4.5h14v15H5z M5 9h14 M9.5 13h5 M9.5 16h3' },
  { to: '/courses', label: '다음 달 등록', icon: 'M6 4.5h9l3 3v12H6z M9 11h6 M9 14.5h6 M9 8h3' },
];

export function Svg({ d, s = 22, w = 2 }: { d: string; s?: number; w?: number }) {
  return <svg width={s} height={s} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={w} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{d.split(' M').map((p, i) => <path key={i} d={(i ? 'M' : '') + p} />)}</svg>;
}

export function Shell({ title, children, foot, doc }: { title: string; children: ReactNode; foot?: ReactNode; doc?: string }) {
  usePageTitle(title, false, doc);
  return (
    <div className="v5">
      <div className="v5c">
        {children}
        {foot && <p className="v5foot">{foot}</p>}
      </div>
      <nav className="v5nav" aria-label="메뉴">
        <div className="v5nav-in">
          {NAV.map((n) => <NavLink key={n.to} to={n.to} end={n.end} className={({ isActive }) => (isActive ? 'on' : '')}><Svg d={n.icon} s={22} /><span>{n.label}</span></NavLink>)}
        </div>
      </nav>
    </div>
  );
}

/** 날짜 칩: 오늘(한국 시간)부터 8일, 일정 있는 날은 점 + 큰 공연 날 예시(시연 기준일) 버튼 하나 */
export function DayChips({ max = CONFIG.DAY_CHIPS }: { max?: number }) {
  const { V, date, setDate } = useApp(); const days = useWeek(max); const t = todayKST();
  const ex = V.base && !days.some((d) => d.d === V.base) ? V.base : null;
  return (<>
    <div className="x-days" role="list">
      {days.map((d) => (
        <button key={d.d} type="button" role="listitem" className={'x-day' + (d.d === date ? ' on' : '')} aria-pressed={d.d === date} onClick={() => setDate(d.d)}>
          {d.d === t ? '오늘' : d.wd}<b className="num">{+d.d.slice(8)}</b>{d.ev.length ? <i /> : <i className="no" />}
        </button>
      ))}
    </div>
    {ex && <button type="button" className={'x-ex' + (date === ex ? ' on' : '')} aria-pressed={date === ex} onClick={() => setDate(date === ex ? t : ex)}>
      {date === ex ? '‹ 오늘로 돌아가기' : `큰 공연 날 예시 · ${+ex.slice(5, 7)}월 ${+ex.slice(8)}일`}
    </button>}
  </>);
}

export function Place({ children }: { children: ReactNode }) { return <div className="x-place">{children}</div>; }
export function Lv({ l, children }: { l: 0 | 1 | 2; children: ReactNode }) { return <span className={'x-cz l' + l}>{children}</span>; }
export { Link };
