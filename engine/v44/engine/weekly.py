"""Calendar-based career progression using the approved growth coefficients."""
from dataclasses import dataclass, field
from statistics import mean
from random import Random
from engine import FIELDS, simulate
from career import Career
from growth import threshold
MENTAL=set('vision decisions concentration composure creativity leadership'.split())
TECH=set('touch dribble kick shooting heading tackle step'.split())
PROFILES={'hero':(100,1.30,1.15),'super95':(95,1.30,1.),'normal90':(90,1.,1.),'super80':(80,1.30,1.)}
COACHING=(1.,1.12,1.25)
MATCH_LEVEL=(1.,1.25,1.5)
QUALITY=(48,62,78)
SESSIONS=('recovery','technique','tactics','position','team')
WEIGHTS={'mental':(.5,.75,2.,.75,1.),'technical':(.25,1.75,.5,1.5,1.),'physical':(2.,.5,.5,1.,1.)}
MENTAL_EVENTS={'vision':('passes','key_pass'),'decisions':('passes','interceptions'),'concentration':('interceptions','tackles','recoveries'),'composure':('shots','completed'),'creativity':('key_pass','dribbles'),'leadership':()}
def group(k):return 'mental' if k in MENTAL else 'technical' if k in TECH else 'physical'
@dataclass
class WeeklyCareer(Career):
    attributes:dict=field(default_factory=lambda:dict.fromkeys(FIELDS,40))
    profile:str='hero'
    week:int=0
    growth_seed:int=1
    booster_enabled:bool=True
    position:str=""
    weekly_history:list=field(default_factory=list)
    social_club_id:str=''
    social_country:str='ES' 
    @property
    def tier(self):
        avg=mean(self.attributes.values())
        return 0 if avg<55 else 1 if avg<70 else 2
    def train(self,*args,**kwargs):raise ValueError('Use advance_week for scheduled training')
    def training(self,*args,**kwargs):raise ValueError('Use advance_week for scheduled training')
    def play(self,*args,**kwargs):raise ValueError('Use advance_week for scheduled matches')
    def advance_week(self,*,play_match=True,chooser=None,training_sessions=5,roster_tier=None,injury_days=None):
        if not isinstance(training_sessions,int) or not 0<=training_sessions<=5:raise ValueError('0–5 sessions')
        potential,talent,boost=PROFILES[self.profile]
        rng=Random(self.growth_seed*1000003+self.week)
        tier=self.tier if roster_tier is None else roster_tier
        if tier not in (0,1,2): raise ValueError('팀 단계 오류')
        boost=boost if self.booster_enabled else 1.
        training={k:sum(WEIGHTS[group(k)][:training_sessions])*(4 if k in MENTAL else 17)*COACHING[tier]*boost for k in FIELDS}
        from economy import state as economy_state
        social = self.social_state()
        if social.economy is not None:
            multiplier = economy_state(social).training_multiplier()
            training = {k:v*multiplier for k,v in training.items()}
        raw_match=dict.fromkeys(FIELDS,0.);stats={};score=None
        if play_match and self.week%52<40:
            from tactics import Tactic
            match_tactics=(Tactic(formation='4231'),Tactic(formation='4231')) if self.position=='AM' else None
            totals,teams=simulate(tactics=match_tactics,seed=self.growth_seed*100003+self.week,quality=(QUALITY[tier],QUALITY[tier]),hero=self.slot,hero_profile=self.attributes,mode='choice' if chooser else 'auto',chooser=chooser)
            stats=dict(teams[0][self.slot].stats);score=[t['goals'] for t in totals];minutes=stats.get('minutes',0)
            for k in FIELDS:
                events=sum(stats.get(s,0) for s in MENTAL_EVENTS.get(k,()))
                exposure=.9+.1*min(1,events/8) if MENTAL_EVENTS.get(k) else 1.
                raw_match[k]=(95 if k in MENTAL else 10)*MATCH_LEVEL[tier]*minutes/90*exposure
            self.played+=1;self.training_points+=1
            self.history.append({'score':score,'stats':stats,'minutes':minutes})
        from role_growth import allocate
        from tactics import SHAPES
        role=self.position or SHAPES['433'][self.slot][1]
        training=allocate(training,self.attributes,role,potential,threshold)
        raw_match=allocate(raw_match,self.attributes,role,potential,threshold)
        earned={};gains={};agefactor=max(.35,1-.05*(self.age-16))
        for k in FIELDS:
            headroom=max(0,min(1,(potential-self.attributes[k])/15))
            value=(training[k]+raw_match[k])*.22*talent*agefactor*headroom*rng.uniform(.85,1.15)
            earned[k]=value;self.axp[k]+=value
            while self.attributes[k]<potential and self.axp[k]>=threshold(self.attributes[k]):
                self.axp[k]-=threshold(self.attributes[k]);self.attributes[k]+=1;gains[k]=gains.get(k,0)+1
            if self.attributes[k]>=potential:self.axp[k]=0.
        row={'week':self.week+1,'tier':tier,'sessions':training_sessions,'minutes':stats.get('minutes',0),'score':score,'training_raw':training,'match_raw':raw_match,'axp_earned':earned,'gains':gains,'mean':mean(self.attributes.values())}
        self.week+=1;self.age=16+self.week//52;year=2018+self.week//52;self.season=f'{year}/{(year+1)%100:02d}'
        from social_bridge import connect_week
        from league import NAMES
        row['social_offers']=connect_week(self,row,stats,club_id=self.social_club_id or NAMES[self.club],country=self.social_country,tier=tier,injury_days=injury_days)
        self.weekly_history.append(row);return row
