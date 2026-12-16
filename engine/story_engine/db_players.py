"""Canonical story-player overlay; the supplied SQLite snapshot stays read-only."""
from functools import lru_cache
from world_db import read_db, PLAYER_ALIASES
from engine import FIELDS
from role_growth import score
from .world import year_for

LP = 'club-69347063ef05'
DAVID = 'story-david'
RECRUITS = ('story-recruit_st', 'story-recruit_mf', 'story-recruit_df')

@lru_cache(maxsize=1)
def ids():
    with read_db() as db:
        return frozenset(r[0] for r in db.execute("select id from initial_player where id like 'story-%'"))

def david_attrs(attrs):
    a = dict(zip(FIELDS, attrs))
    while score(a, 'ST') < 82.95:
        for k in FIELDS:
            if a[k] < 100:
                a[k] += 1
            if score(a, 'ST') >= 82.95:
                break
    return bytes(a[k] for k in FIELDS)

def filter_rows(d, rows):
    if not (d.get('story') or {}).get('mode'):
        return rows
    out = []
    for r in rows:
        if r[0] in PLAYER_ALIASES and PLAYER_ALIASES[r[0]] in ids():
            continue
        if r[0] in (DAVID, 'story-david-miku') and d.get('_david_unavailable'):
            continue
        if r[0] == DAVID:
            if (d['story'].get('npc') or {}).get('david_miku', {}).get('retired'):
                continue
            r = (*r[:-1], david_attrs(r[-1]))
        out.append(r)
    return out

def sync(d, world):
    import npc_market as nm
    from . import realmoves
    if not (d.get('story') or {}).get('mode') or DAVID not in ids():
        return
    st = nm.state(d)
    w = nm.world(st['seed'], d)
    changed = False
    p = w.players.get(DAVID)
    if p and p.club and (d['story'].get('npc') or {}).get('david_miku', {}).get('retired'):
        w.rosters[p.club].discard(DAVID)
        p.club, p.tier, p.years, p.salary, p.value = None, 'retired', 0, 0, 0
        changed = True
    ups = [y for y, _, ok, _ in world.promotions(LP) if ok]
    if ups and year_for(world.today) >= min(ups)+1:
        for pid in RECRUITS:
            if pid not in ids():
                continue
            rows = realmoves.apply(d, w, world.today, moves=[dict(player=pid,to=LP,date=world.today.isoformat())])
            if rows:
                st['events'].extend(rows)
                changed = True
    if changed:
        nm._store(w, d)
