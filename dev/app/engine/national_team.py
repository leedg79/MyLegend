"""National selection and simplified international fixtures. No fabricated player histories."""
from collections import Counter
from dataclasses import asdict
from datetime import date
from statistics import mean
from random import Random
from national_calendar import COUNTRIES,country_name
from tactics import SHAPES,PROFILES,Tactic
from scouting import role_key,stable_rng
from role_growth import score,role_key as shape_role
from engine import FIELDS,simulate
from functools import lru_cache
ALIASES={'Korea Republic':'South Korea','Korea, South':'South Korea','KR':'South Korea','EN':'England','ES':'Spain','DE':'Germany','FR':'France','IT':'Italy','NL':'Netherlands','PT':'Portugal','SC':'Scotland','TR':'Turkey','JP':'Japan'}
ALIASES.update(dict(zip('대한민국 일본 스페인 잉글랜드 스코틀랜드 독일 이탈리아 프랑스 네덜란드 포르투갈 튀르키예 브라질 아르헨티나 우루과이 멕시코 콜롬비아 미국 오스트레일리아 아일랜드 오스트리아 스위스 벨기에 세네갈 코트디부아르'.split(), 'South Korea|Japan|Spain|England|Scotland|Germany|Italy|France|Netherlands|Portugal|Turkey|Brazil|Argentina|Uruguay|Mexico|Colombia|United States|Australia|Ireland|Austria|Switzerland|Belgium|Senegal|Ivory Coast'.split('|'))))
def nation(x):return ALIASES.get(x,x)
def team_id(x,olympic=False):
    for region,ns in COUNTRIES.items():
        if nation(x) in ns:return f'{"U23" if olympic else "NT"}-{region}-{ns.index(nation(x))}'
def manager(t):
    r=stable_rng('national-manager',t.replace('U23-','NT-'));form=r.choice([k for k in SHAPES if k in ('433','4231','442')]);style=r.choice(list(PROFILES));return dict(name=country_name(t)+' 감독 '+str(r.randrange(100,999)),formation=form,style=style,tactic=dict(asdict(PROFILES[style]),formation=form))
def category(m):
    code=m.get('competition','');tier=m.get('tier')
    if code=='OLYMPIC':return 'U23'
    if code in ('A','WORLD','EURO','ASIAN','COPA','AFCON','GOLD','UNL','UNL_FINAL'):return 'NT'
    if tier==0 or 'U19' in code or 'U18' in code:return 'U18'
    if tier==1 or 'RES' in code:return 'RES'
    if tier==2:return 'FIRST'
    return 'UNKNOWN'
def record_groups(history):
    from performance import summary
    groups={}
    for m in history:
        if not m.get('stats',{}).get('appearances'):continue
        cat=category(m);key=(cat,None if cat in ('NT','U23') else m.get('season'),m.get('club'),m.get('competition'))
        groups.setdefault(key,[]).append(m['stats'])
    return [dict(category=k[0],season=k[1],club=k[2],competition=k[3],**summary(v)) for k,v in groups.items()]
def selection_score(ovr,ratings,league):
    ratings=list(ratings)[-20:];form=(sum(ratings)+6.5*(20-len(ratings)))/20
    return .4*ovr+.4*form*10+.2*league

def select(pool,formation,limit=25,olympic=False):
    # Select unique players by formation slots, then best remaining. Olympic roster 18.
    selected=[];used=set();over=0
    def take(role=None):
        nonlocal over
        eligible=[p for p in pool if p['id'] not in used and (role=='GK' or 'GK' not in p['roles']) and (not olympic or p['age']<=23 or over<3) and (role is None or role in p['roles'])]
        if not eligible:return
        p=max(eligible,key=lambda p:(p['evaluation'],p['id']));selected.append(p);used.add(p['id']);over+=int(p['age']>23)
    for _ in range(2 if olympic else 3):take('GK')
    for _,r,_ in SHAPES[formation][1:]:take(shape_role(r))
    if not olympic:
        for _,r,_ in SHAPES[formation][1:]:take(shape_role(r))
    while len(selected)<limit:
        before=len(selected);take()
        if len(selected)==before:break
    return selected

def roster(d,c,t,day):
    import career_market as cm, npc_market as nm, player_stats as ps
    w=nm.world(nm.state(d)['seed'],d);country=country_name(t).removesuffix(' U23');year=int(day[:4]);pool=[];recent=ps.state(d).get('national_recent',{})
    for p in w.players.values():
        if nation(p.nation)!=country or p.club not in w.clubs or p.tier!='first':continue
        attrs=w.attrs[p.id];roles=list(p.roles);ovr=max(score(attrs,r) for r in roles)
        pool.append(dict(id=p.id,name=p.name,age=p.age,roles=roles,attrs=attrs,evaluation=selection_score(ovr,recent.get(p.id,[]),w.league_strength[w.clubs[p.club].league])))
    hero_id=d.get('profile',{}).get('hero_id','hero-demo');hn=nation(d.get('profile',{}).get('nation') or c.social_state().country)
    if hn==country:
        pool=[p for p in pool if p['id']!=hero_id];role=role_key(c.position);ratings=[m['stats'].get('rating_sum',6.5) for m in c.history if category(m)=='FIRST' and m.get('stats',{}).get('appearances')][-20:]
        pool.append(dict(id=hero_id,name=c.name,age=c.age,roles=[role],attrs=c.attributes,evaluation=selection_score(score(c.attributes,role),ratings,cm.clubs()[c.social_club_id]['strength'])))
    return select(pool,manager(t)['formation'],18 if t.startswith('U23') else 25,t.startswith('U23'))

def release(d,c,f):
    from economy import state
    if (state(c.social_state()).contract or {}).get('olympic_release'):return True
    return stable_rng('olympic-release',c.social_club_id,f['date'][:4]).random()<(.2 if d.get('career_market',{}).get('tier')==2 else .5)

def _news(d,f,t,opp,kind):
    n=d.setdefault('nt_news',[])
    if not any(x['fixture']==f['id'] and x['kind']==kind for x in n):n.append(dict(fixture=f['id'],kind=kind,date=f['date'],competition=f['competition'],team=country_name(t),opponent=country_name(opp)))
    del n[:-12]

def play_hero(d,c,f):
    import competitions as comp
    olympic=f['competition']=='OLYMPIC';t=team_id(d.get('profile',{}).get('nation') or c.social_state().country,olympic)
    if t not in (f['home'],f['away']):return None
    hero=d.get('profile',{}).get('hero_id','hero-demo');mine=roster(d,c,t,f['date']);mgr=manager(t)
    if hero not in {p['id'] for p in mine} or (olympic and not release(d,c,f)):return None
    d.setdefault('national_callups',{})[t]=dict(manager=mgr,team=t,players=[{k:v for k,v in p.items() if k!='attrs'} for p in mine],date=f['date'])
    opp=f['away'] if t==f['home'] else f['home']
    try:
        import player_people as pp
        pp.register_national(d,c,t,mine)   # 대표팀 동료는 기본 친밀도 +30, 감독도 만난다
    except Exception:pass
    other=roster(d,c,opp,f['date']);om=manager(opp)
    def xi(pool,form):
        out=[];used=set()
        for _,r,_ in SHAPES[form]:
            candidates=[p for p in pool if p['id'] not in used and shape_role(r) in p['roles']]
            if not candidates:
                candidates=[p for p in pool if p['id'] not in used and ('GK' in p['roles'])==(r=='GK')]
            if not candidates:return None
            p=max(candidates,key=lambda p:p['evaluation']);out.append(p);used.add(p['id'])
        return out
    a,b=xi(mine,mgr['formation']),xi(other,om['formation'])
    if not a or not b:return None
    if hero not in [p['id'] for p in a]:
        _news(d,f,t,opp,'nt_bench');return None      # 소집은 됐지만 선발이 아님
    _news(d,f,t,opp,'nt_start')
    slot=[p['id'] for p in a].index(hero)
    import match_session as ms
    session=ms.current.get()
    info=dict(date=f["date"], competition=f["competition"], team=country_name(t), team_id=t, opponent=country_name(opp), opponent_id=opp)
    if session is not None and c.position!='GK':
        # 리그 경기와 같은 2D 엔진으로 진행한다 (대표팀 선발 11명 · 교체 명단 포함)
        import match2d_bridge as b2,hero32
        rows=lambda xs:[(p['id'],list(p['roles']),p['attrs'],p['name']) for p in xs]
        bench=lambda pool,xs:b2.pick_bench(rows([p for p in pool if p['id'] not in {x['id'] for x in xs}]),[p['id'] for p in xs])
        ra,rb=rows(a),rows(b)
        hero_attrs=dict(c.attributes)
        pl=[b2.team_payload(ra,mgr['formation'],country_name(t),hero=c.name,hero_call=(c.axp.get('_h32') or {}).get('call'),hero_attrs=hero_attrs,hero_slot=slot,bench=bench(mine,a),hero_attrs32=hero32.attrs32(c)),
            b2.team_payload(rb,om['formation'],country_name(opp),bench=bench(other,b))]
        payload=dict(teams=pl,formation=mgr['formation'],hero_slot=slot,seed=comp.seed(f['id']),opponent=country_name(opp),opponent_id=opp,team=country_name(t),team_id=t,home=t==f['home'],date=f['date'],competition=f['competition'],minute=0,score=[0,0])
        a20={p['id']:p['attrs'] for p in a+b+mine+other}
        totals,players,m2ids=b2.run(session,f['id'],payload,a20,(mgr['formation'],om['formation']))
        d.setdefault('_m2d_hurt',{})[f['date']]=bool(b2.LAST_HURT)
        result=[x['goals'] for x in totals];f['score']=result if t==f['home'] else result[::-1]
        st=next((dict(p.stats) for p,i in zip(players[0],m2ids[0]) if i=='hero'),None)
        if st is None:return None
        return dict(date=f['date'],season=int(f['date'][:4]),competition=f['competition'],club=t,tier=2,opponent=country_name(opp),score=result,stats=st,minutes=st.get('minutes',0),position=c.position)
    feed={} if session is not None else None
    if session is not None:
        session.ask("briefing", f["id"], dict(info, home=t==f["home"], selection="starter", formation=mgr["formation"], scripted=True))
    totals,players=simulate(seed=comp.seed(f['id']),commentary=feed,commentary_names=[{i:p['name'] for i,p in enumerate(xi)} for xi in (a,b)] if feed is not None else None,hero=slot,hero_profile=c.attributes,fixed_rosters=([p['attrs'] for p in a],[p['attrs'] for p in b]),tactics=(Tactic(**mgr['tactic']),Tactic(**om['tactic'])))
    result=[x['goals'] for x in totals];f['score']=result if t==f['home'] else result[::-1];st=dict(players[0][slot].stats)
    if session is not None:
        session.ask("result", f["id"], dict(info, score=result, stats=st, minute=90, scripted=True, **feed))
    return dict(date=f['date'],season=int(f['date'][:4]),competition=f['competition'],club=t,tier=2,opponent=country_name(opp),score=result,stats=st,minutes=st.get('minutes',0),position=c.position)
