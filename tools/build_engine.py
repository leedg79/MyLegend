"""engine/ 폴더의 파이썬 엔진과 DB를 app/engine.zip 하나로 묶는다.

엔진(.py)이나 DB를 고친 뒤에는 반드시 다시 실행:  python tools/build_engine.py
"""
import hashlib
import re
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'engine'
OUT = ROOT / 'app' / 'engine.zip'
SKIP_DIRS = {'__pycache__', 'story_data'}   # 스토리 대본·이벤트 데이터는 공개 저장소·engine.zip에 넣지 않고 기기 팩으로 불러온다
SKIP_SUFFIX = {'.pyc', '.log', '.sqlite'}  # 선수 DB는 공개 저장소에 넣지 않고 기기에서 불러온다


def files():
    for p in sorted(SRC.rglob('*')):
        if p.is_file() and not SKIP_DIRS & set(p.parts) and p.suffix not in SKIP_SUFFIX and p.name != 'save.json':
            yield p


def main():
    OUT.parent.mkdir(exist_ok=True)
    with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED, compresslevel=9) as z:
        for p in files():
            info = zipfile.ZipInfo(p.relative_to(SRC).as_posix(), date_time=(2020, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, p.read_bytes(), compresslevel=9)
    digest = hashlib.sha256(OUT.read_bytes()).hexdigest()[:12]
    (ROOT / 'app' / 'engine-version.txt').write_text(digest + '\n', encoding='utf-8')
    print(f'{OUT.relative_to(ROOT)}  {OUT.stat().st_size / 1e6:.1f} MB  version {digest}')
    stamp()


# 화면 파일(js·css·mjs)에 ?v=빌드번호를 붙여, 앱 새로고침 때 옛 캐시 대신 새 파일을 받게 한다.
STAMP_FILES = ['index.html', 'app/web.js', 'app/worker.mjs']
ASSET = re.compile(r'((?:src|href)="(?:app/[\w.-]+\.(?:js|css)|integration\.(?:js|css)|style\.css|vendor/fflate/fflate\.min\.js))(?:\?v=\w+)?"')
WORKER = re.compile(r"(new Worker\('app/worker\.mjs)(?:\?v=\w+)?'")
IDB = re.compile(r"(from '\./idb\.mjs)(?:\?v=\w+)?'")


def stamp():
    strip = lambda t: IDB.sub(r"\1'", WORKER.sub(r"\1'", ASSET.sub(r'\1"', t)))
    h = hashlib.sha256()
    for p in sorted([*(ROOT / 'app').glob('*.js'), *(ROOT / 'app').glob('*.mjs'), *(ROOT / 'app').glob('*.css'),
                     ROOT / 'index.html', ROOT / 'integration.js', ROOT / 'integration.css', ROOT / 'style.css']):
        h.update(strip(p.read_text(encoding='utf-8')).encode())
    build = h.hexdigest()[:10]
    for name in STAMP_FILES:
        p = ROOT / name
        t = strip(p.read_text(encoding='utf-8'))
        t = ASSET.sub(rf'\1?v={build}"', t)
        t = WORKER.sub(rf"\1?v={build}'", t)
        t = IDB.sub(rf"\1?v={build}'", t)
        p.write_text(t, encoding='utf-8')
    print('assets stamped', build)


if __name__ == '__main__':
    main()
