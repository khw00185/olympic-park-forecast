import { StrictMode, type ReactNode } from 'react';
import { createRoot } from 'react-dom/client';
import '../shared/brand.css';
import './home.css';
import { shortDay, useJson } from '../shared/ui';
import { Footer, Header, IArrow, IChev } from '../shared/brand';

// 새 첫 화면: 올팍 길잡이 전체 소개. 도구 4개 → 지금 올림픽공원(실제 자료) → 실제 화면 → 자료 출처 한 줄.
// 숫자·공연·습득물은 모두 그날 자료에서 계산한다.
type Courses = { month: string; centers: { n: number }[]; classes: { tg: string; hide?: number }[] };
type Rent = { events: { d: string; v: string; t: string; s: string }[] };
type Lost = { items: { id: string; d: string; item: string; place: string; back: number; police: string }[] };

const todayKST = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
const daysAgo = (iso: string, today: string) => Math.round((Date.parse(today) - Date.parse(iso)) / 86400e3);

const Ic = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
const ICON = {
  school: <Ic><path d="M3 10l9-5 9 5-9 5-9-5z" /><path d="M7 12.5V17c1.5 1.3 3.2 2 5 2s3.5-.7 5-2v-4.5" /></Ic>,
  class: <Ic><rect x="4" y="4.5" width="16" height="15" rx="2.5" /><path d="M8 9.5h8M8 13h8M8 16.5h5" /></Ic>,
  exit: <Ic><path d="M4 16v-3.2l1.7-4.4A2 2 0 0 1 7.6 7h8.8a2 2 0 0 1 1.9 1.4l1.7 4.4V16M4 16h16M4 16v2M20 16v2M7.5 13h.01M16.5 13h.01" /></Ic>,
  lost: <Ic><circle cx="11" cy="11" r="6.5" /><path d="M16 16l4.5 4.5" /></Ic>,
};

function App() {
  const { data: c } = useJson<Courses>('./data/courses.json');
  const { data: r } = useJson<Rent>('./data/rent.json');
  const { data: l } = useJson<Lost>('./data/lost.json');
  const today = todayKST();
  const mon = c ? `${Number(c.month.slice(5, 7))}월` : '';
  const total = c ? c.centers.reduce((a, x) => a + x.n, 0) : null;
  const kids = c ? c.classes.filter((x) => !x.hide && (x.tg === 'kids' || x.tg === 'teen')).length : null;
  const shows = r ? r.events.filter((e) => e.v === 'dome' && e.s && e.s >= '14:00' && e.d >= today) : [];
  const keep = l ? l.items.filter((x) => !x.back && !x.police && daysAgo(x.d, today) <= 30) : [];

  const tools = [
    { href: './school/', ic: ICON.school, who: '학부모', name: '운동반 찾기', what: '학교 이름만 넣으면 수업 끝나고 다닐 수 있는 반만 골라 드려요.', stat: kids != null ? <><b>{kids}</b>개 어린이·청소년 반 · {mon}</> : null, go: '우리 학교로 찾기' },
    { href: './class/', ic: ICON.class, who: '운동 시작하려는 누구나', name: '강좌 고르기', what: '올림픽수영장·일산·분당 강좌를 요일·시간·수강료로 한 번에 비교해요.', stat: total != null ? <><b>{total}</b>개 반 · {mon}</> : null, go: '강좌 둘러보기' },
    { href: './exit/', ic: ICON.exit, who: 'KSPO DOME 공연 보러 갈 때', name: '퇴장 길잡이', what: '공연 끝나고 언제 나가야 덜 막히는지, 지하철 막차까지 알려 드려요.', stat: shows[0] ? <>다음 공연 <b>{shortDay(shows[0].d)}</b> {shows[0].s}</> : null, go: '퇴장 시간 보기' },
    { href: './lost/', ic: ICON.lost, who: '공원에서 물건을 잃어버렸을 때', name: '분실물 찾기', what: '안내센터가 보관 중인 물건을 종류·장소로 바로 찾아요.', stat: l ? <>지금 보관 중 <b>{keep.length}</b>개</> : null, go: '분실물 찾기' },
  ];
  const recentLost = l ? [...l.items].sort((a, b) => b.d.localeCompare(a.d)).slice(0, 4) : [];
  const lostSt = (x: Lost['items'][number]) => (x.back ? '주인 찾음' : x.police ? '경찰서로 넘어감' : daysAgo(x.d, today) > 30 ? '' : '보관 중');
  // 같은 공연이 며칠 이어지면 한 줄로(첫날~마지막 날)
  const runs: { d: string; to: string; s: string; t: string }[] = [];
  shows.forEach((e) => { const p = runs[runs.length - 1]; if (p && p.t === e.t) p.to = e.d; else runs.push({ d: e.d, to: e.d, s: e.s, t: e.t }); });

  return (
    <div className="hub">
      <Header />

      <section className="hhero">
        <div className="wrap">
          <h1>올림픽공원 갈 때<br />필요한 건 여기서</h1>
          <p className="lead">아이 운동반부터 공연 뒤 퇴장, 잃어버린 물건까지. 가입 없이 바로 찾아요.</p>
        </div>
      </section>

      <section className="tools">
        <div className="wrap">
          <ul className="tgrid">
            {tools.map((t) => (
              <li key={t.href}>
                <a className="tcard" href={t.href}>
                  <span className="tic">{t.ic}</span>
                  <span className="twho">{t.who}</span>
                  <b className="tname">{t.name}</b>
                  <span className="twhat">{t.what}</span>
                  <span className="tstat num">{t.stat ?? ' '}</span>
                  <span className="tgo">{t.go}<IArrow /></span>
                </a>
              </li>
            ))}
          </ul>
        </div>
      </section>

      <section className="now">
        <div className="wrap">
          <h2>지금 올림픽공원</h2>
          <div className="ncols">
            <div className="nbox">
              <div className="nhead"><b>다가오는 KSPO DOME 공연</b><a href="./exit/">퇴장 시간 보기<IChev /></a></div>
              <ul>
                {runs.slice(0, 4).map((e) => (
                  <li key={e.d + e.s}><a href="./exit/"><span className="nd num">{shortDay(e.d)}<small>{e.to !== e.d ? `~${Number(e.to.slice(8, 10))}일` : e.s}</small></span><span className="nt">{e.t}</span></a></li>
                ))}
                {r && shows.length === 0 && <li className="empty">잡힌 저녁 공연이 없어요</li>}
              </ul>
            </div>
            <div className="nbox">
              <div className="nhead"><b>최근 들어온 분실물</b><a href="./lost/">전체 보기<IChev /></a></div>
              <ul>
                {recentLost.map((x) => (
                  <li key={x.id}><a href={`./lost/#${encodeURIComponent(`i=${x.id}`)}`}><span className="nd num">{shortDay(x.d)}</span><span className="nt">{x.item}<small>{x.place}</small></span>{lostSt(x) && <em className={`nst${x.back || x.police ? ' off' : ''}`}>{lostSt(x)}</em>}</a></li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      </section>

      <section className="shots">
        <div className="wrap">
          <h2>이렇게 찾아 드려요</h2>
          <div className="srow">
            {[
              ['./school/', 'img/shot-school.webp', '운동반 찾기', '하교 시각에 맞춰 다닐 수 있는 반만'],
              ['./class/', 'img/shot-class.webp', '강좌 고르기', '요일·시간·수강료로 한 번에'],
              ['./exit/', 'img/shot-exit.webp', '퇴장 길잡이', '출구에서 기다리는 시간까지'],
              ['./lost/', 'img/shot-lost.webp', '분실물 찾기', '종류·장소로 바로'],
            ].map(([href, src, name, cap]) => (
              <a key={href} className="shot" href={href}>
                <span className="phone"><img src={src} alt={`${name} 화면`} loading="lazy" width="390" height="560" /></span>
                <b>{name}</b><span>{cap}</span>
              </a>
            ))}
          </div>
        </div>
      </section>

      <section className="trust">
        <div className="wrap">
          <p>교육부 NEIS, 한국체육산업개발, 서울교통공사가 공개한 공식 자료로 찾아 드려요.</p>
        </div>
      </section>

      <Footer />
    </div>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
