"""Protagonist-only bond-event SP ledger. Effect strength is metadata until gameplay hooks are approved."""
from random import Random
from hashlib import sha256
COSTS=(10,5,10,15,20)
STRENGTH=(0,.40,.60,.75,.90,1.)
# Provisional catalogue, not a recovered list. No match-engine effects applied.
CATALOGUE={'focus':'집중 루틴','calm':'침착한 마무리','vision':'경기 읽기','teamwork':'팀워크','resilience':'회복 탄력성','leadership':'리더십','touch':'볼 컨트롤','movement':'오프더볼','discipline':'자기관리','confidence':'자신감','creativity':'창의적 사고','adaptation':'적응력'}

def state(d):
    return d.setdefault('skill_progress',dict(sp=0,earned=0,spent=0,levels={},unlocked=[],pending=None,last_week=0,cooldowns={},history=[]))

def weekly(d,week,contacts,seed=41):
    s=state(d)
    if week<=s['last_week']:return
    s['last_week']=week
    s['pending']=None # event expires at next weekly advance
    pool=sorted(k for k,v in contacts.items() if v.get('active') and v.get('intimacy',0)>=25 and week>=s['cooldowns'].get(k,0))
    rng=Random(int.from_bytes(sha256(f'{seed}:{week}:bond'.encode()).digest()[:8],'big'))
    if not pool or rng.random()>=12/52:return
    person=rng.choice(pool); reward=rng.choices([3,5,8],[.3,.5,.2])[0]
    locked=[k for k in CATALOGUE if k not in s['unlocked']]
    skill=rng.choice(locked) if locked else None
    s['pending']=dict(id=f'bond-{week}',person=person,reward=reward,skill=skill,week=week)
    s['cooldowns'][person]=week+8

def resolve(d,event_id,accept):
    s=state(d); e=s['pending']
    if not e or e['id']!=event_id:raise ValueError('유효한 인연 이벤트 없음')
    s['pending']=None
    if accept:
        s['sp']+=e['reward'];s['earned']+=e['reward']
        if e['skill'] and e['skill'] not in s['unlocked']:s['unlocked'].append(e['skill'])
    s['history'].append(dict(e,accepted=bool(accept)))

def upgrade(d,key):
    s=state(d)
    if key not in s['unlocked']:raise ValueError('스킬 미해금')
    level=s['levels'].get(key,0)
    if level>=5:raise ValueError('최대 단계')
    cost=COSTS[level]
    if s['sp']<cost:raise ValueError('SP 부족')
    s['sp']-=cost;s['spent']+=cost;s['levels'][key]=level+1

def public(d):
    s=state(d)
    return dict(sp=s['sp'],earned=s['earned'],spent=s['spent'],pending=s['pending'],skills=[dict(id=k,name=v,level=s['levels'].get(k,0),unlocked=k in s['unlocked'],cost=COSTS[s['levels'].get(k,0)] if s['levels'].get(k,0)<5 else None,strength=STRENGTH[s['levels'].get(k,0)]) for k,v in CATALOGUE.items()])
