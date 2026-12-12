import unittest
from datetime import date
from roster_management import *
class RosterTests(unittest.TestCase):
    def test_movement(self):
        p=PlayerRecord('a','a',('ST',)); closed=date(2018,10,1); opened=date(2019,1,1)
        with self.assertRaises(ValueError):move(p,'a','reserve',closed)
        for _ in range(20):move(p,'a','first',closed);move(p,'a','reserve',closed)
        with self.assertRaises(ValueError):move(p,'b','first',closed,'loan')
        move(p,'b','first',opened,'loan');self.assertEqual(p.loan_from,'a')
        with self.assertRaises(ValueError):move(p,'a','reserve',closed,'return')
        move(p,'a','reserve',opened,'return');self.assertIsNone(p.loan_from)
    def test_growth(self):
        p=PlayerRecord('a','a',('ST',),potential=80,superrookie=True);npc_growth(p,208);self.assertTrue(40<mean(p.attributes.values())<80)
        self.assertEqual(p.growth_factor,PlayerRecord('a','b',('ST',)).growth_factor)
        p.hero=True
        with self.assertRaises(ValueError):npc_growth(p)
    def test_lineup(self):
        pool=[PlayerRecord(str(i),'a',(pos,),dict.fromkeys(FIELDS,70.),'first') for i,(pos,_,_) in enumerate(SHAPES['433'])]
        reserve=PlayerRecord('reserve','a',('ST',),dict.fromkeys(FIELDS,95.),'reserve');pool.append(reserve)
        self.assertNotIn(reserve,lineup(pool,'a'))
        move(reserve,'a','first',date(2018,10,1));self.assertIn(reserve,lineup(pool,'a'))
        reserve.fitness=20;self.assertNotIn(reserve,lineup(pool,'a'))
