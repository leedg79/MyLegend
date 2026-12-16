"""Stage 3: database NPCs, careers, relationship gates and save migration."""
from dataclasses import asdict
from datetime import date
from pathlib import Path
from tempfile import TemporaryDirectory
from unittest.mock import patch
import json
import sqlite3
import unittest

import adult_relationships as ar
import npc_catalogue as npc
import npc_migration
import social_world
import world_db
from social import SocialState, catalogue, club_staff, romance_allowed


class CatalogueTests(unittest.TestCase):
    def test_exact_db_and_copy(self):
        people = catalogue()
        self.assertEqual(len(people), 114)
        self.assertEqual(sum(p.get('free_mode_enabled') is True for p in people.values()), 13)
        self.assertFalse(any(i.startswith('FAM') for i in people))
        people['ST_LENA']['job'] = 'changed'
        self.assertNotEqual(catalogue()['ST_LENA']['job'], 'changed')
        self.assertEqual(npc.source_id('haeun'), 'CIV01')

    def test_legacy_fallback_not_corrupt_fallback(self):
        with TemporaryDirectory() as directory:
            path = Path(directory) / 'old.sqlite'
            with sqlite3.connect(path) as db:
                db.execute('create table player(id text)')
            with patch.object(world_db, 'DB', path):
                self.assertEqual(len(catalogue()), 101)
                self.assertNotIn('FAM01', catalogue())
                with sqlite3.connect(path) as db:
                    db.execute('create table social_npc(id text, profile_json text)')
                    db.execute("insert into social_npc values ('X','not JSON')")
                with self.assertRaises(json.JSONDecodeError):
                    catalogue()

    def test_lena_career(self):
        p = npc.story_profile('ST_LENA')
        before = npc.current_profile(p, date(2024,3,6))
        after = npc.current_profile(p, date(2024,3,7))
        self.assertEqual((before['age'], before['job']), (23, '의대생'))
        self.assertEqual((after['age'], after['job'], after['group']), (24, '스포츠의학 전문의', 'DOC'))
        self.assertIsNone(after['skill'])
        self.assertEqual(after['photo_id'],'ST_LENA')
        self.assertFalse(npc.matches_job(before,'injury'))
        self.assertTrue(npc.matches_job(after,'injury'))

    def test_mixed_date_age_and_disabled(self):
        p = dict(id='X',birth='2000-01-01',job='학생',group='STORY',free_mode_enabled=True,
                 career=[dict(from_age=18,job='대학생'),dict(from_date='2019-04',job='모델',residence='IT',fame=20),
                         dict(from_age=22,job='기자',residence='ES')])
        self.assertEqual(npc.current_profile(p,date(2019,3,31))['job'],'대학생')
        self.assertEqual(npc.current_profile(p,date(2019,4,1))['group'],'MOD')
        later = npc.current_profile(p,date(2022,1,1))
        self.assertEqual((later['job'],later['group'],later['residence'],later['fame']),('기자','MED','ES',20))
        p['career_progression_enabled']=False
        self.assertEqual(npc.current_profile(p,date(2025,1,1))['job'],'학생')

    def test_search_current_job_known_and_story_lock(self):
        s = SocialState(country='ES',location='ES',cash=5000,injured=True)
        self.assertEqual(s.candidates('nutrition'),['DOC04'])
        self.assertEqual(s.candidates('coach'),[])
        self.assertEqual(s.candidates('injury'),[])
        s.register('DOC04','basic')
        self.assertEqual(s.candidates('nutrition'),[])
        s.day='2024-03-07'
        self.assertIn('ST_LENA',s.candidates('injury'))
        s.story_restricted=True
        self.assertNotIn('ST_LENA',s.candidates('injury'))
        with self.assertRaises(ValueError): s.register('ST_LENA','basic')

    def test_club_staff_identity(self):
        s = SocialState(country='ES')
        s.initialize()
        s.set_club(club_staff(npc.LAS_PALMAS,'ES'))
        self.assertEqual(len(s.club_people),9)
        for slot,(ident,job) in npc.STAFF.items():
            p=s.profile('CLUB:'+npc.LAS_PALMAS+':'+slot)
            self.assertEqual((p['source_id'],p['photo_id'],p['job']),(ident,ident,job))
            self.assertEqual(p['name'],npc.story_profile(ident)['name'])
        self.assertFalse(any(i.startswith('FAM') for i in s.relationships))


class RelationshipsTests(unittest.TestCase):
    def setUp(self):
        self.s=SocialState(birthday='2002-07-01',day='2024-07-01')
        self.p=dict(id='X',age=22,group='CIV',romance_enabled=True,adult_romance_min_age=18)
        self.r=dict(status='친구',intimacy=95,trust=95,respect=90,conflict=0)

    def test_age_flag_and_story_gating(self):
        self.assertTrue(romance_allowed(self.s,self.p))
        self.assertFalse(romance_allowed(self.s,dict(self.p,age=17)))
        self.assertFalse(romance_allowed(self.s,dict(self.p,romance_enabled=False)))
        self.s.story_restricted=True
        self.assertFalse(romance_allowed(self.s,dict(self.p,free_mode_enabled=True)))
        self.s.day='2018-07-01'
        self.assertFalse(romance_allowed(self.s,self.p))
        self.assertEqual(ar.options(self.s,self.p,self.r),[])

    def test_relationship_states_and_exclusivity(self):
        self.assertEqual(set(ar.options(self.s,self.p,self.r)),{'interest','partner','confess'})
        self.s.relationships['Y']=dict(status='연인')
        self.s.relationships['Z']=dict(status='파트너')
        self.assertNotIn('confess',ar.options(self.s,self.p,self.r))
        self.assertIn('partner',ar.options(self.s,self.p,self.r))
        m={}
        for action,status in [('interest','썸'),('partner','파트너')]:
            ar.transition(self.r,m,action)
            self.assertEqual(self.r['status'],status)
        self.s.relationships['Y']['status']='지인'
        self.assertIn('confess',ar.options(self.s,self.p,self.r))
        for action,status in [('confess','연인'),('cohabit','동거'),('propose','약혼'),('marry','배우자'),('breakup','지인')]:
            self.assertIn(action,ar.options(self.s,self.p,self.r))
            ar.transition(self.r,m,action)
            self.assertEqual(self.r['status'],status)
        self.assertNotIn('cohabiting',m)

    def test_personality_calibration_inactive(self):
        p=dict(self.p,adult_personality_fixed={k:100 for k in ('adult_openness','exclusivity','marriage','independence','family','initiative','affection','jealousy')})
        self.assertIsNone(ar.INFLUENCE)
        self.assertEqual((ar.chance(p,'partner',.5),ar.affection(p,5),ar.contact_weight(p),ar.absence_factor(p),ar.jealousy(p)),(.5,5,1,1,0))
        # Test-only calibration; production remains unset.
        with patch.object(ar,'INFLUENCE',15):
            self.assertGreater(ar.chance(p,'partner',.5),.5)
            self.assertLess(ar.chance(p,'cohabit',.5),.5)
            self.assertGreater(ar.affection(p,5),5)
            self.assertGreater(ar.contact_weight(p),1)
            self.assertLess(ar.absence_factor(p),1)
            self.assertGreater(ar.jealousy(p),0)


class MigrationTests(unittest.TestCase):
    def test_old_relationship_and_pending_cleanup_idempotent(self):
        s=SocialState(country='ES')
        s.register('DOC04','basic')
        slot='CLUB:'+npc.LAS_PALMAS+':0'
        profile=club_staff(npc.LAS_PALMAS,'ES')[0]
        profile.pop('source_id');profile['name']='old generated staff'
        s.club_people[slot]=profile
        s.register(slot,'basic');s.relationships[slot]['intimacy']=99
        s.relationships['FAM01']=dict(s.relationships[slot])
        s.offers['nutrition']=['DOC04','FAM01']
        s.contracts['obsolete']='FAM01'
        d={'career':{'social':asdict(s)},'social_world':{'people':{'FAM01':{'events':['old']}},'appointments':[{'person':'FAM01','status':'booked'}]},'skill_progress':{'pending':{'person':'FAM01'}}}
        npc_migration.migrate(d)
        raw=d['career']['social']
        self.assertNotIn('FAM01',raw['relationships'])
        self.assertEqual(raw['relationships'][slot]['intimacy'],25)
        self.assertEqual(raw['club_people'][slot]['source_id'],'ST_OWNER')
        self.assertEqual(raw['offers']['nutrition'],[])
        self.assertNotIn('obsolete',raw['contracts'])
        self.assertEqual(d['social_world']['appointments'][0]['status'],'cancelled')
        self.assertEqual(d['social_world']['retired_people']['FAM01']['events'],['old'])
        self.assertIsNone(d['skill_progress']['pending'])
        before=json.dumps(d,sort_keys=True)
        npc_migration.migrate(d)
        self.assertEqual(json.dumps(d,sort_keys=True),before)

    def test_story_mode_removes_general_heroine_relationship(self):
        s=SocialState(day='2024-07-01')
        s.register('ST_LENA','basic')
        d={'career':{'social':asdict(s)},'story':{'mode':'las_palmas'}}
        npc_migration.migrate(d)
        self.assertTrue(d['career']['social']['story_restricted'])
        self.assertNotIn('ST_LENA',d['career']['social']['relationships'])


if __name__=='__main__': unittest.main()
