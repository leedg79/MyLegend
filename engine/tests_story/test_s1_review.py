import unittest
from types import SimpleNamespace
from story_engine.s1 import league_streak, CLUB

class S1Review(unittest.TestCase):
    def test_streak_counts_team_fixtures_not_hero_appearances(self):
        def f(i,score,**kw):
            return dict(date=f'2019-04-{i:02}',home=CLUB,away='other',score=score,tier=2,stage='league') | kw
        rows=[f(1,[1,0]),f(2,[0,1]),f(3,[1,0]),f(4,[1,0]),f(5,[1,0]),f(6,[1,0]),f(7,[1,0]),f(8,[0,1]),f(9,[1,0],tier=1)]
        w=SimpleNamespace(d={'competitions':{'seasons':{'E2018':{'year':2018,'fixtures':rows}}}})
        self.assertEqual(league_streak(w,'2019-04-01'),5)
        self.assertEqual(league_streak(w,'2019-04-04'),3)
        self.assertEqual(league_streak(w,None),0)
