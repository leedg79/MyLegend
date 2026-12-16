import unittest
from coach_match import Coach,plan,update,trust,band
from engine import simulate
class CoachTests(unittest.TestCase):
    def test_plan(self):
        for pos in ('ST','LW','CB','AM'):
            self.assertIn(len(plan({},pos,(70,80))),range(2,5))
    def test_unchanged_match(self):
        for seed in (1,42,99):
            c=Coach(plan({},'ST',(72,72)))
            a,p=simulate(seed=seed,coach=c);b,q=simulate(seed=seed)
            self.assertEqual(a,b);self.assertEqual(p[0][9].stats,q[0][9].stats)
            r=c.report(p[0][9].stats);self.assertTrue(r['halftime']);self.assertGreater(r['samples'],0)
            self.assertAlmostEqual(r['score'],.4*r['tactics']+.4*r['judgment']+.2*r['execution'],places=1)
    def test_trust(self):
        d={};r={'score':100};update(d,'a',r);self.assertEqual(trust(d,'a'),70);self.assertEqual(trust(d,'b'),65)
        self.assertEqual(band(80),'priority')
    def test_halftime(self):
        c=Coach(['width','cross']);c.half((0,1));self.assertIn('shoot',c.second);c.half((3,1));self.assertEqual(c.half_score,[0,1])
