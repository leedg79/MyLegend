from test_v29_roster import team,make,D
from roster_management import *
import json
out={}
for pref in (50,90):
 p=team(); m=Manager(pref); counts={x.id:0 for x in p}
 for i in range(30):
  m.fixtures=i
  for x in lineup(p,'A',manager=m):counts[x.id]+=1
 out[str(pref)]={'starter':counts['ST0'],'backup':counts['ST1'],'all':counts}
p=team(); q=make('new','ST',78,'youth'); p.append(q);out['challenge']=review_roster(p,'A',D)
p=team(); q=make('cover','ST',65,'reserve');p.append(q);injured=next(x for x in p if x.id=='ST1');injured.injury_days=21;out['injury']=review_roster(p,'A',D);injured.injury_days=0;out['recovery']=review_roster(p,'A',D)
p=team(); other=team()
for x in other:x.club='B';x.id='B'+x.id
m=Manager(90);n=Manager(50); out['fixtures']=[]
for i in range(3):
 score,records=play_fixture(p+other,'A','B',seed=i+1,managers=(m,n),day=D)
 out['fixtures'].append({'score':score,'ST0':'ST0' in records,'ST1':'ST1' in records})
open('validation_v29.json','w').write(json.dumps(out,indent=2));print(json.dumps(out,indent=2))
