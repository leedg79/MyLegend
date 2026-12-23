"""Preview then confirm an existing professional operation. No new job handlers."""
import hashlib
import staff_world, people_world, social_world as sw
import social_progress as progress

GOAL_KINDS={'meeting','analysis','lesson','language_check'}


def preview(d,c,source,ident,kind):
    if source not in ('staff','people'):raise ValueError('업무 종류 오류')
    s=c.social_state();r,m=sw.person(sw.state(d),s,ident)
    public=staff_world.public(d,c) if source=='staff' else people_world.public(d,c)
    menu=public['menus'].get(ident, {})
    items=menu.get('items',[]) if source=='staff' else menu
    entry=next((x for x in items if x['kind']==kind),None)
    if not entry:raise ValueError('현재 가능한 업무가 아닙니다')
    if entry['wait']:raise ValueError(f"{entry['wait']}주 뒤에 다시 요청할 수 있습니다")
    token=hashlib.sha256(f'{c.growth_seed}:{c.week}:{sw.state(d)["serial"]}:{source}:{ident}:{kind}'.encode()).hexdigest()[:24]
    label=entry['label'].split(' (')[0]
    options=[dict(id='execute',label='상담·요청을 진행하겠습니다.'),dict(id='cancel',label='지금은 진행하지 않겠습니다.')]
    if kind in GOAL_KINDS and not s.story_restricted and not s.injured:
        options.insert(1,dict(id='goal',label='상담하고 실천할 목표도 제안해 주세요.'))
    text=f'{label}에 관해 어떤 방향으로 진행하시겠어요?'
    if r.get('respect',0)>=65:text=f'{label}에 대해 구체적인 상황을 함께 검토해 보죠.'
    if kind=='invite':
        text='이번 주 경기, 시간 되면 보러 올래요?'
        options=[dict(id='execute',label='경기 초대하기'),dict(id='cancel',label='다음에 초대하기')]
    if kind=='meeting':
        rating,count=staff_world._recent_form(c)
        text=(f'최근 {count}경기 평균 평점은 {rating}입니다. ' if count else '아직 실전 기록이 충분하지 않습니다. ')+text
    beats=[]
    if kind!='invite':
        p=s.profile(ident)
        from editorial_dialogue import identity
        from editorial_data import DATA
        graph=None
        if source=='people' and p.get('group')=='AGT' and s.contracts.get('agent')==ident:
            if kind=='market_probe':
                beats=['어떤 팀이든 이름만 보고 결정할 필요는 없어요.','가서 어떤 역할을 맡을 수 있는지부터 볼게요.']
                options=[dict(id='execute',label='네, 시장 상황부터 알아봐 주세요.'),dict(id='cancel',label='아직은 이적 생각이 없어요.')]
                if identity(p)=='ST_WERNER':graph='SPN.werner.offers'
            elif kind=='renewal_talk':
                beats=['연봉만 보고 결정할 수는 없어요.','계약 기간과 출전 기회도 같이 확인할게요.']
                options=[dict(id='execute',label='네, 세부 조건은 잘 조율해 주세요.'),dict(id='cancel',label='지금은 계약 얘기 안 할게요.')]
                if identity(p)=='ST_WERNER':graph='SPN.werner.contract'
        elif source=='staff':
            role=menu.get('role')
            if role=='manager' and kind=='meeting' and identity(p)=='ST_JAVIER' and (p.get('age') or 0)>s.age:graph='SPN.guillermo.growth'
            elif role=='director' and kind=='renewal' and identity(p)=='ST_DIRECTOR':graph='SPN.herrera.contract'
            elif role=='owner' and kind=='renewal' and identity(p)=='ST_OWNER':graph='SPN.owner.future'
        if graph and not s.story_restricted and isinstance(p.get('age'),int):
            g=next((g for g in DATA['graphs'] if g['id']==graph),None)
            if g:beats=[b['text'].replace('{{player_name}}',c.name) for b in g['nodes'][0]['npc']]
    return dict(token=token,source=source,person=ident,kind=kind,label=label,text=text,beats=beats,choices=options)


def execute(d,c,body,scouting):
    x=preview(d,c,body.get('source'),body.get('id'),body.get('kind'))
    decision=body.get('decision')
    if body.get('token')!=x['token'] or decision not in {a['id'] for a in x['choices']} or decision=='cancel':raise ValueError('업무 선택이 변경되었습니다. 다시 열어 주세요.')
    import v36
    v36.before_action(d,c,x['source'],body)
    if x['source']=='staff':result=staff_world.act(d,c,body,scouting)
    else:result=people_world.act(d,c,body)
    # Querying or refusing an offer itself does not count as agreement.
    if decision=='goal' and result.get('outcome') not in ('불가','거절','부상 중','시간 부족'):
        goal=progress.goal_offer(d,c,x['person'],x['kind'])
        if goal:result['goal_id']=goal['id']
    return result
