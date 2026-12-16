import unittest, tempfile
from pathlib import Path
from collections import Counter
from social import SocialState, catalogue, EVENTS, club_staff
from career import Career
class SocialTests(unittest.TestCase):
    def test_club(self):
        s=SocialState(); a=club_staff("A","EN"); s.set_club(a); self.assertEqual(len(s.relationships),9); self.assertEqual(a,club_staff("A","EN")); s.set_club(club_staff("B","ES")); self.assertFalse(s.relationships[a[0]["id"]]["active"]); self.assertEqual(len(s.relationships),18)
    def test_catalogue(self):
        p=catalogue(); self.assertEqual(p,catalogue()); self.assertFalse(any(x['group']=='FAM' for x in p.values()))
        import npc_catalogue as npc
        expected=npc.db_catalogue()
        if expected is not None: self.assertEqual(p,expected)
        for g in ('ACT','MOD','SNG','SPM','SPF','WFC'):
            q=[x for x in p.values() if x['group']==g]; self.assertEqual(len(q),5); self.assertEqual(sum(x['appearance']=='S' for x in q),5 if g in ('ACT','MOD','SNG') else 1)
    def test_basic(self):
        s=SocialState(); s.initialize(); self.assertEqual(set(s.relationships),{i for i,p in catalogue().items() if p['group']=='FRD' and p['country']=='KR'}); self.assertEqual(s.languages['한국어'],100)
    def test_active(self):
        s=SocialState(country='DE'); q=s.offer('language'); self.assertEqual(len(q),1); self.assertTrue(s.respond('language',q[0])); self.assertEqual(s.languages['독일어'],3); self.assertEqual(s.cash,970)
    def test_reject(self):
        s=SocialState(); q=s.offer('agent'); s.respond('agent',q[0],'decline'); self.assertFalse(s.relationships); self.assertEqual(s.cash,1000)
    def test_injury(self):
        s=SocialState(country='EN'); self.assertFalse(s.candidates('injury')); s.injured=True; self.assertIn('DOC02',s.candidates('injury')); self.assertNotIn('DOC02',s.candidates('coach'))
    def test_fame(self):
        s=SocialState(country='EN',fame=100); self.assertFalse(s.candidates('party')); s.first_team=True; self.assertTrue(s.candidates('party'))
    def test_chance(self):
        s=SocialState(); q=[]
        for i in range(100):
            q=s.offer('cafe')
            if q: break
        self.assertTrue(q); self.assertFalse(s.relationships); s.respond('cafe',q[0]); self.assertIn(q[0],s.relationships)
    def test_growth(self):
        s=SocialState(); s.advance(365*12); self.assertEqual(s.profile('FRD01')['job'],'스포츠 기자')
    def test_romance(self):
        s=SocialState(country='EN'); s.register('FRD02','basic'); r=s.relationships['FRD02']; r.update(intimacy=70,affinity=70)
        with self.assertRaises(ValueError): s.interact('FRD02','date')
        s.day='2020-07-01'; s.interact('FRD02','date'); self.assertEqual(r['status'],'연인')
        s.register('AGT08','active'); s.relationships['AGT08'].update(intimacy=90,affinity=90)
        with self.assertRaises(ValueError): s.interact('AGT08','date')
        with self.assertRaises(ValueError): s.interact('FAM04','date')
    def test_save(self):
        c=Career(); s=c.social_state(); c.update_social(s)
        with tempfile.TemporaryDirectory() as d:
            f=Path(d)/'save.json'; c.save(f); self.assertEqual(Career.load(f).social_state().relationships,s.relationships)
    def test_introduction(self):
        s=SocialState(); s.initialize(); self.assertFalse(s.candidates('introduction',introducer='FRD01')); s.relationships['FRD01']['intimacy']=50; self.assertTrue(s.candidates('introduction',introducer='FRD01'))
    def test_cooldown(self):
        s=SocialState(); q=s.offer('agent'); s.respond('agent',q[0]); self.assertNotIn(q[0],s.candidates('agent')); s.advance(); self.assertNotIn(q[0],s.candidates('agent'))
if __name__=='__main__': unittest.main()
