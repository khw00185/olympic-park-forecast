import { StrictMode, useEffect, useRef, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './module.css';

/** 공사 담당자용: 수강신청 페이지에 카드를 붙이는 법 + 실제 카드 미리 눌러 보기 */
const ORIGIN = location.origin;
const IFRAME = `<iframe src="${ORIGIN}/card/" title="학교 끝나고 갈 수 있는 반 찾기" style="width:100%;max-width:480px;height:460px;border:0" loading="lazy"></iframe>`;
const LINK = `<a href="${ORIGIN}/school/?embed=1">학교 끝나고 갈 수 있는 반 찾기</a>`;

function Code({ label, code }: { label: string; code: string }) {
  const [ok, setOk] = useState(false);
  const copy = async () => { try { await navigator.clipboard.writeText(code); setOk(true); setTimeout(() => setOk(false), 1500); } catch { /* 복사 못 하면 직접 고르기 */ } };
  return (
    <div className="code">
      <div className="codeh"><span>{label}</span><button type="button" onClick={copy}>{ok ? '복사됨' : '복사'}</button></div>
      <pre><code>{code}</code></pre>
    </div>
  );
}

function App() {
  const fr = useRef<HTMLIFrameElement>(null);
  const [h, setH] = useState(460);
  useEffect(() => {
    const on = (e: MessageEvent) => { if (e.source === fr.current?.contentWindow && e.data?.type === 'school-card-height') setH(Math.max(320, Math.ceil(e.data.height))); };
    addEventListener('message', on); return () => removeEventListener('message', on);
  }, []);
  return (
    <main className="mod">
      <p className="eyebrow">수강신청 페이지 담당자께</p>
      <h1>이 한 줄만 붙이면<br />됩니다</h1>

      <Code label="카드로 붙이기 (iframe 한 줄)" code={IFRAME} />
      <Code label="링크로 붙이기" code={LINK} />
      <p className="note">수강신청 페이지엔 작은 카드 하나만 붙습니다. 누르면 결과는 따로 된 페이지에서 열리고, 수강신청 페이지는 길어지지 않습니다.</p>

      <section className="flow">
        <div className="fb line">수강신청 페이지: 작은 카드 하나</div>
        <div className="fa">↓ 반 찾기</div>
        <div className="fb fill">결과 페이지: 갈 수 있는 반</div>
        <div className="fa">↓</div>
        <div className="fb line">수강신청 페이지로 바로 연결</div>
      </section>

      <h2>직접 눌러 보기</h2>
      <p className="sub">아래가 실제 카드예요. 학교와 학년을 넣고 반 찾기를 눌러 보세요.</p>
      <div className="live">
        <iframe ref={fr} src="../card/" title="학교 끝나고 갈 수 있는 반 찾기" style={{ height: h }} />
      </div>

      <h2>붙인 모습 예시</h2>
      <figure className="ex">
        <img src="./example.png" alt="수강신청 페이지에 카드를 붙이고 반 찾기를 누르면 결과 페이지가 열리는 예시" width="1216" height="1305" loading="lazy" />
        <figcaption>예시 그림이에요. 실제 페이지 모습과 다를 수 있어요.</figcaption>
      </figure>

      <h2>결과 페이지가 쓰는 자료</h2>
      <div className="two">
        <div><b>강좌 파일</b><span>매달 올리시는 그대로</span></div>
        <div><b>NEIS 공개 API</b><span>교육부 학사일정·시간표</span></div>
      </div>

      <h2>추가로 필요 없는 것</h2>
      <div className="three">
        <div><i>✕</i>로그인</div>
        <div><i>✕</i>개인정보 수집</div>
        <div><i>✕</i>서버·DB</div>
      </div>
    </main>
  );
}

createRoot(document.getElementById('root')!).render(<StrictMode><App /></StrictMode>);
