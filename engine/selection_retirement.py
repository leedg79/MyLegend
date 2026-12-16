"""Discrete selection and season-end retirement rules (approved 2026-12-16)."""

def upset_probability(best_trust, alternative_trust):
    gap = alternative_trust - best_trust
    for upper, probability in ((10,0),(20,.05),(30,.10),(40,.15),(50,.20),(60,.30),(80,.40),(100,.50)):
        if gap <= upper:
            return probability
    return .50


def choose_ranked(ranked, draw):
    """Ranked (id, ability, trust) candidates; only the top two are eligible."""
    if not ranked:
        return None
    best, *others = sorted(ranked, key=lambda x: -x[1])
    if others and draw < upset_probability(best[2], others[0][2]):
        return others[0][0]
    return best[0]


def retirement_probability(age, current, previous, fixtures, injured=False):
    if age <= 33 or injured or fixtures <= 0:
        return 0
    if not ((previous is not None and previous > 0 and current * 2 <= previous) or current * 10 < fixtures):
        return 0
    return .4 if age == 34 else .7 if age == 35 else 1.
