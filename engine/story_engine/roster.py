"""Fictional story players (rosters/fictional_players.json + story_ext/overrides.json roster rules).

Rows have the same shape as career_market.roster rows, so the match engine, selection and club screens use them
like any other player. Only story-mode saves get them; they are never in the transfer world, so random transfers
and retirements cannot touch them (story protection). David retires only through the story fact.
"""
from datetime import date

from . import world as W

FIELDS = ('touch dribble kick shooting heading tackle step vision decisions concentration composure creativity '
          'leadership pace acceleration agility strength stamina recovery jump').split()
_cache = {}


def players(cat):
    """{player_id: spec} with final attributes (computed once per catalogue)."""
    key = id(cat)
    if key in _cache:
        return _cache[key]
    from role_growth import score, profile
    out = {}
    for r in cat.roster:
        rule = (cat.roster_rules or {}).get(r['id'])
        if not rule:
            continue
        pos = (r.get('positions') or 'ST').split(',')[0]
        if rule.get('attributes') == 'scale_to_ovr':
            base = r.get('attributes') or {}
            if any(base.get(k) is None for k in FIELDS):
                continue
            target = rule['ovr']
            f = target / score(base, pos)
            attrs = {k: max(1, min(99, round(base[k] * f))) for k in FIELDS}
            for _ in range(20):                       # rounding guard: land on the target when shown as an integer
                s = round(score(attrs, pos))
                if s == target:
                    break
                k = max(FIELDS, key=lambda x: base[x] if s > target else -base[x])
                attrs[k] += -1 if s > target else 1
        elif rule.get('attributes') == 'generate':
            attrs = profile(r['id'], [pos], rule['ovr'])
        else:
            continue
        ch = cat.characters.get(r.get('character')) or {}
        name = (ch.get('display_name') or r.get('name')) if rule.get('name') == 'character' else r.get('name')
        out[r['id']] = dict(id=r['id'], character=r.get('character'), name=name, nation=rule.get('nation') or r.get('nation') or '',
                            age_2018=rule.get('age_2018'), positions=r.get('positions') or pos, role=pos, attrs=attrs,
                            ovr=round(score(attrs, pos), 2), join=rule.get('join'), club=r.get('club_id'),
                            retire_when=rule.get('retire_when'), after_retire=rule.get('after_retire'),
                            placeholder=rule.get('placeholder') or [])
    _cache[key] = out
    return out


def tick(cat, w, st):
    """Joins and retirements. Returns list of changes."""
    ros = st.setdefault('roster', {})
    changes = []
    today = w.today.isoformat()
    for pid, p in players(cat).items():
        cur = ros.get(p['character'])
        if cur is None:
            join = False
            if p['join'] == 'start':
                join = True
            elif p['join'] == 'after_promotion_summer':
                ups = [y for y, _, ok, _ in w.promotions(p['club']) if ok]
                join = bool(ups) and W.year_for(w.today) >= ups[0] + 1
            if join:
                ros[p['character']] = dict(id=pid, club=p['club'], status='active', joined=today)
                changes.append((pid, 'joined'))
            continue
        if cur.get('status') == 'active' and p.get('retire_when') and W.evaluate(p['retire_when'], w).ok:
            cur.update(status=p.get('after_retire') or 'retired', since=today)
            changes.append((pid, cur['status']))
    return changes


def rows(cat, st, years_passed=0):
    """{club_id: [roster rows]} for active story players."""
    out = {}
    ps = players(cat)
    for ch, cur in (st.get('roster') or {}).items():
        from .db_players import ids, PLAYER_ALIASES
        if PLAYER_ALIASES.get(cur.get('id')) in ids():
            continue
        p = ps.get(cur.get('id'))
        if not p or cur.get('status') != 'active':
            continue
        out.setdefault(cur['club'], []).append((p['id'], p['name'], p['nation'], p['age_2018'] or 25, 'first', p['positions'],
                                                bytes(int(p['attrs'][f]) for f in FIELDS)))
    return out


def card(cat, st, pid, years_passed=0):
    p = players(cat).get(pid)
    if not p:
        return None
    cur = next((v for v in (st.get('roster') or {}).values() if v.get('id') == pid), {})
    import career_market as cm
    club = cm.clubs().get(cur.get('club') or p['club'], {})
    return dict(id=pid, name=p['name'], age=(p['age_2018'] or 25) + years_passed, nation=p['nation'], club_id=cur.get('club') or p['club'],
                club=club.get('name'), league=club.get('league'), tier='first', roles=[p['role']], positions=p['positions'],
                height=None, weight=None, foot=None, birth=None, original_club=None, value=None, weekly_wage=None, years=None,
                last_fee=None, report=None, history=[], story=dict(status=cur.get('status') or 'not_joined', character=p['character']))
