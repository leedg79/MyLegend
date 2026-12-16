import unittest
from types import SimpleNamespace as NS
from datetime import date
from story_engine.s1 import CLUB, callup_due, objective

class Linkage(unittest.TestCase):
    def test_callup(self):
        c=NS(social_club_id=CLUB,social_state=lambda:NS(date=date(2018,9,1)))
        d={'story':{'mode':'lp','events':{'LP01a':{'state':'completed'}}},'competitions':{'seasons':{'E2018':{'fixtures':[dict(tier=2,stage='league',home=CLUB,away='x',score=[1,0]) for _ in range(3)]}}}}
        self.assertTrue(callup_due(d,c));d['story']['mode']=None;self.assertFalse(callup_due(d,c))
    def test_watched_fixed_not_rewarded(self):
        rows=[dict(season=2018,club=CLUB,fixture_id=str(i),home=True,date=f'2018-10-0{i}',goals=1,assists=0) for i in (1,2)]
        w=NS(story={'events':{'CC06':{'at':'2018-09-30'}},'fixed':{'x':{'fixture':'1'}}},matches=lambda:rows,today=date(2018,10,3))
        self.assertFalse(objective(dict(metric='goal_plus_assist_watched_match',min=1),w).ok)
        w.story['fixed']={};self.assertTrue(objective(dict(metric='goal_plus_assist_watched_match',min=1),w).ok)
