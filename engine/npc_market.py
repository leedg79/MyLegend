"""World player market for the web build: market list, player cards, transfer history.

Values come from the existing transfer_world model (provisional: public scouting estimate →
market value, generated wage and contract length). The user chose to show these values as they
are for now (2026-12-12) and calibrate later.

Stage 1 (this file): the world is built from the 2018 initial state and cached in memory.
Stage 2 adds weekly NPC transfers and keeps the world state in the save.
"""
import sqlite3
from contextlib import closing
from statistics import mean

import server
import transfer_world as tw
from scouting import ScoutReport, observe, grade, AREAS
from engine import FIELDS

_world = None
_world_seed = None
_db_cache = {}


def world(seed=44):
    global _world, _world_seed
    if _world is None or _world_seed != seed:
        _world = tw.World(seed=seed)
        _world_seed = seed
    return _world


def reset():
    global _world
    _world = None


def _db_extra(ids):
    """Static facts from the DB: height, weight, foot, birth date, first club."""
    missing = [i for i in ids if i not in _db_cache]
    if missing:
        with closing(sqlite3.connect(server.DB)) as db:
            for chunk in range(0, len(missing), 500):
                part = missing[chunk:chunk + 500]
                q = ','.join('?' * len(part))
                rows = db.execute(f'select p.id,p.positions,p.birth_date,r.height,r.weight,r.foot,r.exact_positions,d.original_club '
                                  f'from player p left join real_source r on r.player_id=p.id left join debut d on d.player_id=p.id '
                                  f'where p.id in ({q})', part).fetchall()
                for pid, pos, birth, h, w, foot, exact, orig in rows:
                    _db_cache[pid] = dict(positions=pos, birth=birth, height=h, weight=w, foot=foot, exact=exact, original_club=orig)
    return {i: _db_cache.get(i, {}) for i in ids}


def market_list(seed=44, years_passed=0):
    w = world(seed)
    out = []
    for p in w.players.values():
        club = w.clubs.get(p.club)
        out.append([p.id, p.name, p.age + years_passed, p.nation, p.club, club.name if club else '', club.league if club else '',
                    p.roles[0], round(p.value), round(p.salary / 52), round(p.years, 1), p.tier])
    out.sort(key=lambda r: -r[8])
    return dict(columns=['id', 'name', 'age', 'nation', 'club_id', 'club', 'league', 'role', 'value', 'weekly_wage', 'years', 'tier'], rows=out)


def _report(pid, role, age, attrs):
    r = ScoutReport(pid, 'public-market', role, age, 65)
    observe(r, attrs, 1)
    pub = r.public()
    pub['values'] = {k: round(v, 1) for k, v in r.estimates.items()}
    return pub


def card(pid, seed=44, years_passed=0):
    """Public card of an NPC player. No true OVR/PA."""
    w = world(seed)
    p = w.players.get(pid)
    extra = _db_extra([pid])[pid]
    if p is None:
        return None
    club = w.clubs.get(p.club)
    report = _report(pid, p.roles[0], p.age, w.attrs[pid])
    history = [dict(month=e['month'], source=e['source'], destination=e['destination'], fee=e['fee'])
               for e in w.events if e.get('player') == pid]
    names = {k: c.name for k, c in w.clubs.items()}
    return dict(id=pid, name=p.name, age=p.age + years_passed, nation=p.nation, club_id=p.club, club=club.name if club else None,
                league=club.league if club else None, tier=p.tier, roles=list(p.roles), positions=extra.get('exact') or extra.get('positions'),
                height=extra.get('height'), weight=extra.get('weight'), foot=extra.get('foot'), birth=extra.get('birth'),
                original_club=names.get(extra.get('original_club'), extra.get('original_club')),
                value=round(p.value), weekly_wage=round(p.salary / 52), years=round(p.years, 1), last_fee=round(p.last_fee),
                report=report, history=[dict(h, source_name=names.get(h['source']), destination_name=names.get(h['destination'])) for h in history])


def hero_areas(attributes):
    """The hero sees his own true values: area means on the same 0-100 scale."""
    return {k: round(mean(attributes[f] for f in fields), 1) for k, fields in AREAS.items()}


def grade_of(x):
    return grade(x)
