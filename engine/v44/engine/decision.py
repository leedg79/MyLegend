from math import hypot,exp
from physics import reach,risk,speed

def clip(x,a,b):return max(a,min(b,x))
def risk_weight(p,x):
    role={'GK':1.5,'CB':1.4,'LB':1.2,'RB':1.2,'DM':1.2,'CM':1.,'LW':.8,'RW':.8,'ST':.8}[p.role]
    points=[(0,2.5),(35,2.5),(52.5,1.6),(70,.9),(88,.5),(105,.3)]
    z=next((a+(b-a)*(x-l)/(r-l) for (l,a),(r,b) in zip(points,points[1:]) if l<=x<=r),.3)
    return max(2.2 if x<35 else .25,z*role*p.risk_preference)
def threat(x,y):return .44*exp(-hypot(105-x,34-y)/14)*exp(-abs(y-34)/32)
def route_assessment(p,start,end,team,opp):
    x,y=start;tx,ty=end;length=hypot(tx-x,ty-y);duration=length/(3.1+2.4*p.skill('pace','dribble')/100)+.45
    direct=min(opp,key=lambda d:min(hypot(d.x-x-f*(tx-x),d.y-y-f*(ty-y)) for f in (.25,.5,.75,1)))
    cover=[d for d in opp if d is not direct];commit={}
    for d in cover:
        commit[d.slot]=0
        for a in team[1:]:
            if a is p or hypot(a.x-d.x,a.y-d.y)>7:continue
            dist=hypot(a.x-tx,a.y-ty)
            if not 3<dist<25:continue
            others=[o for o in opp if o is not d]
            if min(hypot(o.x-a.x,o.y-a.y) for o in others)<2.5:continue
            if risk(end,(a.x,a.y),others,dist/speed(dist))>.55:continue
            commit[d.slot]=max(commit[d.slot],clip(.3+threat(a.x,a.y)*4+max(0,a.x-tx)*.035,0,1))
    gap=min(hypot(d.x-tx,d.y-ty) for d in cover)
    arrival=min(reach(d,tx,ty)+1.5*commit[d.slot] for d in cover)
    ux=(tx-x)/max(length,1);uy=(ty-y)/max(length,1);runway=0
    for m in (2,4,6,8,10):
        a,b=tx+ux*m,ty+uy*m
        if not (1<a<104 and 1<b<67):break
        if min(reach(d,a,b)+1.5*commit[d.slot] for d in cover)<duration+m/5:break
        runway=m
    follow=0
    for q in team[1:]:
        if q is p:continue
        d=hypot(q.x-tx,q.y-ty)
        if not 3<d<32:continue
        gain=max(0,threat(q.x,q.y)-threat(x,y))*100+max(0,q.x-x)*.28
        if q.x<tx-3 and tx>88 and abs(q.y-34)<15:gain+=8
        follow=max(follow,gain*(1-risk(end,(q.x,q.y),cover,d/speed(d))))
    useful=max(max(0,threat(tx,ty)-threat(x,y))*150,follow)
    iso=arrival>duration+.25 and gap>=5
    gain=12+min(8,runway*.8)+min(5,gap*.45)+min(19,useful)+max(0,tx-x)*.35+4*(iso and useful>5)-duration*2.5-max(0,5-useful)*2
    return gain,iso,gap,runway,useful,duration
