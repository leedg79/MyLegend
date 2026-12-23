"""Protagonist social layer; dialogue and state are resolved locally."""
import os, json, random, urllib.request
from datetime import timedelta
import skill_progress as sp
import dialogue_engine as de
import adult_relationships as ar
from social import romance_allowed
from npc_catalogue import available
import social_progress as progress
import dialogue_pack as packs

TOPICS={'lunch':('점심 식사',2,25),'dinner':('저녁 식사',2,50),'cafe':('카페',1,10),'training':('개인 훈련',2,0),'advice':('커리어 상담',1,0),'therapy':('심리 상담',1,60),'contract':('계약 상담',1,0),'interview':('인터뷰',1,0),'finance':('자산 상담',1,0),'date':('데이트',2,40),'travel':('여행',6,200),'family':('가족 방문',2,20),'hobby':('취미 활동',2,20)}
GRID={'PLY':['training','hobby'],'FAM':['family'],'FRD':['hobby'],'CLUB':['advice','training'],'WFC':['training'],'AGT':['contract','advice'],'DOC':['therapy','training'],'LAW':['finance'],'BIZ':['finance'],'MED':['interview'],'SPM':['training'],'SPF':['training']}
CHAINS={'CLUB':('신뢰를 쌓는 훈련','training','훈련 20회','sessions',20,'teamwork'),'AGT':('커리어 계획','advice','경기 3회 출전','appearances',3,'confidence'),'DOC':('꾸준한 자기관리','training','훈련 20회','sessions',20,'discipline'),'WFC':('함께 성장하기','training','경기 3회 출전','appearances',3,'teamwork')}

def state(d):
    return d.setdefault('social_world',dict(people={},appointments=[],inbox=[],missions=[],chains={},last_week=0,serial=0,last=None,history=[]))
def uid(w):
    w['serial']+=1;return f"social-{w['serial']}"
def person(w,s,i):
    if not s.relationships.get(i,{}).get('active') or not available(s.profile(i),s):raise ValueError('연락 가능한 인물이 아닙니다')
    r=s.relationships[i];r.setdefault('respect',r.get('affinity',20));r.setdefault('conflict',0)
    return r,w['people'].setdefault(i,dict(events=[],text_week=-999,call_week=-999,special_week=-999,active=False))
def topics(p,r,s=None):
    romantic = r['status'] in ar.ROMANTIC and (s is None or romance_allowed(s,p))
    return list(dict.fromkeys(['lunch','dinner','cafe']+GRID.get(p['group'],['hobby'])+(['date','travel'] if romantic else [])))
def specials(s,p,r):
    a,t,v,g=[r[k] for k in ('intimacy','trust','respect','conflict')]
    out=ar.options(s,p,r)
    if g>=20:out+=['apology']
    if p['group'] in ('CLUB','SPM','SPF') and a>=70 and v>=80:out+=['mentor']
    if p['group']=='AGT' and t>=80:out+=['special_agent']
    if p['group']=='MED' and t>=70:out+=['exclusive']
    return out
LABELS=dict(interest='호감 표현',partner='비독점적 만남 제안',confess='고백하기',cohabit='동거 제안',propose='프로포즈',marry='결혼 제안',breakup='결별하기',apology='사과하기',mentor='멘토 요청',special_agent='특별 협상 요청',exclusive='단독 인터뷰')
def change(r,**kw):
    for k,v in kw.items():r[k]=round(max(0,min(100,r.get(k,0)+v)),2)
    if r['status']=='지인' and r['intimacy']>=40:r['status']='친구'
def record(w,s,i,kind,text,**extra):
    r,m=person(w,s,i);e=dict(id=uid(w),day=s.day,kind=kind,text=text,**extra);m['events'].append(e);r['last']=s.day;m['event_count']=m.get('event_count',len(m['events'])-1)+1;m['active']=r['intimacy']>=55 or r['status'] in (ar.ROMANTIC | {'가족'});w['last']=dict(e,person=i);return e

def dialogue(s,i,mem,kind,message):
    return ('그 제안은 받아들일게.' if '수락' in kind else '지금은 어려울 것 같아.'),'offline'

def choose_dialogue(s,i,m,r,b,week,meeting=False,channel=None,meeting_topic=None,appointment=None):
    p=s.profile(i)
    packed=packs.resolve(s,p,r,m,week,b,meeting,channel,meeting_topic,appointment)
    if packed:
        text,delta,extra=packed
        before={k:r.get(k,0) for k in delta}
        change(r,**delta)
        extra['delta']={k:round(r.get(k,0)-v,2) for k,v in before.items() if r.get(k,0)!=v}
        if romance_allowed(s,p) and not s.story_restricted and r.get('status') in ar.ROMANTIC and delta.get('intimacy',0)>0:
            change(r,romance_interest=min(.6,delta['intimacy']*.25)*ar.contact_weight(p))
        return text,extra
    prompt=de.prompt(p,r,m,f'{s.seed}:{week}:{i}')
    choice=b.get('choice','0')
    if b.get('scene',prompt['scene'])!=prompt['scene']:raise ValueError('대화가 변경되었습니다. 다시 열어 주세요.')
    from talk_variety import bundle
    expanded=bundle(p,r,m,s,week,prompt['scene'])
    if expanded is not None:
        if str(choice) not in ('0','1','2'):raise ValueError('대화 선택 오류')
        idx=int(choice)
        text=expanded['reactions'][idx]
        # Ordinary preferences and polite boundaries are not insults.
        delta=progress.evaluate(p,r,attitude=expanded.get('attitudes',['neutral']*3)[idx],meeting=meeting,topic=expanded['topic'])
        extra=dict(scene=prompt['scene'],choice=str(choice),user=expanded['choices'][idx]['label'],reaction='neutral',dialogue_topic=expanded['topic'],open=expanded['lines'],matched=True)
    else:
        text,delta,extra=de.resolve(p,r,m,prompt['scene'],choice,f'{s.seed}:{week}:{i}:{len(m["events"])}',meeting)
    if meeting and romance_allowed(s,p) and 'intimacy' in delta:
        delta['intimacy']=ar.affection(p,delta['intimacy'])
    change(r,**delta)
    if romance_allowed(s,p) and r.get('status') in ar.ROMANTIC and delta.get('intimacy',0)>0:
        change(r,romance_interest=min(.6,delta['intimacy']*.25)*ar.contact_weight(p))
    if r['status'] in ar.EXCLUSIVE and r['conflict']>=75 and r['trust']<30:
        ar.transition(r,m,'breakup');text+=' 우리 관계는 여기까지인 것 같아.'
    return text,extra

def book(w,s,i,topic,week,current,bond=None):
    r,m=person(w,s,i);p=s.profile(i)
    if topic not in topics(p,r,s) or type(week) is not int or not current+1<=week<=current+4:raise ValueError('만남 유형 또는 날짜 오류')
    if any(a['week']==week and a['person']==i and a['status']=='booked' for a in w['appointments']):raise ValueError('이미 해당 주 약속이 있습니다')
    hours=TOPICS[topic][1]
    if sum(TOPICS[a['topic']][1] for a in w['appointments'] if a['week']==week and a['status']=='booked')+hours>6:raise ValueError('주간 여유 시간 부족')
    a=dict(id=uid(w),person=i,topic=topic,week=week,status='booked',bond=bond);w['appointments'].append(a);record(w,s,i,'appointment',TOPICS[topic][0]+' 약속');return a

def reward(d,e):
    ss=sp.state(d);ss['sp']+=e['reward'];ss['earned']+=e['reward']
    if e.get('skill') and e['skill'] not in ss['unlocked']:ss['unlocked'].append(e['skill'])
    ss['history'].append(dict(e,accepted=True))

def update_missions(d, s, week, sessions, appearances, active=(), career=None):
    """Credit the completed week once; terminal missions remain in the save."""
    w = state(d)
    for m in w['missions']:
        if m['status'] == 'offered' and week > m['deadline']:
            m.update(status='expired', finished_week=week)
        if m['status'] != 'active':
            continue
        if m.get('kind')=='professional_goal':
            if career is not None: progress.progress_goal(d,career,s,m,week,sessions)
            continue
        if m.get('last_credit_week', -1) >= week:
            continue
        m['last_credit_week'] = week
        if week <= m['deadline'] and week > m.get('accepted_week', -1):
            amount = {'sessions': sessions, 'appearances': appearances}.get(m['metric'], 0)
            m['progress'] = min(m['target'], m['progress'] + max(0, amount))
        if m['progress'] >= m['target']:
            m.update(status='complete', finished_week=week)
            if not m.get('reward_paid'):
                reward(d, m)
                m['reward_paid'] = True
            if m['person'] in active:
                record(w, s, m['person'], 'mission_complete', m['title']+' 완료')
        elif week >= m['deadline']:
            m.update(status='failed', finished_week=week)

def weekly(d,s,week,sessions=0,appearances=0,seed=41,career=None):
    w=state(d)
    if week<=w['last_week']:return
    w['last_week']=week;rng=random.Random(f'{seed}:{week}:social')
    active=[]
    for i,r in s.relationships.items():
        if not r.get('active'):continue
        r,m=person(w,s,i);de.cool(m);days=(s.date-__import__('datetime').date.fromisoformat(r['last'])).days
        if days>28:
            p=s.profile(i)
            factor=ar.absence_factor(p) if romance_allowed(s,p) and r['status'] in ar.ROMANTIC else 1
            change(r,intimacy=-.35*factor,trust=-.08*factor)
            # Time apart is not evidence of betrayal; no automatic conflict gain.
        m['active']=r['intimacy']>=55 or r['status'] in (ar.ROMANTIC | {'가족'})
        if not (i.startswith('PLY:') and r['intimacy']<30):active.append(i)   # V36: barely-known players do not send messages
    for a in w['appointments']:
        if a['status']=='booked' and a['week']<week:
            a['status']='missed'
            # V35: a missed appointment costs intimacy and trust (provisional -3/-5, family x0.4 via elasticity rules)
            r=s.relationships.get(a['person'])
            if r is not None and not a.get('penalized'):
                change(r,intimacy=-3,trust=-5);a['penalized']=dict(intimacy=-3,trust=-5)
                m=w['people'].setdefault(a['person'],dict(events=[],text_week=-999,call_week=-999,special_week=-999,active=False))
                m['events'].append(dict(id=uid(w),day=s.day,kind='appointment_missed',text=TOPICS.get(a.get('topic'),('만남',))[0]+' 약속 불이행'))
    for e in w['inbox']:
        if e['status']=='pending' and e['expires']<week:e['status']='expired'
    update_missions(d, s, week, sessions, appearances, active, career)
    progress.compact(w,week)
    # Existing calibrated bond offer frequency; acceptance schedules a meeting, not immediate SP.
    sp.weekly(d,week,s.relationships,seed)
    if active and rng.random()<.65:
        active=[k for k in active if not any(e['person']==k and e['status']=='pending' for e in w['inbox'])]
        if not active:return
        i=rng.choices(active,weights=[progress.contact_weight(s.profile(k),s.relationships[k]) for k in active])[0];r=s.relationships[i];p=s.profile(i)
        kind=rng.choices(['text','call','meet'],[.55,.2,.25])[0]
        # Keep the existing overall contact cadence, but weigh the NPC's traits.
        proposals=[a for a in ar.options(s,p,r) if a not in ('breakup','partner') and rng.random()<ar.chance(p,a,.30) and w['people'][i].get('declined_proposal_week',-999)+8<=week]
        if not s.story_restricted and kind=='meet' and proposals and not any(e['person']==i and e['status']=='pending' for e in w['inbox']):
            proposal=proposals[0]
            w['inbox'].append(dict(id=uid(w),person=i,kind='proposal',topic=LABELS[proposal],proposal=proposal,week=week,expires=week+1,status='pending'))
            return
        allowed=topics(p,r,s)
        w['inbox'].append(dict(id=uid(w),person=i,kind=kind,topic=rng.choices(allowed,weights=progress.preferred_topics(p,r,allowed))[0],week=week,expires=week+1,status='pending'))

def act(d,s,week,action,b):
    w=state(d);i=b.get('id');rng=random.Random(f'{s.seed}:{week}:{w["serial"]}:{action}')
    if action=='social_inbox':
        e=next((e for e in w['inbox'] if e['id']==i and e['status']=='pending'),None)
        if not e or e.get('expires',week)<week:raise ValueError('연락 만료')
        if b.get('decision')=='decline':
            e['status']='declined'
            if e['kind']=='proposal': w['people'].setdefault(e['person'],{})['declined_proposal_week']=week
            return
        if b.get('decision')!='accept':raise ValueError('응답 오류')
        i=e['person'];r,m=person(w,s,i)
        if e['kind']=='proposal':
            proposal=e.get('proposal')
            if s.story_restricted or proposal not in ar.options(s,s.profile(i),r):
                raise ValueError('현재 수락할 수 없는 관계 제안입니다')
            ar.transition(r,m,proposal)
            record(w,s,i,'proposal',LABELS[proposal]+' 수락')
        elif e['kind']=='meet':book(w,s,i,e['topic'],b.get('week',week+1),week)
        elif e['kind']=='text':
            if b.get('scene')=='pack':
                if m['text_week']==week:raise ValueError('이번 주 이미 안부를 전했습니다')
                text,extra=choose_dialogue(s,i,m,r,b,week,channel='sms')
                m['text_week']=week;record(w,s,i,'text',text,mode='offline',**extra)
            else:
                if m['text_week']!=week:change(r,intimacy=.5);m['text_week']=week
                record(w,s,i,'text','안부 문자에 답장했다.')
        else:act(d,s,week,'social_call',dict(id=i,choice=b.get('choice','0'),scene=b.get('scene') or de.prompt(s.profile(i),r,m,f'{s.seed}:{week}:{i}')['scene'],pack_token=b.get('pack_token'),pack_follow=b.get('pack_follow'),pack_answers=b.get('pack_answers'),pack_end=b.get('pack_end'),editorial_paths=b.get('editorial_paths')))
        e['status']='accepted';return
    if action=='social_bond':
        e=sp.state(d)['pending']
        if not e or e['id']!=i:raise ValueError('인연 이벤트 없음')
        if b.get('accept') is True:
            p=s.profile(e['person']);r,m=person(w,s,e['person']);topic=GRID.get(p['group'],['cafe'])[0]
            if topic not in topics(p,r,s):topic='cafe'
            book(w,s,e['person'],topic,week+1,week,bond=dict(e))
        sp.state(d)['pending']=None;return
    if action=='social_complete':
        a=next((a for a in w['appointments'] if a['id']==i and a['status']=='booked' and a['week']==week),None)
        if not a:raise ValueError('이번 주 약속만 진행 가능합니다')
        i=a['person'];r,m=person(w,s,i);label,hours,cost=TOPICS[a['topic']]
        if a['topic'] not in topics(s.profile(i),r,s):raise ValueError('현재 가능한 만남이 아닙니다')
        if s.cash<cost or s.hours_used+hours>6:raise ValueError('시간 또는 비용 부족')
        s.cash-=cost;s.hours_used+=hours
        if cost:s.ledger.append(dict(day=s.day,kind='social_meeting',amount=-cost))
        text,extra=choose_dialogue(s,i,m,r,b,week,True,meeting_topic=a['topic'],appointment=a['id'])
        record(w,s,i,'meeting',text,mode='offline',topic=a['topic'],**extra);a['status']='complete'
        if a.get('bond'):
            e=a['bond'];p=s.profile(i);chain=CHAINS.get(p['group'])
            if chain and rng.random()<.50 and not any(x['person']==i and x['status']=='active' for x in w['missions']):
                title,_,desc,metric,target,skill=chain;w['missions'].append(dict(id=uid(w),person=i,title=title,description=desc,metric=metric,target=target,progress=0,deadline=week+8,reward=e['reward'],skill=skill,status='offered'))
            else:reward(d,e)
        return
    if action=='social_mission':
        m=next((m for m in w['missions'] if m['id']==i and m['status']=='offered'),None)
        if not m or week>m['deadline']:raise ValueError('미션 만료')
        if b.get('accept') is True:
            if m.get('kind')=='professional_goal':
                if not b.get('_career'):raise ValueError('목표 수락 정보 오류')
                progress.accept_goal(m,b['_career'],s,week)
            else:m.update(status='active', accepted_week=week, deadline=week+8, last_credit_week=week)
        else:
            m.update(status='declined', finished_week=week)
        return
    r,m=person(w,s,i);p=s.profile(i)
    if action=='social_text':
        if m['text_week']==week:raise ValueError('이번 주 이미 안부를 전했습니다')
        m['text_week']=week;change(r,intimacy=.5);record(w,s,i,'text','연락 고마워! 잘 지내고 있어.' if r['intimacy']>=40 else '네, 잘 지내고 있습니다.');return
    if action=='social_call':
        if m['call_week']==week:raise ValueError('이번 주 이미 통화했습니다')
        text,extra=choose_dialogue(s,i,m,r,b,week)
        m['call_week']=week
        record(w,s,i,'call',text,mode='offline',**extra);return
    if action=='social_book':
        # Deterministic acceptance is based on the relationship, not generated text.
        if m.get('last_invite_week')==week:raise ValueError('이번 주 이미 만남을 제안했습니다')
        m['last_invite_week']=week
        if rng.random()>max(.15,min(.98,.48+r['intimacy']/200-r['conflict']/180+max(-.06,min(.06,(r['trust']-40)/500)))):
            record(w,s,i,'declined','이번에는 시간이 맞지 않아. 다음에 보자.');return
        book(w,s,i,b.get('topic'),b.get('week'),week);return
    if action=='social_special':
        k=b.get('kind')
        if k not in specials(s,p,r) or m['special_week']==week:raise ValueError('현재 가능한 제안이 아닙니다')
        if k in ('interest','partner','confess') and ar.has_exclusive(s,i):raise ValueError('기존 교제 관계')
        m['special_week']=week
        base=(r['trust']+r['intimacy']-r['conflict'])/210
        if k in ('partner','confess','cohabit','propose','marry') and 'romance_interest' in r:
            base+=max(-.08,min(.08,(r['romance_interest']-30)/250))
        accepted=k in ('apology','breakup') or rng.random()<ar.chance(p,k,base)
        if accepted:
            ar.transition(r,m,k)
            if k=='mentor':m['mentor']=True
            change(r,intimacy=-12 if k=='breakup' else 2,trust=1,conflict=-5 if k=='apology' else 0)
            if k=='breakup': r['status']='지인'
        else:change(r,intimacy=-1,conflict=2)
        text,mode=dialogue(s,i,m,LABELS[k]+(' 수락' if accepted else ' 거절'),str(b.get('message','')));record(w,s,i,k,text,accepted=accepted,mode=mode);return
    raise ValueError('알 수 없는 연락 방식')

def public(d,s,week):
    w=state(d);out={}
    for i,r in s.relationships.items():
        if not r.get('active'):continue
        r,m=person(w,s,i);p=s.profile(i);out[i]=dict(topics=[dict(id=k,label=TOPICS[k][0],hours=TOPICS[k][1],cost=TOPICS[k][2]) for k in topics(p,r,s)],specials=[dict(id=k,label=LABELS[k]) for k in specials(s,p,r)],events=m['events'][-12:],active=m['active'],respect=r['respect'],conflict=r['conflict'],relationship_type=progress.label(p,r),impressions=m.get('impressions',{}))
    return dict(people=out,inbox=[e for e in w['inbox'] if e['status']=='pending'],appointments=[a for a in w['appointments'] if a['status']=='booked'],missions=[m for m in w['missions'] if m['status'] in ('offered','active','complete','failed','expired','declined','excused')],last=w['last'],appointment_history=[a for a in w['appointments'] if a['status']!='booked'][-80:],gemini_configured=False)
