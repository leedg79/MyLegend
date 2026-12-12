from engine import simulate,ROLE_GROUP
from balance import B
from league import SQUADS
from collections import Counter
import json,sys

def run(seeds, exact_baseline=False):
    total=Counter();groups={g:Counter() for g in set(ROLE_GROUP)};errors=0
    for k in seeds:
        i,j=[(0,1),(6,7),(0,19),(14,15)][(k//6)%4 if exact_baseline else k%4];style=('balanced','low_counter' if (k//3 if exact_baseline else k)%2 else 'balanced')
        ts,ps=simulate(73100+k,hero=[2,6,10][k%3],hero_profile=dict.fromkeys(SQUADS[i][0],60),fixed_rosters=(SQUADS[i],SQUADS[j]),style=style,patterns=True,anticipation=True,stage=9)
        for t,p in zip(ts,ps):
            total.update(t)
            for g,a in zip(ROLE_GROUP,p):groups[g].update(a.stats)
            errors+=sum(abs(sum(a.stats[x] for a in p)-t[x])>1e-6 for x in t if x!='possession_seconds')
    n=2*len(seeds);keys=['passes','shots','goals','assists','dribbles','tackles','interceptions','xg','key_pass']
    res={'matches':n//2,'team':{k:round(total[k]/n,2) for k in keys},'rates':{k:round(100*total[a]/max(1,total[b]),2) for k,a,b in [('pass','completed','passes'),('dribble','dribble_success','dribbles'),('tackle','tackle_success','tackles')]},'per_player':{g:{k:round(c[k]/n/ROLE_GROUP.count(g),2) for k in keys} for g,c in groups.items()},'shares':{g:{k:round(100*c[k]/max(1,total[k]),2) for k in keys} for g,c in groups.items()},'errors':errors}
    return res
if __name__=='__main__':
    r=run(range(int(sys.argv[1]) if len(sys.argv)>1 else 24));print(json.dumps(r,indent=1))
