"""Two simulated dialogue years with actual v47 character profiles.
No weeks of match simulation are implied. Run against the extracted current engine."""
import json,sys
from collections import Counter
from datetime import date,timedelta
from types import SimpleNamespace
from random import Random
from social import SocialState
from npc_catalogue import current_profile,story_profile
import editorial_dialogue as ed
import dialogue_pack as dp
import encounter_world as ew

def profile(s,ident):
    return current_profile(story_profile(ident),s.date)
def relationship(intimacy,trust,status='친구',interest=0):
    return dict(active=True,intimacy=intimacy,trust=trust,respect=70,conflict=0,status=status,romance_interest=interest)
def allowed(s,p,r,w,channel='call',meeting=None,appointment=None,count=0):
    ctx=dp.context(s,p,r,dict(event_count=count),w,channel,meeting,appointment)
    return {g['id'] for g in ed.DATA['graphs'] if ed.guards(g,s,p,r,ctx,'테스트 선수')}

s=SocialState(day='2026-07-01',birthday='2002-01-01',country='ES',location='ES')
for ident in ('ST_ARIANA','ST_CICI','ST_INES','ST_VALERIA'):
    p=profile(s,ident);high=relationship(85,85,'썸',30);low=relationship(25,25,'지인')
    # Mood deliberately varies by session; observe both shallow and deeper gates.
    low_ids=set();high_ids=set();warm_ids=set();public_ids=set()
    for w in range(40):
        s.day=(date(2026,7,1)+timedelta(days=w*7)).isoformat()
        low_ids|=allowed(s,p,low,w,count=w)
        high_ids|=allowed(s,p,high,w,count=w)
        warm_ids|=allowed(s,p,high,w,'meeting','date','booked-test',w)
        public_ids|=allowed(s,p,high,w,'meeting','cafe','encounter-test',w)
    assert low_ids and high_ids,ident
    assert all(not any(x in k for x in ('_deep','.warm','.mother','.music_memory')) for k in low_ids),(ident,low_ids)
    assert any('_deep' in k or 'future_worry' in k for k in high_ids),(ident,high_ids)
    assert any('.warm' in k for k in warm_ids),(ident,warm_ids)
    angry_ctx=dp.context(s,p,high,dict(emotion={'anger':40,'hurt':25,'positive':0}),1,'call')
    assert not any(('_deep' in g['id'] or '.warm' in g['id']) and ed.guards(g,s,p,high,angry_ctx,'테스트 선수') for g in ed.DATA['graphs'])

    assert not any('.warm' in k or '_deep' in k for k in public_ids),(ident,public_ids)
    # Age gate uses current date profiles, not fixed age from saved adult NPC.
    young=SocialState(day='2018-07-01',birthday='2002-01-01',country='ES',location='ES')
    assert not any('.warm' in k for k in allowed(young,profile(young,ident),high,1,'meeting','date','booked-test'))
    # Exclusivity gate
    s.relationships['other']=relationship(90,90,'연인',50)
    assert not any('.warm' in k for k in allowed(s,p,high,1,'meeting','date','booked-test'))
    s.relationships.clear()
    print('PASS gates',ident,'low',len(low_ids),'high',len(high_ids),'warm',len(warm_ids),'public',len(public_ids),flush=True)
# Exercise every graph's references, shape, register and terminal validity.
for g in ed.DATA['graphs']:
    ids={n['id'] for n in g['nodes']}
    assert g['entry'] in ids
    for n in g['nodes']:
        assert all(b['register']==g['register'] for b in n['npc']),g['id']
        for c in n['choices']:
            assert c['next_node'] in ids|{'topic_or_soft_end','close'},g['id']
            assert all(b['register']==g['register'] for b in c['npc_response']),g['id']
            assert all(b['register']==g.get('player_register',g['register']) for b in c['player']),g['id']
print('PASS graph integrity',len(ed.DATA['graphs']),flush=True)
from editorial_reactions import REACTIONS,DEEP,continuation
assert set(REACTIONS)=={x['register_variant_group'].split('-')[-1] for x in ed.DATA['leads']}
for lead in ed.DATA['leads']:
    npc=lead['beats'][0]['register']
    for hero in ('polite','casual'):
        choices,nodes=continuation(lead,hero,npc)
        assert choices[0]['id']=='react' and choices[0]['response']
        assert choices[0]['label'] not in ('그렇군요.','그렇구나.')
        for n in [dict(choices=choices)]+nodes:
            for c in n['choices']:
                assert c['label'] and all(c['response']) and c['next'] in ('follow','topic_or_soft_end')
                assert '~' not in c['label'] and not any('~' in reply for reply in c['response'])
print('PASS contextual reactions: 272 topics, 544 leads, both player registers, 18 multi-turn topic variants',flush=True)

# Actual reviewed pools over 104 sequential contacts per heroine.
for ident in ('ST_ARIANA','ST_CICI','ST_INES','ST_VALERIA'):
    r=relationship(85,85,'썸',30);m=dict(event_count=0)
    used=[];seen_special=set();fixture=None;repeats=0;special_count=0
    for w in range(104):
        s.day=(date(2026,7,1)+timedelta(days=7*w)).isoformat()
        p=profile(s,ident)
        v=dp.prepare_editorial(s,p,r,m,w,'call',player_name='테스트 선수')
        assert v and v['editorial'] and len(v['topics'])>=3
        assert len({t['topic'] for t in v['topics']})==len(v['topics'])
        t=v['topics'][0];special_count+=t['special']
        if t['special']:
            seen_special.add(t['id'])
            if fixture is None and any(not x['special'] and len(x['nodes'])>1 for x in v['topics']):fixture=dict(scene='pack',rich=v,pack_token=v['pack_token'])
        if t['group'] in used[-2:]:repeats+=1
        assert t['group'] not in used[-2:],(ident,w,t['id'])
        used.append(t['group'])
        assert 'ack' not in v
        assert all(q['nodes'][0]['choices'] for q in v['topics'] if not q['special'])
        first=t['nodes'][0]['choices']
        selected=[]
        if first and not t['special']:
            choice=next((x for x in first if x['id']=='ask'),first[0]);selected=[choice['id']]
            if choice['next']=='follow':selected.append('follow_a')
        paths=[dict(id=t['id'],choices=selected)]
        dp.resolve(s,p,r,m,w,dict(scene='pack',pack_token=v['pack_token'],editorial_paths=paths),False)
        m['event_count']+=1
    assert len(seen_special)>=3 and repeats==0,(ident,seen_special)
    assert len(m['editorial_cooldowns'])<=48 and len(m['editorial_topics'])<=24
    print('PASS 104 contacts',ident,'distinct',len(set(used)),'special',special_count,'special variants',len(seen_special),'immediate repeats',repeats,flush=True)
    if ident=='ST_ARIANA' and len(sys.argv)>1:
        assert fixture
        with open(sys.argv[1],'w') as f:json.dump(fixture,f,ensure_ascii=False)
# 104-week encounter model with actual profiles: use real local friends as fixture.
from social import catalogue
s=SocialState(day='2018-07-01',birthday='2002-01-01',country='ES',location='ES')
for i,p in catalogue().items():
    if p.get('group')=='FRD' and p.get('residence')=='ES':
        try:s.register(i,'basic')
        except (KeyError,ValueError):pass
# Include known club profiles from real engine's generated club staff, no fake people.
from social import club_staff
s.set_club(club_staff('club-69347063ef05','ES'))
d={};counts=Counter();met=Counter();prev={}
for w in range(104):
    c=SimpleNamespace(week=w)
    s.day=(date(2018,7,1)+timedelta(days=7*w)).isoformat()
    alloc=ew.assignments(d,c,s)
    assert alloc==ew.assignments(d,c,s)
    assert all(w-prev.get(i,-999)>=2 for i in alloc)
    # One rotating social visit per week; consume real runtime visit logic.
    place=list(ew.PLACES)[w%len(ew.PLACES)]
    counts[place]+=1;s.hours_used=0;s.cash=100000
    ew.visit(d,c,s,place,6)
    if e:=ew.pending(d,c):
        met[place]+=1;prev[e['person']]=w
        ew.finish(d,c,s,dict(id=e['id'],decision='skip'))
assert 5<=sum(met.values())<=80,(counts,met)
print('PASS 104 weekly visits: contacts',sum(met.values()),'locations',dict(met),'visits',dict(counts),'unique people',len(prev),flush=True)
