import unittest
from engine import simulate
from career import Career

class TestBalance(unittest.TestCase):
    def test_match_accounting(self):
        for seed in (31,32,33):
            totals, teams=simulate(seed)
            for t, players in zip(totals,teams):
                for key in t:
                    if key!='possession_seconds':self.assertAlmostEqual(t[key],sum(p.stats[key] for p in players))
                for a,b in [('completed','passes'),('goals','on_target'),('on_target','shots'),('assists','goals'),('dribble_success','dribbles'),('tackle_success','tackles')]:self.assertLessEqual(t[a],t[b])
                self.assertTrue(all(v>=0 for v in t.values()))
    def test_manual_career(self):
        c=Career(); result,trace=c.play(1,lambda s:0,seed=91)
        self.assertGreater(result['choices'],0)
        self.assertEqual(c.played,1)
        self.assertTrue(trace)
        self.assertEqual(trace[-1]['score'],result['score'])
    def test_reproducible_full_match(self):
        a,_=simulate(101);b,_=simulate(101);self.assertEqual(a,b)
