import { useMemo, useState, type FormEvent } from 'react';
import { useApp, VPage } from '../ui/shell';
import { Card, Info, Tag, Ic } from '../ui/kit';
import { num, md, dayOf, profileFor, peakRun, runLabel, LV, RUSH } from '../logic';
import type { V2 } from '../data';

interface QA { q: string; a: string; s: [string, string][]; keys: RegExp }

/** 예시 답 3개: 모두 data-v2.js 숫자로 만든다(시간대는 사람 수만, 배수 없음) */
function examples(V: V2, date: string): QA[] {
  const d = dayOf(V, date) || V.forecast[0];
  const p = profileFor(V, d); const H = V.hourly.hours;
  const ar = p ? peakRun(H, p.arr) : null, rr = p ? peakRun(H, p.ret) : null;
  const ri = rr ? H.indexOf(rr.at) : -1;
  const quiet = V.forecast.filter((x) => x.lvl === 0);
  const out: QA[] = [];
  out.push({
    q: '오늘 몇 시에 가면 덜 붐벼?', keys: /몇 ?시|시간|언제|덜/,
    a: ar ? `${md(d.d)}(${d.wd})에는 ${runLabel(ar)}에 올림픽공원역 하차가 몰립니다(가장 많은 ${ar.at}시 약 ${num(ar.max)}명). 그 앞 오전이나 몰리는 시간이 끝난 뒤가 덜 붐빕니다.`
      : `${md(d.d)}(${d.wd})에는 한 시간 ${RUSH}명 넘게 몰리는 때가 없을 것으로 봅니다.`,
    s: ar ? [[runLabel(ar), `도착 몰리는 시간(5호선 하차 ${RUSH}명/시간 이상)`], [`${num(d.pred)}명`, `하루 하차 예상 (80% 범위 ${num(d.lo)}~${num(d.hi)})`]] : [[`${num(d.pred)}명`, '하루 하차 예상']],
  });
  out.push({
    q: '공연 끝나고 어느 역이 나아?', keys: /역|귀가|집|돌아|지하철/,
    a: rr && p?.mcRet ? `귀가는 ${rr.at}시에 몰립니다. 그 시각 올림픽공원역 승차는 약 ${num(p.ret[ri])}명, 몽촌토성역은 약 ${num(p.mcRet[ri])}명입니다. 공연 날 몽촌토성(8호선)·한성백제(9호선) 승차는 평소보다 오히려 줄었습니다.`
      : '오늘은 귀가가 크게 몰리는 시각이 없을 것으로 봅니다. 가까운 역을 쓰셔도 됩니다.',
    s: rr && p?.mcRet ? [[`${rr.at}시`, '귀가 몰리는 시각(5호선 기준)'], [`${num(p.ret[ri])} : ${num(p.mcRet[ri])}`, '올림픽공원 : 몽촌토성 승차(명)']] : [],
  });
  out.push({
    q: '이번 주 덜 붐비는 날은?', keys: /주|날|요일|한가|평일/,
    a: quiet.length ? `${quiet.map((x) => `${md(x.d)}(${x.wd})`).join(', ')}은 '${LV[0]}'으로 봅니다. 가장 적은 날은 ${md(quiet.reduce((a, b) => (b.pred < a.pred ? b : a)).d)}로 하차 약 ${num(Math.min(...quiet.map((x) => x.pred)))}명 예상입니다.`
      : '이번 주는 평소 수준인 날이 없습니다.',
    s: [[`${quiet.length}일`, `이번 주 ${V.forecast.length}일 중 평소 수준`]],
  });
  return out;
}

type Ans = { q: string; a: string; s: [string, string][]; ai: boolean; note?: string };

export default function Ask() {
  const { V, date, workerUrl } = useApp();
  const ex = useMemo(() => examples(V, date), [V, date]);
  const [ans, setAns] = useState<Ans>({ ...ex[0], ai: false });
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState(false);

  const fallback = (text: string, note: string) => {
    const m = ex.find((x) => x.keys.test(text)) || ex[0];
    setAns({ ...m, ai: false, note });
  };

  async function submit(e: FormEvent) {
    e.preventDefault();
    const text = q.trim(); if (!text || busy) return;
    if (!workerUrl) { fallback(text, '지금은 예시 답을 보여 드려요.'); return; }
    setBusy(true); setAns({ q: text, a: '답을 만드는 중…', s: [], ai: true });
    const ctl = new AbortController(); const tm = setTimeout(() => ctl.abort(), 15000);
    try {
      const r = await fetch(workerUrl, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ question: text }), signal: ctl.signal });
      const j = await r.json().catch(() => ({}));
      if (r.ok && j && j.answer && !j.capped) setAns({ q: text, a: String(j.answer), s: [], ai: true });
      else fallback(text, j && j.capped ? '오늘 AI 답변 한도가 다 찼어요. 예시 답을 보여 드려요.' : r.status === 429 ? '잠시 뒤 다시 물어봐 주세요. 그동안 예시 답을 보여 드려요.' : '지금은 AI 답변을 쓸 수 없어 예시 답을 보여 드려요.');
    } catch {
      fallback(text, '지금은 AI 답변을 쓸 수 없어 예시 답을 보여 드려요.');
    } finally { clearTimeout(tm); setBusy(false); }
  }

  return (
    <VPage title="질문하기" back info={<Info>숫자는 모두 예보 계산값이고 AI는 문장만 씁니다. AI 답은 틀릴 수 있습니다. 질문은 200자까지, 한 사람이 1분에 3번까지 물을 수 있습니다.</Info>}>
      <Card className="ask">
        <form onSubmit={submit} className="askrow">
          <label className="sr" htmlFor="askI">질문</label>
          <input id="askI" value={q} onChange={(e) => setQ(e.target.value)} maxLength={200} placeholder="예: 토요일 7시 공연인데 차 가져가도 돼?" autoComplete="off" />
          <button className="btn pri" disabled={busy} aria-label="묻기"><Ic n="chev" s={22} /></button>
        </form>
        <div className="exq" role="group" aria-label="예시 질문">
          {ex.map((x) => <button key={x.q} type="button" aria-pressed={ans.q === x.q && !ans.ai} onClick={() => setAns({ ...x, ai: false })}>{x.q}</button>)}
        </div>
      </Card>
      <Card className="answer" label="답">
        <div aria-live="polite">
          <p className="qq">{ans.q}</p>
          <p className="aa">{ans.a}</p>
          {ans.s.length > 0 && <div className="src">{ans.s.map(([b, t]) => <div key={t}><b className="num">{b}</b><span>{t}</span></div>)}</div>}
          <p className="lim">{ans.ai ? <Tag kind="ai">AI 답변</Tag> : <Tag>예시 답</Tag>}{ans.note && <span>{ans.note}</span>}</p>
        </div>
      </Card>
    </VPage>
  );
}
