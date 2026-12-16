"""World player market for the web build: market list, player cards, transfer history.

Values come from the existing transfer_world model (provisional: public scouting estimate →
market value, generated wage and contract length). The user chose to show these values as they
are for now (2026-12-12) and calibrate later.

Stage 1 (this file): the world is built from the 2018 initial state and cached in memory.
Stage 2 adds weekly NPC transfers and keeps the world state in the save.
"""
from statistics import mean

import server
from world_db import read_db, unattached_entrant
import transfer_world as tw
from scouting import ScoutReport, observe, grade, AREAS
from engine import FIELDS

_db_cache = {}

# ---------------------------------------------------------------- world state (stage 2)
# The base world is rebuilt from the DB with the same seed; the save keeps only what changed:
# per-player dynamic fields, club finances, completed transfers. RNG is reseeded per round so
# the result does not depend on when the app was reloaded.
DYNAMIC = ('club', 'tier', 'value', 'salary', 'years', 'last_fee', 'sale', 'request', 'appearances',
           'signed_ovr', 'signed_value', 'dissatisfaction', 'last_renewal')
WINDOW_MONTHS = (7, 8, 1)          # 여름(7·8월), 겨울(1월) 이적 기간
_cache = {'key': None, 'world': None, 'base': None}


def state(d):
    return d.setdefault('npc_market', dict(seed=44, rev=0, rounds=[], season=None, players={}, clubs={}, events=[]))


def _snapshot(w):
    return {pid: tuple(getattr(p, f) for f in DYNAMIC) for pid, p in w.players.items()}


def world(seed=44, d=None):
    """World for the given save (or the untouched 2018 world when d is None)."""
    st = state(d) if d is not None else None
    key = (seed, id(d), st['rev']) if st else (seed, None, -1)
    if _cache['key'] == key and _cache['world'] is not None:
        return _cache['world']
    w = tw.World(seed=seed)
    if st:
        for pid, season in sorted(st.get('registered_entrants', {}).items()):
            if pid in w.players:
                continue  # v47 promotes the three recruits to initial rosters
            row = unattached_entrant(pid, season, server.DB)
            if row is None:
                raise ValueError(f'registered entrant missing from installed DB: {pid}')
            w.register_unattached(row)
    base = _snapshot(w)
    if st:
        _apply(w, st)
        _grow_world(w, st.get("season") or 2018, st.get("registered_entrants", {}), bool(st.get("story_growth")))
    _cache.update(key=key, world=w, base=base)
    return w


def register_entrant(d, player_id, day):
    """Explicit, idempotent activation of a future unattached DB player.

    The caller must own the approved story/market trigger; registration itself
    never signs a contract, changes the club roster, or advances the calendar.
    """
    season = day.year if day.month >= 7 else day.year - 1
    row = unattached_entrant(player_id, season, server.DB)
    if row is None:
        raise ValueError(f'player not eligible for registration in {season}: {player_id}')
    st = state(d)
    registered = st.setdefault('registered_entrants', {})
    ident = row['id']
    if ident not in registered:
        registered[ident] = season
        st['rev'] += 1
    return world(st['seed'], d).players[ident]


def _grow_world(w, season, entrants, story_mode=False):
    """Rebuild annual attributes from the immutable DB snapshot, not last year's values."""
    from npc_aging import NPCGrowth
    from world_roster import record
    from functools import lru_cache
    import role_growth
    if not hasattr(role_growth.weights, 'cache_info'):
        role_growth.weights = lru_cache(None)(role_growth.weights)
    if season == 2018:
        return
    if not hasattr(w, '_growth') or not set(w.players).issubset(w._growth):
        w._growth = {}
        with read_db(server.DB, rows=True) as db:
            for table in ('initial_player', 'future_player'):
                for row in db.execute(f'SELECT * FROM {table}'):
                    if row['id'] in w.players:
                        w._growth[row['id']] = NPCGrowth(record(row))
    for pid, p in w.players.items():
        g = w._growth.get(pid)
        if g is None:
            continue
        age = int(g.age) + max(0, season - entrants.get(pid, 2018))
        p.age = age
        if p.tier == 'retired' or (story_mode and pid == 'story-david'):
            continue
        if age == g.age:
            continue
        w.attrs[pid] = g.at(age)
        r = ScoutReport(pid, 'public-market', p.roles[0], age, 65)
        observe(r, w.attrs[pid], 1)
        p.public_score, p.future = r.score(), r.future_center
    w.report_cache.clear()


def reset():
    _cache.update(key=None, world=None, base=None)
    _roster_cache.clear()


def _apply(w, st):
    for pid, vals in st['players'].items():
        p = w.players.get(pid)
        if not p:
            continue
        old = p.club
        for f, v in zip(DYNAMIC, vals):
            setattr(p, f, v)
        if p.club != old:
            if old in w.clubs:
                w.rosters[old].discard(pid)
            if p.club in w.clubs:
                w.rosters[p.club].add(pid)
                for role in p.roles:
                    if pid not in w.index[role]:
                        w.index[role].append(pid)
    for cid, (cash, budget, reserve) in st['clubs'].items():
        if cid in w.clubs:
            fin = w.clubs[cid].finance
            fin.cash, fin.transfer_budget, fin.reserve = cash, budget, reserve


def _store(w, d):
    st = state(d)
    base = _cache['base']
    st['players'] = {pid: list(cur) for pid, cur in ((pid, tuple(getattr(p, f) for f in DYNAMIC)) for pid, p in w.players.items()) if cur != base[pid]}
    st['clubs'] = {cid: [round(c.finance.cash, 2), round(c.finance.transfer_budget, 2), round(c.finance.reserve, 2)] for cid, c in w.clubs.items()}
    st['rev'] += 1
    _cache['key'] = (st['seed'], id(d), st['rev'])


def _month_index(day):
    return (day.year - 2018) * 12 + (day.month - 7)


def _run_round(w, day):
    """One window month for all clubs (same steps as transfer_world.World.run)."""
    from random import Random
    w.month = _month_index(day)
    w.rng = Random(f'{w.seed}:{w.month}')
    before = len(w.events)
    w.review_renewals()
    order = list(w.clubs)
    w.rng.shuffle(order)
    for ident in order:
        c = w.clubs[ident]
        for role in list(c.demand):
            candidates = list(dict.fromkeys(c.shortlist.get(role, []) + w.search(c, role, 3)))
            for pid in candidates:
                p = w.players[pid]
                if p.club != c.id and w.deal(c, p, role):
                    del c.demand[role]
                    break
        for _, role, pid, kind in w.strategic_candidates(c):
            if w.deal(c, w.players[pid], role, kind):
                break
    w.report_cache.clear()
    return w.events[before:]


def retire_age_limit(w, d, season):
    from npc_aging import retirement_protected
    st=state(d)
    retired=st.setdefault('retirements', {})
    for pid,p in sorted(w.players.items()):
        age=p.age
        if not p.club or age<55 or retirement_protected(pid,age): continue
        if (d.get('story') or {}).get('mode') and pid.startswith('story-'): continue
        retired[pid]=dict(season=season,age=age,club=p.club,reason='age_limit')
        w.rosters[p.club].discard(pid)
        p.club,p.tier,p.salary,p.years,p.value=None,'retired',0,0,0
    return retired


def retire_low_usage(w,d,season):
    """Review completed European seasons before the summer transfer window.
    No inference from incomplete/absent fixture or player-stat records.
    """
    from selection_retirement import retirement_probability
    from scouting import stable_rng
    from npc_aging import retirement_protected
    st=state(d); retired=st.setdefault('retirements',{})
    year=season-1
    stats=d.get('pstats',{}).get('seasons',{})
    current=stats.get(str(year)); previous=stats.get(str(year-1))
    fixtures=d.get('competitions',{}).get('seasons',{}).get(f'E{year}',{}).get('fixtures',[])
    if not current or not fixtures: return retired
    from collections import Counter
    totals=Counter(); pending=set()
    for f in fixtures:
        if f.get('tier')!=2: continue
        for club in (f['home'],f['away']):
            if f.get('score') is None: pending.add(club)
            else: totals[club]+=1
    def apps(rows):
        out=Counter()
        for code,table in (rows or {}).items():
            if code == "_all" or " : " in code: continue
            for pid,row in table.items(): out[pid]+=row[0]
        return out
    now,prior=apps(current),apps(previous)
    covered=Counter()
    for pid, count in now.items():
        p=w.players.get(pid)
        if p and p.club:
            covered[p.club]+=count
    # Skip transferred players: current club denominator is not their full-season exposure.
    moved={e['player'] for e in st['events'] if f'{year}-07-01'<=e['date']<f'{season}-07-01'}
    for pid,p in sorted(w.players.items()):
        age=p.age
        if not p.club or p.club in pending or pid in moved or p.tier!='first': continue
        if covered[p.club] < totals[p.club]*11: continue
        if retirement_protected(pid,age) or ((d.get('story') or {}).get('mode') and pid.startswith('story-')): continue
        injured=bool(d.get('npc_season_injuries',{}).get(str(year),{}).get(pid))
        chance=retirement_probability(age,now[pid],prior[pid] if previous and "_all" not in previous else None,totals[p.club],injured)
        if chance and stable_rng('low-usage-retirement',pid,season).random()<chance:
            retired[pid]=dict(season=season,age=age,club=p.club,reason='low_usage',appearances=now[pid],fixtures=totals[p.club],probability=chance)
            w.rosters[p.club].discard(pid)
            p.club,p.tier,p.salary,p.years,p.value=None,'retired',0,0,0
    return retired


def advance(d, old_day, new_day):
    """Run transfer rounds for every window month entered between old_day (exclusive) and new_day."""
    from datetime import date as _date
    st = state(d)
    months = []
    y, m = old_day.year, old_day.month
    while (y, m) < (new_day.year, new_day.month):
        m += 1
        if m > 12:
            y, m = y + 1, 1
        months.append((y, m))
    if old_day == _date(2018, 7, 1) and not st['rounds']:
        months.insert(0, (2018, 7))
    todo = [(y, m) for y, m in months if m in WINDOW_MONTHS and f'{y}-{m:02d}' not in st['rounds']]
    if not todo:
        return []
    st["story_growth"] = bool((d.get("story") or {}).get("mode"))
    w = world(st['seed'], d)
    new_events = []
    for y, m in todo:
        day = _date(y, m, 1)
        season = y if m >= 7 else y - 1
        if st['season'] != season:
            if st['season'] is not None:
                w.settle_year()
            _grow_world(w, season, st.get("registered_entrants", {}), st["story_growth"])
            for p in w.players.values():
                if season > 2018 and p.tier != "retired":
                    p.value = tw.market_value(tw.MarketInput(grade(p.public_score), p.age, p.roles[0], max(0, p.years), last_fee=p.last_fee))
            retire_low_usage(w, d, season)
            retire_age_limit(w, d, season)
            w.moved = set()
            w.assess()
            w.shortlist()
            st['season'] = season
        for e in _run_round(w, day):
            ev = dict(date=day.isoformat(), player=e['player'], name=e['name'], source=e['source'], destination=e['destination'],
                      role=e['role'], fee=round(e['fee']), kind=e['kind'], weekly_wage=round(e['weekly_wage']))
            st['events'].append(ev)
            new_events.append(ev)
        st['rounds'].append(f'{y}-{m:02d}')
    _store(w, d)
    return new_events


_roster_cache = {}


def roster_rows(d, club_id):
    """Current squad in the same shape as career_market.roster (id,name,nation,start_age,tier,positions,attrs)."""
    key = (id(d), state(d)['rev'], club_id)
    if key in _roster_cache:
        return _roster_cache[key]
    if len(_roster_cache) > 600:
        _roster_cache.clear()
    w = world(state(d)['seed'], d)
    ids = sorted(w.rosters.get(club_id, ()))
    extra = _db_extra(ids)
    rows = []
    for pid in ids:
        p = w.players[pid]
        rows.append((pid, p.name, p.nation, p.age - max(0, (state(d).get("season") or 2018) - 2018), p.tier, extra[pid].get('positions') or ','.join(p.roles),
                     bytes(round(w.attrs[pid][f]) for f in FIELDS)))
    _roster_cache[key] = rows
    return rows


def recent(d, n=30):
    import career_market as cm
    names = {k: c['name'] for k, c in cm.clubs().items()}
    ev = state(d)['events'][-n:]
    return [dict(e, source_name=names.get(e['source']), destination_name=names.get(e['destination'])) for e in reversed(ev)]


def has_moves(d):
    return bool(d and (d.get('npc_market', {}).get('events') or d.get('npc_market', {}).get('players') or (d.get('npc_market', {}).get('season') or 2018) > 2018))



def _db_extra(ids):
    """Static facts from the DB: positions, height, weight, foot, birth date, first club."""
    missing = [i for i in ids if i not in _db_cache]
    if missing:
        with read_db(server.DB) as db:
            for chunk in range(0, len(missing), 500):
                part = missing[chunk:chunk + 500]
                q = ','.join('?' * len(part))
                rows = db.execute(f'select p.id,p.positions,p.birth_date,r.height,r.weight,r.foot,r.exact_positions,d.original_club '
                                  f'from player p left join real_source r on r.player_id=p.id left join debut d on d.player_id=p.id '
                                  f'where p.id in ({q})', part).fetchall()
                for pid, pos, birth, h, w, foot, exact, orig in rows:
                    _db_cache[pid] = dict(positions=pos, birth=birth, height=h, weight=w, foot=foot, exact=exact, original_club=orig)
    return {i: _db_cache.get(i, {}) for i in ids}


def market_list(seed=44, years_passed=0, d=None):
    w = world(seed, d)
    out = []
    for p in w.players.values():
        club = w.clubs.get(p.club)
        out.append([p.id, p.name, p.age if d is not None and state(d).get("season") else p.age + years_passed, p.nation, p.club, club.name if club else '', club.league if club else '',
                    p.roles[0], round(p.value), round(p.salary / 52), round(p.years, 1), p.tier])
    out.sort(key=lambda r: -r[8])
    return dict(columns=['id', 'name', 'age', 'nation', 'club_id', 'club', 'league', 'role', 'value', 'weekly_wage', 'years', 'tier'], rows=out)


def _report(pid, role, age, attrs):
    r = ScoutReport(pid, 'public-market', role, age, 65)
    observe(r, attrs, 1)
    pub = r.public()
    pub['values'] = {k: round(v, 1) for k, v in r.estimates.items()}
    return pub


def card(pid, seed=44, years_passed=0, d=None):
    """Public card of an NPC player. No true OVR/PA."""
    w = world(seed, d)
    p = w.players.get(pid)
    if p is None:
        return None
    extra = _db_extra([pid])[pid]
    club = w.clubs.get(p.club)
    names = {k: c.name for k, c in w.clubs.items()}
    events = state(d)['events'] if d is not None else []
    history = [dict(when=e['date'], source=e['source'], destination=e['destination'], fee=e['fee'],
                    source_name=names.get(e['source']), destination_name=names.get(e['destination'])) for e in events if e['player'] == pid]
    return dict(id=pid, name=p.name, age=p.age if d is not None and state(d).get("season") else p.age + years_passed, nation=p.nation, club_id=p.club, club=club.name if club else None,
                league=club.league if club else None, tier=p.tier, roles=list(p.roles), positions=extra.get('exact') or extra.get('positions'),
                height=extra.get('height'), weight=extra.get('weight'), foot=extra.get('foot'), birth=extra.get('birth'),
                original_club=names.get(extra.get('original_club'), extra.get('original_club')),
                value=round(p.value), weekly_wage=round(p.salary / 52), years=round(p.years, 1), last_fee=round(p.last_fee),
                report=_report(pid, p.roles[0], p.age, w.attrs[pid]), history=history)


def hero_areas(attributes):
    """The hero sees his own true values: area means on the same 0-100 scale."""
    return {k: round(mean(attributes[f] for f in fields), 1) for k, fields in AREAS.items()}
