import { useApp } from '../ui/shell';
import { Shell, DayChips, useDay, useV5, Place } from './shell';
import { CUT, dayProf, SHOW_H, at, lv, peakRun, quietUntil, rng, STN, stnLevel, STL, fmt, longDate, type V5, type DayP, opName, r9Note } from './calc';

const COL = ['#1E7A55', '#9AA1AD', '#E2672B'];

/** 시간별 내리는 사람 막대 + 비교 날(돔·핸드볼 없는 날) 가로선 */
export function HourBars({ X, P, hours = SHOW_H, k = 'off' }: { X: V5; P: DayP; hours?: number[]; k?: 'off' | 'on' }) {
  const W = 340, H0 = 140, top = 18, bw = 20;
  const vals = hours.map((h) => at(X, P[k], h)); const bases = P.base ? hours.map((h) => at(X, P.base![k], h)) : [];
  const mx = Math.max(...vals, ...bases, 1); const max = Math.ceil(mx / 300) * 300;
  const gap = (W - hours.length * bw) / hours.length; const pk = vals.indexOf(Math.max(...vals));
  const y = (v: number) => top + H0 - (v / max) * H0;
  return (
    <svg className="v5chart" viewBox={`0 0 ${W} ${top + H0 + 22}`} role="img" aria-label={hours.map((h, i) => `${h}시 ${vals[i]}명`).join(', ')}>
      {Array.from({ length: max / 300 + 1 }, (_, i) => i * 300).map((v) => <g key={v}><line x1={0} x2={W} y1={y(v)} y2={y(v)} stroke="#F0EDE6" /><text x={W} y={y(v) - 3} textAnchor="end" fontSize={9.5} fill="#A3A8B0">{v ? fmt(v) : ''}</text></g>)}
      {hours.map((h, i) => {
        const x = gap / 2 + i * (bw + gap); const v = vals[i];
        return (
          <g key={h}>
            <rect x={x} y={y(v)} width={bw} height={Math.max(2, y(0) - y(v))} rx={6} fill={COL[lv(v)]} />
            {P.base && <line x1={x - 3} x2={x + bw + 3} y1={y(bases[i])} y2={y(bases[i])} stroke="#16202E" strokeOpacity={0.55} strokeWidth={2.5} strokeLinecap="round" />}
            <text x={x + bw / 2} y={top + H0 + 16} textAnchor="middle" fontSize={11} fontWeight={600} fill="#6B7280">{h}</text>
            {i === pk && <text x={x + bw / 2} y={y(v) - 5} textAnchor="middle" fontSize={12} fontWeight={800} fill={COL[lv(v)]}>{fmt(v)}</text>}
          </g>
        );
      })}
    </svg>
  );
}

/** 2. 언제·어느 역: 한 줄 결론 → 시간별 사람 수 → (돔 공연 날) 역별 */
export default function When() {
  const { V } = useApp(); const X = useV5(); const d = useDay(); const P = dayProf(X, d);
  if (!P) return <Shell title="언제 갈까"><div className="x-top"><DayChips /></div><div className="x-empty"><b>이날 시간대 자료가 없어요</b></div></Shell>;
  const pk = peakRun(X, P.off); const q = quietUntil(X, P.off);
  const tag = P.dome ? `돔 ${P.start}시 공연 있는 날` : d.ev.length ? '돔 공연 없는 날' : '공연 없는 날';
  return (
    <Shell title="언제 갈까" foot={<>
      그래프: {opName(X)} 시간별 내리는 사람, {P.label}{P.base && <> · 가로선은 같은 요일구분 돔·핸드볼 없는 날 {P.baseN}일 가운데값</>}. 출처 서울교통공사 역별 일별 시간대별 승하차(서울 열린데이터 OA-12921). {r9Note(X)}
      {X.annual && <><br />공원 입장객: {X.annual.doc} {X.annual.visitors.page}.</>}
      {X.perfSeason && <><br />공연 요일: {X.perfSeason.src} {X.perfSeason.total.toLocaleString('ko-KR')}건 중 요일이 적힌 {X.perfSeason.nWd.toLocaleString('ko-KR')}회차(많은 달은 날짜가 적힌 {X.perfSeason.nMo.toLocaleString('ko-KR')}회차)를 셈(연도는 제목에 적힌 해 기준, 매일 빌드 때 다시 계산).</>}
      {P.dome && <><br />역: 서울 열린데이터 역별 승하차(OA-12914) 2026, 돔 공연 토·일 {V.stxWe.l5.n}일의 하루 타는 사람을 같은 요일 돔·핸드볼 없는 토·일(토 {V.stxWe.l5.nb.sat ?? 0}일·일 {V.stxWe.l5.nb.sun ?? 0}일, 비교일이 적어 흔들릴 수 있음) 가운데값과 비교.</>}
    </>}>
      <div className="x-top"><Place>{longDate(d)} · {tag}</Place><DayChips /></div>
      <div className="x-say">
        {q && q > SHOW_H[0] && <><span className="g">{q}시 전</span>엔 한산,<br /></>}
        {pk.busy ? <><em>{rng(pk.from, pk.to)}</em>가 제일 붐벼요</> : <>제일 많은 때도 <span className="g">{pk.at}시 {fmt(pk.max)}명</span></>}
      </div>
      <div className="x-card">
        <div className="x-cap">{opName(X)} 내리는 사람 · 한 시간</div>
        <HourBars X={X} P={P} />
        <div className="x-lg">
          <span><i style={{ background: COL[0] }} />{CUT[0]}명 미만</span><span><i style={{ background: COL[1] }} />{CUT[0]}~{CUT[1] - 1}</span><span><i style={{ background: COL[2] }} />{CUT[1]}명 이상</span>
          {P.base && <span><i style={{ background: '#16202E', opacity: 0.55, height: 3, verticalAlign: 3 }} />돔 공연 없는 날</span>}
        </div>
      </div>
      {X.annual && <VisitMonths A={X.annual} m={+d.d.slice(5, 7)} />}
      {X.perfSeason && <PerfWeek S={X.perfSeason} />}
      {P.dome && (
        <div className="x-card" style={{ padding: '14px 18px 10px' }}>
          <div className="x-cap" style={{ marginBottom: 4 }}>어느 역으로 · 돔 공연 토·일 보통 (하루 타는 사람)</div>
          {STN.map((s) => {
            const e = V.stxWe[s.k].extra; const l = stnLevel(e);
            return (
              <div className="x-st" key={s.k}>
                <span className="x-ln" style={{ background: s.color }}>{s.line}</span><b>{s.name}</b>
                <span className="m num">{e > 0 ? `평소보다 ${fmt(e)}명 더` : `평소보다 ${fmt(-e)}명 덜`}</span>
                {l === 2 || e <= 0 ? <span className={'x-pill l' + l}>{STL[l]}</span> : null}
              </div>
            );
          })}
        </div>
      )}
    </Shell>
  );
}

/** 공연이 몰리는 요일: 공사 공연정보 회차 비율 막대 하나 + 많은 달 */
function PerfWeek({ S }: { S: NonNullable<V5['perfSeason']> }) {
  const W = '월화수목금토일'; const top = S.wd.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]).slice(0, 2).map((x) => x[1]);
  const mos = S.mo.map((v, i) => [v, i + 1]).sort((a, b) => b[0] - a[0]).slice(0, 3).map((x) => x[1]).sort((a, b) => a - b);
  const yr = S.y0 && S.y1 ? (S.y0 === S.y1 ? `${S.y1}년` : `${S.y0}~${S.y1}년`) : '';
  return (
    <div className="x-card" style={{ padding: '14px 18px 12px' }}>
      <div className="x-cap">공연이 몰리는 요일 · {yr} 공사 공연정보 기준</div>
      <div className="x-pw" role="img" aria-label={S.wd.map((v, i) => `${W[i]} ${Math.round((v / S.nWd) * 100)}%`).join(', ')}>
        {S.wd.map((v, i) => <i key={i} className={top.includes(i) ? 'on' : ''} style={{ flexGrow: Math.max(v, 1) }}><span>{W[i]}</span></i>)}
      </div>
      <div className="x-lg" style={{ marginTop: 6 }}><span>{top.map((i) => `${W[i]} ${Math.round((S.wd[i] / S.nWd) * 100)}%`).join(' · ')}</span>{S.nMo > 0 && <span>많은 달 {mos.join('·')}월</span>}</div>
    </div>
  );
}

/** 공원 입장객 달별(연차보고서): 12칸 막대, 고른 날의 달 강조 */
function VisitMonths({ A, m }: { A: NonNullable<V5['annual']>; m: number }) {
  const v = A.visitors.months; const mx = Math.max(...v); const rank = [...v].sort((a, b) => b - a).indexOf(v[m - 1]) + 1;
  return (
    <div className="x-card" style={{ padding: '14px 18px 12px' }}>
      <div className="x-cap">공원 입장객 · {A.year}년 기록 기준</div>
      <div className="x-say" style={{ fontSize: 17, margin: '6px 0 0' }}>{m}월 <b className="num">{Math.round(v[m - 1] / 10000)}만 명</b> <span style={{ fontSize: 13, color: 'var(--sub)', fontWeight: 600 }}>12달 중 {rank}번째</span></div>
      <div className="x-mb" role="img" aria-label={v.map((x, i) => `${i + 1}월 ${x}명`).join(', ')}>
        {v.map((x, i) => <i key={i} className={i === m - 1 ? 'on' : ''} style={{ height: `${Math.round((x / mx) * 100)}%` }} />)}
      </div>
    </div>
  );
}
