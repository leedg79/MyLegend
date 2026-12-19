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
    return dict(person=p['id'],week=week,day=s.day,channel=channel,age=s.age,npc_age=p.get('age'),group=p.get('group'),job=p.get('job'),intimacy=r.get('intimacy',0),trust=r.get('trust',0),respect=r.get('respect',0),status=r.get('status'),romantic=romance_allowed(s,p) and not s.story_restricted,story=bool(s.story_restricted),recent=[x['id'] for x in m.get('dialogue_used',[]) if 'id' in x],hobbies=p.get('hobbies') or [],count=m.get('event_count',len(m.get('events',[]))))


def eligible(meta,ctx):
    if meta.get('category') not in CATEGORIES or ctx['channel'] not in meta.get('channels',[]):return False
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


def line(value, register):
    if not isinstance(value,dict):raise ValueError('대화 말투 데이터 오류')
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
    choices=rec['choices']; opening=line(rec['opening'],npc_reg)
    if not isinstance(choices,list) or not 2<=len(choices)<=4:raise ValueError('대화 선택지 수 오류')
    answers=[];ids=set()
    for x in choices:
        if not ID.fullmatch(x['id']) or x['id'] in ids:raise ValueError('중복 선택지')
        ids.add(x['id']);attitude=x.get('attitude','neutral')
        if attitude not in ATTITUDES:raise ValueError('대화 태도 태그 오류')
        answers.append(dict(id=x['id'],label=line(x['text'],hero_reg),reaction=line(x['reaction'],npc_reg),stance=x.get('stance'),attitude=attitude))
    token=hashlib.sha256(json.dumps([ctx['person'],week,ctx['count'],channel,raw],ensure_ascii=False).encode()).hexdigest()[:24]
    _preview=dict(token=token,ctx=ctx,version=version,id=ident,topic=meta.get('topic',ident),answers=answers,opening=opening)
    return dict(scene='pack',lines=[opening],choices=[dict(id=x['id'],label=x['label']) for x in answers],pack_token=token)


def resolve(s,p,r,m,week,body,meeting):
    if body.get('scene')!='pack':return None
    x=_preview
    channel='meeting' if meeting else 'call'
    ctx=context(s,p,r,m,week,channel)
    if not x or body.get('pack_token')!=x['token'] or any(ctx[k]!=x['ctx'][k] for k in ('person','week','count','channel')):
        raise ValueError('대화가 변경되었습니다. 다시 열어 주세요.')
    selected=next((a for a in x['answers'] if a['id']==body.get('choice')),None)
    if selected is None:raise ValueError('대화 선택 오류')
    delta=evaluate(p,r,stance=selected['stance'],attitude=selected['attitude'],meeting=meeting,topic=x['topic'])
    remember(m,s.day,x['id'],selected['id'],selected['stance'],selected['attitude'])
    return selected['reaction'],delta,dict(scene='pack',choice=selected['id'],pack_version=x['version'],dialogue_id=x['id'],matched=True)
