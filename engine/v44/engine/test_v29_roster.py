import unittest
from roster_management import *
D=date(2018,10,1)
def make(id,pos,ovr,tier='first',**kw):return PlayerRecord(id,'A',(pos,),dict.fromkeys(FIELDS,ovr),tier,**kw)
def team():return [make(f'{pos}{j}',pos,80 if j==0 else 72) for pos,_,_ in SHAPES['433'] for j in range(2)]
class Tests(unittest.TestCase):
 def test_rotation(self):
  p=team(); m=Manager(90); counts={x.id:0 for x in p}
  for i in range(9):
   m.fixtures=i
   for x in lineup(p,'A',manager=m):counts[x.id]+=1
  self.assertTrue(all(n==(6 if k.endswith('0') else 3) for k,n in counts.items()))
 def test_normal(self):
  p=team();m=Manager(50,2);self.assertTrue(all(x.id.endswith('0') for x in lineup(p,'A',manager=m)))
 def test_injury(self):
  p=team();m=Manager(90,2);next(x for x in p if x.id=='ST1').injury_days=3
  self.assertIn('ST0',[x.id for x in lineup(p,'A',manager=m)])
 def test_challenge(self):
  p=team();q=make('new','ST',78,'youth');p.append(q);review_roster(p,'A',D);self.assertEqual(q.tier,'first');self.assertEqual(next(x for x in p if x.id=='ST1').tier,'reserve')
 def test_injury_cover(self):
  p=team();q=make('new','ST',65,'reserve');p.append(q); injured=next(x for x in p if x.id=='ST1');injured.injury_days=21;review_roster(p,'A',D);self.assertEqual(q.tier,'first');self.assertEqual(injured.tier,'first');injured.injury_days=0;review_roster(p,'A',D);self.assertEqual(q.tier,'reserve')
 def test_hero(self):
  p=team();q=make('hero','ST',99,'youth',hero=True,scout_overall={'ST':65});p.append(q);review_roster(p,'A',D);self.assertEqual(q.tier,'youth');q.scout_overall['ST']=79;review_roster(p,'A',D);self.assertEqual(q.tier,'first')
 def test_poor_form(self):
  p=team();q=make('new','ST',70,'reserve');p.append(q);next(x for x in p if x.id=='ST1').recent_ratings=[5.5]*5;review_roster(p,'A',D);self.assertEqual(q.tier,'first')
