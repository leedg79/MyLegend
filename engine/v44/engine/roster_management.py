"""Shared roster rules, NPC arithmetic growth and deterministic lineup selection."""
from dataclasses import dataclass, field
from datetime import date, timedelta
from hashlib import sha256
from random import Random
from statistics import mean
from engine import FIELDS, simulate
from tactics import SHAPES, Tactic
from weekly import MENTAL, WEIGHTS, group, COACHING, MATCH_LEVEL
from growth import threshold

TIERS=('youth','reserve','first')
# Fictional common calendar; replace per federation when real leagues are added.
WINDOWS=((1,1,1,31),(7,1,8,31))
def market_open(day):
    return any((m,d)<=(day.month,day.day)<=(em,ed) for m,d,em,ed in WINDOWS)

def stable_rng(id):
    return Random(int.from_bytes(sha256(id.encode()).digest()[:8],'big'))

@dataclass
class PlayerRecord:
    id:str
    club:str
    positions:tuple
    attributes:dict=field(default_factory=lambda:dict.fromkeys(FIELDS,40.))
    tier:str='youth'
    potential:int=90
    superrookie:bool=False
    hero:bool=False
    age:int=16
    fitness:float=100
    form:float=6.5
    loan_from:str|None=None
    growth_weeks:int=0
    injury_days:int=0
    scout_overall:dict=field(default_factory=dict)
    recent_ratings:list=field(default_factory=list)
    accumulated_fatigue:float=0
    intuition_until:date|None=None
    # Constant difference between imported FIFA-calibrated OVR and engine skill score.
    # This preserves non-role skill profiles; future growth changes actual attributes.
    ovr_offset:float=0.0
    traits:tuple=()
    @property
    def growth_factor(self):return stable_rng(self.id).uniform(.9,1.1)

def move(p, club, tier, day, kind='internal'):
    if tier not in TIERS:raise ValueError('invalid tier')
    if kind not in ('internal','transfer','loan','return'):raise ValueError('invalid movement')
    if kind=='internal':
        if p.club!=club:raise ValueError('internal club mismatch')
        if p.tier!=tier and 'first' not in (p.tier,tier) and not market_open(day):raise ValueError('market closed')
    else:
        if not market_open(day):raise ValueError('market closed')
        if club==p.club:raise ValueError('same club')
        if kind=='return' and p.loan_from!=club:raise ValueError('invalid return')
        if kind!='return' and p.loan_from is not None:raise ValueError('already on loan')
        if kind=='loan':p.loan_from=p.club
        if kind=='return':p.loan_from=None
    p.club,p.tier=club,tier

KEYS={'GK':('concentration','decisions','agility','jump','composure'), 'CB':('tackle','heading','strength','decisions','concentration'), 'FB':('pace','stamina','tackle','kick','acceleration'), 'DM':('tackle','decisions','kick','vision','concentration'), 'CM':('kick','vision','decisions','touch','stamina'), 'WG':('dribble','pace','acceleration','touch','creativity'), 'ST':('shooting','composure','touch','decisions','pace')}
from tactics import BASE_GROUP

def overall(p, role):
    from role_growth import score
    return max(0.,min(100.,round(score(p.attributes,role)+p.ovr_offset,10)))

@dataclass
class Manager:
    rotation:int=50
    fixtures:int=0
    rotation_period:int=3
    minimum_fitness:float=35
    injury_cover_days:int=14
    poor_form:float=6.0
    usable_gap:float=8.0
    intuition_probability:float=.01
    intuition_weeks:set=field(default_factory=set)
    def __post_init__(self):
        if not 0<=self.rotation<=100:raise ValueError('rotation')

def eligible(p,position,role):
    return any(x in p.positions for x in (position,role,BASE_GROUP.get(role,role)))

def evaluated_ovr(p,position,role):
    if not p.hero:return overall(p,role)
    return p.scout_overall.get(position,p.scout_overall.get(role))

def coach_score(p, position, role):
    if not eligible(p,position,role):return None
    value=evaluated_ovr(p,position,role)
    if value is None:return None
    form=mean(p.recent_ratings[-5:]) if p.recent_ratings else p.form
    return .7*value+.2*max(0,min(100,form*10))+.1*p.fitness

def review_roster(players,club,day,formation='433',manager=None):
    """Two distinct players per slot, with long-term injury cover and youth challenges."""
    m=manager or Manager(); pool=[p for p in players if p.club==club]
    shape=SHAPES[formation]; selected=set(); changes=[]
    for position,role,_ in shape:
        candidates=[p for p in pool if p.id not in selected and eligible(p,position,role) and evaluated_ovr(p,position,role) is not None]
        first=[p for p in candidates if p.tier=='first']
        healthy=[p for p in first if p.injury_days<m.injury_cover_days]
        reference=max((evaluated_ovr(p,position,role) for p in first),default=0)
        def usable(p):
            return (p.injury_days<m.injury_cover_days and evaluated_ovr(p,position,role)>=reference-m.usable_gap and not (len(p.recent_ratings)>=5 and mean(p.recent_ratings[-5:])<m.poor_form))
        def rank(p):return (evaluated_ovr(p,position,role),p.id)
        incumbents=sorted([p for p in healthy if usable(p)],key=rank,reverse=True)[:2]
        challengers=sorted([p for p in candidates if p.tier!='first' and p.injury_days==0],key=rank,reverse=True)
        for p in challengers:
            if len(incumbents)<2:
                incumbents.append(p)
            elif rank(p)[0]>min(rank(q)[0] for q in incumbents):
                incumbents.remove(min(incumbents,key=rank));incumbents.append(p)
        for p in incumbents:
            if p.tier!='first':
                old=p.tier;move(p,club,'first',day);changes.append((p.id,old,'first',position))
            selected.add(p.id)
        # Preserve injured incumbents until recovery; demote only when two fit alternatives exist.
        if len(incumbents)==2 and all(p.injury_days==0 for p in incumbents):
            for p in first:
                if p.id not in selected and p.injury_days==0 and not (p.intuition_until and day<p.intuition_until) and not any(eligible(p,pos,r) for pos,r,_ in shape if pos!=position):
                    move(p,club,'reserve',day);changes.append((p.id,'first','reserve',position))
    # At most one exceptional call-up per club/week, using a stable independent draw.
    week=day.isocalendar()[:2]; key=(club,*week)
    if key not in m.intuition_weeks:
        m.intuition_weeks.add(key)
        prospects=[p for p in pool if p.tier!='first' and p.injury_days==0 and any(eligible(p,pos,role) for pos,role,_ in shape)]
        if prospects:
            rng=stable_rng(f'{club}:{week}:intuition')
            weights=[max(.05,(p.potential-60)/40)*(1.5 if p.superrookie else 1) for p in prospects]
            if rng.random()<m.intuition_probability*min(2,max(weights)):
                p=rng.choices(prospects,weights=weights)[0];old=p.tier
                pos=next(pos for pos,role,_ in shape if eligible(p,pos,role))
                move(p,club,'first',day);p.intuition_until=day+timedelta(days=14)
                changes.append((p.id,old,'first',pos));changes.append((p.id,'intuition','event',pos))
    return changes

def lineup(players, club, formation='433', manager=None):
    m=manager or Manager()
    pool=[p for p in players if p.club==club and p.tier=='first' and p.fitness>=m.minimum_fitness and p.injury_days==0]
    shape=SHAPES[formation]
    rotation=m.rotation>=70 and m.fixtures%m.rotation_period==m.rotation_period-1
    preferred={}
    if rotation:
        for i,(pos,role,_) in enumerate(shape):
            ranked=sorted((p for p in pool if coach_score(p,pos,role) is not None),key=lambda p:(coach_score(p,pos,role),p.id),reverse=True)
            if len(ranked)>1:preferred[i]=ranked[1].id
    # Maximum weight unique assignment via dynamic programming over position masks.
    states={0:(0.,())}
    for p in sorted(pool,key=lambda p:p.id):
        scores=[coach_score(p,pos,role) for pos,role,_ in shape]
        scores=[s+101 if s is not None and preferred.get(i)==p.id else s for i,s in enumerate(scores)]
        nxt=dict(states)
        for mask,(score,assign) in states.items():
            for i,s in enumerate(scores):
                if s is None or mask>>i&1:continue
                new=mask|1<<i; val=score+s
                if new not in nxt or val>nxt[new][0]:nxt[new]=(val,assign+((i,p),))
        states=nxt
    if 2047 not in states:raise ValueError('insufficient eligible first-team players')
    return [p for i,p in sorted(states[2047][1],key=lambda x:x[0])]

def npc_growth(p, weeks=1, club_reputation=70):
    """Expected weekly AXP converted to continuous skill increments; no match simulation."""
    if p.hero:raise ValueError('hero uses actual weekly career')
    factor=p.growth_factor
    for _ in range(weeks):
        tier=TIERS.index(p.tier); agefactor=max(.35,1-.05*(p.age+p.growth_weeks//52-16))
        for k,a in p.attributes.items():
            training=sum(WEIGHTS[group(k)])*(4 if k in MENTAL else 17)*COACHING[tier]
            match=(95*.96 if k in MENTAL else 10)*MATCH_LEVEL[tier] if p.growth_weeks%52<40 else 0
            headroom=max(0,min(1,(p.potential-a)/15))
            gain=(training+match)*.22*(1.3 if p.superrookie else 1)*factor*agefactor*headroom/threshold(a)
            p.attributes[k]=min(p.potential,a+gain) if a<=p.potential else a
        p.growth_weeks+=1
        if p.growth_weeks%52==0:
            from player_traits import assign,NEG,NEUTRAL
            rating=max(overall(p,r) for r in p.positions)
            proposed=assign(p.id,p.positions[0],round(rating),p.age+p.growth_weeks//52,club_reputation,p.id.startswith('fifa-'))
            retained=[t for t in p.traits if rating<=90 or t not in NEG+NEUTRAL]
            # Preserve existing traits where possible; reserve a slot for a newly eligible game trait.
            n=len(proposed); special=[t for t in proposed if t in NEG+NEUTRAL]
            p.traits=tuple(dict.fromkeys(special+retained+list(proposed)))[:n]

def play_fixture(players, home, away, seed=1, tactics=(Tactic(),Tactic()), managers=None, day=None, medical_rules=None, match_log=None, big_match=False):
    managers=managers or (Manager(),Manager())
    if day is not None:
        for c,t,m in zip((home,away),tactics,managers):review_roster(players,c,day,t.formation,m)
    sides=[lineup(players,c,t.formation,m) for c,t,m in zip((home,away),tactics,managers)]
    hero=next((i for i,p in enumerate(sides[0]) if p.hero),9)
    from match_lifecycle import Lifecycle
    benches=[[p for p in players if p.club==c and p.tier=='first' and p.id not in {q.id for q in side}] for c,side in zip((home,away),sides)]
    life=Lifecycle(sides,benches,[SHAPES[t.formation] for t in tactics],seed,medical_rules)
    totals, teams=simulate(seed=seed,fixed_rosters=[[p.attributes for p in side] for side in sides],hero=hero,tactics=tactics,lifecycle=life,big_match=big_match)
    if match_log is not None:match_log.update(substitutions=life.log,abandoned=getattr(life,'abandoned',False))
    for m in managers:m.fixtures+=1
    return [t['goals'] for t in totals],life.records
