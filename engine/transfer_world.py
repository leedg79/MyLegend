"""NPC transfer-market sandbox. Original database is read-only; world is an overlay.
All trading decisions consume scouting estimates, not hidden OVR/PA.
Initial wages, contracts, fan counts and registration limits are synthetic.
"""
import json, sys, argparse, math
from pathlib import Path
from collections import defaultdict, Counter
from dataclasses import dataclass, asdict
from statistics import mean
from random import Random
sys.path.insert(0,str(Path(__file__).parent/'v44'/'engine'))
from engine import FIELDS
from economy import club_budget
from scouting import ScoutReport, observe, role_key, grade, GRADES, club_capability, discovery_probability, stable_rng
from market import MarketInput, market_value, ClubFinance, Investment, Negotiation, FanMarket, fan_value, registration_probability, contract_quote, signing_quote
from career_market import EU
from finance_cycle import transfer_budget, settle
from role_growth import score as true_score
from wage_policy import renewal_reasons, renewal_quote
from strategic import motive, approach_probability, request_bonus
from wage_policy import wage_pressure, disposal_bonus, consent, WAGE_SHARE, BUFFER
from world_db import DB, read_db
ROLES=('GK','CB','FB','DM','CM','AM','WG','ST')
REGION={'ENG':'England','ESP':'Spain','GER':'Germany','ITA':'Italy','FRA':'France','NED':'Netherlands','POR':'Portugal','SCO':'Scotland','TUR':'Turkey','KOR':'South Korea'}
# Gameplay placeholder, not historical registration law.
LIMIT={'ESP':3,'ITA':3,'FRA':4,'POR':None,'NED':None,'GER':None,'ENG':None,'SCO':None,'TUR':8,'KOR':4}
@dataclass
class Player:
    id:str; name:str; nation:str; age:int; club:str; tier:str; roles:tuple; public_score:float; future:float; value:float; salary:float; years:float; ambition:float; money:float; playing:float; loyalty:float; form:float; fans:float; last_fee:float=0; sale:float=0; request:bool=False; appearances:int=0; signed_ovr:float=0; signed_value:float=0; dissatisfaction:int=0; last_renewal:int=-12
@dataclass
class Club:
    id:str; name:str; league:str; rep:int; revenue:float; finance:ClubFinance; scope:int; accuracy:int; aversion:float; shortlist:dict; demand:dict
class World:
    def __init__(self,seed=44,demand_rate=.62,strategic=True):
        self.strategic=strategic;self.seed=seed;self.rng=Random(seed);self.demand_rate=demand_rate;self.clubs={};self.players={};self.attrs={};self.rosters=defaultdict(set);self.events=[];self.counts=Counter();self.month=0;self.moved=set();self.report_cache={};self.initial_cash=0
        with read_db(DB) as db:
            self.league_strength=dict(db.execute('select id,strength from league'))
            for ident,name,league,rep in db.execute('select c.id,c.name,c.league_id,c.reputation from club c join league l on c.league_id=l.id where l.active=1'):
                b=club_budget(rep);rev=sum(b['income'].values());scope,acc=club_capability(rep,rev,ident);cash=b['cash'];self.clubs[ident]=Club(ident,name,league,rep,rev,ClubFinance(cash,transfer_budget(rev,cash),cash*.10),scope,acc,self.rng.uniform(15,85),{},{});self.initial_cash+=cash
            for ident,name,nation,age,club,tier,positions,attrs in db.execute('select id,name,nation,start_age,club_id,tier,positions,attrs from initial_player'):
                if club not in self.clubs:continue
                roles=tuple(dict.fromkeys(role_key(x) for x in positions.split(','))); self.attrs[ident]=dict(zip(FIELDS,attrs))
                r=ScoutReport(ident,'public-market',roles[0],age,65);observe(r,self.attrs[ident],1);s=r.score();future=r.future_center
                years=self.rng.randint(1,5);v=market_value(MarketInput(grade(s),age,roles[0],years));sal=min(self.clubs[club].revenue*.07,max(12000,v*.075))*(1 if tier=='first' else .25)
                p=Player(ident,name,nation or '',age,club,tier,roles,s,future,v,sal,years,*[self.rng.random() for _ in range(4)],self.rng.uniform(.8,1.2),max(100,((s/100)**7)*500000));p.signed_ovr=true_score(self.attrs[ident],roles[0]);p.signed_value=v;self.players[ident]=p;self.rosters[club].add(ident)
        self.cups={k:0 for k in self.clubs}
        for league in self.league_strength:
            if not league.endswith('1'):continue
            ordered=sorted((c for c in self.clubs.values() if c.league==league),key=lambda c:(-c.rep,c.id))
            for i,c in enumerate(ordered[:6]):self.cups[c.id]=3 if i<3 else 2 if i<5 else 1
        self.index={r:[p.id for p in self.players.values() if r in p.roles] for r in ROLES}
    def register_unattached(self, row):
        """Load a season-eligible DB entrant without putting him in any club squad.

        Use an independent RNG so registration does not change transfer-round randomness.
        Signing is an explicit later operation, not a side effect of loading data.
        """
        ident = row['id']
        if ident in self.players:
            return self.players[ident]
        if row['club_id'] is not None:
            raise ValueError('unattached player required')
        roles = tuple(dict.fromkeys(role_key(x) for x in row['positions'].split(',')))
        attrs = dict(zip(FIELDS, row['attrs']))
        report = ScoutReport(ident, 'public-market', roles[0], row['start_age'], 65)
        observe(report, attrs, 1)
        score = report.score()
        value = market_value(MarketInput(grade(score), row['start_age'], roles[0], 0))
        rng = stable_rng('unattached', self.seed, ident)
        player = Player(ident, row['name'], row['nation'] or '', row['start_age'], None,
                        row['tier'], roles, score, report.future_center, value, 0, 0,
                        *[rng.random() for _ in range(4)], rng.uniform(.8, 1.2),
                        max(100, ((score / 100) ** 7) * 500000))
        player.signed_ovr = true_score(attrs, roles[0])
        player.signed_value = value
        self.players[ident] = player
        self.attrs[ident] = attrs
        # Ordinary seller-based negotiation must not treat an unattached player as a club.
        # The explicit signing path will register him with the buyer in stage 5.
        return player

    def report(self,c,p):
        key=(c.id,p.id);r=self.report_cache.get(key)
        if r is None:
            r=ScoutReport(p.id,c.id,p.roles[0],p.age,c.accuracy);observe(r,self.attrs[p.id],1);self.report_cache[key]=r
        return r
    def squad(self,c,role=None,tier='first',exclude=None):
        return [self.players[i] for i in sorted(self.rosters[c.id]) if i!=exclude and self.players[i].tier==tier and (role is None or role in self.players[i].roles)]
    def threshold(self,c,role):
        ps=self.squad(c,role);return max((self.report(c,p).score() for p in ps),default=c.rep-12)
    def foreign(self,c,p):
        region=c.league[:3];return p.nation!=REGION.get(region) if region in ('KOR','TUR') else p.nation not in EU
    def slots(self,c,p):
        limit=LIMIT.get(c.league[:3]);return None if limit is None or not self.foreign(c,p) else limit-sum(self.foreign(c,q) for q in self.squad(c))
    def search(self,c,role,limit=2,standing=False):
        threshold=self.threshold(c,role);r=stable_rng('search',self.seed,c.id,role,self.month);pool=self.index[role]
        # Indexed, bounded sampling. High scope gets a broader sample.
        sample=r.sample(pool,min(len(pool),int(40+c.scope*2.5)));result=[]
        for ident in sample:
            p=self.players[ident]
            if p.club not in self.clubs:continue
            seller=self.clubs[p.club]
            if p.id in self.moved or p.club==c.id or p.tier!='first' or p.years<=0 or p.value>c.finance.available()*1.35:continue
            same=c.league[:3]==seller.league[:3]
            if not r.random()<discovery_probability(c.scope,0 if same else .7,min(1,p.value/40e6)):continue
            slots=self.slots(c,p)
            if slots is not None and slots<=0:continue
            report=self.report(c,p);score=report.score()
            if score<threshold-5 or (standing and report.future_center<threshold):continue
            if slots is not None and r.random()>registration_probability('world' if score>=90 else 'elite' if score>=85 else 'starter' if score>=threshold else 'rotation',slots):continue
            result.append(p)
        if standing:return [p.id for p in sorted(result,key=lambda p:p.value,reverse=True)[:limit]]
        # Lower-budget clubs search opportunistically, favor listed or expiring contracts.
        return [p.id for p in sorted(result,key=lambda p:(p.request or p.sale>=70,p.years<=1,-p.value),reverse=True)[:limit]]
    def payroll(self,c):
        return sum(self.players[i].salary for i in self.rosters[c.id])
    def financial_snapshot(self):
        ratios=[wage_pressure(self.payroll(c),c.revenue)[0] for c in self.clubs.values()]
        return dict(over_buffer=sum(r>1+BUFFER for r in ratios),mean_ratio=mean(ratios),max_ratio=max(ratios),payroll=sum(self.payroll(c) for c in self.clubs.values()))
    def assess(self):
        for c in self.clubs.values():
            squad=self.squad(c);roles={r:self.squad(c,r) for r in ROLES};avg=mean([p.public_score for p in squad] or [50]);rank={p.id: max((sorted([q.public_score for q in roles[r]],reverse=True).index(p.public_score) for r in p.roles),default=0) for p in squad}
            financial,pressure=wage_pressure(self.payroll(c),c.revenue)
            for p in squad:
                depth=rank[p.id];p.appearances=max(0,min(38,round(34-depth*12+self.rng.gauss(0,4))))
                p.request=(p.playing>.65 and p.appearances<12 and p.loyalty<.65) or (p.ambition>.86 and c.rep<75 and p.public_score>avg+5) or (p.money>.9 and p.salary<p.value*.045 and p.loyalty<.5)
                p.sale=max(0,min(100,40+depth*11+(avg-p.public_score)*1.4+pressure*15+max(0,p.age-30)*3+15*p.request-18*(depth==0)-10*p.loyalty))
            for p in squad:
                peers=[q for q in roles[p.roles[0]] if q.id!=p.id]
                cost=mean([q.salary/max(5,q.appearances) for q in peers] or [c.revenue*.60/25/25])
                score=mean([q.public_score for q in peers] or [avg])
                p.sale=min(100,p.sale+disposal_bonus(p.salary,p.appearances,cost,p.age,p.public_score,score,pressure))
            # One or two actual needs per club on average; no forced completed trades.
            c.demand={}
            for r in ROLES:
                ps=roles[r];reason=None;priority=0
                if len(ps)<2:reason='depth';priority=.95
                elif max(p.age for p in ps)>=33 and max(ps,key=lambda p:p.public_score).age>=31:reason='succession';priority=.65
                elif max(p.public_score for p in ps)<avg-3:reason='weak position';priority=.6
                elif any(p.request for p in ps):reason='replacement risk';priority=.35
                elif self.rng.random()<.15:reason='upgrade';priority=.3
                if reason and self.rng.random()<self.demand_rate*priority:c.demand[r]=reason
            if financial>1+BUFFER:
                self.counts['financial_pressure_clubs']+=1
                for p in squad:
                    if p.salary>mean(q.salary for q in squad):p.sale=min(100,p.sale+15*pressure)
    def shortlist(self):
        for c in self.clubs.values():
            roles=ROLES if c.scope>=65 and c.revenue>=100e6 else c.demand if c.scope>=45 and c.revenue>=25e6 else ()
            c.shortlist={r:self.search(c,r,standing=True) for r in roles}
    def strategic_candidates(self,c):
        if not self.strategic or c.revenue<150e6 or c.scope<60:return []
        rng=stable_rng('strategy',self.seed,c.id,self.month)
        if rng.random()>.65:return []
        result=[]
        for role in ROLES:
            threshold=self.threshold(c,role)
            pool=self.index[role]
            for ident in rng.sample(pool,min(len(pool),350)):
                p=self.players[ident]
                if p.club not in self.clubs or p.club==c.id or p.id in self.moved or p.tier!='first' or p.value>c.finance.available()*1.4:continue
                slots=self.slots(c,p)
                if slots is not None and slots<=0:continue
                seller=self.clubs[p.club]
                if rng.random()>discovery_probability(c.scope,0 if c.league[:3]==seller.league[:3] else .7,min(1,p.value/40e6)):continue
                r=self.report(c,p);kind=motive(p.age,r.score(),r.future_center,threshold,p.salary,p.value)
                if kind:result.append((p.value,role,p.id,kind))
        return sorted(result,reverse=True)[:3]
    def depth_plan(self,seller,p,fee):
        # Protect every role the departing player can cover; count distinct IDs.
        missing=[r for r in p.roles if len(self.squad(seller,r,exclude=p.id))<2]
        if not missing:return ('depth',None)
        if len(missing)>1:return None
        role=missing[0];y=[q for q in self.squad(seller,role,'youth') if self.report(seller,q).score()>=self.threshold(seller,role)-10]
        if len(self.squad(seller,role,exclude=p.id))==1 and y:return ('promote',max(y,key=lambda q:self.report(seller,q).score()).id)
        # A candidate isn't a guaranteed replacement. Defer until actual replacement secured.
        for ident in seller.shortlist.get(role,[]):
            q=self.players[ident]
            if q.club!=seller.id and q.value<=seller.finance.available()+fee:
                seller.demand[role]='replacement before sale';self.counts['replacement_pending']+=1;return None
        return None
    def deal(self,c,p,role,kind=None):
        if p.id in self.moved or p.club not in self.clubs:return False
        seller=self.clubs[p.club];report=self.report(c,p);score=report.score();slots=self.slots(c,p)
        if slots is not None and slots<=0:return False
        self.counts['proposals']+=1
        # True economic value and hard financial ceiling are independent from the asking price.
        fit=max(.7,min(1.3,1+(score-self.threshold(c,role))/30))
        fan=fan_value(FanMarket(50e6,.4,p.fans,asia=p.nation in ('South Korea','Japan','China'),capacity_spare=2000))['annual_total']
        annual=min(c.revenue*.08,max(18000,p.salary*(1.05+.25*p.money)/.75,p.value*.065));sign=signing_quote(annual,3)
        room=max(0,c.revenue*WAGE_SHARE*(1+BUFFER)-self.payroll(c))
        annual=min(annual,room/.75)
        if annual<18000:self.counts['wage_budget_reject']+=1;return False
        sign=signing_quote(annual,3)
        terms=contract_quote(annual,3,.75,{'appearance':25},{'appearance':45},signing=sign)
        # Incremental economic return, not a guaranteed premium or artificial fee floor.
        win=c.revenue*.025*fit
        resale=p.value*.85
        if kind=='prospect':
            win=c.revenue*.035*fit;resale=p.value*1.6
        elif kind=='star':
            win=c.revenue*.075*fit;resale=p.value*.9
        inv=Investment(win,fan,resale,3,annual,sign)
        n=Negotiation(p.value,fit,c.finance,inv,c.aversion,self.rng.random()*.4,.4 if not kind else .85,seed=self.rng.randrange(2**31));offer=n.first()
        approached=False
        if kind:
            self.counts['strategic_proposals']+=1
            if p.sale<50 and n.ceiling>0 and not p.request:
                self.counts['approaches']+=1
                u=consent(p.salary,terms['salary'],seller.rep,c.rep,self.league_strength[seller.league],self.league_strength[c.league],self.cups[seller.id],self.cups[c.id],p.ambition,p.playing,p.loyalty,p.appearances,False)
                if self.rng.random()<approach_probability(u,p.loyalty,p.ambition):
                    p.request=True;p.sale=min(100,p.sale+request_bonus(u,p.loyalty));approached=True;self.counts['approach_requests']+=1
        # Seller willingness centers on market value versus remaining salary, with high sale scores allowing low fees.
        remaining=p.salary*p.years;v=p.value;s=p.sale/100
        ask=v*(1.8-1.6*s) if s<.5 else (v*(1-(s-.5)*2)+min(v,remaining)*(s-.5)*2)
        if s>=.9:ask=min(v,remaining)*max(0,(1-s)*10)
        ask=max(0,ask)
        accepted=False
        for _ in range(6):
            if offer>n.ceiling+1e-6:raise AssertionError('ceiling')
            prob=1/(1+math.exp(max(-40,min(40,-5*(offer-ask)/max(ask,10000)))))
            if self.rng.random()<prob and offer>=ask*.65:accepted=True;break
            out=n.counter(ask)
            if out['status']=='withdrawn':break
            offer=out['fee']
        if not accepted:self.counts['price_reject']+=1;return False
        plan=self.depth_plan(seller,p,offer)
        if not plan:self.counts['depth_reject']+=1;return False
        utility=consent(p.salary,terms['salary'],seller.rep,c.rep,self.league_strength[seller.league],self.league_strength[c.league],self.cups[seller.id],self.cups[c.id],p.ambition,p.playing,p.loyalty,p.appearances,p.request)
        if utility<3:
            self.counts['player_reject']+=1;return False
        pressure_before=wage_pressure(self.payroll(seller),seller.revenue)[0]
        old_salary=p.salary;old_sale=p.sale
        if offer+sign>c.finance.available():self.counts['budget_reject']+=1;return False
        ceiling=n.ceiling;old=p.club;c.finance.cash-=offer+sign;c.finance.transfer_budget-=offer+sign;seller.finance.sale(offer)
        self.rosters[old].remove(p.id);self.rosters[c.id].add(p.id);p.club=c.id;p.last_fee=offer;p.salary=terms['salary'];p.years=3;p.request=False;p.sale=20;p.dissatisfaction=0;p.last_renewal=self.month;p.signed_ovr=true_score(self.attrs[p.id],p.roles[0]);p.value=market_value(MarketInput(grade(p.public_score),p.age,p.roles[0],3,last_fee=offer,age_at_fee=p.age,years_at_fee=3))
        p.signed_value=p.value
        if plan[0]=='promote':self.players[plan[1]].tier='first'
        for r in p.roles:
            if len(self.squad(seller,r))==2 and p.public_score>mean(q.public_score for q in self.squad(seller,r))+3:
                seller.demand.setdefault(r,'sale replacement')
        for club in (c,seller):
            club.shortlist={r:[i for i in ids if i!=p.id] for r,ids in club.shortlist.items()}
        self.moved.add(p.id)
        self.events.append(dict(kind=kind or "ordinary",approached=approached,month=self.month,player=p.id,name=p.name,source=old,destination=c.id,role=role,fee=offer,ceiling=ceiling,fair=n.fair,annual=annual,weekly_wage=terms['weekly_wage'],maximum=terms['maximum'],signing=sign,depth=plan[0],consent_score=utility,seller_pressure=pressure_before,old_salary=old_salary,sale_score=old_sale));self.counts['completed']+=1
        return True
    def review_renewals(self):
        for c in self.clubs.values():
            squad=self.squad(c)
            for p in squad:
                if p.years<=0 or self.month-p.last_renewal<6:continue
                peers=[q for q in squad if q.id!=p.id and p.roles[0] in q.roles and abs(q.public_score-p.public_score)<=8]
                peer_cost=mean([q.salary/max(5,q.appearances) for q in peers] or [0])
                reasons=renewal_reasons(true_score(self.attrs[p.id],p.roles[0]),p.signed_ovr,p.value,p.signed_value,p.salary,p.appearances,peer_cost)
                if not reasons and p.years>1:continue
                p.last_renewal=self.month;self.counts['renewal_requests']+=1
                room=c.revenue*WAGE_SHARE*(1+BUFFER)-self.payroll(c)
                peer_salary=mean([q.salary for q in peers] or [p.salary])
                proposed=renewal_quote(p.salary,p.value,self.report(c,p).score(),peer_salary,room)
                minimum=p.salary*(1.08+.12*p.money) if reasons else p.salary*.95
                if proposed>=minimum and room>=proposed-p.salary:
                    p.salary=proposed;p.years=3;p.signed_ovr=true_score(self.attrs[p.id],p.roles[0]);p.signed_value=p.value;p.dissatisfaction=0;self.counts['renewals']+=1
                else:
                    p.dissatisfaction+=1;self.counts['renewal_reject']+=1
                    if p.dissatisfaction>=2:p.request=True;p.sale=min(100,p.sale+20)
    def settle_year(self):
        # Standalone end-of-year finance trial; excludes not-yet-modelled NPC bonuses/taxes.
        results={}
        for c in self.clubs.values():
            r=settle(c.finance.cash,c.revenue,self.payroll(c),c.revenue*.20,c.finance.transfer_budget)
            c.finance.cash=r.cash_after;c.finance.transfer_budget=r.transfer_budget;c.finance.reserve=min(r.cash_after,c.revenue*.025)
            results[c.id]=asdict(r)
        return results
    def run(self):
        initial_finance=self.financial_snapshot();self.assess();self.shortlist();initial_slots=sum(len(v) for c in self.clubs.values() for v in c.shortlist.values());initial_reports=len(self.report_cache)
        for month in (0,1,6):
            self.month=month;self.review_renewals();order=list(self.clubs);self.rng.shuffle(order)
            for ident in order:
                c=self.clubs[ident]
                for role in list(c.demand):
                    candidates=list(dict.fromkeys(c.shortlist.get(role,[])+self.search(c,role,3)))
                    for pid in candidates:
                        p=self.players[pid]
                        if p.club!=c.id and self.deal(c,p,role):del c.demand[role];break
                for _,role,pid,kind in self.strategic_candidates(c):
                    if self.deal(c,self.players[pid],role,kind):break
            # transient reports need not survive a window.
            self.report_cache.clear()
        incoming=Counter(x['destination'] for x in self.events);outgoing=Counter(x['source'] for x in self.events)
        assert len(self.moved)==len(self.events)
        assert all(e['fee']<=e['ceiling']+1e-6 for e in self.events)
        assert abs(sum(c.finance.cash for c in self.clubs.values())+sum(e['signing'] for e in self.events)-self.initial_cash)<.01
        assert sum(map(len,self.rosters.values()))==sum(p.club in self.clubs for p in self.players.values())
        assert all(p.id in self.rosters[p.club] for p in self.players.values() if p.club in self.clubs)
        assert all(c.finance.cash>=-1e-5 and c.finance.transfer_budget>=-1e-5 for c in self.clubs.values())
        return dict(finance_before=initial_finance,finance_after=self.financial_snapshot(),disposal_sales=sum(e["sale_score"]>=90 for e in self.events),pressure_sales=sum(e["seller_pressure"]>1+BUFFER for e in self.events),seed=self.seed,clubs=len(self.clubs),players=len(self.players),initial_shortlist_entries=initial_slots,initial_reports=initial_reports,counts=dict(self.counts),mean_in=len(self.events)/len(self.clubs),active_clubs=sum(bool(incoming[k]+outgoing[k]) for k in self.clubs),clubs_0=sum(not incoming[k] for k in self.clubs),clubs_1=sum(incoming[k]==1 for k in self.clubs),clubs_2plus=sum(incoming[k]>=2 for k in self.clubs),fees=sum(x['fee'] for x in self.events),max_fee=max((x['fee'] for x in self.events),default=0),events=self.events)
if __name__=='__main__':
    a=argparse.ArgumentParser();a.add_argument('--seed',type=int,default=44);a.add_argument('--demand-rate',type=float,default=.62);a.add_argument('--baseline',action='store_true');a.add_argument('--output',default='transfer_validation.json');args=a.parse_args();w=World(args.seed,args.demand_rate,not args.baseline);out=w.run();Path(args.output).write_text(json.dumps(out,ensure_ascii=False,indent=2));print(json.dumps({k:v for k,v in out.items() if k!='events'},indent=2))
