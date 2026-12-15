"""Real story-mode career for the acceptance tests: Las Palmas, 2 seasons (104 weeks), one save per week.

    python tools/story_season_run.py [OUT_DIR]      (default /tmp/legend_story_snap, about 5 minutes)

Test setup only: free-mode attributes 85 (user plan: about 85 at the start) and a first-team call-up in week 1, so the hero actually plays first-team
matches (debut, cups, top-scorer race). Everything else is the normal game.
"""
import json
import os
import sys
import time
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / 'engine'), str(ROOT / 'engine' / 'v44' / 'engine')]
os.chdir(ROOT / 'engine')
import web_bridge as wb  # noqa: E402

OUT = Path(sys.argv[1] if len(sys.argv) > 1 else '/tmp/legend_story_snap')
FIELDS = 'touch dribble kick shooting heading tackle step vision decisions concentration composure creativity leadership pace acceleration agility strength stamina recovery jump'.split()
NEW = dict(name='김경헌', pos1='ST', pos2='AM', nation='대한민국', club='club-69347063ef05', birthday='2002-03-04', seed='season1',
           height=173, weight=60, foot_right=5, foot_left=3, story_mode='las_palmas', attrs={k: 85 for k in FIELDS})
OUT.mkdir(parents=True, exist_ok=True)
st, txt, _ = wb.post('new', json.dumps(NEW))
assert st == 200, txt
(OUT / 'w000.json').write_text(wb._text)
t = time.time()
for i in range(1, 105):
    if i == 1:
        wb._state['career_market']['tier'] = 2
        wb._text = wb._dump(wb._state)
    st, txt, _ = wb.post('advance', '{}')
    assert st == 200, txt[:300]
    (OUT / f'w{i:03d}.json').write_text(wb._text)
    d = wb._state
    print(i, d['career']['social']['day'], round(time.time() - t), sum(1 for h in d['career']['history'] if h.get('tier') == 2), flush=True)
