"""Story quests: config/story_quests.json is the only story reward source.

- A quest becomes active when its activation holds (story mode, club, events actually completed).
- Its objective is judged from real records only (retroactive: an achievement made before activation counts).
- Reward = TP once per reward_key. The key and the TP are written in the same state change, and the whole
  save is stored as one text, so a reload or a repeated request can never pay twice.
- Skipping or missing the target scene never pays; on leaving the club the quest is suspended.
"""
from . import world as W


def _active(cat, w, st, q, done):
    act = q.get('activation') or {}
    if act.get('story_mode') and not st.get('mode'):
        return 'locked', '스토리 모드 아님'
    for e in act.get('events_done', []):
        if not done(e):
            return 'locked', f'{e} 완료 전'
    if act.get('club_id') and w.club != act['club_id']:
        joined = w.joined(act['club_id'])
        return ('suspended', '구단 이탈') if joined else ('locked', '해당 구단 소속 아님')
    return 'active', None


def tick(cat, w, st, c):
    from .scheduler import Scheduler
    sch = Scheduler(cat, w, st)
    # same rule as event prerequisites: completed, or the explicit factual alternative (never 'skipped' as such)
    done = lambda e: sch.state(e) == 'completed' or sch.alternative_ok(e) or sch.incident_ok(e)
    qs = st.setdefault('quests', {})
    claims = st.setdefault('claims', {})
    paid = []
    allowed = cat.runtime.get('enabled_quests', 'all_valid')
    bad = {i['where'].split(':', 1)[1] for i in cat.issues if i['level'] == 'error' and i['where'].startswith('quest:')}
    for qid, q in cat.quests.items():
        key = q.get('reward_key') or qid
        if key in claims:
            qs[qid] = dict(state='claimed', at=claims[key]['date'])
            continue
        if qid in bad or (allowed != 'all_valid' and qid not in (allowed or [])):
            qs[qid] = dict(state='locked', reason='비활성')
            continue
        state, reason = _active(cat, w, st, q, done)
        if state != 'active':
            qs[qid] = dict(state=state, reason=reason)
            continue
        r = W.evaluate(q['objective'], w)
        if not r.ok:
            qs[qid] = dict(state='active', reason=r.why)
            continue
        tp = int((q.get('reward') or {}).get('TP') or 0)
        rp = int((q.get('reward') or {}).get('RP') or 0)
        # atomic claim: key first, then the points, in the same in-memory state that is saved as one text
        claims[key] = dict(quest=qid, tp=tp, rp=rp, date=w.today.isoformat(), achieved=r.when)
        c.training_points += tp
        if rp:
            c.reward_points = (c.reward_points or 0) + rp
        qs[qid] = dict(state='claimed', at=w.today.isoformat())
        paid.append((qid, tp, rp) if rp else (qid, tp))
    return paid


def public(cat, st):
    out = []
    for qid, q in cat.quests.items():
        s = (st.get('quests') or {}).get(qid) or {}
        out.append(dict(id=qid, title=q.get('title'), tp=(q.get('reward') or {}).get('TP'), rp=(q.get('reward') or {}).get('RP'),
                        state=s.get('state', 'locked'),
                        reason=s.get('reason'), target=q.get('target_event')))
    return out
