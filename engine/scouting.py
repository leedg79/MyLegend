"""Private observation layer. Only observe() receives simulation attributes.
All other decision modules receive reports/public records, never OVR or PA.
"""
from dataclasses import dataclass, field, asdict
from random import Random
from math import sqrt
from statistics import mean
import hashlib

AREAS = {'attack': ('shooting','heading','decisions'), 'technique': ('touch','dribble','step'),
         'passing': ('kick','vision','creativity'), 'defence': ('tackle','heading','concentration'),
         'mental': ('decisions','concentration','composure','leadership'),
         'physical': ('pace','acceleration','agility','strength','stamina','recovery','jump')}
GRADES = ('F','F+','E-','E','E+','D-','D','D+','C-','C','C+','B-','B','B+','A-','A','A+')
# Grade B corresponds to 75 on the global reference scale.
CUTS = (0,20,25,30,35,40,45,50,55,60,65,70,75,80,85,90,95)
ROLE = {'GK':(.02,.08,.10,.30,.30,.20),'CB':(.06,.10,.12,.40,.20,.12),
        'FB':(.10,.15,.20,.25,.12,.18),'DM':(.08,.15,.25,.25,.17,.10),
        'CM':(.10,.20,.30,.12,.18,.10),'AM':(.22,.25,.25,.03,.15,.10),
        'WG':(.23,.28,.15,.03,.10,.21),'ST':(.40,.19,.08,.03,.12,.18)}
ALIASES={'LW':'WG','RW':'WG','WF':'WG','LF':'WG','RF':'WG','LB':'FB','RB':'FB','LWB':'FB','RWB':'FB','CF':'ST','SS':'ST','CDM':'DM','CAM':'AM'}

def clamp(x,lo=0,hi=100): return max(lo,min(hi,x))
def role_key(role): return ALIASES.get(role,role) if ALIASES.get(role,role) in ROLE else 'CM'
def grade(x): return GRADES[max(i for i,t in enumerate(CUTS) if clamp(x)>=t)]
def role_score(areas,role): return sum(areas[k]*w for k,w in zip(AREAS,ROLE[role_key(role)]))
def stable_rng(*parts): return Random(int.from_bytes(hashlib.sha256('|'.join(map(str,parts)).encode()).digest()[:8],'big'))

def club_capability(reputation,annual_revenue,club_id):
    rng=stable_rng('club',club_id); money=clamp(annual_revenue/800_000_000*100)
    return (round(clamp(15+.48*reputation+.35*money+rng.uniform(-12,12))),
            round(clamp(20+.48*reputation+.25*money+rng.uniform(-18,18)+(rng.uniform(10,30) if rng.random()<.15 else 0))))

def discovery_probability(scope,region_distance,visibility):
    return clamp((scope/100)**1.3*(1-.8*clamp(region_distance,0,1))+.40*clamp(visibility,0,1),0,1)

@dataclass
class ScoutReport:
    player_id:str
    observer_id:str
    role:str
    age:int
    quality:float
    reference:float=75
    count:int=0
    last_day:int=0
    estimates:dict=field(default_factory=dict)
    future_center:float|None=None
    future_width:float|None=None
    opinions:dict=field(default_factory=dict)
    form:float=50
    def score(self): return role_score(self.estimates,self.role) if self.estimates else None
    def relative(self,x): return clamp(x+75-self.reference)
    def public(self):
        s=self.score()
        return {'player_id':self.player_id,'observer_id':self.observer_id,'observations':self.count,
                'areas':{k:grade(self.relative(v)) for k,v in self.estimates.items()},
                'current':grade(self.relative(s)) if s is not None else 'N/A',
                'future': [grade(self.relative(self.future_center-self.future_width)),grade(self.relative(self.future_center+self.future_width))] if self.future_center is not None else None,
                'opinions':[k for k,v in self.opinions.items() if v>=.6], 'last_day':self.last_day}

def observe(report,attrs,day,*,growth_observed=0,form=50,traits=(),mode='match'):
    """No true PA input. Persistent scout bias + noisy observations; accumulated evidence.
    Training observations may be more informative than match observations.
    """
    if report.count and day<=report.last_day: return report
    q=clamp(report.quality)/100; n=report.count+1
    rng=stable_rng(report.observer_id,report.player_id,day,mode)
    bias=stable_rng('bias',report.observer_id,report.player_id)
    sigma=2+19*(1-q)**1.3; noise=1 if mode=='match' else .8
    for area,keys in AREAS.items():
        true=mean(attrs[k] for k in keys)
        observed=clamp(true+bias.gauss(0,sigma*.55)+rng.gauss(0,sigma*noise))
        report.estimates[area]=observed if n==1 else report.estimates[area]+(observed-report.estimates[area])/min(n,12)
    report.count=n; report.last_day=day; report.form=clamp(form)
    # Forecast based on observed age and growth, not hidden potential/type.
    center=clamp(report.score()+max(0,25-report.age)*1.25+clamp(growth_observed,-3,6)*1.5+bias.gauss(0,sigma*.45))
    report.future_center=center if n==1 else report.future_center+(center-report.future_center)/min(n,8)
    report.future_width=2+sigma*.65+10/sqrt(n)+max(0,21-report.age)*.6
    for trait in ('개인주의적','득점 욕심이 강함','팀원과 불화가 잦음','카드 수집가','훈련에 성실함','전술 이해도가 높음'):
        p=.5+.48*q if trait in traits else .22*(1-q)
        seen=float(rng.random()<p)
        report.opinions[trait]=seen if n==1 else report.opinions.get(trait,0)+(seen-report.opinions.get(trait,0))/min(n,10)
    return report

def decision_score(report, recent, long_term, fit, trust, reputation, kind='selection'):
    if report.score() is None: return None
    future=report.future_center if report.future_center is not None else report.score()
    v=(report.score(),recent,long_term,fit,future,trust,reputation)
    weights={'selection':(.25,.25,.10,.20,0,.15,.05),'callup':(.25,.25,.10,.15,.15,.05,.05),'recruitment':(.25,.15,.10,.20,.15,.05,.10)}[kind]
    return sum(clamp(a)*b for a,b in zip(v,weights))

@dataclass(frozen=True)
class PublicSeason:
    player_id:str
    name:str
    age:int
    role:str
    rating:float
    minutes:int
    areas:dict # public performance percentiles, not attribute scores
    market_value:float
    year:int
    career_level:float|None=None # publicly achieved level as of evaluation date
    level:float=1.0 # competition difficulty relative to top division

def performance_similarity(a,b):
    distance=mean(abs(a.areas[k]-b.areas[k]) for k in AREAS)/100
    return distance+.22*abs(a.rating-b.rating)/3+.10*abs(a.level-b.level)

def media_report(subject, contemporaries, history, as_of_year, hype=.5):
    """Only public performance. Historic examples cannot use future-year data."""
    eligible=[p for p in contemporaries if p.year<=as_of_year and p.player_id!=subject.player_id and role_key(p.role)==role_key(subject.role) and p.market_value>subject.market_value]
    current=min(eligible,key=lambda p:performance_similarity(subject,p),default=None)
    known=[p for p in history if p.year<=as_of_year and p.player_id!=subject.player_id and abs(p.age-subject.age)<=1 and role_key(p.role)==role_key(subject.role) and p.career_level is not None and p.market_value>subject.market_value]
    known=sorted(known,key=lambda p:performance_similarity(subject,p))[:20]
    known=sorted(known,key=lambda p:p.career_level)
    # youth hype shifts comparison band upward; no PA access.
    uplift=clamp((24-subject.age)/8,0,1)*clamp(hype,0,1)*.25
    lo=known[int((len(known)-1)*(.25+uplift))] if known else None
    hi=known[int((len(known)-1)*min(1,.75+uplift))] if known else None
    return {'areas':{k:grade(v) for k,v in subject.areas.items()},'current':current.name if current else None,
            'future':[lo.name,hi.name] if lo and hi else None,'sample':len(known),
            'opinion': '어린 나이에 인상적인 경기력을 보여 성장 기대가 크다.' if subject.age<21 and subject.rating>=7 else '최근 경기 기록을 중심으로 평가했다.',
            'confidence':'낮음' if subject.minutes<450 or len(known)<5 else '보통'}
