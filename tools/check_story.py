"""Story data validator (no game state needed).

    python tools/check_story.py            # summary + every error/warning
    python tools/check_story.py --errors   # errors only (exit code 1 if any)
    python tools/check_story.py --data PATH --ext PATH   # check another copy (e.g. a new script before copying it in)

Checks: JSON syntax (UTF-8), duplicate event ids, file name = event_id, required keys, prerequisites and trigger
references, unknown condition types (fail closed), speakers and characters, choice ids/targets, adult-romance age
guard, quest reward rules (100~300 TP, 50 steps, fixed-result cap, unique reward keys), CG/fixed-match references,
fictional roster attributes, real-player DB ids, duplicate-incident groups, runtime enable list.
"""
import argparse
import collections
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / 'engine'), str(ROOT / 'engine' / 'v44' / 'engine')]

from story_engine import loader  # noqa: E402


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--data', default=str(loader.DATA))
    ap.add_argument('--ext', default=str(loader.EXT))
    ap.add_argument('--errors', action='store_true')
    a = ap.parse_args()
    cat = loader.Catalog(a.data, a.ext)
    s = cat.summary()
    print(f"events {s['events']} · triggers {s['adapter']} · characters {s['characters']} · quests {s['quests']} · "
          f"fixed matches {s['fixed_matches']} · enabled {len(s['enabled'])} · errors {s['errors']} · warnings {s['warnings']}")
    by = collections.Counter((i['level'], i['code']) for i in cat.issues)
    for (lv, code), n in sorted(by.items()):
        print(f'  {lv:7} {code:32} {n}')
    for i in cat.issues:
        if a.errors and i['level'] != 'error':
            continue
        print(f"{i['level']:7} {i['code']:28} {i['where']}: {i['msg']}")
    return 1 if s['errors'] else 0


if __name__ == '__main__':
    sys.exit(main())
