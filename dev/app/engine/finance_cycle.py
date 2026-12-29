"""LEGEND annual club finance in EUR. Modern reference amounts, simplified game coefficients.
No simulated individual ticket, merchandise or sponsor transactions.
"""
from dataclasses import dataclass
from random import Random
from collections import defaultdict
from statistics import mean
from math import sqrt

M=1e6
# Pools in EUR millions; game calibration, not a claim of actual individual entitlements.
# ESP1+ESP2 calibrated to LaLiga 2023/24 audited distribution ~1,498m.
# ENG1 calibrated to PL 2023/24 central payments; other pools are estimates.
LEAGUE_POOL={'ENG1':3300,'ENG2':240,'ESP1':1351,'ESP2':147,'GER1':1100,'GER2':180,
             'ITA1':1050,'ITA2':80,'FRA1':620,'FRA2':65,'NED1':110,'POR1':160,
             'SCO1':45,'TUR1':130,'KOR1':24}
# League title awards are game estimates, distinct from rank-weighted media distribution.
TITLE={'ENG':5,'ESP':4,'GER':4,'ITA':4,'FRA':3,'NED':1,'POR':1,'SCO':.5,'TUR':1,'KOR':.5}
PROMOTION={'ENG':25,'ESP':8,'GER':7,'ITA':6,'FRA':5}
CUP_SCALE={'ENG':1,'ESP':.75,'GER':.85,'ITA':.8,'FRA':.6,'NED':.3,'POR':.3,'SCO':.25,'TUR':.3,'KOR':.12}
# Entry, win, draw, value pillar base, last 16, QF, SF, final, winner supplement.
# UEFA 2024/25 official entry and UCL bonuses; smaller leagues and Asian/CWC simplified.
CONT={'UCL':(18.62,2.1,.7,18,11,12.5,15,18.5,6.5),
      'UEL':(4.31,.45,.15,4,1.75,2.5,4.2,7,6),
      'UECL':(3.17,.4,.133,1.5,.8,1.3,2.5,4,3),
      'ACL':(.8,.1,.04,.4,.2,.4,.8,1.5,2.5),
      'CWC':(3,1,.5,2,2,4,8,15,12)}
def cost_rates(seed):
    r=Random(str(seed))
    return {'tax':r.uniform(.05,.10),'admin':r.uniform(.08,.12),'operations':r.uniform(.10,.15)}
def operating_rate(seed):return sum(cost_rates(seed).values())
def transfer_budget(revenue,cash,carry=0):return max(0,cash)
def wage_floor(rep):return 520000 if rep>=82 else 260000 if rep>=77 else 104000 if rep>=72 else 26000 if rep>=64 else 12000
def contract_years(age,score,potential):
    return max(1,min(5,round(3+(27-age)/5+(potential-score)/20+(score-65)/35)))
def commercial_parts(rep,league=''):
    # Deloitte 2025: top-20 mean commercial 244m, matchday 103m. Country/tier dampens small leagues.
    rep=max(40,min(96,rep))
    factor={'ENG':1.12,'ESP':1.04,'GER':1,'ITA':.92,'FRA':.93,'NED':.65,'POR':.65,'SCO':.48,'TUR':.55,'KOR':.2}.get(league[:3],1)
    if league.endswith('2'):factor*=.55
    return {'attendance':9*M*2**((rep-60)/6.5)*factor,'commercial':15*M*2**((rep-60)/5.5)*factor}
def commercial(rep,league=''):return sum(commercial_parts(rep,league).values())
def star_points(value,grade=0):return min(1.35,max(0,value)/150e6*.85+max(0,grade)/100*.35)
def squad_stars(values):return min(6,1.05*sum(max(0,v) for v in values)/100e6)
def commercial_gain(rep,value,grade=0,league=''):
    return max(0,commercial(min(96,rep+star_points(value,grade)),league)-commercial(rep,league))
def performance_gain(revenue,score,incumbent):
    return revenue*min(.15,max(0,score-incumbent)/110)
def squad_gain(revenue,before,after):return revenue*min(.18,max(0,after-before)*.045)
# 주인공 연봉 계수: NPC 선수 산정(가치의 7.5%)과 동일하게 맞춤
WAGE_RATE=.075
# 개인 연봉 상한(구단 매출 대비)과 총 인건비 상한
WAGE_SHARE_BASE=.045;WAGE_SHARE_STAR=.07;PAYROLL_SHARE=.68
def wage_cap(revenue,score):
    return revenue*(WAGE_SHARE_BASE+(WAGE_SHARE_STAR-WAGE_SHARE_BASE)*max(0,min(1,(score-70)/25)))
def annual_quote(value,score,rep,peer_salary=0,fit=1,first=True,fan=0):
    # Expected pay; base scales with market price and role status, no individual cap.
    floor=wage_floor(rep)/.75 if first else 12000
    status=max(0,(rep-68)/16)*max(0,(score-55)/30)**2*1.8*M if first else 0
    return max(floor,(value*WAGE_RATE+status)*max(.65,min(1.35,fit)),peer_salary/.75*max(.65,min(1.35,fit)))+max(0,fan)*.06
def initial_cash(revenue):return max(500000,revenue*.12)
def league_share(code,rank,count):
    # 55% equal, 45% rank-based, normalized exactly to pool.
    return LEAGUE_POOL.get(code,12)*M*(.55/count+.45*(count-rank+1)/(count*(count+1)/2))
def income_forecast(club,rank,count,continental=None):
    out=commercial_parts(club.rep,club.league)
    out.update(league_media=league_share(club.league,rank,count),league_prize=0,
               cup_media=CUP_SCALE.get(club.league[:3],.2)*.6*M,cup_prize=0,
               continental_media=0,continental_prize=0,promotion=0)
    if continental in CONT:
        a=CONT[continental]
        out['continental_media']=(a[0]+a[3]*max(.45,min(2,club.rep/75)))*M
        out['continental_prize']=(3*a[1]+a[2])*M
    return out
def results(d,year,clubs):
    """European season and latest completed Korean calendar season; no national-team income."""
    import competitions as cp
    seasons=d.get('competitions',{}).get('seasons',{})
    out=defaultdict(lambda:defaultdict(float)); ranks={}; moves={}; entrants={}
    for key in (f'E{year}',f'K{year}'):
        s=seasons.get(key)
        if not s:continue
        for code,teams in s.get('members',{}).items():
            if code not in LEAGUE_POOL or not teams:continue
            fixtures=[f for f in s['fixtures'] if f.get('tier')==2 and f['competition']==code]
            if not fixtures or any(f.get('score') is None for f in fixtures):continue
            sorted_teams=[r['team'] for r in cp.ranking(s,code,teams)]
            for i,cid in enumerate(sorted_teams,1):
                ranks[cid]=(code,i,len(teams))
                out[cid]['league_media']+=league_share(code,i,len(teams))
                if i==1:out[cid]['league_prize']+=TITLE.get(code[:3],0)*M*(1 if code.endswith('1') else .2)
            if code.endswith('2') and code[:3]+'1' in s['members']:
                for cid in sorted_teams[:2 if code.startswith('GER') else 3]:
                    moves[cid]=code[:3]+'1';out[cid]['promotion']+=PROMOTION.get(code[:3],0)*M
                    # all leagues' names are switched from the completed table below.
        for cid,(code,rank,n) in list(ranks.items()):
            if code.endswith('1') and code[:3]+'2' in s['members'] and rank>n-(2 if code.startswith('GER') else 3):
                moves[cid]=code[:3]+'2'
        seen=set(); stages=set()
        for f in s.get('fixtures',[]):
            if f.get('tier')!=2 or f.get('score') is None:continue
            code=f['competition'];stage=str(f.get('stage','league'));home,away=f['home'],f['away'];x,y=f['score']
            if code not in CONT and not code.endswith(('CUP','SC')):continue
            for cid,a,b in ((home,x,y),(away,y,x)):
                if cid not in clubs:continue
                if code in CONT:
                    a0,win,draw,pillar,*knock=CONT[code]
                    if (cid,code) not in seen:
                        seen.add((cid,code));out[cid]['continental_media']+=(a0+pillar*max(.45,min(2,clubs[cid].rep/75)))*M
                        entrants[cid]=code
                    if stage in ('group','league'):
                        out[cid]['continental_prize']+=(win if a>b else draw if a==b else 0)*M
                    elif stage in ('16','8','4','2') and (cid,code,stage) not in stages:
                        stages.add((cid,code,stage));out[cid]['continental_prize']+=knock[('16','8','4','2').index(stage)]*M
                else:
                    scale=CUP_SCALE.get(code[:3],.25)
                    size=int(stage) if stage.isdigit() else 32
                    out[cid]['cup_media']+=scale*(.10 if size>16 else .17 if size>4 else .4)*M
                    if a>b or f.get('penalties')==cid:out[cid]['cup_prize']+=scale*(.08 if size>16 else .25 if size>4 else .55)*M
        # Ranking bonus in the group/league phase. The game retains its own
        # competition format; apply the actual UEFA-style share concept to
        # the number of teams present instead of requiring a 36-team format.
        for code,g in s.get('groups',{}).items():
            if code not in ('UCL','UEL','UECL'):continue
            group_matches=[f for f in s.get('fixtures',[]) if f.get('tier')==2 and f['competition']==code and f.get('stage') in ('group','league')]
            if not group_matches or any(f.get('score') is None for f in group_matches):continue
            points=defaultdict(lambda:[0,0,0])
            for f in group_matches:
                h,a=f['home'],f['away'];x,z=f['score']
                for cid,goals,against in ((h,x,z),(a,z,x)):
                    row=points[cid];row[0]+=3 if goals>against else int(goals==against);row[1]+=goals-against;row[2]+=goals
            ordered=sorted(points,key=lambda cid:(-points[cid][0],-points[cid][1],-points[cid][2],cid))
            unit={'UCL':.275,'UEL':.075,'UECL':.028}[code]
            for rank,cid in enumerate(ordered):
                if cid in clubs:out[cid]['continental_prize']+=(len(ordered)-rank)*unit*M
        for code,cup in s.get('cups',{}).items():
            cid=cup.get('winner')
            if cid not in clubs:continue
            if code in CONT:out[cid]['continental_prize']+=CONT[code][-1]*M
            elif code.endswith(('CUP','SC')):out[cid]['cup_prize']+=CUP_SCALE.get(code[:3],.25)*(2.35 if code.endswith('CUP') else .4)*M
    return out,ranks,moves,entrants
@dataclass(frozen=True)
class Settlement:
    cash_before_rescue:float;cash_after:float;owner_injection:float;transfer_budget:float
def settle(cash,revenue,payroll,operating_cost,carry=0,other_cost=0):
    if min(revenue,payroll,operating_cost,other_cost)<0:raise ValueError('negative flow')
    closing=cash+revenue-payroll-operating_cost-other_cost
    return Settlement(closing,closing,0,max(0,closing))
