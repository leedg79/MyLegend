"""Future dialogue-pack boundary. No authored dialogue is bundled here.
The worker loads one verified body at preview time, never into the career save.
"""
import hashlib, json, re
from social import romance_allowed
from talk_rich import registers
from social_progress import evaluate, remember

ID = re.compile(r'^[A-Za-z0-9_.-]{1,100}$')
_preview = None
CATEGORIES = {'daily','interest','job','values','emotions','romance'}
CHANNELS = {'call','meeting','sms'}
ATTITUDES = {'neutral','empathy','respect','listen','honesty','responsibility','rude','boundary','decline'}


def context(s,p,r,m,week,channel):
    group=p.get('group')
    # The DB's raw specialty is not always a profession (e.g. agent "스페인 시장").
    job={'AGT':'에이전트','TUT':'교사','MOD':'모델','ACT':'배우','SNG':'가수','BIZ':'사업가','WFC':'축구선수'}.get(group,p.get('job'))
    if group=='PLY':job='유스선수' if '-youth-' in p['id'] else '축구선수'
    return dict(person=p['id'],week=week,day=s.day,channel=channel,age=s.age,npc_age=p.get('age'),group=p.get('group'),job=job,intimacy=r.get('intimacy',0),trust=r.get('trust',0),respect=r.get('respect',0),status=r.get('status'),romantic=romance_allowed(s,p) and not s.story_restricted,story=bool(s.story_restricted),recent=[x['id'] for x in m.get('dialogue_used',[]) if 'id' in x],hobbies=p.get('hobbies') or [],count=m.get('event_count',len(m.get('events',[]))),flags=['player_athlete','player_employed'])


def eligible(meta,ctx):
    if meta.get('category') not in CATEGORIES or ctx['channel'] not in meta.get('channels',[]):return False
    if any(k not in ctx.get('flags',[]) for k in meta.get('requires',[])):return False
    if meta.get('draft') or (ctx['story'] and not meta.get('story_safe')):return False
    if meta.get('category')=='romance' and not ctx['romantic']:return False
    if meta.get('romantic') and not ctx['romantic']:return False
    if meta.get('status') and ctx['status'] not in meta['status']:return False
    if meta.get('groups') and ctx['group'] not in meta['groups']:return False
    if meta.get('jobs') and ctx['job'] not in meta['jobs']:return False
    if meta.get('category')=='job' and not (meta.get('groups') or meta.get('jobs')):return False
    for k in ('intimacy','trust','respect','age','npc_age'):
        if (ctx.get(k) or 0)<meta.get('min_'+k,0):return False
    return True


def line(value, register, channel=None):
    if not isinstance(value,dict):raise ValueError('대화 말투 데이터 오류')
    if channel=='sms' and isinstance(value.get('sms'),dict):value=value['sms']
    t=value.get(register) or value.get('polite')
    if not isinstance(t,str) or not t.strip() or len(t)>700:raise ValueError('대화 문장 오류')
    return t


def clear():
    global _preview
    _preview=None


def prepare(s,p,r,m,week,channel,raw):
    global _preview
    clear()
    if not raw:return None
    rec=json.loads(raw);meta=rec['meta'];ident=meta['id'];version=rec['version']
    ctx=context(s,p,r,m,week,channel)
    if not ID.fullmatch(ident) or not ID.fullmatch(version) or not eligible(meta,ctx):return None
    style,npc_reg,hero_reg=registers(p,s.age,r.get('intimacy',0),r.get('status',''))
    if p.get('age') is not None and p['age']<s.age and r.get('intimacy',0)<60 and p.get('group')!='FAM':hero_reg='polite'
    def npc(x):return line(x,npc_reg,channel)
    def hero(x):return line(x,hero_reg,channel)
    choices=rec['choices']; opening=npc(rec['opening'])
    stances=rec.get('stances') or []
    chosen=None
    if stances:
        from social_progress import number,VALUES
        # Stable individual preference; authored value tags weight known NPC values.
        def rating(a):
            tag=VALUES.get(a.get('tag'))
            index=stances.index(a)
            vals=p.get('values') or {}
            adult=p.get('adult_personality_fixed') or {}
            if tag:score=number(vals.get(tag))
            elif meta['category']=='romance' and adult:
                score=number(adult.get(('affection','independence','family')[index]))
            elif vals:
                score=number(vals.get(('성취','자율','공감')[index]))
            else:score=50
            noise=int(hashlib.sha256(f"{p['id']}:{ident}:{a['id']}".encode()).hexdigest()[:8],16)%25
            return score+noise
        chosen=max(stances,key=rating)
    follow=rec.get('followup')
    follow_answers=[]
    if follow:
        for a in follow['choices']:
            if not ID.fullmatch(a['id']) or a['attitude'] not in ATTITUDES:raise ValueError('후속 대화 오류')
            follow_answers.append(dict(id=a['id'],label=hero(a['text']),reaction=npc(a['reaction']),attitude=a['attitude']))
    greetings={}
    for g in rec.get('greetings',[]):
        phase=g['meta'].get('phase')
        if g['meta']['id'] not in {'call':('GRT_05_001','GRT_13_001'),'sms':('GRT_04_001','GRT_12_001')}.get(channel,()):continue
        greetings[phase]=dict(line=npc(g['opening']),choices=[dict(id=a['id'],label=hero(a['text']),reaction=npc(a['reaction'])) for a in g['choices']])
    if not isinstance(choices,list) or not 2<=len(choices)<=4:raise ValueError('대화 선택지 수 오류')
    answers=[];ids=set()
    if channel=='meeting':
        # No fabricated location/weather/time context. Neutral meeting greetings only.
        greetings={
            'opening':dict(line='만나서 반가워.' if npc_reg=='casual' else '만나서 반가워요.',choices=[dict(id='warm',label='나도 반가워.' if hero_reg=='casual' else '저도 반가워요.',reaction='응, 이야기 나누자.' if npc_reg=='casual' else '네, 이야기 나눠요.'),dict(id='brief',label='안녕.' if hero_reg=='casual' else '안녕하세요.',reaction='어떻게 지냈어?' if npc_reg=='casual' else '어떻게 지내셨어요?')]),
            'closing':dict(line='오늘은 이만 가 볼게.' if npc_reg=='casual' else '오늘은 이만 가 볼게요.',choices=[dict(id='warm',label='조심히 가.' if hero_reg=='casual' else '조심히 가세요.',reaction='잘 가.' if npc_reg=='casual' else '안녕히 가세요.'),dict(id='brief',label='안녕.' if hero_reg=='casual' else '안녕히 가세요.',reaction='안녕.' if npc_reg=='casual' else '네, 안녕히 가세요.')])}
    for x in choices:
        if not ID.fullmatch(x['id']) or x['id'] in ids:raise ValueError('중복 선택지')
        ids.add(x['id']);attitude=x.get('attitude','neutral')
        if attitude not in ATTITUDES:raise ValueError('대화 태도 태그 오류')
        matched=chosen['id']==x.get('stance_id') if chosen else None
        reaction=npc(x['reaction'])
        if chosen:
            intro=(rec.get('intro') or {}).get('same_stance' if matched else 'different_stance')
            reaction=(npc(intro) if intro else reaction)+' '+npc(chosen['text'])
        elif rec.get('disclosure'):reaction+=' '+npc(rec['disclosure'])
        answers.append(dict(id=x['id'],label=hero(x['text']),reaction=reaction,stance=x.get('stance'),attitude=attitude,matched=matched))
    token=hashlib.sha256(json.dumps([ctx['person'],week,ctx['count'],channel,raw],ensure_ascii=False).encode()).hexdigest()[:24]
    _preview=dict(token=token,ctx=ctx,version=version,id=ident,topic=meta.get('topic',ident),answers=answers,opening=opening,follow=follow_answers)
    return dict(scene='pack',lines=[opening],choices=[dict(id=x['id'],label=x['label'],reaction=x['reaction']) for x in answers],pack_token=token,followup=dict(question=npc(follow['question']),choices=[dict(id=a['id'],label=a['label']) for a in follow_answers]) if follow else None,greetings=greetings)


def resolve(s,p,r,m,week,body,meeting,channel=None):
    if body.get('scene')!='pack':return None
    x=_preview
    channel=channel or ('meeting' if meeting else 'call')
    ctx=context(s,p,r,m,week,channel)
    if not x or body.get('pack_token')!=x['token'] or any(ctx[k]!=x['ctx'][k] for k in ('person','week','count','channel')):
        raise ValueError('대화가 변경되었습니다. 다시 열어 주세요.')
    selected=next((a for a in x['answers'] if a['id']==body.get('choice')),None)
    if selected is None:raise ValueError('대화 선택 오류')
    follow_id=body.get('pack_follow')
    follow=next((a for a in x['follow'] if a['id']==follow_id),None)
    if x['follow'] and not follow:raise ValueError('후속 선택 오류')
    attitude=follow['attitude'] if follow else selected['attitude']
    delta=evaluate(p,r,stance=selected['stance'],attitude=attitude,matched=selected['matched'],meeting=meeting,topic=x['topic'])
    remember(m,s.day,x['id'],selected['id'],selected['stance'],attitude)
    return (follow or selected)['reaction'],delta,dict(scene='pack',choice=selected['id'],follow_choice=follow_id,pack_version=x['version'],dialogue_id=x['id'],matched=True)
