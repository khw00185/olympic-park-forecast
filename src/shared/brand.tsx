import type { ReactNode } from 'react';
import site from '../../site.config.json';

/** 로고: 출발점에서 목적지(노란 점)까지 이어지는 길. */
export const Mark = () => (
  <svg viewBox="0 0 30 30" aria-hidden="true">
    <rect width="30" height="30" rx="9" fill="#1f5eff" />
    <path d="M9 21.5c0-8 12-4.500 12-12.500" fill="none" stroke="#fff" strokeWidth="2.6" strokeLinecap="round" />
    <circle cx="9" cy="21.500" r="2.300" fill="#fff" />
    <circle cx="21" cy="9" r="3.400" fill="#ffb81c" stroke="#1f5eff" strokeWidth="1.200" />
  </svg>
);

// 선 아이콘: 24 격자, 굵기 1.8, 둥근 끝. 이 두 화면의 아이콘은 모두 이 규칙으로 직접 그린 것.
const I = ({ children }: { children: ReactNode }) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">{children}</svg>
);
export const ISearch = () => <I><circle cx="11" cy="11" r="6.500" /><path d="M16 16l4.500 4.500" /></I>;
export const IArrow = () => <I><path d="M5 12h14M13 6l6 6-6 6" /></I>;
export const IOut = () => <I><path d="M14 5h5v5M19 5l-8 8M17 14v4a1 1 0 0 1-1 1H6a1 1 0 0 1-1-1V8a1 1 0 0 1 1-1h4" /></I>;
export const ICheck = () => <I><path d="M5 12.500l4.500 4.500L19 7.500" /></I>;
export const ISchool = () => <I><path d="M3 10l9-5 9 5-9 5-9-5z" /><path d="M7 12.500V17c1.500 1.300 3.200 2 5 2s3.500-.700 5-2v-4.500M21 10v5" /></I>;
export const IClock = () => <I><circle cx="12" cy="12" r="8.500" /><path d="M12 7.500V12l3 2" /></I>;
export const ICal = () => <I><rect x="4" y="5.500" width="16" height="14.500" rx="2.500" /><path d="M4 10h16M8.500 3.500v4M15.500 3.500v4" /></I>;
export const IData = () => <I><ellipse cx="12" cy="6.500" rx="7" ry="3" /><path d="M5 6.500v5.500c0 1.700 3.100 3 7 3s7-1.300 7-3V6.500M5 12v5.500c0 1.700 3.100 3 7 3s7-1.300 7-3V12" /></I>;
export const IChev = () => <I><path d="M9 5l7 7-7 7" /></I>;

export function Header({ home = './', school = './school/', here }: { home?: string; school?: string; here?: 'school' }) {
  return (
    <header className="bhead">
      <div className="wrap">
        <a className="logo" href={home} aria-label={`${site.name} 첫 화면`}><Mark />{site.name}</a>
        <nav>
          {here !== 'school' && <><a href="#how">이용 방법</a><a href="#trust">자료 출처</a><a href="#more">다른 도구</a></>}
          {here === 'school' ? <a href={home}>첫 화면</a> : <a className="go" href={school}>운동반 찾기</a>}
        </nav>
      </div>
    </header>
  );
}

const K = 'https://www.ksponco.or.kr';
export function Footer({ base = './', built }: { base?: string; built?: string }) {
  return (
    <footer className="bfoot">
      <div className="wrap">
        <div className="cols">
          <div>
            <a className="logo" href={base}><Mark />{site.name}</a>
            <p style={{ marginTop: 12 }}>공공데이터로 만든 시민 서비스예요. 학교 시간표와 스포츠센터 강좌표를 이어서, 아이가 실제로 갈 수 있는 반을 보여 드려요.</p>
          </div>
          <div>
            <h3>이 사이트의 도구</h3>
            <ul>
              <li><a href={`${base}school/`}>학교 맞춤 운동반</a></li>
              <li><a href={`${base}class/`}>조건으로 강좌 고르기</a></li>
              <li><a href={`${base}exit/`}>공연 뒤 퇴장 길잡이</a></li>
              <li><a href={`${base}rent/`}>대관 날짜 고르기</a></li>
              <li><a href={`${base}lost/`}>분실물 찾기</a></li>
            </ul>
          </div>
          <div>
            <h3>수강 신청·공식 안내</h3>
            <ul>
              <li><a href={`${K}/spm`} target="_blank" rel="noopener">스포츠센터 수강신청<IOut /></a></li>
              <li><a href="https://open.neis.go.kr" target="_blank" rel="noopener">교육부 NEIS 교육정보 개방 포털<IOut /></a></li>
              <li><a href="https://www.data.go.kr" target="_blank" rel="noopener">공공데이터포털<IOut /></a></li>
              <li><a href="https://github.com/khw00185/olympic-park-forecast" target="_blank" rel="noopener">소스 코드<IOut /></a></li>
            </ul>
          </div>
        </div>
        <p className="note">
          <b>공공데이터 활용 서비스</b> · 한국체육산업개발이나 교육부가 운영하는 공식 서비스가 아니에요. 수강 신청과 정확한 모집 내용은 각 센터 공식 안내에서 확인해 주세요.
          {built && <> 강좌 자료 확인 {built}.</>}
        </p>
      </div>
    </footer>
  );
}
