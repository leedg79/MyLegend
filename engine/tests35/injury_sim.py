"""Standard-season injury simulation for injury_engine (V35 validation).
Standard season: 40 weeks x 10 club sessions (preset cycle, recovery Monday AM after a match),
38 of them with a Saturday 90-minute match, daily rest every day. Counts the first injury only
(full exposure, so absences after an injury do not reduce exposure)."""
import sys, os, math, random
sys.path[:0] = [os.path.dirname(os.path.dirname(os.path.abspath(__file__)))]
import injury_engine as ie
import training_plan as tp

WEEKS, MATCH_WEEKS = 40, 38


def activities(position='CM', extras=0, weeks=WEEKS, match_weeks=MATCH_WEEKS, prevention_every=0):
    """Ordered list of ('match'|intensity, minutes) for a standard season."""
    out = []
    for w in range(weeks):
        _, _, club = tp.preset(position, w)
        has_match = w < match_weeks
        prev_match = w > 0 and (w - 1) < match_weeks
        for wd in range(7):
            day = []
            if wd < 5:
                for j in range(2):
                    t = club[wd * 2 + j]
                    if prev_match and wd == 0 and j == 0:
                        t = 'recovery'
                    if prevention_every and (w * 10 + wd * 2 + j) % prevention_every == prevention_every - 1 and t != 'recovery':
                        t = 'prevention'
                    day.append(('train', tp.TYPES[t][2]))
                for _ in range(extras if wd < extras else 0):
                    day.append(('train', 'normal'))
            elif wd == 5 and has_match:
                day.append(('match', 90))
            out.append(day)
    return out


def path_probs(age, stamina, recovery, acts, prevention=0.0, discipline=0, medical=None, norm=True):
    """Deterministic per-activity probabilities along the fatigue/floating path."""
    b = dict(fatigue=0.0, floating=0.0, prevention=prevention)
    H = ie.season_hazard(age, stamina, recovery)
    ps, raw = [], {'match': [0, 0], 'training': [0, 0]}
    for day in acts:
        for kind, x in day:
            prot = ie.protection(b['prevention'], discipline, medical)
            if kind == 'match':
                base = ie.base_hazard('match', H, x)
                m = ie.fatigue_mult(b['fatigue']) * (1 + b['floating'] / 20)
                raw['match'][0] += base; raw['match'][1] += base * m
                ps.append(ie.activity_p('match', H, b['fatigue'], b['floating'], prot, x) if norm else 1 - math.exp(-base * m * prot))
                ie.apply_match(b, x, stamina, recovery)
            else:
                base = ie.base_hazard('training', H)
                m = ie.fatigue_mult(b['fatigue']) * (1 + b['floating'] / 20)
                raw['training'][0] += base; raw['training'][1] += base * m
                ps.append(ie.activity_p('training', H, b['fatigue'], b['floating'], prot) if norm else 1 - math.exp(-base * m * prot))
                ie.apply(b, x)
        ie.apply(b, 'rest')
    return ps, raw


def exact(ps):
    q = 1.0
    for p in ps:
        q *= 1 - p
    return 1 - q


def monte_carlo(ps, n, seed):
    r = random.Random(seed)
    hits = 0
    for _ in range(n):
        for p in ps:
            if r.random() < p:
                hits += 1
                break
    return hits


def wilson(k, n, z=1.96):
    p = k / n
    den = 1 + z * z / n
    mid = (p + z * z / (2 * n)) / den
    half = z * math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)) / den
    return mid - half, mid + half


def calibrate(age=25, stamina=50, recovery=50):
    _, raw = path_probs(age, stamina, recovery, activities(), norm=False)
    return {k: round(v[1] / v[0], 4) for k, v in raw.items()}


if __name__ == '__main__':
    print('NORM from standard path:', calibrate())
