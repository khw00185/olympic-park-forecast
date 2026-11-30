"""공공데이터포털 파일데이터(로그인 불필요)를 내려받아 data/hub/raw/<번호>.csv 로 둔다(원본 그대로, CP949).
원본 CSV 는 저장소에 올리지 않는다(.gitignore). 실패하면 이전 파일을 그대로 두고 종료코드 0.

  15101610 올림픽수영장 강좌정보 / 15114776 일산스포츠센터 강좌정보 / 15118652 분당스포츠센터 강좌정보
  15144839 스포츠센터 종목정보 / 15147992 스포츠센터 강좌 정보(종목 소개)
요청 사이 3~5초."""
import re, sys, json, time, random, pathlib, urllib.request, urllib.parse

ROOT = pathlib.Path(__file__).resolve().parents[2]
RAW = ROOT / 'data' / 'hub' / 'raw'
IDS = ['15101610', '15114776', '15118652', '15144839', '15147992']
UA = {'User-Agent': 'Mozilla/5.0 (compatible; olympicpark-hub/1.0; public data contest demo)'}


def get(u):
    return urllib.request.urlopen(urllib.request.Request(u, headers=UA), timeout=120)


def nap():
    time.sleep(random.uniform(3, 5))


def fetch(i):
    page = get(f'https://www.data.go.kr/data/{i}/fileData.do').read().decode('utf-8', 'replace')
    mod = re.search(r'수정일</strong>\s*<div class="value">\s*([0-9-]{10})', page)
    ms = re.findall(r"fn_fileDataDown\('(\d+)',\s*'([^']*)',\s*'([^']*)',\s*'(\d+)',\s*'(\d+)'\)", page)
    if not ms:
        raise ValueError('다운로드 버튼 없음')
    pk, dpk, _, sn, _ = ms[0]
    nap()
    q = urllib.parse.urlencode(dict(publicDataPk=pk, publicDataDetailPk=dpk, atchFileId='', fileDetailSn=sn, publicDataTyCode='PR0051'))
    j = json.loads(get('https://www.data.go.kr/tcs/dss/selectFileDataDownload.do?' + q).read().decode('utf-8', 'replace'))
    if not j.get('status'):
        raise ValueError('status false')
    nap()
    r = get('https://www.data.go.kr/cmm/cmm/fileDownload.do?' + urllib.parse.urlencode(dict(atchFileId=j['atchFileId'], fileDetailSn=j['fileDetailSn'], insertDataPrcus='N')))
    b = r.read()
    fn = re.search(r'filename="?([^";]+)', r.headers.get('Content-Disposition', ''))
    name = urllib.parse.unquote(fn.group(1)) if fn else ''
    try:
        name = name.encode('latin1').decode('utf-8')
    except Exception:
        pass
    b.decode('cp949')  # CSV 가 아니면 여기서 실패 -> 이전 파일 유지
    if len(b) < 1000:
        raise ValueError('파일이 너무 작음')
    tmp = RAW / f'{i}.csv.tmp'
    tmp.write_bytes(b)
    tmp.replace(RAW / f'{i}.csv')
    meta = dict(id=i, file=name, bytes=len(b), modified=mod.group(1) if mod else '', fetched=time.strftime('%Y-%m-%d'))
    (RAW / f'{i}.json').write_text(json.dumps(meta, ensure_ascii=False), encoding='utf-8')
    return meta


if __name__ == '__main__':
    sys.stdout.reconfigure(encoding='utf-8')
    RAW.mkdir(parents=True, exist_ok=True)
    # --park: 입출차(15138735, 2024-07 고정 파일)·월별 주차(15131671, 연 1회 갱신)만 받는다(한 달에 한 번이면 충분)
    ids = ['15138735', '15131671'] if '--park' in sys.argv else IDS
    for k, i in enumerate(ids):
        if k:
            nap()
        try:
            print('courses', fetch(i))
        except Exception as e:
            print('courses', i, 'FAIL(이전 파일 유지)', type(e).__name__, e)
