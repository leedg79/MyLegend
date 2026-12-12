from engine import simulate, FIELDS
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
import json,sys
SLOTS=['GK','LB','LCB','RCB','RB','DM','LCM','RCM','LW','ST','RW']
def squad():
    a=[dict.fromkeys(FIELDS,75) for _ in SLOTS]
    for i,k in enumerate(SLOTS):
        for f in {'GK':['agility','concentration','jump'],'LB':['pace','tackle'],'RB':['pace','tackle'],'LCB':['heading','strength','tackle'],'RCB':['heading','strength','tackle'],'DM':['tackle','vision'],'LCM':['kick','vision','decisions'],'RCM':['kick','vision','decisions'],'LW':['dribble','pace'],'RW':['dribble','pace'],'ST':['shooting','composure']}[k]:a[i][f]=83
    return a
ELITE=dict(shooting=97,composure=96,dribble=99,touch=98,decisions=96,creativity=99,vision=96,kick=94,agility=98,pace=88)
def game(seed):
    result=[]
    for star in (False,True):
        a=squad();b=squad()
        t,p=simulate(seed,fixed_rosters=(a,b),hero=10,hero_profile=ELITE if star else None)
        result.append(([dict(x.stats) for x in p[0]],dict(t[0])))
    return result

def run(start,n):
    c=[[Counter() for _ in SLOTS] for _ in range(2)]; t=[Counter(),Counter()]
    with ProcessPoolExecutor(max_workers=8) as pool:
        for r in pool.map(game,range(start,start+n),chunksize=8):
            for j,(ps,ts) in enumerate(r):
                t[j].update(ts)
                for i,p in enumerate(ps):c[j][i].update(p)
    return [{ 'goals':{s:round(p['goals']*38/n,2) for s,p in zip(SLOTS,c[j])},'shots':{s:round(p['shots']/n,2) for s,p in zip(SLOTS,c[j])},'team':{k:round(v/n,3) for k,v in t[j].items()},'matches':n} for j in range(2)]
if __name__=='__main__':
    r=run(int(sys.argv[1]),int(sys.argv[2]));print(json.dumps(r,indent=2))
