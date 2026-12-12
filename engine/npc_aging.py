"""Deterministic NPC-only career curves; original V44 sources remain untouched.
Age is evaluated against the original roster snapshot, never compounded.
"""
from dataclasses import dataclass
from hashlib import sha256
from random import Random
from statistics import mean
from math import isfinite

MENTAL=set('vision decisions concentration composure creativity leadership'.split())
PHYSICAL=set('pace acceleration agility strength stamina recovery jump'.split())
TYPES=('general','superrookie','late','mixed')
# Curated historical longevity exceptions, matched by immutable FIFA source ID.
# Delayed decline is independent of early-career maturity; snapshot stays unchanged.
LONGEVITY_IDS=frozenset('20801 158023 177003 162347 164240 167495 167948 176580 177413 177683 178509 178562 179813 180403 180930 181458 182494 183898 184941 188545 188567 189362 189596 192366 192629 193474 193532 199434 208830'.split())
LONGEVITY_IDS=frozenset('fifa-'+i for i in LONGEVITY_IDS)
MESSI_ID='fifa-158023'

def retirement_protected(pid,age):
    # Future retirement integration must respect this explicit game-design exception.
    return (pid==MESSI_ID and age<=50) or (pid in LONGEVITY_IDS and age<=40 and pid!=MESSI_ID)


def rng_for(pid):
    return Random(int.from_bytes(sha256(('npc-curve-v1:'+pid).encode()).digest()[:8],'big'))

@dataclass(frozen=True)
class Curve:
    kind:str
    decline_age:float
    pace:float

    @classmethod
    def for_player(cls,pid,superrookie=False):
        r=rng_for(pid)
        if pid==MESSI_ID: return cls('late',31.,.35)
        if pid in LONGEVITY_IDS: return cls('late',r.uniform(36,39),r.uniform(.55,.8))
        kind='superrookie' if superrookie else r.choices(('general','late','mixed'),(75,12,13))[0]
        return cls(kind,r.uniform(31,33),r.uniform(.85,1.15))

    def maturity(self,key):
        if self.kind=='superrookie': return 21
        if self.kind=='late': return 29
        if self.kind=='mixed': return 22 if key in PHYSICAL else 29
        return 25

    def onset(self,key):
        # Physical decline starts earlier, with mild losses until the common aging phase.
        return max(31.,self.decline_age-2) if key in PHYSICAL else self.decline_age+1 if key in MENTAL else self.decline_age

    def progress(self,age,key):
        x=max(0.,min(1.,(age-16)/(self.maturity(key)-16)))
        return 1-(1-x)**(2.0 if self.kind=='superrookie' else 1.3) if self.kind!='late' else x**1.5

    def loss(self,age,key):
        early=max(0.,min(age,self.decline_age)-self.onset(key))
        late=max(0.,age-max(self.onset(key),self.decline_age))
        rate=1.45 if key in PHYSICAL else .8 if key in MENTAL else 1.15
        return self.pace*(.18*early+rate*late+.13*late**2)

    def value(self,key,initial,initial_age,age,headroom):
        if age<initial_age: raise ValueError('cannot precede original snapshot')
        # No new growth after the relevant maturity age. Existing older players are
        # anchored at their imported rating, not forced to a reconstructed peak.
        p0=self.progress(initial_age,key); p1=self.progress(age,key)
        gain=headroom*max(0.,p1-p0)/max(1e-9,1-p0) if p0<1 else 0.
        return max(1.,min(100.,initial+gain-self.loss(age,key)+self.loss(initial_age,key)))

class NPCGrowth:
    def __init__(self,player):
        if player.hero: raise ValueError('protagonist uses original growth system')
        self.id=player.id; self.age=player.age+player.growth_weeks/52
        self.positions=player.positions; self.ovr_offset=player.ovr_offset
        self.attributes=dict(player.attributes);self.curve=Curve.for_player(player.id,player.superrookie)
        from roster_management import overall
        self.initial_ovr=max(overall(player,r) for r in player.positions)
        self.headroom=max(0.,player.potential-self.initial_ovr)
        # Preserve individual skill profile and distribute headroom across attributes.
        self.room={k:min(100-v,self.headroom) for k,v in self.attributes.items()}

    def at(self,age):
        values={k:self.curve.value(k,v,self.age,age,self.room[k]) for k,v in self.attributes.items()}
        if self.id==MESSI_ID and age>self.age:
            # Special career: gradual decline, OVR 90 at 40 and 75 at 50.
            # Preserve the imported profile; physical skills decline faster.
            from role_growth import score
            if age<=40:
                target=self.initial_ovr+(90-self.initial_ovr)*(age-self.age)/(40-self.age)
            else:
                target=max(1.,90-1.5*(age-40))
            def profile(loss):
                return {k:max(1.,v-loss*(1.4 if k in PHYSICAL else .6 if k in MENTAL else 1.0))
                        for k,v in self.attributes.items()}
            def rating(a):
                return max(score(a,r) for r in self.positions)+self.ovr_offset
            lo,hi=0.,200.
            for _ in range(48):
                mid=(lo+hi)/2
                if rating(profile(mid))>target: lo=mid
                else: hi=mid
            values=profile((lo+hi)/2)
        return values

    def apply(self,player,weeks=1):
        if player.hero or player.id!=self.id or weeks<0: raise ValueError('invalid NPC growth update')
        player.growth_weeks+=weeks
        player.attributes.update(self.at(player.age+player.growth_weeks/52))
        return player
