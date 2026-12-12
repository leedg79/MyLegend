"""Strategic recruitment in a fictional football simulation."""
from math import exp

def clamp(x,a=0,b=1):return max(a,min(b,x))

def motive(age,score,future,starter,salary,value):
    if age<=22 and score>=starter-6 and future>=max(82,starter+3) and salary<=max(100000,value*.08):return 'prospect'
    if 23<=age<=30 and score>=max(85,starter+2):return 'star'
    return None

def approach_probability(utility,loyalty,ambition):
    return clamp(1/(1+exp(-(utility-12-18*loyalty+10*ambition)/12)),.02,.95)

def request_bonus(utility,loyalty):return 30 if utility>=35 and loyalty<.5 else 20
