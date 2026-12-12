"""Provisional tuning values; no player levels or generic XP."""
from engine import FIELDS
from math import isfinite

PARAMS = dict(match_base=2., training_base=12., team_base=5., threshold_base=45., threshold_scale=1.1, boost=1.5, tp_per_match=1)
ACTION_ATTRIBUTES = {
    'completed': {'kick':.45,'vision':.15,'decisions':.12,'touch':.10},
    'dribble_success': {'dribble':1.6,'step':.6,'agility':.4,'creativity':.3},
    'shots': {'shooting':1.,'composure':.4},
    'tackle_success': {'tackle':1.5,'decisions':.5,'strength':.3},
    'interceptions': {'decisions':.8,'concentration':.8},
    'key_pass': {'vision':.9,'creativity':.5},
    'ball_actions': {'stamina':.12,'recovery':.08},
    'ground_wins': {'strength':.3,'agility':.2},
    'corner_targets': {'heading':.5,'jump':.3},
}

def threshold(value):
    return PARAMS['threshold_base'] + PARAMS['threshold_scale']*value

def match_awards(stats):
    awards=dict.fromkeys(FIELDS,0.)
    minutes=stats.get('minutes',0)
    for key in ('concentration','decisions','stamina','recovery'):
        awards[key]+=PARAMS['match_base']*minutes/90
    for stat,weights in ACTION_ATTRIBUTES.items():
        for key,weight in weights.items():awards[key]+=stats.get(stat,0)*weight
    return awards

def apply_awards(attributes, axp, awards, multiplier=1.):
    if any(k not in FIELDS or not isfinite(v) or v<0 for k,v in awards.items()):raise ValueError('AXP 오류')
    gains={}
    for key,value in awards.items():
        if attributes[key]>=100:axp[key]=0.;continue
        axp[key]+=value*multiplier
        while attributes[key]<100 and axp[key]>=threshold(attributes[key]):
            axp[key]-=threshold(attributes[key]);attributes[key]+=1;gains[key]=gains.get(key,0)+1
        if attributes[key]>=100:axp[key]=0.
    return gains
