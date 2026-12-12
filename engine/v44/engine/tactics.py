"""Tactical inputs and opportunity modifiers; no stat quotas or result bonuses."""
from dataclasses import dataclass, replace
@dataclass(frozen=True)
class Tactic:
    formation:str='433'
    mentality:float=0 # -1 defensive, +1 attacking
    buildup:str='balanced' # circulate, balanced, vertical
    length:str='mixed' # short, mixed, long
    width:float=0 # -1 narrow, +1 wide
    press:float=.5
    tempo:float=1
    counterpress:float=0
    roles:tuple=('default','default','default') # left, central, right (slots 8,9,10)
    midfield_roles:tuple=('default','default') # left and right midfield creator roles

# Stable player slots, including three attack slots even in two-striker shapes.
# Each shape is (display position, opportunity group, lane). Lane: 0 left, 1 center, 2 right.
SHAPES={
'433': [('GK','GK',1),('LB','FB',0),('LCB','CB',0),('RCB','CB',2),('RB','FB',2),('DM','DM',1),('LCM','CM',0),('RCM','CM',2),('LW','WG',0),('ST','ST',1),('RW','WG',2)],
'4231':[('GK','GK',1),('LB','FB',0),('LCB','CB',0),('RCB','CB',2),('RB','FB',2),('LDM','DM',0),('RDM','DM',2),('AM','AM',1),('LW','WG',0),('ST','ST',1),('RW','WG',2)],
'442':[('GK','GK',1),('LB','FB',0),('LCB','CB',0),('RCB','CB',2),('RB','FB',2),('LCM','CM',0),('RCM','CM',2),('RST','ST',2),('LM','WM',0),('LST','ST',0),('RM','WM',2)],
'352':[('GK','GK',1),('LCB','CB',0),('CB','CB',1),('RCB','CB',2),('RWB','WB',2),('DM','DM',1),('LCM','CM',0),('RCM','CM',2),('LWB','WB',0),('LST','ST',0),('RST','ST',2)],
'541':[('GK','GK',1),('LWB','WB',0),('LCB','CB',0),('CB','CB',1),('RWB','WB',2),('RCB','CB',2),('LCM','CM',0),('RCM','CM',2),('LM','WM',0),('ST','ST',1),('RM','WM',2)],
'4141':[('GK','GK',1),('LB','FB',0),('LCB','CB',0),('RCB','CB',2),('RB','FB',2),('DM','DM',1),('LCM','CM',0),('RCM','CM',2),('LM','WM',0),('ST','ST',1),('RM','WM',2)]}
BASE_GROUP={'AM':'CM','WM':'WG','WB':'FB'}
# Role modifiers: reception weights per zone, run, shot, cross, defensive opportunity, central tendency.
ROLES={'default':((1,1,1,1),1,1,1,1,0),
'inside_forward':((.8,.95,1.15,1.35),1.25,1.55,.55,.95,.65),
'deep_lying_striker':((1,1.7,1.35,.72),.9,.75,.65,1.15,0),
'winger':((1,1.1,1.15,.8),1.35,.75,1.8,1,-.7),
'poacher':((.45,.55,.95,1.55),.75,1.65,.35,.7,0),
'wide_playmaker':((1.1,1.5,1.3,.75),.75,.65,.85,1.05,.35)}
PROFILES={
'neutral':Tactic(),
'possession':Tactic(mentality=.25,buildup='circulate',length='short',width=.45,press=.65,tempo=.9,roles=('winger','deep_lying_striker','inside_forward')),
'gegenpress':Tactic(mentality=.65,buildup='vertical',length='short',width=.2,press=.95,tempo=1.2,counterpress=.9,roles=('inside_forward','deep_lying_striker','winger')),
'counter':Tactic(mentality=-.2,buildup='vertical',length='long',width=.5,press=.35,tempo=1.1,roles=('winger','poacher','wide_playmaker')),
'defensive':Tactic(mentality=-.85,buildup='balanced',length='mixed',width=-.55,press=.25,tempo=.8,roles=('default','poacher','default'))}

def cases():
    out={}
    for name,forms in {'neutral':['433','4231'],'possession':['433','4231'],'gegenpress':['433','4231'],'counter':['442','352'],'defensive':['541','4141']}.items():
        for f in forms:out[name+'_'+f]=replace(PROFILES[name],formation=f,roles=PROFILES[name].roles if f not in ('442','352') else ('default','default','default'))
    b=PROFILES['neutral']
    for field,vals in {'mentality':[-.8,.8],'buildup':['circulate','vertical'],'length':['short','long'],'width':[-.8,.8],'press':[.2,.9],'tempo':[.8,1.2],'counterpress':[.9]}.items():
        for v in vals:out[f'{field}_{v}']=replace(b,**{field:v})
    out['roles_IF_DLF_W']=replace(b,roles=('inside_forward','deep_lying_striker','winger'))
    out['roles_W_P_WPM']=replace(b,roles=('winger','poacher','wide_playmaker'))
    return out


CREATOR_ROLES = frozenset(('mezzala', 'playmaker', 'advanced_playmaker', 'deep_lying_playmaker'))

def opposite_wing_boost(tactic, slot):
    """Only an explicitly assigned opposite-side midfield creator supports a wide attacker."""
    shape = SHAPES[tactic.formation]
    _, group, lane = shape[slot]
    if group not in ('WG', 'WM') or lane not in (0, 2):
        return False
    other = 2 - lane
    role = tactic.midfield_roles[other // 2]
    return role in CREATOR_ROLES and any(g in ('CM', 'DM') and l == other for _, g, l in shape)

def striker_covered(attacking, defending, slot):
    """Back-four vs one ST; three centre-backs (including back-five) vs two ST."""
    own, opp = SHAPES[attacking.formation], SHAPES[defending.formation]
    if own[slot][1] != 'ST':
        return False
    strikers = sum(g == 'ST' for _, g, _ in own)
    cbs = sum(g == 'CB' for _, g, _ in opp)
    fbs = sum(g == 'FB' for _, g, _ in opp)
    return (strikers == 1 and cbs == 2 and fbs == 2) or (strikers == 2 and cbs == 3)
