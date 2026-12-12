"""30-season calendar and synthetic player availability stress test.
All kickoffs on inherited UTC 72-hour lattice. Not historical tournament draws.
"""
from calendar32 import World, slots, SIZES, D
from season import round_robin, standings
from collections import Counter, defaultdict
from datetime import date
import json,csv

class ExtendedWorld(World):
    def tournament(self,y,code,teams,start,end):
        dates=slots(start,end)
        if len(dates)<7: raise ValueError((code,'insufficient dates'))
        # 32 teams, 8 groups, then 16-team single-leg knockout.
        qualified=[]
        for i in range(0,len(teams),4):
            group=teams[i:i+4]; games=[]
            for d,pairs in zip(dates[:3],round_robin(group)[:3]):
                games.extend(self.match(y,code,d,h,a,'group',True) for h,a in pairs)
            qualified.extend(r['team'] for r in standings(group,games)[:2])
        self.knockout(y,code,qualified,dates[3:7])

    def finals(self):
        senior=[f'NT-{i}' for i in range(32)]
        u21=[f'U21-{i}' for i in range(32)]
        u23=[f'U23-{i}' for i in range(32)]
        for y in range(2018,2048):
            # Representative future calendar, fixed game-specific formats.
            if y%4==2:self.tournament(y,'WORLD',senior,date(y,6,1),date(y,7,15))
            if y%4==0:self.tournament(y,'EURO',senior,date(y,6,1),date(y,7,15))
            if y%4==3:self.tournament(y,'ASIAN',senior,date(y,1,1),date(y,2,15))
            if y%2==1:self.tournament(y,'U21_FINAL',u21,date(y,6,1),date(y,7,15))
            if y%4==0:self.tournament(y,'OLYMPIC',u23,date(y,7,15),date(y,8,31))
            elif y%2==0:self.tournament(y,'U23_FINAL',u23,date(y,1,1),date(y,2,15))

    def player_check(self):
        # Synthetic stable club memberships; 23 available players per club, 3 international cohorts.
        # International cohorts are disjoint in this stress test. Select 11 available players for each club fixture.
        clubs=sorted({t for _,f in self.rows for t in (f.home,f.away) if not t.startswith(('NT-','U21-','U23-'))})
        rosters={t:[f'{t}:P{i}' for i in range(23)] for t in clubs}
        nt=defaultdict(list)
        for j,t in enumerate(clubs):
            for i,prefix in enumerate(('NT','U21','U23')):
                nt[f'{prefix}-{j%32}'].append(rosters[t][i])
        # select at most 23 per national roster, deterministic rotation per year
        last={}; violations=0; excluded=0; shortages=0; selections=0; min_gap=10**9
        grouped=defaultdict(list)
        for y,f in self.rows:grouped[f.day].append(f)
        def select(p,d):
            nonlocal violations,selections,min_gap
            if p in last:
                gap=(d-last[p]).days*24;min_gap=min(min_gap,gap);violations+=gap<72
            last[p]=d;selections+=1
        for d,fixtures in sorted(grouped.items()):
            booked=set()
            for f in fixtures:
                for t in (f.home,f.away):
                    if t not in nt:continue
                    pool=nt[t]; offset=d.year%len(pool); chosen=(pool[offset:]+pool[:offset])[:23]
                    booked.update(chosen)
                    for p in chosen[:11]:select(p,d)
            for f in fixtures:
                for t in (f.home,f.away):
                    if t not in rosters:continue
                    available=[p for p in rosters[t] if p not in booked and (p not in last or (d-last[p]).days>=3)]
                    excluded+=len(rosters[t])-len(available)
                    shortages+=len(available)<11
                    for p in available[:11]:select(p,d)
        return dict(player_appearances=selections,player_gap_violations=violations,min_player_gap_hours=min_gap,club_selection_shortages=shortages,excluded_player_fixture_slots=excluded,synthetic_clubs=len(clubs))

if __name__=='__main__':
    w=ExtendedWorld()
    for y in range(2018,2048):w.season(y)
    w.national();w.finals();r=w.validate();r.update(w.player_check());print(json.dumps(r,indent=2));open('calendar33_results.json','w').write(json.dumps(r,indent=2))
    with open('calendar33_fixtures.csv','w') as o:
        z=csv.writer(o);z.writerow(['season','competition','date','kickoff_utc','home','away','stage','home_goals','away_goals']);z.writerows((y,f.competition,f.day,'15:00',f.home,f.away,f.stage,*f.score) for y,f in w.rows)
