"""Coordinated tactical positions for an event-based 105 x 68 pitch.
All input/output coordinates face the team currently in possession.
Targets are not teleports: players advance toward targets over elapsed time.
"""
from math import hypot, exp


def clamp(v, lo, hi):
    return max(lo, min(hi, v))


def lane_clearance(start, end, opponents):
    ax, ay = start
    bx, by = end
    dx, dy = bx-ax, by-ay
    length2 = dx*dx+dy*dy
    if length2 < 1:
        return 0
    values = []
    for p in opponents:
        f = ((p.x-ax)*dx+(p.y-ay)*dy)/length2
        if .12 < f < .88:
            values.append(hypot(p.x-ax-f*dx,p.y-ay-f*dy))
    return min(values, default=12)


def spread_target(target, reserved, radius, xbounds=(2,103), ybounds=(2,66)):
    """A soft separation constraint, not an artificial minimum-distance teleport."""
    x,y = target
    candidates = [(clamp(x+dx,*xbounds),clamp(y+dy,*ybounds))
                  for dx,dy in [(0,0),(0,-4),(0,4),(-3,0),(3,0),(-3,-4),(-3,4),(3,-4),(3,4)]]
    return min(candidates,key=lambda q:.18*hypot(q[0]-x,q[1]-y)**2 +
               sum(2.2*max(0,radius-hypot(q[0]-a,q[1]-b))**2 for a,b in reserved))


def defend_targets(attackers, defenders, x,y, style="balanced", compact=False):
    # Defending team's local x increases AWAY from its goal.
    bx = 105-x
    line = clamp(8 + .55*bx, 9, 47)
    
    if style == "mid_counter": line=clamp(8+.46*bx,9,35)
    if style == "low_counter": line=clamp(7+.34*bx,8,25)
    shift = clamp((y-34)*.35,-10,10)
    width = 0.72 if bx < 35 else 0.88
    if style in ("mid_counter","low_counter"): width*=.86
    if compact:width*=.77;shift=clamp((y-34)*.65,-17,17)
    local = {
        0:(clamp(3+bx*.08,3,12),34+clamp((y-34)*.20,-5,5)),
        1:(line+2,34-24*width+shift),
        2:(line,34-8*width+shift),
        3:(line,34+8*width+shift),
        4:(line+2,34+24*width+shift),
        5:(line+9,34+shift*.65),
        6:(line+16,34-12*width+shift),
        7:(line+18,34+12*width+shift),
        8:(line+23,34-25*width+shift),
        9:(line+29,34+shift*.5),
        10:(line+23,34+25*width+shift),
    }
    if style in ("mid_counter","low_counter"):
        for k in (6,7,8,10):
            tx,ty=local[k];local[k]=(tx-4,ty)
    # Zone-first marking, with cover-sensitive positioning.
    used=set()
    for k in (2,3,5,1,4,6,7,8,10,9):
        tx,ty=local[k]
        threats=[a for a in attackers[1:] if a.slot not in used and hypot(105-a.x-tx,a.y-ty)<17]
        if not threats: continue
        a=min(threats,key=lambda a:hypot(105-a.x-tx,a.y-ty))
        used.add(a.slot); ax,ay=105-a.x,a.y
        covered=any(d.slot!=k and 105-d.x<ax-2 and hypot(105-d.x-ax,d.y-ay)<11 for d in defenders[1:])
        w=clamp(1-hypot(ax-bx,ay-y)/42,.12,.82)
        dx,dy=bx-ax,y-ay; length=max(1,hypot(dx,dy))
        mx,my=(ax+2.4*dx/length,ay+2.4*dy/length) if covered else (ax-2.8,ay+clamp(34-ay,-1.5,1.5))
        local[k]=(tx+clamp((mx-tx)*w,-4,4),ty+clamp((my-ty)*w,-3.5,3.5))
    # Only one primary presser. Outside the box prefer midfielders to centre-backs.
    def cost(p):
        tx,ty=local[p.slot]
        d=hypot(p.x-x,p.y-y)
        target_d=hypot(tx-bx,ty-y)
        penalty=0
        if p.slot in (2,3):
            penalty=16 if bx>25 or abs(y-34)>22 else 3
        if p.slot in (1,4) and abs(y-34)<11: penalty+=7
        if p.slot in (8,9,10) and bx<20: penalty+=9
        return .55*d+.45*target_d+penalty
    press=min(defenders[1:],key=cost)
    slot=press.slot
    tx,ty=local[slot]
    # Close down from the goal side, retaining an inside shoulder against wide attackers.
    goal_side=3.3 if bx>15 else 2.1
    inside=clamp(34-y,-3,3)
    px=bx-goal_side
    py=y+inside
    # When the ball is very far away, retain the block instead of chasing out of shape.
    travel=hypot(px-tx,py-ty)
    max_leave=7 if slot in (2,3) else 13
    if style in ("mid_counter","low_counter"): max_leave*=.7
    mix=min(1,max_leave/max(travel,.1))
    local[slot]=(tx+(px-tx)*mix,ty+(py-ty)*mix)
    # Cover is distinct from pressure. Cover midfielder remains behind the presser.
    cover_candidates=[k for k in (5,6,7,1,4) if k!=slot]
    cover=min(cover_candidates,key=lambda k:hypot(local[k][0]-(bx-7),local[k][1]-(y+inside*2)))
    cx,cy=local[cover]
    desired=(max(line+5,bx-8) if cover in (5,6,7) else max(line-3,bx-8),y+inside*2)
    local[cover]=(cx+clamp((desired[0]-cx)*.45,-5,5),cy+clamp((desired[1]-cy)*.45,-7,7))
    # Reserve central positions first, then pressure/cover and other roles.
    order=[0,slot,2,3,5,1,4,6,7,8,10,9]
    out={}; reserved=[]
    for k in dict.fromkeys(order):
        tx,ty=local[k]
        tx=clamp(tx,2,99);ty=clamp(ty,3,65)
        if k==0: q=(tx,ty)
        else:
            # DM should not join the CB line merely because the ball is in the box.
            # A genuine primary pressure action can temporarily override that role depth.
            lo=max(2,line+5) if k==5 and slot!=5 else 2
            q=spread_target((tx,ty),reserved,5.4,(lo,100),(3,65))
        reserved.append(q);out[k]=(105-q[0],q[1])
    return out,slot,cover


def attack_targets(attackers, defenders, defensive, x,y, owner, hero, hero_role, elite, style="balanced"):
    line = (defenders[2].x+defenders[3].x)/2
    front=clamp(min(max(x+13,49),line-1),45,95)
    # Staggered depth: one forward reference, two wings, two midfield supports,
    # two full-backs, and a three-player rest-defence structure.
    shift=clamp((y-34)*.11,-3,3)
    b=clamp(x-31,12,58)
    target={
        0:(clamp(x-62,5,18),34+shift),
        1:(clamp(x-9,20,87),6),
        2:(b,23+shift),3:(b-2,45+shift),
        4:(clamp(x-12,20,84),62),
        5:(clamp(x-19,20,73),34+shift),
        6:(clamp(x-6,32,84),21+shift),
        7:(clamp(min(x+5,front-8),32,86),47+shift),
        8:(clamp(front-4,38,92),8),
        9:(front,34),
        10:(clamp(front-7,38,90),59),
    }
    # When the ball is on one side, the near midfielder supports beneath it;
    # the far midfielder is the third-man runner, never all five players on one line.
    near,far=(6,7) if y<34 else (7,6)
    target[near]=(clamp(x-9,28,84),19 if near==6 else 49)
    target[far]=(clamp(front-9,35,87),21 if far==6 else 47)
    if x>86:
        # Cutback targets and far-side arrivals instead of crowding the goal line.
        target[9]=(clamp(front,87,94),34)
        target[near]=(clamp(x-13,71,83),22 if near==6 else 46)
        target[far]=(clamp(front-4,79,90),22 if far==6 else 46)
        wide_far=10 if y<34 else 8
        target[wide_far]=(clamp(front-3,79,91),48 if wide_far==10 else 20)
    if elite and hero in (8,10):
        flank=1 if hero==10 else -1
        hx,hy=target[hero]
        if hero_role in ('maker','free'):
            hx=clamp(x-3 if x<78 else front-11,37,88)
            hy=34+flank*14
        if hero_role=='scorer':
            hx=clamp(front-2,40,94);hy=34+flank*11
        if hero_role=='free' and x>70:
            hx=clamp(front-5,48,92);hy=34+flank*12
        target[hero]=(hx,hy)
        if hero_role!='normal':
            fb=4 if hero==10 else 1
            target[fb]=(clamp(x+1,25,90),62 if flank==1 else 6)
            # Same-side CM provides support behind the roaming winger.
            cm=7 if hero==10 else 6
            target[cm]=(clamp(x-12,30,78),34+flank*16)
    nearwing,nearfb,farfb=(8,1,4) if y<34 else (10,4,1)
    for k in (5,6,7,9,nearwing,nearfb):
        tx,ty=target[k];target[k]=(clamp(tx,x-28,x+20),clamp(.65*ty+.35*y,4,64))
    target[farfb]=(clamp(x-23,12,78),clamp(34+(y-34)*.35+(14 if farfb==4 else -14),4,64))
    if x>40 and owner==nearwing:
        target[nearfb]=(clamp(x+14,25,96),(5 if y<34 else 63) if abs(y-34)<21 else (20 if y<34 else 48))
    for k,p in enumerate(attackers):
        if k!=owner and p.run and hypot(p.x-p.run[0],p.y-p.run[1])>2:target[k]=p.run
    if style in ("mid_counter","low_counter"):
        for k in (1,4,5):
            tx,ty=target[k];target[k]=(min(tx,max(15,x-23)),ty)
        for k in (8,9,10):
            tx,ty=target[k];target[k]=(min(95, max(tx,line-2)),ty)
    out={owner:(x,y)};reserved=[(x,y)]
    order=[9,8,10,near,far,5,1,4,2,3,0]
    for k in order:
        if k==owner:continue
        tx,ty=target[k]
        if k==0:
            out[k]=(tx,ty);continue
        p=attackers[k]
        # Candidate positions are local to the player's role and accessible from his current position.
        # Evaluate actual opponent positions; target shapes supply team coordination, not fixed destination.
        cand=[]
        for dx in (-5,0,5):
            for dy in (-4,0,4):
                qx=clamp(tx+dx,3,96);qy=clamp(ty+dy,3,65)
                if k in (8,9,10,6,7) and x<88 and not p.run: qx=min(qx,line+1)
                gap=min(hypot(d.x-qx,d.y-qy) for d in defenders[1:])
                space=min(9,gap)
                clearance=min(8,lane_clearance((x,y),(qx,qy),defenders[1:]))
                sep=sum(max(0,7-hypot(qx-a,qy-b))**2 for a,b in reserved)
                # Favor receiving angles and role depth; no bonus for blindly approaching the ball.
                support=1.5 if 8<hypot(qx-x,qy-y)<29 else 0
                score=space*.7+clearance*.45+support-.11*(dx*dx+dy*dy)-.65*sep-.025*hypot(p.x-qx,p.y-qy)
                cand.append((score,qx,qy))
        _,qx,qy=max(cand)
        out[k]=(qx,qy);reserved.append((qx,qy))
    return out


def move(p, target, dt):
    dx=target[0]-p.x;dy=target[1]-p.y
    dist=hypot(dx,dy)
    # Tactical repositioning speed is distinct from maximum sprint speed.
    speed=(3.3+3*p.skill('pace','acceleration')/100) if p.run else 1.7+1.6*p.skill('pace','acceleration')/100
    step=min(dist,speed*max(0,dt),16)
    if dist>0:
        p.x+=dx*step/dist;p.y+=dy*step/dist
