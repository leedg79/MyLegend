import unittest
from datetime import date
from roster_management import PlayerRecord,Manager,review_roster,play_fixture,FIELDS,SHAPES
from match_lifecycle import MedicalRules,age_limit,recover_day,injury_risk

def squad(club):
    return [PlayerRecord(f'{club}-{pos}-{j}',club,(pos,),dict.fromkeys(FIELDS,80 if j==0 else 72),'first',age=24) for pos,_,_ in SHAPES['433'] for j in range(2)]

def trial(seed=1, rules=None):
    players=squad('A')+squad('B'); byid={p.id:p for p in players}
    for c in ('A','B'):
        byid[f'{c}-ST-0'].age=17
        byid[f'{c}-LW-0'].age=19
    log={};score,records=play_fixture(players,'A','B',seed=seed,medical_rules=rules or MedicalRules(base_injury_per_minute=0),match_log=log)
    return players,score,records,log

class Tests(unittest.TestCase):
    def test_age_limits(self):
        _,_,r,log=trial();self.assertEqual(age_limit(18),75);self.assertEqual(age_limit(20),float('inf'))
        for c in ('A','B'):
            self.assertAlmostEqual(r[f'{c}-ST-0']['minutes'],60);self.assertAlmostEqual(r[f'{c}-LW-0']['minutes'],75)
            self.assertAlmostEqual(r[f'{c}-ST-1']['minutes'],30);self.assertAlmostEqual(r[f'{c}-LW-1']['minutes'],15)
            self.assertEqual(r[f'{c}-ST-1']['starts'],0);self.assertAlmostEqual(sum(v['minutes'] for k,v in r.items() if k.startswith(c+'-')),990)
        self.assertFalse(log['abandoned'])
    def test_fitness(self):
        p=squad('A')+squad('B');p[0].fitness=36;p[1].attributes=dict.fromkeys(FIELDS,40);log={}
        _,r=play_fixture(p,'A','B',medical_rules=MedicalRules(base_injury_per_minute=0),match_log=log)
        self.assertTrue(any(e['reason']=='fitness' and e['out']==p[0].id for e in log['substitutions']))
    def test_risk(self):
        p=squad('A')+squad('B');p[0].fitness=38;p[0].accumulated_fatigue=100;p[1].attributes=dict.fromkeys(FIELDS,40);log={}
        play_fixture(p,'A','B',medical_rules=MedicalRules(base_injury_per_minute=0),match_log=log)
        self.assertTrue(any(e['reason']=='risk' and e['out']==p[0].id for e in log['substitutions']))
    def test_injury(self):
        p=squad('A')+squad('B');log={}
        play_fixture(p,'A','B',medical_rules=MedicalRules(base_injury_per_minute=.2),match_log=log)
        self.assertTrue(any(e['reason']=='injury' for e in log['substitutions']));self.assertTrue(any(q.injury_days>0 for q in p))
        self.assertTrue(log['abandoned'])
    def test_intuition(self):
        p=squad('A');q=PlayerRecord('prospect','A',('ST',),potential=100);p.append(q);m=Manager(intuition_probability=1)
        changes=review_roster(p,'A',date(2018,10,1),manager=m);self.assertEqual(q.tier,'first');self.assertTrue(any(x[1]=='intuition' for x in changes))
        review_roster(p,'A',date(2018,10,2),manager=m);self.assertEqual(q.tier,'first')
        m.intuition_probability=0;review_roster(p,'A',date(2018,10,15),manager=m);self.assertEqual(q.tier,'reserve')
    def test_recovery(self):
        p=squad('A')[0];p.fitness=50;p.injury_days=4;p.accumulated_fatigue=60;recover_day(p);self.assertGreater(p.fitness,50);self.assertEqual(p.injury_days,3);self.assertLess(p.accumulated_fatigue,60)
    def test_sub_limit(self):
        p=squad('A')+squad('B');
        for q in p:
            if q.id.startswith('A-') and q.id.endswith('-0'):q.age=16
        log={};_,r=play_fixture(p,'A','B',medical_rules=MedicalRules(base_injury_per_minute=0),match_log=log)
        self.assertTrue(log['abandoned']);self.assertEqual(sum(e['in'] is not None for e in log['substitutions'] if e['side']==0),3)
        self.assertTrue(all(v['minutes']<=60 for k,v in r.items() if k.startswith('A-') and k.endswith('-0')))
