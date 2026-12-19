import sys
from pathlib import Path
sys.path.insert(0,str(Path(__file__).resolve().parents[1]/'app'/'engine'))
import unified_inbox as box
d={}
v=dict(week=1,date='2018-07-08',club='Example',relationships=[dict(id='npc',name='NPC')],social_world=dict(inbox=[dict(id='request',person='npc',kind='meet',topic='cafe',week=1)]),career_market={},life_world={})
a=box.project(d,v);assert a['pending']==1 and a['unread']==1
id=a['rows'][0]['id'];box.mark(d,id);a=box.project(d,v);assert a['pending']==1 and a['unread']==0
box.handled(d,'social_inbox',dict(id='request',decision='decline'))
v['social_world']['inbox']=[];a=box.project(d,v);assert a['rows'][0]['status']=='closed' and a['rows'][0]['resolution']=='거절'
for i in range(2,160):
    v['week']=i;v['last']=dict(week=i,sessions=5,minutes=0);box.project(d,v)
assert box.page(d,120)['total']>120 and len(box.page(d,120)['rows'])>0
print('PASS inbox read independent from action; decline; long archive pagination')
