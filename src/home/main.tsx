import { StrictMode, useState } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/brand.css';
import './home.css';
import { useJson } from '../shared/ui';
import { Footer, Header, IArrow, ICal, ICheck, IChev, IClock, IData, ISchool, ISearch } from '../shared/brand';

type Courses = { month: string; built: string; centers: { id: string; n: number }[]; classes: { tg: string; hide?: number }[] };

/** 학교 이름을 받아 학교 맞춤 운동반으로 넘긴다. 비어 있으면 그 화면의 찾기부터. */
function Ask({ id, cta = '갈 수 있는 반 보기' }: { id: string; cta?: string }) {
  const [q, setQ] = useState('');
  return (
    <form className="ask" onSubmit={(e) => { e.preventDefault(); const n = q.trim(); location.href = n.length >= 2 ? `./school/?q=${encodeURIComponent(n)}` : './school/'; }}>
      <label className="in" htmlFor={id}><ISearch /><input id={id} value={q} onChange={(e) => setQ(e.target.value)} placeholder="학교 이름 (예: 서현중)" inputMode="search" enterKeyHint="search" aria-label="아이 학교 이름" /></label>
      <button className="bt pri">{cta}</button>
    </form>
  );
}

// 아래 예시는 서현중학교(분당) 2학년을 2026-11-30 에 실제로 돌린 결과 그대로다(12월 강좌, 11.30 주 시간표, 이동·준비 45분).
const EX = './school/?ex=7551020&g=2';

function App() {
  const { data: c } = useJson<Courses>('./data/courses.json');
  const mon = c ? `${Number(c.month.slice(5, 7))}월` : '이번 달';
  const kids = c ? c.classes.filter((x) => !x.hide && (x.tg === 'kids' || x.tg === 'teen')).length : null;
  const total = c ? c.centers.reduce((a, x) => a + x.n, 0) : null;

  return (
    <div className="home">
      <Header />

      <section className="hero">
        <div className="wrap">
          <div className="copy">
            <h1>학교 끝나고<br />갈 수 있는 운동반만<br />골라 드려요</h1>
            <p className="lead">학교 이름과 학년만 알려 주세요. 그 주 시간표로 하교 시각을 계산해서 올림픽수영장·일산·분당 스포츠센터의 어린이·청소년 반을 가려 드려요.</p>
            <Ask id="q1" />
            <ul className="assure">
              <li><ICheck />가입 없이 무료</li>
              <li><ICheck />교육부·공공데이터포털 자료</li>
            </ul>
          </div>

          <div className="art" aria-label="예시: 서현중 2학년 화요일. 16시 5분에 학교가 끝나 이동·준비 45분 뒤 16시 50분 센터 도착. 17시 배드민턴은 빠듯, 18시 검도는 여유.">
            <span className="blob a" /><span className="blob b" />
            <div className="trip" aria-hidden="true">
              <p className="tag"><ISchool />서현중 2학년 · 화요일</p>
              <ol>
                <li className="p school"><time className="num">16:05</time><b>학교 끝</b><small>7교시</small></li>
                <li className="leg"><span>이동·준비 45분</span></li>
                <li className="p arrive"><time className="num">16:50</time><b>센터 도착</b></li>
                <li className="p cls tight"><time className="num">17:00</time><b>청소년 배드민턴</b><i className="stt tight">빠듯</i><small>도착하고 10분 뒤 시작</small></li>
                <li className="p cls ok"><time className="num">18:00</time><b>검도</b><i className="stt ok">여유</i><small>도착하고 70분 뒤 시작</small></li>
              </ol>
            </div>
            <div className="clash" aria-hidden="true">
              <ICal />
              <p><b>12.29 학교 축제(서현제)</b>화·목 반은 10회 중 1회가 겹칠 수 있어요</p>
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
              <p className="cap">{mon} 세 센터에 열리는 반. 이 가운데 어린이·청소년 반은 {kids ?? '–'}개예요.</p>
              <div className="rows" aria-hidden="true">{Array.from({ length: 7 }, (_, i) => <i key={i} style={{ width: `${[92, 78, 86, 64, 90, 72, 82][i]}%` }} />)}</div>
            </div>
            <div className="fact">
              <p className="big num">55<span>분</span></p>
              <p className="cap">같은 아이도 7교시인 날은 그만큼 늦게 끝나요. 서현중 2학년은 화·목이 그래요.</p>
              <div className="wk num" aria-hidden="true">
                {[['월', '15:10', 0], ['화', '16:05', 1], ['수', '15:10', 0], ['목', '16:05', 1], ['금', '15:10', 0]].map(([d, t, late]) => (
                  <div key={d as string} className={late ? 'late' : ''}><span>{d}</span><i /><b>{t}</b></div>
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
              <div className="shot" aria-hidden="true"><div className="mini-in"><ISearch /><span>서현중</span><em /></div></div>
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
              <p className="n num">3</p><h3>갈 수 있는 반만 봐요</h3>
              <p>여유·빠듯·못 감으로 나누고, 체험학습·축제와 겹치는 날도 알려 드려요.</p>
            </li>
          </ol>
        </div>
      </section>

      <section className="sec sample">
        <div className="wrap">
          <div className="txt">
            <h2>결과는 이렇게 나와요</h2>
            <p className="desc">서현중학교 2학년으로 2026년 11월 30일에 실제로 돌린 결과예요. 청소년 반 49개 가운데 평일에 갈 수 있는 반이 18개였어요.</p>
            <ul className="points">
              <li><IClock /><span><b>하교 뒤 몇 분 남는지</b>가장 빠듯한 요일을 기준으로 알려 드려요.</span></li>
              <li><ICal /><span><b>학교 행사와 겹치는 날</b>체험학습·축제처럼 하루 종일인 날만 세요. 시험 날은 일찍 끝나서 세지 않아요.</span></li>
            </ul>
            <a className="bt pri" href={EX}>이 결과 직접 열어 보기<IArrow /></a>
          </div>
          <div className="frame" aria-hidden="true">
            <p className="k">서현중학교 2학년 · 12월 청소년 반 49개 가운데</p>
            <p className="h">평일 하교 뒤 갈 수 있는 반 <strong className="num">18</strong>개</p>
            <div className="bar"><i className="ok" style={{ width: '20.4%' }} /><i className="tight" style={{ width: '16.3%' }} /><i className="no" style={{ width: '10.2%' }} /><i className="we" style={{ width: '53%' }} /></div>
            <ul className="leg num"><li className="ok"><i />여유 <b>10</b></li><li className="tight"><i />빠듯 <b>8</b></li><li className="no"><i />못 감 <b>5</b></li><li className="we"><i />주말 반 <b>26</b></li></ul>
            <div className="card">
              <p className="t num">18:00<small>~18:50</small></p>
              <div><b>18시 검도 (19년~11년생)</b><span>분당 · 월·화·수·목·금 · 7.4만원</span><p className="w"><i className="stt ok">여유</i>화 16:05 하교 → 115분 뒤 시작</p></div>
            </div>
            <div className="card">
              <p className="t num">17:00<small>~17:50</small></p>
              <div><b>17시 청소년 배드민턴 (17년~08년생)</b><span>분당 · 화·목 · 4.3만원</span><p className="w"><i className="stt tight">빠듯</i>화 16:05 하교 → 55분 뒤 시작</p>
                <p className="hit"><strong>12월 수업 10회 중 학교 종일 행사와 겹칠 수 있는 날 1회</strong><em>12.29 2학년 서현제</em></p><p className="early">시험 날(12.8 · 12.10)은 학교가 일찍 끝나요</p></div>
            </div>
          </div>
        </div>
      </section>

      <section className="sec trust band" id="trust">
        <div className="wrap">
          <h2>어떤 자료로, 어떻게 계산하는지<br />전부 보여 드려요</h2>
          <div className="srcs">
            <article>
              <h3><ISchool />교육부 NEIS</h3>
              <p>학교기본정보 · 시간표 · 학사일정</p>
              <p className="when">찾을 때마다 바로 불러와요</p>
            </article>
            <article>
              <h3><IData />공공데이터포털 강좌정보</h3>
              <p>올림픽수영장 · 일산 · 분당 스포츠센터 (한국체육산업개발 개방 자료)</p>
              <p className="when">매일 아침 확인{c ? ` · 최근 ${c.built}` : ''}</p>
            </article>
            <article>
              <h3><IClock />계산 방식 공개</h3>
              <p>9시 시작, 수업 40~50분, 쉬는 시간 10분, 4교시 뒤 점심으로 하교 시각을 계산해요.</p>
              <p className="when"><a href="https://github.com/khw00185/olympic-park-forecast" target="_blank" rel="noopener">소스 코드 보기</a></p>
            </article>
          </div>
          <div className="honest">
            <h3>미리 알려 드려요</h3>
            <ul>
              <li>하교 시각은 <b>추정</b>이에요. 학교마다 종 치는 시각이 달라서 결과 화면에서 10분씩 고칠 수 있어요.</li>
              <li>방과후 수업·돌봄은 계산에 들어 있지 않아요.</li>
              <li>수강 신청은 여기서 하지 않아요. 반을 고른 뒤 스포츠센터 공식 수강신청으로 이어져요.</li>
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
          <Ask id="q2" cta="반 보기" />
          <a className="alt" href={EX}>학교 이름 없이 예시부터 볼게요<IArrow /></a>
        </div>
      </section>

      <Footer built={c?.built} />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
