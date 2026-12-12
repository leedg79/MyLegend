"""Private career thresholds; club offers supplied by scouting-based market."""
from dataclasses import dataclass
from npc_aging import retirement_protected
ORIGINAL=((.25,.10,.50),(.40,.20,.60),(.55,.35,.70),(.70,.50,.80),(.80,.60,.85))
BALANCED=((.35,.30,.83),(.48,.40,.88),(.60,.50,.91),(.72,.65,.94),(.82,.75,.96))
STRICT=((.35,.18,.68),(.48,.28,.73),(.60,.40,.78),(.72,.52,.83),(.82,.62,.88))
FIRST_BALANCED=((.30,.12,.62),(.42,.22,.68),(.55,.35,.73),(.68,.45,.78),(.78,.55,.83))
SECOND_BALANCED=((.35,.25,.77),(.48,.35,.83),(.60,.45,.87),(.72,.60,.90),(.82,.72,.93))
@dataclass
class CareerPeak:
    ovr:float
    wage:float
    league:float
    def observe(self,ovr,wage,league):
        self.ovr=max(self.ovr,ovr);self.wage=max(self.wage,wage);self.league=max(self.league,league)
@dataclass(frozen=True)
class Floors:
    league:float
    wage:float
    ovr:float
    @classmethod
    def for_player(cls,ambition,rng,table=BALANCED):
        base=table[min(4,max(0,int(ambition*5)))]
        return cls(*(max(0,min(.98,v+rng.uniform(-.035,.035))) for v in base))
    def accepts(self,peak,wage,league):
        return wage>=self.wage*peak.wage and league>=self.league*peak.league
    def retire(self,pid,age,ovr,peak,contract_left,without_offer,rng):
        if retirement_protected(pid,age):return None
        if age>=55:return 'age_limit'
        if age<30:return None
        if ovr<=self.ovr*peak.ovr and (contract_left<=0 or rng.random()<.30):return 'ovr_floor'
        if contract_left<=0 and without_offer>=2:return 'no_acceptable_offer'
        return None
