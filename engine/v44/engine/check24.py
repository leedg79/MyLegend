import sys,json
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
from tactics import cases,Tactic
from engine import simulate
from season_check import squad
from fatigue import P
names=['gegenpress_433','gegenpress_4231','counter_442','neutral_433']
def job(x):
 name,seed=x; periods=[[Counter(),Counter()] for _ in range(6)];t,p=simulate(seed,fixed_rosters=(squad(),squad()),tactics=(cases()[name],Tactic()),periods=periods);return name,t,periods
if __name__=='__main__':
 n=int(sys.argv[1]);start=int(sys.argv[2]); out={k:{'team':[Counter(),Counter()],'periods':[[Counter(),Counter()] for _ in range(6)]} for k in names}
 with ProcessPoolExecutor(max_workers=8) as pool:
  for name,t,periods in pool.map(job,[(k,i) for k in names for i in range(start,start+n)],chunksize=5):
   for a,b in zip(out[name]['team'],t):a.update(b)
   for a,b in zip(out[name]['periods'],periods):
    for c,d in zip(a,b):c.update(d)
 for k,r in out.items():
  a,b=r['team'];print(k, {x:round(a[x]/n,2) for x in ['goals','shots','passes','tackles','interceptions']},'GA',round(b['goals']/n,2),flush=True)
  for i,(a,b) in enumerate(r['periods']):print(i,round(a['energy_sum']/max(1,a['samples']),2),round(a['press_sum']/max(1,a['samples']),2),*[round(a[x]/n,2) for x in ['goals','shots','tackles','interceptions']],round(b['goals']/n,2),flush=True)
 json.dump({'n':n,'start':start,'params':P,'results':out},open(f'check24_{start}.json','w'),indent=2)
