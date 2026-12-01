/** 교육부 NEIS 공개 API. 인증키 없이 부르면 한 번에 5줄까지만 주므로, 줄 대신 '전체 건수'를 읽거나 날짜를 좁혀 부른다. */
export type School = { ATPT_OFCDC_SC_CODE: string; SD_SCHUL_CODE: string; SCHUL_NM: string; SCHUL_KND_SC_NM: string; ORG_RDNMA: string; LCTN_SC_NM: string };
const NEIS = 'https://open.neis.go.kr/hub/';
export async function neis<T>(svc: string, q: Record<string, string>): Promise<{ total: number; rows: T[] }> {
  const u = NEIS + svc + '?' + new URLSearchParams({ Type: 'json', pIndex: '1', pSize: '5', ...q });
  const j = await fetch(u).then((r) => r.json());
  const b = j[svc];
  if (!b) return { total: 0, rows: [] };
  return { total: b[0].head[0].list_total_count as number, rows: (b[1]?.row ?? []) as T[] };
}
