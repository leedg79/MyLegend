"""Independent runner and passer timing, provisional seconds."""
from math import hypot

def clamp(v,a,b): return max(a,min(b,v))
def expected_release(runner,familiarity):
    return .55+.45*(1-familiarity)+.005*(90-runner.skill('decisions'))
def actual_release(passer,familiarity):
    return clamp(.55+.012*(90-passer.skill('decisions'))+.006*(90-passer.skill('kick'))+.4*(1-familiarity),.22,1.65)
def projection(current,previous,dt,judgment):
    f=clamp((judgment-45)/55,0,1)*.45/max(.1,dt)
    dx,dy=(current[0]-previous[0])*f,(current[1]-previous[1])*f
    f=min(1,3/max(.01,hypot(dx,dy)))
    return dx*f,dy*f
