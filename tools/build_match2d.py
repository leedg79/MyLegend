"""LEGEND 2D 경기 엔진(legend49)을 브라우저용으로 dev/app/match2d/engine/ 에 복사한다.

    python tools/build_match2d.py [엔진 폴더(기본 /home/claude/legend49)]

- *.bak*, 스크립트, 문서는 제외
- node:fs 로 읽던 knowledge34.json 은 data/knowledge34.mjs(export default)로 바꿔 import
- process.env 는 shim.mjs 가 대신 채운다
"""
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
SRC = Path(sys.argv[1]) if len(sys.argv) > 1 else Path('/home/claude/legend49')
OUT = ROOT / 'dev' / 'app' / 'match2d' / 'engine'
SKIP = re.compile(r'\.bak|^README|\.md$|^scripts$|\.log$')


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    n = 0
    for p in sorted(SRC.rglob('*')):
        rel = p.relative_to(SRC)
        if p.is_dir() or any(SKIP.search(x) for x in rel.parts) or p.suffix not in ('.mjs', '.json'):
            continue
        dst = OUT / rel
        dst.parent.mkdir(parents=True, exist_ok=True)
        if rel.as_posix() == 'data/knowledge34.json':
            data = json.loads(p.read_text(encoding='utf-8'))
            dst.with_suffix('.mjs').write_text('export default ' + json.dumps(data, separators=(',', ':')) + ';\n', encoding='utf-8')
            continue
        t = p.read_text(encoding='utf-8')
        t = t.replace("import fs from 'node:fs';\n", '')
        t = re.sub(r"JSON\.parse\(fs\.readFileSync\(new URL\('\.\./data/knowledge34\.json',import\.meta\.url\)\)\)", '__KNOW', t)
        if '__KNOW' in t:
            depth = '../'
            t = f"import __KNOW from '{depth}data/knowledge34.mjs';\n" + t
        if 'node:' in t or 'readFileSync' in t:
            raise SystemExit(f'node API left in {rel}')
        dst.write_text(t, encoding='utf-8')
        n += 1
    print(f'match2d engine: {n} files -> {OUT.relative_to(ROOT)}')


if __name__ == '__main__':
    main()
