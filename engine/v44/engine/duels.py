"""Sequential duel hazards; no artificial attempt quotas. Probabilities are provisional."""
from math import hypot

def clamp(v,a=0.,b=1.): return max(a,min(b,v))

def stages(p,d,origin,route):
    dx,dy=route[0]-origin[0],route[1]-origin[1]
    length=max(.01,hypot(dx,dy)); rx,ry=d.x-origin[0],d.y-origin[1]
    distance=max(.01,hypot(rx,ry)); facing=clamp((rx*dx+ry*dy)/(distance*length))
    feint=clamp(.49+(p.skill('step','dribble','creativity','agility')-d.skill('decisions','concentration','step','agility'))*.019-.19*facing,.08,.94)
    shoulder=clamp(.42+(d.skill('strength','agility','acceleration')-p.skill('strength','agility','acceleration','dribble'))*.011+.22*facing,.08,.88)
    escape=clamp(.72+(p.skill('acceleration','agility','dribble')-d.skill('acceleration','agility'))*.018,.16,.98)
    # Short lunge, not sustained sprint speed. A faster lunge extends reach for 0.35 s.
    lunge=1.5*(2.9+2.4*p.skill('pace','dribble')/100)*.35
    tackle=clamp(.22+(d.skill('tackle','decisions','acceleration')-p.skill('dribble','touch','agility'))*.009+(lunge-2.5)*.055,.07,.70)
    return feint,shoulder,escape,tackle

def estimate(p,d,origin,route):
    f,s,e,t=stages(p,d,origin,route)
    return (f+(1-f)*(1-s)*.55)*e*(1-t*.65)

def resolve(rng,p,d,origin,route,boost=1.):
    f,s,e,t=stages(p,d,origin,route); log=[]
    f=clamp(f*boost); e=clamp(e*boost)
    fooled=rng.random()<f; log.append('feint_success' if fooled else 'feint_read')
    if not fooled and rng.random()<s:
        log.append('shoulder_block');return ('lost' if rng.random()<.27 else 'blocked'),log
    if not fooled and rng.random()>.55:
        log.append('route_closed');return 'blocked',log
    if rng.random()>e:
        log.append('acceleration_contest');return 'blocked',log
    log.append('separation')
    if rng.random()<.055:
        log.append('shirt_pull');return 'foul',log
    # Attempt is chosen based on the defender's assessment; failed lunge leaves recovery cost.
    if rng.random()<.65:
        log.append('tackle_attempt')
        if rng.random()<t:
            log.append('tackle_won');return 'lost',log
        if rng.random()<.12:
            log.append('tackle_foul');return 'foul',log
        log.append('tackle_missed')
    return 'clear',log
