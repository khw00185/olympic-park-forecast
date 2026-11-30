import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/brand.css';
import './home.css';
import { WD, man, useJson } from '../shared/ui';
import { KIND, ageOk, bornYear, dur, endMin, hm, judge, toMin, type Course } from '../shared/judge';
import { Footer, Header, IArrow, ICal, ICheck, IChev, IClock, IData, ISchool, ISearch } from '../shared/brand';

type Courses = { month: string; built: string; centers: { id: string; short: string; n: number }[]; classes: Course[] };

/** 학교 이름을 받아 학교 맞춤 운동반으로 넘긴다. 비어 있으면 그 화면의 찾기부터. */
function Ask({ id, cta = '맞는 반 찾기' }: { id: string; cta?: string }) {
  const [q, setQ] = useState('');
  return (
    <form className="ask" onSubmit={(e) => { e.preventDefault(); const n = q.trim(); location.href = n.length >= 2 ? `./school/?q=${encodeURIComponent(n)}` : './school/'; }}>
      <label className="in" htmlFor={id}><ISearch /><input id={id} value={q} onChange={(e) => setQ(e.target.value)} placeholder="학교 이름" inputMode="search" enterKeyHint="search" aria-label="학교 이름" /></label>
      <button className="bt pri">{cta}</button>
    </form>
  );
}

// 첫 화면 예시: 특정 학교가 아니라 '화·목이 7교시인 중학생, 분당 센터, 이동·준비 45분'이라는 가상의 주를
// 학교 맞춤 화면과 같은 규칙(shared/judge)으로 실제 강좌 자료에 돌린다. 강좌 자료가 바뀌면 숫자와 반도 같이 바뀐다.
const EXK = '중학교', EXG = 2, EXC = 'bundang', EXM = 45, EXP = [6, 7, 6, 7, 6];
const LATE = EXP.indexOf(Math.max(...EXP)); // 하교가 늦은 첫 요일(화)
const days = (c: Course) => [...c.days].join('·');
const short = (n: string) => n.replace(/\)\s.*$/, ')').replace(/\]\s.*$/, ']');

function example(c: Courses) {
  const y = Number(c.month.slice(0, 4)), m = Number(c.month.slice(5, 7)), last = new Date(y, m, 0).getDate();
  const ends = EXP.map((p) => endMin(KIND[EXK], p));
  const born = bornYear(y, m, EXK, EXG);
  const cand = c.classes.filter((x) => !x.hide && x.t0 && x.days && x.tg === 'teen' && x.c === EXC);
  const out = cand.filter((x) => ageOk(x, born, EXK)).map((x) => ({ ...x, ...judge(x, ends, EXM) }));
  const n = { ok: out.filter((x) => x.st === 'ok' && x.g < 3).length, tight: out.filter((x) => x.st === 'tight' && x.g < 3).length, no: out.filter((x) => x.g === 3).length, wk: out.filter((x) => x.g === 4).length };
  // 보여 줄 반: 늦게 끝나는 요일 기준 빠듯한 반 하나, 여유 있는 반 하나(시작 시각 빠른 순)
  const byT = (a: Course, b: Course) => a.t0.localeCompare(b.t0);
  const tight = out.filter((x) => x.g === 0 && x.st === 'tight' && x.wd === LATE).sort(byT)[0];
  const ok = out.filter((x) => x.g === 0 && x.st === 'ok' && x.wd === LATE).sort(byT)[0];
  // 그 달 날짜: 빠듯한 반 요일의 수업 횟수, 마지막 수업일(예시 축제), 둘째 주 수업일(예시 시험)
  const dates = (d: string) => Array.from({ length: last }, (_, i) => i + 1).filter((i) => d.includes(WD[(new Date(y, m - 1, i).getDay() + 6) % 7]));
  const td = tight ? dates(tight.days) : [];
  const fest = tight ? dates(tight.days[0]).pop() : undefined;
  const exam = tight ? [...tight.days].slice(0, 2).map((ch) => dates(ch)[1]).filter(Boolean) : [];
  return { ends, pool: out.length, n, tight, ok, times: td.length, fest: fest ? `${m}.${fest}` : '', exam: exam.map((d) => `${m}.${d}`) };
}

function App() {
  const { data: c } = useJson<Courses>('./data/courses.json');
  const mon = c ? `${Number(c.month.slice(5, 7))}월` : '이번 달';
  const kids = c ? c.classes.filter((x) => !x.hide && (x.tg === 'kids' || x.tg === 'teen')).length : null;
  const total = c ? c.centers.reduce((a, x) => a + x.n, 0) : null;
  const ex = c ? example(c) : null;
  const end = ex ? ex.ends[LATE] : endMin(KIND[EXK], 7), arrive = end + EXM;
  const gap = endMin(KIND[EXK], 7) - endMin(KIND[EXK], 6);
  const ctrName = c?.centers.find((x) => x.id === EXC)?.short ?? '';
  const late = EXP.map((p, i) => (p === Math.max(...EXP) ? WD[i] : '')).filter(Boolean).join('·');

  return (
    <div className="home">
      <Header />

      <section className="hero">
        <div className="wrap">
          <div className="copy">
            <h1>하교 시간에 딱 맞는<br />운동반을 찾아 드려요</h1>
            <p className="lead">학교와 학년만 고르세요. 올림픽수영장·일산·분당 스포츠센터 반 가운데 수업 끝나고 다닐 수 있는 반만 추려 드려요.</p>
            <Ask id="q1" />
            <ul className="assure">
              <li><ICheck />가입 없이 무료</li>
              <li><ICheck />교육부·공공데이터포털 자료</li>
            </ul>
          </div>

          <div className="art" aria-label={`예시: OO중학교, 7교시인 ${WD[LATE]}요일. ${hm(end)}에 학교가 끝나 이동·준비 ${EXM}분 뒤 ${hm(arrive)} 센터 도착.`}>
            <span className="blob a" /><span className="blob b" />
            <div className="trip" aria-hidden="true">
              <p className="tag"><ISchool />OO중학교 · {WD[LATE]}요일</p>
              <ol>
                <li className="p school"><time className="num">{hm(end)}</time><b>학교 끝</b><small>7교시</small></li>
                <li className="leg"><span>이동·준비 {EXM}분</span></li>
                <li className="p arrive"><time className="num">{hm(arrive)}</time><b>센터 도착</b></li>
                {ex?.tight && <li className="p cls tight"><time className="num">{ex.tight.t0}</time><b>{ex.tight.sport}</b><i className="stt tight">빠듯</i><small>도착하고 {dur(toMin(ex.tight.t0) - arrive)} 뒤 시작</small></li>}
                {ex?.ok && <li className="p cls ok"><time className="num">{ex.ok.t0}</time><b>{ex.ok.sport}</b><i className="stt ok">여유</i><small>도착하고 {dur(toMin(ex.ok.t0) - arrive)} 뒤 시작</small></li>}
              </ol>
            </div>
            <div className="clash" aria-hidden="true">
              <ICal />
              <p><b>{ex?.fest || '12.29'} 학교 축제</b>{ex?.tight ? days(ex.tight) : '화·목'} 반은 {ex?.times || 10}회 중 1회가 겹칠 수 있어요</p>
            </div>
          </div>
        </div>
      </section>

      <section className="sec why">
        <div className="wrap">
          <h2>강좌표는 길고,<br />하교 시각은 요일마다 달라요</h2>
          <p className="desc">시간표를 옆에 펴 놓고 반마다 하나씩 맞춰 보던 일을 대신해 드려요.</p>
          <div className="facts">
            <div className="fact">
              <p className="big num">{total ?? '–'}<span>개</span></p>
              <p className="cap">{mon}에 열리는 반. 이 가운데 어린이·청소년 반은 {kids ?? '–'}개예요.</p>
              <div className="rows" aria-hidden="true">{Array.from({ length: 7 }, (_, i) => <i key={i} style={{ width: `${[92, 78, 86, 64, 90, 72, 82][i]}%` }} />)}</div>
            </div>
            <div className="fact">
              <p className="big num">{gap}<span>분</span></p>
              <p className="cap">6교시와 7교시, 하교 시간은 이만큼 차이 나요. 요일마다 달라지는 하교 시간에 맞춰 선택하세요.</p>
              <div className="wk num" aria-hidden="true">
                {EXP.map((p, i) => (
                  <div key={i} className={p === Math.max(...EXP) ? 'late' : ''}><span>{WD[i]}</span><i /><b>{p}교시</b></div>
                ))}
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="sec how band" id="how">
        <div className="wrap">
          <h2>세 번이면 끝나요</h2>
          <ol className="steps">
            <li>
              <div className="shot" aria-hidden="true"><div className="mini-in"><ISearch /><span>OO중학교</span><em /></div></div>
              <p className="n num">1</p><h3>학교 이름을 넣어요</h3>
              <p>전국 초·중·고등학교를 교육부 NEIS에서 찾아요.</p>
            </li>
            <li>
              <div className="shot" aria-hidden="true"><div className="mini-seg"><span>1학년</span><span className="on">2학년</span><span>3학년</span></div></div>
              <p className="n num">2</p><h3>학년을 골라요</h3>
              <p>그 주 시간표의 교시 수로 요일별 하교 시각을 계산해요.</p>
            </li>
            <li>
              <div className="shot" aria-hidden="true"><div className="mini-res"><p><i className="stt ok">여유</i>18:00 검도</p><p><i className="stt tight">빠듯</i>17:00 배드민턴</p><p className="off"><i className="stt no">못 감</i>16:00 스피드</p></div></div>
              <p className="n num">3</p><h3>다닐 수 있는 반이 나와요</h3>
              <p>하교 뒤 시간이 얼마나 남는지 반마다 보여 주고, 체험학습·축제와 겹치는 날도 알려 드려요.</p>
            </li>
          </ol>
        </div>
      </section>

      <section className="sec sample" id="sample">
        <div className="wrap">
          <div className="txt">
            <h2>결과는 이렇게 나와요</h2>
            <p className="desc">{mon}에 개설된 청소년 반 가운데 평일 수업 끝나고 다닐 수 있는 반만 따로 모아 보여 드려요.</p>
            <p className="note">예시는 {late}요일이 7교시인 중학생, {ctrName} 센터, 이동·준비 {EXM}분 기준이에요.</p>
            <ul className="points">
              <li><IClock /><span><b>하교 뒤 몇 분 남는지</b>가장 빠듯한 요일을 기준으로 알려 드려요.</span></li>
              <li><ICal /><span><b>학교 행사와 겹치는 날</b>체험학습·축제처럼 하루 종일인 날만 세요. 시험 날은 일찍 끝나서 세지 않아요.</span></li>
            </ul>
            <a className="bt pri" href="./school/">우리 학교로 확인하기<IArrow /></a>
          </div>
          {ex && (() => {
            const { n, pool, tight, ok } = ex, pc = (k: number) => `${pool ? (k / pool) * 100 : 0}%`;
            const card = (x: NonNullable<typeof tight>, st: 'ok' | 'tight') => (
              <div className="card">
                <p className="t num">{x.t0}<small>~{x.t1}</small></p>
                <div><b>{short(x.name)}</b><span>{ctrName} · {days(x)} · {man(x.fees[0])}원</span><p className="w"><i className={`stt ${st}`}>{st === 'ok' ? '여유' : '빠듯'}</i>{WD[x.wd]} {hm(ex.ends[x.wd] ?? 0)} 하교 → {dur(x.slack)} 뒤 시작</p>
                  {st === 'tight' && ex.fest && <p className="hit"><strong>{mon} 수업 {ex.times}회 중 학교 종일 행사와 겹칠 수 있는 날 1회</strong><em>{ex.fest} 축제</em></p>}
                  {st === 'tight' && ex.exam.length > 0 && <p className="early">시험 날({ex.exam.join(' · ')})은 학교가 일찍 끝나요</p>}</div>
              </div>
            );
            return (
              <div className="frame" aria-hidden="true">
                <p className="k">{mon} 청소년 반 {pool}개 가운데</p>
                <p className="h">평일 하교 뒤 다닐 수 있는 반 <strong className="num">{n.ok + n.tight}</strong>개</p>
                <div className="bar"><i className="ok" style={{ width: pc(n.ok) }} /><i className="tight" style={{ width: pc(n.tight) }} /><i className="no" style={{ width: pc(n.no) }} /><i className="we" style={{ width: pc(n.wk) }} /></div>
                <ul className="leg num"><li className="ok"><i />여유 <b>{n.ok}</b></li><li className="tight"><i />빠듯 <b>{n.tight}</b></li><li className="no"><i />못 감 <b>{n.no}</b></li><li className="we"><i />주말 반 <b>{n.wk}</b></li></ul>
                {ok && card(ok, 'ok')}
                {tight && card(tight, 'tight')}
              </div>
            );
          })()}
        </div>
      </section>

      <section className="sec trust band" id="trust">
        <div className="wrap">
          <h2>공식 자료로 찾고,<br />신청은 공식 창구에서</h2>
          <div className="srcs">
            <article>
              <h3><ISchool />교육부 NEIS</h3>
              <p>학교기본정보 · 시간표 · 학사일정</p>
              <p className="when">찾을 때마다 바로 불러와요</p>
            </article>
            <article>
              <h3><IData />공식 강좌 정보</h3>
              <p>한국체육산업개발이 공개한 올림픽수영장 · 일산 · 분당 스포츠센터 강좌</p>
              <p className="when">매일 아침 새로 받아요{c ? ` · ${c.built} 기준` : ''}</p>
            </article>
            <article>
              <h3><IArrow />수강 신청 바로가기</h3>
              <p>마음에 드는 반을 고르면 한국체육산업개발 스포츠센터 수강신청 페이지로 바로 이어져요.</p>
              <p className="when"><a href="https://www.ksponco.or.kr/spm" target="_blank" rel="noopener">공식 수강신청 열기</a></p>
            </article>
          </div>
          <div className="honest">
            <h3>미리 알려 드려요</h3>
            <ul>
              <li>하교 시각은 9시 시작, 쉬는 시간 10분, 4교시 뒤 점심으로 계산한 <b>추정</b>이에요. 학교마다 종 치는 시각이 달라서 결과 화면에서 10분씩 고칠 수 있어요.</li>
              <li>방과후 수업·돌봄은 계산에 들어 있지 않아요.</li>
            </ul>
          </div>
        </div>
      </section>

      <section className="sec faq">
        <div className="wrap narrow">
          <h2>자주 묻는 것</h2>
          <details><summary>회원가입을 해야 하나요?<IChev /></summary><p>아니요. 학교 이름과 학년만 넣으면 돼요. 고른 학교는 이 기기에만 기억해 두고 어디에도 보내지 않아요.</p></details>
          <details><summary>어느 스포츠센터 반이 나오나요?<IChev /></summary><p>올림픽수영장(서울 송파), 일산올림픽스포츠센터(고양), 분당올림픽스포츠센터(성남) 세 곳이에요. 학교 주소에 가까운 센터를 먼저 보여 드리고, 바꿀 수 있어요.</p></details>
          <details><summary>우리 학교 하교 시각과 달라요.<IChev /></summary><p>NEIS에는 교시 수만 있고 종 치는 시각은 없어서 표준 수업 시간으로 계산해요. 결과 화면의 &lsquo;−10분 / +10분&rsquo;으로 맞추면 반 목록이 바로 다시 계산돼요.</p></details>
          <details><summary>학교에서 센터까지 걸리는 시간은요?<IChev /></summary><p>이동·준비 시간을 30분, 45분, 1시간, 1시간 30분 가운데 골라요. 기본은 45분이에요.</p></details>
        </div>
      </section>

      <section className="sec more band" id="more">
        <div className="wrap">
          <h2>올림픽공원 갈 때 쓰는 다른 도구</h2>
          <div className="tools">
            <a href="./class/"><b>조건으로 강좌 고르기</b><span>세 센터 {total ?? ''}개 반을 요일·시간·수강료로</span><IChev /></a>
            <a href="./exit/"><b>공연 뒤 퇴장 길잡이</b><span>KSPO DOME 공연이 끝나고 언제 차를 뺄지</span><IChev /></a>
            <a href="./rent/"><b>대관 날짜 고르기</b><span>같은 날 공연 겹침·주차·지하철·비</span><IChev /></a>
            <a href="./lost/"><b>분실물 찾기</b><span>올림픽공원 안내센터 보관 물건</span><IChev /></a>
          </div>
        </div>
      </section>

      <section className="last">
        <div className="wrap narrow">
          <h2>우리 아이 학교로<br />바로 확인해 보세요</h2>
          <Ask id="q2" />
          <a className="alt" href="#sample">예시 결과 먼저 볼게요<IArrow /></a>
        </div>
      </section>

      <Footer built={c?.built} />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
