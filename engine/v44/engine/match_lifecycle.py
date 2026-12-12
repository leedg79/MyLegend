"""Optional event-engine match lifecycle; separate RNG and tunable medical rules."""
from dataclasses import dataclass
from random import Random
from collections import Counter
from legacy_engine import Player
from performance import FIELDS, UNAVAILABLE, rating

@dataclass(frozen=True)
class MedicalRules:
    fitness_floor: float = 30
    risk_threshold: float = .65
    base_injury_per_minute: float = .00015
    fatigue_injury_multiplier: float = 5
    max_substitutions: int = 3
    base_fatigue_per_minute: float = .003

def age_limit(age):
    return 60 if age < 18 else 75 if age < 20 else float('inf')

def injury_risk(record, energy):
    return min(1,max(0,(.60-energy)/.40)*.75+min(1,record.accumulated_fatigue/100)*.25)

class Lifecycle:
    def __init__(self, starters, benches, shapes, seed, rules=None):
        self.starters=starters;self.benches=[list(b) for b in benches];self.shapes=shapes
        self.rules=rules or MedicalRules();self.rng=Random(seed+781233);self.seed=seed
        self.active={};self.history=[];self.used=[0,0];self.log=[];self.last_t=0
    def start(self,teams):
        for s,side in enumerate(teams):
            for i,p in enumerate(side):self.register(p,self.starters[s][i],0,True)
    def register(self,p,r,t,started):
        p.energy=r.fitness/100;p.active=True;p.traits=r.traits
        if 'inconsistent' in p.traits:
            from hashlib import sha256
            p.trait_bad_day=Random(int.from_bytes(sha256(f'{self.seed}:{r.id}:form'.encode()).digest()[:8],'big')).random()<.4
        self.active[p.team,p.slot]=(p,r,t,started)
    def deadline(self,t):
        return min((start+age_limit(r.age)*60 for p,r,start,_ in self.active.values()),default=float('inf'))
    def advance(self,teams,t):
        from roster_management import eligible,coach_score
        delta=max(0,t-self.last_t)/60;self.last_t=t
        for key,(p,r,start,started) in list(self.active.items()):
            p.energy=max(0,p.energy-self.rules.base_fatigue_per_minute*delta*(1.4-r.attributes['stamina']/100*.6)*(.90 if 'iron_stamina' in r.traits else 1))
            risk=injury_risk(r,p.energy)
            injury=self.rng.random()<1-(1-min(.2,self.rules.base_injury_per_minute*(1.5 if 'injury_prone' in r.traits else 1)*(1+self.rules.fatigue_injury_multiplier*risk)))**delta if delta else False
            if injury:r.injury_days=self.rng.randint(3,28)
            reason='injury' if injury else 'age' if t+1e-7>=start+age_limit(r.age)*60 else 'fitness' if p.energy*100<=self.rules.fitness_floor else 'risk' if risk>=self.rules.risk_threshold else None
            if not reason:continue
            s,i=key;pos,role,_=self.shapes[s][i]
            candidates=[q for q in self.benches[s] if q.injury_days==0 and q.fitness>self.rules.fitness_floor and eligible(q,pos,role) and coach_score(q,pos,role) is not None]
            replacement=max(candidates,key=lambda q:coach_score(q,pos,role),default=None) if self.used[s]<self.rules.max_substitutions else None
            # Mandatory exit; if no replacement is available the team plays short.
            self.history.append((p,r,start,t,started));p.active=False;del self.active[key]
            self.log.append(dict(minute=round(t/60,4),side=s,out=r.id,**{'in':replacement.id if replacement else None},reason=reason))
            if replacement:
                self.benches[s].remove(replacement);self.used[s]+=1
                q=Player(s,i,dict(replacement.attributes),Counter());teams[s][i]=q;self.register(q,replacement,t,False)
    def finish(self,t,totals,groups,event):
        self.history.extend((p,r,start,t,started) for p,r,start,started in self.active.values())
        records={}
        for p,r,start,end,started in self.history:
            minutes=max(0,end-start)/60
            for k in FIELDS:
                if k not in UNAVAILABLE:p.stats.setdefault(k,0)
            event(p,'minutes',minutes);event(p,'appearances');event(p,'starts',int(started))
            if minutes>=90-1e-6 and not totals[1-p.team]['goals'] and groups[p.team][p.slot] in ('GK','CB','FB','DM'):event(p,'clean_sheets')
            event(p,'rating_sum',rating(p.stats,groups[p.team][p.slot]))
            r.fitness=max(0,p.energy*100);r.accumulated_fatigue=min(100,r.accumulated_fatigue+minutes/90*20)
            r.form=.8*r.form+.2*p.stats['rating_sum'];r.recent_ratings=(r.recent_ratings+[p.stats['rating_sum']])[-5:]
            records[r.id]=p.stats
        if self.history:event(max(self.history,key=lambda x:x[0].stats['rating_sum'])[0],'mom')
        return {k:dict(v) for k,v in records.items()}

def recover_day(record, rest=12):
    record.fitness=min(100,record.fitness+rest*(.7+record.attributes['recovery']/200)*(1.15 if 'quick_recovery' in record.traits else 1))
    record.accumulated_fatigue=max(0,record.accumulated_fatigue-rest)
    record.injury_days=max(0,record.injury_days-1)
