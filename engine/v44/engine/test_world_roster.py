import unittest
from collections import Counter
from world_roster import connect, initial_roster, new_entrants
from roster_management import overall, lineup
class TestWorldRoster(unittest.TestCase):
    @classmethod
    def setUpClass(cls):cls.players=initial_roster()
    def test_initial_future_separate(self):
        ids={p.id for p in self.players}; self.assertEqual(len(ids),len(self.players)); self.assertEqual(len(ids),19778)
        for y in range(2019,2026):
            ps=new_entrants(y,ids); self.assertTrue(ps);self.assertFalse(ids.intersection(p.id for p in ps));ids.update(p.id for p in ps)
        self.assertEqual(len(ids),20677);self.assertFalse(new_entrants(2026,ids))
    def test_source_ratings(self):
        with connect() as c:expected=dict(c.execute('select id,ovr from initial_player where id like \'fifa-%\''))
        for p in self.players:
            if p.id in expected:self.assertAlmostEqual(max(overall(p,r) for r in p.positions),expected[p.id],places=7)
    def test_messi_profile(self):
        p=next(p for p in self.players if p.id=='fifa-158023');self.assertEqual(max(overall(p,r) for r in p.positions),99);self.assertLess(p.attributes['tackle'],40);self.assertGreater(p.attributes['dribble'],90)
    def test_no_future_rating_override(self):
        with connect() as c:
            r=c.execute('select source_ovr from real_source where source_id=239085').fetchone();self.assertEqual(r[0],67)
    def test_integrity(self):
        with connect() as c:
            self.assertEqual(c.execute('pragma integrity_check').fetchone()[0],'ok');self.assertEqual(c.execute('pragma foreign_key_check').fetchall(),[])
            self.assertEqual(c.execute('select count(*) from club join league on league_id=league.id where active=1').fetchone()[0],279)
if __name__=='__main__':unittest.main()
