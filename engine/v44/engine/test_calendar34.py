import unittest
from datetime import date
from calendar34 import World34,slots
class Calendar34Tests(unittest.TestCase):
    def test_regional_a_windows(self):
        w=World34();ds=slots(date(2020,9,1),date(2020,9,15))[:4];w.windows=[(ds[0],ds[-1])];w.national()
        for teams in [w.national_pool(r) for r in w.REGIONS]:
            for t in teams:self.assertEqual(len(w.by_team[t]),4)
        self.assertIn('UNL',{f.competition for _,f in w.rows})
        self.assertEqual(w.validate()['team_gap_violations'],0)
    def test_group_sizes(self):
        for size,expected in [(12,25),(16,31),(24,51),(32,63),(48,103)]:
            w=World34();w.finals_group(2026,'TEST',[f'NT-{i}' for i in range(size)],date(2026,6,1),date(2026,7,15));self.assertEqual(len(w.rows),expected)
    def test_supercup_conflict(self):
        w=World34();d=slots(date(2020,8,1),date(2020,8,5))[0];w.match(2020,'LEAGUE',d,'X','Y');w.single(2020,'SC','X','Z',d);self.assertEqual(w.validate()['team_gap_violations'],0)
