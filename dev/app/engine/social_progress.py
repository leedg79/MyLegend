"""Bounded social state, relationship traits and professional objectives.
All state lives in the existing social_world and career sections.
The initial tuning values are deliberately small and kept here for review.
"""
from datetime import date
from math import isfinite

VALUES = {'achievement':'성취', 'stability':'안정', 'empathy':'공감', 'autonomy':'자율'}
TRAITS = {'friendship':'친구 같은 연애', 'passionate':'열정적 연애', 'independent':'독립적 연애',
          'stable':'안정적 연애', 'growth':'동반 성장 관계', 'committed':'장기 헌신 관계',
          'nonexclusive':'비독점적 교제', 'strained':'갈등 조율 필요'}
ROMANTIC = {'썸','파트너','연인','동거','약혼','배우자'}
LIMITS = dict(events=48, used=64, impressions=8, terminal=80)


def number(x, default=50):
    return max(0, min(100, x)) if isinstance(x,(int,float)) and not isinstance(x,bool) and isfinite(x) else default


def affinity(p, k):
    return number((p.get('adult_personality_fixed') or {}).get(k))


def label(p, r):
    a,t,v,g = [number(r.get(k),0) for k in ('intimacy','trust','respect','conflict')]
    if r.get('status') in ROMANTIC:
        if g >= 35 and t < 60: return TRAITS['strained']
        if r['status']=='파트너': return TRAITS['nonexclusive']
        scores = {'friendship': .6*a + .4*t, 'passionate': .5*affinity(p,'affection') + .3*affinity(p,'initiative') + .2*number(r.get('romance_interest'),30 if r.get('status') in ROMANTIC else 0),
                  'independent': .7*affinity(p,'independence') + .3*v, 'stable': .7*t+.3*(100-g),
                  'growth': .55*v+.45*number((p.get('values') or {}).get('성취')),
                  'committed': .4*t+.3*affinity(p,'marriage')+.3*affinity(p,'family')}
        return TRAITS[max(scores,key=scores.get)]
    if g >= 35: return '갈등 관계'
    if a >= 75 and t >= 70: return '깊은 유대'
    if v >= 65 and a < 50: return '전문적 존중'
    if a >= 60 and t < 40: return '친근하지만 신뢰 부족'
    if t >= 65: return '신뢰 관계'
    return '친근한 관계' if a >= 40 else '아직 알아가는 사이'


def contact_weight(p,r):
    return max(.08,(.6 + number(r.get('intimacy'),0)/50 + number(r.get('trust'),0)/250) * (1-number(r.get('conflict'),0)/125) * (.8+affinity(p,'initiative')/250))



def preferred_topics(p,r,allowed):
    """Influence NPC-initiated invitations, without removing available choices."""
    kind=label(p,r)
    preferred={TRAITS['friendship']:('cafe','hobby','lunch'),TRAITS['passionate']:('date','dinner'),TRAITS['independent']:('cafe','hobby'),TRAITS['stable']:('dinner','family','lunch'),TRAITS['growth']:('training','advice','lunch'),TRAITS['committed']:('family','dinner'),TRAITS['nonexclusive']:('cafe','date'),TRAITS['strained']:('cafe',),'전문적 존중':('advice','contract','training'),'신뢰 관계':('advice','lunch')}.get(kind,())
    return [2.5 if t in preferred else 1 for t in allowed]

def evaluate(p, r, *, stance=None, attitude='neutral', matched=None, meeting=False, topic=None):
    """Different opinions are not a breach of trust. Unknown tags stay neutral."""
    d = {'intimacy': .65 if meeting else .35, 'trust': 0., 'respect': 0., 'conflict': 0.}
    if stance in VALUES:
        v = number((p.get('values') or {}).get(VALUES[stance]))
        d['intimacy'] += (v-50)/100
    if matched is True: d['intimacy'] += .65
    if matched is False: d['intimacy'] -= .15
    if topic and any(h and h in topic for h in (p.get('hobbies') or []) if isinstance(h,str)): d['intimacy'] += .35
    if attitude == 'empathy': d['intimacy'] += .6
    elif attitude in ('respect','listen'): d['respect'] += .55; d['trust'] += .15
    elif attitude in ('honesty','responsibility'): d['trust'] += .55
    elif attitude == 'rude': d.update(intimacy=-1.5,trust=-.7,respect=-.8,conflict=2.)
    elif attitude in ('boundary','decline'): d.update(intimacy=0.,trust=0.,respect=0.)
    return {k:round(v,2) for k,v in d.items() if v}


def remember(m, day, ident, answer, stance=None, attitude=None):
    if ident:
        used=m.setdefault('dialogue_used',[])
        used[:]=[x for x in used if x.get('id')!=ident]
        used.append(dict(id=ident,answer=answer,day=day)); del used[:-LIMITS['used']]
    key=stance if stance in VALUES else attitude if attitude in ('respect','listen','honesty','responsibility','empathy','rude') else None
    if key:
        impressions=m.setdefault('impressions',{})
        row=impressions.get(key,{});impressions[key]=dict(samples=min(30,row.get('samples',0)+1),day=day)
        if len(impressions)>LIMITS['impressions']:
            del impressions[min(impressions,key=lambda x:impressions[x]['day'])]


def compact(w, week):
    for m in w.get('people',{}).values():
        events=m.get('events') or []
        m.setdefault('event_count',len(events))
        # Preserve all consequential specialist/relationship outcomes in condensed form,
        # plus the latest ordinary events needed by the dialogue selector.
        old=events[:-LIMITS['events']]
        important=[e for e in old if e.get('kind') in ('proposal','interest','partner','confess','cohabit','propose','marry','breakup','mission_complete','mission_failed','appointment_missed')]
        if important:
            summary=m.setdefault('milestones',[])
            summary.extend({k:e[k] for k in ('id','day','kind','text') if k in e} for e in important)
            del summary[:-24]
        if old: m['events']=events[-LIMITS['events']:]
        if 'dialogue_used' in m: del m['dialogue_used'][:-LIMITS['used']]
    for key,statuses in [('inbox',{'pending'}),('appointments',{'booked'}),('missions',{'active','offered'})]:
        rows=w.get(key,[]); terminal=[x for x in rows if x.get('status') not in statuses]
        keep={x.get('id') for x in terminal[-LIMITS['terminal']:]}
        discarded=[x for x in terminal if x.get('id') not in keep]
        if discarded:
            counts=w.setdefault('archive_counts',{}).setdefault(key,{})
            for x in discarded:
                status=x['status'];counts[status]=counts.get(status,0)+1
        w[key]=[x for x in rows if x.get('status') in statuses or x.get('id') in keep]


def goal_offer(d,c,person,kind):
    """Use existing missions. Only offer metrics that the current engine measures."""
    import social_world as sw
    s=c.social_state()
    if s.story_restricted or s.injured: return None
    if kind not in ('meeting','analysis','lesson','language_check'): return None
    w=sw.state(d)
    if any(m['status'] in ('active','offered') and m['person']==person and m.get('kind')=='professional_goal' for m in w['missions']): return None
    if sum(m.get('kind')=='professional_goal' and m['status'] in ('active','offered') for m in w['missions'])>=3: return None
    if kind=='language_check':
        # Language is a real cumulative attribute; no target for a mastered language.
        from social import LANG
        language=LANG.get(s.location or s.country)
        current=s.languages.get(language,0)
        if not language or current>=100: return None
        metric='language'; target=min(5,100-current); title='현지 언어 실력 향상'; weeks=8
        extra=dict(language=language,baseline=current)
    elif kind in ('analysis','lesson'):
        import staff_world
        role=staff_world.role_of(s,person,c.social_club_id)
        attrs=[k for k in staff_world.DOMAIN.get(role,()) if k in c.attributes and c.attributes[k]<100]
        if not attrs: return None
        attr=min(attrs,key=lambda k:c.attributes[k]);metric='attribute';target=min(2,100-c.attributes[attr]);title=staff_world.ATTR_KO.get(attr,attr)+' 향상';weeks=6
        extra=dict(attribute=attr,baseline=c.attributes[attr],club_at_accept=c.social_club_id)
    else:
        metric='sessions';target=24;title='감독과 합의한 꾸준한 훈련';weeks=4;extra=dict(club_at_accept=c.social_club_id)
    m=dict(id=sw.uid(w),kind='professional_goal',source=kind,person=person,title=title,description=f'{title} · {target:g} '+('회' if metric=='sessions' else '점'),metric=metric,target=target,progress=0,deadline=c.week+1,duration=weeks,status='offered',reward=0, reward_tp=100,reward_trust=3,reward_respect=2,fail_trust=-1 if metric=='sessions' else 0,**extra)
    w['missions'].append(m);return m


def accept_goal(m,c,s,week):
    if m.get('club_at_accept') and m['club_at_accept']!=c.social_club_id: raise ValueError('소속이 변경되어 목표를 다시 협의해야 합니다')
    if m['metric']=='attribute':
        m['baseline']=c.attributes[m['attribute']]
        if m['baseline']+m['target']>100:raise ValueError('이미 성장하여 목표를 다시 협의해야 합니다')
    elif m['metric']=='language':
        m['baseline']=s.languages.get(m['language'],0)
        if m['baseline']+m['target']>100:raise ValueError('이미 성장하여 목표를 다시 협의해야 합니다')
    m.update(status='active',accepted_week=week,deadline=week+m['duration'],last_credit_week=week,injury_weeks=0)


def progress_goal(d,c,s,m,week,sessions):
    import social_world as sw
    if m['status']!='active' or m.get('last_credit_week',-1)>=week: return
    m['last_credit_week']=week
    rel=s.relationships.get(m['person'],{})
    if not rel.get('active') or (m.get('club_at_accept') and m['club_at_accept']!=c.social_club_id):
        m.update(status='excused',finished_week=week,result='소속 또는 담당자 변경');return
    if week<=m['deadline']:
        if s.injured or (d.get('body',{}).get('last_week') or {}).get('injury_days',0) or (d.get('body',{}).get('last_week') or {}).get('injuries'): m['injury_weeks']+=1
        if m['metric']=='sessions': m['progress']=min(m['target'], m['progress']+max(0,sessions))
        elif m['metric']=='attribute': m['progress']=min(m['target'],max(0,c.attributes[m['attribute']]-m['baseline']))
        elif m['metric']=='language': m['progress']=min(m['target'],max(0,s.languages.get(m['language'],0)-m['baseline']))
    if m['progress']>=m['target']:
        m.update(status='complete',finished_week=week,result='합의 목표 달성')
        if not m.get('reward_paid'):
            c.training_points+=m['reward_tp']; sw.change(rel,trust=m['reward_trust'],respect=m['reward_respect']);m['reward_paid']=True
        sw.record(sw.state(d),s,m['person'],'mission_complete',m['title']+' 완료')
    elif week>=m['deadline']:
        excused=m.get('injury_weeks',0)>0 or s.injured
        m.update(status='excused' if excused else 'failed',finished_week=week,result='부상으로 수행 기회 제한' if excused else '합의 목표 미달')
        if not excused and not m.get('penalty_paid'):
            if m['fail_trust']: sw.change(rel,trust=m['fail_trust'])
            m['penalty_paid']=True
        sw.record(sw.state(d),s,m['person'],'mission_failed',m['title']+' · '+m['result'])
