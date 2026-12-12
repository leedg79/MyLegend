import unittest
from economy import *
from social import SocialState,catalogue
from weekly import WeeklyCareer

class EconomyTests(unittest.TestCase):
    def setUp(self):
        self.s=SocialState(cash=10_000_000,first_team=True,fame=75)
        self.s.initialize(); self.e=Economy()
    def test_staff_bands(self):
        self.assertEqual(staff_fee(eur(1e8),'A'),eur(7500000))
        self.assertEqual(staff_fee(eur(1e12),'A'),eur(3e8))
    def test_engel(self):
        self.assertAlmostEqual(living_cost(eur(5e6),0),eur(1750000),places=2)
        self.assertLess(living_cost(eur(1e9),0)/eur(1e9),living_cost(eur(2e6),0)/eur(2e6))
    def test_contract(self):
        s,e=self.s,self.e
        with self.assertRaises(ValueError): e.approve_contract(s,{'salary':520000})
        s.contracts['agent']='AGT01'; start=s.cash
        e.approve_contract(s,{'salary':520000,'signing':10000,'bonuses':{'goals':500}})
        e.weekly_pay(s,{'minutes':90,'goals':2});self.assertEqual(s.cash-start,19000)
    def test_ads(self):
        s,e=self.s,self.e;s.contracts['agent']='AGT01'
        self.assertEqual(e.ad_quote(s,75,75),('A',eur(1e9)))
        e.add_ad(s,'brand','sports',12000)
        with self.assertRaises(ValueError): e.add_ad(s,'brand2','sports',12000)
        e.settle_month(s);self.assertEqual(e.ads['brand']['months'],11)
    def test_assets(self):
        s,e=self.s,self.e;e.home(s,'B','London',False);e.buy_car(s,'Volkswagen Golf');before=s.cash
        e.settle_month(s);self.assertAlmostEqual(before-s.cash,(e.house['price']+e.cars['Volkswagen Golf']['price'])*.01/12,places=2)
        self.assertFalse(e.settle_month(s))
    def test_staff_effect(self):
        self.s.register('DOC01','active');self.e.hire(self.s,'coach','DOC01','A');self.e.hire(self.s,'medical','DOC01','B')
        self.assertEqual(self.e.training_multiplier(),1.2);self.assertEqual(self.e.medical_effect(),(.2,.1))
    def test_tutor(self):
        s,e=self.s,self.e;ident=next(k for k,p in catalogue().items() if p['group']=='TUT' and p['country']=='ES');s.register(ident,'active');lang=s.profile(ident)['future_job'];e.hire_tutor(s,ident,lang)
        for i in range(12):
            s.day=f'{2018+i//6}-{i%6+7 if i<6 else i%6+1:02d}-01';e.settle_month(s)
        self.assertEqual(s.languages[lang],50)
    def test_invest(self):
        s,e=self.s,self.e;e.invest(s,'bank',10000);e.settle_month(s,bank_rate=.12);self.assertEqual(e.investments['bank']['value'],10100)
        with self.assertRaises(ValueError):e.invest(s,'property',10000)
        ident=next(k for k,p in catalogue().items() if p['group']=='LAW' and '자산' in p['future_job']);s.register(ident,'active');e.invest(s,'property',10000,ident);a=e.investments['property'];a['value']=11000;a['fee_months']=12;before=s.cash;e.withdraw(s,'property');self.assertEqual(s.cash-before,10940)
    def test_club(self):
        self.assertGreater(club_budget(90,1,1)['income']['broadcast'],club_budget(90,1,20)['income']['broadcast'])
    def test_bridge(self):
        c=WeeklyCareer();s=c.social_state();save(s,Economy());c.update_social(s);c.advance_week(play_match=False,roster_tier=2);self.assertEqual(c.social_state().cash,1750)
        for _ in range(5):c.advance_week(play_match=False,roster_tier=2)
        self.assertTrue(any(x['kind']=='monthly_expenses' for x in c.social_state().ledger))
if __name__=='__main__':unittest.main()
