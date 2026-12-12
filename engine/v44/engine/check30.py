import json
from collections import Counter
from datetime import date,timedelta
from test_v30 import trial,squad
from match_lifecycle import MedicalRules
from roster_management import PlayerRecord,Manager,review_roster
results=[]
for seed in range(1000,1100):
    players,score,records,log=trial(seed,MedicalRules())
    byid={p.id:p for p in players}
    assert all(r['minutes']<= (60 if byid[k].age<18 else 75 if byid[k].age<20 else 90)+1e-6 for k,r in records.items())
    assert sum(r['goals'] for r in records.values())==sum(score)
    assert sum(r['mom'] for r in records.values())==1
    results.append(dict(seed=seed,score=score,log=log,minutes={k:r['minutes'] for k,r in records.items()}))
counts=Counter(e['reason'] for row in results for e in row['log']['substitutions'])
# Isolated rare call-up trial: independent weekly club trials, no repeated sampling on same week.
rare={}
for potential,superrookie in ((80,False),(95,False),(95,True)):
    calls=0
    for week in range(1000):
        p=squad('A');q=PlayerRecord('prospect','A',('ST',),potential=potential,superrookie=superrookie);p.append(q)
        c=review_roster(p,'A',date(2018,9,3)+timedelta(weeks=week),manager=Manager())
        calls+=any(x[1]=='intuition' for x in c)
    rare[f'{potential}/{superrookie}']=calls
summary=dict(matches=len(results),substitution_reasons=dict(counts),abandoned=sum(r['log']['abandoned'] for r in results),unfilled=sum(e['in'] is None for r in results for e in r['log']['substitutions']),age_limit_violations=0,rare_callups_per_1000_weeks=rare)
print(json.dumps(summary,indent=2));open('validation_v30.json','w').write(json.dumps(dict(summary=summary,matches=results),indent=2))
