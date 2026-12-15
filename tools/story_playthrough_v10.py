"""V38 playthrough: story mode from 2018-07 through the 2021/22 season, playing every eligible scene.

    python tools/story_playthrough_v10.py [WEEKS] [OUT_DIR]     (default 212 weeks, /tmp/legend_v38_run)

Test setup only (same as the V37 season run): attributes 85, first team from week 1. Every eligible event is
played at once with the first option of each choice (CC17: option 1, so the dating branch is exercised).
The Barcelona offer is accepted the week it arrives. Writes a save every 4 weeks and run_log.json.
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
from story_engine import runtime as rt  # noqa: E402

WEEKS = int(sys.argv[1]) if len(sys.argv) > 1 else 212
OUT = Path(sys.argv[2] if len(sys.argv) > 2 else '/tmp/legend_v38_run')
FIELDS = 'touch dribble kick shooting heading tackle step vision decisions concentration composure creativity leadership pace acceleration agility strength stamina recovery jump'.split()
NEW = dict(name='김경헌', pos1='ST', pos2='AM', nation='대한민국', club='club-69347063ef05', birthday='2002-03-04', seed='season1',
           height=173, weight=60, foot_right=5, foot_left=3, story_mode='las_palmas', attrs={k: 85 for k in FIELDS})
BAR = 'club-09c58af5e0ed'
OUT.mkdir(parents=True, exist_ok=True)
log = dict(played=[], errors=[], accepted=None, weeks=[])


def call(path, body):
    st, txt, _ = wb.post(path, json.dumps(body))
    if st != 200:
        raise RuntimeError(f'{path} {st} {txt[:300]}')
    return json.loads(txt) if txt and txt[0] in '{[' else txt


def play_pending():
    for _ in range(40):
        d = wb._state
        pend = (d.get('story') or {}).get('pending') or []
        if not pend:
            return
        eid = pend[0]
        try:
            v = wb._story_get(f'story/event/{eid}') if hasattr(wb, '_story_get') else None
            v = json.loads(v[1]) if isinstance(v, tuple) else v
        except Exception as e:
            v = None
            log['errors'].append([d['career']['social']['day'], eid, 'view', str(e)[:200]])
        picks = []
        if v and isinstance(v, dict):
            for sc in v.get('screens') or []:
                ch = sc.get('choice')
                if ch and (not sc.get('only') or any(k in {f'{p["scene"]}:{p["choice"]}' for p in picks} for k in sc['only'])):
                    picks.append(dict(scene=ch['id'], choice=ch['options'][0]['id']))
        try:
            call('story', dict(action='complete', event=eid, choices=picks))
            log['played'].append([d['career']['social']['day'], eid, len((v or {}).get('screens') or []), len(picks)])
        except Exception as e:
            log['errors'].append([d['career']['social']['day'], eid, 'complete', str(e)[:200]])
            return


call('new', NEW)
t = time.time()
for i in range(1, WEEKS + 1):
    if i == 1:
        wb._state['career_market']['tier'] = 2
        wb._text = wb._dump(wb._state)
    try:
        call('advance', {})
    except Exception as e:
        log['errors'].append([i, 'advance', str(e)[:300]])
        break
    play_pending()
    d = wb._state
    r = (d['story'].get('route') or {}).get('barcelona') or {}
    if r.get('state') == 'offered' and not log['accepted']:
        c = wb.WeeklyCareer(**d['career'])
        so = c.social_state()
        if 'agent' not in so.contracts:          # test setup: in the game the player signs an agent (people screen)
            so.contracts['agent'] = 'test-agent'
            c.update_social(so)
            from dataclasses import asdict
            d['career'] = asdict(c)
            wb._text = wb._dump(d)
            log['agent_set_for_test'] = d['career']['social']['day']
        try:
            call('transfer_accept', dict(club=BAR))
            log['accepted'] = d['career']['social']['day']
            play_pending()
        except Exception as e:
            log['errors'].append([i, 'transfer_accept', str(e)[:300]])
    d = wb._state
    day = d['career']['social']['day']
    log['weeks'].append([i, day, d['career']['social'].get('current_club') or d['career'].get('social_club_id'),
                         len([h for h in d['career']['history'] if h.get('tier') == 2]), len(d['story'].get('notices') or [])])
    if i % 4 == 0 or i == WEEKS:
        (OUT / f'w{i:03d}.json').write_text(wb._text)
        (OUT / 'run_log.json').write_text(json.dumps(log, ensure_ascii=False))
    print(i, day, round(time.time() - t), len(log['played']), len(log['errors']), flush=True)
d = wb._state
log['final'] = dict(story_counts={}, quests={k: v.get('state') for k, v in (d['story'].get('quests') or {}).items()},
                    claims=d['story'].get('claims'), real_moves=d['story'].get('real_moves'), relations=d['story'].get('relations'),
                    npc=d['story'].get('npc'), route=d['story'].get('route'), notices=[(n['date'], n['id']) for n in d['story'].get('notices') or []],
                    notice_error=d['story'].get('notice_error'), tp=d['career']['training_points'], rp=d['career']['reward_points'])
for e, rec in (d['story'].get('events') or {}).items():
    log['final']['story_counts'].setdefault(rec['state'], []).append([e, rec.get('reason')])
(OUT / 'run_log.json').write_text(json.dumps(log, ensure_ascii=False, indent=1))
print('done', len(log['played']), 'errors', len(log['errors']))
