from engine import simulate, roster, FIELDS, ROLES
from random import Random
from collections import Counter
from concurrent.futures import ProcessPoolExecutor
import json,csv,time
NAMES=['Barcelona','Real Madrid','Atletico','Sevilla','Valencia','Villarreal','Betis','Real Sociedad','Athletic','Celta','Getafe','Espanyol','Eibar','Levante','Alaves','Girona','Leganes','Valladolid','Rayo','Huesca']
QUALITY=[90,89,88,86,85,84,83,82,82,81,80,80,79,79,78,78,77,76,75,75]
SQUADS=[[p.a for p in roster(Random(811+i),0,q)] for i,q in enumerate(QUALITY)]
ELITE=dict(zip(FIELDS,[99,99,96,97,65,45,98,98,97,85,98,99,82,87,96,98,70,86,85,65]))
def game(pair):
 h,a,role=pair; seed=980000+h*20+a
 # Engine has no home advantage; orient protagonist as side zero.
 i,j=(a,h) if a==0 else (h,a)
 t,p=simulate(seed,quality=(QUALITY[i],QUALITY[j]),hero=10,hero_elite=i==0,fixed_rosters=(SQUADS[i],SQUADS[j]),hero_role=role)
 return h,a,i,j,t,[[dict(z.stats) for z in g] for g in p]
def main():
 rows=[Counter() for _ in NAMES]; players=[[Counter() for _ in ROLES] for _ in NAMES]; total=Counter(); games=[]; splits={k:Counter() for k in ['88-90','82-87','75-81']}
 with ProcessPoolExecutor(max_workers=8) as pool:
  for h,a,i,j,t,p in pool.map(game,[(h,a,'normal') for h in range(20) for a in range(20) if h!=a],chunksize=3):
   for k,l,stats,opp,ps in [(i,j,t[0],t[1],p[0]),(j,i,t[1],t[0],p[1])]:
    g,c=stats['goals'],opp['goals']; rows[k].update(dict(P=1,W=int(g>c),D=int(g==c),L=int(g<c),GF=g,GA=c,Pts=3*int(g>c)+int(g==c))); rows[k].update(stats);total.update(stats)
    for idx,s in enumerate(ps):players[k][idx].update(s)
    assert sum(s.get('goals',0) for s in ps)==g
    if k==0:
     band='88-90' if QUALITY[l]>=88 else '82-87' if QUALITY[l]>=82 else '75-81'; splits[band].update(ps[10]);splits[band]['matches']+=1
   games.append([NAMES[h],NAMES[a],t[0 if h==i else 1]['goals'],t[0 if a==i else 1]['goals']])
 table=sorted([dict(team=n,quality=q,**r) for n,q,r in zip(NAMES,QUALITY,rows)],key=lambda r:(r['Pts'],r['GF']-r['GA'],r['GF']),reverse=True)
 scorers=sorted([dict(team=n,role=ROLES[j],slot=j,**s) for n,ps in zip(NAMES,players) for j,s in enumerate(ps)],key=lambda r:r.get('goals',0),reverse=True)
 result=dict(table=table,hero=dict(players[0][10]),total=dict(total),splits={k:dict(v) for k,v in splits.items()},scorers=scorers)
 open('results.json','w').write(json.dumps(result,indent=2));
 with open('fixtures.csv','w') as f: w=csv.writer(f);w.writerow(['home','away','home_goals','away_goals']);w.writerows(games)
 print('table',[(r['team'],r['quality'],r['Pts'],r['GF'],r['GA']) for r in table]);print('hero',result['hero']);print('total',result['total']);print('top',[(r['team'],r['role'],r.get('goals',0),r.get('assists',0)) for r in scorers[:10]]);print('splits',result['splits'])
if __name__=='__main__':main()
