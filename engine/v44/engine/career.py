"""Career layer; independent from match resolution and display."""
from dataclasses import dataclass, field, asdict
from pathlib import Path
import json
from engine import simulate, FIELDS, ROLES
from performance import summary
from growth import PARAMS, match_awards, apply_awards
from league import NAMES, QUALITY, SQUADS

@dataclass
class Career:
    name: str = '신인 선수'
    club: int = 0
    slot: int = 10
    season: str = '2018/19'
    age: int = 16
    attributes: dict = field(default_factory=lambda: dict.fromkeys(FIELDS, 60))
    axp: dict = field(default_factory=lambda: dict.fromkeys(FIELDS, 0.))
    skill_points: int = 0
    reward_points: int = 0
    training_points: int = 0
    played: int = 0
    history: list = field(default_factory=list)
    social: dict = field(default_factory=dict)

    def social_state(self):
        from social import SocialState
        state = SocialState(**self.social) if self.social else SocialState()
        if not self.social: state.initialize()
        return state

    def update_social(self, state):
        self.social = asdict(state)

    def performance(self):
        return summary([r['stats'] for r in self.history if 'rating_sum' in r['stats']])

    def train(self, attribute, *, boost=False):
        return self.training({attribute: 1.}, boost=boost)

    def training(self, weights, *, boost=False, team=False):
        from math import isfinite
        if not weights or any(k not in FIELDS or not isfinite(v) or v<=0 for k,v in weights.items()):
            raise ValueError('훈련 불가')
        if all(self.attributes[k]>=100 for k in weights):raise ValueError('성장 상한')
        if boost and self.training_points<1:raise ValueError('TP 부족')
        budget=PARAMS['team_base' if team else 'training_base']
        if boost:self.training_points-=1
        awards={k:budget*v/sum(weights.values()) for k,v in weights.items()}
        return apply_awards(self.attributes,self.axp,awards,PARAMS['boost'] if boost else 1.)

    def save(self, path):
        path = Path(path)
        tmp = path.with_suffix('.tmp')
        tmp.write_text(json.dumps(asdict(self), ensure_ascii=False, indent=2), encoding='utf-8')
        tmp.replace(path)

    @classmethod
    def load(cls, path):
        data=json.loads(Path(path).read_text(encoding='utf-8'))
        data.pop('xp',None)  # obsolete generic XP is not convertible to attribute AXP
        return cls(**data)

    def play(self, opponent, chooser=None, *, limit=5400, seed=None):
        if not 0 <= opponent < len(NAMES) or opponent == self.club:
            raise ValueError('상대팀 오류')
        if not 1 <= self.slot < len(ROLES):
            raise ValueError('현재 필드 플레이어만 지원')
        choices = 0
        def select(context):
            nonlocal choices
            choices += 1
            return chooser(context) if chooser else None
        trace = []
        totals, teams = simulate(seed=seed if seed is not None else 202000+self.played,
            mode='choice', chooser=select, hero=self.slot, hero_profile=self.attributes,
            fixed_rosters=(SQUADS[self.club], SQUADS[opponent]),
            patterns=True, anticipation=True, stage=9, limit=limit, trace=trace)
        stats = dict(teams[0][self.slot].stats)
        result = {'opponent': NAMES[opponent], 'score': [t['goals'] for t in totals],
                  'stats': stats, 'performance': summary([stats]), 'choices': choices, 'minutes': limit/60,
                  'team_stats': [dict(t) for t in totals]}
        # Only full matches advance career; short matches are a debug mode.
        if limit == 5400:
            self.played += 1
            awards=match_awards(stats)
            result['axp_earned']=awards
            result['attribute_gains']=apply_awards(self.attributes,self.axp,awards)
            self.training_points += PARAMS['tp_per_match']
            self.history.append(result)
        return result, trace
