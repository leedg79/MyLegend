"""Synthetic multi-season calendar stress harness. Dates are game rules, not historical fixtures."""
from datetime import date,timedelta
from collections import Counter,defaultdict
from random import Random
from season import round_robin, standings, Fixture, play
import csv,json
D=timedelta(days=1); EPOCH=date(2018,1,1)
# Fixed initial league sizes, not historical size changes.
SIZES={'ENG1':20,'ESP1':20,'GER1':18,'ITA1':20,'FRA1':20,'NED1':18,'POR1':18,'SCO1':12,'TUR1':18,'KOR1':12,'ENG2':24,'ESP2':22,'GER2':18,'ITA2':20,'FRA2':20}
def slots(a,b):
    return [a+i*D for i in range((b-a).days+1) if ((a+i*D)-EPOCH).days%3==0]
def closest(pool,target,weekdays):
    if not pool:raise ValueError('no available slot')
    d=min(pool,key=lambda d:(abs((d-target).days)+ (0 if d.weekday() in weekdays else 3),d));pool.remove(d);return d

def evenly(pool,n,preferred):
    if len(pool)<n:raise ValueError(f'insufficient slots {len(pool)} < {n}')
    p=sorted(d for d in pool if d.weekday() in preferred)
    if len(p)>=n:return [p[round(i*(len(p)-1)/(n-1))] for i in range(n)] if n>1 else p[:1]
    chosen=set(p);rest=set(pool)-chosen
    while len(chosen)<n:
        d=max(rest,key=lambda d:(min((abs((d-x).days) for x in chosen),default=999),-d.toordinal()));chosen.add(d);rest.remove(d)
    return sorted(chosen)

class World:
    def __init__(self):
        self.rows=[];self.rosters={k:[f'{k}-{i:02}' for i in range(n)] for k,n in SIZES.items()};self.quality=defaultdict(lambda:70);self.rng=Random(32018);self.by_team=defaultdict(set);self.windows=[];self.counts=[]
    def match(self,y,c,d,h,a,stage='league',neutral=False):
        if h==a or d in self.by_team[h] or d in self.by_team[a]:raise ValueError(('collision',y,c,d,h,a))
        f=Fixture(c,d,h,a,stage,neutral);play(f,self.quality,self.rng.randrange(2**31));self.rows.append((y,f));self.by_team[h].add(d);self.by_team[a].add(d);return f
    def knockout(self,y,c,teams,days,two=False):
        teams=list(teams);self.rng.shuffle(teams);idx=0
        while len(teams)>1:
            if len(teams)%2:raise ValueError('odd cup')
            winners=[]; double=two and len(teams)>2
            for h,a in zip(teams[::2],teams[1::2]):
                f=self.match(y,c,days[idx],h,a,str(len(teams)),len(teams)==2);x,z=f.score
                if double:
                    g=self.match(y,c,days[idx+1],a,h,str(len(teams)));u,v=g.score;x+=v;z+=u
                winners.append(h if x>z else a if z>x else self.rng.choice([h,a]))
            idx+=1+double;teams=winners
        return teams[0]
    def league(self,y,k,days):
        teams=self.rosters[k]; rounds=round_robin(teams); split=k in ('SCO1','KOR1'); games=[]
        if split:rounds=rounds+rounds[:11]
        for d,pairs in zip(days,rounds):
            games.extend(self.match(y,k,d,h,a) for h,a in pairs)
        if split:
            rank=[r['team'] for r in standings(teams,games)]
            for group in (rank[:6],rank[6:]):
                for d,pairs in zip(days[33:],round_robin(group)[:5]):games.extend(self.match(y,k,d,h,a,'split') for h,a in pairs)
        expected=38 if split else 2*(len(teams)-1)
        assert len(days)==expected and len(games)==expected*len(teams)//2
        for t in teams:assert sum(t in (f.home,f.away) for f in games)==expected
        if not split:assert len({(f.home,f.away) for f in games})==len(games)
        return [r['team'] for r in standings(teams,games)]
    def season(self,y):
        # Europe Aug-May, Korea March-Nov in starting calendar year; global 72h lattice.
        eu=slots(date(y,8,1),date(y+1,5,31));kr=slots(date(y,3,1),date(y,11,30))
        # National windows four matches per window, with 72h pre/post buffer through common lattice.
        for yy,m in [(y,3),(y,9),(y,11),(y+1,3)]:
            a=date(yy,m,1);ds=slots(a,a+14*D)[:4];w=(ds[0],ds[-1]);
            if w not in self.windows:self.windows.append(w)
        def allowed(ds):return [d for d in ds if not any(a<=d<=b for a,b in self.windows)]
        pool=set(allowed(eu)); cupslots=[]
        # Reserve shared continental slots before league draws, 15 dates covers legacy and league-phase knockout proxy.
        for m,day in [(8,22),(9,20),(10,4),(10,25),(11,22),(12,6),(12,20),(1,17),(2,14),(2,28),(3,21),(4,4),(4,18),(5,2),(5,16)]:
            yy=y+(m<8);cupslots.append(closest(pool,date(yy,m,day),(2,3)))
        cupslots.sort()
        # Mutually exclusive European entry; synthetic entrants from outside active leagues fill field.
        entrants=[t for k in SIZES if k.endswith('1') and k!='KOR1' for t in self.rosters[k][:4]];self.rng.shuffle(entrants)
        for j,c in enumerate(['UCL','UEL']+(['UECL'] if y>=2021 else [])):
            ts=entrants[j*12:(j+1)*12]+[f'{c}-external-{i}' for i in range(32-len(entrants[j*12:(j+1)*12]))]
            # 8 groups of 4, double round robin, top 2, two-leg knockouts except final.
            qual=[]
            for g in range(8):
                tt=ts[g*4:g*4+4];games=[]
                for d,pairs in zip(cupslots[:6],round_robin(tt)):
                    games.extend(self.match(y,c,d,h,a,'group') for h,a in pairs)
                qual.extend(r['team'] for r in standings(tt,games)[:2])
            self.knockout(y,c,qual,cupslots[6:],True)
        # Reserve domestic cup slots globally, independent domestic draws.
        domestic=[]
        for m,day in [(8,8),(9,27),(11,29),(1,10),(2,7),(4,25)]:domestic.append(closest(pool,date(y+(m<8),m,day),(2,3)))
        domestic.sort()
        # Secondary cups share a separate five-date grid.
        secondary=[]
        for m,day in [(8,29),(10,11),(12,13),(1,24),(3,28)]:secondary.append(closest(pool,date(y+(m<8),m,day),(2,3)))
        secondary.sort()
        # Global reservation too restrictive for 46 rounds; only actual team bookings constrain league placement.
        for nation in ['ENG','ESP','GER','ITA','FRA','NED','POR','SCO','TUR']:
            tt=self.rosters[nation+'1']+self.rosters.get(nation+'2',[]);tt+= [f'{nation}-lower-{i}' for i in range(64-len(tt))]
            self.knockout(y,nation+'CUP',tt,domestic)
            if nation in ('ENG','FRA','POR','SCO') and not(nation=='FRA' and y>=2020):self.knockout(y,nation+'LC',tt[:32],secondary)
        ranks={}
        for k in SIZES:
            if k=='KOR1':continue
            tt=self.rosters[k];n=38 if k=='SCO1' else 2*(len(tt)-1)
            base=allowed(eu) if k.endswith('1') else eu
            # Schedule league rounds as a unit when possible, otherwise stagger games within round.
            free=[d for d in base if all(d not in self.by_team[t] for t in tt)]
            if len(free)<n:raise ValueError((y,k,len(free),n))
            ranks[k]=self.league(y,k,evenly(free,n,(5,6)))
        # Korean competitions on separate calendar, including synthetic ACL entrants.
        kp=set(allowed(kr));ad=[closest(kp,date(y,m,15),(2,3)) for m in range(3,12)];ad.sort()
        kt=self.rosters['KOR1'];ts=kt[:4]+[f'ACL-ext-{i}' for i in range(12)]
        self.knockout(y,'ACL',ts,ad,True)
        kd=[closest(kp,date(y,m,22),(2,3)) for m in [3,4,6,8,10]];kd.sort();self.knockout(y,'KORCUP',kt+[f'KOR-lower-{i}' for i in range(20)],kd)
        free=[d for d in allowed(kr) if all(d not in self.by_team[t] for t in kt)];ranks['KOR1']=self.league(y,'KOR1',evenly(free,38,(5,6)))
        for k in ['ENG','ESP','GER','ITA','FRA']:
            a,b=k+'1',k+'2';n=2 if k=='GER' else 3
            self.rosters[a]=ranks[a][:-n]+ranks[b][:n];self.rosters[b]=ranks[b][n:]+ranks[a][-n:]
        self.counts.append({'year':y,'fixtures':sum(yy==y for yy,f in self.rows)})
    def national(self):
        # Representative senior international calendar: 32 national teams, four games per window.
        teams=[f'NT-{i}' for i in range(32)];rr=round_robin(teams)
        for i,(a,b) in enumerate(sorted(self.windows)):
            for j,d in enumerate(slots(a,b)):
                for h,v in rr[(i*4+j)%len(rr)]:self.match(a.year,'A',d,h,v,'window')
    def validate(self):
        gaps=[(b-a).days*24 for ds in self.by_team.values() for a,b in zip(sorted(ds),sorted(ds)[1:])];black=sum(f.competition in SIZES and f.competition.endswith('1') and any(a<=f.day<=b for a,b in self.windows) for _,f in self.rows)
        assert min(gaps)>=72 and black==0
        return {'seasons':len(self.counts),'fixtures':len(self.rows),'min_team_gap_hours':min(gaps),'team_gap_violations':sum(x<72 for x in gaps),'first_tier_blackout_violations':black,'counts':dict(Counter(f.competition for _,f in self.rows)),'per_season':self.counts}
if __name__=='__main__':
    w=World()
    for y in range(2018,2048):w.season(y);print(y,w.counts[-1],flush=True)
    w.national();r=w.validate();print(json.dumps(r,indent=2));open('calendar32_results.json','w').write(json.dumps(r,indent=2))
    with open('calendar32_fixtures.csv','w') as o:
        z=csv.writer(o);z.writerow(['season','competition','date','kickoff_utc','home','away','stage','home_goals','away_goals']);z.writerows((y,f.competition,f.day,'15:00',f.home,f.away,f.stage,*f.score) for y,f in w.rows)
