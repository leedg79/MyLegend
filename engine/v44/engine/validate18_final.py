from engine import simulate,ROLES
from league import QUALITY,SQUADS
from concurrent.futures import ProcessPoolExecutor
import json

def run(job):
 stage,i,j=job
 t,p=simulate(980000+i*20+j,quality=(QUALITY[i],QUALITY[j]),style=('balanced','low_counter' if QUALITY[i]-QUALITY[j]>=8 else 'balanced'),hero=10,hero_elite=i==0,fixed_rosters=(SQUADS[i],SQUADS[j]),hero_role='free',patterns=True,anticipation=True,player_traits={(0,10):('cut_inside','shoot','dribble')} if i==0 else {},stage=stage,limit=1200)
 return dict(stage=stage,i=i,j=j,teams=[dict(x) for x in t],players=[[dict(z.stats) for z in g] for g in p])
if __name__=='__main__':
 jobs=[(s,i,j) for s in [6,8] for i,j in [(0,19),(0,1),(6,7),(14,15)]]
 with ProcessPoolExecutor(max_workers=8) as pool,open('validation18_final.jsonl','w') as f:
  for r in pool.map(run,jobs):
   f.write(json.dumps(r)+'\n');f.flush();print(r['stage'],r['i'],[x.get('goals',0) for x in r['teams']],flush=True)
