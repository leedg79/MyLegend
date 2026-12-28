"""Stage4e graph preview. Only explicitly supported guards can pass.
One atomic commit, no fabricated speech, no automatic relationship effects."""
from hashlib import sha256
from random import Random
from editorial_data import DATA
from editorial_reactions import continuation
from social_progress import remember,evaluate
from npc_catalogue import source_id

def identity(p):
    return p.get('source_id') or source_id(p['id'])
SPECIAL_IDS={g['npc_source_id'] for g in DATA['graphs'] if g.get('npc_source_id')}
# The authored special packs deliberately use polite player dialogue independently of NPC voice.
def registers(s,p,r):
    from dialogue_pack import speaker_registers
    npc,hero=speaker_registers(s,p,r)
    ident=identity(p)
    if ident in SPECIAL_IDS:
        hero='polite'
        familiar=r.get('intimacy',0)>=65 and r.get('trust',0)>=60
        if ident in ('ST_ARIANA','ST_CICI'):npc='casual'
        elif ident in ('ST_INES','ST_VALERIA'):npc='casual' if familiar else 'polite'
        elif ident in ('ST_ANGELINA','ST_ARIANA_MOTHER'):npc='casual' if familiar and (p.get('age') or 0)>s.age else 'polite'
        elif ident in ('ST_DAVID','ST_JAVIER'):npc='casual' if (p.get('age') or 0)>s.age else 'polite'
        else:npc='polite'
    return npc,hero

def session_state(s,p,r,ctx):
    """Simulated present mood, not a claimed historical event. Stable over preview/reload."""
    rng=Random(f'{s.seed}:{p["id"]}:{ctx["day"]}:{ctx["count"]}:editorial-mood')
    conflict=r.get('conflict',0);trust=r.get('trust',0);intimacy=r.get('intimacy',0)
    emotion=ctx.get('emotion') or {}
    upset=max(emotion.get('anger',0),emotion.get('hurt',0))
    quiet=upset>=15 or rng.random()<max(.05,(.28 if identity(p)=='ST_INES' else .16)+min(.35,conflict/120)-min(.10,emotion.get('positive',0)/300))
    private=ctx['channel']=='call' or (ctx['channel']=='meeting' and ctx.get('meeting_topic') in ('dinner','date','family','travel') and not str(ctx.get('appointment') or '').startswith('encounter-'))
    established=trust>=65 and intimacy>=55 and conflict<25
    ready=private and established and not quiet
    guarded=private and not ready and trust>=20 and conflict<40 and upset<30 and rng.random()<.55
    return dict(private=private,established=established,quiet=quiet,ready=ready,guarded=guarded)

def guards(g,s,p,r,ctx,name):
    from npc_catalogue import available
    import adult_relationships as ar
    if ctx.get('policy')=='work':return False
    if g.get('mode')!='private' or g.get('npc_source_id')!=identity(p):return False
    if ctx['channel'] not in g.get('channels',[]) or ctx['story'] or not r.get('active',True) or not available(p,s):return False
    npc,hero=registers(s,p,r)
    if g.get('register')!=npc or g.get('player_register',npc)!=hero:return False
    ident=identity(p);age=p.get('age');st=session_state(s,p,r,ctx);job=ctx.get('job') or ''
    supported={'free_mode_only','original_interaction_eligible','npc_source_id_verified:'+ident,'app_handler_authorizes_scene','channel_and_topic_context_matches','npc_register_selected:'+npc}
    if isinstance(age,int) and age>=0:supported.add('npc_history_and_age_valid')
    if ident=='ST_CICI' and npc=='casual':
        supported.update(('npc_peer_or_compatible_casual_address_and_register_agreed','npc_informal_first_contact_allowed','player_address_form_allowed'))
    if ident=='ST_ARIANA' and npc=='casual':supported.add('npc_register_fixed_casual:ST_ARIANA')
    if ident=='ST_INES' and npc=='casual' and st['established']:supported.add('npc_private_established_trust_and_mutual_casual_register')
    if ident=='ST_VALERIA' and npc=='casual':supported.add('npc_private_mutual_casual_register')
    if isinstance(age,int) and age>s.age and npc=='casual':
        supported.add('npc_player_verified_younger_or_junior_and_casual_register_allowed')
        if st['established']:supported.add('npc_player_verified_younger_and_established_familiarity_and_casual_register_allowed')
    if ctx['count']<=2 and ctx['intimacy']<35:supported.add('early_social_context')
    if st['private']:supported.update(('private_topic_context','private_chat_context_confirmed','mutual_private_context'))
    if st['established']:supported.add('npc_has_established_trust')
    if st['ready']:supported.update(('npc_currently_ready_to_disclose','npc_not_currently_withdrawing'))
    if st['guarded']:supported.update(('npc_currently_guarded_or_low_disclosure_readiness','npc_willing_to_start_but_not_continue'))
    if st['quiet']:supported.update(('npc_wants_quiet','npc_declines_current_topic'))
    # Fixed biographical facts from the approved character bibles. No story-mode memories.
    if ident in ('ST_CICI','ST_DAVID') and ctx['day']>='2018-07-01':
        supported.update(('npc_history_multiple_moves_completed','npc_history_liverpool_completed','personal_history_topic'))
    if ident=='ST_ARIANA':
        if ctx['day']>='2011-04-20':supported.update(('npc_father_deceased_verified','family_topic_npc_initiated'))
        if isinstance(age,int) and age>=12 and ctx['day']>='2018-07-01':supported.add('npc_history_girona_completed')
        if '축구선수' in job or '축구선수' in (p.get('job') or '') or '유소년 선수' in (p.get('job') or ''):
            supported.update(('npc_current_football_training','npc_current_football_competition','personal_belief_topic_npc_initiated'))
            # Worry is current simulated mood, not a fabricated training result.
            if st['ready'] and Random(f'{s.seed}:{ctx["day"]}:{ident}:worry').random()<.35:supported.add('npc_worried_about_football')
    if ident=='ST_VALERIA':
        supported.update(('npc_real_madrid_fan_verified','npc_madrid_history_verified','family_business_history_verified'))
    if ident=='ST_ARIANA_MOTHER' and ctx['day']>='2018-07-01':
        supported.update(('npc_restaurant_or_cooking_history_verified','family_topic_npc_initiated'))
    if ident=='ST_DAVID' and isinstance(age,int) and age>=32:
        supported.update(('npc_ageing_veteran_verified','npc_retirement_concern_verified'))
    if ident=='ST_JAVIER' and p['id'] in s.club_people and p.get('group')=='CLUB':
        supported.update(('actual_current_club_staff_slot_matches','role_matches:감독','npc_past_coaching_regret_verified'))
    if ctx['romantic'] and isinstance(age,int) and age>=18 and s.age>=18:
        supported.update(('both_adults_verified','original_romance_eligible'))
        if not ar.has_exclusive(s,p['id']) and r.get('status') in ar.ROMANTIC and r.get('conflict',0)<25:
            supported.add('no_conflicting_relationship_boundary')
            if r.get('romance_interest',0)>=15:supported.add('npc_attraction_threshold_verified')
            if st['ready']:supported.add('npc_currently_receptive')
    if name and '{{' not in name and '}}' not in name:supported.add('player_name_resolved_and_address_form_allowed')
    return set(g.get('requires',[]))<=supported

def prepare(s,p,r,m,ctx,token,name,encounter=False):
    from dialogue_pack import eligible
    if ctx['channel'] not in ('call','meeting'):return None
    npc,hero=registers(s,p,r)
    rng=Random(f'{s.seed}:{ctx["week"]}:{ctx["count"]}:{p["id"]}:{ctx["channel"]}')
    count=ctx['count'];history=m.get('editorial_cooldowns') or {}
    recent_topics=m.get('editorial_topics') or []
    seen=set(ctx.get('recent',[])[-12:])
    def cooled(group,span):
        return count-history[group]<span if group in history else group in seen
    def clean(beats,reg,speaker):
        if any(b.get('register')!=reg or b.get('speaker')!=speaker for b in beats):raise ValueError('말투 데이터 불일치')
        lines=[b['text'].replace('{{player_name}}',name or '') for b in beats]
        if any('{{' in t or '}}' in t for t in lines):raise ValueError('미확정 이름')
        return lines
    pool=[]
    for g in DATA['graphs']:
        if not guards(g,s,p,r,ctx,name) or (cooled(g.get('cooldown_group',g['id']),g.get('cooldown_sessions',3) or 3) or (g.get('topic_variant_group') and cooled('variant:'+g['topic_variant_group'],3))):continue
        try:
            nodes=[]
            for n in g['nodes']:
                choices=[dict(id=c['id'],label=' '.join(clean(c['player'],hero,'player')),response=clean(c['npc_response'],npc,'npc'),next=c['next_node']) for c in n['choices']]
                nodes.append(dict(id=n['id'],lines=clean(n['npc'],npc,'npc'),choices=choices))
            pool.append(dict(id=g['id'],topic=g['topic'],entry=g['entry'],nodes=nodes,group=g.get('cooldown_group',g['id']),special=True,variant=g.get('topic_variant_group'),cooldown=g.get('cooldown_sessions',3)))
        except (ValueError,KeyError):continue
    special=pool[:];pool=[]
    for x in DATA['leads']:
        if x['beats'][0]['register']!=npc or cooled(x.get('cooldown_group',x['id']),8):continue
        if not any(eligible(v,ctx) for v in x['source_meta']):continue
        # Do not infer NPC preferences: use only curated observations and matching metadata.
        if x.get('fact_policy')!='general_observation_only':continue
        try:lines=clean(x['beats'],npc,'npc')
        except ValueError:continue
        matching=[v for v in DATA['observations'] if v['topic']==x['topic'] and v['register']==npc and eligible(v['source_meta'],ctx) and not cooled(v.get('cooldown_group',v['id']),8)]
        choices,follow_nodes=continuation(x,hero,npc)
        observation=None
        if matching:
            v=rng.choice(matching)
            try:
                response=clean(v['beats'],npc,'npc')
                choices.append(dict(id='more',label='계속 듣기',silent=True,response=response,next='topic_or_soft_end'))
                observation=v.get('cooldown_group',v['id'])
            except ValueError:pass
        pool.append(dict(id=x['id'],topic=x['topic'],entry='start',nodes=[dict(id='start',lines=lines,choices=choices)]+follow_nodes,group=x.get('cooldown_group',x['id']),special=False,cooldown=8,observation=observation,work=any(v.get('category')=='job' and eligible(v,ctx) for v in x['source_meta'])))
    # Select distinct topics; bias special NPCs and hobbies but allow everyday subjects.
    rng.shuffle(pool);rng.shuffle(special)
    hobbies=p.get('hobbies') or []
    recent_labels={x['topic'] for x in recent_topics if count-x['count']<3}
    pool.sort(key=lambda q: (q['topic'] in recent_labels, 0 if any(h in q['topic'] for h in hobbies if isinstance(h,str)) else 1 if q['topic'] in ('식사','날씨','주말','휴식','하루 일과','일상 계획','수면','쇼핑','이동·교통') else 2))
    special.sort(key=lambda q: q['topic'] in recent_labels)
    candidates=[]
    limit=2 if identity(p) in ('ST_CICI','ST_ARIANA','ST_INES','ST_VALERIA') else 1
    for q in special:
        if len(candidates)>=limit:break
        if all(v['topic']!=q['topic'] and (not q.get('variant') or v.get('variant')!=q['variant']) for v in candidates):candidates.append(q)
    for q in pool+special:
        if len(candidates)>=5:break
        if all(v['topic']!=q['topic'] and (not q.get('variant') or v.get('variant')!=q['variant']) for v in candidates):candidates.append(q)
    if special and rng.random()>=.60:
        common=next((i for i,q in enumerate(candidates) if not q['special']),None)
        if common is not None:candidates.insert(0,candidates.pop(common))
    if ctx.get('policy') in ('work','mixed'):
        # Keep professional topics dominant and never fall back to leisure when job records are missing.
        work=[q for q in pool if q.get('work')]
        group=p.get('group');job=str(ctx.get('job') or p.get('job') or '업무')
        role_topics={
            'PLY':['경기 준비','팀 훈련','전술 협력'],'WFC':['경기 준비','훈련 계획','경기 분석'],
            'CLUB':['선수단 운영','훈련 방향','경기 준비'],'AGT':['계약 조건','이적 계획','커리어 관리'],
            'DOC':['현재 몸 상태','훈련 후 회복','부상 예방'],'LAW':['계약 검토','업무 계획','위험 관리'],
            'BIZ':['사업 계획','투자 검토','업무 일정'],'MED':['경기 인터뷰','취재 일정','기사 내용'],
            'TUT':['학습 계획','수업 진행','학습 목표'],'MOD':['촬영 일정','업무 준비','프로젝트'],
            'ACT':['촬영 일정','작품 준비','업무 계획'],'SNG':['공연 준비','연습 일정','음악 활동']}
        topics=role_topics.get(group,[job+' 업무 계획',job+' 일정',job+' 진행 방향'])
        if '자산' in job or '재무' in job:topics=['자산 현황','투자 계획','재무 관리']
        if '감독' in job:topics=['선발 및 출전','전술 방향','경기력']
        if '영양' in job:topics=['식단 구성','훈련 영양','회복 식사']
        for idx,topic in enumerate(topics):
            if any(q['topic']==topic for q in work):continue
            key='role_work_'+str(idx)+'_'+str(group)
            question=f'{topic}에 대해 어떤 부분부터 확인할까?' if npc=='casual' else f'{topic}에 대해 어떤 부분부터 확인할까요?'
            choices=[
                dict(id='details',label='현재 상황부터 확인하고 싶습니다.',response=['좋습니다. 현재 상황을 기준으로 검토해 보죠.'],next='topic_or_soft_end'),
                dict(id='priority',label='우선순위를 정하고 싶습니다.',response=['그럼 먼저 필요한 항목부터 정리해 봅시다.'],next='topic_or_soft_end'),
                dict(id='later',label='다음에 자세히 논의하겠습니다.',response=['알겠습니다. 준비되시면 다시 이야기하죠.'],next='topic_or_soft_end')]
            if npc=='casual':
                for option,response in zip(choices,['좋아. 현재 상황부터 살펴보자.','그래, 필요한 항목부터 정리해 보자.','알았어. 준비되면 다시 얘기하자.']):option['response']=[response]
            if hero=='casual':
                for option,label in zip(choices,['현재 상황부터 확인하고 싶어.','우선순위를 정하고 싶어.','다음에 자세히 얘기하자.']):option['label']=label
            work.append(dict(id=key,topic=topic,entry='start',nodes=[dict(id='start',lines=[question],choices=choices)],group=key,special=False,work=True,cooldown=3))
        # Up to five offered topics, at most one personal topic for a close professional.
        seen_topics=set();unique=[]
        for q in work:
            if q['topic'] not in seen_topics:unique.append(q);seen_topics.add(q['topic'])
        personal=[q for q in candidates if not q.get('work')]
        candidates=unique[:4]+(personal[:1] if ctx.get('policy')=='mixed' else [])
    if not candidates:return None
    greeting=('어? 여기서 다 보네!' if npc=='casual' else '어, 여기서 뵙네요!') if encounter else ('여보세요? 무슨 일이야?' if npc=='casual' else '여보세요? 무슨 일이세요?') if ctx['channel']=='call' else ('왔어? 반가워.' if npc=='casual' else '오셨어요? 반가워요.')
    end=dict(npc='응, 다음에 봐.' if npc=='casual' else '네, 다음에 봐요.',player='나 이제 가 봐야겠다. 다음에 얘기하자.' if hero=='casual' else '저 이제 가 봐야겠어요. 다음에 또 얘기해요.')
    if ctx['channel']=='call':
        end=dict(npc='응, 또 연락해.' if npc=='casual' else '네, 또 연락해요.',player='나 이제 끊어야겠다. 다음에 얘기하자.' if hero=='casual' else '저 이제 끊어야겠어요. 다음에 또 얘기해요.')
    opens=['그냥 안부가 궁금해서.' if hero=='casual' else '그냥 안부가 궁금해서요.','잠깐 얘기할까?' if hero=='casual' else '잠깐 얘기할까요?']
    replies=['아, 그냥 전화한 거구나. 반갑네.' if npc=='casual' else '아, 반갑네요. 전화해 주셔서 고마워요.','응, 무슨 얘기 할까?' if npc=='casual' else '네. 무슨 얘기 할까요?']
    if ctx['channel']!='call':
        opens=['잘 지냈어?' if hero=='casual' else '잘 지내셨어요?','잠깐 얘기할까?' if hero=='casual' else '잠깐 얘기할까요?']
        replies=['응. 너는?' if npc=='casual' else '네. 요즘 어떠세요?','좋아. 무슨 얘기 할까?' if npc=='casual' else '네. 무슨 얘기 할까요?']
        if encounter:
            opens=['어, 안녕! 여기서 보네.' if hero=='casual' else '어, 안녕하세요! 여기서 뵙네요.']
            replies=['그러게! 잠깐 얘기하다 갈래?' if npc=='casual' else '그러게요! 잠깐 이야기하고 가실래요?']
    # Opening replies lead into a topic selection without automatically speaking for the player.
    if ctx['channel']!='call' and not encounter:
        replies[0]='응, 별일 없었어. 만나서 좋다.' if npc=='casual' else '네, 별일 없었어요. 만나서 반가워요.'
    if encounter:replies=['그러게! 반갑다.' if npc=='casual' else '그러게요! 반가워요.']
    incoming=dict(greeting='여보세요? 지금 통화 괜찮아?' if npc=='casual' else '여보세요? 지금 통화 괜찮으세요?',openings=['응, 무슨 일이야?' if hero=='casual' else '네, 무슨 일이세요?'],reply='그냥 잘 지내나 궁금해서 전화했어.' if npc=='casual' else '그냥 잘 지내시는지 궁금해서 전화했어요.')
    if ctx.get('policy')=='work':
        opens=['업무에 관해 잠깐 이야기하고 싶어.' if hero=='casual' else '업무에 관해 잠깐 이야기하고 싶습니다.']
        replies=['응, 어떤 부분부터 이야기할까?' if npc=='casual' else '네, 어떤 부분부터 이야기할까요?']
        incoming=dict(greeting='안녕하세요. 업무 관련해서 연락드렸습니다.',openings=['네, 말씀해 주세요.'],reply='오늘 확인할 업무에 대해 이야기해 보죠.')
    public=dict(scene='pack',editorial=True,pack_token=token,greeting=greeting,openings=opens,incoming=incoming,opening_replies=replies,topics=candidates,closing=end,max_topics=3)
    return dict(ctx=ctx,token=token,editorial=public,player_name=name,relation_snapshot={k:r.get(k) for k in ('intimacy','trust','conflict','status','romance_interest','active')}),public
def resolve(s,p,r,m,x,body,ctx):
    if any(r.get(k)!=val for k,val in x.get('relation_snapshot',{}).items()):raise ValueError('관계가 변경되어 대화를 다시 열어 주세요.')
    v=x['editorial'];submitted=body.get('editorial_paths')
    if not isinstance(submitted,list) or len(submitted)>v['max_topics']:raise ValueError('대화 경로 오류')
    topics={t['id']:t for t in v['topics']};used=set();records=[]
    for item in submitted:
        if not isinstance(item,dict) or item.get('id') not in topics or item['id'] in used:raise ValueError('대화 주제 오류')
        t=topics[item['id']];used.add(t['id']);nodes={n['id']:n for n in t['nodes']};node=t['entry']
        choices=item.get('choices')
        if not isinstance(choices,list) or len(choices)>20:raise ValueError('대화 선택 오류')
        for choice in choices:
            if node not in nodes:raise ValueError('종료된 대화')
            c=next((c for c in nodes[node]['choices'] if c['id']==choice),None)
            if not c:raise ValueError('대화 선택 오류')
            node=c['next']
        records.append(t)
    cooldowns=m.setdefault('editorial_cooldowns',{});recent=m.setdefault('editorial_topics',[])
    for t in records:
        remember(m,s.day,t['group'],'editorial',None,'neutral')
        cooldowns[t['group']]=ctx['count']
        if t.get('variant'):cooldowns['variant:'+t['variant']]=ctx['count']
        if t.get('observation') and any(item['id']==t['id'] and 'more' in item['choices'] for item in submitted):
            cooldowns[t['observation']]=ctx['count']
        recent.append(dict(topic=t['topic'],count=ctx['count']))
    m['editorial_cooldowns']={k:v for k,v in cooldowns.items() if ctx['count']-v<16}
    m['editorial_topics']=recent[-24:]
    # No answer-specific scoring: existing engine's neutral contact baseline, once per session.
    delta=evaluate(p,r,meeting=ctx['channel']=='meeting') if records else {}
    return v['closing']['npc'],delta,dict(scene='pack',matched=True,pack_version='stage4e-preview3',dialogue_ids=[t['id'] for t in records],editorial_result=True)
