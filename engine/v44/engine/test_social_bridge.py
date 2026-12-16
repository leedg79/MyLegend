import unittest
from weekly import WeeklyCareer
from social_bridge import connect_week

class BridgeTests(unittest.TestCase):
    def test_week(self):
        c=WeeklyCareer(); c.advance_week(play_match=False,roster_tier=2)
        s=c.social_state(); self.assertEqual(s.day,'2018-07-08'); self.assertEqual(s.cash,1750); self.assertTrue(s.first_team); self.assertEqual(len(s.club_people),9)
        connect_week(c,{'week':1},{},club_id='Barcelona',country='ES',tier=2)
        self.assertEqual(c.social_state().cash,1750)
    def test_injury_and_transfer(self):
        c=WeeklyCareer(); c.advance_week(play_match=False,injury_days=14)
        s=c.social_state(); self.assertTrue(s.injured); self.assertEqual(s.offers['injury'],[])  # Spain has only a nutritionist in the starting DB; self.assertEqual(s.location,'ES')
        c.social_club_id='Bayern'; c.social_country='DE'; c.advance_week(play_match=False)
        s=c.social_state(); self.assertEqual(s.injury_days,7); self.assertEqual(s.country,'KR'); self.assertEqual(s.location,'DE'); self.assertTrue(s.candidates('language')); self.assertFalse(s.relationships['CLUB:Barcelona:0']['active'])
    def test_ledger(self):
        c=WeeklyCareer(); c.advance_week(play_match=False)
        s=c.social_state(); p=s.offer('language')[0]; s.respond('language',p); self.assertEqual(s.ledger[-1]['amount'],-30); self.assertEqual(s.cash,970)
    def test_performance(self):
        c=WeeklyCareer(); events=connect_week(c,{'week':1},{'minutes':90,'goals':2,'mom':1,'rating_sum':9},club_id='Barcelona',country='ES',tier=2)
        self.assertGreater(c.social_state().fame,0)
        self.assertTrue(c.social_state().first_team)
