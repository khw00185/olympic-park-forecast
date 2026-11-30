# 올팍 길잡이

한국체육산업개발(공사)이 연 공공데이터로 만든 시민용 웹 서비스입니다. 화면은 셋입니다.

| 주소 | 하는 일 | 쓰는 자료 | 새로 받는 때 |
|---|---|---|---|
| `/` | 첫 화면: 두 서비스로 가는 버튼, 공사 공식 서비스 바로가기 | 아래 두 JSON | - |
| `/class/` | **강좌 고르기**: 센터(올림픽수영장·일산·분당)를 고르고 요일 횟수·시간대·대상·월 수강료로 다음 달 반을 거름. 지난달과 달라진 반(새 반·수강료·요일·시간) 표시. 올림픽수영장은 KSPO DOME·티켓링크 라이브 아레나 공연 날을 수업일에 표시 | 공공데이터포털 파일 15101610·15114776·15118652(강좌), 15144839(종목 코드), 15147992(종목 소개), 올림픽공원 홈페이지 공연 월별 목록 | 매일(파일은 공사가 매달 23일 무렵 다음 달 분을 올림) |
| `/lost/` | **분실물 찾기**: 습득물을 물건 한 줄씩 품목·기간·검색어로 찾고, 보관 중이면 안내센터 전화, 1개월이 지났거나 이관됐으면 LOST112로 | 공사 유실물센터 게시판(bid=0051) 공고 글의 표. 같은 내용의 오픈API 15038496 은 문화데이터광장 키가 있으면 함께 씀 | 매일(새 글만) |

`/data/courses-latest.csv` 는 세 센터 강좌를 한 형식(센터·강좌번호·서브번호·개설월·시작일·종료일·종목·강좌명·시작시각·끝시각·요일·대상·정원·월수강료·신청링크)으로 정리한 표입니다. 공사가 그대로 다시 올릴 수 있게 만들었습니다.

## 구조

- 정적 사이트(Vite + React, `base: './'` 라 어느 하위 경로에 올려도 동작). 서버·DB 없음.
- `pipeline/hub/` 파이썬(표준 라이브러리만):
  - `fetch_courses.py` 공공데이터포털 파일 내려받기(로그인 불필요, 요청 사이 3~5초). 원본 CSV 는 저장소에 올리지 않음.
  - `fetch_events_hub.py` 홈페이지 공연 목록(이번 달·다음 달).
  - `fetch_lost.py` 유실물센터 새 글(이미 받은 글은 다시 안 받음). 처음 한 번은 `--all`.
  - `build_courses.py`, `build_lost.py` 화면 자료(`public/data/*.json`, CSV) 만들기. 정리 규칙은 각 파일 맨 위에 적음.
- `.github/workflows/daily.yml` 매일 KST 06:23 위 순서로 돌고, 바뀐 게 있으면 커밋 후 `pages.yml` 로 Cloudflare Pages(무료)에 배포. 받기가 실패하면 이전 자료를 그대로 둠.

## 손으로 돌리기

```sh
npm ci
python -I pipeline/hub/fetch_courses.py
python -I pipeline/hub/fetch_events_hub.py
python -I pipeline/hub/fetch_lost.py        # 처음엔 --all
python -I pipeline/hub/build_courses.py
python -I pipeline/hub/build_lost.py
npm run build && npm run preview
```

## 비용·운영

- 무료: GitHub Actions(공개 저장소), Cloudflare Pages 무료 플랜. 키 없이 돈다.
- 선택: 저장소 Secrets 에 `CULTURE_SERVICE_KEY`(문화데이터광장)를 넣으면 유실물 오픈API 도 씀.
- 배포에 필요한 Secrets: `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`.

## 공개 자료의 한계(공사에 추가 개방을 요청할 거리)

- 강좌: 잔여석·접수 인원이 없음(정원만 있음). 반마다 신청 주소가 없고 세 파일 모두 `https://www.ksponco.or.kr/spm` 하나. 센터마다 칸 이름·날짜 형식이 다름(일산 '시작월'은 개설 월이 아님: 18,036행 모두 22~26일 날짜, 시작종료일자 첫 달과 같은 행 4,215개).
- 유실물: 오픈API는 문화데이터광장 키가 필요하고 본문이 HTML 이라 물건 한 줄씩 쓰려면 표를 다시 풀어야 함.
