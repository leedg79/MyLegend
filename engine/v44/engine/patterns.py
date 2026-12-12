"""Conditional movement proposals, evaluated before selecting a pass."""
from math import hypot
from spatial import clamp,lane_clearance

def proposals(team,opp,carrier,origin,familiarity,style,transition):
    x,y=origin; line=max(x,52.5,sorted(d.x for d in opp)[-2]); out=[]
    wing,fb,cm=(8,1,6) if y<34 else (10,4,7)
    far=10 if wing==8 else 8
    def add(name,k,tx,ty):
        p=team[k]; tx=clamp(tx,3,99);ty=clamp(ty,4,64)
        if k==carrier.slot or p.x>line+.1:return
        distance=hypot(tx-p.x,ty-p.y); length=hypot(tx-x,ty-y)
        if not 2.5<distance<24 or not 4<length<48:return
        gap=min(hypot(d.x-tx,d.y-ty) for d in opp[1:]); lane=lane_clearance(origin,(tx,ty),opp[1:])
        arrival=distance/(3.3+3*p.skill('pace','acceleration')/100)
        rival=min(hypot(d.x-tx,d.y-ty)/(3.3+3*d.skill('pace','acceleration')/100)+.25 for d in opp[1:])
        if lane<1.5 or gap<2.5 or rival<arrival-.2:return
        if min(hypot(a.x-tx,a.y-ty) for a in team if a.slot!=k)<4:return
        if min(hypot(d.x-x,d.y-y) for d in opp[1:])<2 and length>18:return
        score=.45*min(gap,10)+.55*min(lane,8)+.20*clamp(tx-x,-10,25)+2*familiarity+.035*(carrier.skill('vision','kick','decisions')-75)-.13*distance+.045*(p.skill('decisions')-75)
        if score>=6.5:out.append((score,name,k,(tx,ty)))
    w=team[wing];st=team[9];f=team[fb]
    if 35<x<84 and style not in ('low_counter','mid_counter') and hypot(w.x-x,w.y-y)<22 and f.x<x+4:
        if abs(w.y-34)<23:add('overlap',fb,min(x+14,line+4),5 if wing==8 else 63)
        else:add('underlap',fb,min(x+12,line+4),20 if wing==8 else 48)
    if 35<x<85 and st.x<line-6 and hypot(st.x-x,st.y-y)<20:add('false_nine',far,min(line+8,96),20 if far==8 else 48)
    if carrier.slot==9 and x>45:add('third_man',cm,min(line+7,x+17),21 if cm==6 else 47)
    if transition and style in ('low_counter','mid_counter') and x<77:
        for k in (8,9,10):
            p=team[k];add('counter',k,min(96,max(p.x+10,line+4)),p.y if k==9 else (9 if k==8 else 59))
    if x<48 and carrier.slot in (0,2,3):add('build_up',5,x+12,34+clamp(y-34,-8,8))
    chosen=[]
    for item in sorted(out,reverse=True):
        if any(item[2]==a[2] or hypot(item[3][0]-a[3][0],item[3][1]-a[3][1])<8 for a in chosen):continue
        chosen.append(item)
        if len(chosen)>=2:break
    return chosen
