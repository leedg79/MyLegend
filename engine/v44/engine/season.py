"""Calendar and competition layer; generated fixtures, historical date windows."""
from dataclasses import dataclass, field
from datetime import date, timedelta
from collections import Counter
from random import Random
from math import exp

D=date.fromisoformat
WINDOWS=[(D(a),D(b)) for a,b in [('2018-09-03','2018-09-11'),('2018-10-08','2018-10-16'),('2018-11-12','2018-11-20'),('2019-03-18','2019-03-26'),('2019-06-03','2019-06-11')]]
LEAGUES={'ENG':(20,'2018-08-10','2019-05-12'),'ESP':(20,'2018-08-17','2019-05-19'),'GER':(18,'2018-08-24','2019-05-18'),'FRA':(20,'2018-08-10','2019-05-24')}
# Representative matchday within each official round's date range, not exact fixtures.
DATES={
 'UCL':{'group':'2018-09-18 2018-10-02 2018-10-23 2018-11-06 2018-11-27 2018-12-11','R16':'2019-02-12 2019-03-05','QF':'2019-04-09 2019-04-16','SF':'2019-04-30 2019-05-07','final':'2019-06-01'},
 'UEL':{'group':'2018-09-20 2018-10-04 2018-10-25 2018-11-08 2018-11-29 2018-12-13','R32':'2019-02-14 2019-02-21','R16':'2019-03-07 2019-03-14','QF':'2019-04-11 2019-04-18','SF':'2019-05-02 2019-05-09','final':'2019-05-29'},
 'FA':{'R64':'2019-01-05','R32':'2019-01-26','R16':'2019-02-16','QF':'2019-03-16','SF':'2019-04-06','final':'2019-05-18'}}
@dataclass
class Fixture:
    competition:str
    day:date
    home:str
    away:str
    stage:str='league'
    neutral:bool=False
    score:tuple|None=None
    penalties:str|None=None

class Calendar:
    def __init__(self): self.fixtures=[]
    def add(self,f):
        if f.home==f.away: raise ValueError('self match')
        if any(g.day==f.day and {g.home,g.away}&{f.home,f.away} for g in self.fixtures):raise ValueError('fixture collision')
        self.fixtures.append(f);return f
    def free(self,teams,day,rest=2):
        return not any(abs((g.day-day).days)<rest and set(teams)&{g.home,g.away} for g in self.fixtures)
    def ordered(self):return sorted(self.fixtures,key=lambda f:(f.day,f.competition,f.home))

def round_robin(teams):
    a=list(teams)
    if len(set(a))!=len(a) or len(a)<2:raise ValueError('invalid teams')
    if len(a)%2:a.append(None)
    rounds=[]
    for r in range(len(a)-1):
        pairs=[]
        for i in range(len(a)//2):
            h,v=a[i],a[-1-i]
            if h is not None and v is not None:pairs.append((v,h) if (r+i)%2 else (h,v))
        rounds.append(pairs);a=[a[0],a[-1],*a[1:-1]]
    return rounds+[[(v,h) for h,v in pairs] for pairs in rounds]

def schedule_league(cal,code,teams,start=None,end=None,blackout=WINDOWS):
    if start is None:
        count,s,e=LEAGUES[code];start,end=D(s),D(e)
        if len(teams)!=count:raise ValueError('league size')
    rounds=round_robin(teams)
    # Weekend-first dates, with midweek slots only when necessary. Avoid existing cups and international windows.
    days=[start+timedelta(days=i) for i in range((end-start).days+1)]
    days=[d for d in days if not any(a<=d<=b for a,b in blackout) and cal.free(teams,d)]
    weekends=[d for d in days if d.weekday()==5 or d in (start,end)]
    chosen=[]
    for d in weekends:
        if all(abs((d-x).days)>=2 for x in chosen):chosen.append(d)
    for d in days:
        if len(chosen)>=len(rounds):break
        if all(abs((d-x).days)>=2 for x in chosen):chosen.append(d)
    chosen.sort()
    if len(chosen)<len(rounds):raise ValueError('insufficient dates')
    if len(chosen)>len(rounds):chosen=[chosen[round(i*(len(chosen)-1)/(len(rounds)-1))] for i in range(len(rounds))]
    return [cal.add(Fixture(code,d,h,a)) for d,pairs in zip(chosen,rounds) for h,a in pairs]

def standings(teams,fixtures):
    rows={t:Counter(P=0,W=0,D=0,L=0,GF=0,GA=0,Pts=0) for t in teams}
    played=[f for f in fixtures if f.score is not None]
    for f in played:
        for t,g,c in [(f.home,*f.score),(f.away,*f.score[::-1])]:
            rows[t].update(P=1,W=int(g>c),D=int(g==c),L=int(g<c),GF=g,GA=c,Pts=3 if g>c else int(g==c))
    key=lambda t:(rows[t]['Pts'],rows[t]['GF'],rows[t]['GF']-rows[t]['GA'])
    ordered=[]
    for k in sorted({key(t) for t in teams},reverse=True):
        tied=[t for t in teams if key(t)==k];mini=Counter()
        for f in played:
            if f.home in tied and f.away in tied:
                h,a=f.score;mini[f.home]+=3 if h>a else int(h==a);mini[f.away]+=3 if a>h else int(h==a)
        ordered.extend(sorted(tied,key=lambda t:(-mini[t],t)))
    return [dict(team=t,**rows[t],GD=rows[t]['GF']-rows[t]['GA']) for t in ordered]

def poisson(rng,lam):
    p=1.;n=0
    while p>exp(-lam):p*=rng.random();n+=1
    return n-1

def play(f,quality,seed,hero_club=None):
    if f.score is not None:raise ValueError('already played')
    if hero_club in (f.home,f.away) and hero_club is not None:
        from engine import simulate
        t,_=simulate(seed,quality=(quality[f.home],quality[f.away]));f.score=tuple(x['goals'] for x in t)
    else:
        rng=Random(seed);delta=(quality[f.home]-quality[f.away])/25;home=0 if f.neutral else .12
        f.score=(poisson(rng,1.35*exp(delta+home)),poisson(rng,1.35*exp(-delta-home)))
    return f.score

def knockout_round(cal,code,stage,teams,days,quality,seed,away_goals=False):
    if len(teams)%2 or len(days) not in (1,2):raise ValueError('invalid round')
    rng=Random(seed);teams=list(teams);rng.shuffle(teams);winners=[]
    for i,(h,a) in enumerate(zip(teams[::2],teams[1::2])):
        f=cal.add(Fixture(code,days[0],h,a,stage,stage=='final'));x,y=play(f,quality,seed+i*3)
        if len(days)==2:
            g=cal.add(Fixture(code,days[1],a,h,stage));u,v=play(g,quality,seed+i*3+1);x+=v;y+=u
            if x==y and away_goals and v!=f.score[1]:winners.append(h if v>f.score[1] else a);continue
        else:g=f
        if x==y:g.penalties=rng.choice([h,a]);winners.append(g.penalties)
        else:winners.append(h if x>y else a)
    return winners

def available_competitions(year):
    return ['UCL','UEL','ACL','domestic_cup','A','U21','Olympics','AsianGames_event']+(['UECL'] if year>=2021 else [])

LEAGUES['ITA']=(20,'2018-08-18','2019-05-26')
DATES['ACL']={'group':'2019-03-05 2019-03-12 2019-04-09 2019-04-23 2019-05-07 2019-05-21','final':'2019-11-09 2019-11-24'}
EVENT_WINDOWS={'A_2018_autumn':WINDOWS[:3],'A_2019_spring':WINDOWS[3:],
 'AsianCup2019':[(D('2019-01-05'),D('2019-02-01'))],
 'U21_Euro2019':[(D('2019-06-16'),D('2019-06-30'))],
 'AsianGames2018_event':[(D('2018-08-18'),D('2018-09-02'))]}

def group_stage(cal,code,groups,quality,seed):
    dates=list(map(D,DATES[code]['group'].split()));qualified=[]
    for j,teams in enumerate(groups):
        games=[]
        for i,(day,pairs) in enumerate(zip(dates,round_robin(teams))):
            for h,a in pairs:
                f=cal.add(Fixture(code,day,h,a,'group'));play(f,quality,seed+j*100+i*10+len(games));games.append(f)
        qualified.extend(r['team'] for r in standings(teams,games)[:2])
    return qualified

def simulate_cup(cal,code,teams,quality,seed,stages,away_goals=False):
    for i,stage in enumerate(stages):
        teams=knockout_round(cal,code,stage,teams,list(map(D,DATES[code][stage].split())),quality,seed+i*100,away_goals)
    if len(teams)!=1:raise ValueError('incomplete cup')
    return teams[0]

def import_fixtures(cal,records):
    """Import externally verified schedule; scores intentionally ignored."""
    return [cal.add(Fixture(r['competition'],D(r['date']),r['home'],r['away'],r.get('stage','league'),r.get('neutral',False))) for r in records]

class SeasonRunner:
    """Chronological fixture execution with persistent detailed squads when supplied."""
    def __init__(self,calendar,quality,players=(),detailed_club=None,seed=1):
        from roster_management import Manager
        self.calendar=calendar;self.quality=quality;self.players=list(players);self.detailed_club=detailed_club;self.seed=seed
        self.managers={c:Manager() for c in quality};self.day=None;self.records={}
    def run(self):
        from roster_management import play_fixture
        from match_lifecycle import recover_day
        for i,f in enumerate(self.calendar.ordered()):
            if self.day is not None:
                for _ in range((f.day-self.day).days):
                    for p in self.players:recover_day(p)
            self.day=f.day
            if f.score is not None:continue
            if self.detailed_club is not None and self.detailed_club in (f.home,f.away):
                log={};score,records=play_fixture(self.players,f.home,f.away,seed=self.seed+i,managers=(self.managers[f.home],self.managers[f.away]),day=f.day,match_log=log)
                if log.get('abandoned'):raise RuntimeError('abandoned match requires adjudication')
                f.score=tuple(score);self.records[(f.day,f.home,f.away)]=records
            else:play(f,self.quality,self.seed+i)
        return self.records
