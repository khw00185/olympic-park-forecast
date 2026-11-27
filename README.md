# 올팍예보

올림픽공원 하루 인파를 미리 알려 주는 정적 웹사이트(관람객 3화면 + 운영자 3화면)와 그 데이터 빌드 파이프라인입니다. 예보는 올림픽공원역 하루 하차 인원을 "공연 없는 같은 요일 대비 몇 배"와 80% 범위로 보여 줍니다. 성적표 화면(`score.html`)에서 예측이 얼마나 맞았는지 공개합니다.

- 화면: `index`(오늘), `event`(공연별), `return`(귀가), `ops`(운영 보드), `ops-review`(대관 검토), `score`(성적표)
- 공개 JSON: `public/forecast.json` (예보 8일 + 달력 + 성적표 요약)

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
1. `daily.yml`이 매일 KST 05:00(UTC 20:00)과 수동 실행으로 돈다.
2. `pipeline/fetchers/fetch_all.py`가 `DATA_GO_KR_KEY`로 API를 부른다. 키가 없거나 실패하면 건너뛴다.
3. `pipeline/build.py`가 `pipeline/inputs/`의 입력으로 `public/data-v2.js`와 `public/forecast.json`을 다시 만든다. 키 없이도 같은 결과(바이트 동일)가 나온다.
4. `scripts/check_secrets.py`로 점검한 뒤 바뀐 `public/` 데이터만 커밋한다. `public/`이 바뀌면 `pages.yml`이 GitHub Pages로 배포한다(Actions가 만든 푸시는 다른 워크플로를 자동으로 깨우지 않으므로, 배포가 안 되면 `pages.yml`을 수동 실행하거나 daily에서 pages를 직접 호출하도록 고쳐야 합니다. 첫 배포 때 확인하세요).

사이트 화면 파일(HTML/CSS/JS)은 원본 작업 폴더(`ksponco/site`)에서 `python -I scripts/sync_site.py`로 `public/`에 복사합니다(몇 번 실행해도 같은 결과). 모든 주소는 상대 경로라 `https://<계정>.github.io/<저장소>/` 하위 경로에서 동작합니다. 글꼴(Pretendard)만 jsDelivr CDN에서 받습니다.

## 배포 순서 (소유자 또는 봇이 나중에 수행)
1. GitHub에 공개 저장소를 만들고 이 폴더를 push (push 전 `python -I scripts/check_secrets.py`).
2. Settings > Pages > Source를 "GitHub Actions"로 설정, `pages` 워크플로 실행.
3. Settings > Secrets and variables > Actions에 `DATA_GO_KR_KEY` 추가(없어도 고정 입력으로 동작).
4. AI 중계 Worker 배포:
   ```
   cd worker && npm i
   npx wrangler kv namespace create RATE        # 출력된 id를 wrangler.toml 에 기입
   # wrangler.toml 의 ALLOWED_ORIGINS, FORECAST_URL 을 실제 Pages 주소로 교체
   npx wrangler secret put ANTHROPIC_API_KEY
   npx wrangler deploy
   ```
5. `public/config.js`의 `ASK_WORKER_URL`에 배포된 Worker 주소를 넣고 커밋. 비워 두면 질문 상자는 예시 답변 3개만 보여 줍니다.

## 한계
- 기준일이 2026-09-19로 고정된 시연본입니다. 실시간 갱신은 오픈API 4종의 명세 확인과 어댑터 구현 뒤에 가능합니다.
- 공개 역 자료가 4일 늦게 나와 예보는 그만큼 지연된 보정을 씁니다. 돔 공연 날은 범위가 넓습니다(`score.html` 참고).
- AI 답변은 `forecast.json`의 숫자만 근거로 하도록 지시하지만 틀릴 수 있습니다. 하루 300회, IP당 분당 3회 제한이 있고 KV 방식이라 상한이 소폭 넘을 수 있습니다.
- Worker 모델은 `claude-haiku-5-5`(`wrangler.toml`의 `MODEL`). 계정에서 쓸 수 있는 모델 이름인지 배포 시 확인하세요.
- 스케줄 워크플로는 저장소에 60일간 활동이 없으면 GitHub가 멈춥니다(매일 커밋이 있으면 유지).
