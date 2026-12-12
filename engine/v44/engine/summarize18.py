import json,csv
from collections import Counter
from engine import ROLES
r=[json.loads(l) for l in open('validation18_final.jsonl')]
keys=['passes','completed','backpasses','back_build_passes','live_pass_blocks','dribbles','dribble_success','shots','xg','goals','switches','effective_isolation','selected_dribbles']
with open('comparison18.csv','w') as f,open('positions18.csv','w') as g:
 w=csv.writer(f);w.writerow(['stage',*keys,'pass_pct']);v=csv.writer(g);v.writerow(['stage','role','passes','receives','ball_actions'])
 for s in (6,8):
  a=[x for x in r if x['stage']==s];c=Counter();p=[Counter() for _ in ROLES];hero=Counter()
  for x in a:
   for t,group in zip(x['teams'],x['players']):
    for k in ('passes','completed','goals','shots','dribbles','dribble_success'):assert abs(t.get(k,0)-sum(z.get(k,0) for z in group))<1e-8
    c.update(t)
    for i,z in enumerate(group):p[i].update(z)
   if x['i']==0:hero.update(x['players'][0][10])
  n=len(a)*2;row=[s,*[round(c[k]/n,3) for k in keys],round(c['completed']/c['passes']*100,2)];w.writerow(row);print(dict(zip(['stage',*keys,'pass_pct'],row)))
  for role in dict.fromkeys(ROLES):
   ids=[i for i,k in enumerate(ROLES) if k==role];row=[s,role,*[round(sum(p[i][k] for i in ids)/(n*len(ids)),3) for k in ('passes','receives','ball_actions')]];v.writerow(row);print(row)
  print('hero', {k:hero[k]/2 for k in ('shots','xg','dribbles','dribble_success','passes')});print('dribble route', {k:c[k]/max(1,c['selected_dribbles']) for k in ('dribble_gap_sum','dribble_runway_sum','dribble_follow_sum')})
