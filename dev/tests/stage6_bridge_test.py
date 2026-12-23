"""Real world DB integration smoke test. Use extracted engine and DEV overlays."""
import json
import web_bridge as w
from weekly import WeeklyCareer
def post(path,body):
    status,raw,kind=w.post(path,json.dumps(body,ensure_ascii=False));v=json.loads(raw)
    if status!=200:raise AssertionError((path,v))
    w.accept()
    return v.get('__patch',v)
def get(path):
    status,raw=w.get(path);v=json.loads(raw)
    assert status==200,(path,v)
    return v
def state():return get('state')
club=next(k for k,v in w.cm.clubs().items() if v['name']=='UD Las Palmas')
v=post('new',dict(name='플레이테스트 선수',nation='대한민국',pos1='LW',pos2='AM',club=club,birthday='2002-01-01',height=173,weight=60,foot_right=5,foot_left=3))
print('PASS new real world career',v['player']['name'],len(v['relationships']),flush=True)
# Same real club staff definitions, in a separate fixture where staff have been introduced.
from copy import deepcopy
from social import club_staff
import professional_dialogue as prof
import staff_world
fixture=deepcopy(w._state);fc=WeeklyCareer(**fixture['career']);fs=fc.social_state()
fs.set_club(club_staff(fc.social_club_id,fs.location or 'ES'));fc.update_social(fs)
for role,kind in [('manager','meeting'),('director','renewal'),('owner','renewal')]:
    i=next(i for i,m in staff_world.public(fixture,fc)['menus'].items() if m['role']==role)
    work=prof.preview(fixture,fc,'staff',i,kind)
    assert work['beats'] and any(x['id']=='execute' for x in work['choices']),(role,work)
print('PASS real club role fixture: manager/director/owner previews',flush=True)
cash=v['assets']['cash'];assert cash>=20,cash
post('life_invest',dict(kind='bank',amount=10))
post('life_invest',dict(kind='bank',amount=5))
v=post('life_withdraw',dict(kind='bank',amount=3))
assert v['assets']['cash']==round(cash-12,2) and v['assets']['investments']['bank']['value']==12
assert v['ui_v4']['capabilities']['partial_withdraw']
v=post('life_withdraw',dict(kind='bank'))
assert v['assets']['cash']==cash and 'bank' not in v['assets']['investments']
print('PASS real bridge: bank',flush=True)
i=next(r['id'] for r in v['relationships'] if r.get('group')!='FAM' and r.get('active',True))
p=get('dialogue/'+i+'?channel=call')
assert p['rich']['editorial']
t=p['rich']['topics'][0]
v=post('social_call',dict(id=i,scene='pack',pack_token=p['pack_token'],editorial_paths=[dict(id=t['id'],choices=[])]))
assert v['social_world']['last']['editorial_result']
print('PASS real bridge: editorial call',i,t['topic'],flush=True)
# Find a natural successful location in the real current weekly allocation, if any.
import encounter_world as ew
from random import Random
c=WeeklyCareer(**w._state['career']);social=c.social_state()
alloc=ew.assignments(w._state,c,social)
possible=[k for k in set(alloc.values()) if Random(f'{social.seed}:{c.week}:{k}:encounter').random()<.65]
place=sorted(possible)[0] if possible else 'cafe'
v=post('life_visit',dict(activity=place))
e=v['life_world']['encounter']
if e:
    p=get('dialogue/'+e['person']+'?channel=meeting&appointment='+e['id'])
    assert p['rich']['editorial']
    t=p['rich']['topics'][0]
    v=post('life_encounter',dict(id=e['id'],decision='talk',scene='pack',pack_token=p['pack_token'],editorial_paths=[dict(id=t['id'],choices=[])]))
    assert v['social_world']['last']['kind']=='encounter'
    print('PASS real bridge: chance encounter dialogue',e['name'],flush=True)
else:print('PASS real bridge: chance visit (no NPC in this deterministic roll)',flush=True)
raw=get('save')
assert raw['career']['name']=='플레이테스트 선수'
assert raw['life_visits'][place]==v['week']
print('PASS real bridge: save snapshot',flush=True)
status,raw,kind=w.import_save(json.dumps(raw,ensure_ascii=False));assert status==200,raw[:300]
w.accept();v=json.loads(raw)
assert v['assets']['cash']==state()['assets']['cash']
print('PASS real bridge: actual save load',flush=True)
