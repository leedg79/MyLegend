"""EUR, independently priced market valuations, club offers and contracts."""
from dataclasses import dataclass, field
from math import exp, isfinite
from scouting import clamp, grade, stable_rng

# 등급별 기준 가치(EUR). 하위는 완만하게, 상위로 갈수록 지수적으로 상승. 같은 등급은 같은 가격대에 모이도록 보정 폭을 작게 둠.
GRADE_VALUE={'F':50_000,'F+':100_000,'E-':150_000,'E':250_000,'E+':400_000,'D-':650_000,'D':1e6,'D+':2e6,'C-':3e6,'C':4e6,'C+':6.5e6,'B-':10e6,'B':15e6,'B+':22e6,'A-':31e6,'A':42e6,'A+':56e6,'S':75e6,'S+':100e6}
VALUE_CAP=195e6   # 시장 가치 상한(소프트): 어떤 입력에서도 이 값에 도달하지 못함
CAP_SHARP=3       # 클수록 상한 근처까지 원값을 유지하다 급히 눌림
SCARCITY_WEIGHT=.55  # 희소성 프리미엄 반영 비율(기존 1.0)
def soft_cap(v,cap=VALUE_CAP,k=CAP_SHARP):
    if v<=0:return 0.
    return (v**-k+cap**-k)**(-1/k)

def interp(x,points):
    if x<=points[0][0]:return points[0][1]
    for (a,b),(c,d) in zip(points,points[1:]):
        if x<=c:return b+(d-b)*(x-a)/(c-a)
    return points[-1][1]

def age_factor(age,role='WG'):
    shift=3 if role=='GK' else 1 if role=='CB' else 0
    return interp(age-shift,[(16,1.2),(18,1.2),(19,1.25),(21,1.25),(22,1.15),(24,1.15),(25,1),(27,1),(28,.85),(29,.85),(30,.6),(31,.6),(32,.4),(33,.4),(34,.2)])
def contract_factor(years):return interp(years,[(0,.30),(.5,.45),(1,.65),(2,.85),(3,1),(4,1.1),(5,1.15)])

@dataclass(frozen=True)
class MarketInput:
    scouting_grade:str; age:int; role:str; years_left:float
    last_fee:float=0; months_since_fee:float=0; relative_wage:float=1; form:float=1; buyout:float|None=None
    age_at_fee:int|None=None; years_at_fee:float|None=None; scarcity:float=1.0

def market_value(p):
    if p.last_fee<0 or p.years_left<0 or p.months_since_fee<0:raise ValueError('negative input')
    a=age_factor(p.age,p.role); c=contract_factor(p.years_left)
    w=.35*exp(-p.months_since_fee/24) if p.last_fee>0 else 0
    anchor=p.last_fee
    # If original terms are known, avoid applying the same age/term premium twice.
    if p.age_at_fee is not None:anchor/=age_factor(p.age_at_fee,p.role)
    if p.years_at_fee is not None:anchor/=contract_factor(p.years_at_fee)
    scar=1+SCARCITY_WEIGHT*(clamp(p.scarcity,1,2.2)-1)
    base=w*anchor+(1-w)*GRADE_VALUE[p.scouting_grade]*scar
    v=base*a*c*clamp(p.form,.9,1.1)*clamp(p.relative_wage,.95,1.05)
    if p.buyout is not None and p.years_left>0:
        if p.buyout<0:raise ValueError('invalid buyout')
        v+=clamp(.10*(p.buyout-v),-.25*v,.15*v)
    return round(soft_cap(v),2)

@dataclass(frozen=True)
class FanMarket:
    population:float; recognition:float; fan_count:float; asia:bool=False; purchasing_power:float=1
    overlap:float=.3; capacity_spare:int=0; home_games:int=19; ticket_margin:float=30
    merch_margin:float=20; sponsor_per_new_fan:float=.8

def fan_value(f):
    # population bonus is saturating, not automatic conversion of entire population.
    reach=min(max(0,f.population)*.02,max(0,f.fan_count)*(1+min(.40,max(0,f.population)/200e6*.25)+(.15 if f.asia else 0)))
    fans=reach*clamp(f.recognition,0,1)*(1-clamp(f.overlap,0,1))
    merch=fans*.08*f.merch_margin*max(0,f.purchasing_power)
    attendance=min(max(0,f.capacity_spare),fans*.002)*f.home_games*f.ticket_margin
    recognition=fans*f.sponsor_per_new_fan*max(0,f.purchasing_power)
    return {'new_fans':fans,'recognition':recognition,'merch':merch,'attendance':attendance,'annual_total':recognition+merch+attendance}

def registration_probability(level,free_slots,limited=True,replacement_possible=True):
    if not limited:return 1.
    if free_slots<=0 and not replacement_possible:return 0.
    # World class no preference penalty, but must have an eligible registration route.
    if level=='world':return 1.
    normal={'elite':.95,'starter':.80,'rotation':.65,'backup':.50,'prospect':.8}[level]
    return normal*(1 if free_slots>=1 else .625)

@dataclass
class ClubFinance:
    cash:float; transfer_budget:float; reserve:float=0; commitments:float=0
    def available(self):return max(0,min(self.transfer_budget,self.cash-self.reserve)-self.commitments)
    def sale(self,net_proceeds):
        if net_proceeds<0:raise ValueError('negative sale')
        self.cash+=net_proceeds;self.transfer_budget+=net_proceeds

@dataclass(frozen=True)
class Investment:
    annual_win_revenue:float; annual_fan_revenue:float; resale:float; years:int
    annual_expected_pay:float; signing:float=0; fees:float=0; discount:float=.08
    def net_benefit(self):
        if self.years<1 or self.discount<0:raise ValueError('invalid horizon')
        return sum((self.annual_win_revenue+self.annual_fan_revenue-self.annual_expected_pay)/(1+self.discount)**i for i in range(1,self.years+1))+self.resale/(1+self.discount)**self.years-self.signing-self.fees

@dataclass
class Negotiation:
    market:float; fit:float; finance:ClubFinance; investment:Investment; aversion:float=50; competition:float=0; urgency:float=0; seed:int=1
    offer:float=0; rounds:int=0; sporting_allowance:float=0
    @property
    def fair(self):return self.market*clamp(self.fit,.7,1.3)
    @property
    def ceiling(self):return max(0,min(self.finance.available(),max(self.investment.net_benefit(),self.sporting_allowance)))
    def first(self):
        if self.rounds:return self.offer
        r=stable_rng('offer',self.seed).uniform(.5,.9)
        self.offer=round(self.ceiling*r,2);self.offer=min(self.ceiling,self.offer);self.rounds=1;return self.offer
    def willingness(self,ask):
        if ask<0 or ask>self.ceiling:return 0.
        if ask<=self.fair:return 1.
        excess=(ask-self.fair)/max(1,self.fair)
        incentive=clamp(self.competition,0,1)+clamp(self.urgency,0,1)+min(1,max(0,self.investment.annual_fan_revenue)*self.investment.years/max(1,self.market))
        return clamp(exp(-(1+4*clamp(self.aversion)/100)*excess**1.35/(1+incentive)),0,1)
    def counter(self,ask):
        if not self.rounds:self.first()
        self.rounds+=1
        if self.offer>self.ceiling:self.offer=self.ceiling
        if ask<=self.offer and ask>=0:return {'status':'accepted','fee':ask}
        if ask<=self.ceiling and stable_rng('accept',self.seed,self.rounds).random()<self.willingness(ask):self.offer=ask;return {'status':'accepted','fee':ask}
        if self.offer>=self.ceiling or self.rounds>=8:return {'status':'withdrawn','fee':0}
        self.offer=min(self.ceiling,max(self.offer,self.offer+.35*(min(ask,self.ceiling)-self.offer)))
        return {'status':'counter','fee':round(self.offer,2)}

BONUSES=('appearance','goals','assists','clean_sheet','title')
def contract_quote(expected_budget, years, fixed_share, expected_counts, max_counts, *, signing=0, agent_rate=.1, weights=None):
    if not 1<=years<=5 or not .45<=fixed_share<=.97 or expected_budget<=0:raise ValueError('invalid contract')
    fixed=expected_budget*fixed_share
    weights=weights or {'appearance':.40,'goals':.25,'assists':.15,'clean_sheet':.10,'title':.10}
    valid=[k for k in BONUSES if expected_counts.get(k,0)>0 and max_counts.get(k,0)>=expected_counts[k] and weights.get(k,0)>0]
    if not valid:raise ValueError('no attainable bonus')
    total=sum(weights[k] for k in valid)
    rates={k:(expected_budget-fixed)*weights[k]/total/expected_counts[k] for k in valid}
    return {'salary':fixed,'weekly_wage':fixed/52,'years':years,'signing':signing,'agent_rate':agent_rate,'bonuses':rates,'guaranteed':fixed,'expected':fixed+sum(rates[k]*expected_counts[k] for k in valid),'maximum':fixed+sum(rates[k]*max_counts[k] for k in valid)}

def sponsor_quote(fame,recognition,fans,star,brand_fit,market_power=1):
    # independent of transfer market value; annual EUR.
    score=.25*clamp(fame)+.25*clamp(recognition)+.20*clamp(star)+.15*clamp(brand_fit)+.15*clamp(fans/100000)
    return round(10_000*exp(score/15)*clamp(market_power,.25,2),2)

def win_revenue(annual_revenue, expected_points_added, rank_reward_per_point, qualification_delta=0, qualification_prize=0):
    """Incremental points/qualification expectations from club's scouting model."""
    return max(0,min(annual_revenue*.35,expected_points_added*rank_reward_per_point+clamp(qualification_delta,0,1)*qualification_prize))

def salary_budget(club_annual_revenue, role_salary, scouting_score, fan_revenue, competition=0, wage_room=None):
    """Expected annual compensation, not market value times a fixed rate."""
    base=role_salary*clamp(.65+.55*scouting_score/100,.65,1.2)
    value=(base+max(0,fan_revenue)*.18)*(1+.20*clamp(competition,0,1))
    return max(0,min(value,wage_room if wage_room is not None else float('inf')))

def signing_quote(annual_pay, years, free_agent=False, competition=0):
    return round(annual_pay*(.08+.035*years+(.35 if free_agent else 0)+.15*clamp(competition,0,1)),2)
