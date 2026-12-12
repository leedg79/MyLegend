"""Scoped tactical workload and transition parameters."""
from math import exp
P={'press_decay':.72,'press_floor':.38,'press_work':.56,'gegen_forward':.55,'gegen_tempo':.93,'exposure':.18,'counter_settled':.25,'counter_window':10,'counter_block':.68}
def gegen(a):return a.counterpress>=.8 and a.press>=.85 and a.formation in ('433','4231')
def counter442(a):return a.formation=='442' and a.buildup=='vertical' and a.length=='long' and a.mentality<0
def readiness(a,t):return max(P['press_floor'],1-P['press_decay']*t/5400) if gegen(a) else 1.
def effective_press(a,t):return a.press*readiness(a,t)

# V46: scope these modifiers by instructions, not by a fixed formation.
def counter_style(a):
    return a.buildup=='vertical' and a.length=='long' and a.mentality<0

def compact_defense(a):
    return a.mentality<=-.60 and a.width<=-.30 and a.press<=.40
