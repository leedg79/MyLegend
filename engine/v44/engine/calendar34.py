"""Expanded synthetic competition calendar; not historical fixture data."""
from calendar33 import ExtendedWorld,slots,D
from collections import defaultdict
from datetime import date
import json,csv
class World34(ExtendedWorld):
    def __init__(self):
        super().__init__();self.winners={};self.events=[];self.camps=[]
    def knockout(self,y,c,teams,days,two=False):
        w=super().knockout(y,c,teams,days,two);self.winners[y,c]=w;return w
    def season(self,y):
        before={k:list(v) for k,v in self.rosters.items()};super().season(y)
        from season import standings
        for k in ('ENG','ESP','GER','ITA','FRA','NED','POR','TUR'):
            ts=before[k+'1'];a=self.winners.get((y-1,k+'1'),ts[0]);b=self.winners.get((y-1,k+'CUP'),ts[1]);b=b if b!=a else next(t for t in ts if t!=a)
            self.single(y,k+'SC',a,b,date(y,8,1));self.winners[y,k+'1']=standings(ts,[f for yy,f in self.rows if yy==y and f.competition==k+'1'])[0]['team']
        self.single(y,'UEFASC',self.winners.get((y-1,'UCL'),'UCL-external-0'),self.winners.get((y-1,'UEL'),'UEL-external-0'),date(y,8,15))
    def single(self,y,c,a,b,target):
        ds=[d for d in slots(date(y,7,20),date(y,9,30)) if d not in self.by_team[a] and d not in self.by_team[b] and not any(x<=d<=z for x,z in self.windows)]
        if not ds:raise ValueError((y,c))
        self.knockout(y,c,[a,b],[min(ds,key=lambda d:abs((d-target).days))])
    REGIONS={'EU':32,'AS':24,'SA':12,'AF':24,'NA':16,'OC':8}
    def national_pool(self,region):
        return [f'NT-{region}-{i}' for i in range(self.REGIONS[region])]
    def national(self):
        from season import round_robin
        for i,(a,b) in enumerate(sorted(self.windows)):
            for region in self.REGIONS:
                teams=self.national_pool(region);rr=round_robin(teams)
                for j,d in enumerate(slots(a,b)):
                    code='UNL' if region=='EU' and a.month in (9,11) and a.year%2==0 else 'A'
                    for h,v in rr[(i*4+j)%len(rr)]:self.match(a.year,code,d,h,v,'window')
    def finals_group(self,y,c,teams,start,end):
        from season import round_robin,standings
        ds=slots(start,end); qualified=[];third=[]
        if len(teams)%4:raise ValueError((c,'group size'))
        for i in range(0,len(teams),4):
            group=teams[i:i+4];games=[]
            for d,pairs in zip(ds[:3],round_robin(group)[:3]):
                games.extend(self.match(y,c,d,h,a,'group',True) for h,a in pairs)
            rank=standings(group,games);qualified.extend(r['team'] for r in rank[:2]);third.append(rank[2])
        next_power=1<<(len(qualified)-1).bit_length()
        qualified.extend(r['team'] for r in sorted(third,key=lambda r:(r['Pts'],r['GF'],r['GD']),reverse=True)[:next_power-len(qualified)])
        n=len(qualified).bit_length()-1
        if len(ds)<3+n:raise ValueError((y,c,'insufficient dates'))
        self.knockout(y,c,qualified,ds[3:3+n])
    def finals(self):
        for y in range(2018,2048):
            summer=(date(y,6,1),date(y,7,15));winter=(date(y,1,1),date(y,2,15))
            pool=self.national_pool
            def comp(c,teams,window):self.finals_group(y,c,teams,*window)
            if y%4==2:
                allocation=[('EU',12),('AS',4),('SA',6),('AF',5),('NA',4),('OC',1)] if y<2026 else [('EU',16),('AS',8),('SA',6),('AF',9),('NA',8),('OC',1)]
                comp('WORLD',[t for r,n in allocation for t in pool(r)[:n]],summer)
            if y%4==0:comp('EURO',pool('EU')[:24],summer)
            if y%4==3:comp('ASIAN',pool('AS'),winter)
            if y in (2019,2021) or y>=2024 and y%4==0:
                comp('COPA',pool('SA')[:12]+pool('NA')[:4],summer)
            if y%2==1:
                comp('AFCON',pool('AF'),winter)
                # Use late summer when invited teams also play Copa.
                comp('GOLD',pool('NA'),(date(y,7,16),date(y,8,31)) if y in (2019,2021) else summer)
                comp('U21_FINAL',[f'U21-EU-{i}' for i in range(12 if y==2019 else 16)],summer)
                ds=slots(*summer);self.knockout(y,'UNL_FINAL',pool('EU')[:4],ds[:2])
            if y%4==0:comp('OLYMPIC',[f'U23-{r}-{i}' for r,n in [('EU',4),('AS',3),('SA',2),('AF',3),('NA',2),('OC',2)] for i in range(n)],(date(y,7,15),date(y,8,31)))
            if y%2==0:comp('U23_FINAL',[f'U23-AS-{i}' for i in range(16)],winter)
            if y%4==2:self.events.append(dict(year=y,code='ASIAN_GAMES',mode='event_only',start=str(date(y,8,15)),end=str(date(y,9,2))))
            teams=[self.winners[y,'UCL'],self.winners[y,'ACL']]+[f'CWC-{r}' for r in ('SA','AF','NA','OC','HOST','EXTRA')]
            ds=[d for d in slots(date(y+1,6,1),date(y+1,7,20)) if all(d not in self.by_team[t] for t in teams)]
            if len(ds)<3:raise ValueError((y,'CWC'))
            self.knockout(y,'CWC',teams,ds[:3])
    def player_check(self):
        national=lambda t:t.startswith(('NT-','U21-','U23-'))
        clubs=sorted({t for _,f in self.rows for t in (f.home,f.away) if not national(t)})
        rosters={t:[f'{t}:P{i}' for i in range(23)] for t in clubs};nt=defaultdict(list)
        nts=sorted({t for _,f in self.rows for t in (f.home,f.away) if national(t)})
        for i,prefix in enumerate(('NT-','U21-','U23-')):
            ts=[t for t in nts if t.startswith(prefix)]
            for j,t in enumerate(clubs):nt[ts[j%len(ts)]].append(rosters[t][i])
        for t in nts:nt[t]+=[f'{t}:ext:{i}' for i in range(max(0,23-len(nt[t])))]
        camps=defaultdict(list)
        for _,f in self.rows:
            for t in (f.home,f.away):
                if national(t):camps[(f.competition,t,f.day.year,f.day.month if f.competition in ('A','UNL') else 0)].append(f.day)
        booked=defaultdict(set)
        for (_,t,_,_),days in camps.items():
            for d in slots(min(days)-2*D,max(days)+2*D):booked[d].update(nt[t][:23])
        last={};violations=shortages=selections=excluded=0;min_gap=10**9;grouped=defaultdict(list)
        for _,f in self.rows:grouped[f.day].append(f)
        for d,fs in sorted(grouped.items()):
            for f in sorted(fs,key=lambda f:not national(f.home)):
                for t in (f.home,f.away):
                    pool=nt[t][:23] if national(t) else rosters[t]
                    avail=[p for p in pool if (national(t) or p not in booked[d]) and (p not in last or (d-last[p]).days>=3)]
                    excluded+=len(pool)-len(avail);shortages+=len(avail)<11
                    for p in avail[:11]:
                        if p in last:
                            gap=(d-last[p]).days*24;min_gap=min(min_gap,gap);violations+=gap<72
                        last[p]=d;selections+=1
        return dict(player_appearances=selections,player_gap_violations=violations,min_player_gap_hours=min_gap,selection_shortages=shortages,excluded_slots=excluded,camp_count=len(camps))
if __name__=='__main__':
    w=World34()
    for y in range(2018,2048):w.season(y)
    w.national();w.finals();r=w.validate();r.update(w.player_check());r['asian_games_events']=len(w.events);print(json.dumps(r,indent=2));open('calendar34_results.json','w').write(json.dumps(r,indent=2));open('calendar34_events.json','w').write(json.dumps(w.events,indent=2))
    with open('calendar34_fixtures.csv','w') as o:
        z=csv.writer(o);z.writerow(['season','competition','date','kickoff_utc','home','away','stage','home_goals','away_goals']);z.writerows((y,f.competition,f.day,'15:00',f.home,f.away,f.stage,*f.score) for y,f in sorted(w.rows,key=lambda x:x[1].day))
