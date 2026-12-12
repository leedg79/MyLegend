from math import hypot, exp
from spatial import clamp, lane_clearance
from reaction import delay
TYPES={'high':(12,.72),'driven':(23,.58),'ground':(15,.88),'cutback':(13,.95)}
def runs(x,y,owner):
    if x<78 or abs(y-34)<19:return {}
    near,far=(6,7) if y<34 else (7,6)
    wing=10 if y<34 else 8
    sign=1 if y<34 else -1
    return {k:pos for k,pos in [(9,(min(97,x+8),34-7*sign)),(wing,(min(95,x+6),34+8*sign)),(far,(min(89,x-3),34)),(near,(min(84,x-4),34-12*sign))] if k!=owner}
def candidate(p,q,kind,start,target,opponents,pressure):
    x,y=start;tx,ty=target;d=hypot(tx-x,ty-y)
    speed,control=TYPES[kind];flight=d/speed+(.8 if kind=='high' else .12)
    distance=hypot(q.x-tx,q.y-ty)
    runner=distance/(3.3+3*q.skill('pace','acceleration')/100)
    if kind in ('high','driven') and distance<3:return None
    if runner>flight+.8:return None
    lane=lane_clearance(start,target,opponents[1:]);gap=min(hypot(o.x-tx,o.y-ty) for o in opponents[1:]);rival=min(hypot(o.x-tx,o.y-ty)/(3.3+3*o.skill('pace','acceleration')/100)+delay(o) for o in opponents[1:])
    route=(1-.57*exp(-lane/2.5)) if kind in ('ground','cutback') else (1-.20*exp(-lane/2.5))
    contest=clamp(.62+(rival-flight)*.20+(.17 if kind=='cutback' else 0),.17,.94)
    kick=clamp(.89+(p.skill('kick','composure')-80)*.004-.004*d-.15*pressure,.40,.96)
    receive=clamp(control+(q.skill('heading' if kind in ('high','driven') else 'touch')-80)*.004,.35,.98)
    keeper=opponents[0]
    keeper_time=hypot(keeper.x-tx,keeper.y-ty)/(3.3+3*keeper.skill('pace','acceleration')/100)+delay(keeper)
    if kind in ('high','driven'):contest*=clamp(.65+(keeper_time-flight)*.20,.3,1)
    prob=kick*route*contest*receive
    shot=.44*exp(-hypot(105-tx,34-ty)/14)*exp(-abs(ty-34)/32)*clamp(.65+gap*.045,.65,1)*({'high':.65,'driven':.77,'ground':.92,'cutback':1}[kind])
    return prob*(18+shot*125)-(1-prob)*9,prob,flight,shot,dict(kick=kick,route=route,contest=contest,receive=receive,arrival=runner,rival=rival)

def delivery_targets(kind,origin,target,opponents):
    x,y=origin; tx,ty=target
    if kind=='cutback':
        return [(min(tx,x-6),ty)] if min(tx,x-6)>=78 else []
    if kind=='ground':return [(tx,ty)] if tx>=x-5 else []
    # Target a corridor ahead of the back line but outside the keeper's immediate reach.
    gk=opponents[0]
    out=[]
    for yy in (ty-3,ty,ty+3):
        local=sorted(opponents[1:],key=lambda z:abs(z.y-yy))[:3]
        line=max(z.x for z in local)
        for xx in (line+2.5,(line+gk.x)/2):
            if 80<xx<101 and xx>=x-8 and gk.x-xx>2 and hypot(gk.x-xx,gk.y-yy)>4:
                out.append((xx,clamp(yy,16,52)))
    return out
