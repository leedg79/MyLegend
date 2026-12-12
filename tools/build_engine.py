"""engine/ 폴더의 파이썬 엔진과 DB를 app/engine.zip 하나로 묶는다.

엔진(.py)이나 DB를 고친 뒤에는 반드시 다시 실행:  python tools/build_engine.py
"""
import hashlib
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = ROOT / 'engine'
OUT = ROOT / 'app' / 'engine.zip'
SKIP_DIRS = {'__pycache__'}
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


if __name__ == '__main__':
    main()
