"""Run with the extracted DEV engine and v44/engine on PYTHONPATH."""
from engine import simulate
from match2d_bridge import convert, rating
from performance import summary
from coach_match import Coach
from collections import Counter
# The user-supplied DB is optional for this isolated aggregation test.
from world_db import DB
if not DB.exists():
    import sys, types
    import engine
    stub=types.ModuleType('competitions')
    stub.simulate=engine.simulate
    stub.simulate_fixture=lambda *a, **k: None
    stub.role_score=stub.strength=stub.seed=lambda *a: 0
    stub.FIELDS=engine.FIELDS
    sys.modules['competitions']=stub
import player_stats as ps

for seed in range(1, 9):
    totals, teams = simulate(seed=seed, hero=None)
    for team in teams:
        for p in team:
            s=p.stats
            assert s['dribbles']==s['dribble_success']+s['dribble_failed']+s['dribble_fouled']
            assert s['dribble_lost']<=s['dribble_failed']
    for t in totals: assert t['dribbles']==t['dribble_success']+t['dribble_failed']+t['dribble_fouled']
raw=dict(dribbles=5,dribbleSuccess=3,dribbleFailed=1,dribbleFouled=1,dribbleLost=1,possessionLost=1,keyPasses=2,xg=.42)
fixture=dict(score=[0,0],occupants=[dict(side=0,idx=8,person='hero',**{'from':0,'to':90},stats=raw)],teams=[raw,{}])
t,p,ids=convert(fixture,{},'433')
st=p[0][0].stats
assert st['dribbles']==5 and st['dribble_success']==3 and st['key_pass']==2 and st['xg']==.42
assert Coach(['free']).report(st)['execution']==60
assert round(rating(Counter(raw),0,False,'W')-rating(Counter(keyPasses=2),0,False,'W'),2) in (.09,.10) # .12-.025 rounded
assert summary([st])['percentages']['dribble_pct']==60
assert 'dribbles' not in summary([dict(appearances=1,minutes=90,rating_sum=6.3)])['totals']
old=[1,90,0,0,0,63,'club']
ps._dribble_detail(old,st)
assert old[:7]==[1,90,0,0,0,63,'club'] and ps.drill_view(old)['dribble_pct']==60
d={'pstats':{'seasons':{}}}
history=[dict(season=2018,competition='ESP1',club='club',stats=dict(st)),dict(season=2018,competition='ESP1',club='club',stats=dict(appearances=1,minutes=90,rating_sum=6.3))]
ps.sync_hero(d,'hero',history); first=d['pstats']['seasons']['2018']['ESP1']['hero'][:]
ps.sync_hero(d,'hero',history)
assert d['pstats']['seasons']['2018']['ESP1']['hero']==first
assert first[ps.DRIB]==3 and first[7]['dribbles']==5 and first[7]['measured_apps']==1
print('PASS probability dribbles, bridge/rating/coach, season totals and old-save compatibility')
