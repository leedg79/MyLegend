import unittest
from tactics import cases,Tactic,SHAPES
from engine import simulate
from season_check import squad
class TestTactics(unittest.TestCase):
    def test_shapes(self):
        for s in SHAPES.values():
            self.assertEqual(len(s),11);self.assertEqual(len(set(p[0] for p in s)),11);self.assertEqual(s[0][0],'GK')
    def test_tactical_accounting(self):
        for t in cases().values():
            ts,ps=simulate(123,fixed_rosters=(squad(),squad()),tactics=(t,Tactic()),limit=600)
            for team,players in zip(ts,ps):
                for k,v in team.items():
                    self.assertGreaterEqual(v,0)
                    if k!='possession_seconds':self.assertAlmostEqual(v,sum(p.stats[k] for p in players))
                self.assertLessEqual(team['completed'],team['passes'])
    def test_long_pass_opportunity(self):
        t=cases()['length_long'];a,_=simulate(112,tactics=(t,Tactic()));self.assertGreater(a[0]['long_passes'],0)
        b,_=simulate(112,tactics=(Tactic(),Tactic()));self.assertEqual(b[0]['long_passes'],0)
