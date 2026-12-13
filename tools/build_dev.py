"""Test build: copy the site into dev/ with its own IndexedDB name so it never touches the main game's saves.

    python tools/build_engine.py && python tools/build_dev.py

Result: dev/ (served at .../MyLegend/dev/). The main game files at the repository root stay as they are.
"""
import json
import shutil
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / 'dev'
FILES = ['index.html', 'integration.js', 'integration.css', 'style.css', 'manifest.webmanifest']
DIRS = ['app', 'icons', 'vendor']
DB_FROM, DB_TO = "'legend-db'", "'legend-db-dev'"


def main():
    if OUT.exists():
        shutil.rmtree(OUT)
    OUT.mkdir()
    for name in FILES:
        shutil.copy2(ROOT / name, OUT / name)
    for name in DIRS:
        shutil.copytree(ROOT / name, OUT / name, ignore=shutil.ignore_patterns('*.sqlite', '__pycache__'))
    changed = 0
    for rel in ('app/idb.mjs', 'app/web.js'):
        p = OUT / rel
        t = p.read_text(encoding='utf-8')
        if DB_FROM not in t:
            raise SystemExit(f'DB name not found in {rel}')
        p.write_text(t.replace(DB_FROM, DB_TO), encoding='utf-8')
        changed += 1
    m = json.loads((OUT / 'manifest.webmanifest').read_text(encoding='utf-8'))
    m['name'] = m['short_name'] = 'LEGEND DEV'
    (OUT / 'manifest.webmanifest').write_text(json.dumps(m, ensure_ascii=False), encoding='utf-8')
    idx = OUT / 'index.html'
    t = idx.read_text(encoding='utf-8')
    t = t.replace('<title>LEGEND</title>', '<title>LEGEND DEV</title>')
    idx.write_text(t, encoding='utf-8')
    left = [p for p in OUT.rglob('*') if p.is_file() and "'legend-db'" in p.read_text(encoding='utf-8', errors='ignore')]
    if left:
        raise SystemExit(f'main DB name still used in {left}')
    print(f'dev/ built ({sum(1 for _ in OUT.rglob("*") if _.is_file())} files, DB legend-db-dev)')


if __name__ == '__main__':
    main()
