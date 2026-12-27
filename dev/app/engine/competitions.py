"""Chronological competition bridge. V44 remains read-only.
Generated fixtures, not historical draws. NPC scores use V44 season.play.
Cup draws and split leagues are advanced only from completed results.
"""
from datetime import date, timedelta
from collections import defaultdict
from random import Random
from hashlib import sha256
from functools import lru_cache
from season import Fixture, round_robin, standings, play
from calendar32 import slots, closest, evenly
from career_market import clubs, roster
from engine import FIELDS
from tactics import SHAPES, BASE_GROUP
from role_growth import score as role_score
from social import START
from engine import simulate
from tactics import Tactic

D=timedelta(days=1)
LEAGUES=tuple(sorted({c['league'] for c in clubs().values()}))
NAMES={'UCL':'챔피언스리그','UEL':'유로파리그','UECL':'콘퍼런스리그','ACL':'아시아 챔피언스리그','ENG1':'잉글랜드 1부','ESP1':'스페인 1부','KOR1':'K리그1'}
def seed(*args): return int.from_bytes(sha256(repr(args).encode()).digest()[:8],'big')
def name(t):
    from national_calendar import country_name
    return clubs().get(t,{}).get('name',country_name(t))
def year_for(day): return day.year if day.month>=7 else day.year-1
def initial_members():
    return {k:sorted((c['id'] for c in clubs().values() if c['league']==k),key=lambda t:(-clubs()[t]['rep'],t)) for k in LEAGUES}
def strength(t): return clubs().get(t,{}).get('rep',65)
def state(d): return d.setdefault('competitions',{'seasons':{},'last_day':START.isoformat(),'hero_matches':[]})
def add(s,code,day,h,a,stage='league',neutral=False,tier=2):
    f={'id':f'{s["year"]}:{code}:{day}:{h}:{a}:{tier}','competition':code,'date':str(day),'home':h,'away':a,'stage':stage,'neutral':neutral,'tier':tier,'score':None}
    s['fixtures'].append(f);return f
def round_dates(s,code,teams,days,stage='league',rounds=None,tier=2):
    for day,pairs in zip(days,rounds if rounds is not None else round_robin(teams)):
        for h,a in pairs:add(s,code,day,h,a,stage,tier=tier)
def rows(s,code,tier=2,stage=None): return [f for f in s['fixtures'] if f['competition']==code and f['tier']==tier and (stage is None or f['stage']==stage)]
def ranking(s,code,teams,tier=2,stage=None):
    result=standings(teams,[Fixture(code,date.fromisoformat(f['date']),f['home'],f['away'],score=tuple(f['score']) if f['score'] is not None else None) for f in rows(s,code,tier,stage) if f['home'] in teams and f['away'] in teams])
    split=s['splits'].get(code,{})
    if stage is None and split.get('groups'):
        group=split['groups'][0];result=[r for r in result if r['team'] in group]+[r for r in result if r['team'] not in group]
    return result
def draw(s,code,teams,days,two=False):
    teams=list(teams);Random(seed(s['year'],code)).shuffle(teams)
    s['cups'][code]={'days':[str(x) for x in days],'two':two,'teams':teams,'index':0,'stage':0,'winner':None,'ties':[]}
    next_round(s,code)
def next_round(s,code):
    c=s['cups'][code];ts=c['teams'];i=c['index']
    if len(ts)==1 and (not c.get('entries') or i>=len(c['entries'])):c['winner']=ts[0];return
    if c.get('entries') and i<len(c['entries']):ts=ts+c['entries'][i];c['teams']=ts
    if c.get('domestic'):
        if not (i==0 and c.get('group20')):Random(seed(s['year'],code,i)).shuffle(ts)
        target=c['targets'][i] if i<len(c['targets']) else len(ts)//2
        count=2*(len(ts)-target);c['byes']=ts[count:];ts=ts[:count]
    stage=str(len(c['teams']));double=c['two'] and len(ts)>2
    if len(c['teams'])==1:c['winner']=c['teams'][0];return
    c['ties']=[]
    for h,a in zip(ts[::2],ts[1::2]):
        fs=[add(s,code,c['days'][i],h,a,stage,len(ts)==2)]
        if double:fs.append(add(s,code,c['days'][i+1],a,h,stage))
        c['ties'].append([f['id'] for f in fs])
    c['index']+=1+int(double);c['stage']+=1

def domestic_draw(s,code,first,second,days,previous=None):
    from statistics import mean
    def ranked(ts):
        if previous:return list(ts)
        def ovr(t):
            vals=[role_score(dict(zip(FIELDS,a)), __import__('scouting').role_key(pos.split(',')[0])) for _,_,_,_,tier,pos,a in roster(t) if tier=='first']
            return mean(vals) if vals else 0
        return sorted(ts,key=lambda t:(-ovr(t),t))
    first,second=ranked(first),ranked(second)
    n=len(first)+len(second)
    if n==42 and len(first)==20:
        entries=[second[-12:],second[:-12],first[4:],first[:4]];targets=[6,8,12,8,4,2,1]
    elif n==20 and not second:
        ts=list(first);Random(seed(s['year'],code)).shuffle(ts)
        entries=[ts[:8]+ts[10:18]+ts[8:10]+ts[18:20]];targets=[12,8,4,2,1]
    else:
        power=1<<(n.bit_length()-1);entries=[first+second];targets=([power] if n!=power else [])+[power//(2**i) for i in range(1,power.bit_length())]
    s['cups'][code]=dict(days=[str(x) for x in days],two=False,teams=[],index=0,stage=0,winner=None,ties=[],entries=entries,targets=targets,domestic=True,group20=n==20 and not second)
    next_round(s,code)

def cwc_dates(y):return slots(date(y,6,1),date(y,7,20))[:3]

def build(y,members,previous=None):
    s={'year':y,'members':members,'fixtures':[],'cups':{},'groups':{},'splits':{},'finished':False}
    eu=slots(date(y,8,1),date(y+1,5,31));kr=slots(date(y+1,3,1),date(y+1,11,30)) # Korean season follows calendar year; initial KOR 2018 added separately below.
    windows=[]
    for yy,m in [(y,9),(y,11),(y+1,3),(y+1,9),(y+1,11)]:
        a=date(yy,m,1);ds=slots(a,a+14*D)[:4];windows.append((ds[0],ds[-1]))
    allowed=lambda ds:[d for d in ds if not any(a<=d<=b for a,b in windows)]
    pool=set(allowed(eu))
    def reserve(spec,pool):return sorted(closest(pool,date(y+(m<8),m,day),(2,3)) for m,day in spec)
    cont=reserve([(8,22),(9,20),(10,4),(10,25),(11,22),(12,6),(12,20),(1,17),(2,14),(2,28),(3,21),(4,4),(4,18),(5,2),(5,16)],pool)
    dom=reserve([(8,8),(9,27),(11,29),(1,10),(2,7),(4,25),(5,23)],pool)
    sec=reserve([(8,29),(10,11),(12,13),(1,24),(3,28)],pool)
    # Continental qualification uses previous league ranks when available, first season DB reputation otherwise.
    entrants=[t for k in LEAGUES if k.endswith('1') and k!='KOR1' for t in members[k][:4]]
    Random(seed(y,'continental')).shuffle(entrants)
    for j,code in enumerate(['UCL','UEL']+(['UECL'] if y>=2021 else [])):
        ts=entrants[j*12:(j+1)*12];ts+= [f'{code}-external-{i}' for i in range(32-len(ts))];groups=[ts[i:i+4] for i in range(0,32,4)]
        s['groups'][code]={'groups':groups,'days':[str(x) for x in cont[6:]],'done':False}
        for g in groups:round_dates(s,code,g,cont[:6],'group')
    for n in ('ENG','ESP','GER','ITA','FRA','NED','POR','SCO','TUR'):
        domestic_draw(s,n+'CUP',members[n+'1'],members.get(n+'2',[]),dom,previous)
    # Supercups use globally reserved slot, no collision with league/cup fixtures.
    scday=min(pool,key=lambda d:abs((d-date(y,8,1)).days));pool.remove(scday)
    for n in ('ENG','ESP','GER','ITA','FRA','NED','POR','TUR'):
        ts=members[n+'1'];a=ts[0];b=previous['cups'].get(n+'CUP',{}).get('winner') if previous else None
        if not b or b==a:b=ts[1]
        draw(s,n+'SC',[a,b],[scday])
    # Reserve a distinct UEFA supercup day.
    ud=min(pool,key=lambda d:abs((d-date(y,8,15)).days));pool.remove(ud)
    a=previous['cups'].get('UCL',{}).get('winner') if previous else None;b=previous['cups'].get('UEL',{}).get('winner') if previous else None
    draw(s,'UEFASC',[a or 'UCL-external-0',b or 'UEL-external-0'],[ud])
    for k in LEAGUES:
        if k=='KOR1':continue
        ts=members[k];split=k=='SCO1';rr=round_robin(ts);rr=rr+rr[:11] if split else rr
        days=evenly(sorted(pool),38 if split else len(rr),(5,6))
        round_dates(s,k,ts,days,rounds=rr)
        if split:s['splits'][k]={'days':[str(x) for x in days[33:]],'done':False}
    # KOR seasons use the starting calendar year, with July start treated as midseason in 2018.
    kr=slots(date(y,3,1),date(y,11,30));kp=set(kr)
    kw=[(slots(date(y,m,1),date(y,m,15))[0],slots(date(y,m,1),date(y,m,15))[3]) for m in (3,9,11)]
    kp={d for d in kp if not any(a<=d<=b for a,b in kw)}
    kp.difference_update(cwc_dates(y))
    kd=sorted(closest(kp,date(y,m,22),(2,3)) for m in (3,4,6,8,10));ad=sorted(closest(kp,date(y,m,15),(2,3)) for m in range(3,12))
    ts=members['KOR1'];domestic_draw(s,'KORCUP',ts,[],kd,previous);draw(s,'ACL',ts[:4]+[f'ACL-ext-{i}' for i in range(12)],ad,True)
    days=evenly(sorted(kp),38,(5,6));rr=round_robin(ts);round_dates(s,'KOR1',ts,days,rounds=rr+rr[:11]);s['splits']['KOR1']={'days':[str(x) for x in days[33:]],'done':False}
    return s

def advance_brackets(s):
    byid={f['id']:f for f in s['fixtures']}
    for code,g in s['groups'].items():
        fs=rows(s,code,stage='group')
        if not g['done'] and all(f['score'] is not None for f in fs):
            ranks=[ranking(s,code,group,stage='group') for group in g['groups']]
            ts=[r['team'] for rank in ranks for r in rank[:2]]
            power=1<<(len(ts)-1).bit_length()
            thirds=sorted((rank[2] for rank in ranks),key=lambda r:(r['Pts'],r['GF'],r['GD']),reverse=True)
            ts.extend(r['team'] for r in thirds[:power-len(ts)])
            g['done']=True;draw(s,code,ts,g['days'],g.get('two',True))
    for code,c in list(s['cups'].items()):
        if c['winner'] or not c['ties']:continue
        if not all(byid.get(i,{}).get('score') is not None for tie in c['ties'] for i in tie):continue
        winners=[]
        for tie in c['ties']:
            f=byid[tie[0]];h,a=f['home'],f['away'];x,z=f['score']
            if len(tie)==2:u,v=byid[tie[1]]['score'];x+=v;z+=u
            w=h if x>z else a if z>x else Random(seed(*tie)).choice([h,a])
            if x==z:byid[tie[-1]]['penalties']=w
            winners.append(w)
        c['teams']=winners+c.get('byes',[]);next_round(s,code)
    for k,g in s['splits'].items():
        if not g['done'] and all(f['score'] is not None for f in rows(s,k,stage='league')):
            ts=[r['team'] for r in ranking(s,k,s['members'][k])];g['done']=True;g['groups']=[ts[:6],ts[6:]]
            for group in g['groups']:round_dates(s,k,group,g['days'],'split',round_robin(group)[:5])

def next_members(s):
    m={k:[r['team'] for r in ranking(s,k,ts)] for k,ts in s['members'].items()}
    for n in ('ENG','ESP','GER','ITA','FRA','NED','POR','SCO','TUR','KOR'):
        a,b=n+'1',n+'2';
        if a not in m or b not in m:continue
        nmove=2 if n=='GER' else 3;m[a],m[b]=m[a][:-nmove]+m[b][:nmove],m[b][nmove:]+m[a][-nmove:]
    return m


def lineup_details(club,tier,formation):
    if club not in clubs():return None
    import player_stats as ps
    from story_engine import fixed
    if ps.ctx.get('fixture_day') and ps.ctx.get('d') is not None and not fixed._arm.get('fx'):
        from fitness_rotation import lineup
        rows=lineup(ps.ctx['d'],club,tier,formation,ps.ctx['fixture_day'])
        if rows:return rows
    pool=[(ident,positions.split(','),dict(zip(FIELDS,attrs)),player_name) for ident,player_name,_,_,t,positions,attrs in roster(club) if t==('youth','reserve','first')[tier]]
    selected=[]
    for position,role,_ in SHAPES[formation]:
        available=[p for p in pool if p[0] not in {x[0] for x in selected} and any(k in p[1] for k in (position,role,BASE_GROUP.get(role,role)))]
        if not available:return None
        selected.append(max(available,key=lambda p:role_score(p[2],role)))
    return tuple(selected)

@lru_cache(maxsize=2048)
def lineups(club,tier,formation):
    rows=lineup_details(club,tier,formation)
    return tuple(p[2] for p in rows) if rows else None

def simulate_fixture(f,c=None,tier=2,item_effects=None):
    h,a=f['home'],f['away'];key=seed(f['id']);q=(strength(h),strength(a))
    if c is None:
        z=Fixture(f['competition'],date.fromisoformat(f['date']),h,a,neutral=f['neutral']);play(z,{h:q[0],a:q[1]},key);f['score']=list(z.score);return None
    side=int(c.social_club_id==a);q= q if not side else q[::-1]
    if tier<2:q=tuple(max(35,v-(25 if tier==0 else 13)) for v in q)
    tactics=(Tactic(formation='4231'),Tactic(formation='4231')) if c.position=='AM' else None
    formation='4231' if c.position=='AM' else '433'
    actual=tuple(tuple(p[2] for p in rows) if rows else None for rows in (lineup_details(a if side else h,tier,formation),lineup_details(h if side else a,tier,formation)))
    import coach_match
    coach=coach_match.Coach(coach_match.plan(f,c.position,q))
    import match_session as ms
    from story_engine import fixed
    session=ms.current.get()
    interactive=session is not None and not fixed._arm.get("fx")
    use2d=bool(interactive and all(actual) and c.position!='GK')
    extra={}
    if interactive and not use2d:
        rows=lineup_details(c.social_club_id,tier,formation) if all(actual) else None
        lineup=[dict(position=pos, name=(c.name if i==c.slot else rows[i][3] if rows else None), hero=i==c.slot,id=rows[i][0] if rows and i!=c.slot else None) for i,(pos,_,_) in enumerate(SHAPES[formation])]
        coach=ms.InteractiveCoach(coach.initial,session,f["id"],name(h if side else a),lineup,formation,dict(date=f["date"], competition=f["competition"], team=name(c.social_club_id), team_id=c.social_club_id, opponent_id=h if side else a, home=not bool(side), selection="starter", opp_formation=formation, opp_lineup=([dict(position=pos,name=orows[i][3]) for i,(pos,_,_) in enumerate(SHAPES[formation])] if (orows:=lineup_details(h if side else a,tier,formation) if all(actual) else None) else [])))
        extra=dict(mode="choice",chooser=ms.LiveChoices(session,f["id"],coach,f.get("stage") not in (None,"league")))
        names=[]
        for club in (c.social_club_id,h if side else a):
            mapping={row[0]:row[1] for row in roster(club)}
            details=lineup_details(club,tier,formation) if all(actual) else None
            if details:mapping.update({i:row[3] for i,row in enumerate(details)})
            names.append(mapping)
        names[0][c.slot]=c.name
        extra['commentary_names']=names
    lc=None
    import player_stats as ps
    if all(actual) and ps.ctx.get('d') is not None and not fixed._arm.get('fx') and not use2d:
        from fitness_rotation import lifecycle
        clubs_pair=(a if side else h,h if side else a)
        lc=lifecycle(ps.ctx['d'],f,clubs_pair,[lineup_details(cl,tier,formation) for cl in clubs_pair],formation,c)
        extra['lifecycle']=lc
    if use2d:
        import match2d_bridge as b2
        opp=h if side else a
        hero_attrs={k:v+(item_effects or {}).get(k,0) for k,v in c.attributes.items()}
        def _h32(c_,fx):
            import hero32
            a=hero32.attrs32(c_)
            if fx:
                d20={k:v for k,v in fx.items() if v}
                if d20:
                    base=b2.from20(c_.attributes);plus=b2.from20({k:c_.attributes[k]+d20.get(k,0) for k in c_.attributes})
                    a={k:a[k]+(plus[k]-base[k]) for k in a}
            return a
        def _bench(club,rows):
            pool=[(ident,positions.split(','),dict(zip(FIELDS,attrs)),player_name) for ident,player_name,_,_,t,positions,attrs in roster(club) if t==('youth','reserve','first')[tier]]
            return b2.pick_bench(pool,[r[0] for r in rows])
        own_rows=lineup_details(c.social_club_id,tier,formation);opp_rows=lineup_details(opp,tier,formation)
        pl=[b2.team_payload(own_rows,formation,name(c.social_club_id),hero=c.name,hero_call=(c.axp.get('_h32') or {}).get('call'),hero_attrs=hero_attrs,hero_slot=c.slot,bench=_bench(c.social_club_id,own_rows),hero_attrs32=_h32(c,item_effects)),
            b2.team_payload(opp_rows,formation,name(opp),bench=_bench(opp,opp_rows))]
        payload=dict(teams=pl,formation=formation,hero_slot=c.slot,seed=key,opponent=name(opp),opponent_id=opp,team=name(c.social_club_id),team_id=c.social_club_id,home=not bool(side),date=f['date'],competition=f['competition'],minute=0,score=[0,0])
        a20={r[0]:r[2] for r in own_rows+opp_rows}
        for rows_,club_ in ((own_rows,c.social_club_id),(opp_rows,opp)):
            for r_ in roster(club_):a20.setdefault(r_[0],dict(zip(FIELDS,r_[-1])))
        totals,players,m2ids=b2.run(session,f['id'],payload,a20,formation)
        f['m2d_ids']=m2ids;f['m2d_hurt']=bool(b2.LAST_HURT)
        ps._last['r']=(totals,players)
    else:
      totals,players=simulate(**extra,coach=coach,seed=key,quality=q,hero=c.slot,hero_profile={k:v+(item_effects or {}).get(k,0) for k,v in c.attributes.items()},tactics=tactics,fixed_rosters=actual if all(actual) else None)
    f['roster_source']='initial_db' if all(actual) else 'generated_fallback'
    score=[t['goals'] for t in totals];f['score']=score[::-1] if side else score
    hero_stats=lc.records.get('hero',{}) if lc else (next((p.stats for p,i in zip(players[0],f['m2d_ids'][0]) if i=='hero'),None) if use2d else players[0][c.slot].stats)
    if lc:ps.ctx['rotation_lifecycle']=lc
    report=coach.report(hero_stats)
    if interactive and not use2d: session.ask('result',f['id'],dict(score=score,report=report,opponent=coach.opponent,lineup=coach.lineup,formation=formation,stats=dict(hero_stats),minute=90, date=f["date"], competition=f["competition"], team=name(c.social_club_id), team_id=c.social_club_id, opponent_id=h if side else a, **getattr(coach, "live_stats", {})))
    return dict(touch_heatmap=getattr(coach,"hero_touch_zones",None),position=c.position,coach=report,date=f['date'],season=int(f['id'].split(':',1)[0]),competition=f['competition'],opponent=name(h if side else a),club=c.social_club_id,tier=tier,score=score,stats=dict(hero_stats),minutes=hero_stats.get('minutes',0))

def split_calendar(s,korean=False):
    def kor(code):return code in ('KOR1','KORCUP','ACL') or code.startswith('KOR1:')
    keep=lambda code:kor(code)==korean
    s['fixtures']=[f for f in s['fixtures'] if keep(f['competition'])]
    for k in ('cups','groups','splits'):s[k]={code:v for code,v in s[k].items() if keep(code)}
    s['members']={code:v for code,v in s['members'].items() if keep(code)}
    # Development teams have their own generated league only; no first-team cups or standings contamination.
    for code,teams in s['members'].items():
        days=sorted({f['date'] for f in rows(s,code,stage='league')})
        rr=round_robin(teams)
        for tier in (0,1):
            label=code+(' : U19' if tier==0 else ' : RES')
            round_dates(s,label,teams,evenly([date.fromisoformat(x) for x in days],len(rr),(5,6)),rounds=rr,tier=tier)
    return s

def ensure(d,day):
    w=state(d);y=year_for(day);ky=day.year
    for key,yr,korean in [(f'E{y}',y,False),(f'K{ky}',ky,True)]:
        if key in w['seasons']:continue
        prev=w['seasons'].get(f'E{yr-1}') if not korean else None
        m=initial_members()
        if prev:
            # Previous European season finished by June; add KOR key only for the template builder.
            old=dict(prev,members=dict(prev['members'],KOR1=m['KOR1']))
            m=next_members(old)
        w['seasons'][key]=split_calendar(build(yr,m,prev),korean)
    nk=f'N{ky}'
    if nk in w['seasons']:
        ns=w['seasons'][nk];allowed={'A','WORLD','OLYMPIC'}
        ns['fixtures']=[f for f in ns['fixtures'] if f['competition'] in allowed or f['score'] is not None]
        for field in ('cups','groups'):ns[field]={k:v for k,v in ns[field].items() if k in allowed}
    if nk not in w['seasons']:
        from national_calendar import build_national
        w['seasons'][nk]=build_national(ky)
    return w

def advance(d,c,tier,selected,end,item_effects=None,body_run=None):
    if 'competitions' not in d:state(d)['last_day']=str(c.social_state().date)
    w=state(d);start=date.fromisoformat(w['last_day']);records=[]
    if end<start:raise ValueError('calendar cannot run backward')
    # Older saves without competition state are backfilled as NPC results, never invented hero stats.
    ensure(d,start)
    def resolve(until):
        while True:
            for key,s in list(w['seasons'].items()):
                if not key.startswith('E') or 'CWC' in s['cups']:continue
                acl=w['seasons'].get(f"K{s['year']}",{}).get('cups',{}).get('ACL',{}).get('winner')
                ucl=s['cups'].get('UCL',{}).get('winner')
                if acl and ucl:draw(s,'CWC',[ucl,acl]+[f'CWC-{r}' for r in ('SA','AF','NA','OC','HOST','EXTRA')],cwc_dates(s['year']+1))
            pending=[(s,f) for s in w['seasons'].values() for f in s['fixtures'] if f['score'] is None and f['date']<=str(until)]
            if not pending:break
            first=min(f['date'] for s,f in pending)
            affected={}
            for s,f in sorted(((s,f) for s,f in pending if f['date']==first),key=lambda p:p[1]['id']):
                from story_engine.david_health import unavailable
                old = d.get('_david_unavailable', False)
                d['_david_unavailable'] = unavailable(d, f['date'])
                if old != d['_david_unavailable']:
                    lineups.cache_clear()
                    import player_stats
                    player_stats._lineup.cache_clear()
                hero=selected and f['tier']==tier and c.social_club_id in (f['home'],f['away']) and str(start)<f['date']
                eligible_fixture=f['tier']==tier and c.social_club_id in (f['home'],f['away']) and str(start)<f['date']
                if body_run is not None and eligible_fixture:
                    import body_week as bw
                    import injury_engine as ie
                    from fitness_rotation import hero_choice
                    from story_engine.fixed import armed_for
                    from story_engine.s1 import callup_due
                    import staff_world
                    entries=body_run['schedule']['days']
                    while body_run['next_index']<len(entries) and entries[body_run['next_index']]['date']<f['date']:
                        entry=entries[body_run['next_index']]
                        bw._day(d,c,ie.state(d),bw._ctx(d,c),entry,body_run['week'],{},body_run)
                        body_run['next_index']+=1
                    hero=selected and not ie.state(d)['current'] and (hero_choice(d,c,tier,f['date']) or armed_for(f,c) or callup_due(d,c) or staff_world.promise_active(d,c))
                    d['career_market']['selected']=bool(hero)
                rec=None
                if f['competition'] in ('A','WORLD','OLYMPIC') and str(start)<f['date'] and not c.social_state().injured:
                    from national_team import play_hero
                    rec=play_hero(d,c,f)
                if f['score'] is None:
                    import match_session as ms
                    session=ms.current.get()
                    if session is not None and eligible_fixture and not hero:
                        other=f['away'] if f['home']==c.social_club_id else f['home']
                        info=dict(date=f['date'],competition=f['competition'],team=name(c.social_club_id),team_id=c.social_club_id,opponent=name(other),opponent_id=other,home=f['home']==c.social_club_id,selection='absent',scripted=True)
                        def _ll(club_):
                            try:rows_=lineup_details(club_,tier,'433')
                            except Exception:rows_=None
                            return [dict(position=pos_,name=rows_[i_][3]) for i_,(pos_,_,_) in enumerate(SHAPES['433'])] if rows_ else []
                        info.update(formation='433',lineup=_ll(c.social_club_id),opp_formation='433',opp_lineup=_ll(other))
                        session.ask('briefing',f['id'],info)
                        feed={}; token=ms.watch.set(feed)
                        flag=ms.watch_fixture.set(True)
                        try:rec=simulate_fixture(f,None,tier,item_effects)
                        finally:
                            ms.watch_fixture.reset(flag);ms.watch.reset(token)
                        # The NPC engine uses home/away order; display the user's club first.
                        if not info['home'] and feed:
                            feed['team_stats'].reverse()
                            for row in feed['threat']:row.reverse()
                            for row in feed['xg_events']:row[1]=1-row[1]
                            for row in feed['live_events']:
                                row['side']=1-row['side'];row['score'].reverse();row['team_stats'].reverse()
                        score=f['score'] if info['home'] else f['score'][::-1]
                        session.ask('result',f['id'],dict(info,score=score,minute=90,stats={'minutes':0},**feed))
                    else:
                        flag=ms.watch_fixture.set(bool(eligible_fixture and not hero))
                        try:rec=simulate_fixture(f,c if hero else None,tier,item_effects)
                        finally:ms.watch_fixture.reset(flag)
                        if 'm2d_hurt' in f:
                            _h=f.pop('m2d_hurt')
                            if hero:d.setdefault('_m2d_hurt',{})[f['date']]=_h
                if body_run is not None and eligible_fixture and body_run['next_index']<len(entries) and entries[body_run['next_index']]['date']==f['date']:
                    entry=entries[body_run['next_index']]
                    if not entry['match']:
                        entry['match']=True;entry['slots']=[dict(slot='pm',kind='match',type='match',name='경기',category='경기',intensity='match')]
                    body_run.setdefault('_match_stats',{})[f['date']]=(rec or {}).get('stats',{})
                    bw._day(d,c,ie.state(d),bw._ctx(d,c),entry,body_run['week'],{f['date']:(rec or {}).get('minutes',0)},body_run)
                    body_run['next_index']+=1
                if rec:
                    if rec.get('coach'):
                        import coach_match
                        coach_match.update(d,c.social_club_id,rec['coach'])
                    records.append(rec);w['hero_matches'].append(dict(rec,fixture_id=f['id']))
                affected[id(s)]=s
            for s in affected.values():advance_brackets(s)
    cursor=start+D
    while cursor<=end:
        if cursor.day==1 and cursor.month in (1,7):
            resolve(cursor-D);ensure(d,cursor)
        cursor+=D
    resolve(end)
    if d.pop('_david_unavailable', False):
        lineups.cache_clear()
        import player_stats
        player_stats._lineup.cache_clear()
    w['last_day']=str(end)
    return sorted(records,key=lambda r:r['date'])

def public(d,c):
    today=c.social_state().date
    if 'competitions' not in d:state(d)['last_day']=str(today)
    w=state(d);club=c.social_club_id
    if f'E{year_for(today)}' not in w['seasons'] or f'K{today.year}' not in w['seasons'] or f'N{today.year}' not in w['seasons']:advance(d,c,0,False,today)
    ensure(d,today)
    # Display only current European/Korean season; prior seasons remain in saved world.
    s=w['seasons'][f'K{today.year}' if clubs()[club]['league']=='KOR1' else f'E{year_for(today)}']
    k=next((k for k,ts in s['members'].items() if club in ts),clubs()[club]['league'])
    tier=d.get('career_market',{}).get('tier',0);code=k if tier==2 else k+(' : U19' if tier==0 else ' : RES')
    def display(f):return dict(f,home_id=f['home'],away_id=f['away'],home=name(f['home']),away=name(f['away']),penalties=name(f['penalties']) if f.get('penalties') else None)
    fs=sorted((f for f in s['fixtures'] if club in (f['home'],f['away']) and f['tier']==tier),key=lambda f:f['date'])
    tables={}
    for season_key in (f'E{year_for(today)}',f'K{today.year}'):
        ss=w['seasons'][season_key]
        for league,ts in ss['members'].items():tables[league]=[dict(r,team=name(r['team'])) for r in ranking(ss,league,ts)]
    tables[code]=[dict(r,team=name(r['team'])) for r in ranking(s,code,s['members'][k],tier)]
    visible=[w['seasons'][f'E{year_for(today)}'],w['seasons'][f'K{today.year}'],w['seasons'][f'N{today.year}']]
    cups={cc:{'remaining':len(v['teams']),'winner':name(v['winner']) if v['winner'] else None} for ss in visible for cc,v in ss['cups'].items()}
    for ss in visible:
        for cc,g in ss['groups'].items():
            if not g['done']:cups[cc]={'remaining':sum(map(len,g['groups'])),'winner':None}
    national=visible[-1]
    details={cc:[display(f) for f in sorted(rows(ss,cc),key=lambda f:f['date'])] for ss in visible for cc in (set(ss['cups'])|set(ss['groups']))}
    details.update({cc:[display(f) for f in rows(national,cc)] for cc in ('A',) if rows(national,cc)})
    from national_team import team_id,manager
    nt=team_id(d.get('profile',{}).get('nation') or c.social_state().country)
    return dict(national_team=dict(id=nt,manager=manager(nt),callups=d.get('national_callups',{})) if nt else None,league=code,tables=tables,cups=cups,cup_details=details,national_events=national.get('events',[]),fixtures=[display(f) for f in fs],next=[display(f) for f in fs if f['score'] is None and f['date']>str(today)][:5],recent=[display(f) for f in fs if f['score'] is not None][-5:],note='생성 일정 · 1군 및 별도 유소년/리저브 리그 · NPC 간이 결과')
