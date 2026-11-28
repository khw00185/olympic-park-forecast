import { useEffect, useState } from 'react';
import { CONFIG } from '../config';

const PK = CONFIG.PARKING;
type Now = { n: number; cap: number | null; lots: string; at: string };
const RX = /실시간 주차대수\(([^)]*)\)\s*:\s*<strong[^>]*>\s*([\d,]+)\s*대\s*<\/strong>\s*주차 중\s*\/\s*([\d,]+)\s*대/;
const num = (s: string) => +s.replace(/,/g, '');
const hm = () => new Date().toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit', hour12: false, timeZone: 'Asia/Seoul' });

/** 켤지: config 스위치, 또는 미리보기(주소에 pk=1) */
export const parkOn = () => PK.LIVE || /[?&]pk=1\b/.test(window.location.search + window.location.hash);

/** 공사 페이지 문구에서 숫자·분모·주차장 이름을 읽는다. 실패하면 숫자 주소만(분모 없이). */
async function load(): Promise<Now | null> {
  try {
    const t = await (await fetch(PK.PAGE, { cache: 'no-store' })).text(); const m = RX.exec(t);
    if (m) return { lots: m[1], n: num(m[2]), cap: num(m[3]), at: hm() };
  } catch { /* 아래로 */ }
  try {
    const j = await (await fetch(PK.API, { cache: 'no-store' })).json(); const n = Number(j?.[0]?.parking_sum);
    if (Number.isFinite(n)) return { lots: '', n, cap: null, at: hm() };
  } catch { /* 없음 */ }
  return null;
}

/** '지금 주차 n/전체 · 갱신 시각' 한 칸. 예보 없음(지금 값만). */
export function ParkNow() {
  const [v, setV] = useState<Now | null | undefined>(undefined);
  useEffect(() => { let ok = true; load().then((x) => ok && setV(x)); return () => { ok = false; }; }, []);
  if (v === undefined) return <div className="x-row x-park"><div className="x-ic park">P</div><div className="t"><b>지금 주차</b><span>불러오는 중…</span></div></div>;
  if (!v) return null;
  const pct = v.cap ? Math.round((v.n / v.cap) * 100) : null;
  const li = pct === null ? -1 : PK.LV.filter((c) => pct >= c).length;
  return (
    <a className="x-row x-park" href={PK.PAGE} target="_blank" rel="noopener noreferrer">
      <div className="x-ic park">P</div>
      <div className="t">
        <b className="num">지금 주차 {v.n.toLocaleString('ko-KR')}{v.cap ? <small> / {v.cap.toLocaleString('ko-KR')}대</small> : '대'}</b>
        <span>{v.lots ? `${v.lots} 합 · ` : ''}{v.at} 기준</span>
        {pct !== null && <i className="x-pbar"><i className={'l' + Math.min(li, 2)} style={{ width: `${Math.min(pct, 100)}%` }} /></i>}
      </div>
      {pct !== null && <div className="r"><span className={'x-cz l' + Math.min(li, 2)}>{PK.LVN[li]} {pct}%</span></div>}
    </a>
  );
}
