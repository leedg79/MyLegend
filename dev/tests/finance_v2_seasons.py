"""Economic regression on real DB and actual generated competition schedules.
Fixture scores are deterministic quick-test data, not full V44 match simulation."""
from datetime import date
from random import Random
import npc_market as nm,club_finance as cf,competitions as cp
import json,time
d={};t=time.time()
def finish_year(y):
    ss=d['competitions']['seasons']
    for key in (f'E{y}',f'K{y}'):
        s=ss[key]
        # Fill generated calendar and repeatedly advance actual cup/split logic.
        for iteration in range(12):
            pending=[f for f in s['fixtures'] if f['score'] is None]
            if not pending:break
            for f in pending:
                r=Random(cp.seed(f['id']));f['score']=[r.randrange(4),r.randrange(3)]
            cp.advance_brackets(s)
        assert all(f['score'] is not None for f in s['fixtures'])
        assert all(c['winner'] is not None for c in s['cups'].values())
for y in range(2018,2021):
    cp.ensure(d,date(y,7,1))
    # Use the actual world market at July, August, January.
    events=[]
    for before,after in ((date(y,6,30),date(y,7,1)),(date(y,7,31),date(y,8,1)),(date(y,12,31),date(y+1,1,1))):
        events+=nm.advance(d,before,after)
    finish_year(y)
    w=nm.world(44,d)
    # Mark two actual appearances for one bonus-contract player; verify the payout.
    p=next(p for p in w.players.values() if p.club and p.appearance_bonus>0)
    bonus_club=p.club;bonus_rate=p.appearance_bonus
    row=d.setdefault('squad_detail',{}).setdefault(str(y),{}).setdefault(p.club,{}).setdefault(p.id,[0,0,0]);row[0]+=2
    # Every club's accrued receipts and disbursements reconcile at closing.
    nm.advance(d,date(y+1,6,30),date(y+1,7,1))
    w=nm.world(44,d);closed=w.finance_data['last_settlement']
    assert closed['season']==y
    worst=0
    for cid,a in closed['clubs'].items():
        expected=a['opening_cash']+sum(a['income'].values())-sum(a['costs'].values())-a['fixed']-a['bonus']-a['signing_paid']-a['transfer_fees']+a['transfer_sales']
        worst=max(worst,abs(expected-a['closing_cash']))
    assert worst<.1,worst
    assert closed['clubs'][bonus_club]['bonus']>=bonus_rate*2-.01
    assert all(c.finance.available()>=0 for c in w.clubs.values())
    print('SEASON',y,'transfers',len(events),'max fee',max((e['fee'] for e in events),default=0),'reconciliation max cents',round(worst*100,3),'deficit',sum(c.finance.cash<c.finance.reserve for c in w.clubs.values()),'time',round(time.time()-t,1),flush=True)
    # Save/reload every simulated year to exercise migration and clock logic.
    d=json.loads(json.dumps(d));nm.reset()
print('PASS three annual closes and reloads',flush=True)
