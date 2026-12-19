"""Persistent compact inbox projection. Action handlers remain the single source of truth."""
import hashlib,json,re
from decimal import Decimal, ROUND_HALF_UP

def display_text(value):
    return re.sub(r"(?<![A-Za-z0-9.])[-+]?\d+\.\d{2,}(?![A-Za-z0-9.])", lambda m: str(Decimal(m.group()).quantize(Decimal("0.1"), rounding=ROUND_HALF_UP)), str(value or ""))
from datetime import date,timedelta

def key(kind,*parts):
    return kind+'-'+hashlib.sha256(json.dumps(parts,ensure_ascii=False,sort_keys=True,default=str).encode()).hexdigest()[:20]

def state(d):
    return d.setdefault('inbox_center',{'rows':{},'active':{}})

def ordered(d):
    return sorted(state(d)['rows'].values(),key=lambda x:(x['week'],x['id']),reverse=True)

def page(d,offset=0,limit=120):
    items=ordered(d)
    return {'rows':items[offset:offset+limit],'total':len(items)}

def mark(d,id):
    row=state(d)['rows'].get(id)
    if not row:raise ValueError('없는 수신함 항목입니다')
    row['read']=True

def project(d,v):
    w=state(d);rows=w['rows'];active=w['active'];now=v['week'];today=date.fromisoformat(v['date']);seen=set()
    names={r['id']:r['name'] for r in v.get('relationships',[])}
    def name(i):return names.get(i,i or '시스템')
    def add(kind,ref,title,detail='',week=None,pending=False,source=None):
        wk=now if week is None else int(week)
        base=key(kind,ref)
        if pending:
            seen.add(base)
            ident=active.get(base)
            if not ident:
                ident=key(kind,ref,wk,len(rows))
                active[base]=ident
        else:ident=base
        if ident not in rows:
            rows[ident]={'id':ident,'kind':kind,'ref':ref,'title':display_text(title)[:180],'detail':display_text(detail)[:1200],
                         'week':wk,'date':(today-timedelta(days=7*(now-wk))).isoformat(),'read':False,'status':'pending' if pending else 'notice'}
        row=rows[ident]
        if pending:
            row.update(title=display_text(title)[:180],detail=display_text(detail)[:1200],status='pending')
        if source is not None:row['source']=source
    m=v.get('career_market') or {};sw=v.get('social_world') or {};lw=v.get('life_world') or {};st=v.get('story') or {}
    for x in sw.get('inbox',[]):add('contact',x['id'],name(x['person'])+' · '+{'call':'전화','meet':'만남 요청','text':'문자','proposal':'관계 제안'}.get(x['kind'],'연락'),str(x.get('topic','')),x.get('week'),True)
    for x in sw.get('appointments',[]):add('appointment',x['id'],name(x['person'])+' · 만남 약속',f"{x['week']+1}주차 · {x.get('topic','')}",pending=True)
    for x in sw.get('missions',[]):
        if x['status'] in ('offered','active'):add('mission',x['id'],x['title'],x.get('description'),pending=True)
        elif x.get('finished_week') is not None and x['status'] != 'declined':
            detail=(x.get('result') or x.get('description') or '')+f"\n달성 {x.get('progress',0)} / {x.get('target',0)}"
            if x.get('reward_paid'):
                detail+=f"\n보상 TP +{x.get('reward_tp',0)}" if x.get('kind')=='professional_goal' else f"\n보상 SP +{x.get('reward',0)}"
            add('mission_result',x['id'],x['title']+' · '+{'complete':'완료','failed':'실패','excused':'면제','expired':'만료'}.get(x['status'],x['status']),detail,x['finished_week'])
    for x in m.get('agents',[]):add('agent',x['id'],x['name']+' · 에이전트 계약 제의',pending=True)
    if m.get('renewal'):
        terms='\n'.join(f"{label}: 주급 €{q.get('weekly_wage',0):,.0f} · {q.get('years','?')}년 · 계약금 €{q.get('signing',0):,.0f}" for label,q in zip(('성과급형','균형형','고정급형'),m['renewal'].get('options',[])))
        add('renewal',m['renewal'].get('club','renewal'),m.get('club','구단')+' · 계약 제의',terms,pending=True)
    if m.get('sponsor'):add('sponsor',m['sponsor'].get('brand','sponsor'),str(m['sponsor'].get('brand','스폰서'))+' · 후원 제안',f"연간 €{m['sponsor'].get('annual',0):,.0f}",pending=True)
    for x in m.get('offers',[]):add('transfer',x['club'],x['name']+' · 이적 제의',f"제시 이적료 €{x['fee']:,.0f}",pending=True)
    for x in lw.get('offers',[]):add('life_offer',[x['id'],x['activity']],x['name']+' · '+x['label'],x.get('job'),pending=True)
    for x in lw.get('referrals',[]):add('referral',x['id'],x['name']+' · 지인 소개',x.get('purpose'),pending=True)
    for x in (v.get('player_people') or {}).get('incoming',[]):add('player_intro',x['target'],x['name']+' · 선수 소개',x.get('via_name'),pending=True)
    e=(v.get('skill_progress') or {}).get('pending')
    if e:add('bond',e['id'],name(e['person'])+' · 인연 이벤트',f"완료 보상 {e['reward']} SP",pending=True)
    for q in (v.get('quests') or {}).get('quests',[]):
        if q['status'] in ('offered','active','waiting'):
            add('quest',q['id'],q['title'],q.get('giver_name'),q.get('week'),True)
        elif q.get('result') and q['result'].get('choice')!='decline':
            result=q['result']; detail=result.get('text') or ''
            wk=result.get('settled_week',result.get('week',max([z.get('week',q['week']) for z in q.get('log',[])] or [q['week']])))
            add('quest_result',[q['id'],wk],q['title']+' · 결과',detail,wk)
    for e in st.get('pending',[]):add('story',e['id'],e.get('title') or e['id'],'스토리 이벤트',pending=True)
    for e in st.get('notices',[]):add('story_notice',e['id'],e.get('title') or '스토리 알림','\n'.join(str(z.get('text','') if isinstance(z,dict) else z) for z in e.get('lines',[])))
    b=v.get('body') or {}
    if (b.get('retire_offer') or {}).get('status')=='pending':add('retire','advice','의료진 · 은퇴 권유','재활 또는 은퇴를 결정하세요.',pending=True)
    for x in m.get('events',[]):add('club_news',[x['week'],x['text']],x['text'],week=x['week'])
    for x in (v.get('media_world') or {}).get('batches',[]):
        add('article',[x['week'],x.get('type'),x.get('headline')],x.get('headline') or '언론 보도',x.get('article'),x['week'])
    last=v.get('last') or {}
    if last and last.get('week') is not None:
        detail=f"훈련 {last.get('sessions',0)}회 · 출전 {last.get('minutes',0):.1f}분"
        if last.get('gains'):detail+=' · 능력치 성장 '+str(sum(last['gains'].values()))
        matches=[m for m in (d.get('career') or {}).get('history',[])[-6:] if (today-timedelta(days=7)).isoformat()<m.get('date','')<=today.isoformat()]
        for m in matches:
            stt=m.get('stats') or {};detail+=f"\n{m.get('opponent','상대 팀')} {':'.join(map(str,m.get('score',[])))} · {m.get('minutes',0):.1f}분 · {stt.get('goals',0)}골 {stt.get('assists',0)}도움 · 평점 {stt.get('rating_sum','—')}"
        for f in (v.get('competitions') or {}).get('recent',[]):
            if not (today-timedelta(days=7)).isoformat()<f.get('date','')<=today.isoformat() or v['club'] not in (f.get('home'),f.get('away')) or any(m.get('date')==f['date'] for m in matches):continue
            detail+=f"\n{f.get('home')} {':'.join(map(str,f.get('score') or []))} {f.get('away')} · 출전 기록 없음"
        add('week',last['week'],'주간 훈련·경기 결과',detail,last['week'])
    for e in (v.get('hero_sys') or {}).get('log',[]):
        if e.get('text'):add('system_log',[e.get('week'),e.get('day'),e.get('kind'),e['text']],e['text'],week=e.get('week') if isinstance(e.get('week'),int) else now)
    for e in (v.get('reward_growth') or {}).get('history',[]):
        if isinstance(e.get('week'),int):add('reward',[e['week'],e.get('type'),e.get('tp'),e.get('rp')],str(e.get('type') or '보상')+' · '+('실패' if e.get('success') is False else '보상 기록'),f"TP {e.get('tp',0)} · RP {e.get('rp',0)}",e['week'])
    if lw.get('arrears',0)>0:add('system_log',['arrears',now],'생활비 미납',f"€{lw['arrears']:,.0f}")
    if lw.get('stress',0)>=70:add('system_log',['stress',now],'높은 스트레스',f"스트레스 {lw['stress']} · 휴식 필요")
    hist=v.get('ovr_hist') or []
    if len(hist)>=2 and isinstance(hist[-1],dict) and isinstance(hist[-2],dict):
        a,z=hist[-2].get('ovr'),hist[-1].get('ovr')
        if isinstance(a,(int,float)) and isinstance(z,(int,float)) and a!=z:add('system_log',['ovr',now],f"종합 능력치 {a} → {z}")
    cur=b.get('current')
    if cur:add('injury',[cur.get('start'),cur.get('injury'),cur.get('name'),cur.get('region')],'부상 및 회복 상태',str(cur.get('name') or cur.get('region') or '부상')+' · 남은 기간 '+str(cur.get('remaining','?'))+'일')
    for base,ident in list(active.items()):
        if base not in seen:
            if ident in rows:
                row=rows[ident];row['status']='closed'
                if not row.get('resolution'):
                    table={'contact':'inbox','appointment':'appointments','mission':'missions'}.get(row['kind'])
                    if table:
                        x=next((x for x in (d.get('social_world') or {}).get(table,[]) if x.get('id')==row['ref']),None)
                        if x:row['resolution']={'accepted':'수락','declined':'거절','complete':'완료','missed':'약속 불참','expired':'기한 만료','failed':'실패','excused':'수행 면제'}.get(x.get('status'),'종료')
            del active[base]
    for row in rows.values():
        row['detail']=display_text(row.get('detail'))
        row['title']=display_text(row.get('title'))
    # pending rows never excluded, archive history requested in pages.
    all_rows=ordered(d);recent=all_rows[:120];included={x['id'] for x in recent}
    recent.extend(x for x in all_rows if x['status']=='pending' and x['id'] not in included)
    return {'rows':recent,'total':len(all_rows),'unread':sum(not x['read'] for x in all_rows),'pending':len(active)}

def decline(d,c,ident):
    from dataclasses import asdict
    import career_market as cm
    row=state(d)['rows'].get(ident)
    if not row or row['status']!='pending':raise ValueError('이미 처리된 제안입니다')
    kind,ref=row['kind'],row['ref'];m=cm.market_state(d,c);s=c.social_state()
    if kind=='agent' and ref in s.offers.get('agent_offer',[]):
        s.offers['agent_offer'].remove(ref);c.update_social(s);d['career']=asdict(c)
    elif kind=='renewal' and m.get('renewal') and m['renewal'].get('club')==ref:m.pop('renewal')
    elif kind=='sponsor' and m.get('sponsor') and m['sponsor'].get('brand')==ref:m['sponsor']=None
    elif kind=='transfer' and (m['offers'].get(ref) or {}).get('status')=='offered':m['offers'][ref]['status']='declined'
    else:raise ValueError('현재 거절할 수 없는 제안입니다')
    row.update(read=True,status='closed',resolution='거절')

def handled(d,path,b):
    # Mark the exact source as read and record only actual successful action results.
    route={
      'social_inbox':('contact',b.get('id')), 'social_complete':('appointment',b.get('id')),
      'social_mission':('mission',b.get('id')), 'agent_accept':('agent',b.get('id')),
      'renew':('renewal',None), 'sponsor_accept':('sponsor',None),
      'transfer_accept':('transfer',b.get('club')), 'transfer_counter':('transfer',b.get('club')),
      'life_respond':('life_offer',[b.get('id'),b.get('activity')]),'life_referral':('referral',b.get('id')),
      'player_people':('player_intro',b.get('target')), 'bond_resolve':('bond',b.get('id')),
      'quest':('quest',b.get('id')), 'story':('story',b.get('event')), 'retire_advice':('retire',None)
    }.get(path)
    if not route:return
    kind,ref=route
    if path=='player_people' and b.get('kind')!='incoming':return
    if path=='story' and b.get('action')!='complete':return
    for ident in state(d)['active'].values():
        row=state(d)['rows'].get(ident)
        if not row or row['kind']!=kind or (ref is not None and row['ref']!=ref):continue
        row['read']=True
        if b.get('decision')=='decline' or b.get('accept') is False:row['resolution']='거절'
        elif path in ('social_complete','story'):row['resolution']='완료'
        elif path=='retire_advice':row['resolution']='은퇴 결정' if b.get('retire') else '재활 선택'
        elif path in ('renew','sponsor_accept','transfer_accept','agent_accept'):row['resolution']='승인'
        elif path in ('social_inbox','life_respond','life_referral','bond_resolve','player_people'):row['resolution']='수락'
