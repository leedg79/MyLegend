"""Stage 2: database and save compatibility, without triggering story events."""
import json
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
import sqlite3
import unittest

import npc_market as nm
import career_market as cm
from engine import FIELDS
from role_growth import score
from world_db import (DB, read_db, metadata, npc_profiles, canonical_player_id,
                      canonical_character_id, unattached_entrant)


class DatabaseTests(unittest.TestCase):
    def test_readonly_and_missing_file(self):
        with read_db() as db:
            with self.assertRaises(sqlite3.OperationalError):
                db.execute('CREATE TABLE should_not_exist(id)')
        with TemporaryDirectory() as temp:
            path = Path(temp) / 'missing.sqlite'
            with self.assertRaises(sqlite3.OperationalError):
                with read_db(path):
                    pass
            self.assertFalse(path.exists())

    def test_integrity_and_fields(self):
        with read_db() as db:
            self.assertEqual(db.execute('pragma integrity_check').fetchone()[0], 'ok')
            self.assertEqual(db.execute('pragma foreign_key_check').fetchall(), [])
            self.assertEqual(db.execute('select count(*) from player where length(attrs)!=20 or attrs is null').fetchone()[0], 0)
            self.assertEqual(db.execute('select count(*) from player where club_id not in (select id from club)').fetchone()[0], 0)
        self.assertEqual(json.loads(metadata()['attributes']), list(FIELDS))

    def test_profile_aliases_and_links(self):
        self.assertEqual(metadata()['story_profile_revision'], '46')
        ordinary, story = npc_profiles('social_npc'), npc_profiles('story_character')
        self.assertEqual((len(ordinary), len(story)), (101, 59))
        self.assertFalse(any(f'FAM0{i}' in ordinary for i in range(1,6)))
        self.assertEqual(canonical_character_id('ST_LAWYER'), 'ST_RUIZ')
        self.assertEqual(canonical_player_id('story-david-miku'), 'story-david')
        self.assertEqual(story['ST_LENA']['career'][-1]['from_age'], 24)
        with read_db() as db:
            self.assertEqual(db.execute('select count(*) from story_character where player_id not in (select id from player)').fetchone()[0], 0)
            self.assertEqual(db.execute('select count(*) from story_character where npc_id not in (select id from social_npc)').fetchone()[0], 0)

    def test_legacy_missing_optional_tables(self):
        with TemporaryDirectory() as temp:
            path = Path(temp) / 'legacy.sqlite'
            db = sqlite3.connect(path)
            db.execute('CREATE TABLE player(id TEXT)')
            db.commit(); db.close()
            self.assertIsNone(npc_profiles('social_npc', path))
            self.assertIsNone(npc_profiles('story_character', path))
            self.assertEqual(canonical_player_id('story-david-miku', path), 'story-david-miku')
            self.assertEqual(canonical_character_id('ST_LAWYER', path), 'ST_LAWYER')

    def test_entrant_date_gate(self):
        with read_db() as db:
            initial = dict(db.execute("select id,club_id from initial_player where id like 'story-recruit%'"))
        if initial:
            self.assertEqual(len(initial),3)
            self.assertTrue(all(initial.values()))
            for pid in initial: self.assertIsNone(unattached_entrant(pid,2019))
            return
        for pid in ('story-new-st','story-new-mf','story-new-df'):
            self.assertIsNone(unattached_entrant(pid, 2018))
            row = unattached_entrant(pid, 2019)
            self.assertIsNotNone(row)
            self.assertIsNone(row['club_id'])
            self.assertEqual(row['debut_season'], 2019)
            self.assertEqual(len(row['attrs']), len(FIELDS))

    def test_story_player_score_audit(self):
        with read_db(rows=True) as db:
            row = db.execute("select * from player where id='story-david'").fetchone()
        self.assertAlmostEqual(score(dict(zip(FIELDS, row['attrs'])), 'ST'), 81.8525)
        self.assertEqual(row['ovr'], 82)


class RegistrationTests(unittest.TestCase):
    def test_register_restore_and_no_early_appearance(self):
        d = {}
        nm.reset()
        w = nm.world(d=d)
        base_ids = set(w.players)
        if 'story-recruit_st' in base_ids:
            # v47: an old v46 registration entry must not duplicate the now-initial player.
            old = nm.state(d); old['registered_entrants'] = {'story-recruit_st':2019}; old['rev']+=1
            restored = nm.world(d=d)
            self.assertEqual(set(restored.players),base_ids)
            self.assertEqual(restored.players['story-recruit_st'].club,w.players['story-recruit_st'].club)
            return
        base_rng = w.rng.getstate()
        base_rosters = {cid: set(ids) for cid, ids in w.rosters.items()}
        before = json.dumps(d, sort_keys=True)
        with self.assertRaises(ValueError):
            nm.register_entrant(d, 'story-new-st', date(2019,6,30))
        self.assertEqual(json.dumps(d, sort_keys=True), before)
        for pid in ('story-new-st','story-new-mf','story-new-df'):
            p = nm.register_entrant(d, pid, date(2019,7,1))
            self.assertIsNone(p.club)
            self.assertEqual(p.salary, 0)
        w = nm.world(d=d)
        self.assertEqual(len(set(w.players)-base_ids),3)
        self.assertEqual(w.rng.getstate(), base_rng)
        self.assertEqual(dict(w.rosters), base_rosters)
        self.assertFalse(any(p.startswith('story-recruit') for ids in w.index.values() for p in ids))
        rev = d['npc_market']['rev']
        nm.register_entrant(d, 'story-recruit_st', date(2019,7,1))
        self.assertEqual(d['npc_market']['rev'],rev)
        nm.reset()
        restored = json.loads(json.dumps(d))
        new = nm.world(d=restored)
        self.assertEqual(set(new.players),set(w.players))
        self.assertEqual(nm._snapshot(new),nm._snapshot(w))
        self.assertEqual(dict(new.rosters),base_rosters)
        nm.reset()
        self.assertEqual(set(nm.world(d={}).players),base_ids)

    def test_ordinary_roster_and_story_db_player(self):
        lp = 'club-69347063ef05'
        self.assertEqual(sum(r[0]=='story-david' for r in cm.roster(lp)),1)
        d={}
        nm.reset()
        w = nm.world(d=d)
        self.assertEqual(sum(r[0]=='story-david' for r in nm.roster_rows(d, lp)),1)
        self.assertNotIn('story-new-st',w.players)
        with read_db() as db:
            initial = db.execute("select club_id from initial_player where id='story-recruit_st'").fetchone()
        if initial: self.assertEqual(w.players['story-recruit_st'].club,initial[0])
        else: self.assertNotIn('story-recruit_st',w.players)
