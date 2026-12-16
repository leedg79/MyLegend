"""Read-only access to the installed world database, shared by the engine adapters.

The SQLite file is user supplied. No schema changes or fabricated data are performed
here. Story references are resolved only when the canonical record actually exists.
"""
from contextlib import contextmanager, closing
import json
from pathlib import Path
import sqlite3

DB = Path(__file__).resolve().parent.parent / 'world_real.sqlite'

# V38 virtual player identifiers -> v46 database identifiers. Do not rewrite save
# keys here: migration of story state and relationship IDs belongs to the story layer.
PLAYER_ALIASES = {
    'story-david-miku': 'story-david',
    'story-new-st': 'story-recruit_st',
    'story-new-mf': 'story-recruit_mf',
    'story-new-df': 'story-recruit_df',
}


def connect(path=DB, *, rows=False):
    """Open an existing database without creating it or allowing writes."""
    uri = Path(path).resolve().as_uri() + '?mode=ro'
    db = sqlite3.connect(uri, uri=True)
    if rows:
        db.row_factory = sqlite3.Row
    return db


@contextmanager
def read_db(path=DB, *, rows=False):
    with closing(connect(path, rows=rows)) as db:
        yield db


def has_table(db, name):
    return db.execute('SELECT 1 FROM sqlite_master WHERE name=? AND type IN (\'table\',\'view\')', (name,)).fetchone() is not None


def metadata(path=DB):
    with read_db(path) as db:
        return dict(db.execute('SELECT key,value FROM metadata'))


def canonical_player_id(pid, path=DB):
    candidate = PLAYER_ALIASES.get(pid, pid)
    if candidate == pid:
        return pid
    with read_db(path) as db:
        return candidate if db.execute('SELECT 1 FROM player WHERE id=?', (candidate,)).fetchone() else pid


def canonical_character_id(ident, path=DB):
    with read_db(path) as db:
        if not has_table(db, 'story_character'):
            return ident
        raw = db.execute("SELECT value FROM metadata WHERE key='story_id_aliases'").fetchone()
        aliases = json.loads(raw[0]) if raw else {}
        candidate = aliases.get(ident, ident)
        return candidate if db.execute('SELECT 1 FROM story_character WHERE id=?', (candidate,)).fetchone() else ident


def npc_profiles(table, path=DB):
    """Return exact DB profiles, or None only if the legacy table is absent.

    Invalid JSON is an error, not a reason to silently revert to the TXT catalogue.
    No missing profile values are synthesized here.
    """
    if table not in ('social_npc', 'story_character'):
        raise ValueError('invalid NPC table')
    with read_db(path) as db:
        if not has_table(db, table):
            return None
        result = {}
        for ident, raw in db.execute(f'SELECT id,profile_json FROM {table} ORDER BY id'):
            profile = json.loads(raw)
            if not isinstance(profile, dict) or profile.get('id') != ident:
                raise ValueError(f'invalid NPC profile: {ident}')
            result[ident] = profile
        return result


def unattached_entrant(pid, season, path=DB):
    """Fetch a future, unassigned player only on or after the DB activation season."""
    pid = canonical_player_id(pid, path)
    with read_db(path, rows=True) as db:
        row = db.execute('SELECT * FROM future_player WHERE id=? AND club_id IS NULL AND debut_season<=?',
                         (pid, season)).fetchone()
        return dict(row) if row else None
