from weekly import WeeklyCareer,PROFILES,MENTAL
from statistics import mean
from concurrent.futures import ProcessPoolExecutor
import json
def run(job):
    profile,seed,play=job;c=WeeklyCareer(profile=profile,growth_seed=seed,slot=9);ages=[40];tiers=[0,0,0]
    for w in range(208):
        r=c.advance_week(play_match=play);tiers[r['tier']]+=1
        if (w+1)%52==0:ages.append(round(mean(c.attributes.values()),2))
    return dict(profile=profile,seed=seed,play=play,ages=ages,matches=c.played,tiers=tiers,mental=round(mean(c.attributes[k] for k in MENTAL),2),other=round(mean(c.attributes[k] for k in c.attributes if k not in MENTAL),2))
if __name__=='__main__':
    jobs=[(p,11,True) for p in PROFILES]+[('hero',11,False)]
    with ProcessPoolExecutor(max_workers=4) as pool:rows=list(pool.map(run,jobs))
    with open('weekly_validation.json','w') as f:json.dump(rows,f,indent=2)
    print(json.dumps(rows,indent=2))
