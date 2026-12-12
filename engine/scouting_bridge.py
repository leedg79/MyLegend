"""UI integration of the independent scouting/valuation modules.
No fabricated public histories or existing transfer/contract figures.
"""
from dataclasses import asdict
from statistics import mean
from scouting import ScoutReport, observe, club_capability, grade
from market import MarketInput, market_value
from economy import club_budget, state as economy_state

def refresh(d,c):
    if 'scouting' not in d:
        budget=club_budget(95)
        scope,quality=club_capability(95,sum(budget['income'].values()),c.social_club_id)
        d['scouting']={'scope':scope,'report':asdict(ScoutReport('hero',c.social_club_id,c.position,c.age,quality,reference=75)), 'market_history':[]}
    data=d['scouting']
    import career_market as cm
    r,scope,_=cm.scouting_for(cm.market_state(d,c),c,c.social_club_id)
    data['scope']=scope;data['report']=asdict(r)
    if c.week%4==0 or not data['market_history'] or d.get('career_market',{}).get('fee_week')==c.week:
        if not data['market_history'] or data['market_history'][-1]['week']!=c.week or (d.get('career_market',{}).get('fee_week')==c.week and data['market_history'][-1].get('last_fee')!=d['career_market']['last_fee']):
            e=economy_state(c.social_state());terms=e.contract
            # Contract not present means unknown, not confirmed free agency.
            years=max(0,terms.get('end_year',2018+c.week//52)-(2018+c.week//52)) if terms else None
            import career_market as cm
            value=cm.hero_value(d,c,r)
            data['market_history'].append({'week':c.week,'value':value,'provisional':True,'last_fee':d['career_market']['last_fee'],'note':'관찰 기반 추정. 미계약 시 3년 가정, 비교 연봉 미확보.'})
    return data

def public_view(d,c):
    data=refresh(d,c);r=ScoutReport(**data['report']);return {'club':r.public(),'market':data['market_history'][-1],'history':data['market_history'],'media':None,'media_note':'동연령 공개 경기 기록 및 비교 선수 이력 DB가 연결되면 평가 생성.'}
