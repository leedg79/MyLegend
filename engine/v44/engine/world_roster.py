"""Explicit season-gated loading of v36 world DB. Future players never load at initial start."""
import sqlite3
from pathlib import Path
from engine import FIELDS
from roster_management import PlayerRecord, overall
DB=Path(__file__).resolve().parent.parent/'world_real.sqlite'

def connect(path=DB):
    c=sqlite3.connect(path);c.row_factory=sqlite3.Row;return c

def record(row, traits=()):
    roles=tuple(row['positions'].split(','))
    p=PlayerRecord(id=row['id'],club=row['club_id'],positions=roles,attributes=dict(zip(FIELDS,row['attrs'])),tier=row['tier'],potential=row['pa'],superrookie=bool(row['superrookie']),age=row['start_age'])
    p.traits=tuple(traits)
    # Imported OVR is the best eligible role rating. Preserve source skill profile and use
    # one fixed offset across roles; actual match mechanics still consume raw skills.
    if p.id.startswith('fifa-'):
        p.ovr_offset=row['ovr']-max(overall(p,role) for role in roles)
    return p

def trait_map(c):
    from collections import defaultdict
    result=defaultdict(list)
    if c.execute("SELECT 1 FROM sqlite_master WHERE name='player_trait'").fetchone():
        for pid,t in c.execute('SELECT player_id,trait FROM player_trait ORDER BY trait'):result[pid].append(t)
    return result

def initial_roster(path=DB):
    with connect(path) as c:
        traits=trait_map(c)
        return [record(row,traits[row['id']]) for row in c.execute('SELECT * FROM initial_player ORDER BY id')]

def new_entrants(season, existing_ids=(), path=DB):
    if season<=2018:raise ValueError('future season required')
    seen=set(existing_ids)
    with connect(path) as c:
        traits=trait_map(c)
        return [record(row,traits[row['id']]) for row in c.execute('SELECT * FROM future_player WHERE debut_season=? ORDER BY id',(season,)) if row['id'] not in seen]
