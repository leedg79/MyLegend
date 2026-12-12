"""Role weights, integer profile generation and AXP cost-neutral allocation."""
from random import Random
from hashlib import sha256
from legacy_engine import FIELDS
from math import sqrt
PROFILES={
'GK':{'concentration':4,'decisions':3,'agility':4,'jump':3,'composure':3,'touch':2,'kick':2},
'CB':{'tackle':4,'heading':4,'strength':4,'decisions':3,'concentration':3,'jump':2},
'FB':{'pace':3,'acceleration':3,'stamina':3,'tackle':3,'kick':3,'agility':2,'decisions':2,'touch':2},
'DM':{'tackle':3,'decisions':4,'kick':3,'vision':3,'concentration':3,'strength':2,'stamina':2,'touch':2},
'CM':{'kick':4,'vision':4,'decisions':3,'touch':3,'stamina':2,'dribble':2,'creativity':2,'composure':2,'agility':2},
'AM':{'kick':3,'vision':4,'decisions':3,'touch':3,'creativity':4,'dribble':3,'shooting':2,'composure':2},
'WG':{'dribble':4,'pace':4,'acceleration':4,'touch':3,'creativity':3,'agility':3,'shooting':2},
'ST':{'shooting':5,'composure':4,'touch':3,'decisions':3,'pace':3,'heading':2}}
ALIASES={'LB':'FB','RB':'FB','WB':'FB','LWB':'FB','RWB':'FB','LCB':'CB','RCB':'CB','LDM':'DM','RDM':'DM','LCM':'CM','RCM':'CM','LW':'WG','RW':'WG','LM':'WG','RM':'WG','WM':'WG','LST':'ST','RST':'ST'}
def role_key(role):return ALIASES.get(role,role)
def weights(role):
    p=PROFILES[role_key(role)]; return {k:.35/len(FIELDS)+.65*p.get(k,0)/sum(p.values()) for k in FIELDS}
def score(attrs,role):return sum(attrs[k]*w for k,w in weights(role).items())
def effective_count(role):return 1/sum(w*w for w in weights(role).values())
def profile(pid,roles,target):
    rng=Random(int.from_bytes(sha256(pid.encode()).digest()[:8],'big')); w=weights(roles[0]); raw={k:target+12*(w[k]*20-1)+rng.gauss(0,5) for k in FIELDS}
    def build(offset):return {k:round(max(1,min(100,v+offset))) for k,v in raw.items()}
    lo,hi=-150,150
    for _ in range(24):
        mid=(lo+hi)/2; a=build(mid)
        if max(score(a,r) for r in roles)<target:lo=mid
        else:hi=mid
    return min((build(lo),build(hi)),key=lambda a:abs(max(score(a,r) for r in roles)-target))
def allocate(raw,attrs,role,potential,threshold):
    """Prioritize relevant skills, separately preserve technical/mental/physical weighted growth.
    Normalize by marginal OVR gain, including growth cost and remaining headroom."""
    w=weights(role); out=dict(raw)
    groups=[set('vision decisions concentration composure creativity leadership'.split()),set('touch dribble kick shooting heading tackle step'.split())];groups.append(set(FIELDS)-groups[0]-groups[1])
    for g in groups:
        cost={k:w[k]*max(0,min(1,(potential-attrs[k])/15))/threshold(attrs[k]) for k in g}
        proposal={k:raw[k]*(.65+.35*w[k]*20) for k in g}
        before=sum(raw[k]*cost[k] for k in g); after=sum(proposal[k]*cost[k] for k in g)
        for k in g:out[k]=proposal[k]*before/after if after else raw[k]
    return out
