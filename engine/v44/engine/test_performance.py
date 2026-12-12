import unittest
from engine import simulate
from performance import summary, UNAVAILABLE
from season_check import squad
from tactics import Tactic
class PerformanceTest(unittest.TestCase):
    def test_accounting(self):
        for seed in range(10):
            totals,teams=simulate(seed,fixed_rosters=(squad(),squad()),tactics=(Tactic(),Tactic()))
            self.assertEqual(sum(t['mom'] for t in totals),1)
            self.assertEqual(totals[0]['fouls'],totals[1]['fouled'])
            self.assertEqual(totals[1]['fouls'],totals[0]['fouled'])
            for t,players in zip(totals,teams):
                self.assertEqual(t['minutes'],990)
                for p in players:
                    s=p.stats
                    self.assertTrue(3<=s['rating_sum']<=10)
                    for a,b in [('long_completed','long_passes'),('ground_wins','ground_duels'),('big_chances_missed','big_chances')]:self.assertLessEqual(s[a],s[b])
                    self.assertTrue(all(k not in s for k in UNAVAILABLE))
    def test_summary(self):
        a=summary([{'appearances':1,'minutes':45,'goals':1,'passes':10,'completed':8,'rating_sum':7.0},{'appearances':1,'minutes':90,'passes':30,'completed':15,'rating_sum':8.0}])
        self.assertEqual(a['per90']['goals'],.67);self.assertEqual(a['percentages']['pass_pct'],57.5);self.assertEqual(a['average_rating'],7.5)
        self.assertIsNone(a['percentages']['save_pct'])
