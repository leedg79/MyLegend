"""Deterministic NPC catalogue and protagonist-only social state."""
from dataclasses import dataclass, field, asdict
from datetime import date, timedelta
from pathlib import Path
import random, json
from collections import Counter
import npc_catalogue as npc
from functools import lru_cache
from copy import deepcopy

START = date(2018, 7, 1)
FAMOUS = {'ACT','MOD','SNG','SPM','SPF'}
LANG = dict(EN='영어', SC='영어', ES='스페인어', DE='독일어', IT='이탈리아어', FR='프랑스어', NL='네덜란드어', PT='포르투갈어', TR='튀르키예어', KR='한국어', JP='일본어')
HOBBIES = {'ACT':'영화 독서 여행 음악', 'MOD':'패션 사진 운동 여행', 'SNG':'음악 작곡 영화 여행', 'SPM':'운동 게임 자동차 음악', 'SPF':'운동 음악 여행 독서', 'WFC':'축구 음악 게임 영화', 'AGT':'골프 축구 여행 독서', 'MED':'스포츠 독서 영화 사진', 'LAW':'독서 골프 미술 여행', 'BIZ':'투자 골프 예술 여행', 'DOC':'운동 여행 독서 음악'}
WEALTH = {'ACT':(10000,800000),'MOD':(10000,500000),'SNG':(20000,1500000),'SPM':(10000,2000000),'SPF':(10000,2000000),'WFC':(0,150000),'AGT':(200000,10000000),'MED':(20000,800000),'LAW':(50000,2000000),'BIZ':(1000000,500000000),'DOC':(20000,1000000)}

def age_on(birth, day):
    b = date.fromisoformat(birth)
    return day.year-b.year-((day.month,day.day)<(b.month,b.day))

@lru_cache(maxsize=1)
def _legacy_catalogue():
    rng = random.Random(4106)
    counts = Counter(); result = {}
    for line in Path(__file__).with_name('social_profiles.txt').read_text().splitlines():
        group,name,country,sex,age,looks,mbti,fame,job = line.split('|')
        age,fame = int(age),int(fame); counts[group]+=1
        ident = f'{group}{counts[group]:02d}'
        birthday = START.replace(year=START.year-age)-timedelta(days=rng.randrange(365))
        lo,hi = WEALTH.get(group,(0,5000) if age<20 else (1000,50000))
        wealth = round(lo+(hi-lo)*rng.random()**3*(.4+.6*fame/100))
        if age<18: wealth=min(wealth, 5000 if group not in FAMOUS else 100000)
        student = group in {'FRD','CIV','FAM'} and age<20
        result[ident] = dict(id=ident,name=name,country=country,residence=country,sex=sex,birth=birthday.isoformat(),appearance=looks,mbti=mbti,fame=fame,wealth=wealth,job='학생' if student else job,future_job=job,career_age=26 if job in {'의사','변호사','약사','수의사'} else 22,group=group,hobbies=rng.sample(HOBBIES.get(group,'음악 게임 스포츠 독서 영화 여행').split(),rng.randint(2,4)),values={'성취':rng.randint(35,85),'안정':rng.randint(45,85) if mbti[-1]=='J' else rng.randint(20,75),'공감':rng.randint(55,90) if mbti[2]=='F' else rng.randint(25,80),'자율':rng.randint(40,90)},skill=rng.randint(60,95),photo_id=ident)
    return result

def catalogue():
    people = npc.db_catalogue()
    if people is not None:
        return people
    return deepcopy({i:p for i,p in _legacy_catalogue().items() if p['group'] != 'FAM'})

# activity -> (route, eligible groups, fame threshold, minimum cash, cost, hours)
EVENTS = {
 'agent':('active',{'AGT'},0,0,0,1),'coach':('active',{'DOC'},0,100,100,2),'injury':('active',{'DOC'},0,0,0,1),'nutrition':('active',{'DOC'},0,50,50,1),'legal':('active',{'LAW'},0,100,100,1),'finance':('active',{'LAW'},0,1000,100,1),'business':('active',{'BIZ'},35,10000,0,2),'language':('active',{'TUT'},0,30,30,1),
 'agent_offer':('passive',{'AGT'},0,0,0,1),'interview':('passive',{'MED'},10,0,0,1),'broadcast':('passive',{'MED'},35,0,0,2),'advert':('passive',{'BIZ'},30,0,0,3),'investment_offer':('passive',{'BIZ','LAW'},40,10000,0,1),'coach_offer':('passive',{'DOC'},0,0,0,1),'charity':('passive',{'BIZ'}|FAMOUS,45,0,0,2),'party':('passive',FAMOUS,40,0,0,3),'contact':('passive',FAMOUS|{'CIV'},30,0,0,1),
 'cafe':('chance',{'CIV','FRD'}|FAMOUS,0,10,10,1),'shopping':('chance',{'CIV','MOD','ACT'},0,30,30,2),'travel':('chance',{'CIV'}|FAMOUS,0,200,200,6),'hobby':('chance',{'CIV','FRD','SPM','SPF'},0,15,15,2),'spectator':('chance',{'SPM','SPF','CIV'},0,20,20,3),'club_event':('chance',{'WFC','BIZ'},0,0,0,2),'shoot':('chance',{'ACT','MOD','SPM','SPF'},30,0,0,3),'tv':('chance',{'ACT','SNG','MED'},35,0,0,3),'awards':('chance',FAMOUS|{'BIZ'},45,0,0,3),'introduction':('chance',set(),0,0,0,1)}

@dataclass
class SocialState:
    country: str = 'KR'
    birthday: str = '2002-07-01'
    day: str = '2018-07-01'
    cash: int = 1000
    fame: int = 0
    potential: int = 100
    first_team: bool = False
    injured: bool = False
    contracts: dict = field(default_factory=dict)
    relationships: dict = field(default_factory=dict)
    cooldowns: dict = field(default_factory=dict)
    languages: dict = field(default_factory=dict)
    hours_used: int = 0
    seed: int = 41
    rolls: int = 0
    log: list = field(default_factory=list)
    offers: dict = field(default_factory=dict)
    club_people: dict = field(default_factory=dict)
    location: str = ''
    current_club: str = ''
    processed_week: int = 0
    injury_days: int = 0
    weekly_wage: int | None = None
    ledger: list = field(default_factory=list)
    referral_offers: dict = field(default_factory=dict)
    economy: dict | None = None
    story_restricted: bool = False

    @property
    def date(self): return date.fromisoformat(self.day)
    @property
    def age(self): return age_on(self.birthday,self.date)
    def rng(self):
        self.rolls+=1
        return random.Random(self.seed*1000003+self.rolls)
    def profile(self, ident):
        raw = self.club_people.get(ident)
        if raw is None:
            raw = npc.raw_profile(ident)
            if raw is None:
                if ident.startswith('FAM'):
                    raise KeyError(ident)
                raw = _legacy_catalogue()[ident]
        p = npc.current_profile(raw, self.date)
        if p.get('group') == 'FAM':
            p['country'] = p['residence'] = self.country
        years = max(0, self.date.year-2018)
        if p['wealth'] is not None and p.get('job') not in {'학생','대학생'}:
            p['wealth'] += years * max(0,p['wealth']//30)
        return p
    def register(self, ident, route):
        p = self.profile(ident)
        if not npc.available(p,self):
            raise ValueError('스토리 전용 인물입니다')
        if ident not in self.relationships:
            self.relationships[ident] = dict(origin=route, since=self.day, last=self.day, intimacy=60 if ident.startswith('FAM') else 25 if route=='basic' else 5, trust=65 if ident.startswith('FAM') else 20, affinity=20, status='가족' if ident.startswith('FAM') else '지인', active=True)
        self.relationships[ident]['active']=True
        self.relationships[ident].pop('residence_blocked', None)
    def initialize(self):
        for ident,p in catalogue().items():
            if p['group']=='FRD' and self.profile(ident).get('residence') == (self.location or self.country) and npc.available(p,self): self.register(ident,'basic')
        self.languages.setdefault(LANG[self.country],100)
    def set_club(self, people):
        for ident in self.club_people:
            if ident in self.relationships: self.relationships[ident]['active']=False
        for p in people:
            p = npc.staff_override(p)
            self.club_people[p['id']]=p
            self.register(p['id'],'basic')
    def advance(self, days=1):
        if days<1: raise ValueError('날짜 오류')
        self.day=(self.date+timedelta(days=days)).isoformat(); self.hours_used=0; self.offers.clear(); self.referral_offers.clear()
    def candidates(self, activity, *, location=None, introducer=None):
        route,groups,threshold,minimum,cost,hours=EVENTS[activity]
        if self.fame<threshold or self.cash<minimum or self.hours_used+hours>6: return []
        if activity=='injury' and not self.injured: return []
        if activity=='agent_offer' and (self.potential<75 or 'agent' in self.contracts): return []
        if activity in {'shoot','tv'} and activity not in self.contracts: return []
        if activity=='introduction' and (introducer not in self.relationships or self.relationships[introducer]['intimacy']<35): return []
        loc = location or self.location or self.country
        out = []
        for ident, raw in catalogue().items():
            if (route != 'passive' and ident in self.relationships and not self.relationships[ident].get('residence_blocked')) or not npc.available(raw,self):
                continue
            p = npc.current_profile(raw,self.date)
            group = p['group']
            if activity == 'introduction':
                q = self.profile(introducer)
                if group == 'FAM' or not (group == q['group'] or p['residence'] == q['residence']):
                    continue
            elif group not in groups:
                continue
            if group in FAMOUS and (not self.first_team or self.fame < max(10,p['fame']-25)):
                continue
            if p['age'] is None or (group in {'FRD','CIV'} and abs(p['age']-self.age)>6):
                continue
            if route == 'active' and p['age'] < 18:
                continue
            if activity == 'language' and p['country'] != loc:
                continue
            if p.get('residence') != loc:
                continue
            purpose = {'coach_offer':'coach','investment_offer':'finance'}.get(activity,activity)
            if not (purpose == 'finance' and group == 'BIZ') and not npc.matches_job(p,purpose):
                continue
            if self.cooldowns.get(f'{activity}:{ident}','') > self.day:
                continue
            out.append(p)
        return [p['id'] for p in sorted(out,key=lambda p:npc.rank_key(p,loc))]
    def offer(self, activity, **kwargs):
        route=EVENTS[activity][0]; choices=self.candidates(activity,**kwargs); rng=self.rng()
        if route=='chance' and rng.random()>.30: choices=[]
        if route=='passive' and rng.random()>min(.65,.08+self.fame/180): choices=[]
        if route!='active': rng.shuffle(choices)
        choices=choices[:3 if route=='active' else 1]
        self.offers[activity]=choices
        return choices
    def respond(self, activity, ident, decision='accept'):
        if ident not in self.offers.get(activity,[]): raise ValueError('제시되지 않은 인물')
        if decision not in {'accept','decline','hold'}: raise ValueError('선택 오류')
        if decision=='hold': return False
        route,_,_,minimum,cost,hours=EVENTS[activity]
        if decision=='accept' and ((route!='passive' and ident in self.relationships and not self.relationships[ident].get('residence_blocked')) or not npc.available(self.profile(ident),self)): raise ValueError('현재 탐색 조건 미충족')
        if decision=='accept' and self.profile(ident).get('residence') != (self.location or self.country): raise ValueError('현재 거주국 조건 미충족')
        if decision=='accept' and (self.cash<max(minimum,cost) or self.hours_used+hours>6): raise ValueError('시간 또는 비용 부족')
        self.offers.pop(activity); self.cooldowns[f'{activity}:{ident}']=(self.date+timedelta(days=1 if route=='active' else 14)).isoformat()
        if decision=='decline': return False
        self.cash-=cost; self.hours_used+=hours; self.register(ident,route)
        if cost: self.ledger.append({'day':self.day,'kind':activity,'amount':-cost})
        self.interact(ident,'talk',cost_hours=0)
        if activity in {'agent','agent_offer','coach','coach_offer'}: self.contracts['agent' if 'agent' in activity else 'coach']=ident
        if activity=='advert': self.contracts['shoot']=ident
        if activity=='broadcast': self.contracts['tv']=ident
        if activity=='language' and self.economy is None:
            lang=self.profile(ident)['job']; self.languages[lang]=min(100,self.languages.get(lang,0)+3)
        self.log.append(dict(day=self.day,activity=activity,person=ident)); return True
    def interact(self, ident, action='talk', *, cost_hours=1):
        if ident not in self.relationships or not self.relationships[ident].get('active'): raise ValueError('미등록 관계')
        if action not in {'talk','hobby','support','conflict','date','breakup'}: raise ValueError('행동 오류')
        r=self.relationships[ident]; p=self.profile(ident)
        if not npc.available(p,self): raise ValueError('스토리 전용 인물입니다')
        if self.hours_used+cost_hours>6: raise ValueError('시간 부족')
        if action=='date':
            if not romance_allowed(self,p) or abs(p['age']-self.age)>3 or r['affinity']<60 or r['intimacy']<50: raise ValueError('교제 조건 미충족')
            if any(x['status'] in ('연인','동거','약혼','배우자') for k,x in self.relationships.items() if k!=ident): raise ValueError('기존 연인 관계')
            r['status']='연인'
        if action=='breakup':
            if r['status']!='연인': raise ValueError('연인 관계 아님')
            r['status']='지인'
        delta={'talk':(3,2,2),'hobby':(5,2,4),'support':(4,6,3),'conflict':(-8,-10,-6),'date':(4,3,5),'breakup':(-15,-8,-20)}[action]
        for k,d in zip(('intimacy','trust','affinity'),delta): r[k]=max(0,min(100,r[k]+d))
        if r['status']=='지인' and r['intimacy']>=40: r['status']='친구'
        r['last']=self.day; self.hours_used+=cost_hours
        return r
    def offer_referral(self, introducer, purpose="social"):
        from referrals import offer
        return offer(self, introducer, purpose)
    def respond_referral(self, ident, decision="accept"):
        from referrals import respond
        return respond(self, ident, decision)
    def save(self,path): Path(path).write_text(json.dumps(asdict(self),ensure_ascii=False),encoding='utf-8')
    @classmethod
    def load(cls,path): return cls(**json.loads(Path(path).read_text(encoding='utf-8')))


def romance_allowed(state,p):
    if not npc.available(p,state) or p.get('age') is None:
        return False
    enabled = p.get('romance_enabled',p.get('group') in {'FRD','CIV','ACT','MOD','SNG','SPM','SPF'})
    return bool(enabled) and state.age >= 18 and p['age'] >= max(18,p.get('adult_romance_min_age') or 18)


def club_staff(club_id, country, seed=41):
    """Stable generated staff, independent of Python hash randomization."""
    rng=random.Random(f'{seed}:{club_id}'); names={
      'EN':('James Daniel Oliver Emma Grace Alice','Morgan Taylor Bennett Harris'),
      'SC':('Liam Rory James Isla Fiona','Campbell Reid Fraser MacLeod'),
      'ES':('Pablo Javier Diego Elena Laura','García Martín Romero Torres'),
      'DE':('Lukas Leon Felix Anna Clara','Müller Weber Fischer Braun'),
      'IT':('Marco Luca Paolo Sofia Giulia','Rossi Conti Moretti Riva'),
      'FR':('Louis Antoine Hugo Camille Claire','Martin Laurent Moreau Durand'),
      'NL':('Daan Noah Robin Eva Sara','Jansen Bakker Visser Smit'),
      'PT':('João Miguel Tiago Ana Marta','Silva Costa Santos Lopes'),
      'TR':('Emir Ali Deniz Leyla Elif','Kaya Demir Yılmaz Aslan'),
      'KR':('민준 지훈 현우 서연 지민','김 이 박 최 정'),
      'JP':('켄 유타 유키 미카 리나','사토 다나카 모리 하야시')}
    first,last=names[country]; first=first.split(); last=last.split(); used=set(); out=[]
    for index,role in enumerate(('구단주','단장','감독','수석코치','공격코치','수비코치','골키퍼코치','체력코치','팀 의료진')):
        while True:
            i=rng.randrange(len(first)); a=first[i]; b=rng.choice(last); name=b+a if country=='KR' else b+' '+a if country=='JP' else a+' '+b
            if name not in used: used.add(name); break
        age=rng.randint(42,65) if index<3 else rng.randint(30,55); ident=f'CLUB:{club_id}:{index}'
        out.append(dict(id=ident,name=name,country=country,residence=country,sex='F' if i>=len(first)-2 else 'M',birth=f'{2018-age}-07-01',appearance=rng.choice('BCCCD'),mbti=rng.choice(['ESTJ','ENTJ','ISTJ','ENFJ','INTJ','ISFJ']),fame=rng.randint(5,45),wealth=rng.randint(50000,500000) if index else rng.randint(1000000,50000000),job=role,future_job=role,career_age=18,group='CLUB',hobbies=['축구','독서'],values={'성취':rng.randint(50,90)},skill=rng.randint(55,90),photo_id='generated_common'))
    return [npc.staff_override(p) for p in out]
