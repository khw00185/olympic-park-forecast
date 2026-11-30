import { StrictMode, useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/ui.css';
import '../shared/brand.css';
import './lost.css';
import { Footer, Header, ISearch } from '../shared/brand';
import { IconBack, IconOut, dayLabel, readQuery, shortDay, useHash, useJson, useQuerySync } from '../shared/ui';

type Item = { id: string; d: string; item: string; qty: number; place: string; desc: string; note: string; cat: string; center: string; back: number; police: string; pon?: string; post: string };
type CenterInfo = { name: string; phone: string; phones: string };
type Data = { built: string; centers: Record<string, CenterInfo>; cats: { id: string; name: string }[]; items: Item[]; transfers: { frm: string; to: string; on: string; police: string }[]; posts: number; source: { board: string; openapi: string } };

const LOST112 = 'https://www.lost112.go.kr';
const HOURS = '09:00~19:00 (12~13시 쉬는 시간)';
const PERIODS = [{ v: 7, label: '1주' }, { v: 30, label: '1개월' }, { v: 90, label: '3개월' }, { v: 0, label: '전체' }];

/** 같은 물건 다른 말: 실제 품명(휴대폰·블루투스 이어폰·차key·스마트 워치 등)을 보고 묶음. 띄어쓰기·대소문자 무시. */
const SYN: string[][] = [
  ['이어폰', '에어팟', '버즈', '이어버드', '무선이어폰', '블루투스이어폰', '헤드셋', '헤드폰'],
  ['휴대폰', '핸드폰', '휴대전화', '스마트폰', '아이폰', '갤럭시', '폰'],
  ['차키', '차key', '자동차키', '자동차key', '스마트키', '스마트key', '자동차열쇠', '차열쇠'],
  ['열쇠', '키', 'key', '열쇠꾸러미'],
  ['지갑', '카드지갑', '반지갑', '장지갑', '머니클립', '카드케이스', '동전지갑'],
  ['시계', '워치', '스마트워치', '애플워치', '갤럭시워치', '손목시계'],
  ['선글라스', '썬글라스'],
  ['가방', '백팩', '핸드백', '크로스백', '에코백', '쇼핑백', '캐리어', '여행용가방'],
  ['외투', '점퍼', '패딩', '자켓', '재킷', '코트', '의류', '옷'],
  // 장소: 같은 곳 여러 표기(습득장소 칸 실제 값: 체조경기장, KSPO DOME, KSPO돔 …)
  ['kspodome', 'kspo', 'dome', '돔', '체조경기장', '케이스포돔'],
  ['핸드볼경기장', '핸드볼', '라이브아레나', '티켓링크'],
];
const PHONE = SYN[1];
/** '폰'·'핸드폰' 등 휴대폰 말이 '이어폰'·'헤드폰' 글자 안에서 걸리지 않게, 휴대폰 검색 때는 그 낱말을 지우고 찾는다. */
const NOT_PHONE = /무선이어폰|블루투스이어폰|이어폰|헤드폰/g;
const norm = (t: string) => t.replace(/\s+/g, '').toLowerCase();
function wordMatch(hay0: string, w: string) {
  const n = norm(w);
  const g = SYN.find((xs) => xs.some((x) => x.toLowerCase() === n));
  const phoneWord = g === PHONE || (n.endsWith('폰') && !/이어폰|헤드폰/.test(n));
  const hay = phoneWord ? hay0.replace(NOT_PHONE, ' ') : hay0;
  if (hay.includes(n)) return true;
  return !!g && g.some((x) => hay.includes(x.toLowerCase()));
}

/** 습득 장소 이름이 제각각이라(체조경기장·KSPO DOME 부근, 핸드볼 경기장 내 …) 큰 장소로 묶는다. */
const PLACES: [string, RegExp][] = [
  ['평화의광장', /평화의\s*광장|평화의\s*문|세븐일레븐/],
  ['만남의광장', /만남의\s*광장/],
  ['KSPO DOME', /KSPO\s*DOME|체조\s*경기장|돔/i],
  ['핸드볼경기장', /핸드볼|라이브\s*아레나/],
  ['올림픽홀', /올림픽\s*홀/],
  ['우리금융아트홀', /우리\s*금융\s*아트홀/],
  ['88잔디마당', /88\s*(잔디)?\s*마당/],
  ['88호수', /88\s*호수/],
  ['나홀로나무', /나홀로\s*나무/],
  ['피크닉장', /피크닉/],
  ['한얼광장', /한얼/],
  ['몽촌토성·해자', /몽촌/],
  ['곰말다리', /곰말/],
  ['들꽃마루·야생화', /들꽃|야생화/],
  ['장미광장', /장미/],
  ['수영장', /수영장/],
  ['테니스장', /테니스/],
  ['주차장', /주차|P\d/],
  ['출입문', /[동서남북]\s*\d\s*문/],
];
const placeOf = (p: string) => PLACES.find(([, re]) => re.test(p))?.[0] ?? '';
/** 공연장 안 분실물은 공연 주최사가 보관한다(공사 '공연장 유실물 안내': 달·공연장별 공연명과 주최사 연락처 표). */
const VENUES = ['KSPO DOME', '핸드볼경기장', '올림픽홀', '우리금융아트홀'];
const VENUE_LOST = 'https://www.ksponco.or.kr/olympicpark/menu.es?mid=a20711010000';
const VenueNote = () => (
  <a className="vnote" href={VENUE_LOST} target="_blank" rel="noopener">
    <span>공연장 안에서 잃어버렸다면 공원이 아니라 그 공연 주최사가 보관해요</span>
    <b>공연장 분실물 안내 <IconOut size={13} /></b>
  </a>
);

function todayKST() {
  const t = new Date(Date.now() + 9 * 3600e3);
  return t.toISOString().slice(0, 10);
}
const daysAgo = (iso: string, today: string) => Math.round((Date.parse(today) - Date.parse(iso)) / 86400e3);

type St = 'keep' | 'maybe' | 'police' | 'back';
function status(it: Item, today: string): St {
  if (it.back) return 'back';
  if (it.police) return 'police';
  return daysAgo(it.d, today) > 30 ? 'maybe' : 'keep';
}
const ST_LABEL: Record<St, string> = { keep: '보관 중', maybe: '경찰서로 갔을 수 있음', police: '경찰서로 넘어감', back: '주인 찾음' };

function Detail({ d, it, onBack, today }: { d: Data; it: Item; onBack: () => void; today: string }) {
  const st = status(it, today);
  const c = d.centers[it.center];
  const post = `${d.source.board}&act=view&list_no=${it.post}`;
  return (
    <div className="lo detail">
      <Header home="../" school="../school/" here="sub" />
      <main className="lmain">
      <button className="backrow" onClick={onBack}><IconBack />습득물 목록</button>
      <section className="lhead">
        <span className={`st ${st}`}>{ST_LABEL[st]}</span>
        <h2>{it.item}{it.qty > 1 && <small> {it.qty}개</small>}</h2>
        <dl>
          <div><dt>접수한 날</dt><dd className="num">{dayLabel(it.d)}</dd></div>
          <div><dt>주운 곳</dt><dd>{it.place || '-'}</dd></div>
          {it.desc && <div><dt>확인 방법</dt><dd>{it.desc}</dd></div>}
          {c && <div><dt>보관</dt><dd>{c.name}</dd></div>}
        </dl>
      </section>
      <section className="sec lact">
        {st === 'keep' && c && (
          <>
            <a className="btn primary" href={`tel:${c.phone}`}>{c.name} 전화 <span className="num">{c.phones}</span></a>
            <p className="fine">{HOURS}. 접수한 날부터 1개월 보관한 뒤 경찰서로 넘겨요.</p>
          </>
        )}
        {st === 'police' && (
          <>
            <div className="note">{it.pon ? `${shortDay(it.pon)}에 ` : ''}{it.police}로 넘어갔어요.</div>
            <a className="btn primary" href={LOST112} target="_blank" rel="noopener">경찰청 LOST112에서 찾기 <IconOut /></a>
          </>
        )}
        {st === 'maybe' && c && (
          <>
            <div className="note">접수한 지 1개월이 지나 경찰서로 넘어갔을 수 있어요.</div>
            <a className="btn primary" href={LOST112} target="_blank" rel="noopener">경찰청 LOST112에서 찾기 <IconOut /></a>
            <a className="btn ghost" href={`tel:${c.phone}`}>{c.name}에 물어보기</a>
          </>
        )}
        {st === 'back' && <div className="note">이미 주인에게 돌아간 물건이에요.</div>}
        {VENUES.includes(placeOf(it.place)) && <VenueNote />}
        <a className="srclink" href={post} target="_blank" rel="noopener">공사 유실물센터 원래 글 보기 <IconOut size={13} /></a>
      </section>
      </main>
      <Footer base="../" />
    </div>
  );
}

const Q0 = readQuery();

function App() {
  const { data: d, error } = useJson<Data>('../data/lost.json');
  const [hash, go, back] = useHash();
  const [q, setQ] = useState(Q0.get('q') || '');
  const [cat, setCat] = useState(Q0.get('cat') || '');
  const [place, setPlace] = useState(Q0.get('pl') || '');
  const p0 = Number(Q0.get('p'));
  const [period, setPeriod] = useState(PERIODS.some((p) => p.v === p0) && Q0.get('p') !== null ? p0 : 90);
  const [hideBack, setHideBack] = useState(Q0.get('all') !== '1');
  const today = todayKST();
  useQuerySync({ q: q.trim(), cat, pl: place, p: period === 90 ? '' : String(period), all: hideBack ? '' : '1' }, [q, cat, place, period, hideBack, hash]);

  const pick = (anyPeriod: boolean) => {
    if (!d) return [];
    const words = q.trim().split(/\s+/).filter(Boolean);
    return d.items.filter((it) => {
      if (cat && it.cat !== cat) return false;
      if (!anyPeriod && period && daysAgo(it.d, today) > period) return false;
      if (hideBack && it.back) return false;
      if (place && placeOf(it.place) !== place) return false;
      const hay = norm(it.item + ' ' + it.place + ' ' + it.desc);
      return words.every((w) => wordMatch(hay, w));
    });
  };
  const list = useMemo(() => pick(false), [d, q, cat, place, period, hideBack, today]);
  const allN = useMemo(() => (period && list.length === 0 ? pick(true).length : 0), [d, q, cat, place, period, hideBack, today, list.length]);
  const placeChips = useMemo(() => {
    if (!d) return [];
    const n = new Map<string, number>();
    d.items.forEach((it) => { const p = placeOf(it.place); if (p) n.set(p, (n.get(p) ?? 0) + 1); });
    return PLACES.map(([p]) => p).filter((p) => n.has(p));
  }, [d]);

  if (error) return <div className="lo"><Header home="../" school="../school/" here="sub" /><main className="lmain"><div className="empty"><b>자료를 불러오지 못했어요</b>잠시 뒤 다시 열어 주세요.</div></main></div>;
  if (!d) return <div className="lo"><Header home="../" school="../school/" here="sub" /><main className="lmain" /></div>;
  if (hash.startsWith('i=')) {
    const it = d.items.find((x) => `i=${x.id}` === hash);
    if (it) return <Detail d={d} it={it} today={today} onBack={back} />;
  }

  const keep = d.items.filter((it) => status(it, today) === 'keep').length;
  const groups: [string, Item[]][] = [];
  list.forEach((it) => {
    const g = groups[groups.length - 1];
    if (g && g[0] === it.d) g[1].push(it); else groups.push([it.d, [it]]);
  });
  const backN = d.items.filter((it) => it.back).length;

  return (
    <div className="lo">
      <Header home="../" school="../school/" here="sub" />
      <main className="lmain">
      <div className="ptitle"><h1>분실물 찾기</h1><span>올림픽공원 안내센터</span></div>
      <div className="search sec">
        <ISearch />
        <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="물건이나 장소 (예: 지갑, 평화의문)" aria-label="물건이나 장소 검색" />
      </div>
      <div className="chips cats">
        <button className="chip" aria-pressed={!cat} onClick={() => setCat('')}>전체</button>
        {d.cats.filter((c) => d.items.some((it) => it.cat === c.id)).map((c) => (
          <button key={c.id} className="chip" aria-pressed={cat === c.id} onClick={() => setCat(cat === c.id ? '' : c.id)}>{c.name}</button>
        ))}
      </div>
      <div className="chips places">
        <button className="chip" aria-pressed={!place} onClick={() => setPlace('')}>모든 장소</button>
        {placeChips.map((p) => (
          <button key={p} className="chip" aria-pressed={place === p} onClick={() => setPlace(place === p ? '' : p)}>{p}</button>
        ))}
      </div>
      <div className="sec prow">
        <div className="seg2">
          {PERIODS.map((p) => <button key={p.v} aria-pressed={period === p.v} onClick={() => setPeriod(p.v)}>{p.label}</button>)}
        </div>
      </div>
      {VENUES.includes(place) && <div className="sec"><VenueNote /></div>}
      <div className="sec lsum">
        <div className="count"><b className="num">{list.length}</b>개</div>
        <span className="keepn">지금 보관 중 <b className="num">{keep}</b></span>
      </div>

      <div className="llist">
        {groups.map(([day, items]) => (
          <section key={day}>
            <h3 className="num">{dayLabel(day)}</h3>
            {items.map((it) => {
              const st = status(it, today);
              return (
                <button key={it.id} className="lrow" onClick={() => go(`i=${it.id}`)}>
                  <span className="lname">{it.item}{it.qty > 1 && <small> ×{it.qty}</small>}</span>
                  <span className="lplace">{it.place}</span>
                  <span className={`st ${st}`}>{ST_LABEL[st]}</span>
                </button>
              );
            })}
          </section>
        ))}
        {list.length === 0 && (allN > 0
          ? <div className="empty"><b>이 기간엔 없어요</b><button className="btn ghost widen" onClick={() => setPeriod(0)}>{`전체 기간에는 ${allN}개 있어요`}</button></div>
          : <div className="empty"><b>찾는 물건이 목록에 없어요</b>안내센터에 직접 물어보거나 LOST112에서 찾아보세요.</div>)}
      </div>
      {backN > 0 && <div className="sec"><button className="linkbtn" onClick={() => setHideBack(!hideBack)}>{hideBack ? `주인 찾은 물건 ${backN}개도 보기` : '주인 찾은 물건 숨기기'}</button></div>}

      <section className="sec lask">
        <h4>목록에 없다면</h4>
        {Object.values(d.centers).map((c) => (
          <a key={c.name} className="callrow" href={`tel:${c.phone}`}><span>{c.name}</span><b className="num">{c.phones}</b></a>
        ))}
        <a className="callrow" href={LOST112} target="_blank" rel="noopener"><span>1개월이 지났다면 경찰청 LOST112</span><IconOut /></a>
        <p className="fine">{HOURS}</p>
      </section>

      <footer className="foot">
        <p>자료: <a href={d.source.board} target="_blank" rel="noopener">공사 유실물센터 게시판</a>의 습득물 공고 {d.posts}개 글에 든 표를 물건 한 줄씩으로 풀었어요. 같은 내용이 공공데이터포털 <a href={d.source.openapi} target="_blank" rel="noopener">유실물 정보(15038496)</a>로도 열려 있어요. 매일 새 글만 받아요. 마지막 확인 {d.built}.</p>
      </footer>
      </main>
      <Footer base="../" />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
