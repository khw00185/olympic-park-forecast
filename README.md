# 올림픽공원 붐빔예보

서비스 이름은 `site.config.json` 한 곳에서만 바꾼다(모든 화면 머리·문서 제목·HTML title 에 반영).

올림픽공원 하루 인파를 미리 알려 주는 정적 웹사이트(React + Vite + TypeScript)와 그 데이터 빌드 파이프라인입니다. 관람객과 운영자는 주소가 따로입니다.

- 관람객 `./` : 오늘 · 시간대 · 공연 · 공연 상세 · 역·귀가 · 질문하기 · 더보기 · 얼마나 맞나
- 운영자 `./ops/` : 알림판 · 달력 · 날짜 상세 · 급증 감지 · 공연 날 결과 · 빈 날 우선순위 · 일정 입력 · 예측 오차
- 화면은 빌드에 숫자를 굽지 않고 실행 중에 `public/data-v2.js`·`status.json`·`config.js` 를 읽는다. 파이프라인이 자료만 바꿔도 화면이 따라 바뀐다.
- 개발: `npm ci` → `npm run dev` / 빌드: `npm run build`(결과 `dist/`) / 점검: `python -I scripts/verify_react.py`(모든 화면 × 340~1920px 8폭, 가로 넘침·콘솔 오류·AI 질문 대체 시험, 스크린샷)
- 공개 JSON: `public/forecast.json` (예보 8일 + 달력 + 성적표 요약)

## AI 질문 칸
- `config.js` 의 `ASK_WORKER_URL` 이 있으면 Cloudflare Worker(중계)에 묻고, 비었거나 Worker 가 꺼졌거나 상한(하루 전체 상한, IP당 분당 3회) 초과면 예시 답 3개로 대체한다.
- 배포 때는 저장소 Variables 의 `ASK_WORKER_URL` 만 넣으면 `pages` 워크플로가 `dist/config.js` 를 만들어 붙인다.
- Worker 배포: Actions > `worker-deploy` 수동 실행(wrangler login 불필요). Secrets `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, (나중에) `ANTHROPIC_API_KEY`. KV·허용 주소는 러너 안에서 채운다.

## 데이터 출처
| 번호 | 내용 | 용도 |
|---|---|---|
| OA-12914 (서울 열린데이터광장) | 지하철 역별 승하차 인원 | 인파 예측의 기준(올림픽공원·몽촌토성·한성백제역) |
| 15143845 (data.go.kr, 서울교통공사) | 시간대별 승하차 | 도착·귀가 시간대 |
| 15101610 / 15110953 | 수영장·스포츠센터 강좌 | 시설 이용 정원 |
| 15090715 | 올림픽공원 핫뉴스 | 공지 |
| 15138735 | 입출차 정보(2024-07) | 주차 곡선(고정값) |
| 3037877 공연정보, 3074924 입장객, 15168686 실시간 주차, 15015212 대관 | 오픈API | 수집기 자리표만 있음(활용신청·명세 확인 후 연결) |
| Open-Meteo | 날씨 | 시연용 과거 기록 |

입력 파일 목록과 크기: `pipeline/INPUTS.md`

## 매일 빌드 방식
1. `daily.yml`이 하루 두 번, 정각을 피해 KST 03:17·15:17(UTC 18:17·06:17)과 수동 실행으로 돈다.
2. `pipeline/fetchers/fetch_all.py`가 `DATA_GO_KR_KEY`로 API를 부른다. 임시 파일에 받아 HTTP 200과 형식(JSON/XML, API 오류 응답 아님)을 확인한 뒤에만 `pipeline/last_good/`의 마지막 정상 파일을 교체하고, 실패하면 이전 파일을 그대로 두고 `pipeline/last_good/status.json`에 상태(HTTP 코드, 오류 종류, 마지막 성공 시각)를 기록합니다. 키가 없으면 '건너뜀'으로 기록합니다.
3. 같은 실행 앞부분에서 `scripts/probe_hosts.py`가 data.go.kr·서울 열린데이터 등 호스트별 HTTP 상태를 실행 요약(Job summary)에 남겨, 해외 러너 IP가 막히는지 볼 수 있습니다.
4. `pipeline/build.py`가 `pipeline/inputs/`의 입력으로 `public/data-v2.js`와 `public/forecast.json`을 다시 만든다. 키 없이도 같은 결과(바이트 동일)가 나온다.
   - 함께 `public/status.json`(build_time, 자료별 기준일, 받기 실패 목록)을 씁니다. 모든 화면 맨 위에 `status.js`가 '자료 기준일 M/D'를 보여 주고, 실패한 자료가 있으면 '일부 자료를 받아오지 못해 M/D 자료로 표시'를 덧붙입니다.
   - 빌드가 오류로 끝나면 이후 단계(점검·커밋)가 실행되지 않아 푸시·배포가 없고, 이미 게시된 파일이 그대로 유지됩니다. 파일은 임시 파일로 쓴 뒤 교체합니다.
5. `scripts/check_secrets.py`로 점검한 뒤 바뀐 `public/` 데이터와 `pipeline/last_good/`만 커밋한다.

자료가 바뀌면 같은 실행에서 `pages` 워크플로를 직접 불러 `npm run build` 결과(`dist/`)를 **Cloudflare Pages**(무료, 프로젝트 `olympic-park-forecast` → https://olympic-park-forecast.pages.dev)로 배포한다. 저장소는 비공개. 관람객 `/`, 운영자 `/ops/`(`public/_redirects`가 `/ops`→`/ops/`), 화면 이동은 `#/…` 주소라 따로 되돌리기 규칙이 필요 없다. 매일 바뀌는 자료 파일은 `public/_headers`로 캐시하지 않는다. 글꼴(Pretendard)만 jsDelivr CDN에서 받는다.

## 배포 순서 (소유자 또는 봇이 나중에 수행)
1. GitHub 비공개 저장소(khw00185/olympic-park-forecast)에 push (push 전 `python -I scripts/check_secrets.py`).
2. Secrets `CLOUDFLARE_API_TOKEN`(Pages·Workers·KV 편집), `CLOUDFLARE_ACCOUNT_ID` 를 넣고 `pages` 워크플로 실행(Pages 프로젝트가 없으면 만든다).
3. Settings > Secrets and variables > Actions에 `DATA_GO_KR_KEY` 추가(없어도 고정 입력으로 동작). API마다 키가 다르면 전용 키 `DATA_GO_KR_KEY_PERFORMANCE`(공연정보 3037877), `DATA_GO_KR_KEY_VISITORS`(운영현황 3074924), `DATA_GO_KR_KEY_RENTAL`(대관 15015212), `DATA_GO_KR_KEY_MEMBERS`(스포츠센터 월회원), `DATA_GO_KR_KEY_WEATHER`(기상청 단기예보)를 넣으면 그쪽을 먼저 씀. Encoding 키(`%` 포함)를 넣어도 자동으로 Decoding 으로 바꿈.
   실시간 주차는 키 없이 공사 공개 주소로 30분마다 `parking-log` 브랜치에 쌓는다(`.github/workflows/parking-log.yml`, `pipeline/fetchers/fetch_parking.py`). 화면 칸은 `src/config.ts` PARKING.LIVE 로 켬(미리보기 주소 끝 `?pk=1`).
4. AI 중계 Worker: Actions > `worker-deploy` 실행 → 출력된 workers.dev 주소를 Variables `ASK_WORKER_URL` 에 넣고 `pages` 재실행. 허용 Origin 은 `https://olympic-park-forecast.pages.dev`. `ANTHROPIC_API_KEY` 가 없으면 Worker 는 '쓰지 않음'으로 답하고 사이트는 예시 답 3개로 대체한다.

## 러너가 막혔을 때의 대비책
data.go.kr나 서울 열린데이터가 해외(GitHub 러너) IP를 막으면 Job summary의 호스트 점검과 API 수집 결과에 `FAIL`/타임아웃이 찍힙니다. 이때는:
1. 매일 한국 IP(소유자 PC 또는 국내 서버)에서 `DATA_GO_KR_KEY=... python -I pipeline/fetchers/fetch_all.py`를 돌립니다(Windows 작업 스케줄러 / cron).
2. 바뀐 `pipeline/last_good/`만 `git add pipeline/last_good && git commit && git push` 합니다(키·원본은 커밋 금지).
3. 푸시 뒤 `daily-build`를 수동 실행하거나 다음 새벽 실행을 기다리면, 러너는 수집이 실패해도 커밋된 마지막 정상 파일로 빌드하고 `status.json`에 실패를 표시합니다.
(서울 열린데이터 수집기는 아직 없고 지하철 입력은 `pipeline/inputs/` 고정본입니다. 같은 방식으로 추가하면 됩니다.)

## 한계
- 기준일이 2026-09-19로 고정된 시연본입니다. 시간대 그림은 사람 수(명/시간)만 쓰고 시간대 배수는 쓰지 않습니다. 주말 기준선과 21~23시 합계는 `pipeline/inputs/hourly_frozen.json` 고정값입니다. 실시간 갱신은 오픈API 4종의 명세 확인과 어댑터 구현 뒤에 가능합니다.
- 공개 역 자료가 4일 늦게 나와 예보는 그만큼 지연된 보정을 씁니다. 돔 공연 날은 범위가 넓습니다(관람객 '얼마나 맞나', 운영자 '예측 오차' 화면).
- AI 답변은 `forecast.json`의 숫자만 근거로 하도록 지시하지만 틀릴 수 있습니다. 하루 300회, IP당 분당 3회 제한이 있고 KV 방식이라 상한이 소폭 넘을 수 있습니다.
- Worker 모델은 `claude-haiku-5-5`(`wrangler.toml`의 `MODEL`). 계정에서 쓸 수 있는 모델 이름인지 배포 시 확인하세요.
- 스케줄 워크플로는 저장소에 60일간 활동이 없으면 GitHub가 멈춥니다(매일 커밋이 있으면 유지).
