# 보안 안내

## 비밀값 규칙
- 비밀값은 두 곳에만 둔다. (1) GitHub 저장소 Secret `DATA_GO_KR_KEY` (2) Cloudflare Worker 비밀값 `ANTHROPIC_API_KEY` (`npx wrangler secret put ANTHROPIC_API_KEY`).
- 브라우저로 내려가는 파일(`public/`)에는 키·토큰이 없다. AI 키는 Worker 안에서만 쓰이고, 사이트는 Worker 주소만 안다(`public/config.js`, 주소는 비밀이 아님).
- `wrangler.toml` 에는 자리표시자만 둔다. 로컬 개발용 `.dev.vars` 는 `.gitignore` 대상이다.

## 공개하면 안 되는 것
- `data/raw`(원본 덤프, 약 87MB)와 `pipeline/fetched/`(시험용 캐시)는 저장소에 넣지 않는다. 검증을 통과한 API 응답만 `pipeline/last_good/`에 커밋하며, 키는 응답에 포함되지 않는다(점검 스크립트가 확인). 파이프라인 입력은 `pipeline/inputs/` 의 집계·추린 파일뿐이며 개인정보가 없다(`pipeline/INPUTS.md`).
- 키·`.env`·`*.pem` 은 커밋 금지.

## 점검
- `python -I scripts/check_secrets.py` 가 작업 트리와 git 이력에서 키 형태 문자열(Anthropic, GitHub, AWS, Google, data.go.kr serviceKey 등)과 금지 경로를 찾는다. 걸리면 종료코드 1.
- 공개 저장소를 만들기 직전과 매일 빌드(`daily.yml`)에서 실행한다. 사용 전 `cp scripts/pre-commit .git/hooks/pre-commit` 로 커밋 훅으로 걸 수 있다.

## 키가 새었을 때
1. 즉시 해당 키를 폐기·재발급(data.go.kr 마이페이지 / Anthropic 콘솔).
2. 저장소에서 지우는 것만으로는 이력에 남으므로, 새 키로 교체하는 것이 우선이다. 필요하면 `git filter-repo` 로 이력을 정리.
3. Secret 과 Worker 비밀값을 새 키로 교체.

## Worker 남용 방지
출처(Origin) 제한(CORS), 입력 200자, IP당 분당 3회, 전체 하루 300회 상한. KV 방식이라 동시 요청에서 상한이 몇 건 넘을 수 있다. AI 비용 상한은 Anthropic 콘솔의 월 한도로도 걸어 두는 것을 권한다.
