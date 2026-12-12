from engine import simulate
from season_check import squad,SLOTS
from tactics import Tactic
from collections import Counter
from performance import summary
import json,sys
sys.path.insert(0,'/mnt/data/rpg_v24')
# Load previous engine using its distinct module name; shared legacy modules unchanged.
import importlib.util
spec=importlib.util.spec_from_file_location('old_engine','/mnt/data/rpg_v24/engine.py');old=importlib.util.module_from_spec(spec);spec.loader.exec_module(old)
records=[[] for _ in SLOTS]; team=Counter(); mom=Counter(); identical=0
for seed in range(73000,73100):
    kwargs=dict(fixed_rosters=(squad(),squad()),tactics=(Tactic(),Tactic()))
    a,p=simulate(seed,**kwargs);b,q=old.simulate(seed,**kwargs)
    assert all(all(a[k][key]==val for key,val in b[k].items()) for k in (0,1)),seed
    identical+=1
    for k in (0,1):
        team.update(a[k]);
        for i,x in enumerate(p[k]):records[i].append(dict(x.stats));mom[SLOTS[i]]+=x.stats['mom']
out={'matches':100,'unchanged':identical,'team_per_match':{k:v/200 for k,v in team.items()},'players':{s:summary(r) for s,r in zip(SLOTS,records)},'mom':dict(mom)}
open('performance_validation.json','w').write(json.dumps(out,indent=2));print('unchanged',identical);print('team', {k:round(team[k]/200,2) for k in ['goals','big_chances','big_chances_missed','ground_duels','possession_lost','recoveries']});print('ratings',[(s,summary(r)['average_rating']) for s,r in zip(SLOTS,records)]);print('mom',mom)
