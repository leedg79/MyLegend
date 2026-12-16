"""Game economy, amounts in EUR; KRW conversion is a fixed gameplay convention."""
from dataclasses import dataclass, field, asdict
from datetime import date
from random import Random
from math import isfinite

KRW_PER_EUR = 1400

def eur(won):
    return round(won / KRW_PER_EUR, 2)

# Annual salary bands, won; per staff member per year.
STAFF_BANDS = [(1e8,(300,200,100)),(5e8,(750,500,250)),(1e9,(1500,1000,500)),(3e9,(3000,2000,1000)),(5e9,(6000,4000,2000)),(1e10,(10000,7000,4000)),(2e10,(20000,15000,10000)),(float('inf'),(30000,20000,10000))]
COACH_BONUS={'A':.20,'B':.10,'C':.05}
MEDICAL={'A':(.30,.20),'B':(.20,.10),'C':(.10,.05)}
HOUSE={'D':(1.5e8,700000),'C':(3e8,1400000),'B':(8e8,3000000),'A':(20e8,7000000),'S':(60e8,20000000)}
CITY={'London':2,'Paris':1.8,'Munich':1.5,'Amsterdam':1.5,'Manchester':1.3,'Milan':1.3,'Madrid':1.1,'Barcelona':1.1,'Rome':1,'Berlin':1,'Lisbon':.9,'Seoul':.9,'regional_EU':.7,'regional_KR_TR':.5}
CARS={'Volkswagen Golf':('D',3e7),'Hyundai i30':('D',2.5e7),'BMW 3 Series':('C',6e7),'Audi A4':('C',6e7),'BMW 5 Series':('B',9e7),'Mercedes-Benz E-Class':('B',9e7),'Mercedes-Benz S-Class':('A',2e8),'Porsche 911':('A',2e8),'Ferrari 488':('S',4e8),'Lamborghini Aventador':('S',6e8),'Rolls-Royce Phantom':('S',8e8)}
AD_BANDS={'D':(5e6,3e7),'C':(3e7,1e8),'B':(2e8,5e8),'A':(7e8,15e8),'S':(20e8,50e8),'S+':(50e8,150e8)}

def staff_fee(salary, grade):
    return eur(next(fees['ABC'.index(grade)] for cap,fees in STAFF_BANDS if round(salary*KRW_PER_EUR,-2)<cap)*10000)

def living_cost(monthly_income, fame):
    x=max(0,monthly_income*KRW_PER_EUR)
    points=[(0,0),(2e6,1e6),(5e6,1.75e6),(1e7,2.5e6),(5e7,7.5e6),(1e8,1e7),(5e8,3e7),(1e9,4e7)]
    for (a,b),(c,d) in zip(points,points[1:]):
        if x<=c: return eur((b+(d-b)*(x-a)/(c-a))*(1+.3*max(0,min(100,fame))/100))
    return eur(4e7*(x/1e9)**.4*(1+.3*max(0,min(100,fame))/100))

def post(s, kind, amount):
    if not isfinite(amount): raise ValueError('invalid amount')
    amount=round(amount,2); s.cash=round(s.cash+amount,2)
    s.ledger.append({'day':s.day,'kind':kind,'amount':amount})

def spend(s, kind, amount):
    if not isfinite(amount) or amount<0 or s.cash<amount: raise ValueError('비용 부족 또는 잘못된 금액')
    post(s,kind,-amount)

@dataclass
class Economy:
    annual_salary: float=0
    agent_rate: float=.10
    contract: dict=field(default_factory=dict)
    ads: dict=field(default_factory=dict)
    staff: dict=field(default_factory=dict)
    house: dict=field(default_factory=dict)
    cars: dict=field(default_factory=dict)
    investments: dict=field(default_factory=dict)
    tutor: dict=field(default_factory=dict)
    last_month: str=''
    month_income: float=0
    happiness: float=60
    stress: float=20
    status: float=0
    arrears: float=0
    market_seed: int=44
    market_rates: dict=field(default_factory=dict)

    def market_for(self,s):
        year=str(s.date.year)
        row=self.market_rates.get(year,{})
        return {"bank_rate":row.get("bank",{}).get(s.location or s.country,.02), "index_annual":row.get("sp500",.08)}

    def approve_contract(self,s,terms):
        if 'agent' not in s.contracts: raise ValueError('에이전트 필수')
        salary=float(terms['salary']); rate=float(terms.get('agent_rate',.1)); signing=float(terms.get('signing',0)); years=int(terms.get('years',1))
        if not all(isfinite(x) for x in (salary,rate,signing)) or salary<0 or signing<0 or not .1<=rate<=1 or not 1<=years<=5: raise ValueError('계약조건 오류')
        bonuses=terms.get('bonuses',{})
        if any(k not in {'appearance','goals','assists','clean_sheet','title'} or not isfinite(v) or v<0 for k,v in bonuses.items()): raise ValueError('수당 오류')
        self.annual_salary=salary; self.agent_rate=rate; self.contract=dict(terms,bonuses=bonuses,end_year=s.date.year+years,end_month=s.date.month,end_day=s.date.day)
        s.weekly_wage=salary/52
        post(s,'signing',signing); post(s,'agent_signing',-signing*rate)

    def weekly_pay(self,s,stats):
        if not self.contract: return False
        end=date(self.contract['end_year'],self.contract['end_month'],min(self.contract['end_day'],28))
        if s.date>=end:
            self.annual_salary=0; s.weekly_wage=0; self.contract={}; return False
        b=self.contract['bonuses']; appeared=stats.get('minutes',0)>0
        bonus=sum(b.get(k,0)*v for k,v in {'appearance':int(appeared),'goals':stats.get('goals',0),'assists':stats.get('assists',0),'clean_sheet':int(appeared and stats.get('clean_sheet',False)),'title':int(stats.get('title',False))}.items())
        wage=self.annual_salary/52
        post(s,'wage',wage); post(s,'agent_wage',-wage*self.agent_rate); post(s,'performance_bonus',bonus)
        self.month_income+=wage*(1-self.agent_rate)+bonus
        return True

    def ad_quote(self,s,popularity,appearance):
        score=.5*s.fame+.3*popularity+.2*appearance
        grade=next(g for floor,g in [(95,'S+'),(85,'S'),(70,'A'),(55,'B'),(35,'C'),(0,'D')] if score>=floor)
        lo,hi=AD_BANDS[grade]
        return grade,eur(1e9 if grade=='A' else (lo+hi)/2)

    def add_ad(self,s,brand,industry,annual):
        if 'agent' not in s.contracts or not s.first_team: raise ValueError('에이전트 및 1군 필수')
        if annual<=0 or not isfinite(annual) or any(a['industry']==industry for a in self.ads.values()): raise ValueError('광고 계약 오류')
        self.ads[brand]={'industry':industry,'annual':annual,'months':12}

    def hire(self,s,role,ident,grade):
        if role not in {'coach','medical','legal'} or grade not in 'ABC' or len(grade)!=1 or ident not in s.relationships: raise ValueError('고용 조건 오류')
        p=s.profile(ident)
        from npc_catalogue import matches_job
        if p['group']!=('LAW' if role=='legal' else 'DOC') or p['age'] < 18 or not matches_job(p, 'injury' if role=='medical' else role): raise ValueError('직종 오류')
        self.staff[role]={'id':ident,'grade':grade,'months':12}

    def hire_tutor(self,s,ident,language):
        if ident not in s.relationships or s.profile(ident)['group']!='TUT' or s.profile(ident)['job']!=language: raise ValueError('교사 오류')
        self.tutor={'id':ident,'language':language,'months':0}
        s.languages[language]=max(25,s.languages.get(language,0))

    def training_multiplier(self): return 1+COACH_BONUS.get(self.staff.get('coach',{}).get('grade'),0)
    def medical_effect(self): return MEDICAL.get(self.staff.get('medical',{}).get('grade'),(0,0))

    def home(self,s,grade,city,rent=True):
        price,monthly=HOUSE[grade]; factor=CITY[city]
        if self.house and not self.house['rent']: raise ValueError('기존 주택 매각 필요')
        price=eur(price*factor); monthly=eur(monthly*factor)
        if not rent: spend(s,'home_purchase',price)
        self.house={'grade':grade,'city':city,'price':price,'monthly':monthly,'rent':rent}

    def buy_car(self,s,model):
        if model in self.cars: raise ValueError('이미 보유')
        grade,price=CARS[model]; price=eur(price); spend(s,'car_purchase',price); self.cars[model]={'grade':grade,'price':price}

    def sell_asset(self,s,model=None):
        if model is None:
            if not self.house or self.house['rent']: raise ValueError('매각할 주택 없음')
            post(s,'home_sale',self.house['price']*.95); self.house={}
        else: post(s,'car_sale',self.cars.pop(model)['price']*.8)

    def invest(self,s,kind,amount,manager=None):
        if kind not in {'bank','stock','property','business'}: raise ValueError('투자 유형 오류')
        if kind in {'property','business'} and (manager not in s.relationships or s.profile(manager)['group']!='LAW' or not any(x in s.profile(manager)['job'] for x in ('자산','투자','금융','회계'))): raise ValueError('자산관리사 필수')
        if amount<=0: raise ValueError('투자금 오류')
        if kind in self.investments: raise ValueError('기존 투자 정산 후 추가')
        spend(s,'investment:'+kind,amount); self.investments[kind]={'principal':amount,'value':amount,'manager':manager,'year_start':amount,'fee_months':0}

    def withdraw(self,s,kind):
        a=self.investments.pop(kind); fee=0
        if a['manager']: fee=min(a['value'],a['principal']*.001*a.get('fee_months',0)/12+max(0,a['value']-a['year_start'])*.05)
        post(s,'investment_withdrawal:'+kind,a['value']-fee)

    def settle_month(self,s,*,bank_rate=.02,index_annual=.08):
        key=s.day[:7]
        if key==self.last_month: return False
        self.last_month=key
        for brand,a in list(self.ads.items()):
            post(s,'advert:'+brand,a['annual']/12); self.month_income+=a['annual']/12; a['months']-=1
            if not a['months']: del self.ads[brand]
        cost=living_cost(self.month_income,s.fame)
        if self.house: cost+=self.house['monthly'] if self.house['rent'] else self.house['price']*.01/12
        cost+=sum(a['price']*.01/12 for a in self.cars.values())
        for role,a in list(self.staff.items()):
            cost+=staff_fee(self.annual_salary,a['grade'])/12; a['months']-=1
            if not a['months']: del self.staff[role]
        if self.tutor:
            fee=eur(5e6)
            if s.cash>=cost+fee+self.arrears:
                cost+=fee; self.tutor['months']+=1
                if self.tutor['months']%12==0:
                    lang=self.tutor['language']; old=s.languages.get(lang,0); s.languages[lang]=min(100,25*(max(1,old//25)+1))
        due=cost+self.arrears; paid=min(max(0,s.cash),due); post(s,'monthly_expenses',-paid); self.arrears=due-paid
        rng=Random(f'{self.market_seed}:{key}')
        for kind,a in self.investments.items():
            rate={'bank':bank_rate/12,'stock':(1+index_annual)**(1/12)-1+rng.gauss(0,.035),'property':.05/12+rng.gauss(0,.012),'business':.15/12+rng.gauss(0,.05)}[kind]
            a['value']=max(0,a['value']*(1+rate))
            a['fee_months']=a.get('fee_months',0)+1
            if s.date.month==12 and a['manager']:
                fee=min(a['value'],a['principal']*.001*a.get('fee_months',0)/12+max(0,a['value']-a['year_start'])*.05); a['value']-=fee; a['year_start']=a['value']; a['fee_months']=0
        grade={'D':1,'C':2,'B':3,'A':4,'S':5}
        lifestyle=grade.get(self.house.get('grade'),1)+max([grade[a['grade']] for a in self.cars.values()] or [0])
        target=min(90,50+3*lifestyle+min(10,s.fame*.1))
        self.happiness=max(0,min(100,self.happiness+.2*(target-self.happiness)-(8 if self.arrears else 0)))
        self.stress=max(0,min(100,self.stress+(.2*(25-self.stress))+(10 if self.arrears else 0)))
        self.status=min(100,s.fame*.7+lifestyle*3)
        self.month_income=0
        return True

    def special_activity(self,s,ident,action,cost):
        if action not in {'hobby','date','support'} or not isfinite(cost) or cost<0 or s.cash<cost: raise ValueError('활동 오류')
        s.interact(ident,action); spend(s,'special:'+action,cost)
        self.happiness=min(100,self.happiness+2); self.stress=max(0,self.stress-2)


def club_budget(fame, league_factor=1, rank=10, teams=20):
    if not 1<=rank<=teams or teams<2 or league_factor<=0: raise ValueError('구단 입력 오류')
    bands=[(95,200,800),(90,150,600),(85,100,400),(80,60,250),(75,30,150),(70,15,80),(65,8,40),(60,4,20),(50,2,8),(0,.5,2)]
    _,cash,revenue=next(b for b in bands if fame>=b[0]); base=revenue*1e6
    income={'broadcast':base*.45*league_factor*(.75+.5*(teams-rank)/(teams-1)), 'tickets':base*.15,'goods':base*.10,'main_sponsor':base*.20,'sub_sponsor':base*.10}
    return {'cash':cash*1e6,'income':income,'operating_cost':sum(income.values())*.2}


def state(s): return Economy(**s.economy) if s.economy is not None else Economy()
def save(s,e): s.economy=asdict(e)
