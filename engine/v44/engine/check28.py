from roster_management import *
import json
from datetime import timedelta
from collections import Counter
out={}
for pa,superrookie in [(95,True),(90,False),(80,True)]:
    samples=[]
    for i in range(100):
        p=PlayerRecord(f'{pa}-{i}','A',('ST',),potential=pa,superrookie=superrookie)
        series=[40.]
        for w in range(208):
            d=date(2018,7,1)+timedelta(weeks=w); avg=mean(p.attributes.values())
            if avg>=70 and p.tier!='first':move(p,'A','first',d)
            elif avg>=55 and p.tier=='youth' and market_open(d):move(p,'A','reserve',d)
            npc_growth(p)
            if (w+1)%52==0:series.append(mean(p.attributes.values()))
        samples.append(series)
    out[str(pa)]={'means':[round(mean(row[j] for row in samples),2) for j in range(5)],'age20_range':[round(min(row[-1] for row in samples),2),round(max(row[-1] for row in samples),2)]}
players=[]
for club in ('A','B'):
    for i,(pos,role,_) in enumerate(SHAPES['433']):
        players.append(PlayerRecord(f'{club}{i}',club,(pos,),dict.fromkeys(FIELDS,72.),'first'))
for skill in (60,72,84):
    count=0
    for seed in range(100):
        p=PlayerRecord('hero','A',('ST',),dict.fromkeys(FIELDS,float(skill)),'first',hero=True,fitness=Random(seed).uniform(75,100),form=Random(seed+500).uniform(6,8))
        count+=p in lineup(players+[p],'A')
    out[f'start_{skill}']=count
p=PlayerRecord('hero','A',('ST',),dict.fromkeys(FIELDS,84.),'first',hero=True)
score,records=play_fixture(players+[p],'A','B');out['fixture']={'score':score,'hero_minutes':records['hero']['minutes'],'players':len(records)}
print(json.dumps(out,indent=2));open('validation_v28.json','w').write(json.dumps(out,indent=2))
