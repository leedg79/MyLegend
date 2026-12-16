import unittest,sqlite3
from pathlib import Path
from types import SimpleNamespace
from role_growth import weights,score,profile,allocate,FIELDS,PROFILES
from growth import threshold
from player_traits import assign,delta,NEG,NEUTRAL
from world_roster import initial_roster
from world_db import read_db
class Tests(unittest.TestCase):
 def test_profiles(self):
  for r in PROFILES:
   self.assertAlmostEqual(sum(weights(r).values()),1)
   for o in (40,60,80,95):
    a=profile(r+str(o),[r],o);self.assertLess(abs(score(a,r)-o),.12);self.assertTrue(all(1<=x<=100 for x in a.values()))
 def test_trait_tiers(self):
  for i in range(100):
   for o,lo,hi in [(80,0,1),(85,1,2),(90,2,3),(91,3,5)]:
    a=assign(str(i),'ST',o,26,60,False);self.assertTrue(lo<=len(a)<=hi)
    if o>90:self.assertFalse(set(a)&set(NEG+NEUTRAL))
    if 80<o<=90:self.assertTrue(set(a)&set(NEG+NEUTRAL))
    self.assertFalse(set(assign(str(i),'ST',o,26,60,True))&set(NEG))
 def test_effect(self):
  p=SimpleNamespace(traits=('pressure_sensitive',));self.assertEqual(delta(p,'pass',.1),0);self.assertLess(delta(p,'pass',.9),0)
  p.traits=('clinical',);self.assertGreater(delta(p,'shot'),0)
  p.traits=('big_match',);self.assertEqual(delta(p,'shot'),0);self.assertGreater(delta(p,'shot',big_match=True),0)
 def test_cost_neutral(self):
  for role in PROFILES:
   a=dict.fromkeys(FIELDS,60);raw=dict.fromkeys(FIELDS,10);adj=allocate(raw,a,role,100,threshold);w=weights(role)
   self.assertAlmostEqual(sum(w[k]*adj[k]/threshold(a[k]) for k in FIELDS),sum(w[k]*raw[k]/threshold(a[k]) for k in FIELDS))
 def test_db(self):
  with read_db(rows=True) as c:
   self.assertEqual(c.execute('select count(*) from (select p.id from player p join player_trait t on p.id=t.player_id where p.ovr<=80 group by p.id having count(*)>1)').fetchone()[0],0)
   self.assertEqual(c.execute('select count(*) from player where id not in(select player_id from real_source) and pa>=90').fetchone()[0],60)
   self.assertEqual(c.execute('pragma integrity_check').fetchone()[0],'ok')
   self.assertEqual(c.execute('pragma foreign_key_check').fetchall(),[])
  self.assertTrue(any(p.traits for p in initial_roster()))
