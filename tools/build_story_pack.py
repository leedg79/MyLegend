"""Story pack zip for the device (not for the public repo): data/ = engine/story_data, assets/ = approved CG/portraits.

    python tools/build_story_pack.py HANDOFF.zip OUT.zip
"""
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'engine' / 'story_data'
src, out = sys.argv[1], sys.argv[2]
n = a = 0
with zipfile.ZipFile(out, 'w', zipfile.ZIP_DEFLATED) as z:
    for p in sorted(DATA.rglob('*')):
        if p.is_file() and p.suffix in ('.json', '.md'):
            z.write(p, 'data/' + p.relative_to(DATA).as_posix())
            n += 1
    with zipfile.ZipFile(src) as h:
        for info in h.infolist():
            if info.filename.startswith('assets/') and not info.is_dir():
                z.writestr(info.filename, h.read(info))
                a += 1
print('data', n, 'assets', a, Path(out).stat().st_size)
