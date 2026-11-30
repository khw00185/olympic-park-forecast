import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/ui.css';
import './home.css';
import { IconOut, IconRight, useJson } from '../shared/ui';
import site from '../../site.config.json';

type Courses = { month: string; prev: string; built: string; centers: { id: string; n: number; compare: boolean; changed?: number; changes: Record<string, number> }[]; classes: { tg: string; hide?: number }[] };
type Lost = { built: string; items: { d: string; back: number; police: string }[] };
type Rent = { events: { d: string; v: string; t: string; s: string }[]; park: { nights: number; surgeMin: [number, number] | null } | null };

const K = 'https://www.ksponco.or.kr';
const OFFICIAL = [
  { t: '방문객 혼잡 예측', s: '주말·공휴일 올림픽공원', u: `${K}/online/main/prediction.do` },
  { t: '주차 예상 이용률', s: '주말 30분 단위', u: `${K}/online/main/parking.do` },
  { t: '공연장 디지털 트윈', s: 'KSPO DOME·핸드볼경기장 3D', u: `${K}/olympicpark/board.es?mid=a20601000000&bid=0045&act=view&list_no=85937` },
  { t: '유실물센터', s: '습득물 공고·QR 분실 신고', u: `${K}/olympicpark/board.es?mid=a20711020100&bid=0051` },
  { t: '스포츠센터 수강신청', s: '온라인 접수', u: `${K}/spm` },
];

function todayKST() { return new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10); }

function App() {
  const { data: c } = useJson<Courses>('./data/courses.json');
  const { data: l } = useJson<Lost>('./data/lost.json');
  const { data: r } = useJson<Rent>('./data/rent.json');
  const mon = c ? `${Number(c.month.slice(5, 7))}월` : '';
  const kids = c ? c.classes.filter((x) => !x.hide && (x.tg === 'kids' || x.tg === 'teen')).length : null;
  const total = c ? c.centers.reduce((a, x) => a + x.n, 0) : null;
  const today = todayKST();
  const age = (d: string) => (Date.parse(today) - Date.parse(d)) / 86400e3;
  const keep = l ? l.items.filter((it) => !it.back && !it.police && age(it.d) <= 30).length : null;
  const big = r ? r.events.filter((e) => ['dome', 'handball', 'hall', 'lawn'].includes(e.v)) : null;
  const next = r ? r.events.find((e) => e.v === 'dome' && e.s >= '14:00') : null;
  const sm = r?.park?.surgeMin;
  const md = (d: string) => `${Number(d.slice(5, 7))}.${Number(d.slice(8, 10))}`;

  return (
    <div className="page home">
      <header className="hhead">
        <div className="brand">{site.name}</div>
        <p>{site.tagline}</p>
      </header>

      <nav className="tiles">
        <a className="tile" href="./exit/">
          <div className="tl">
            <span className="tname">퇴장 길잡이</span>
            <span className="tq">공연 끝나고 언제 차를 뺄까</span>
          </div>
          <div className="tnum num">{sm ? `${sm[0]}~${sm[1]}` : '–'}<small>분 · 출구가 몰린 시간</small></div>
          <div className="tfoot">
            <span>{next ? `다음 KSPO DOME 공연 ${md(next.d)} ${next.s}` : 'KSPO DOME 지난 공연 날 실측'} · 지하철 · 따릉이</span>
            <IconRight />
          </div>
        </a>
        <a className="tile" href="./rent/">
          <div className="tl">
            <span className="tname">대관 날짜 고르기</span>
            <span className="tq">이 날짜에 공연장 잡아도 될까</span>
          </div>
          <div className="tnum num">{big ? big.length : '–'}<small>건 · 앞으로 잡힌 공원 공연</small></div>
          <div className="tfoot">
            <span>같은 날 공연 겹침 · 주차 · 지하철 · 비</span>
            <IconRight />
          </div>
        </a>
        <a className="tile" href="./school/">
          <div className="tl">
            <span className="tname">학교 맞춤 운동반</span>
            <span className="tq">학교 끝나고 갈 수 있는 반</span>
          </div>
          <div className="tnum num">{kids ?? '–'}<small>개 · {mon} 어린이·청소년 반</small></div>
          <div className="tfoot">
            <span>학교 시간표 · 학사일정 · 올림픽수영장 · 일산 · 분당</span>
            <IconRight />
          </div>
        </a>
      </nav>

      <section className="sec">
        <div className="label">더 있어요</div>
        <ul className="official">
          <li><a href="./class/"><span><b>강좌 고르기</b><small>{mon} 세 센터 {total ?? '–'}개 반 · 요일·시간·수강료로</small></span><IconRight /></a></li>
          <li><a href="./lost/"><span><b>분실물 찾기</b><small>지금 안내센터 보관 {keep ?? '–'}개</small></span><IconRight /></a></li>
        </ul>
      </section>

      <section className="sec">
        <div className="label">공사 공식 서비스</div>
        <ul className="official">
          {OFFICIAL.map((o) => (
            <li key={o.t}>
              <a href={o.u} target="_blank" rel="noopener">
                <span><b>{o.t}</b><small>{o.s}</small></span>
                <IconOut />
              </a>
            </li>
          ))}
        </ul>
      </section>

      <footer className="foot">
        <p>한국체육산업개발이 공공데이터포털에 연 입출차·강좌·주차 자료에 교육부 NEIS, 서울교통공사 자료를 이었어요. 예측하지 않고 실제 기록과 잡힌 일정만 보여 줘요.</p>
        <p><a href="./data/courses-latest.csv" download>세 센터 통합 강좌표(CSV)</a> · <a href="https://github.com/khw00185/olympic-park-forecast" target="_blank" rel="noopener">소스 코드</a></p>
      </footer>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
