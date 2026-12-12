"""Provisional game reaction times in seconds."""
from math import hypot

def delay(p, complex=False):
    d=p.skill('decisions'); aware=p.skill('concentration','vision')
    return max(.15,min(1.2, (.30+.008*(100-d) if complex else .18+.005*(100-d)) + .0015*(85-aware)))

def advance(p,target,dt,sprint=False):
    dx,dy=target[0]-p.x,target[1]-p.y; dist=hypot(dx,dy)
    speed=(3.3+3*p.skill('pace','acceleration')/100) if sprint or p.run else 1.7+1.6*p.skill('pace','acceleration')/100
    step=min(dist,speed*dt)
    if dist: p.x+=dx*step/dist;p.y+=dy*step/dist
