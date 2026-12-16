"""Deterministic story result adapter. Unspecified values retain the automatic baseline where feasible."""
from collections import Counter
from copy import deepcopy
from performance import rating
from tactics import SHAPES, BASE_GROUP


def apply(fx, result, slot, formation, ids, david=None):
    totals, teams = result
    h = fx.get('hero') or {}
    hero = teams[0][slot]
    timeline = deepcopy(fx.get('timeline') or [])
    # Named scorer must be a real participant, including when the hero occupies his usual slot.
    if any(e.get('player') == 'story-david-miku' for e in timeline):
        if david is None: raise ValueError('fixed match requires David in club roster')
        if david not in ids[0]:
            j = next(i for i in (8,10,9,7,6) if i != slot)
            ids[0][j] = david
    for side, team in enumerate(teams):
        key = 'team_score' if side == 0 else 'opponent_score'
        required = Counter()
        for e in timeline:
            if e.get('event') != 'goal' or e.get('side') != ('team' if side == 0 else 'opponent'): continue
            pid = e.get('player')
            if pid == 'hero': required[slot] += 1
            elif pid == 'story-david-miku': required[ids[0].index(david)] += 1
        if side == 0 and h.get('goals') is not None: required[slot] = h['goals']
        score = fx.get(key)
        minimum = sum(required.values()) + (h.get('assists') or 0 if side == 0 else 0)
        # Assists may belong to already required non-hero goals.
        if side == 0: minimum = max(sum(required.values()), required.get(slot,0)+(h.get('assists') or 0))
        score = max(totals[side]['goals'], minimum) if score is None else score
        if side == 1 and fx.get('force_loss'): score = max(score, sum(p.stats['goals'] for p in teams[0])+1)
        if score < minimum: raise ValueError('inconsistent scripted score')
        old = [p.stats['goals'] for p in team]
        for p in team:
            p.stats['goals'] = required.get(p.slot,0); p.stats['assists'] = 0
        candidates = [p for p in team if p.slot not in required] or [p for p in team if p.slot != slot]
        for _ in range(score-sum(required.values())):
            p = max(candidates,key=lambda p:(old[p.slot]-p.stats['goals'],p.slot in (8,9,10),-p.slot))
            p.stats['goals'] += 1
        if side == 0 and h.get('assists') is not None: hero.stats['assists'] = h['assists']
        for p in team:
            s=p.stats; s['on_target']=max(s['goals'],s['on_target']); s['shots']=max(s['shots'],s['on_target'])
    if h.get('dribbles') is not None:
        hero.stats['dribble_success']=h['dribbles']; hero.stats['dribbles']=max(hero.stats['dribbles'],h['dribbles'])
    if h.get('shots_on_target') is not None:
        hero.stats['on_target']=h['shots_on_target']; hero.stats['shots']=max(hero.stats['shots'],hero.stats['on_target'])
    if h.get('starts') is False:
        # Unspecified entry minute uses halftime, not a new story timeline claim.
        minute=h.get('enter_minute')
        if minute is None:
            # Retain a valid simulated substitute appearance; otherwise use halftime.
            played=hero.stats.get('minutes', 90)
            minute=90-played if not hero.stats.get('starts') and 0 < played < 90 else 45
        hero.stats['starts']=0; hero.stats['minutes']=90-minute
    elif h.get('starts') is True: hero.stats['starts']=1
    if h.get('exit_minute') is not None:
        hero.stats['minutes']=h['exit_minute']
    for side, team in enumerate(teams):
        conceded=sum(p.stats['goals'] for p in teams[1-side]); keeper=team[0].stats
        keeper['conceded']=conceded; keeper['saves']=sum(p.stats['on_target'] for p in teams[1-side])-conceded
        for p in team:
            p.stats['clean_sheets']=int(not conceded and p.stats['minutes']>=90 and p.slot<6)
            p.stats['rating_sum']=rating(p.stats,BASE_GROUP.get(SHAPES[formation][p.slot][1],SHAPES[formation][p.slot][1])); p.stats['mom']=0
    max((p for t in teams for p in t),key=lambda p:p.stats['rating_sum']).stats['mom']=1
    totals=[sum((p.stats for p in team),Counter()) for team in teams]
    return totals,teams,timeline
