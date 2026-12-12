"""Lightweight youth/reserve depth; placeholders never count in official player totals."""
from dataclasses import dataclass,asdict
from collections import Counter,defaultdict
from scouting import stable_rng

@dataclass(frozen=True)
class Dummy:
    id:str
    club:str
    tier:str
    age:int
    role:str
    nation:str
    ovr:float
    potential:int

class DummyPool:
    def __init__(self,seed=44):
        self.seed=seed;self.players={}
    def refill(self,year,official,club_ids):
        counts=Counter();nations=defaultdict(list)
        for n in official:
            counts[n.p.club,n.p.tier]+=1;nations[n.p.club].append(n.nation)
        # Rebuild transient depth annually; official players always take precedence.
        result={}
        for club in sorted(club_ids):
            for tier,target in [('youth',20),('reserve',20)]:
                deficit=max(0,target-counts[club,tier])
                for i in range(deficit):
                    pid=f'dummy-{year}-{club}-{tier}-{i}';r=stable_rng(self.seed,pid)
                    age=r.randint(16,18) if tier=='youth' else r.randint(18,21)
                    pa=r.randint(48,75);ovr=round(pa*(.58+.42*max(0,min(1,(age-16)/9))),2)
                    nation=r.choice(nations[club]) if nations[club] else 'Unknown'
                    result[pid]=Dummy(pid,club,tier,age,r.choice(('GK','CB','FB','DM','CM','AM','WG','ST')),nation,ovr,pa)
        self.players=result;return len(result)
    def promote(self,pid,*,official_vacancy):
        """Caller must allocate an official vacancy; materialize only once."""
        if not official_vacancy:raise ValueError('official roster has no vacancy')
        from roster_management import PlayerRecord
        from role_growth import profile
        d=self.players[pid]
        p=PlayerRecord(d.id,d.club,(d.role,),profile(d.id,[d.role],d.ovr),'first',d.potential,age=d.age)
        del self.players[pid]
        return p,d.nation
