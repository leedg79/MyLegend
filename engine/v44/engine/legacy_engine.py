from decision import risk_weight, route_assessment
from physics import speed as ball_speed, reach as reach_time, risk, isolation
from traits import route_bias, action_bias
"""Seeded spatial event prototype. Standard library only."""
from dataclasses import dataclass
from random import Random
from math import hypot, exp
from collections import Counter
from duels import estimate, resolve
from crossing import runs, candidate, delivery_targets
from reaction import delay, advance
from patterns import proposals
from anticipation import expected_release, actual_release, projection
from spatial import defend_targets, attack_targets, move, lane_clearance

ROLES = ['GK','LB','CB','CB','RB','DM','CM','CM','LW','ST','RW']
ANCHORS = [(5,34),(28,8),(22,23),(22,45),(28,60),(40,34),(61,21),(61,47),(77,13),(79,34),(77,55)]
FIELDS = 'touch dribble kick shooting heading tackle step vision decisions concentration composure creativity leadership pace acceleration agility strength stamina recovery jump'.split()

def clamp(v,a,b): return max(a,min(b,v))
def logistic(v): return 1/(1+exp(-v))
@dataclass
class Player:
    team:int
    slot:int
    a:dict
    stats:Counter
    x:float=0
    y:float=0
    energy:float=1
    last_shot:float=-1000
    last_dribble:float=-1000
    last_receive:float=-1000
    run:tuple=None
    run_until:float=0
    recover_until:float=0
    blocked_route:tuple=None
    blocked_until:float=0
    traits:tuple=()
    control:float=1.
    risk_preference:float=1.
    @property
    def role(self): return ROLES[self.slot]
    def skill(self,*keys): return sum(self.a[k] for k in keys)/len(keys)*(.86+.14*self.energy)

def roster(rng,team,quality):
    players=[]
    for i,role in enumerate(ROLES):
        a={k:clamp(rng.gauss(quality,7),25,99) for k in FIELDS}
        for k in ({'GK':['concentration','agility','jump'],'CB':['tackle','heading','strength'],'ST':['shooting','composure'],'CM':['kick','vision','decisions'],'LW':['dribble','pace'],'RW':['dribble','pace']}.get(role,[])):
            a[k]=min(99,a[k]+8)
        players.append(Player(team,i,a,Counter()))
    return players

def simulate(seed=1, mode='auto', quality=(72,72), style=('balanced','balanced'), hero=9, chooser=None, hero_elite=False, defense=True, keeper_factor=.98, fixed_rosters=None, hero_role="normal", trace=None, hero_profile=None, anticipation=False, familiarity=(.8,.8), patterns=False, player_traits=None, stage=8, limit=5400, risk_preferences=None):
    rng=Random(seed); choice_rng=Random(seed+99999)
    teams=[roster(rng,i,quality[i]) for i in range(2)]
    if fixed_rosters is not None:
        teams=[[Player(i,j,dict(a),Counter()) for j,a in enumerate(group)] for i,group in enumerate(fixed_rosters)]
    if hero_elite:
        teams[0][hero].a.update(dict(zip(FIELDS,[99,99,96,97,65,45,98,98,97,85,98,99,82,87,96,98,70,86,85,65])))
    if hero_profile: teams[0][hero].a.update(hero_profile)
    for (side_id,slot),preferences in ((player_traits or {}) if stage==0 else {}).items():
        teams[side_id][slot].traits=tuple(preferences)
    for (si,sl),v in (risk_preferences or {}).items():teams[si][sl].risk_preference=clamp(v,.6,1.5)
    breach=0.; totals=[Counter(),Counter()]; t=0.; side=0; owner=9; x=52.5; y=34.; last=None
    def event(p,k,v=1): p.stats[k]+=v; totals[p.team][k]+=v
    last_layout=0.; fresh=True; last_path=None; sideways_run=0; pressure_slot=None; cover_slot=None; targets={}
    def layout():
        nonlocal last_layout,fresh,pressure_slot,cover_slot,targets
        attackers,defenders=teams[side],teams[1-side]
        dt=t-last_layout
        last_layout=t
        if fresh:
            # Kickoff placement: both sides start on their own half, then move continuously.
            for s,group in enumerate(teams):
                for z,(ax,ay) in zip(group,ANCHORS):
                    z.x=min(ax,51) if s==side else 105-min(ax,51);z.y=ay
            attackers[owner].x=x;attackers[owner].y=y
            fresh=False
        else:
            attackers[owner].x=x;attackers[owner].y=y
        for group in teams:
            for z in group:
                if z.run_until<t or z.team!=side:z.run=None
        d,pressure_slot,cover_slot=defend_targets(attackers,defenders,x,y,style[1-side], compact=stage>=3)
        a=attack_targets(attackers,defenders,None,x,y,owner,hero,hero_role,side==0 and hero_elite,style[side])
        for k,pos in runs(x,y,owner).items():
            z=attackers[k]; line=max(x,sorted((o.x for o in defenders),reverse=True)[1]); pos=(min(pos[0],line-.5),pos[1]); z.run=pos; z.run_until=t+5; a[k]=pos
        if stage>=6 and abs(y-34)>15 and 35<x<85:
            far=10 if y<34 else 8
            if far!=owner:a[far]=(min(88,max(x-2,defenders[2].x-2)),62 if far==10 else 6)
        if stage>=8 and x<52.5:
            for k,yy in ((2,23),(3,45)):
                if k!=owner:
                    a[k]=(clamp(x-10,8,42),clamp(yy+(y-34)*.18,8,60))
        if stage>=8 and abs(y-34)>15 and x>55:
            # Near midfielder offers a credible inside passing option; cover defender must weigh leaving it.
            k=6 if y<34 else 7
            if k!=owner:
                opts=[(clamp(x+dx,3,96),clamp(y+(1 if y<34 else -1)*dy,3,65)) for dx in (-3,2,7) for dy in (7,11,15)]
                a[k]=max(opts,key=lambda r: min(8,lane_clearance((x,y),r,defenders[1:]))+min(7,min(hypot(o.x-r[0],o.y-r[1]) for o in defenders[1:]))-.3*hypot(attackers[k].x-r[0],attackers[k].y-r[1]))
        targets={side:a,1-side:d}
    def advance_world(dt, passer=None, receiver=None, endpoint=None, flight=0):
        # Delayed observed positions only, not opposing private run targets.
        attackers,defenders=teams[side],teams[1-side]
        old=[(z.x,z.y) for z in attackers]
        marks={};used=set()
        for z in sorted(defenders[1:],key=lambda z: z.slot not in (2,3,5,1,4)):
            base=targets[1-side][z.slot]
            options=[a for a in attackers[1:] if a.slot!=owner and a.slot not in used and hypot(a.x-base[0],a.y-base[1])<15]
            if options:
                a=min(options,key=lambda a:hypot(a.x-base[0],a.y-base[1]));marks[z.slot]=a.slot;used.add(a.slot)
        delays=[delay(z) for z in defenders]
        lags=[max(1,int(d*10+.999999)) for d in delays]
        history=[old];elapsed=0.;n=0; planned=False;pre=max(0,dt-flight) if endpoint else dt
        interception=None;nearest_path=99.
        while elapsed<dt-1e-8:
            h=min(.1,dt-elapsed);elapsed+=h;n+=1
            if patterns and not planned and receiver is not None and endpoint and elapsed>pre+.2:
                planned=True
                for _,name,k,target in proposals(attackers,defenders,receiver,endpoint,familiarity[side],style[side],t<transition_until):
                    z=attackers[k]
                    if z is passer or z is receiver or z.run:continue
                    line=max(endpoint[0],52.5,sorted(d.x for d in defenders)[-2])
                    z.run=(min(target[0],line-.6),target[1]);z.run_until=t+3
                    targets[side][k]=z.run;event(z,'pattern_pre_receive');event(z,'pattern_'+name)
            for z in attackers:
                if z is receiver:
                    if endpoint and z.run and elapsed>pre:advance(z,endpoint,min(h,elapsed-pre),True)
                elif z is passer and z.run:advance(z,z.run,h)
                elif z.slot!=owner:advance(z,targets[side][z.slot],h)
            history.append([(z.x,z.y) for z in attackers])
            for z in defenders:
                idx=max(0,n-lags[z.slot]);observed=history[idx]
                tx,ty=targets[1-side][z.slot];sprint=False
                if z.slot in marks:
                    k=marks[z.slot];ax,ay=observed[k];ox,oy=old[k];dx,dy=ax-ox,ay-oy
                    if hypot(dx,dy)>.4:
                        tx+=clamp(dx*.85,-8,8);ty+=clamp(dy*.85,-6,6)
                        sprint=hypot(dx,dy)>1.2 and hypot(z.x-ax,z.y-ay)<13
                observed_time=idx*.1
                if endpoint and flight>0 and observed_time>pre:
                    f=clamp((observed_time-pre)/flight,0,1)
                    tx+=clamp((endpoint[0]-x)*f*.30,-8,8);ty+=clamp((endpoint[1]-y)*f*.23,-6,6)
                if anticipation and z.slot in marks and idx>0:
                    k=marks[z.slot]; prev=history[max(0,idx-3)][k]
                    dx,dy=projection(observed[k],prev,min(idx,3)*.1,z.skill('decisions'))
                    tx+=dx;ty+=dy
                if anticipation and z.slot==cover_slot and abs(y-34)>17 and x>55:
                    tx+=clamp(x+6-tx,-2,2);ty+=clamp(34-ty,-2,2)
                if anticipation and endpoint and observed_time>pre and z.slot in (8,9,10) and style[1-side] in ('mid_counter','low_counter'):
                    f=clamp((observed_time-pre)/flight,0,1)
                    bx,by=x+(endpoint[0]-x)*f,y+(endpoint[1]-y)*f
                    dd=min(hypot(o.x-bx,o.y-by) for o in defenders[1:8]);aa=min(hypot(a[0]-bx,a[1]-by) for a in observed)
                    if dd<2.2 and aa>dd+1.4 and familiarity[1-side]*z.skill('decisions')/100>.38:
                        tx=min(tx,z.x-5);sprint=True
                if stage>=2 and endpoint and flight>0 and observed_time>pre and z.slot!=0:
                    f0=clamp((observed_time-pre)/flight,0,1)
                    opts=[f for f in (.25,.5,.75,.9) if f>f0+.05]
                    if opts:
                        f=min(opts,key=lambda f:reach_time(z,x+(endpoint[0]-x)*f,y+(endpoint[1]-y)*f)-(f-f0)*flight)
                        ix,iy=x+(endpoint[0]-x)*f,y+(endpoint[1]-y)*f
                        if reach_time(z,ix,iy)-delay(z)<(f-f0)*flight and hypot(z.x-ix,z.y-iy)<9:tx,ty=ix,iy;sprint=True
                advance(z,(clamp(tx,2,103),clamp(ty,2,66)),h,sprint)
            if endpoint and flight>0 and elapsed>pre:
                f=clamp((elapsed-pre)/flight,0,1);path=(x+(endpoint[0]-x)*f,y+(endpoint[1]-y)*f)
                if .15<f<.85:
                    d=min(defenders[1:],key=lambda z:hypot(z.x-path[0],z.y-path[1]));gap=hypot(d.x-path[0],d.y-path[1])
                    if gap<nearest_path:nearest_path=gap;interception=d
        if trace is not None and pending is not None:
            pending['reaction_mean']=round(sum(delays[1:])/10,3);pending['reaction_marks']=marks
            if endpoint:pending['dynamic_lane_gap']=round(nearest_path,2)
        return interception,nearest_path
    def turn(p=None):
        nonlocal side,owner,x,y,last,breach,last_path,sideways_run,transition_until
        new=1-side
        if p is None:p=min(teams[new][1:],key=lambda z:hypot(z.x-x,z.y-y))
        # Preserve physical locations when the direction-of-play coordinate flips.
        x=105-p.x;y=p.y
        for group in teams:
            for z in group:z.x=105-z.x;z.run=None
        side=new;owner=p.slot;last=None;breach=0;last_path=None;sideways_run=0
        transition_until=t+8 if anticipation and p.slot!=0 else -1
        if transition_until>t:event(p,"transition_starts")
    def restart(s):
        nonlocal side,owner,x,y,last,breach,fresh,last_path,sideways_run,transition_until
        transition_until=-1
        side=s;owner=9;x=52.5;y=34;last=None;breach=0;fresh=True;last_path=None;sideways_run=0
    pending=None
    transition_until=-1.
    def snapshot():
        return [[round(z.x if side==0 else 105-z.x,2),round(z.y,2),round(z.energy,3)] for group in teams for z in group]
    def finish_trace():
        if trace is not None and pending is not None:
            pending['end']=round(t,2); pending['next_side']=side; pending['next_owner']=owner
            pending['next_ball']=[round(x if side==0 else 105-x,2),round(y,2)]
            pending['delta']=[[i,j,k,round(v-before[i][j].get(k,0),5)] for i,g in enumerate(teams) for j,z in enumerate(g) for k,v in z.stats.items() if v!=before[i][j].get(k,0)]
            pending['score']=[z['goals'] for z in totals]; trace.append(pending)
    while t<limit:
        finish_trace()
        breach=max(0,breach-.18);layout(); p=teams[side][owner]; opponents=teams[1-side]; nearest=min(opponents[1:],key=lambda z:hypot(z.x-x,z.y-y)); dist=hypot(nearest.x-x,nearest.y-y)
        event(p,'ball_actions'); iso=isolation(x,y,opponents[1:]);
        if iso:event(p,'isolation_opportunities')
        if stage>=4:
            contact=clamp((2.8-dist)/2.8,0,1)
            p.control=clamp(p.control+.23-contact*(.45+(nearest.skill('strength')-p.skill('strength','touch'))*.006),.2,1)
        pressure=exp(-dist/7); candidates=[]; endpoints={}; crosses={}
        local_a=sum(hypot(z.x-x,z.y-y)<18 for z in teams[side]);local_d=sum(hypot(z.x-x,z.y-y)<18 for z in opponents)
        active_patterns={}
        if patterns:
            for score,name,k,target in proposals(teams[side],opponents,p,(x,y),familiarity[side],style[side],t<transition_until):
                z=teams[side][k]
                if z.run and z.run_until>t:continue
                z.run=target;z.run_until=t+3;targets[side][k]=target
                active_patterns[k]=name;event(z,'pattern_'+name);event(z,'pattern_runs')
        offside=max(x,sorted([z.x for z in opponents],reverse=True)[1],52.5)
        for q in teams[side][1:]:
            if q.slot==owner or q.x>offside+.15 or hypot(q.x-x,q.y-y)>45:continue
            opts=[]
            for dx,dy in [(5,0),(9,0),(7,-5),(7,5),(0,-5),(0,5)]+([(q.run[0]-q.x,q.run[1]-q.y)] if q.run else []):
                tx,ty=clamp(q.x+dx,3,100),clamp(q.y+dy,4,64)
                d=hypot(tx-x,ty-y);rd=hypot(tx-q.x,ty-q.y)
                if d<4 or d>48 or rd<3:continue
                if x>78 and abs(y-34)>19 and tx>82 and abs(ty-34)<18:continue
                arrival=rd/(3.3+3*q.skill('pace','acceleration')/100)+.25
                flight=max(arrival,d/(ball_speed(d) if stage>=2 else 15))
                rival=min(hypot(o.x-tx,o.y-ty)/(3.4+2.8*o.skill('pace','acceleration')/100)+delay(o) for o in opponents)
                clear=lane_clearance((x,y),(tx,ty),opponents[1:]);gap=min(hypot(o.x-tx,o.y-ty) for o in opponents[1:])
                if rival<arrival+.15 or clear<1.8:continue
                prob=clamp(.89+(p.skill('kick','vision')-75)*.003-d*.003-pressure*.08+clamp(rival-arrival,-1,2)*.075-exp(-clear/3)*.25,.30,.97)
                if stage>=2:prob*=1-(.40 if stage>=8 else .65)*risk((x,y),(tx,ty),opponents[1:],flight)
                gain=14+clamp(tx-x,-15,25)*.65+clamp(gap-3,-3,7)*.7+max(0,tx-75)*.12+10*(tx>offside)+5*bool(q.run)+max(0,tx-70)*.22-7*(d>30 and local_a>local_d)
                opts.append((gain*prob-(1-prob)*19,tx,ty,prob,flight))
            if opts:
                value,tx,ty,prob,flight=max(opts)
                if choice_rng.random()<.45+p.a['vision']*.005:
                    endpoints[q.slot]=(tx,ty,flight,tx>offside)
                    candidates.append((value+choice_rng.gauss(0,2),'space',q,prob))
        if x>78 and abs(y-34)>19 and p.slot!=0:
            for k,target in runs(x,y,owner).items():
                q=teams[side][k]
                if q.x>offside+.15:continue
                for kind in ('high','driven','ground','cutback'):
                    options=[]
                    for tx,ty in delivery_targets(kind,(x,y),target,opponents):
                        if hypot(tx-x,ty-y)<8:continue
                        info=candidate(p,q,kind,(x,y),(tx,ty),opponents,pressure)
                        if info:options.append((info[0],tx,ty,info))
                    if options:
                        _,tx,ty,info=max(options,key=lambda r:r[0])
                        value,prob,flight,shot,detail=info
                        action='cross_'+kind
                        crosses[(action,k)]=(tx,ty,flight,shot,detail)
                        candidates.append((value+12+(5 if kind in ('high','driven') else 0)+choice_rng.gauss(0,1.5),action,q,prob))
        # Actual action odds are separate from perceived values.
        for q in teams[side]:
            if q.slot==owner or q.x>offside+.15: continue
            d=hypot(q.x-x,q.y-y)
            if d>55 or d<2: continue
            if x>78 and abs(y-34)>19 and q.x>82 and abs(q.y-34)<18:continue
            lane=lane_clearance((x,y),(q.x,q.y),opponents[1:])
            prob=clamp(.92+(p.skill('kick','composure')-70)*.004+(q.skill('touch')-70)*.003-d*.0018-pressure*.08-exp(-lane/3)*.23-(max(0,nearest.skill('decisions','concentration')-72)*.0035 if defense else 0),.25,.985)
            if stage>=2:prob*=1-(.40 if stage>=8 else .65)*risk((x,y),(q.x,q.y),opponents[1:],d/ball_speed(d))
            gain=14+clamp(q.x-x,-18,18)*.35+max(0,q.x-65)*.04 + (3 if q.role in ("CM","DM") and x<48 else 0) + (1 if defense and q.role in ('LW','RW') and q.x>70 else 0)
            cover=sum(exp(-hypot(o.x-q.x,o.y-q.y)/7) for o in opponents[1:])
            if abs(q.y-34)<22 and q.x>65: prob*=clamp(1-.045*cover,.78,1);gain-=1.0*cover
            gain-=max(0,1-(t-q.last_receive)/14)*4
            open_space=min(hypot(o.x-q.x,o.y-q.y) for o in opponents[1:])
            corridor=lane_clearance((x,y),(q.x,q.y),opponents[1:])
            progress=q.x-x
            def threat(px,py):
                return .44*exp(-hypot(105-px,34-py)/14)*exp(-abs(py-34)/32)
            # A cutback into a better shooting angle can be more valuable than a forward pass.
            gain+=clamp((threat(q.x,q.y)-threat(x,y))*110,-4,12)*clamp(open_space/7,.35,1)
            gain+=clamp(open_space-3,-3,6)*.65+clamp(corridor-3,-3,5)*.45
            # A lateral pass can be useful when it switches play into genuinely open space.
            if abs(progress)<5:
                gain+=min(3,abs(q.y-y)*.09)*clamp((open_space-3)/6,0,1)
                gain-=min(5,sideways_run*1.1)
                if last_path==(q.slot,p.slot):gain-=4
            elif progress>5:gain+=min(9,progress*.34)
            elif progress<-5 and open_space>8:gain+=1.5
            if side==0 and hero_elite:
                if q.slot==hero and hero_role in ('maker','free'): gain+=1.6
                if q.slot==hero and hero_role in ('scorer','free') and q.x>72:gain+=1.6
                if p.slot==hero and hero_role in ('maker','free') and q.x>x+4:gain+=1.8+max(0,q.x-75)*.05
            if q.x>76 and q.x>x+2:
                gain+=max(0,3.5-cover)*1.3*(p.skill('vision','creativity')/85)
            if d>28:
                da=sum(hypot(z.x-q.x,z.y-q.y)<15 for z in teams[side]);dd=sum(hypot(z.x-q.x,z.y-q.y)<15 for z in opponents)
                gain+=4 if abs(q.y-y)>25 and da-dd>local_a-local_d and open_space>5 else -8-max(0,local_a-local_d)*2
            if d<18 and local_a>local_d:gain+=2.5
            if stage>=6:
                shifted=sum((o.y-34)*(y-34)>0 for o in opponents[1:])
                if abs(y-34)>15 and shifted>=7 and q.slot==5 and q.x<x:gain+=9
                if p.slot==5 and q.slot in (8,10) and abs(q.y-34)>23 and sum((o.y-34)*(q.y-34)<0 for o in opponents[1:])>=7:gain+=15
            if style[side]=='short': gain-=d*.05
            if style[side] in ('direct','mid_counter','low_counter'): gain+=max(0,q.x-x)*.25
            if choice_rng.random() < .65+p.a['vision']*.0035: candidates.append((gain*prob-(1-prob)*19+choice_rng.gauss(0,(105-p.a['decisions'])*.11),'pass',q,prob))
        # Evaluate reachable forward routes. A defender on the inside shoulder can
        # force a wide carry, whereas an occupied route requires a contested dribble.
        route=None; route_clear=0.; route_value=-100; route_info=None
        if p.slot!=0 and x<100:
            route_options=[(8,dy) for dy in (-7,-3,0,3,7)]
            if x>75 and abs(y-34)>8:
                inside=1 if y<34 else -1
                route_options.extend([(3,inside*9),(0,inside*8),(-3,inside*8)])
            for dx,dy in route_options:
                tx=clamp(x+dx,2,99);ty=clamp(y+dy,2,66)
                if hypot(tx-x,ty-y)<2:continue
                # Include all defenders at the beginning and end, not just the midpoint.
                clearance=min(hypot(o.x-(x+(tx-x)*f),o.y-(y+(ty-y)*f))-max(0,f*hypot(tx-x,ty-y)/4.8-delay(o))*(2.5+o.skill('acceleration')*.025) for o in opponents[1:] for f in (.25,.5,.75,1.))
                value=clearance*1.1+(tx-x)*.46+(abs(y-34)-abs(ty-34))*.30+max(0,tx-65)*.035
                value+=route_bias(p.traits,x,y,tx,ty)
                if stage>=7 and clearance<4.6:
                    info=route_assessment(p,(x,y),(tx,ty),teams[side],opponents[1:]);value+=info[0]*.45
                else:info=None
                if value>route_value:route=(tx,ty);route_clear=clearance;route_value=value;route_info=info
        if route and route_clear<4.6 and dist<12:
            # Predict likely contests across the same route samples used for resolution.
            actual=1.; predicted=set(); length=hypot(route[0]-x,route[1]-y)
            for f in (.25,.5,.75,1):
                pos=(x+f*(route[0]-x),y+f*(route[1]-y))
                for d in sorted(opponents[1:],key=lambda d:hypot(d.x-pos[0],d.y-pos[1])):
                    reach=max(0,f*length/(2.9+2.4*p.skill('pace','dribble')/100)-delay(d))*(3.4+d.skill('acceleration')*.033)
                    if d.slot in predicted or d.recover_until>t or hypot(d.x-pos[0],d.y-pos[1])>reach+2.3:continue
                    predicted.add(d.slot);actual*=estimate(p,d,(x,y),route)
            extra_defenders=max(0,len(predicted)-1)
            # Lower judgment yields noisy, sometimes optimistic assessments, not better execution.
            judgement=p.a['decisions']/100
            pr=clamp(actual+choice_rng.gauss((1-judgement)*.12,(1-judgement)*.25),.03,.97)
            gain=30+max(0,route[0]-x)*1.4+max(0,abs(y-34)-abs(route[1]-34))*.55+max(0,x-75)*.22
            if p.blocked_route and t<p.blocked_until and hypot(route[0]-p.blocked_route[0],route[1]-p.blocked_route[1])<7: gain-=18
            gain-=2.5*max(0,local_d-local_a)
            gain-=min(8,extra_defenders*4)
            gain+=min(9, max(0,route[0]-x)*.4+max(0,abs(y-34)-abs(route[1]-34))*.8+max(0,x-65)*.15)
            if stage>=5:
                future=max(0,route[0]-x)*.6+max(0,abs(y-34)-abs(route[1]-34))*.7
                gain=16+future+max(0,x-70)*.3+(10 if iso else 0)-length/4.5*2.5-6*extra_defenders-8*(x<35)
                gain+=max(0,p.skill('creativity')-75)*.12 if x>70 else 0
            if stage>=7 and route_info:
                gain,iso,gap,runway,useful,run_time=route_info
                gain+=max(0,p.skill('creativity')-75)*.10
                if iso and predicted:event(p,'effective_isolation')
                if useful<4 and dist<2 and not any(a[3]>.65 for a in candidates):gain+=8
                if p.blocked_route and t<p.blocked_until:gain-=12
            if stage>=8 and route_info and route_info[4]>5:gain+=min(8,route_info[4]*.5)
            if predicted: candidates.append((pr*gain-(1-pr)*19+choice_rng.gauss(0,1.5),'dribble',None,actual))
        cover=sum(exp(-hypot(o.x-x,o.y-y)/8) for o in opponents[1:]); distance=hypot(105-x,34-y)
        xg=clamp(.44*exp(-distance/14)*(1-.40*pressure)*clamp(1-.10*cover,.55,1)*exp(-abs(y-34)/32),.005,.60)
        if x>70 and p.slot!=0:
            candidates.append((xg*300-4+choice_rng.gauss(0,4)-(1.5 if defense else 0)+(max(0,p.skill('shooting','composure')-85)*.24 if defense else 0)+(0 if p.role=='ST' else 2)+(1.5 if side==0 and owner==hero and hero_elite and hero_role in ('scorer','free') else 0),'shot',None,xg))
        if route and route_clear>=4.6:
            candidates.append((16+min(7,route_clear*.65)+max(0,x-50)*.07+min(4,sideways_run*.8)+choice_rng.gauss(0,2),'carry',None,.98))
        if not candidates: candidates=[(0,'pass',teams[side][2 if owner!=2 else 3],.8)]
        if anticipation and t<transition_until and style[side] in ('mid_counter','low_counter'):
            candidates=[(v+(clamp((q.x-x),0,30)*.27*familiarity[side] if q is not None and a in ('space','pass') else 0),a,q,pr) for v,a,q,pr in candidates]
        candidates=[(v+action_bias(p.traits,a),a,q,pr) for v,a,q,pr in candidates]
        if stage>=7:
            rw=risk_weight(p,x)
            candidates=[(v-(rw-1)*19*(1-pr) if a in ('pass','space','dribble','carry') else v-(rw-1)*8*(1-pr),a,q,pr) for v,a,q,pr in candidates]
        if stage>=9:
            safety=max(0.,min(1.,(78-x)/25))
            adjusted=[]
            for v,a,q,pr in candidates:
                if a in ('pass','space') or a.startswith('cross_'):
                    tx,ty=(endpoints[q.slot][:2] if a=='space' else crosses[(a,q.slot)][:2] if a.startswith('cross_') else (q.x,q.y))
                    v-=safety*38*(1-pr)
                    if a=='pass':
                        v+=safety*(8*pr+(5 if q.role in ('CB','DM','CM','LB','RB') else -5))
                        v+=safety*max(0,min(4,(x-tx)*.25))*pr
                    if x>=70 and a=='space' and tx>x+3:v+=(1-safety)*8*pr
                elif a=='carry':v-=safety*10
                elif a=='dribble':
                    v-=safety*35*(1-pr)+safety*7
                    if route_info and route_info[4]>5:v+=(1-safety)*min(16,route_info[4])*pr
                adjusted.append((v,a,q,pr))
            candidates=adjusted
        candidates.sort(key=lambda a:a[0], reverse=True)
        chosen=0; manual=False
        if side==0 and owner==hero:
            if chooser is not None and mode=='choice':
                options=[{'action':a[1], 'target':a[2].slot if a[2] else None,'space':endpoints.get(a[2].slot) if a[1]=='space' else None} for a in candidates]
                picked=chooser({'minute':t/60,'score':(totals[0]['goals'],totals[1]['goals']),'options':options})
                if picked is not None:
                    if not isinstance(picked,int) or not 0<=picked<len(candidates): raise ValueError('invalid choice')
                    chosen=picked;manual=True
            elif mode=='manual': manual=True # test harness: always select AI's first choice
        _,action,q,prob=candidates[chosen]
        if trace is not None:
            before=[[dict(z.stats) for z in g] for g in teams]
            pending=dict(start=round(t,2),side=side,owner=owner,ball=[round(x if side==0 else 105-x,2),round(y,2)],positions=snapshot(),pressure=round(pressure,4),nearest=nearest.slot,breach=round(breach,3),action=action,target=q.slot if q else None,options=[[round(a[0],3),a[1],a[2].slot if a[2] else None,round(a[3],4)] for a in candidates],chosen=chosen,pressure_slot=pressure_slot,cover_slot=cover_slot,route=[round(route[0] if side==0 else 105-route[0],2),round(route[1],2)] if route else None,targets=[[round(targets[i][j][0] if side==0 else 105-targets[i][j][0],2),round(targets[i][j][1],2)] for i in range(2) for j in range(11)],executed=action,executed_target=q.slot if q else None)
        boost=1.10 if manual else 1.; oldside=side
        if stage>=4 and action in ('pass','space'):prob*=.65+.35*p.control
        if action=='dribble' and iso:event(p,'isolation_dribbles')
        if stage>=7 and action=='dribble' and route_info:
            event(p,'dribble_gap_sum',route_info[2]);event(p,'dribble_runway_sum',route_info[3]);event(p,'dribble_follow_sum',route_info[4]);event(p,'selected_dribbles')
        if stage>=7:event(p,'risk_weight_sum',risk_weight(p,x))
        duration=rng.uniform(4.0,5.8)
        if stage>=8 and action=='dribble' and route_info:duration=max(1.2,route_info[5]+.4)
        totals[side]['possession_seconds']+=duration; t+=duration
        # Defensive intervention without necessarily winning possession.
        if defense and p.slot!=0 and dist<13:
            chance=clamp((.06+.18*pressure)*(1+(nearest.skill('decisions','tackle','step')-p.skill('touch','step','composure'))*.009),.025,.42)
            if rng.random()<chance:
                event(nearest,'disruptions')
                if (action in ('pass','space') or action.startswith('cross_')) and rng.random()<.26:
                    event(nearest,'forced_reroutes')
                    alternatives=[a for a in candidates if a[1]=='pass' and a[2].x<=x+3]
                    if alternatives:
                        _,action,q,prob=alternatives[0]; boost=1.
                        if trace is not None: pending.update(executed=action,executed_target=q.slot)
                    else:
                        x=max(2,x-2); last=None; t+=2; totals[side]['possession_seconds']+=2; continue
                elif action=='dribble':
                    event(nearest,'delays'); x=max(2,x-1); t+=2; totals[side]['possession_seconds']+=2; prob*=.88
                elif action=='shot':
                    event(nearest,'shot_disruptions'); xg*=.83
                else: prob*=.94
        if action in ('pass','space') and dist<10 and rng.random()<.075:
            event(nearest,'tackles')
            if rng.random()<.27:
                event(nearest,'fouls')
                if rng.random()<.20:event(nearest,'yellow')
                continue
            if rng.random()<.48:
                event(nearest,'tackle_success');turn(nearest);continue
        if anticipation and (action in ('pass','space') or action.startswith('cross_')):
            # Independent runner timing, no knowledge of selected recipient.
            prep=min(duration-.2,actual_release(p,familiarity[side]))
            line=max(x,sorted(o.x for o in opponents)[-2],52.5)
            runners=[]
            if not patterns and (x>30 or t-duration<transition_until):
                for z in teams[side][8:]:
                    if z is p or z.x>line+.15 or z.x<line-19:continue
                    if z.skill('decisions','vision')*familiarity[side]<32:continue
                    target=(min(100,line+8),clamp(z.y,5,63))
                    speed=3.3+3*z.skill('pace','acceleration')/100
                    start=max(0,expected_release(z,familiarity[side])-(line-z.x)/speed)
                    runners.append((z,target,start));event(z,'anticipatory_runs')
            if patterns:
                for z in teams[side][1:]:
                    if z.slot in active_patterns and z.run:
                        speed=3.3+3*z.skill('pace','acceleration')/100
                        start=max(0,expected_release(z,familiarity[side])-(line-z.x-.5)/speed) if z.run[0]>line else 0
                        runners.append((z,z.run,start))
            elapsed=0.
            while elapsed<prep-1e-8:
                h=min(.1,prep-elapsed);elapsed+=h
                for z,target,start in runners:
                    if elapsed>start:advance(z,target,min(h,elapsed-start),True)
                for d in opponents[1:]:
                    if elapsed>delay(d):
                        close=[z for z,_,start in runners if elapsed>start+delay(d) and hypot(d.x-z.x,d.y-z.y)<10]
                        if close:
                            a=min(close,key=lambda z:hypot(d.x-z.x,d.y-z.y))
                            advance(d,(min(103,a.x+2),a.y),h,True)
            duration-=prep
            kickline=max(x,sorted(o.x for o in opponents)[-2],52.5)
            if trace is not None:pending.update(kick_delay=prep,kick_line=kickline,anticipatory_runners=[z.slot for z,_,_ in runners],patterns=active_patterns)
            if q.x>kickline+.15:
                event(p,'passes');event(q,'offsides');event(p,'late_release_offsides' if prep>expected_release(q,familiarity[side]) else 'early_run_offsides')
                turn(min(opponents[1:],key=lambda d:hypot(d.x-q.x,d.y-q.y)));continue
            if action=='space' and q in [z for z,_,_ in runners]:
                tx,ty,flight,through=endpoints[q.slot]
                endpoints[q.slot]=(tx,ty,max(.3,hypot(tx-x,ty-y)/15,hypot(tx-q.x,ty-q.y)/(3.3+3*q.skill('pace','acceleration')/100)),through)
            if t-duration<transition_until and action=='space':event(p,'transition_space_passes')
        if action.startswith('cross_'):
            kind=action[6:];tx,ty,flight,cross_xg,detail=crosses[(action,q.slot)]
            event(p,'crosses');event(p,action);event(p,'passes')
            run_distance=hypot(q.x-tx,q.y-ty)
            q.run=(tx,ty);q.run_until=t+flight
            if kind in ('high','driven') and run_distance>3:event(q,'moving_cross_runs')
            if trace is not None:pending.update(pass_target=[round(tx if side==0 else 105-tx,2),round(ty,2)],flight=round(flight,2),cross_detail=detail,cross_xg=cross_xg)
            advance_world(max(duration,flight),p,q,(tx,ty),flight)
            if flight>duration:t+=flight-duration;totals[side]['possession_seconds']+=flight-duration
            if hypot(q.x-tx,q.y-ty)>2.5:prob*=.45
            if kind in ('high','driven') and hypot(opponents[0].x-tx,opponents[0].y-ty)<2.5:prob*=.35
            # Defence has moved during observed flight; assess reception pressure again.
            arriving_gap=min(hypot(o.x-tx,o.y-ty) for o in opponents[1:])
            prob*=clamp(.55+arriving_gap*.09,.55,1)
            cross_xg*=clamp(.70+arriving_gap*.055,.70,1)
            if rng.random()<min(.995,prob*boost):
                event(p,'completed');event(p,'cross_completed');event(p,action+'_completed')
                immediate=clamp(.63+(q.skill('heading' if kind in ('high','driven') else 'touch','decisions')-80)*.006+cross_xg*.6,.35,.90)
                owner=q.slot;x=q.x;y=q.y;q.run=None;last=p;last_path=(p.slot,q.slot)
                if rng.random()<immediate:
                    event(p,action+'_shot');event(p,'cross_shots');event(q,'shots');event(q,'xg',cross_xg);event(q,'headed_shots') if kind in ('high','driven') else None;event(p,'key_pass');event(p,'xa',cross_xg);event(p,action+'_xa',cross_xg)
                    gk=opponents[0];skill=q.skill('heading','composure') if kind=='high' else q.skill('shooting','composure')
                    on=clamp(.37+(skill-70)*.004+(cross_xg-.08)*.55,.18,.80)
                    goal=clamp(cross_xg*keeper_factor*exp((skill-gk.skill('agility','concentration'))*.009),.001,on*.95)
                    u=rng.random()
                    if u<on:
                        event(q,'on_target');event(gk,'psxg',min(.95,cross_xg/on))
                        if u<goal:
                            event(q,'goals');event(gk,'conceded');event(p,'assists');event(p,action+'_assist');restart(1-side)
                        else:event(gk,'saves');turn(gk)
                    else:turn(gk)
                    t+=rng.uniform(12,24)
            else:
                interceptor=min(opponents,key=lambda z:hypot(z.x-tx,z.y-ty));event(interceptor,'cross_clearances');turn(interceptor)
        elif action in ('pass','space'):
            ox,oy=x,y
            tx,ty,flight,through=endpoints[q.slot] if action=='space' else (q.x,q.y,max(.3,hypot(q.x-x,q.y-y)/(ball_speed(hypot(q.x-x,q.y-y)) if stage>=2 else 17)),False)
            if action=='space':
                event(p,'space_passes');event(p,'through_passes') if through else None
                if trace is not None:pending.update(pass_target=[round(tx if side==0 else 105-tx,2),round(ty,2)],flight=round(flight,2),through=through,local_numbers=[local_a,local_d])
                q.run=(tx,ty);q.run_until=t+flight
            if action=='pass':q.run=None
            opts=[(clamp(ox+dx,3,99),clamp(oy+dy,4,64)) for dx,dy in ((7,-5),(7,5),(3,-8),(3,8),(-4,-5),(-4,5))]
            if p.slot in (0,2,3,5):opts=[r for r in opts if r[0]<=ox+3]
            p.run=max(opts,key=lambda r:min(hypot(o.x-r[0],o.y-r[1]) for o in opponents[1:])+.3*lane_clearance((tx,ty),r,opponents[1:])-.25*abs(hypot(tx-r[0],ty-r[1])-12)-sum(max(0,5-hypot(z.x-r[0],z.y-r[1])) for z in teams[side] if z!=p));p.run_until=t+7
            event(p,'pass_moves')
            if trace is not None:pending.update(pass_target=[round(tx if side==0 else 105-tx,2),round(ty,2)],flight=round(flight,2),through=through,local_numbers=[local_a,local_d]);pending['passer_run']=[round(p.run[0] if side==0 else 105-p.run[0],2),round(p.run[1],2)]
            execution_risk=risk((ox,oy),(tx,ty),opponents[1:],flight) if stage>=8 else 0
            interceptor_live,lane_gap=advance_world(max(duration,flight),p,q,(tx,ty),flight)
            if action=='space' and hypot(q.x-tx,q.y-ty)>2:prob*=.55
            if flight>duration: t+=flight-duration;totals[side]['possession_seconds']+=flight-duration
            event(p,'passes')
            if stage>=8:prob=min(.985,prob/max(.6,1-.40*execution_risk))
            success=rng.random()<min(.995,prob*boost)
            live_block=success and interceptor_live is not None and lane_gap<.8
            if live_block: success=False;event(interceptor_live,'live_pass_blocks')
            if success:
                event(p,'completed');event(q,'receives')
                if stage>=4:q.control=clamp(.85+(q.skill('touch')-75)*.008-min(.4,max(0,3-min(hypot(o.x-q.x,o.y-q.y) for o in opponents[1:]))*.13),.2,1)
                if abs(ty-oy)>35:event(p,'switches')
                if ox<35 and tx<45:event(p,'back_build_passes')
                if tx<ox-4:event(p,'backpasses')
                if action=='space':event(p,'space_completed')
                if q.x>x+4: event(p,'forward')
                sideways_run=sideways_run+1 if abs(q.x-x)<5 else 0
                last_path=(p.slot,q.slot)
                last=p;owner=q.slot;q.last_receive=t;x=q.x;y=q.y;q.run=None
                # Off-ball team movement is resolved on the next event.
            else:
                
                # Recover at the defender closest to the intended pass segment, not
                # automatically at the previous ball carrier's location.
                dx=q.x-x;dy=q.y-y;den=max(1,dx*dx+dy*dy)
                def segment_distance(o):
                    f=clamp(((o.x-x)*dx+(o.y-y)*dy)/den,0,1)
                    return hypot(o.x-x-f*dx,o.y-y-f*dy)
                interceptor=interceptor_live if live_block else min(opponents[1:],key=segment_distance)
                if rng.random()<.15:event(interceptor,'interceptions')
                turn(interceptor)
        elif action in ('carry','dribble'):
            sideways_run=0;last_path=None
            if action=='dribble':p.last_dribble=t
            origin=(x,y); length=hypot(route[0]-x,route[1]-y); challenged=set(); stop=origin; outcome='clear'; marker=None; stages_log=[]
            for f in (.25,.5,.75,1):
                pos=(origin[0]+f*(route[0]-origin[0]),origin[1]+f*(route[1]-origin[1]))
                for d in sorted(opponents[1:],key=lambda d:hypot(d.x-pos[0],d.y-pos[1])):
                    reach=max(0,f*length/(2.9+2.4*p.skill('pace','dribble')/100)-delay(d))*(3.4+d.skill('acceleration')*.033)
                    if d.slot in challenged or d.recover_until>t or hypot(d.x-pos[0],d.y-pos[1])>reach+2.3:continue
                    challenged.add(d.slot)
                    outcome,log=resolve(rng,p,d,stop,route,boost)
                    stages_log.extend([[d.slot,v] for v in log])
                    for duel_stage in log:event(p,'duel_'+duel_stage)
                    if 'tackle_attempt' in log:event(d,'tackles')
                    if 'tackle_missed' in log:d.recover_until=t+1.4;event(d,'missed_lunges')
                    if outcome=='clear':d.recover_until=max(d.recover_until,t+1.2)
                    if 'tackle_won' in log:event(d,'tackle_success')
                    if outcome!='clear':marker=d;break
                if marker:break
                stop=pos
            advance_world(duration);x,y=stop;p.x,p.y=stop
            event(p,'run_'+outcome)
            if challenged:event(p,'dribbles')
            else:event(p,'unopposed_carries')
            if trace is not None:pending['run_outcome']=outcome;pending['challengers']=sorted(challenged);pending['duel_stages']=stages_log
            if marker:event(marker,'disruptions')
            if outcome=='lost':turn(marker)
            elif outcome=='blocked':
                event(marker,'delays');p.blocked_route=route;p.blocked_until=t+7
            elif outcome=='foul':
                event(marker,'fouls')
                if 'shirt_pull' in log or rng.random()<.20:event(marker,'yellow')
            elif challenged:event(p,'dribble_success');last=None
        else:
            advance_world(duration)
            p.last_shot=t;event(p,'shots');event(p,'xg',xg)
            if anticipation and t<transition_until:event(p,'transition_shots');event(p,'transition_xg',xg)
            if last is not None and last.team==side and last!=p:event(last,'key_pass');event(last,'xa',xg)
            gk=opponents[0]; on=clamp(.37+(p.skill('shooting','composure')-70)*.004+(xg-.08)*.55,.18,.80)
            goal=clamp(xg*keeper_factor*exp((p.skill('shooting','composure')-gk.skill('agility','concentration'))*.009)*boost,.001,on*.95)
            u=rng.random()
            if u<min(.98,on*boost):
                event(p,'on_target');event(gk,'psxg',min(.95,xg/on))
                if u<goal:
                    event(p,'goals');event(gk,'conceded')
                    if last is not None and last.team==side and last!=p:event(last,'assists')
                    restart(1-side)
                else:event(gk,'saves');turn(gk)
            else:
                if rng.random()<.3:event(nearest,'blocks')
                turn(gk)
            dead=rng.uniform(12,24); t+=dead
        # Energy depletion based on elapsed action and involvement.
        p.energy=max(.25,p.energy-.0015)
        if int(t//2700)>int((t-duration)//2700) and t<2800:
            for group in teams:
                for z in group:z.energy=min(1,z.energy+.18)
        if x>103:restart(1-side)
    finish_trace()
    return totals,teams
