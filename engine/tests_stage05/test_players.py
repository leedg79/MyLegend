import unittest
from datetime import date
from types import SimpleNamespace
from copy import deepcopy
from story_engine import db_players as p, realmoves
import npc_market as nm
from world_db import read_db
from role_growth import score
from engine import FIELDS

class Players(unittest.TestCase):
    def test_story_overlay(self):
        with read_db() as db:
            r=db.execute('select id,name,nation,start_age,tier,positions,attrs from initial_player where id=?',(p.DAVID,)).fetchone()
        self.assertEqual(p.filter_rows({},[r]),[r])
        d={'story':{'mode':'test'}}
        a=p.filter_rows(d,[r,('story-david-miku',*r[1:])]); self.assertEqual(len(a),1)
        self.assertEqual(round(score(dict(zip(FIELDS,a[0][-1])),'ST')),83)
        d['story']['npc']={'david_miku':{'retired':True}}
        self.assertEqual(p.filter_rows(d,[r]),[])
    def test_transfer_and_retirement(self):
        d={'story':{'mode':'test'}}
        nm.reset(); w=nm.world(44,d)
        self.assertTrue(set(p.RECRUITS)<=realmoves.pins(d,date(2018,7,1)))
        before={i:w.players[i].club for i in p.RECRUITS}
        p.sync(d,SimpleNamespace(today=date(2019,7,1),promotions=lambda c:[]))
        self.assertEqual(before,{i:w.players[i].club for i in p.RECRUITS})
        p.sync(d,SimpleNamespace(today=date(2019,7,1),promotions=lambda c:[(2018,None,True,1)]))
        self.assertTrue(all(w.players[i].club==p.LP for i in p.RECRUITS))
        self.assertEqual(len(nm.state(d)['events']),3)
        p.sync(d,SimpleNamespace(today=date(2019,7,8),promotions=lambda c:[(2018,None,True,1)]))
        self.assertEqual(len(nm.state(d)['events']),3)
        d['story']['npc']={'david_miku':{'retired':True}}
        p.sync(d,SimpleNamespace(today=date(2020,7,1),promotions=lambda c:[]))
        nm.reset(); w=nm.world(44,deepcopy(d))
        self.assertEqual(w.players[p.DAVID].tier,'retired')
        self.assertNotIn(p.DAVID,w.rosters[p.LP])
        self.assertTrue(all(w.players[i].club==p.LP for i in p.RECRUITS))
