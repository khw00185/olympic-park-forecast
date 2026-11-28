// 원천 자료가 없는 규칙·상수는 모두 여기 한 곳에 둔다(화면 파일에 숫자를 직접 쓰지 않음). 각 값 옆에 출처·근거.
// 날마다 바뀌는 값(일정·예보·사람 수)은 여기 두지 않는다: public/data-v2.js·v5.json(파이프라인)에서 읽는다.
export const CONFIG = {
  /** 한 시간 올림픽공원역(5호선) 내리는 사람 단계: 300명 미만 한산, 500명 미만 보통, 그 이상 붐빔.
   * 근거: 2024~25 OA-12921 시간대 분포를 보고 정한 표시 규칙(운영 판단값, 원천 자료 없음). */
  CUT: [300, 500] as [number, number],
  /** 옛 화면(today-v1·시간대) '몰림' 기준: 한 시간 500명 이상(CUT[1]과 같은 값) */
  RUSH: 500,
  /** 귀가 시각 = 돔 공연 시작 + 3시간. 근거: 2025 OA-12921 검증, 40일 중 28일 정확·40일 모두 1시간 안쪽 */
  RET_OFFSET_H: 3,
  /** '어느 역으로' 하루 타는 사람이 평소보다 이만큼 이상 늘면 붐빔(운영 판단값) */
  STN_BUSY: 2000,
  /** KSPO DOME에서 역까지 걸어서. 출처: OpenStreetMap 도보 경로(routing.openstreetmap.de), 2026-11-28 1회씩 측정,
   * 돔 건물 지점 기준이라 출구·걸음에 따라 다름. 자동 갱신 원천 없음 */
  WALK: { mc: { min: 25, km: 1.9 }, op: { min: 10, km: 0.7 } },
  /** 날짜 칩 개수(오늘부터) */
  DAY_CHIPS: 8,
  /** '지금 주차' 칸. 숫자·분모·주차장 이름은 공사 공식 페이지(parking.do)의 문구
   * '실시간 주차대수(동2문·남2문·북2문): N 대 주차 중 / M대 가능'에서 그때그때 읽는다(분모를 여기 적지 않음).
   * 두 주소 모두 Access-Control-Allow-Origin: * 라 브라우저에서 직접 부른다. 응답에 갱신 시각이 없어 읽은 시각을 보인다.
   * LIVE: 숫자가 '주차 중'인지 수집 로그(parking-log 브랜치)로 확인될 때까지 false. 미리보기는 주소 끝에 ?pk=1.
   * LV: 이용률 % 경계(이상이면 다음 단계). 출처: 같은 페이지 범례 '50% 이상 다소혼잡, 70% 이상 혼잡, 90% 이상 만차'. */
  PARKING: {
    LIVE: false,
    PAGE: 'https://www.ksponco.or.kr/online/main/parking.do',
    API: 'https://www.ksponco.or.kr/online/main/parkingorsApi.do?apiKey=PARKING21803504',
    LV: [50, 70, 90] as [number, number, number],
    LVN: ['여유', '보통', '혼잡', '만차'],
  },
} as const;
