"""Adult, non-explicit relationship states and optional personality calibration.

The existing eligibility remains the baseline. DEV trial influence: ±12 percentage points.
"""
from social import romance_allowed

EXCLUSIVE = frozenset(('연인','동거','약혼','배우자'))
ROMANTIC = EXCLUSIVE | {'썸','파트너'}
ACTIONS = {'interest':'썸','partner':'파트너','confess':'연인','cohabit':'동거',
           'propose':'약혼','marry':'배우자','breakup':'지인'}
# DEV trial coefficient; tune after user play tests.
INFLUENCE = 12


def has_exclusive(s, ident):
    return any(i != ident and r.get('status') in EXCLUSIVE for i,r in s.relationships.items())


def options(s,p,r):
    status = r['status']
    out = []
    if romance_allowed(s,p) and not s.story_restricted:
        a,t,g = (r.get(k,0) for k in ('intimacy','trust','conflict'))
        if status in ('친구','썸','파트너') and not has_exclusive(s,p['id']) and a>=65 and t>=45 and g<35 and abs(s.age-p['age'])<=3:
            if status=='친구': out.append('interest')
            if status!='파트너': out.append('partner')
            if not has_exclusive(s,p['id']): out.append('confess')
        if status=='연인' and a>=80 and t>=75 and g<25: out.append('cohabit')
        if status in ('연인','동거') and a>=90 and t>=85 and g<20: out.append('propose')
        if status=='약혼' and a>=90 and t>=85 and g<20: out.append('marry')
    if status in ROMANTIC:
        out.append('breakup')
    return out


def tendency(p,key):
    return (p.get('adult_personality_fixed') or {}).get(key)


def centered(p,key):
    v = tendency(p,key)
    return (max(0,min(100,v))-50)/50 if isinstance(v,(int,float)) else 0


def strength():
    return 0 if INFLUENCE is None else max(0,min(100,INFLUENCE))/100


def chance(p,action,base):
    keys = {'interest':('adult_openness',), 'partner':('adult_openness','exclusivity'),
            'confess':('initiative',), 'cohabit':('independence',),
            'propose':('marriage','family'), 'marry':('marriage','family')}.get(action,())
    delta = sum(centered(p,k)*(-1 if k in ('independence','exclusivity') else 1) for k in keys)/max(1,len(keys))
    return max(.05,min(.97,base+strength()*delta))


def affection(p,delta):
    return delta*(1+strength()*centered(p,'affection')) if delta>0 else delta


def contact_weight(p):
    return 1+strength()*centered(p,'initiative')


def absence_factor(p):
    return 1-strength()*centered(p,'independence')


def jealousy(p):
    return strength()*max(0,(centered(p,'exclusivity')+centered(p,'jealousy'))/2)


def transition(r,mem,action):
    if action not in ACTIONS:
        return
    r['status']=ACTIONS[action]
    if action=='cohabit': mem['cohabiting']=True
    if action=='breakup':
        mem.pop('cohabiting',None);r['romance_interest']=0
    elif action in ('interest','partner','confess'):
        r['romance_interest']=max(r.get('romance_interest',0),15 if action=='interest' else 30)
