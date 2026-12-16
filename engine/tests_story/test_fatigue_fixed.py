import unittest
from collections import Counter
from types import SimpleNamespace
from story_engine.scripted_match import apply
class FatigueFixed(unittest.TestCase):
    def test_loss_and_minutes(self):
        teams=[[SimpleNamespace(slot=i,stats=Counter(minutes=90,starts=1,appearances=1)) for i in range(11)] for _ in range(2)]
        totals,teams,timeline=apply(dict(hero=dict(starts=True,exit_minute=70),force_loss=True,timeline=[dict(event='substitution',reason='fatigue',minute=70)]),([Counter(goals=2),Counter(goals=0)],teams),9,'433',[[None]*11,[None]*11])
        self.assertEqual([t['goals'] for t in totals],[2,3]);self.assertEqual(teams[0][9].stats['minutes'],70);self.assertEqual(timeline[0]['reason'],'fatigue')
