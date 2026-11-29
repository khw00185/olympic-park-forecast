import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/ui.css';
import './home.css';
import { IconOut, IconRight, useJson } from '../shared/ui';
import site from '../../site.config.json';

type Courses = { month: string; prev: string; built: string; centers: { id: string; n: number; compare: boolean; changes: Record<string, number> }[] };
type Lost = { built: string; items: { d: string; back: number; police: string }[] };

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
  const mon = c ? `${Number(c.month.slice(5, 7))}월` : '';
  const total = c ? c.centers.reduce((a, x) => a + x.n, 0) : null;
  const changed = c ? c.centers.reduce((a, x) => a + (x.compare ? x.changes.new + x.changes.fee + x.changes.sched : 0), 0) : null;
  const today = todayKST();
  const age = (d: string) => (Date.parse(today) - Date.parse(d)) / 86400e3;
  const keep = l ? l.items.filter((it) => !it.back && !it.police && age(it.d) <= 30).length : null;
  const recent = l ? l.items.filter((it) => !it.back && age(it.d) <= 90).length : null;
  const last = l && l.items.length ? l.items[0].d : '';

  return (
    <div className="page home">
      <header className="hhead">
        <div className="brand">{site.name}</div>
        <p>{site.tagline}</p>
      </header>

      <nav className="tiles">
        <a className="tile" href="./class/">
          <div className="tl">
            <span className="tname">강좌 고르기</span>
            <span className="tq">다음 달 어떤 반 등록할까</span>
          </div>
          <div className="tnum num">{total ?? '–'}<small>개 반</small></div>
          <div className="tfoot">
            <span>{mon} · 올림픽수영장 · 일산 · 분당</span>
            {changed ? <span className="tchg">달라진 반 {changed}</span> : null}
            <IconRight />
          </div>
        </a>
        <a className="tile" href="./lost/">
          <div className="tl">
            <span className="tname">분실물 찾기</span>
            <span className="tq">공원에서 잃어버린 물건</span>
          </div>
          <div className="tnum num">{recent ?? '–'}<small>개 · 최근 3개월 습득물</small></div>
          <div className="tfoot">
            <span>{last && `${Number(last.slice(5, 7))}.${Number(last.slice(8, 10))} 접수까지`} · 지금 보관 중 {keep ?? '–'}</span>
            <IconRight />
          </div>
        </a>
      </nav>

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
        <p>한국체육산업개발이 공공데이터포털에 연 파일과 홈페이지 공개 목록만 써요. 강좌는 매달, 분실물은 매일 자동으로 새로 받아요.</p>
        <p><a href="./data/courses-latest.csv" download>세 센터 통합 강좌표(CSV)</a> · <a href="https://github.com/khw00185/olympic-park-forecast" target="_blank" rel="noopener">소스 코드</a></p>
      </footer>
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
