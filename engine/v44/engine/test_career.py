import unittest, tempfile
from pathlib import Path
from career import Career
from engine import simulate
from league import SQUADS
class TestCareer(unittest.TestCase):
    def test_save_train(self):
        c=Career(training_points=1);c.train('touch',boost=True);self.assertEqual(c.axp['touch'],18);self.assertEqual(c.attributes['touch'],60)
        with tempfile.TemporaryDirectory() as d:
            p=Path(d)/'career.json';c.save(p);self.assertEqual(Career.load(p),c)
        with self.assertRaises(ValueError):c.train('touch',boost=True)
    def test_deterministic(self):
        c=Career();a,_=c.play(1,limit=120,seed=42);b,_=c.play(1,limit=120,seed=42);self.assertEqual(a,b);self.assertEqual(c.played,0)
    def test_auto_equivalence(self):
        c=Career();r,_=c.play(1,limit=120,seed=42)
        t,_=simulate(seed=42,hero=c.slot,hero_profile=c.attributes,fixed_rosters=(SQUADS[0],SQUADS[1]),patterns=True,anticipation=True,stage=9,limit=120)
        self.assertEqual(r['team_stats'],[dict(x) for x in t])
if __name__=='__main__':unittest.main()
