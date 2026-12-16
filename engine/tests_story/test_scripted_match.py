import unittest
from collections import Counter
from types import SimpleNamespace
from story_engine.scripted_match import apply

class ScriptedMatch(unittest.TestCase):
    def test_debut(self):
        teams=[[SimpleNamespace(slot=i,stats=Counter(minutes=90,starts=1,appearances=1,shots=2,on_target=1,goals=int(i==9))) for i in range(11)] for _ in range(2)]
        ids=[[str(i) for i in range(11)] for _ in range(2)]
        fx=dict(team_score=2,opponent_score=1,hero=dict(starts=False,enter_minute=60,goals=1,assists=0),timeline=[dict(side='opponent',event='goal'),dict(side='team',event='goal',player='hero'),dict(side='team',event='goal',player='story-david-miku')])
        totals,players,timeline=apply(fx,([Counter(goals=1),Counter(goals=1)],teams),9,'433',ids,'story-david')
        self.assertEqual([x['goals'] for x in totals],[2,1]); self.assertEqual(players[0][9].stats['minutes'],30); self.assertEqual(players[0][9].stats['starts'],0); self.assertEqual(players[0][ids[0].index('story-david')].stats['goals'],1); self.assertEqual(timeline,fx['timeline'])
    def test_unspecified_score(self):
        teams=[[SimpleNamespace(slot=i,stats=Counter(minutes=90,starts=1,appearances=1)) for i in range(11)] for _ in range(2)]
        totals,_,_=apply(dict(hero=dict(goals=3)),([Counter(),Counter(goals=2)],teams),9,'433',[[None]*11,[None]*11]); self.assertEqual([t['goals'] for t in totals],[3,2])

    def test_latest_conditions(self):
        from story_engine.loader import catalog
        fx={f['fixed_id']:f for f in catalog().fixed}
        def run(key, shots=4, minutes=90, starts=1, opponent=4):
            teams=[[SimpleNamespace(slot=i,stats=Counter(minutes=90,starts=1,appearances=1)) for i in range(11)] for _ in range(2)]
            teams[0][9].stats.update(dict(on_target=shots,shots=shots,minutes=minutes,starts=starts)); teams[0][9].stats['minutes']=minutes; teams[0][9].stats['starts']=starts
            return apply(fx[key],([Counter(goals=0),Counter(goals=opponent)],teams),9,'433',[[None]*11,[None]*11])
        for shots in (0,4):
            totals,teams,_=run('LP03b',shots=shots)
            self.assertEqual([t['goals'] for t in totals],[0,2])
            self.assertEqual(teams[0][9].stats['dribble_success'],5)
            self.assertEqual(teams[0][9].stats['on_target'],shots)
        _,teams,_=run('LP01d_2',minutes=25,starts=0)
        self.assertEqual((teams[0][9].stats['minutes'],teams[0][9].stats['starts'],teams[0][9].stats['goals']),(25,0,1))
        _,teams,_=run('LP01d_2')
        self.assertEqual(teams[0][9].stats['minutes'],45)
        totals,teams,_=run('copa_final')
        self.assertEqual(teams[0][9].stats['goals'],3)
        self.assertEqual([t['goals'] for t in totals],[3,4])
