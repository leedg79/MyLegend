"""Weekly, persisted chance visits. Existing discovery and appointments remain separate."""
from random import Random
from social import EVENTS
from npc_catalogue import available
from economy import spend
import social_world as sw

PLACES={'cafe':'카페','shopping':'쇼핑','hobby':'취미 활동','spectator':'경기 관람','club_event':'구단 행사'}
HOBBIES={'shopping':{'패션','쇼핑'},'hobby':{'독서','미술','음악','게임','운동','사진','영화','취미'},'spectator':{'축구','스포츠','운동'},'club_event':{'축구'}}
GROUPS={'shopping':{'MOD','ACT','CIV','FRD'},'hobby':{'CIV','FRD','SPM','SPF','WFC','PLY'},'spectator':{'PLY','WFC','SPM','SPF','MED','CLUB'},'club_event':{'PLY','WFC','CLUB','AGT'}}
def pending(d,c):
    e=d.get('life_encounter')
    return e if e and e.get('week')==c.week and e.get('status')=='pending' else None
def local(s,p,ident):
    if ident in s.club_people:return True
    return bool(s.location and p.get('residence')==s.location)
def locations(s,p,ident):
    if p.get('group')=='FAM' or p.get('age') is None or p['age']<0 or not available(p,s) or not local(s,p,ident):return []
    return ['cafe']+[k for k in GROUPS if p.get('group') in GROUPS[k] or set(p.get('hobbies') or [])&HOBBIES[k]]
def assignments(d,c,s):
    booked={a['person'] for a in sw.state(d)['appointments'] if a['week']==c.week and a['status']=='booked'}
    recent=d.get('life_encounter_history',{})
    result={}
    for i,r in sorted(s.relationships.items()):
        if not r.get('active') or i in booked or c.week-recent.get(i,-999)<2:continue
        try:p=s.profile(i)
        except KeyError:continue
        places=locations(s,p,i)
        if not places:continue
        rng=Random(f'{s.seed}:{c.week}:{s.location}:{i}:visit')
        if rng.random()<.35:result[i]=rng.choice(places)
    return result
def visitors(d,c,s):
    result={k:[] for k in PLACES}
    for i,k in assignments(d,c,s).items():
        if d.get('life_visits',{}).get(k)!=c.week:
            result[k].append(dict(id=i,name=s.profile(i)['name']))
    return result

def visit(d,c,s,activity,available_hours,person=None):
    if activity not in PLACES:raise ValueError('방문 가능한 장소가 아닙니다')
    if pending(d,c):raise ValueError('진행 중인 우연한 만남을 먼저 마쳐 주세요')
    visits=d.setdefault('life_visits',{})
    if visits.get(activity)==c.week:raise ValueError('이번 주 이미 방문했습니다')
    hours,cost=EVENTS[activity][5],EVENTS[activity][4]
    if available_hours<hours or s.cash<cost:raise ValueError('시간 또는 비용 부족')
    choices=[x['id'] for x in visitors(d,c,s)[activity]]
    if person is not None and person not in choices:raise ValueError('현재 이 장소에 없는 인물입니다')
    spend(s,'life_visit:'+activity,cost);s.hours_used+=hours;visits[activity]=c.week
    if not choices:
        d.pop('life_encounter',None);return
    i=person or choices[0];p=s.profile(i)
    history=d.setdefault('life_encounter_history',{})
    history[i]=c.week
    d['life_encounter_history']={i:w for i,w in history.items() if c.week-w<8}
    d['life_encounter']=dict(id=f'encounter-{c.week}-{activity}',person=i,name=p['name'],place=PLACES[activity],activity=activity,week=c.week,status='pending')
def finish(d,c,s,b):
    e=pending(d,c)
    if not e or e['id']!=b.get('id'):raise ValueError('유효한 만남이 아닙니다')
    if b.get('decision')=='skip':e['status']='skipped';return
    if b.get('decision')!='talk':raise ValueError('선택 오류')
    r,m=sw.person(sw.state(d),s,e['person'])
    if not local(s,s.profile(e['person']),e['person']):raise ValueError('현재 만날 수 없는 인물입니다')
    text,extra=sw.choose_dialogue(s,e['person'],m,r,b,c.week,True,channel='meeting',meeting_topic=e['activity'],appointment=e['id'])
    sw.record(sw.state(d),s,e['person'],'encounter',text,mode='offline',topic=e['activity'],**extra)
    e['status']='complete'
