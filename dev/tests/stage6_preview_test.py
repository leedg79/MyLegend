"""Run with engine.zip unpacked and DEV app/engine overlays on PYTHONPATH.
No world DB required; deterministic fixture tests, not a complete career playtest."""
import json
from dataclasses import asdict
from types import SimpleNamespace
from social import SocialState
from economy import state
import life_world as life
import encounter_world as ew
import dialogue_pack as dp
import editorial_dialogue as ed
import social_world as sw

class Career:
    week=8
    name='테스트 선수'
    def __init__(self,s):self.s=s
    def social_state(self):return self.s
    def update_social(self,s):self.s=s

s=SocialState(country='ES',location='ES',birthday='2000-01-01',day='2021-07-01',cash=1000)
c=Career(s);d={}
def action(k,**b):life.act(d,c,k,b)
action('life_invest',kind='bank',amount=400)
action('life_invest',kind='bank',amount=150.25)
assert s.cash==449.75
# Simulate already accrued interest, then partial withdrawal.
e=state(s);e.investments['bank']['value']+=20;from economy import save;save(s,e)
action('life_withdraw',kind='bank',amount=100.25)
assert s.cash==550 and abs(state(s).investments['bank']['value']-470)<1e-8
assert abs(state(s).investments['bank']['principal']-550.25*470/570.25)<1e-8
for bad in (0,-3,500,True,float('nan'),0.001):
    before=json.dumps(asdict(s),sort_keys=True)
    try:action('life_withdraw',kind='bank',amount=bad)
    except ValueError:pass
    else:raise AssertionError(bad)
    assert before==json.dumps(asdict(s),sort_keys=True)
s=SocialState(**json.loads(json.dumps(asdict(s))));c=Career(s)
action('life_withdraw',kind='bank')
assert s.cash==1020 and 'bank' not in state(s).investments
print('PASS bank: add, partial, interest/principal, reject invalid, JSON reload, full withdrawal')

# Deterministic candidate profiles as used by the actual SocialState.profile method.
for i in range(18):
    ident=f'CLUB:fixture:{i}'
    s.club_people[ident]=dict(id=ident,name=f'테스트 {i}',birth='1999-01-01',group='PLY',job='축구선수',residence='ES',hobbies=['축구','음악'],sex='M',wealth=0,mbti='ENFP')
    s.relationships[ident]=dict(active=True,intimacy=30,trust=30,respect=30,status='지인',conflict=0)
booked='CLUB:fixture:0';sw.state(d)['appointments'].append(dict(person=booked,week=c.week,status='booked',topic='cafe'))
assert booked not in ew.assignments(d,c,s)
assert ew.assignments(d,c,s)==ew.assignments(d,c,s)
# Find a deterministic week with an actual encounter.
for w in range(9,200):
    c.week=w;s.hours_used=0
    d.pop('life_encounter',None)
    s.cash=1000
    ew.visit(d,c,s,'cafe',6)
    if ew.pending(d,c):break
else:raise AssertionError('No visit result')
p=ew.pending(d,c);assert p['person'] in s.relationships and s.hours_used==1 and s.cash==990
r,m=sw.person(sw.state(d),s,p['person']);q=dp.prepare_editorial(s,s.profile(p['person']),r,m,c.week,'meeting','cafe',p['id'],c.name,True)
assert q['editorial'] and '여기서' in q['greeting']
topic=q['topics'][0]
try:ew.finish(d,c,s,dict(id=p['id'],decision='talk',scene='pack',pack_token=q['pack_token'],editorial_paths=[dict(id=topic['id'],choices=['wrong'])]))
except ValueError:pass
else:raise AssertionError('Invalid answer accepted')
assert ew.pending(d,c)
ew.finish(d,c,s,dict(id=p['id'],decision='talk',scene='pack',pack_token=q['pack_token'],editorial_paths=[dict(id=topic['id'],choices=[])]))
assert sw.state(d)['last']['kind']=='encounter' and ew.pending(d,c) is None and s.cash==990 and s.hours_used==1
try:ew.finish(d,c,s,dict(id=p['id'],decision='skip'))
except ValueError:pass
else:raise AssertionError('Duplicate encounter accepted')
try:ew.visit(d,c,s,'cafe',6)
except ValueError:pass
else:raise AssertionError('Repeated visit allowed')
print('PASS encounter: deterministic allocation, appointment exclusion, cost, dialogue commit, no duplicate')

p=dict(id='ST_ARIANA',age=21,group='WFC',job='축구선수',hobbies=['축구'],mbti='ENFP',sex='F',romance_enabled=False)
r=dict(intimacy=5,trust=5,respect=5,status='지인');m={}
assert ed.registers(s,p,r)[0]=='casual'
ctx=dp.context(s,p,r,m,c.week,'call')
valid=[g for g in ed.DATA['graphs'] if ed.guards(g,s,p,r,ctx,c.name)]
assert valid and all('npc_attraction_threshold_verified' not in g['requires'] for g in valid)
q=dp.prepare_editorial(s,p,r,m,c.week,'call',player_name=c.name)
assert q and q['editorial'] and q['greeting'].endswith('야?')
t=q['topics'][0]
try:dp.resolve(s,p,r,m,c.week,{'scene':'pack','pack_token':'wrong','editorial_paths':[]},False)
except ValueError:pass
else:raise AssertionError('Invalid token')
res=dp.resolve(s,p,r,m,c.week,{'scene':'pack','pack_token':q['pack_token'],'editorial_paths':[{'id':t['id'],'choices':[]}]},False)
assert res[2]['editorial_result'] and m['dialogue_used']
s.story_restricted=True
assert dp.prepare_editorial(s,p,r,m,c.week,'call',player_name=c.name) is None
print('PASS editorial: fixed Ariana register, strict guards, token, selected topic, story fallback')
