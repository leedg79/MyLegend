from math import hypot,sqrt,exp
from reaction import delay

def speed(d): return min(17,max(8,7.5+.19*d))
def reach(p,x,y):
 d=max(0,hypot(p.x-x,p.y-y)-.85);a=2.5+2*p.skill('acceleration')/100;v=4+3*p.skill('pace')/100
 return delay(p)+(sqrt(2*d/a) if d<v*v/(2*a) else v/a+(d-v*v/(2*a))/v)
def risk(start,end,opp,flight):
 x,y=start;tx,ty=end
 m=min(reach(p,x+(tx-x)*f,y+(ty-y)*f)-flight*f for p in opp for f in (.25,.5,.75,.9))
 return 1/(1+exp(max(-30,min(30,m*4))))
def isolation(x,y,opp):
 ds=sorted(hypot(p.x-x,p.y-y) for p in opp)
 return ds[0]<7 and ds[1]>9 and ds[1]-ds[0]>5
