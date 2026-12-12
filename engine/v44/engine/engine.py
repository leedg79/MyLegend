"""Possession-event RPG engine. Zones describe opportunities, not player statistics quotas."""
from legacy_engine import Player, roster, ROLES, FIELDS, clamp
from random import Random
from collections import Counter
from math import exp
from fatigue import P, gegen, counter442, readiness, effective_press
from balance import B
from performance import finalize
from player_traits import delta
from tactics import Tactic, SHAPES, BASE_GROUP, ROLES as ATTACK_ROLES

# Rows: build-up, midfield, attacking third, penalty area. Columns: GK, FB, CB, DM, CM, wing, ST.
ROLE_GROUP=['GK','FB','CB','CB','FB','DM','CM','CM','WG','ST','WG']
REACH=[(.7,1.1,2.1,1.8,.65,.12,.08),(.05,.85,.45,1.5,2.0,1.2,.55), (0,.7,.08,.45,1.5,2.2,1.8),(0,.18,.04,.15,.85,1.8,3.0)]
DEF_REACH=[(0,.22,.08,.55,1.0,1.6,1.9),(0,.75,.45,1.6,1.6,.75,.45),(0,1.7,1.8,1.4,.8,.22,.08),(0,1.2,3.0,1.0,.45,.08,.03)]
GROUPS=['GK','FB','CB','DM','CM','WG','ST']
IDX=[GROUPS.index(g) for g in ROLE_GROUP]
LANES=[1,0,0,2,2,1,0,2,0,1,2]

def simulate(seed=1, mode='auto', quality=(72,72), style=('balanced','balanced'), hero=9, chooser=None, hero_elite=False, defense=True, keeper_factor=.98, fixed_rosters=None, hero_role='normal', trace=None, hero_profile=None, anticipation=False, familiarity=(.8,.8), patterns=False, player_traits=None, stage=8, limit=5400, risk_preferences=None, tactics=None, periods=None, lifecycle=None, big_match=False):
    rng=Random(seed); teams=[roster(rng,i,quality[i]) for i in range(2)]
    if fixed_rosters is not None:teams=[[Player(i,j,dict(a),Counter()) for j,a in enumerate(g)] for i,g in enumerate(fixed_rosters)]
    if isinstance(player_traits,dict):
        for (side,slot),traits in player_traits.items():teams[side][slot].traits=tuple(traits)
    elif player_traits is not None:
        for side, values in zip(teams, player_traits):
            for player, traits in zip(side,values):player.traits=tuple(traits)
    if hero_elite:teams[0][hero].a.update(dict.fromkeys(FIELDS,95))
    if hero_profile:teams[0][hero].a.update(hero_profile)
    tactical=tactics is not None
    tc=tactics or (Tactic(),Tactic())
    shapes=[SHAPES[x.formation] for x in tc]
    groups=[[BASE_GROUP.get(g,g) for _,g,_ in shape] for shape in shapes]
    idx=[[GROUPS.index(g) for g in group] for group in groups]
    lanes=[[l for _,_,l in shape] for shape in shapes]
    roles=[[ATTACK_ROLES[tc[k].roles[i-8]] if i>=8 else ATTACK_ROLES['default'] for i in range(11)] for k in range(2)]
    if lifecycle is not None:lifecycle.start(teams)
    # Relative attacking responsibility: better finishers take more of the final actions.
    def attack_focus():
        focus=[]
        for group in teams:
            strengths=[a.skill('shooting','dribble','decisions') if getattr(a,'active',True) else 0 for a in group]
            best=max(strengths[i] for i in (8,9,10))
            focus.append([exp(-B['support_shift']*max(0,best-strengths[i]-B['focus_threshold'])/20) if i in (8,9,10) else 1 for i in range(11)])
        return focus
    focus=attack_focus()
    totals=[Counter(),Counter()]; side=0; zone=1; lane=1; owner=9; corner=False; t=0.; last=None; last_time=-100.; last_owner=None; changed_at=-100.
    def event(p,k,v=1):
        p.stats[k]+=v;totals[p.team][k]+=v
        if periods is not None and k not in ('minutes','appearances','starts','clean_sheets','rating_sum','mom'): periods[min(5,int(start//900))][p.team][k]+=v
    def pick(group,weights):return rng.choices(group,weights=[max(0,w) for w in weights],k=1)[0]
    def opportunity(s,z,l,defending=False,exclude=None):
        row=(DEF_REACH if defending else REACH)[z]; group=teams[s]
        weights=[]
        for p in group:
            i=p.slot; role=roles[s][i]; base_lane=lanes[s][i]
            w=row[idx[s][i]]*(1.0 if base_lane==l else .7 if base_lane==1 or l==1 else .30)
            if tactical:
                label=shapes[s][i][1]
                if label=='AM':w*=((.5,1.15,1.55,1.4) if not defending else (.85,1.1,.75,.5))[z]
                if label=='WM':w*=((1.1,1.25,.8,.6) if not defending else (1.1,1.3,1.5,1.2))[z]
                if label=='WB':w*=((.8,1.1,1.5,1.3) if not defending else (.8,1,1.05,1))[z]
                if defending:w*=role[4]*(1+(tc[s].press-.5)*(.6 if z<2 and groups[s][i] in ('ST','WG','CM') else -.15))
                else:
                    w*=role[0][z]
                    if base_lane!=1:w*=1+role[5]*(.45 if l==1 else -.3)
                    if z<2 and tc[s].buildup=='circulate' and groups[s][i] in ('GK','CB','DM'):w*=1.3
                    if z>=1 and tc[s].buildup=='vertical' and groups[s][i] in ('ST','WG'):w*=1.2
            w*= (.65+p.skill('decisions','pace')/200)
            if not defending and z>=2:
                w*=B['attack_lane_role'][p.slot] if tc[s].formation=='433' else 1
                # Prefer players who can create a threat in this zone, regardless of slot.
                w*=exp(B['threat_attraction']*(p.skill('shooting','dribble','decisions')-80)/20)
            if p.slot==exclude or not getattr(p,'active',True):w=0
            if not defending and p.slot==last_owner:w*=.65
            weights.append(w)
        if not any(w>0 for w in weights):weights=[int(getattr(p,'active',True) and p.slot!=exclude) for p in group]
        return pick(group,weights)
    def turnover(p,z,l, loss=True):
        nonlocal side,zone,lane,owner,last,last_owner,changed_at
        if loss:event(teams[side][owner],'possession_lost');event(p,'recoveries')
        changed_at=t; side=p.team; zone=3-z; lane=l; owner=p.slot; last=None;last_owner=None
    def restart(s):
        nonlocal side,zone,lane,owner,last,last_owner,changed_at
        changed_at=-100; side=s;zone=1;lane=1;owner=9;last=None;last_owner=None
    while t<limit:
        if lifecycle is not None:
            lifecycle.advance(teams,t)
            if any(sum(getattr(p,'active',True) for p in team)<7 for team in teams):
                lifecycle.abandoned=True;break
            if last is not None and not getattr(last,'active',True):last=None;last_owner=None
            if not getattr(teams[side][owner],'active',True):
                owner=opportunity(side,zone,lane).slot
            focus=attack_focus()
        if periods is not None:
            for k in range(2):
                row=periods[min(5,int(t//900))][k]
                row['energy_sum']+=sum(p.energy for p in teams[k])/11
                row['press_sum']+=effective_press(tc[k],t)
                row['samples']+=1
        p=teams[side][owner]; s=side; z=zone;l=lane;start=t; opponent=1-side
        d=opportunity(opponent,z,l,True); press=clamp(B['pressure'][z]+(d.skill('decisions','tackle')-p.skill('touch','composure'))*.004+rng.uniform(-.18,.18),.03,.95)
        a=tc[s]; defending_tc=tc[opponent]; ep=effective_press(defending_tc,t); ready=readiness(a,t)
        if tactical:
            press=clamp(press+(ep-.5)*.48+defending_tc.counterpress*readiness(defending_tc,t)*.20*(t-changed_at<12)+(d.energy-1)*.15,.03,.95)
        event(p,'ball_actions'); options=[]
        # Action weights depend on territorial opportunities and player skills. No target stat counters enter decisions.
        forward=B['forward'][z]*(1.2 if style[s] in ('direct','low_counter','mid_counter') else .85 if style[s]=='short' else 1)
        retain=B['retain'][z]; back=B['back'][z]
        if tactical:
            forward*=1+.38*a.mentality
            retain*=1-.20*a.mentality; back*=1-.35*a.mentality
            if a.buildup=='circulate':retain*=1.45;forward*=.75;back*=1.2
            if a.buildup=='vertical':forward*=1.45;retain*=.8
            if a.length=='short':retain*=1.15;forward*=.86
            if a.length=='long':forward*=1.15;retain*=.85
        if gegen(a):
            forward*=P['gegen_forward']*(.55+.45*ready);retain*=1.15
        if counter442(a) and (t-changed_at>P['counter_window'] or z>=2):
            forward*=P['counter_settled'];retain*=1.20
        if counter442(defending_tc) and z>=1:
            forward*=P['counter_block']
        if gegen(defending_tc):forward*=1+P['exposure']*(1-readiness(defending_tc,t))
        candidates=[(z,retain),(min(3,z+1),forward),(max(0,z-1),back)]
        if tactical and a.length=='long' and z<2 and (not counter442(a) or t-changed_at<=P['counter_window']):candidates.append((z+2,forward*.46))
        for nz,w in candidates:
            if w<=0 or (nz==z and any(o[0]=='pass' and o[2]==nz for o in options)):continue
            nl=rng.choices([0,1,2],weights=[(1.5 if k==l else 1)*(1+a.width*(.55 if k!=1 else -.65)) for k in range(3)])[0]
            q=opportunity(s,nz,nl,exclude=owner)
            options.append(('pass',q,nz,nl,w))
        if owner!=0:
            g=groups[s][owner]; role=roles[s][owner]; run=B['run'][z]*B['run_role'][idx[s][owner]]*role[1]*(p.skill('dribble','pace','agility')/75)**2
            options.append(('dribble' if rng.random()<press+.15 else 'carry',None,min(3,z+1),l,run))
            if z>=2:
                w=B['shot'][z]*B['shot_role'][idx[s][owner]]*(B['finishing_role'][owner] if a.formation=='433' else 1)*role[2]*(1+.25*a.mentality)*focus[s][owner]*(p.skill('shooting','decisions')/75)**B['shot_skill_power']*(1 if l==1 else .65)
                options.append(('shot',None,z,l,w))
                if l!=1:options.append(('cross',opportunity(s,3,1,exclude=owner),3,1,B['cross']*(1 if g in ('WG','FB') else .35)*role[3]*(1+.5*a.width)))
        options=[o for o in options if o[4]>0]; chosen=rng.choices(range(len(options)),weights=[o[4] for o in options])[0];manual=False
        if (s==0 and owner==hero) if lifecycle is None else lifecycle.active[(s,owner)][1].hero:
            if mode=='choice' and chooser:
                k=chooser({'minute':t/60,'score':tuple(a['goals'] for a in totals),'options':[{'action':a,'target':q.slot if q else None,'zone':nz} for a,q,nz,nl,w in options]})
                if k is not None:
                    if not isinstance(k,int) or not 0<=k<len(options):raise ValueError('invalid choice')
                    chosen=k;manual=True
            elif mode=='manual':manual=True
        action,q,nz,nl,_=options[chosen]; boost=1.10 if manual else 1.
        if corner:action='shot';corner=False;boost=1.;setpiece=True
        else:setpiece=False
        dt=rng.uniform(4,7)/(a.tempo*(P['gegen_tempo']*(.75+.25*ready) if gegen(a) else 1))
        if lifecycle is not None:dt=min(dt,limit-t,lifecycle.deadline(t)-t)
        t+=dt;totals[s]['possession_seconds']+=dt
        for k in range(2):
            if gegen(tc[k]):
                for player in teams[k]:player.energy=max(.3,player.energy-P['press_work']*dt/5400*(.6+.4*readiness(tc[k],t)))
        if action in ('pass','cross'):
            event(p,'passes');
            distance=max(0,nz-z)
            if distance>=2:event(p,'long_passes')
            if nl!=l:event(p,'switches')
            if action=='cross':event(p,'crosses')
            # Challenges before release count as tackles, not failed passes; pass is counted only if released.
            prob=clamp(B['pass_base']+(p.skill('kick','vision')-75)*.003+(q.skill('touch')-75)*.0025-press*.13-.08*distance-.17*(action=='cross'),.32,.985)
            prob=clamp(prob+delta(p,'cross' if action=='cross' else 'pass',press,big_match)+(delta(p,'long_pass',press,big_match) if distance>=2 else 0),.05,.985)
            if defense and rng.random()<B['tackle_chance']*press*(.6+.8*ep):
                event(d,'tackles');event(d,'ground_duels');event(p,'ground_duels'); foul=rng.random()<.12
                if foul:event(d,'fouls');event(p,'fouled')
                elif rng.random()<clamp(.60+(d.skill('tackle','strength')-p.skill('touch','step'))*.005+delta(d,'tackle',press,big_match),.15,.85):
                    event(d,'tackle_success');event(d,'ground_wins');event(p,'passes',-1)
                    if distance>=2:event(p,'long_passes',-1)
                    if nl!=l:event(p,'switches',-1)
                    if action=='cross':event(p,'crosses',-1)
                    turnover(d,z,l)
                    if trace is not None:trace.append({'start':start,'end':t,'side':s,'owner':p.slot,'action':action,'outcome':'tackled','zone':z,'next_side':side,'score':[a['goals'] for a in totals]})
                    continue
                elif not foul:event(p,'ground_wins')
            if rng.random()<min(.99,prob*boost):
                event(p,'completed');event(q,'receives');
                if distance>=2:event(p,'long_completed')
                if nz>z:event(p,'forward')
                if nz>=2 and z<2:event(p,'final_third_entries')
                if nz==3 and z<3:event(p,'box_entries')
                if nz<z:event(p,'backpasses')
                if action=='cross':event(p,'cross_completed')
                last=p;last_time=t;last_owner=p.slot;owner=q.slot;zone=nz;lane=nl
            else:
                defender=opportunity(opponent,nz,nl,True)
                if rng.random()<B['intercept_share']:event(defender,'interceptions')
                turnover(defender,nz,nl)
        elif action in ('dribble','carry'):
            if action=='carry':event(p,'unopposed_carries');zone=nz;lane=nl
            else:
                event(p,'dribbles');event(p,'ground_duels');event(d,'ground_duels')
                pr=clamp(.57+(p.skill('dribble','agility','step')-d.skill('tackle','decisions','agility'))*.009-press*.12+delta(p,'dribble',press,big_match),.12,.92)
                attempt=defense and rng.random()<clamp(B['duel_tackle_base']+(1-pr)*.6+press*.1,.15,.95)
                if attempt:event(d,'tackles');pr=clamp(pr-B['tackle_dribble_penalty'],.08,.92)
                if rng.random()<min(.97,pr*boost):
                    event(p,'dribble_success');event(p,'ground_wins');zone=nz;lane=nl;last=None
                elif attempt and rng.random()<.13:event(d,'fouls');event(p,'fouled')
                elif rng.random()<(.85 if attempt else .65):
                    event(d,'ground_wins')
                    if attempt:event(d,'tackle_success')
                    else:event(d,'duel_wins')
                    turnover(d,z,l)
                else:event(d,'delays')
        else:
            event(p,'shots'); xg=(B['corner_xg'] if setpiece else B['xg'][z]*(1 if l==1 else .65)*(1-.28*press));event(p,'xg',xg)
            assist=last if last is not None and last.team==s and last!=p and t-last_time<18 else None
            if assist:event(assist,'key_pass');event(assist,'xa',xg)
            big=xg>=.20
            if big:
                event(p,'big_chances')
                if assist:event(assist,'big_chances_created')
            gk=teams[opponent][0]
            if not getattr(gk,'active',True):gk=max((p for p in teams[opponent] if getattr(p,'active',True)),key=lambda p:p.skill('agility','concentration'))
            skill=p.skill('heading','jump') if setpiece else p.skill('shooting','composure'); on=clamp(.43+(skill-75)*.004+(xg-.1)*.5,.2,.85)
            goal=clamp(xg*keeper_factor*exp((skill-gk.skill('agility','concentration'))*B['finishing_skill_scale'])*boost+delta(p,'header' if setpiece else 'shot',press,big_match)-delta(gk,'save',press,big_match),.005,on*.95);u=rng.random()
            if u<on:event(p,'on_target')
            if big and u>=goal:event(p,'big_chances_missed')
            if u<goal:
                event(p,'goals');event(gk,'conceded');
                if assist:event(assist,'assists')
                restart(opponent)
            elif u<on:event(gk,'saves');turnover(gk,3,1,False)
            elif rng.random()<.32:event(d,'blocks');turnover(d,z,l,False)
            else:turnover(gk,3,1,False)
            if not setpiece and u>=goal and rng.random()<B['corner_chance']:
                side=s;zone=3;lane=1;last=None;last_owner=None;corner=True
                target=pick(teams[s],[(B['aerial_role'][i] if tc[s].formation=='433' else {'GK':0,'CB':2.15,'FB':.2,'DM':1,'CM':.25,'WG':.3,'ST':1.5}[groups[s][i]])*(a.skill('heading','jump')/75)**2*int(getattr(a,'active',True)) for i,a in enumerate(teams[s])]);owner=target.slot
                event(target,'corner_targets')
            delay=rng.uniform(10,20)
            t+=min(delay,limit-t,lifecycle.deadline(t)-t) if lifecycle is not None else delay
        p.energy=max(.3,p.energy-.0012)
        if tactical:d.energy=max(.3,d.energy-.0012*ep)

        if trace is not None:trace.append({'start':start,'end':t,'side':s,'owner':p.slot,'action':action,'target':q.slot if q else None,'zone':z,'next_zone':zone,'next_side':side,'next_owner':owner,'score':[a['goals'] for a in totals]})
    if lifecycle is None:finalize(teams,totals,groups,limit/60,event)
    else:lifecycle.records=lifecycle.finish(min(t,limit),totals,groups,event)
    return totals,teams
