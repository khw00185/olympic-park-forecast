import { useState } from 'react';
import { useApp } from '../ui/shell';
import { sortEv, todayKST, addDays, dayAt } from '../logic';
import type { Ev } from '../data';
import { Shell, DayChips, useDay, useV5, Lv, Svg, Link } from './shell';
import { dayProf, evLevel, kindOf, nice, alsoNext, lawnsOpen, LVN, CUT, longDate, peakRun, rng, opName, wxOf, rainSpan, type WxDay } from './calc';
import { SITE } from '../ui/shell';
import { ParkNow, parkOn } from './Park';

const IC = {
  dome: 'M9 3h6v11H9z M5 11a7 7 0 0 0 14 0 M12 18v3',
  hall: 'M9 18V5l11-2v13 M6 15a3 3 0 1 0 0 6 3 3 0 0 0 0-6z M17 13a3 3 0 1 0 0 6 3 3 0 0 0 0-6z',
  fest: 'M3 20h18 M5 20V10l7-5 7 5v10 M9 20v-5h6v5',
  lawn: 'M12 21v-7 M12 14c-4 0-7-3-7-7 4 0 7 3 7 7z M12 14c4 0 7-3 7-7-4 0-7 3-7 7z',
};

/** 1. 오늘 공원에서 할 것: 날짜 칩 → 맨 위 한 가지(축제 > 돔 공연) → 공연·축제 카드(시작 전 붐빔 칩) → 바로 이용할 잔디시설 */
export default function Today() {
  const { V, setDate } = useApp(); const X = useV5(); const d = useDay();
  const [f, setF] = useState('전체');
  const P = dayProf(X, d);
  const ev = sortEv(d.ev);
  const lawns = lawnsOpen(X, d.d);
  const kinds = ev.map(kindOf);
  const nShow = kinds.filter((k) => k === '공연').length, nFest = kinds.filter((k) => k === '축제').length;
  const chips: [string, number][] = [['전체', ev.length + lawns.length], ['공연', nShow], ['축제', nFest], ['잔디마당', lawns.length]];
  const hero: Ev | undefined = ev.find((e) => kindOf(e) === '축제') || ev.find((e) => e.v === 'dome') || ev[0];
  const isToday = d.d === todayKST();
  const none = ev.length + lawns.length === 0;
  // 공연·축제가 없는 날: 이번 주(이 날 다음 7일) 안의 다음 행사
  const nextUp = ev.length ? [] : Array.from({ length: 7 }, (_, i) => dayAt(V, addDays(d.d, i + 1))).filter((x) => x.ev.length).slice(0, 3);
  const show = (k: string) => f === '전체' || f === k;
  const pk = P ? peakRun(X, P.off) : null;
  const wx = wxOf(X, d.d);

  return (
    <Shell title="오늘 공원에서 할 것" doc={`${SITE.name} - 오늘 올림픽공원에서 할 것`} foot={<>
      칩: 일정마다 시작 1시간 전 한 시간(예: 15시 시작이면 14~15시)에 {opName(X)}에서 내리는 사람 · {CUT[0]}명 미만 한산, {CUT[1]}명 이상 붐빔{P && <> · 시각별 값은 이날과 같은 종류의 날({P.label})에서 그 시각 값</>}<br />
      {wx && X.weather && <>날씨: {X.weather.src}, {+X.weather.base.slice(5, 7)}/{+X.weather.base.slice(8, 10)} {+X.weather.base.slice(11, 13)}시 발표 · 9~21시 기준 · 격자는 올림픽공원 중심 좌표에서 계산<br /></>}
      일정: 국민체육진흥공단 올림픽공원 공연정보(월별 공개 목록) · 잔디마당: 잔디시설정보(15143220) · 역 정보는 '언제 갈까'
    </>}>
      <div className="x-top">
        <div className="x-place">올림픽공원{wx && <Wx w={wx} />}</div>
        <h1 className="x-h1">{isToday ? '오늘' : longDate(d)} 공원에서 할 것</h1>
        <DayChips />
      </div>

      {hero ? (
        <div className={'x-hero' + (kindOf(hero) === '축제' ? '' : ' dome')}>
          <HeroArt fest={kindOf(hero) === '축제'} />
          <div className="tx">
            <span className="x-tag">{kindOf(hero)}{hero.t ? ` · ${hero.t} 시작` : ''}</span>
            <h2>{nice(hero)}</h2>
            <p>{hero.venue}{alsoNext(V, d, hero) ? ' · 다음 날도 열려요' : ''}</p>
          </div>
        </div>
      ) : (
        <div className="x-hero calm">
          <HeroArt fest={false} calm />
          <div className="tx">
            <span className="x-tag">공연·축제 없는 날</span>
            <h2>{lawns.length ? `잔디마당 ${lawns.length}곳이 열려 있어요` : `${isToday ? '오늘은' : '이날은'} 열린 행사가 없어요`}</h2>
            {pk && <p>역이 가장 붐비는 때 {pk.busy ? rng(pk.from, pk.to) : `${pk.at}시`} · 한 시간 {pk.max.toLocaleString('ko-KR')}명</p>}
          </div>
        </div>
      )}

      {isToday && parkOn() && <div className="x-list" style={{ paddingTop: 14 }}><ParkNow /></div>}

      {!none && <div className="x-chips" role="tablist">
        {chips.filter(([k, n]) => k === '전체' || n > 0).map(([k, n]) => <button key={k} type="button" role="tab" aria-selected={f === k} className={'x-chip' + (f === k ? ' on' : '')} onClick={() => setF(k)}>{k} {n}</button>)}
      </div>}

      <div className="x-list">
        {ev.filter((e) => show(kindOf(e))).map((e, i) => {
          const L = P ? evLevel(X, P, e) : null; const fest = kindOf(e) === '축제';
          const body = (<>
            <div className={'x-ic' + (fest ? ' fest' : '')}><Svg d={fest ? IC.fest : e.v === 'dome' ? IC.dome : IC.hall} /></div>
            <div className="t"><b title={e.title}>{nice(e)}</b><span>{e.venue}</span></div>
            <div className="r num">{e.t || '–'}{L && <Lv l={L.l}>{LVN[L.l]}</Lv>}</div>
          </>);
          return e.v === 'dome' ? <Link key={e.seq + i} to="/before" className="x-row">{body}</Link> : <div key={e.seq + i} className="x-row">{body}</div>;
        })}
        {show('잔디마당') && lawns.length > 0 && <>
          <div className="x-sec">바로 이용할 수 있는 잔디마당</div>
          {lawns.map((l) => (
            <a key={l.n} className="x-row" href={l.link} target="_blank" rel="noopener noreferrer">
              <div className="x-ic lawn"><Svg d={IC.lawn} /></div>
              <div className="t"><b>{l.n}</b><span>{l.always ? '연중 상시개방' : `${l.rng.replace(/(\d\d)-(\d\d)/g, (_, m, dd) => `${+m}월 ${+dd}일`)} 개방`}</span></div>
              <div className="r"><span className="x-lk">안내 ›</span></div>
            </a>
          ))}
        </>}
        {!ev.length && <>
          <div className="x-sec">이번 주 다음 행사</div>
          {nextUp.length ? nextUp.map((x) => { const xs = sortEv(x.ev); const e = xs.find((y) => kindOf(y) === '축제') || xs.find((y) => y.v === 'dome') || xs[0]; const fest = kindOf(e) === '축제'; return (
            <button key={x.d} type="button" className="x-row" style={{ width: '100%', textAlign: 'left' }} onClick={() => setDate(x.d)}>
              <div className={'x-ic' + (fest ? ' fest' : '')}><Svg d={fest ? IC.fest : e.v === 'dome' ? IC.dome : IC.hall} /></div>
              <div className="t"><b title={e.title}>{nice(e)}</b><span>{+x.d.slice(5, 7)}월 {+x.d.slice(8)}일 {x.wd} · {e.venue}{x.ev.length > 1 ? ` 외 ${x.ev.length - 1}개` : ''}</span></div>
              <div className="r num">{e.t || '–'}</div>
            </button>); }) : <div className="x-empty"><b>이번 주엔 예정된 행사가 없어요</b></div>}
        </>}
      </div>
    </Shell>
  );
}

const WXI: Record<string, string> = {
  맑음: 'M12 7.5a4.5 4.5 0 1 0 0 9 4.5 4.5 0 0 0 0-9z M12 2.5v2 M12 19.5v2 M2.5 12h2 M19.5 12h2 M5.3 5.3l1.4 1.4 M17.3 17.3l1.4 1.4 M5.3 18.7l1.4-1.4 M17.3 6.7l1.4-1.4',
  구름: 'M7 18h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.4 1.6A3.2 3.2 0 0 0 7 18z',
  비: 'M7 15h10a4 4 0 0 0 .5-8 6 6 0 0 0-11.4 1.6A3.2 3.2 0 0 0 7 15z M9 18l-1 2.5 M13 18l-1 2.5 M17 18l-1 2.5',
};
/** 그날 날씨 한 줄: 아이콘 · 하늘 · 최저~최고 · 비 확률(비 오는 시각) */
function Wx({ w }: { w: WxDay }) {
  const ic = w.rain ? WXI.비 : w.sky === '맑음' ? WXI.맑음 : WXI.구름;
  const t = w.tmn != null && w.tmx != null ? `${Math.round(w.tmn)}~${Math.round(w.tmx)}°` : '';
  return (
    <span className={'x-wx' + (w.rain ? ' r' : '')} aria-label="날씨">
      <Svg d={ic} s={15} />{w.sky}{t && <b className="num">{t}</b>}{w.rain ? <em>{rainSpan(w.rainH)} {w.rain} {w.pop}%</em> : w.pop >= 30 ? <em>비 {w.pop}%</em> : null}
    </span>
  );
}

function HeroArt({ fest, calm = false }: { fest: boolean; calm?: boolean }) {
  return (
    <svg viewBox="0 0 350 172" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
      {fest || calm ? <circle cx="200" cy="34" r="16" fill="#F4C542" opacity=".95" /> : <g fill="#fff" opacity=".7"><circle cx="60" cy="30" r="1.5" /><circle cx="120" cy="18" r="1.2" /><circle cx="300" cy="40" r="1.4" /><circle cx="250" cy="20" r="1" /></g>}
      <path d="M0 130 Q90 98 180 120 T350 108 V172 H0Z" fill={fest || calm ? '#3FA374' : '#3B5486'} opacity=".55" />
      <path d="M0 150 Q110 126 220 146 T350 138 V172 H0Z" fill={fest || calm ? '#7CC79A' : '#5A72A6'} opacity=".45" />
      {fest && <g transform="translate(34,-44) scale(.9)"><g fill="#fff" opacity=".9"><rect x="196" y="86" width="96" height="6" rx="3" /><rect x="204" y="92" width="4" height="40" /><rect x="280" y="92" width="4" height="40" /></g>
        <g fill="#F4C542"><circle cx="214" cy="110" r="3" /><circle cx="232" cy="104" r="3" /><circle cx="250" cy="110" r="3" /><circle cx="268" cy="104" r="3" /></g>
        <path d="M196 86 L244 62 L292 86Z" fill="#fff" opacity=".9" /></g>}
      {!fest && !calm && <g transform="translate(200,40)"><ellipse cx="50" cy="52" rx="70" ry="20" fill="#fff" opacity=".9" /><path d="M-20 52 Q50 -8 120 52" fill="#fff" opacity=".9" /><rect x="-20" y="52" width="140" height="14" fill="#fff" opacity=".75" /></g>}
      {calm && <g fill="#1F6B48" opacity=".8"><circle cx="250" cy="96" r="18" /><rect x="248" y="104" width="4" height="22" /><circle cx="290" cy="104" r="12" /><rect x="288" y="110" width="3" height="16" /></g>}
    </svg>
  );
}
