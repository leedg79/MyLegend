import unittest,tempfile
from pathlib import Path
from weekly import WeeklyCareer,FIELDS
class WeeklyTests(unittest.TestCase):
    def test_week_and_awards(self):
        c=WeeklyCareer();r=c.advance_week();self.assertEqual((c.week,c.played,r['minutes']),(1,1,90));self.assertGreater(r['match_raw']['vision'],r['match_raw']['kick']);self.assertGreater(r['training_raw']['kick'],r['training_raw']['vision']);self.assertEqual(len(c.history),1)
    def test_no_match(self):
        c=WeeklyCareer();r=c.advance_week(play_match=False);self.assertEqual(sum(r['match_raw'].values()),0);self.assertEqual(c.played,0)
        with self.assertRaises(ValueError):c.train('kick')
    def test_cap_and_calendar(self):
        c=WeeklyCareer(profile='super80',attributes=dict.fromkeys(FIELDS,80),week=51);c.advance_week();self.assertEqual(c.age,17);self.assertEqual(c.played,0);self.assertEqual(max(c.attributes.values()),80)
    def test_save(self):
        c=WeeklyCareer();c.advance_week(play_match=False)
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'save.json';c.save(p);self.assertEqual(WeeklyCareer.load(p),c)
