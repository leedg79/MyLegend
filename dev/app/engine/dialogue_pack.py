"""Future dialogue-pack boundary. No authored dialogue is bundled here.
The worker loads up to three verified bodies per session, never into the career save.
"""
import hashlib, json, re
from social import romance_allowed
from talk_rich import registers
from social_progress import evaluate, remember

ID = re.compile(r'^[A-Za-z0-9_.-]{1,100}$')
_preview = None
CATEGORIES = {'daily','interest','job','values','emotions','romance'}
CHANNELS = {'call','meeting','sms'}
DEEP={'values','emotions','romance'}
DEEP_MEET={'dinner','date','family','travel'}
STOP={'rude','boundary','decline'}
ATTITUDES = {'neutral','empathy','respect','listen','honesty','responsibility','rude','boundary','decline'}


def conversation_policy(p,r,meeting_topic=None):
    """Mirror the bubble-map rule; professional contact stays professional."""
    group=p.get('group')
    intimacy=r.get('intimacy',0) or 0
    if group in ('PLY','CLUB') and intimacy<80:return 'work'
    job=str(p.get('job') or '').strip()
    private=group in ('FAM','FRD','CIV') and (not job or any(x in job for x in ('학생','지인','친구','가족','무직','주부','동급생','일반인','민간인','부모','형제','자매')))
    if private:return 'social'
    if meeting_topic in ('training','therapy','contract','finance','interview','advice','coach','injury','legal','nutrition','language','club_event'):return 'work'
    return 'work' if intimacy<70 else 'mixed'


def context(s,p,r,m,week,channel,meeting_topic=None,appointment=None):
    group=p.get('group')
    # The DB's raw specialty is not always a profession (e.g. agent "스페인 시장").
    job={'AGT':'에이전트','TUT':'교사','MOD':'모델','ACT':'배우','SNG':'가수','BIZ':'사업가','WFC':'축구선수'}.get(group,p.get('job'))
    if group=='PLY':job='유스선수' if '-youth-' in p['id'] else '축구선수'
    return dict(policy=conversation_policy(p,r,meeting_topic),person=p['id'],week=week,day=s.day,channel=channel,meeting_topic=meeting_topic,appointment=appointment,age=s.age,npc_age=p.get('age'),group=p.get('group'),job=job,intimacy=r.get('intimacy',0),trust=r.get('trust',0),respect=r.get('respect',0),status=r.get('status'),romantic=romance_allowed(s,p) and not s.story_restricted,story=bool(s.story_restricted),recent=[x['id'] for x in m.get('dialogue_used',[]) if 'id' in x],hobbies=p.get('hobbies') or [],count=m.get('event_count',len(m.get('events',[]))),flags=['player_athlete']+(['player_employed'] if getattr(s,'current_club','') else []),verified_facts=[],emotion={k:(m.get('emotion') or {}).get(k,0) for k in ('anger','hurt','positive')})


def eligible(meta,ctx):
    if ctx.get('policy')=='work' and meta.get('category')!='job':return False
    if ctx.get('policy')=='social' and meta.get('category')=='job':return False
    if meta.get('category') not in CATEGORIES or ctx['channel'] not in meta.get('channels',[]):return False
    if meta.get('category') in DEEP and ctx['channel']!='sms' and not (ctx['channel']=='meeting' and ctx.get('meeting_topic') in DEEP_MEET):return False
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


def speaker_registers(s,p,r):
    style,npc_reg,hero_reg=registers(p,s.age,r.get('intimacy',0),r.get('status',''))
    if p.get('age') is not None and p['age']<s.age and r.get('intimacy',0)<60 and p.get('group')!='FAM':hero_reg='polite'
    return npc_reg,hero_reg


def _body(s,p,r,ctx,rec,greetings_records=None):
    meta=rec['meta'];ident=meta['id'];version=rec['version'];channel=ctx['channel']
    if not ID.fullmatch(ident) or not ID.fullmatch(version) or not eligible(meta,ctx):raise ValueError('허용되지 않는 대화')
    npc_reg,hero_reg=speaker_registers(s,p,r)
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
    for g in greetings_records if greetings_records is not None else rec.get('greetings',[]):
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
        matched=chosen['id']==x.get('stance_id') if chosen and x.get('stance_id') in {a['id'] for a in stances} else None
        reaction=npc(x['reaction'])
        if chosen and attitude not in STOP:
            intro=(rec.get('intro') or {}).get('same_stance' if matched else 'different_stance')
            reaction=(npc(intro) if intro else reaction)+' '+npc(chosen['text'])
        elif rec.get('disclosure'):reaction+=' '+npc(rec['disclosure'])
        answers.append(dict(id=x['id'],label=hero(x['text']),reaction=reaction,stance=x.get('stance'),attitude=attitude,matched=matched))
    internal=dict(version=version,id=ident,meta=meta,topic=meta.get('topic',ident),answers=answers,opening=opening,follow=follow_answers)
    public=dict(id=ident,lines=[opening],choices=[dict(id=x['id'],label=x['label'],reaction=x['reaction'],attitude=x['attitude'],matched=x['matched']) for x in answers],
        followup=dict(question=npc(follow['question']),choices=[dict(id=a['id'],label=a['label'],reaction=a['reaction'],attitude=a['attitude']) for a in follow_answers]) if follow else None,greetings=greetings)
    return internal,public


def _choose(rows,seed,salt):
    if not rows:raise ValueError('대화 연결 대사 누락')
    n=int(hashlib.sha256(f'{seed}:{salt}'.encode()).hexdigest()[:12],16)
    return rows[n%len(rows)]


def _flow(s,p,r,ctx,bundle,token):
    if ctx['channel'] not in ('call','meeting'):raise ValueError('대화 흐름 채널 오류')
    records=bundle['records'];group=bundle['group'];bank=bundle['bank'];seed=bundle['seed']
    if not isinstance(records,list) or not 1<=len(records)<=3:raise ValueError('대화 주제 수 오류')
    if len({rec['meta']['id'] for rec in records})!=len(records):raise ValueError('대화 중복')
    category=group['category']; gids={t['topic']:t for t in group['topics']}
    edges={frozenset(e) for e in group['related_topic_edges']}
    metas=[rec['meta'] for rec in records]
    for j,meta in enumerate(metas):
        if meta['category']!=category or meta.get('flow_group')!=group['id'] or meta['id'] not in gids[meta['topic']]['record_ids'] or meta['id'] in ctx['recent']:
            raise ValueError('대화 연결 오류')
        if j and (meta['topic']!=metas[0]['topic'] if category=='job' else frozenset((meta['topic'],metas[j-1]['topic'])) not in edges or meta['topic'] in [m['topic'] for m in metas[:j]]):
            raise ValueError('관련 주제 연결 오류')
    if len({rec['version'] for rec in records})!=1:raise ValueError('대화 버전 오류')
    npc_reg,hero_reg=speaker_registers(s,p,r)
    def npc(x):return line(x,npc_reg)
    def hero(x):return line(x,hero_reg)
    def pair(x):return dict(npc=npc(x['npc']),player=hero(x['player']))
    internal=[];public=[]
    conversation=bundle.get('conversation_revision')==2
    chat_bank=bank.get('conversation') if conversation else None
    chat_group=group.get('conversation') if conversation else None
    if conversation and (not chat_bank or not chat_group or chat_bank.get('revision')!=2 or chat_group.get('revision')!=2):
        raise ValueError('잡담 데이터가 없습니다')
    def turns(scene):
        return [dict(who=t['who'],text=(npc if t['who']=='npc' else hero)(t['text'])) for t in scene['turns']]
    def bucket(answer):
        return 'same' if answer['matched'] is True else 'different' if answer['matched'] is False else 'any'
    prelude=[]
    if conversation:
        available=list(chat_group['scenes'])
        prelude=turns(_choose(chat_bank['warmups'][ctx['channel']],seed,'warmup'))
    for j,rec in enumerate(records):
        item,visible=_body(s,p,r,ctx,rec,bundle.get('greetings',[]) if j==0 else [])
        if j==0:
            # Actual NPC experiences must be verified. No synthetic visit/event claim.
            evs=[v for v in bank['conditional_heads'] if v['group_id']==group['id'] and v['first_topic']==item['topic'] and v['requires_verified_fact'] in ctx.get('verified_facts',[])]
            recall=bundle.get('recall')
            remembered=next((t for t in group['topics'] if recall and recall in ctx['recent'] and recall in t['record_ids']),None)
            connected=remembered and (remembered['topic']==item['topic'] or frozenset((remembered['topic'],item['topic'])) in edges)
            if evs: visible['lead']=pair(_choose(evs,seed,'event'))
            elif connected:
                v=pair(_choose([v for v in bank['transition_bank'] if v['kind']=='memory'],seed,'memory'))
                visible['lead']=v
            else:
                lead=_choose([gids[item['topic']],*group['opening_heads']],seed,'head')
                cue=_choose(bank['player_cues'],seed,'cue')
                visible['lead']=dict(npc=npc(lead['npc']),player=hero(cue['player']))
        elif category=='job':
            choices=[v for v in bank['transition_bank'] if v['kind']=='same_topic']
            visible['lead']=pair(_choose(choices,seed,f'job:{j}'))
        else:
            visible['lead']=dict(npc=npc(gids[item['topic']]['npc']))
        # Replace only the known generic opinion-check questions, not content-specific ones.
        if visible['followup'] and rec.get('stances'):
            q=visible['followup']['question']
            generic=('그렇게 생각하는데' in q or '이렇게 생각하는데' in q)
            if generic:
                options=bank['optional_followup_prompts']
                visible['followup']['questions']={k:npc(_choose([v for v in options if v['stance_match']==k],seed,f'fu:{j}:{k}')['npc']) for k in ('same','different','any')}
        if conversation:
            # Each themed exchange is authored as alternating NPC/player speech.
            # Prefer a concrete anecdote at the opening, without reusing a scene in this call.
            anecdotal=[v for v in available if v.get('style')=='anecdote']
            candidates=anecdotal if j==0 and seed%3!=0 and anecdotal else available
            if not candidates:raise ValueError('잡담 장면 부족')
            scene=_choose(candidates,seed,f'chat:{j}')
            available.remove(scene)
            visible['chat_id']=scene['id']
            visible['chat_before']=turns(scene)
            # Retain real memory callbacks, but do not manufacture game-state events.
            if j==0 and connected and visible.get('lead',{}).get('player'):
                prelude.extend([dict(who='npc',text=visible['lead']['npc']),dict(who='me',text=visible['lead']['player'])])
            # The existing exact-topic lead grounds the authored body question in the scene.
            # It is spoken in the same bubble as the question, not a separate interview prompt.
            visible['lines']=[npc(gids[item['topic']]['npc'])]+visible['lines']
            visible.pop('lead',None)
            # One normal decision per topic. A final, genuinely different deep opinion
            # can optionally invite a meaningful response, rather than repeating a survey.
            follow_for=[]
            if j==len(records)-1 and visible['followup'] and category in DEEP:
                follow_for=[a['id'] for a in item['answers'] if a['matched'] is False and a['attitude'] not in STOP]
            item['follow_for']=follow_for
            visible['follow_for']=follow_for
            if follow_for:
                visible['followup']['question']=npc(chat_bank['disagreement']['npc'])
                visible['followup'].pop('questions',None)
            else:
                item['follow']=[]
                visible['followup']=None
            # Keep a real non-consenting/dismissive choice. A courteous boundary on
            # earlier topics, a deliberately rude response on the last topic.
            if len(item['answers'])<4:
                attitude='rude' if j==len(records)-1 else 'boundary'
                extra=chat_bank[attitude]
                a=dict(id='chat2_'+attitude,label=hero(extra['label']),reaction=npc(extra['reaction']),stance=None,attitude=attitude,matched=None)
                item['answers'].append(a)
                visible['choices'].append({key:a[key] for key in ('id','label','reaction','attitude','matched')})
            for a,v in zip(item['answers'],visible['choices']):
                attitude=a['attitude']
                if attitude in STOP:
                    v['chat_after']=[]
                    continue
                k=bucket(a)
                v['chat_after']=turns(_choose(chat_bank['replies'][k],seed,f'reply:{j}:{k}'))
                v['chat_after'][-1]['text']=npc(_choose(chat_group['after'],seed,f'tail:{j}:{k}'))
                # A respectful acknowledgment of a different view is actually displayed,
                # so existing trust/respect weighting still has an opportunity to apply.
                a['auto_attitude']='listen' if attitude=='neutral' and k=='different' else attitude
                if j+1<len(records):
                    v['chat_after']+=turns(_choose(chat_bank['transitions'][k],seed,f'transition:{j}:{k}'))
        internal.append(item);public.append(visible)
    greetings=public[0].pop('greetings')
    for v in public[1:]:v.pop('greetings',None)
    if 'opening' not in greetings:
        greetings['opening']=dict(line='여보세요? 안녕.' if npc_reg=='casual' else '여보세요? 안녕하세요.',choices=[dict(id='hello',label='안녕.' if hero_reg=='casual' else '안녕하세요.',reaction='응.' if npc_reg=='casual' else '네.')])
    endings={}
    for outcome in ('same','mixed','different','light','neutral','cool','early'):
        close=pair(_choose([v for v in bank['closing_bank'] if v['outcome']==outcome],seed,'end:'+outcome))
        type_='cool' if outcome=='cool' else 'neutral' if outcome in ('neutral','early') else 'any'
        farewell=pair(_choose([v for v in bank['fallback_farewells'] if v['channel']==ctx['channel'] and v['outcome']==type_],seed,'bye:'+outcome))
        endings[outcome]=dict(closing=close,farewell=farewell)
    private=dict(token=token,ctx=ctx,items=internal,endings=endings,version=records[0]['version'])
    visible=dict(scene='pack',flow=True,pack_token=token,topics=public,greetings=greetings)
    if conversation:visible.update(conversation_revision=2,prelude=prelude)
    return private,visible


def prepare_editorial(s,p,r,m,week,channel,meeting_topic=None,appointment=None,player_name='',encounter=False):
    global _preview
    clear()
    import editorial_dialogue
    ctx=context(s,p,r,m,week,channel,meeting_topic,appointment)
    token=hashlib.sha256(json.dumps([ctx,player_name,'stage4e-preview3'],ensure_ascii=False,sort_keys=True).encode()).hexdigest()[:24]
    result=editorial_dialogue.prepare(s,p,r,m,ctx,token,player_name,encounter)
    if result:
        _preview,public=result
        return public
    return None

def prepare(s,p,r,m,week,channel,raw,meeting_topic=None,appointment=None):
    global _preview
    clear()
    if not raw:return None
    rec=json.loads(raw);ctx=context(s,p,r,m,week,channel,meeting_topic,appointment)
    token=hashlib.sha256(json.dumps([ctx['person'],week,ctx['count'],channel,appointment,raw],ensure_ascii=False).encode()).hexdigest()[:24]
    if rec.get('flow_schema')==1:
        _preview,public=_flow(s,p,r,ctx,rec,token)
        return public
    item,public=_body(s,p,r,ctx,rec)
    _preview=dict(token=token,ctx=ctx,**item)
    return dict(scene='pack',pack_token=token,**public)


def _outcome(results,early=False):
    if any(x['attitude']=='rude' for x in results):return 'cool'
    if early or any(x['attitude'] in ('decline','boundary') for x in results):return 'early'
    matches={x['matched'] for x in results if x['matched'] is not None}
    if matches=={True}:return 'same'
    if matches=={False}:return 'different'
    if matches=={True,False}:return 'mixed'
    return 'light' if all(x['category']=='daily' for x in results) else 'neutral'


def _resolve_flow(s,p,r,m,x,body,meeting,ctx):
    submitted=body.get('pack_answers');items=x['items']
    if not isinstance(submitted,list) or not 1<=len(submitted)<=len(items):raise ValueError('대화 주제 응답 오류')
    results=[]
    for i,entry in enumerate(submitted):
        item=items[i]
        if not isinstance(entry,dict) or entry.get('id')!=item['id'] or not eligible(item['meta'],ctx) or item['id'] in ctx['recent']:
            raise ValueError('대화 주제 변경 또는 완료')
        sel=next((a for a in item['answers'] if a['id']==entry.get('choice')),None)
        if sel is None:raise ValueError('대화 선택 오류')
        follow=next((a for a in item['follow'] if a['id']==entry.get('follow')),None)
        if sel['attitude'] in STOP:
            if entry.get('follow') is not None:raise ValueError('중단된 주제의 후속 선택 오류')
        else:
            follow_required=sel['id'] in item['follow_for'] if 'follow_for' in item else bool(item['follow'])
            if follow_required and not follow:raise ValueError('후속 선택 오류')
            if not follow_required and entry.get('follow') is not None:raise ValueError('존재하지 않는 후속 선택')
        attitude=follow['attitude'] if follow else sel.get('auto_attitude',sel['attitude'])
        if attitude in STOP and i!=len(submitted)-1:raise ValueError('대화 중단 이후 응답 오류')
        results.append(dict(id=item['id'],category=item['meta']['category'],topic=item['topic'],selected=sel,follow=follow,attitude=attitude,matched=sel['matched'],
          delta=evaluate(p,r,stance=sel['stance'],attitude=attitude,matched=sel['matched'],meeting=meeting,topic=item['topic'])))
    early=len(results)<len(items)
    if early and results[-1]['attitude'] not in STOP and body.get('pack_end')!='player_stop':raise ValueError('아직 대화가 끝나지 않았습니다')
    outcome=_outcome(results,early)
    # Keep current weekly call/meeting balance: mean of completed topics, not 3x farming.
    # If rude, preserve the negative result rather than cancelling it with earlier approvals.
    if outcome=='cool':delta=next(v['delta'] for v in reversed(results) if v['attitude']=='rude')
    elif results[-1]['attitude'] in ('boundary','decline'):delta=results[-1]['delta']
    else:
        delta={k:round(sum(v['delta'].get(k,0) for v in results)/len(results),2) for k in ('intimacy','trust','respect','conflict')}
        delta={k:v for k,v in delta.items() if v}
    for v in results:remember(m,s.day,v['id'],v['selected']['id'],v['selected']['stance'],v['attitude'])
    end=x['endings'][outcome]
    return end['closing']['npc'],delta,dict(scene='pack',matched=True,pack_version=x['version'],dialogue_id=results[0]['id'],dialogue_ids=[v['id'] for v in results],dialogue_results=[dict(id=v['id'],choice=v['selected']['id'],follow=v['follow']['id'] if v['follow'] else None,agreement=v['matched'],attitude=v['attitude']) for v in results],flow_outcome=outcome,flow_closing_reply=end['closing']['player'],flow_farewell=end['farewell'])


def resolve(s,p,r,m,week,body,meeting,channel=None,meeting_topic=None,appointment=None):
    if body.get('scene')!='pack':return None
    x=_preview
    channel=channel or ('meeting' if meeting else 'call')
    ctx=context(s,p,r,m,week,channel,meeting_topic,appointment)
    if not x or body.get('pack_token')!=x['token'] or any(ctx[k]!=x['ctx'][k] for k in ('person','week','count','channel','meeting_topic','appointment')):
        raise ValueError('대화가 변경되었습니다. 다시 열어 주세요.')
    if 'editorial' in x:
        if any(ctx.get(k)!=x['ctx'].get(k) for k in ('day','age','npc_age','group','job','romantic','story','emotion')):raise ValueError('대화 조건이 변경되었습니다. 다시 열어 주세요.')
        import editorial_dialogue
        return editorial_dialogue.resolve(s,p,r,m,x,body,ctx)
    if 'items' in x:return _resolve_flow(s,p,r,m,x,body,meeting,ctx)
    if not eligible(x['meta'],ctx):raise ValueError('현재 허용되지 않는 대화입니다')
    selected=next((a for a in x['answers'] if a['id']==body.get('choice')),None)
    if selected is None:raise ValueError('대화 선택 오류')
    follow_id=body.get('pack_follow')
    follow=next((a for a in x['follow'] if a['id']==follow_id),None)
    if x['follow'] and not follow:raise ValueError('후속 선택 오류')
    attitude=follow['attitude'] if follow else selected['attitude']
    delta=evaluate(p,r,stance=selected['stance'],attitude=attitude,matched=selected['matched'],meeting=meeting,topic=x['topic'])
    remember(m,s.day,x['id'],selected['id'],selected['stance'],attitude)
    return (follow or selected)['reaction'],delta,dict(scene='pack',choice=selected['id'],follow_choice=follow_id,pack_version=x['version'],dialogue_id=x['id'],matched=True)
