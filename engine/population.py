"""NPC population lifecycle. Hidden skills are used only by growth and observation.
Yearly sandbox; public club/NT selection uses observed reports, not actual OVR/PA.
"""
from pathlib import Path
import sys, sqlite3
from dataclasses import dataclass, field
from collections import defaultdict, Counter
from random import Random
from functools import lru_cache
from statistics import mean
sys.path.insert(0,str(Path(__file__).parent/'v44'/'engine'))
from world_roster import initial_roster, new_entrants
from roster_management import PlayerRecord
import role_growth
role_growth.weights=lru_cache(None)(role_growth.weights)
from role_growth import score, profile
from npc_aging import NPCGrowth, Curve, TYPES, MESSI_ID, retirement_protected
from retirement_policy import Floors, CareerPeak
from scouting import ScoutReport, observe, decision_score, role_key, stable_rng
from tactics import SHAPES
from engine import simulate
DB=Path(__file__).parent/'v44/world_real.sqlite'

@lru_cache(None)
def metadata():
    with sqlite3.connect(DB) as db:
        info={r[0]:r[1:] for r in db.execute('select c.id,c.reputation,l.strength,l.id from club c join league l on c.league_id=l.id')}
        people={r[0]:r[1:] for r in db.execute('select id,name,nation from player')}
    return info,people

def ovr(p):return max(0,min(100,max(score(p.attributes,r) for r in p.positions)+p.ovr_offset))
def roles(p):return {role_key(r) for r in p.positions}
def country(s):return {'Korea Republic':'South Korea','USA':'United States','Republic of Ireland':'Ireland'}.get(s,s)
def wage_estimate(observed,league):return max(12000,12000*2**((observed-40)/8)*(.4+league/100))

@dataclass
class NPC:
    p:PlayerRecord
    name:str
    nation:str
    growth:NPCGrowth
    ambition:float
    floors:Floors
    peak:CareerPeak
    wage:float
    contract:int
    without_offer:int=0
    report:ScoutReport|None=None
    club_minutes:int=0
    club_rating:float=6.5
    club_games:int=0
    caps:Counter=field(default_factory=Counter)
    parent_club:str|None=None
    loan_until:int=0
    last_club:str|None=None
    promotion_season:int=-1

class Population:
    def __init__(self,seed=44):
        self.seed=seed;self.rng=Random(seed);self.year=2018;self.players={};self.serial=0;self.events=Counter();self.history=[];self.pending=[];self.used=set();self.nt_cache={};self.scout_cache={};self.info,self.people=metadata()
        for p in initial_roster():
            name,nation=self.people[p.id]; self.add(p,name,country(nation))
        self.initial_pa=Counter(n.p.potential for n in self.players.values());self.initial_count=len(self.players)
        from dummy_roster import DummyPool
        self.dummies=DummyPool(seed);self.dummies.refill(self.year,self.players.values(),self.info)
    def add(self,p,name,nation):
        r=stable_rng('lifecycle',self.seed,p.id);ambition=r.random();floors=Floors.for_player(ambition,r);league=self.info.get(p.club,(50,50,''))[1];g=NPCGrowth(p)
        report=ScoutReport(p.id,p.club,role_key(p.positions[0]),p.age,65);observe(report,p.attributes,self.year*365,mode='training');w=wage_estimate(report.score(),league)*(1 if p.tier=='first' else .25)
        n=NPC(p,name,nation,g,ambition,floors,CareerPeak(ovr(p),w,league),w,r.randint(1,4),report=report,last_club=p.club)
        self.players[p.id]=n;self.used.add(p.id);return n
    def regen(self,old):
        self.serial+=1;pid=f'regen-{self.year}-{self.serial:07d}';r=stable_rng('regen',self.seed,pid);age=r.randint(16,18);pa=old.p.potential
        kind=r.choices(TYPES,(.70,.05,.12,.13))[0];curve=Curve(kind,r.uniform(31,33),r.uniform(.85,1.15));pos=old.p.positions
        # Start from the same age-specific maturity function as NPC aging. The
        # floor is a proportion of PA; the remaining headroom matures by role.
        progress=sum(curve.progress(age,k)*w for k,w in role_growth.weights(pos[0]).items());target=pa*(.58+.42*progress)
        attrs=profile(pid,list(pos),target);p=PlayerRecord(pid,old.last_club or old.p.club,pos,attrs,'youth',pa,kind=='superrookie',age=age)
        # Fictional name by recombining known national name fragments; unique ID is authoritative.
        parts=old.name.split(); first=parts[0] if parts else 'Youth';last=parts[-1] if len(parts)>1 else ''
        pool=self.name_pools.get(old.nation,[]);name=(r.choice(pool)+' '+last).strip() if pool else f'{first} {self.serial}'
        n=self.add(p,name,old.nation);n.growth.curve=curve;return n
    @property
    def name_pools(self):
        if not hasattr(self,'_name_pools'):
            pools=defaultdict(set)
            for name,nation in self.people.values():
                if name and len(name.split())>1:pools[country(nation)].add(name.split()[0])
            self._name_pools={k:sorted(v) for k,v in pools.items()}
        return self._name_pools
    def observe_club(self,n):
        p=n.p;rep=self.info.get(p.club,(50,50,''))[0];quality=max(25,min(95,20+rep*.72));r=n.report
        if r.observer_id!=p.club:r=ScoutReport(p.id,p.club,role_key(p.positions[0]),p.age,quality)
        r.age=p.age;r.quality=quality
        observe(r,p.attributes,self.year*365,form=max(0,min(100,50+(n.club_rating-6.5)*25)),mode='training');n.report=r
    def decision(self,n,kind='selection'):
        return decision_score(n.report,n.report.form,n.report.form,85,55,50,kind)
    def development(self):
        clubs=defaultdict(list)
        for n in self.players.values():clubs[n.p.club].append(n)
        # Use the same reported evaluation for selection and promotion. Youth
        # cannot skip two tiers in a review; no reserve demotion by actual OVR.
        for club,pool in clubs.items():
            for n in pool:self.observe_club(n)
            for n in pool:
                if n.p.tier=='youth' and n.p.age>=20:n.p.tier='reserve';n.promotion_season=self.year;self.events['age_out']+=1
            for role in ('GK','FB','CB','DM','CM','AM','WG','ST'):
                incumbents=sorted([n for n in pool if n.p.tier=='first' and role in roles(n.p)],key=self.decision,reverse=True)
                # Two per slot, role groups with two 433 slots need four.
                depth=2*sum(role_key(x[1])==role for x in SHAPES['433'])
                if not depth:depth=2
                reserve=sorted([n for n in pool if n.p.tier=='reserve' and role in roles(n.p) and n.promotion_season!=self.year],key=lambda n:self.decision(n,'callup'),reverse=True)
                if reserve:
                    n=reserve[0];threshold=self.decision(incumbents[min(depth-1,len(incumbents)-1)]) if incumbents else 0
                    if len(incumbents)<depth or self.decision(n,'callup')>=threshold+4:
                        n.p.tier='first';n.promotion_season=self.year;self.events['first_callup']+=1
                        if len(incumbents)>=depth and self.decision(incumbents[-1])<self.decision(n):
                            incumbents[-1].p.tier='reserve';incumbents[-1].promotion_season=self.year;self.events['demotion']+=1
                reserve=[n for n in pool if n.p.tier=='reserve' and role in roles(n.p)]
                youth=sorted([n for n in pool if n.p.tier=='youth' and role in roles(n.p) and n.promotion_season!=self.year],key=lambda n:self.decision(n,'callup'),reverse=True)
                if youth and (len(reserve)<depth or self.decision(youth[0],'callup')>=min(map(self.decision,reserve))+4):
                    youth[0].p.tier='reserve';youth[0].promotion_season=self.year;self.events['reserve_callup']+=1
            # Proxy season minutes for the independent lifecycle test only.
            for tier in ('first','reserve','youth'):
                selected=sorted([n for n in pool if n.p.tier==tier],key=self.decision,reverse=True)
                for i,n in enumerate(selected):
                    r=stable_rng('season-form',self.seed,self.year,n.p.id);n.club_games=max(0,min(38,round((32 if i<11 else 17 if i<22 else 5)+r.gauss(0,4))));n.club_minutes=n.club_games*int(r.uniform(55,90));n.club_rating=max(4,min(9,6.4+(n.report.score()-50)*.012+r.gauss(0,.25)))
    def loan_candidates(self):
        """Provisional loan offers, not automatically moved without club consent."""
        out=[];by=defaultdict(list)
        for n in self.players.values():
            if n.p.tier=='first':by[n.p.club].append(n)
        for n in self.players.values():
            if not 18<=n.p.age<=23 or n.p.tier=='first' or n.club_games>=15:continue
            home=self.info.get(n.p.club,(50,50,''));r=stable_rng('loan',self.year,n.p.id);candidates=[c for c in by if c!=n.p.club and self.info[c][2][:3]==home[2][:3] and self.info[c][1]<=home[1]]
            if not candidates:continue
            for c in r.sample(candidates,min(5,len(candidates))):
                peers=[q for q in by[c] if roles(q.p)&roles(n.p)];depth=len(peers)
                if depth<2 or n.report.score()>=min(q.report.score() for q in peers):
                    out.append((n.p.id,c));break
        return out
    def national(self,nation,age_limit=None,limit=23):
        """Country-specific scout observations; public form and league level affect callups."""
        key=(nation,age_limit,self.year)
        if key in self.nt_cache:return self.nt_cache[key][:limit]
        pool=[]
        for n in self.players.values():
            p=n.p
            if n.nation!=nation or age_limit is not None and p.age>age_limit:continue
            if p.tier!='first' and age_limit is None:continue
            if not n.club_minutes:continue
            r=ScoutReport(p.id,'NT:'+nation,role_key(p.positions[0]),p.age,75);observe(r,p.attributes,self.year*365,form=50+(n.club_rating-6.5)*25)
            league=self.info.get(p.club,(50,50,''))[1];s=.55*r.score()+.20*r.form+.15*league+.10*min(100,n.club_minutes/24)
            pool.append((s,n))
        pool.sort(key=lambda x:(-x[0],x[1].p.id));chosen=[];used=set()
        for _,role,_ in SHAPES['433']:
            choice=next((n for _,n in pool if n.p.id not in used and role_key(role) in roles(n.p)),None)
            if choice:chosen.append(choice.p.id);used.add(choice.p.id)
            else:break
        if len(chosen)==11:
            # Bench: second XI by position first, remaining spot by merit.
            for _,role,_ in SHAPES['433']:
                choice=next((n for _,n in pool if n.p.id not in used and role_key(role) in roles(n.p)),None)
                if choice:chosen.append(choice.p.id);used.add(choice.p.id)
        chosen.extend(n.p.id for _,n in pool if n.p.id not in used)
        self.nt_cache[key]=chosen[:23];return self.nt_cache[key][:limit]
    def national_match(self,home,away,age_limit=None,competition='friendly',match_id=None):
        teams=[self.national(x,age_limit)[:11] for x in (home,away)]
        if any(len(t)!=11 for t in teams):return None
        if any(any(role_key(role) not in roles(self.players[pid].p) for pid,(_,role,_) in zip(t,SHAPES['433'])) for t in teams):return None
        rs=stable_rng('nt-game',self.seed,self.year,home,away,competition,match_id);totals,players=simulate(seed=rs.randrange(2**31),fixed_rosters=tuple(tuple(self.players[i].p.attributes for i in t) for t in teams))
        for ids,stats in zip(teams,players):
            for pid,p in zip(ids,stats):
                if age_limit is None:self.players[pid].caps.update({k:p.stats.get(k,0) for k in ('appearances','goals','assists','minutes')})
        return {'score':[t['goals'] for t in totals],'teams':teams,'stats':[[dict(p.stats) for p in t] for t in players],'competition':competition}
    def season(self):
        self.year+=1;self.events=Counter();self.nt_cache.clear();retired=[]
        for n in list(self.players.values()):
            p=n.p;p.age+=1;p.attributes=n.growth.at(p.age);self.observe_club(n);v=ovr(p);league=self.info.get(p.club,(50,50,''))[1];n.peak.observe(v,n.wage,league);n.contract-=1
            if n.contract<=0:
                offer=wage_estimate(n.report.score(),league)*(1 if p.tier=='first' else .25)
                if n.floors.accepts(n.peak,offer,league):n.wage=offer;n.contract=stable_rng('renew',self.year,p.id).randint(1,3);n.without_offer=0
                else:n.without_offer+=1
            reason=n.floors.retire(p.id,p.age,v,n.peak,n.contract,n.without_offer,self.rng)
            if reason:retired.append(n);self.events['retired_'+reason]+=1;del self.players[p.id]
        # Historical entrants may fill a retired slot only with exactly equal PA.
        # Prefer nationality and role matches; unmatched entrants wait, rather
        # than silently changing total PA/count or the imported historical PA.
        self.pending.extend(new_entrants(self.year,self.used))
        buckets=defaultdict(list)
        for n in retired:buckets[n.p.potential].append(n)
        deferred=[]
        for p in self.pending:
            candidates=buckets[p.potential]
            if not candidates:deferred.append(p);continue
            name,nation=self.people[p.id];nation=country(nation)
            old=max(candidates,key=lambda n:(n.nation==nation, n.p.positions[0]==p.positions[0],n.p.club==p.club));candidates.remove(old)
            self.add(p,name,nation);self.events['historical_entrant']+=1
        self.pending=deferred
        for olds in buckets.values():
            for old in olds:self.regen(old);self.events['regen']+=1
        self.development();self.events['loan_candidates']=len(self.loan_candidates())
        self.events['dummy_count']=self.dummies.refill(self.year,self.players.values(),self.info)
        assert len(self.players)==self.initial_count
        assert Counter(n.p.potential for n in self.players.values())==self.initial_pa
        summary=dict(year=self.year,players=len(self.players),retired=len(retired),mean_retirement_age=round(mean(n.p.age for n in retired),2) if retired else None,mean_age=round(mean(n.p.age for n in self.players.values()),2),tiers=dict(Counter(n.p.tier for n in self.players.values())),events=dict(self.events),pending=len(self.pending),elite_ovr=sum(ovr(n.p)>=85 for n in self.players.values()),elite_pa=sum(n.p.potential>=90 for n in self.players.values()))
        self.history.append(summary);return summary
