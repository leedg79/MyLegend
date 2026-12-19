"""Run after extracting engine.zip + overlaying DEV app/engine Python modules.
Set PYTHONPATH to runtime engine root. No world DB or user save needed for these unit cases.
"""
import importlib
from types import SimpleNamespace
import social_progress as progress
import social_world as sw

class S:
    injured=False
    relationships={'coach':{'active':True,'status':'친구','trust':50,'respect':50,'intimacy':50,'conflict':0}}
    languages={}

s=S();c=SimpleNamespace(social_club_id='A',training_points=0,attributes={})
observed=[]
old_record=sw.record
sw.record=lambda w,s,i,kind,text:observed.append((kind,text))

def goal():
    return dict(id='test',kind='professional_goal',person='coach',club_at_accept='A',metric='sessions',target=24,progress=0,status='active',deadline=4,last_credit_week=0,injury_weeks=0,reward_tp=100,reward_trust=3,reward_respect=2,fail_trust=-1,title='test')
try:
    d={};m=goal();progress.progress_goal(d,c,s,m,1,12);progress.progress_goal(d,c,s,m,1,12);assert m['progress']==12
    progress.progress_goal(d,c,s,m,2,12);assert m['status']=='complete' and c.training_points==100
    progress.progress_goal(d,c,s,m,3,12);assert c.training_points==100
    m=goal();trust=s.relationships['coach']['trust'];progress.progress_goal(d,c,s,m,4,0);assert m['status']=='failed' and s.relationships['coach']['trust']==trust-1
    progress.progress_goal(d,c,s,m,5,0);assert s.relationships['coach']['trust']==trust-1
    s.injured=True;m=goal();trust=s.relationships['coach']['trust'];progress.progress_goal(d,c,s,m,4,0);assert m['status']=='excused' and s.relationships['coach']['trust']==trust
    s.injured=False;c.social_club_id='B';m=goal();progress.progress_goal(d,c,s,m,1,10);assert m['status']=='excused'
    # Opposing a view politely must not reduce trust.
    p={'values':{'성취':90,'자율':10}};r={};assert progress.evaluate(p,r,stance='achievement')['intimacy']>progress.evaluate(p,r,stance='autonomy')['intimacy'];assert 'trust' not in progress.evaluate(p,r,stance='autonomy')
    w={'people':{'coach':{'events':[dict(id=str(i),kind='call',text='fixture',day='2020-01-01') for i in range(1000)]}},'appointments':[],'inbox':[],'missions':[]}
    progress.compact(w,4);assert len(w['people']['coach']['events'])==48 and w['people']['coach']['event_count']==1000
    print('PASS: success, failure, injury and transfer exemptions, idempotence, opinion vs trust, bounded memories')
finally:sw.record=old_record
