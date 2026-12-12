import unittest
from social import SocialState, catalogue
from referrals import network, candidates, PURPOSES

class ReferralTests(unittest.TestCase):
    def state(self):
        s=SocialState(country='EN', fame=80, first_team=True)
        s.register('AGT01','active'); s.contracts['agent']='AGT01'
        return s
    def test_purposes(self):
        for purpose in PURPOSES:
            s=self.state(); self.assertTrue(s.offer_referral('AGT01',purpose),purpose)
    def test_accept(self):
        s=self.state(); i=s.offer_referral('AGT01','sponsor')[0]
        self.assertNotIn(i,s.relationships); self.assertTrue(s.respond_referral(i)); self.assertEqual(s.relationships[i]['introduced_by'],'AGT01'); self.assertNotIn('shoot',s.contracts); self.assertEqual(s.hours_used,1); self.assertFalse(s.offer_referral('AGT01','doctor'))
    def test_decline(self):
        s=self.state(); i=s.offer_referral('AGT01','doctor')[0]; s.respond_referral(i,'decline'); self.assertNotIn(i,s.relationships)
    def test_gates(self):
        s=self.state(); s.first_team=False; self.assertFalse(s.offer_referral('AGT01','sponsor')); self.assertTrue(s.offer_referral('AGT01','doctor'))
    def test_chain(self):
        s=self.state(); i=s.offer_referral('AGT01','sponsor')[0]; s.respond_referral(i); s.advance(15); s.relationships[i].update(intimacy=60,trust=60); q=s.offer_referral(i); self.assertTrue(q); j=q[0]; s.respond_referral(j); self.assertEqual(s.relationships[j]['introduced_by'],i)
    def test_graph(self):
        g=network(); self.assertTrue(all(i in g[j] for i,js in g.items() for j in js)); self.assertTrue(all(i not in js for i,js in g.items()))
    def test_unregistered(self):
        s=self.state(); self.assertFalse(candidates(s,'AGT02','doctor'))
