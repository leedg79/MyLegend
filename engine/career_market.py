"""Career orchestration for v44. Original match engine remains untouched.
Prototype: observed roster snapshots, weekly hero market, generated financial estimates.
No historical real-player match records are invented.
"""
from dataclasses import asdict
from functools import lru_cache
from statistics import mean
from pathlib import Path
from scouting import ScoutReport, observe, decision_score, role_key, grade, stable_rng, discovery_probability, club_capability
from market import (MarketInput, market_value, FanMarket, fan_value, registration_probability, ClubFinance, Investment, Negotiation, contract_quote, salary_budget, signing_quote, sponsor_quote, win_revenue)
from economy import state, save, club_budget
from finance_cycle import transfer_budget
from wage_policy import renewal_reasons
from role_growth import score as true_score
from engine import FIELDS
from roster_management import market_open
from world_db import DB, read_db
COUNTRIES={'ENG':'EN','ESP':'ES','GER':'DE','ITA':'IT','FRA':'FR','NED':'NL','POR':'PT','SCO':'SC','TUR':'TR','KOR':'KR'}
# Prototype slot rule only for Spain; other leagues have no verified registration rule here.
EU={'Spain','France','Germany','Italy','Portugal','Netherlands','Belgium','Croatia','Poland','Austria','Denmark','Sweden','Finland','Ireland','Greece','Romania','Bulgaria','Hungary','Czech Republic','Slovakia','Slovenia','Estonia','Latvia','Lithuania','Luxembourg','Malta','Cyprus'}
@lru_cache(maxsize=1)
def clubs():
    with read_db(DB) as db:
        return {r[0]:dict(id=r[0],name=r[1],league=r[2],rep=r[3],strength=r[4]) for r in db.execute('select c.id,c.name,c.league_id,c.reputation,l.strength from club c join league l on c.league_id=l.id where l.active=1')}
@lru_cache(maxsize=512)
def roster(club):
    with read_db(DB) as db:
        return db.execute('select id,name,nation,start_age,tier,positions,attrs from initial_player where club_id=?',(club,)).fetchall()
def relevant(positions,role):
    r=role_key(role); p={role_key(x) for x in positions.split(',')}
    return r in p or (r in {'AM','CM'} and bool(p&{'AM','CM'}))
def finance(m,club):
    if club not in m['finances']:
        b=club_budget(clubs()[club]['rep']);m['finances'][club]=asdict(ClubFinance(b['cash'],transfer_budget(sum(b['income'].values()),b['cash']),b['cash']*.10))
    return ClubFinance(**m['finances'][club])
def market_state(d,c):
    return d.setdefault('career_market',{'tier':0,'selected':True,'offers':{},'finances':{},'last_fee':0,'fee_week':None,'last_scan':-1,'events':[],'scout_cache':{},'fan_count':0,'recognition':0,'last_fan_week':0,'sponsor':None})
def scouting_for(m,c,club):
    info=clubs()[club];b=club_budget(info['rep']);scope,q=club_capability(info['rep'],sum(b['income'].values()),club)
    cache=m['scout_cache'];key=club
    raw=cache.get(key);r=ScoutReport(**raw) if raw else ScoutReport('hero',club,c.position,c.age,q,reference=info['strength'])
    r.age=c.age
    if not r.count or c.week*7>r.last_day:
        ratings=[x['stats'].get('rating_sum',6.5) for x in c.history[-5:]];form=50+(mean(ratings)-6.5)*25 if ratings else 50
        observe(r,c.attributes,c.week*7,form=form,mode='training' if club==c.social_club_id else 'match')
        cache[key]=asdict(r)
    return r,scope,q
@lru_cache(maxsize=1024)
def competitor_scores(club,role,tier,quality):
    out=[]
    for ident,name,nation,age,t,positions,attrs in roster(club):
        if t!=tier or not relevant(positions,role):continue
        report=ScoutReport(ident,club,role,age,quality)
        observe(report,dict(zip(FIELDS,attrs)),0)
        out.append(decision_score(report,50,50,85,55,50))
    return sorted(out,reverse=True)
def rotation_probability(trust):
    # Existing 18% at the default trust (65); bounded linear adjustment.
    return max(.05,min(.30,.18+(trust-65)*.002))

def selection(d,c):
    m=market_state(d,c);r,_,q=scouting_for(m,c,c.social_club_id)
    from coach_match import trust
    tier=m['tier']; recent=r.form; score=decision_score(r,recent,50,85,trust(d,c.social_club_id),min(100,c.social_state().fame+30))
    # One level per review; initial DB peers are observed snapshots, not true OVR.
    if c.week and c.week%8==0 and tier<2:
        next_scores=competitor_scores(c.social_club_id,c.position,('youth','reserve','first')[tier+1],q)
        threshold=next_scores[min(1,len(next_scores)-1)] if next_scores else 60+7*tier
        call=decision_score(r,recent,50,85,65,40,'callup')
        if call>=threshold:
            tier+=1;m['tier']=tier;m['events'].append({'week':c.week,'text':'상위 선수단 콜업'})
    from selection_retirement import choose_ranked
    # Compare ability first, then make a single independent trust-gap draw.
    club=c.social_club_id
    npc_trust=d.get('npc_coach_trust',{}).get(club,{})
    candidates=[('hero',true_score(c.attributes,c.position),trust(d,club))]
    for ident,_,_,_,t,positions,attrs in roster(club):
        if t==('youth','reserve','first')[tier] and relevant(positions,c.position):
            candidates.append((ident,true_score(dict(zip(FIELDS,attrs)),c.position),npc_trust.get(ident,65)))
    winner=choose_ranked(candidates,stable_rng('selection-trust',club,c.week,c.position).random())
    selected=not c.social_state().injured and winner=='hero'
    m['selected']=selected
    return tier,selected

def hero_value(d,c,r):
    m=market_state(d,c);e=state(c.social_state()); t=e.contract
    years=max(0,((t['end_year']-c.social_state().date.year)*12+t['end_month']-c.social_state().date.month)/12) if t else 3
    return market_value(MarketInput(grade(r.score()),c.age,c.position,years,last_fee=m['last_fee'],months_since_fee=(c.week-(m['fee_week'] or 0))*7/30.44,relative_wage=1,form=.8+.004*r.form,buyout=t.get('buyout') if t else None))
def terms_for(c,club,r,fan,share=.75):
    b=club_budget(clubs()[club]['rep']);rev=sum(b['income'].values());annual=salary_budget(rev,rev*.012,r.score(),fan,wage_room=rev*.04)
    if c.age<18:annual=min(annual,50000)
    years=3;expected={'appearance':25,'goals':5,'assists':5,'title':.2};maximum={'appearance':40,'goals':20,'assists':20,'title':1}
    return contract_quote(annual,years,share,expected,maximum,signing=signing_quote(annual,years),weights={'appearance':.5,'goals':.2,'assists':.2,'title':.1})
def make_offer(d,c,club):
    m=market_state(d,c);r,scope,q=scouting_for(m,c,club);info=clubs()[club];s=c.social_state();b=club_budget(info['rep']);rev=sum(b['income'].values())
    mv=hero_value(d,c,scouting_for(m,c,c.social_club_id)[0]);fan=fan_value(FanMarket(51e6,m['recognition']/100,m['fan_count'],asia=True,capacity_spare=1500))['annual_total']
    terms=terms_for(c,club,r,fan);f=finance(m,club)
    # Public scouting estimate used to estimate incremental points; prototype not actual standings.
    gain=max(0,(r.score()-info['strength']+10)/3)
    inv=Investment(win_revenue(rev,gain,rev*.008),fan,mv*.8,terms['years'],terms['expected'],terms['signing'])
    neg=Negotiation(mv,.85+.3*min(1,r.score()/100),f,inv,seed=stable_rng(club,c.week).randint(1,10**9));fee=neg.first()
    if fee<=0:return None
    return {'club':club,'week':c.week,'neg':asdict(neg),'terms':terms,'status':'offered'}
def tick(d,c):
    m=market_state(d,c);s=c.social_state();r,_,_=scouting_for(m,c,c.social_club_id)
    from publicity import update_hero
    publicity=update_hero(m,c);s=c.social_state()
    if c.week%4 or m['last_scan']==c.week:return
    m['last_scan']=c.week
    m['offers']={cid:o for cid,o in m['offers'].items() if o['status']=='offered' and c.week-o['week']<=8}
    # Renewals available only when an agent is signed and contract nearing expiry.
    e=state(s)
    baseline=m.get('signed_baseline')
    if e.contract and baseline is None:
        baseline={'ovr':true_score(c.attributes,c.position),'value':hero_value(d,c,r),'tier':m['tier'],'week':c.week};m['signed_baseline']=baseline
    reasons=[]
    if e.contract and baseline and c.week-baseline['week']>=12:
        # Historical NPC minutes/pay are not available in the live bridge; do not fabricate comparisons.
        reasons=renewal_reasons(true_score(c.attributes,c.position),baseline['ovr'],hero_value(d,c,r),baseline['value'],e.annual_salary,0,0,m['tier']>baseline['tier'])
    if 'agent' in s.contracts and (not e.contract or e.contract['end_year']-s.date.year<=1 or reasons):
        m['renewal']={'club':c.social_club_id,'options':[terms_for(c,c.social_club_id,r,0,x) for x in (.6,.75,.9)]}
    # Transfers disabled before 18 in this prototype; only in existing engine's windows.
    if c.age>=18 and market_open(s.date) and 'agent' in s.contracts:
        candidates=list(clubs());stable_rng('scan',c.week).shuffle(candidates)
        for cid in candidates:
            if cid==c.social_club_id or cid in m['offers']:continue
            info=clubs()[cid];b=club_budget(info['rep']);scope,_=club_capability(info['rep'],sum(b['income'].values()),cid)
            if stable_rng('discover',cid,c.week).random()>discovery_probability(scope,.5,m['recognition']/100)*.04:continue
            rr,_,_=scouting_for(m,c,cid)
            if rr.score()<info['strength']-8:continue
            # Spanish simplified 3-slot assumption, no automatic displacement of existing players.
            slots=3-sum(t=='first' and nation not in EU for _,_,nation,_,t,_,_ in roster(cid))
            limited=info['league'].startswith('ESP');level='world' if rr.score()>=95 else 'elite' if rr.score()>=85 else 'starter'
            if stable_rng('slot',cid,c.week).random()>registration_probability(level,slots,limited,False):continue
            offer=make_offer(d,c,cid)
            if offer:m['offers'][cid]=offer
            if len(m['offers'])>=3:break
    if s.first_team and 'agent' in s.contracts and s.fame>=30 and not e.ads and not m['sponsor']:
        m['sponsor']={'brand':'가상 스포츠 브랜드','industry':'sportswear','annual':sponsor_quote(s.fame,m['recognition'],m['fan_count'],50,70)}
def action(d,c,kind,b):
    m=market_state(d,c);s=c.social_state();e=state(s)
    if kind=='agent_accept':
        s.respond('agent_offer',b['id']);r,_,_=scouting_for(m,c,c.social_club_id);m['renewal']={'club':c.social_club_id,'options':[terms_for(c,c.social_club_id,r,0,x) for x in (.6,.75,.9)]}
    elif kind=='renew':
        q=m.get('renewal');idx=b.get('option')
        if not q or type(idx)!=int or idx not in range(3):raise ValueError('계약 제안 없음')
        e.approve_contract(s,q['options'][idx]);save(s,e);c.update_social(s);m.pop('renewal',None);m['signed_baseline']={'ovr':true_score(c.attributes,c.position),'value':hero_value(d,c,scouting_for(m,c,c.social_club_id)[0]),'tier':m['tier'],'week':c.week}
    elif kind=='sponsor_accept':
        q=m['sponsor'];e.add_ad(s,q['brand'],q['industry'],q['annual']);m['sponsor']=None
    elif kind=='transfer_counter':
        o=m['offers'].get(b.get('club'));ask=float(b.get('ask',0))
        from math import isfinite
        if not o or o['status']!='offered' or not market_open(s.date) or not isfinite(ask) or ask<=0:raise ValueError('협상 조건 오류')
        n=dict(o['neg']);n['finance']=finance(m,o['club']);n['investment']=Investment(**n['investment']);neg=Negotiation(**n)
        result=neg.counter(ask);o['neg']=asdict(neg);o['status']='withdrawn' if result['status']=='withdrawn' else 'offered';m['events'].append({'week':c.week,'text':clubs()[o['club']]['name']+' 협상: '+result['status']})
    elif kind=='transfer_accept':
        o=m['offers'].get(b.get('club'))
        if not o or o['status']!='offered' or not market_open(s.date):raise ValueError('이적 제안 없음 또는 이적기간 종료')
        n=dict(o['neg']);n['finance']=finance(m,o['club']);n['investment']=Investment(**n['investment']);neg=Negotiation(**n)
        if neg.offer>neg.ceiling:raise ValueError('구단 예산 부족')
        old=c.social_club_id;buyer=o['club'];f=neg.finance;f.cash-=neg.offer;f.transfer_budget-=neg.offer;m['finances'][buyer]=asdict(f)
        seller=finance(m,old);seller.sale(neg.offer);m['finances'][old]=asdict(seller)
        e.approve_contract(s,o['terms']);c.social_club_id=buyer;c.social_country=COUNTRIES.get(clubs()[buyer]['league'][:3],'ES');from social import club_staff
        s.set_club(club_staff(buyer,c.social_country));s.current_club=buyer;s.location=c.social_country;s.first_team=True;m.update(last_fee=neg.offer,fee_week=c.week,tier=2,offers={});m.pop('renewal',None);save(s,e);c.update_social(s);m['signed_baseline']={'ovr':true_score(c.attributes,c.position),'value':hero_value(d,c,scouting_for(m,c,buyer)[0]),'tier':m['tier'],'week':c.week};m['events'].append({'week':c.week,'text':clubs()[buyer]['name']+' 이적'})
    else:raise ValueError('invalid career market action')
    save(s,e);c.update_social(s)
def public(d,c):
    m=market_state(d,c);s=c.social_state();return {'club':clubs()[c.social_club_id]['name'],'club_id':c.social_club_id,'tier':('유소년','리저브','1군')[m['tier']],'selected':m['selected'],'recognition':round(m['recognition'],1),'fans':m['fan_count'],'publicity':__import__('publicity').Publicity(**m.get('publicity',{})).public(),'events':m['events'][-10:],'agents':[{'id':i,'name':s.profile(i)['name']} for i in s.offers.get('agent_offer',[])],'renewal':m.get('renewal'),'sponsor':m['sponsor'],'offers':[{'club':o['club'],'name':clubs()[o['club']]['name'],'fee':o['neg']['offer'],'terms':o['terms']} for o in m['offers'].values() if o['status']=='offered' and market_open(s.date)]}
