"""Publicity simulation based solely on public match events; no hidden ability inputs."""
from math import exp, log1p
from dataclasses import dataclass, asdict, field


def clamp(x, lo=0, hi=100):
    return max(lo,min(hi,x))


def exposure_weight(code,tier):
    if tier<2:return .12 if tier==0 else .25
    return {'UCL':2.1,'WORLD':3.,'EURO':2.,'UEL':1.5,'UECL':1.2,'ACL':1.25,'CWC':1.8,'A':1.25}.get(code,1. if code in ('ENG1','ESP1','GER1','ITA1','FRA1') else .65)

@dataclass
class Publicity:
    fame:float=0.
    recognition:float=0.
    fans:int=0
    followers:int=0
    reputation:float=50.
    week:int=0
    posts:list=field(default_factory=list)
    awards:list=field(default_factory=list)

    def advance(self,week,records,*,name='선수',nation_population=51e6,asia=True,star=50,fan_service=50):
        if week<=self.week:return
        gap=week-self.week
        self.fame*=.999**gap;self.recognition*=.993**gap
        self.fans=round(self.fans*.998**gap);self.followers=round(self.followers*.997**gap)
        for r in records:
            s=r.get('stats',{});minutes=s.get('minutes',r.get('minutes',0))
            if minutes<=0:continue
            weight=exposure_weight(r.get('competition',''),r.get('tier',2))
            rating=clamp(s.get('rating_sum',6.5),3,10)
            goals=s.get('goals',0);assists=s.get('assists',0);mom=s.get('mom',0)
            merit=max(0,.12+(rating-6.5)*.20+.22*goals+.16*assists+.3*mom)*weight
            self.fame=clamp(self.fame+merit*(1-self.fame/110))
            attention=max(0,.16+.24*(rating-6.5)+.4*goals+.24*assists+.4*mom)*weight
            self.recognition=clamp(self.recognition+attention*(1-self.recognition/105))
            if rating>=7.5 or goals>=2 or mom:
                self.posts.append({'week':week,'date':r.get('date'),'type':'경기 보도','text':f'{name}, {r.get("opponent","상대팀")}전 평점 {rating:.2f} · {goals}골 {assists}도움'})
        # Growth depends on public exposure and audience capacity, not PA/OVR.
        reach=min(2.0,1+max(0,nation_population)/300e6)* (1.12 if asia else 1)
        potential=max(0,nation_population)*.08+4e6*(self.recognition/100)**3
        new=max(0,self.recognition**2*.9*(.7+.006*star)*reach*(.7+.006*fan_service))
        if records:
            self.fans=round(max(0,min(potential,self.fans+new*(1-self.fans/max(1,potential)))))
            self.followers=round(max(self.fans,min(potential*3,self.followers+new*2.5)))
        if records and new>=20:
            self.posts.append({'week':week,'type':'SNS','text':f'최근 경기로 팬들의 관심 증가 · 팔로워 {self.followers:,}명'})
        self.posts=self.posts[-80:];self.week=week

    def achievement(self,key,kind,week):
        if key in self.awards:return
        gains={'title':3,'continental_title':6,'international_title':8,'individual_award':4,'national_debut':2}
        if kind not in gains:raise ValueError('unknown achievement')
        self.awards.append(key);gain=gains[kind]
        self.fame=clamp(self.fame+gain*(1-self.fame/110));self.recognition=clamp(self.recognition+gain*.8)

    def public(self):
        return {'fame':round(self.fame,2),'recognition':round(self.recognition,2),'fans':self.fans,'followers':self.followers,'reputation':round(self.reputation,2),'posts':self.posts[-12:]}


def update_hero(m,c):
    state=m.get('publicity');s=c.social_state()
    p=Publicity(**state) if state else Publicity(fame=s.fame,recognition=m['recognition'],fans=m['fan_count'],followers=m['fan_count'],week=m['last_fan_week'])
    if c.week>p.week:
        from datetime import timedelta
        start=(s.date-timedelta(days=7*(c.week-p.week))).isoformat()
        records=[r for r in c.history if start<r.get('date','')<=s.day]
        p.advance(c.week,records,name=c.name)
        # Replace only the bridge's legacy fame update; original engine unchanged.
        s.fame=round(p.fame,2);c.update_social(s)
    m['publicity']=asdict(p);m['recognition']=p.recognition;m['fan_count']=p.fans;m['last_fan_week']=p.week
    return p
