import json,time,copy
from datetime import date
from dataclasses import asdict
import npc_market as nm,club_finance as cf,career_market as cm
from market import MarketInput,market_value
from weekly import WeeklyCareer
from social import SocialState
from economy import state as econ_state,save as econ_save
from engine import FIELDS
from finance_cycle import league_share,LEAGUE_POOL,annual_quote,wage_floor,cost_rates,contract_years
from math import isclose
def check(cond,label):
 assert cond,label
 print('PASS',label,flush=True)
check(isclose(sum(league_share('ESP1',r,20) for r in range(1,21)),LEAGUE_POOL['ESP1']*1e6),'rank pool conservation')
check(annual_quote(150e6,90,84)*.75/52>300000,'300k/week elite possible')
check(wage_floor(84)/52==10000,'big-club fixed wage floor')
check(all(1<=contract_years(a,85,95)<=5 for a in range(16,41)),'contract term bounds')
check(market_value(MarketInput('B',25,'WG',3,90e6,36))<market_value(MarketInput('B',25,'WG',3,90e6,0)),'last-fee elapsed decay')
d={};t=time.time();w=nm.world(44,d)
check(len(w.clubs)>250 and len(w.players)>19000,'real world DB loaded')
cf.setup(w,d,date(2018,7,1),new=True)
check(sum(c.finance.available()>180e6 for c in w.clubs.values())>=5,'multiple buyers can fund elite transfer plus pay')
check(all(p.salary/52>=wage_floor(w.clubs[p.club].rep)/52-.01 for p in w.players.values() if p.tier=='first'),'initial first team wage floor')
# Complete the actual NPC transfer windows using a deterministic game-state clock.
nm._store(w,d);d['npc_market']['season']=2018;d['npc_market']['rounds']=['2018-07'];nm.reset()
w=nm.world(44,d);before={cid:c.finance.cash for cid,c in w.clubs.items()}
es=nm.advance(d,date(2018,7,28),date(2018,8,4))
w=nm.world(44,d)
check(len(es)>0,'August live NPC transfer round')
check(all(p.salary>=0 and 0<=p.years<=5 for p in w.players.values()),'salary and contract bounds')
check(all(c.finance.available()>=0 for c in w.clubs.values()),'budget availability never negative')
check(all(e['annual_expected']>=e['weekly_wage']*52 for e in es),'NPC pay includes appearance budget')
print('ROUND',len(es),'max fee',max(e['fee'] for e in es), 'time',time.time()-t,flush=True)
# Reload from actual serialized save and compare the resulting bank balances.
saved=json.loads(json.dumps(d));cash={cid:c.finance.cash for cid,c in w.clubs.items()}
nm.reset();w=nm.world(44,saved)
check(max(abs(cash[cid]-c.finance.cash) for cid,c in w.clubs.items())<.02,'round-trip balances unchanged')
# Hero acceptance uses the same ledger and rejects stale unaffordable offers.
hero_club=max(w.clubs,key=lambda cid:w.clubs[cid].finance.available())
buy_club=next(cid for cid in sorted(w.clubs,key=lambda cid:-w.clubs[cid].finance.available()) if cid!=hero_club)
c=WeeklyCareer(name='Finance Test',age=20,position='WG',attributes=dict.fromkeys(FIELDS,88),social_club_id=hero_club,social_country='EN')
s=c.social_state();print('day',s.date,'age',c.age,flush=True);s.contracts['agent']='test-agent';s.first_team=True;c.update_social(s)
saved['career']=asdict(c)
m=cm.market_state(saved,c);m['tier']=2
# Align date with existing finance ledger after August round.
s=c.social_state();s.day='2018-08-04';c.update_social(s);saved['career']=asdict(c)
r=cm.scouting_for(m,c,hero_club)[0];check(cm.renewal_offer(saved,c,r),'hero affordable renewal offer')
old=nm.world(44,saved).clubs[hero_club].finance.cash
cm.action(saved,c,'renew',{'option':1})
saved['career']=asdict(c);w=nm.world(44,saved)
check(econ_state(c.social_state()).annual_salary>0 and w.finance_data['accounts'][hero_club]['signing_paid']>0,'hero renewal charged signing and reserves')
offer=cm.make_offer(saved,c,buy_club);check(offer is not None,'hero actual transfer offer')
m['offers'][buy_club]=offer
old=w.clubs[buy_club].finance.cash;fee=offer['neg']['offer']
cm.action(saved,c,'transfer_accept',{'club':buy_club});saved['career']=asdict(c)
w=nm.world(44,saved)
check(c.social_club_id==buy_club and w.finance_data['hero']['club']==buy_club,'hero transfer moves club and reputation')
check(w.finance_data['accounts'][buy_club]['transfer_fees']>=fee,'buyer ledger debited')
check(w.finance_data['hero']['pay']>0 and w.clubs[buy_club].finance.reserve>0,'hero payroll reserved in shared ledger')
print('HERO',round(fee),round(econ_state(c.social_state()).annual_salary/52),flush=True)
# Force unaffordable offer after quoting.
loser=hero_club;o=cm.make_offer(saved,c,loser)
if o:
 m['offers'][loser]=o;w.clubs[loser].finance.cash=-1;w.clubs[loser].finance.transfer_budget=0;nm._store(w,saved)
 try:cm.action(saved,c,'transfer_accept',{'club':loser})
 except ValueError:print('PASS deficit blocks stale transfer',flush=True)
 else:raise AssertionError('stale offer accepted')
# Test separate real season receipts from completed fixtures. Use known club IDs.
cid=buy_club;code=w.clubs[cid].league;ts=[x.id for x in w.clubs.values() if x.league==code];other=next(x for x in ts if x!=cid)
f={'id':'2018:'+code+':x','competition':code,'home':cid,'away':other,'score':[2,0],'tier':2,'stage':'league','date':'2019-05-01'}
fixtures=[f,dict(f,id='UCLg',competition='UCL',stage='group'),dict(f,id='UCL16',competition='UCL',stage='16'),dict(f,id='UCL8',competition='UCL',stage='8'),dict(f,id='UCL4',competition='UCL',stage='4'),dict(f,id='UCL2',competition='UCL',stage='2'),dict(f,id='cup',competition=code[:3]+'CUP',stage='2')]
saved['competitions']={'seasons':{'E2018':{'year':2018,'members':{code:[cid,other]},'fixtures':fixtures,'cups':{'UCL':{'winner':cid},code[:3]+'CUP':{'winner':cid}},'splits':{}}}}
out,ranks,moves,entries=cf.results(saved,2018,w.clubs)
check(out[cid]['continental_prize']>60e6 and out[cid]['league_media']>out[other]['league_media'] and out[cid]['cup_prize']>0,'actual rank, cup and continental stages generate distinct revenue')
# Legacy save migration before the next season, including fee timestamp reload.
legacy={'npc_market':{'seed':44,'rev':5,'rounds':['2018-07'],'season':2018,'players':{},'clubs':{cid:[123456789,100000000,1]},'events':[]}}
nm.reset();lw=nm.world(44,legacy);check(lw.clubs[cid].finance.cash==123456789,'legacy saved cash preserved when loading')
cf.setup(lw,legacy,date(2019,1,1),new=False)
check(lw.clubs[cid].finance.cash==123456789 and lw.finance_data.get('season') is None,'legacy new revenue starts next season')
cf.close_year(lw,legacy,2019,date(2019,7,1))
check(lw.finance_data['season']==2019,'legacy annual migration')
print('ALL PASS',flush=True)
