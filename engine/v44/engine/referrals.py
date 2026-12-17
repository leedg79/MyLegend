"""Stable contact graph; only accepted meetings create protagonist relationships."""
from datetime import timedelta
from functools import lru_cache
import npc_catalogue as npc
import random

# purpose: eligible group, occupation keywords, minimum fame, first-team requirement
PURPOSES = {
    'sponsor': ('BIZ', (), 30, True),
    'broadcast': ('MED', ('방송','아나운서','진행'), 35, True),
    'trainer': ('DOC', ('트레이닝','체력관리','운동생리'), 0, False),
    'doctor': ('DOC', ('의학','정형외과'), 0, False),
    'lawyer': ('LAW', ('법','계약'), 0, False),
    'nutrition': ('DOC', ('영양',), 0, False),
    'finance': ('LAW', ('자산','투자','금융','회계'), 0, False),
    'social': (None, (), 0, False),
}

def network():
    return _network(npc.signature())

@lru_cache(maxsize=2)
def _network(signature):
    from social import catalogue
    people = catalogue()
    graph = {i: set() for i in people}
    for i, p in people.items():
        if p['group']=='FAM': continue
        rng = random.Random('network43:'+i)
        candidates = [j for j,q in people.items() if j!=i and q['group']!='FAM' and (q['country']==p['country'] or q['group']==p['group'])]
        rng.shuffle(candidates)
        for j in candidates[:4]:
            graph[i].add(j); graph[j].add(i)
        if p['group']=='AGT':
            for group, words, _, _ in PURPOSES.values():
                if not group: continue
                pool=[j for j,q in people.items() if q['group']==group and (not words or any(w in q.get('job','') for w in words))]
                pool.sort(key=lambda j: (people[j]['country']!=p['country'],j))
                for j in pool[:2]: graph[i].add(j); graph[j].add(i)
    return {i:frozenset(v) for i,v in graph.items()}

def candidates(state, introducer, purpose='social'):
    from social import FAMOUS, catalogue, age_on
    if purpose not in PURPOSES: raise ValueError('소개 목적 오류')
    relation=state.relationships.get(introducer,{})
    agent=state.contracts.get('agent')==introducer and bool(relation)
    if not relation.get('active') or (not agent and (relation.get('intimacy',0)<35 or relation.get('trust',0)<30)): return []
    if purpose!='social' and not agent: return []
    group, words, fame, first = PURPOSES[purpose]
    if state.fame<fame or first and not state.first_team or state.hours_used>=6: return []
    if state.cooldowns.get('referrer:'+introducer,'')>state.day: return []
    people=catalogue(); loc=state.location or state.country
    contacts=network().get(introducer,())
    if introducer in state.club_people:
        contacts=[i for i,p in people.items() if p['country']==state.club_people[introducer]['country']]
    result=[]
    for i in contacts:
        p=npc.current_profile(people[i],state.date); g=p['group']
        if (i in state.relationships and not state.relationships[i].get('residence_blocked')) or not npc.available(p,state) or g=='FAM' or group and g!=group: continue
        if words and (p['age'] is None or p['age']<18 or not npc.matches_job(p,{'trainer':'coach','doctor':'injury','lawyer':'legal'}.get(purpose,purpose))): continue
        if g in FAMOUS and (not state.first_team or state.fame<max(10,p['fame']-25)): continue
        if g in {'CIV','FRD'} and abs(age_on(p['birth'],state.date)-state.age)>6: continue
        if state.cooldowns.get('referral:'+i,'')>state.day: continue
        if p.get('residence')!=loc: continue
        result.append(i)
    return sorted(result,key=lambda i:npc.rank_key(npc.current_profile(people[i],state.date),loc))

def offer(state, introducer, purpose='social'):
    if state.referral_offers: return []
    choices=candidates(state,introducer,purpose)[:3]
    if choices:
        state.referral_offers={i:{'introducer':introducer,'purpose':purpose,'day':state.day} for i in choices}
    return choices

def respond(state, ident, decision='accept'):
    item=state.referral_offers.get(ident)
    if not item or decision not in {'accept','decline','hold'}: raise ValueError('소개 선택 오류')
    if decision=='hold': return False
    source,purpose=item['introducer'],item['purpose']
    if decision=='accept' and ident not in candidates(state,source,purpose): raise ValueError('소개 조건 미충족')
    state.referral_offers.clear()
    state.cooldowns['referrer:'+source]=(state.date+timedelta(days=14)).isoformat()
    state.cooldowns['referral:'+ident]=(state.date+timedelta(days=30)).isoformat()
    if decision=='decline': return False
    state.register(ident,'chance' if purpose=='social' else 'passive')
    state.relationships[ident].update(introduced_by=source, introduction_purpose=purpose)
    state.interact(ident,'talk')
    state.log.append(dict(day=state.day,activity='referral',person=ident,introducer=source,purpose=purpose))
    return True

def weekly_offer(state):
    if state.referral_offers: return []
    agent=state.contracts.get('agent'); rng=state.rng()
    if agent and rng.random()<.35:
        purposes=list(PURPOSES); rng.shuffle(purposes)
        for purpose in purposes:
            result=offer(state,agent,purpose)
            if result: return result
    if rng.random()<.15:
        sources=sorted(state.relationships); rng.shuffle(sources)
        for source in sources:
            result=offer(state,source)
            if result: return result
    return []
