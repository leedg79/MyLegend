import unittest
from types import SimpleNamespace as S
from unittest.mock import patch
import career_market as cm
import npc_market as nm
import social_world as sw
from social import SocialState
class Remaining(unittest.TestCase):
 def test_rotation(self):
  self.assertEqual(cm.rotation_probability(65),.18)
  self.assertLess(cm.rotation_probability(0),.18)
  self.assertGreater(cm.rotation_probability(100),.18)
 def test_retire(self):
  p=S(age=54,club='a',tier='first',salary=1,years=1,value=1)
  w=S(players={'p':p},rosters={'a':{'p'}});d={}
  self.assertFalse(nm.retire_age_limit(w,d,2018))
  self.assertEqual(nm.retire_age_limit(w,d,2019)['p']['age'],55)
  self.assertIsNone(p.club);self.assertFalse(w.rosters['a'])
 def test_proposal(self):
  s=SocialState(birthday='2002-07-01',day='2024-07-01')
  s.relationships['X']=dict(status='친구',intimacy=95,trust=95,respect=90,conflict=0,active=True,last=s.day)
  p=dict(id='X',age=22,group='CIV',romance_enabled=True)
  d={};w=sw.state(d);w['inbox'].append(dict(id='p',person='X',kind='proposal',proposal='confess',status='pending'))
  with patch.object(SocialState,'profile',return_value=p):
   s.story_restricted=True
   with self.assertRaises(ValueError):sw.act(d,s,1,'social_inbox',dict(id='p',decision='accept'))
   s.story_restricted=False
   sw.act(d,s,1,'social_inbox',dict(id='p',decision='accept'))
  self.assertEqual(s.relationships['X']['status'],'연인')
  self.assertEqual(w['inbox'][0]['status'],'accepted')
