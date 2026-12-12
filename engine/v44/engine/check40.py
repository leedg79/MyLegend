from concurrent.futures import ProcessPoolExecutor
from statistics import mean
import json
from weekly import WeeklyCareer
from role_growth import score, effective_count
ROLES={'GK':0,'CB':2,'FB':1,'DM':5,'CM':6,'AM':7,'WG':8,'ST':9}
def run(job):
    role,seed=job;c=WeeklyCareer(position=role,slot=ROLES[role],growth_seed=seed);ages=[40.];earned=0
    for w in range(208):
        r=c.advance_week();earned+=sum(r['axp_earned'].values())
        if (w+1)%52==0:ages.append(round(score(c.attributes,role),2))
    return dict(role=role,seed=seed,ages=ages,mean=mean(c.attributes.values()),earned=earned,matches=c.played,effective_count=effective_count(role))
if __name__=='__main__':
    jobs=[(r,s) for r in ROLES for s in (11,)]
    with ProcessPoolExecutor(max_workers=8) as pool:rows=list(pool.map(run,jobs))
    with open('../growth40_results.json','w') as f:json.dump(rows,f,indent=2)
    for x in rows:print(x)
