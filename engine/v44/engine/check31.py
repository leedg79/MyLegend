from season import *
import json,csv
from dataclasses import asdict
from roster_management import play_fixture
from test_v30 import squad
from match_lifecycle import recover_day

def main():
 c=Calendar();rng=Random(31);q={};leagues={};tables={};champions={}
 for code,(n,_,__) in LEAGUES.items():
    teams=[f'{code}-{i:02}' for i in range(n)];leagues[code]=teams;q.update({t:rng.randint(65,85) for t in teams})
 # Simulate representative continental group + knockout competitions before assigning league dates.
 ucl=[t for code in leagues for t in leagues[code][:4]]+[f'UCL-extra-{i}' for i in range(12)]
 uel=[t for code in leagues for t in leagues[code][4:8]]+[f'UEL-extra-{i}' for i in range(28)]
 q.update({t:72 for t in ucl+uel if t not in q})
 for code,teams,stages in [('UCL',ucl,['R16','QF','SF','final']),('UEL',uel,['R32','R16','QF','SF','final'])]:
    qualifiers=group_stage(c,code,[teams[i:i+4] for i in range(0,len(teams),4)],q,3100)
    if code=='UEL':
        # UCL third-place entrants: actual competition format, test teams from group results.
        for i in range(0,len(ucl),4):
            g=ucl[i:i+4];fixtures=[f for f in c.fixtures if f.competition=='UCL' and f.stage=='group' and f.home in g];qualifiers.append(standings(g,fixtures)[2]['team'])
    champions[code]=simulate_cup(c,code,qualifiers,q,3200,stages,True)
 fa=leagues['ENG']+[f'FA-extra-{i}' for i in range(44)];q.update({t:65 for t in fa if t not in q});champions['FA']=simulate_cup(c,'FA',fa,q,3300,['R64','R32','R16','QF','SF','final'])
 # Dates of actual rounds are reserved even when a club has been eliminated.
 for code,teams in leagues.items():
    fs=schedule_league(c,code,teams)
    for i,f in enumerate(fs):play(f,q,3400+i)
    table=standings(teams,fs);tables[code]=table
    assert sum(r['GF'] for r in table)==sum(r['GA'] for r in table)
    assert sum(r['Pts'] for r in table)==sum(2 if f.score[0]==f.score[1] else 3 for f in fs)
 # Isolated detailed-match integration with persistent roster and daily recovery.
 p=squad('A')+squad('B');history=[]
 for i,day in enumerate([D('2018-08-18'),D('2018-08-25'),D('2018-09-01')]):
    if i:
        for _ in range(7):
            for r in p:recover_day(r)
    score,records=play_fixture(p,'A','B',seed=31+i)
    history.append({'date':str(day),'score':score,'player_records':len(records)})
 rows=c.ordered();assert len({(f.day,t) for f in rows for t in [f.home,f.away]})==2*len(rows)
 result={'counts':dict(Counter(f.competition for f in rows)),'champions':champions,'tables':tables,'detail_demo':history,'total':len(rows),'date_collisions':0}
 open('validation_v31.json','w').write(json.dumps(result,indent=2));
 with open('fixtures_v31.csv','w') as out:
    w=csv.writer(out);w.writerow(['date','competition','stage','home','away','home_goals','away_goals']);w.writerows([str(f.day),f.competition,f.stage,f.home,f.away,*f.score] for f in rows)
 print(result['counts'],result['total'],history)
if __name__=='__main__':main()
