from pathlib import Path
p=Path('engine.py');s=p.read_text()
s=s.replace('from balance import B','from balance import B\nfrom tactics import Tactic, SHAPES, BASE_GROUP, ROLES as ATTACK_ROLES')
s=s.replace('risk_preferences=None):','risk_preferences=None, tactics=None):')
s=s.replace('    # Relative attacking responsibility:', '''    tactical=tactics is not None
    tc=tactics or (Tactic(),Tactic())
    shapes=[SHAPES[x.formation] for x in tc]
    groups=[[BASE_GROUP.get(g,g) for _,g,_ in shape] for shape in shapes]
    idx=[[GROUPS.index(g) for g in group] for group in groups]
    lanes=[[l for _,_,l in shape] for shape in shapes]
    roles=[[ATTACK_ROLES[tc[k].roles[i-8]] if i>=8 else ATTACK_ROLES['default'] for i in range(11)] for k in range(2)]
    # Relative attacking responsibility:''')
s=s.replace('last_owner=None\n    def event','last_owner=None; changed_at=-100.\n    def event',1)
s=s.replace('w=row[IDX[p.slot]]*(1.0 if LANES[p.slot]==l else .7 if LANES[p.slot]==1 or l==1 else .30)','''i=p.slot; role=roles[s][i]; base_lane=lanes[s][i]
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
                    if z>=1 and tc[s].buildup=='vertical' and groups[s][i] in ('ST','WG'):w*=1.2''')
s=s.replace("w*=B['attack_lane_role'][p.slot]","w*=B['attack_lane_role'][p.slot] if tc[s].formation=='433' else 1")
s=s.replace('nonlocal side,zone,lane,owner,last,last_owner','nonlocal side,zone,lane,owner,last,last_owner,changed_at')
s=s.replace('side=p.team; zone=3-z;','changed_at=t; side=p.team; zone=3-z;')
s=s.replace('side=s;zone=1;lane=1;owner=9;','changed_at=-100; side=s;zone=1;lane=1;owner=9;')
s=s.replace("event(p,'ball_actions'); options=[]",'''a=tc[s]; defending_tc=tc[opponent]
        if tactical:
            press=clamp(press+(defending_tc.press-.5)*.48+defending_tc.counterpress*.20*(t-changed_at<12)+(d.energy-1)*.15,.03,.95)
        event(p,'ball_actions'); options=[]''')
s=s.replace("for nz,w in [(z, B['retain'][z]),(min(3,z+1),forward),(max(0,z-1),B['back'][z])]:",'''retain=B['retain'][z]; back=B['back'][z]
        if tactical:
            forward*=1+.38*a.mentality
            retain*=1-.20*a.mentality; back*=1-.35*a.mentality
            if a.buildup=='circulate':retain*=1.45;forward*=.75;back*=1.2
            if a.buildup=='vertical':forward*=1.45;retain*=.8
            if a.length=='short':retain*=1.15;forward*=.86
            if a.length=='long':forward*=1.15;retain*=.85
        candidates=[(z,retain),(min(3,z+1),forward),(max(0,z-1),back)]
        if tactical and a.length=='long' and z<2:candidates.append((z+2,forward*.46))
        for nz,w in candidates:''')
s=s.replace('weights=[1.5 if k==l else 1 for k in range(3)]','weights=[(1.5 if k==l else 1)*(1+a.width*(.55 if k!=1 else -.65)) for k in range(3)]')
s=s.replace('g=ROLE_GROUP[owner]; run=B[\'run\'][z]*B[\'run_role\'][IDX[owner]]','g=groups[s][owner]; role=roles[s][owner]; run=B[\'run\'][z]*B[\'run_role\'][idx[s][owner]]*role[1]')
s=s.replace("B['shot_role'][IDX[owner]]*B['finishing_role'][owner]","B['shot_role'][idx[s][owner]]*(B['finishing_role'][owner] if a.formation=='433' else 1)*role[2]*(1+.25*a.mentality)")
s=s.replace("B['cross']*(1 if g in ('WG','FB') else .35)","B['cross']*(1 if g in ('WG','FB') else .35)*role[3]*(1+.5*a.width)")
s=s.replace('dt=rng.uniform(4,7);','dt=rng.uniform(4,7)/a.tempo;')
s=s.replace("event(p,'passes');","event(p,'passes');\n            distance=max(0,nz-z)\n            if distance>=2:event(p,'long_passes')\n            if nl!=l:event(p,'switches')",1)
s=s.replace("-.08*(nz>z)-.17*(action=='cross')","-.08*distance-.17*(action=='cross')")
s=s.replace("B['tackle_chance']*press","B['tackle_chance']*press*(.6+.8*defending_tc.press)")
s=s.replace("event(d,'tackle_success');event(p,'passes',-1)","event(d,'tackle_success');event(p,'passes',-1)\n                    if distance>=2:event(p,'long_passes',-1)\n                    if nl!=l:event(p,'switches',-1)")
s=s.replace("if nz>z:event(p,'forward')","if nz>z:event(p,'forward')\n                if nz>=2 and z<2:event(p,'final_third_entries')\n                if nz==3 and z<3:event(p,'box_entries')")
s=s.replace("B['aerial_role'][i]*(a.skill", "(B['aerial_role'][i] if tc[s].formation=='433' else {'GK':0,'CB':2.15,'FB':.2,'DM':1,'CM':.25,'WG':.3,'ST':1.5}[groups[s][i]])*(a.skill")
s=s.replace('p.energy=max(.3,p.energy-.0012)','p.energy=max(.3,p.energy-.0012)\n        if tactical:d.energy=max(.3,d.energy-.0012*defending_tc.press)')
p.write_text(s)
