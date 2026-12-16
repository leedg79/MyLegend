import unittest
from types import SimpleNamespace as S
from selection_retirement import choose_ranked, upset_probability, retirement_probability
import npc_market as nm

class Rules(unittest.TestCase):
    def test_bands(self):
        for gap,p in [(0,0),(10,0),(11,.05),(20,.05),(21,.1),(31,.15),(41,.2),(51,.3),(61,.4),(81,.5),(100,.5)]:
            self.assertEqual(upset_probability(0,gap),p)
    def test_selection(self):
        r=[('a',95,15),('b',75,70)]
        self.assertEqual(choose_ranked(r,.29),'b')
        self.assertEqual(choose_ranked(r,.30),'a')
        self.assertEqual(choose_ranked([('a',95,90),('b',75,10)],0),'a')
    def test_retirement(self):
        for age,p in [(33,0),(34,.4),(35,.7),(36,1),(40,1)]:
            self.assertEqual(retirement_probability(age,10,20,40),p)
        self.assertEqual(retirement_probability(36,4,4,40),0)
        self.assertEqual(retirement_probability(36,3,None,40),1)
        self.assertEqual(retirement_probability(36,0,20,40,True),0)
    def test_market_removal(self):
        p=S(age=36,club='a',tier='first',salary=1,years=1,value=1)
        others={str(i):S(age=25,club='a',tier='first') for i in range(11)}
        w=S(players={'p':p,**others},rosters={'a':{'p',*others}})
        d={'pstats':{'seasons':{'2018':{'ESP1':{'p':[0],**{i:[1] for i in others}}}}},'competitions':{'seasons':{'E2018':{'fixtures':[dict(tier=2,home='a',away='b',score=[0,0])]}}}}
        self.assertEqual(nm.retire_low_usage(w,d,2019)['p']['reason'],'low_usage')
        self.assertIsNone(p.club)
