import unittest
from datetime import date
from types import SimpleNamespace as NS
from story_engine.s1 import objective, CLUB
from story_engine.quests import condition_text
class Remaining(unittest.TestCase):
    def test_return(self):
        rows=[dict(season=2018,club=CLUB,fixture_id='a',date='2019-02-10',rating=8),dict(season=2018,club=CLUB,fixture_id='b',date='2019-02-17',rating=9)]
        w=NS(story={'events':{'LP03a':{'at':'2019-02-01'}}},d={'body':{'history':[dict(part='ankle',date='2019-02-01',ended='2019-02-09')]}},matches=lambda:rows,today=date(2019,2,18))
        q=dict(metric='return_match_rating',min=7)
        self.assertTrue(objective(q,w).ok)
        w.story['fixed']={'x':{'fixture':'a'}}
        self.assertFalse(objective(q,w).ok)
        w.story['fixed']={};w.d['body']['history']=[]
        self.assertFalse(objective(q,w).ok)
    def test_label(self):
        self.assertEqual(condition_text({'objective':{'metric':'return_match_rating','min':7}}),'복귀 경기 평점 7 이상')
