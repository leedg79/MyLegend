import unittest
from season import *
class SeasonTest(unittest.TestCase):
 def test_double_round(self):
    c=Calendar();teams=[str(i) for i in range(20)];f=schedule_league(c,'ENG',teams);self.assertEqual(len(f),380);self.assertEqual(len({(g.home,g.away) for g in f}),380)
    self.assertTrue(all(not any(a<=g.day<=b for a,b in WINDOWS) for g in f))
    for t in teams:self.assertEqual(sum(g.home==t for g in f),19)
 def test_points_and_goals(self):
    d=D('2018-09-01');f=[Fixture('x',d,'a','b',score=(3,2)),Fixture('x',d,'c','d',score=(2,0))];r=standings(list('abcd'),f);self.assertEqual([x['team'] for x in r],list('acbd'));self.assertEqual(r[0]['Pts'],3)
 def test_head_to_head(self):
    d=D('2018-09-01');f=[Fixture('x',d,'b','a',score=(1,0)),Fixture('x',d,'a','c',score=(1,0)),Fixture('x',d,'c','b',score=(1,0))];self.assertEqual(standings(list('abc'),f)[0]['Pts'],3)
    f=[Fixture('x',d,'b','a',score=(1,0)),Fixture('x',d,'a','c',score=(2,0)),Fixture('x',d,'b','d',score=(1,0)),Fixture('x',d,'e','b',score=(1,0)),Fixture('x',d,'a','f',score=(0,0))];self.assertEqual(standings(list('abcdef'),f)[0]['team'],'b')
 def test_collision(self):
    c=Calendar();d=D('2019-01-05');c.add(Fixture('cup',d,'a','b'));self.assertRaises(ValueError,c.add,Fixture('league',d,'a','c'))
 def test_cup(self):
    c=Calendar();t=list('abcd');q=dict.fromkeys(t,72);w=knockout_round(c,'cup','SF',t,[D('2019-04-01'),D('2019-04-08')],q,1);self.assertEqual(len(w),2);self.assertEqual(len(c.fixtures),4)
 def test_era(self):self.assertNotIn('UECL',available_competitions(2018));self.assertIn('UECL',available_competitions(2021))
 def test_head_to_head_actual_tie(self):
    d=D('2019-01-01');f=[Fixture('x',d,'b','a',score=(2,1)),Fixture('x',d,'a','c',score=(2,1)),Fixture('x',d,'b','d',score=(1,2))];r=standings(list('abcd'),f);self.assertLess([x['team'] for x in r].index('b'),[x['team'] for x in r].index('a'))
 def test_runner(self):
    from test_v30 import squad
    c=Calendar();import_fixtures(c,[dict(competition='test',date='2018-08-18',home='A',away='B'),dict(competition='test',date='2018-08-25',home='B',away='A')]);p=squad('A')+squad('B');r=SeasonRunner(c,dict(A=80,B=80),p,'A').run();self.assertEqual(len(r),2);self.assertTrue(all(f.score is not None for f in c.fixtures))
