"""Hero fatigue, injury risk and injury events (V35, spec P0).

Approved by the user on 2026-12-13 (numbers provisional, tune after play):
- Season hazard (spec): A=max(0,age-20)/15 (capped 1.6), S=(0.4*stamina+0.6*recovery)/100,
  H=(0.0513+0.3054*A^2.2)*exp((2.94-0.51*A)*(1-S)) (capped 5), P=1-exp(-H).
- H is split 80% matches / 20% training: per 90 minutes H*0.8/38, per session H*0.2/400.
- Per-activity hazard h = base * fatigue band * (1 + floating/20) * (1-prevention) * (1-discipline)
  * (1-medical) / NORM, p = 1-exp(-h). NORM keeps the standard schedule (10 sessions/week,
  one 90-minute match/week) on the spec targets. The old flat 2.5%/90 min roll is removed.
- Fatigue 0-100 (cumulative, separate from in-match stamina): session +2, high intensity +2,
  recovery -10, prevention -3, daily rest -5 (x resilience skill), match 20*min/90*(1.25-0.5*S).
- Floating risk >=0: session +0.5, high intensity +1, match +3*min/90, rest -1, recovery/prevention -3.
- Prevention points: prevention session +0.1, items 1/3/5/10; effect 1% per point, at most 30%.
- Fixed risk (display) = season injury % with current age/attributes after prevention effects.
  Age and career are only in H, never added twice.
- Severity 35/30/20/10/4/1 % (micro 1-5 days, minor 1-2 weeks, moderate 2-4 weeks, serious 4 weeks-3 months,
  major 3-6 months, severe 6-12 months), tilted slightly by activity and fatigue.
- Body part chosen after the injury is decided: base weight per activity x history (1/1.5/2/2.5/3).
- Age >= 35 and major/severe: retirement advice with 10% at 35, +10%p per year, x2 for severe.
State: d['body'].
"""
from math import exp
from random import Random
from hashlib import sha256

VERSION = 1
SEASON_MATCHES = 38
SEASON_SESSIONS = 400
MATCH_SHARE = .8

PARTS = ('head', 'arm', 'trunk', 'hip', 'thigh', 'knee', 'calf', 'ankle')
PART_KO = dict(head='머리', arm='팔', trunk='허리(몸통)', hip='고관절', thigh='허벅지', knee='무릎', calf='종아리', ankle='발목')
PART_BASE = {
    'match': dict(head=5, arm=4, trunk=7, hip=6, thigh=28, knee=18, calf=12, ankle=20),
    'training': dict(head=1, arm=3, trunk=9, hip=8, thigh=33, knee=13, calf=16, ankle=17),
}
HISTORY_W = (1, 1.5, 2, 2.5, 3)

SEVERITY = ('micro', 'minor', 'moderate', 'serious', 'major', 'severe')
SEVERITY_KO = dict(micro='미세손상', minor='경미', moderate='경증', serious='중증', major='중상', severe='심각')
SEVERITY_P = (.35, .30, .20, .10, .04, .01)
SEVERITY_DAYS = ((1, 5), (7, 14), (15, 28), (29, 90), (91, 180), (181, 365))

TYPES = ('sprain', 'contusion', 'fracture', 'laceration', 'muscle', 'ligament', 'tendon', 'dislocation', 'concussion')
TYPE_KO = dict(sprain='염좌', contusion='타박', fracture='골절', laceration='자상·열상', muscle='근육 손상',
               ligament='인대 손상', tendon='건 손상', dislocation='탈구', concussion='뇌진탕')
# allowed severity index range per type
TYPE_RANGE = dict(contusion=(0, 2), laceration=(0, 2), sprain=(0, 3), muscle=(0, 4), concussion=(0, 3),
                  fracture=(2, 5), dislocation=(2, 4), ligament=(1, 5), tendon=(1, 5))
PART_TYPES = {
    'head': dict(contusion=50, laceration=25, concussion=25, fracture=5),
    'arm': dict(contusion=35, fracture=20, dislocation=20, sprain=15, laceration=10),
    'trunk': dict(muscle=45, contusion=35, sprain=15, fracture=5),
    'hip': dict(muscle=50, tendon=20, contusion=25, dislocation=3),
    'thigh': dict(muscle=75, contusion=20, tendon=5),
    'knee': dict(ligament=45, contusion=25, sprain=15, tendon=10, dislocation=5),
    'calf': dict(muscle=60, contusion=25, tendon=10, fracture=5),
    'ankle': dict(sprain=50, ligament=25, fracture=12, contusion=10, tendon=3),
}
DETAIL = {
    'head': {'contusion': '머리 타박상', 'laceration': '눈썹 위 열상', 'concussion': '뇌진탕', 'fracture': '안와 골절'},
    'arm': {'contusion': '팔 타박상', 'fracture': '손목 골절', 'dislocation': '어깨 탈구', 'sprain': '손목 염좌', 'laceration': '팔 열상'},
    'trunk': {'muscle': '허리 근육 손상', 'contusion': '옆구리 타박상', 'sprain': '허리 염좌', 'fracture': '갈비뼈 골절'},
    'hip': {'muscle': '내전근 부상', 'tendon': '고관절 건 손상', 'contusion': '엉덩이 타박상', 'dislocation': '고관절 탈구'},
    'thigh': {'muscle': '햄스트링 부상', 'contusion': '허벅지 타박상', 'tendon': '대퇴 건 손상'},
    'knee': {'ligament': '무릎 인대 손상', 'contusion': '무릎 타박상', 'sprain': '무릎 염좌', 'tendon': '슬개건 손상', 'dislocation': '슬개골 탈구'},
    'calf': {'muscle': '종아리 근육 손상', 'contusion': '정강이 타박상', 'tendon': '아킬레스건 손상', 'fracture': '정강이뼈 골절'},
    'ankle': {'sprain': '발목 염좌', 'ligament': '발목 인대 손상', 'fracture': '발 골절', 'contusion': '발등 타박상', 'tendon': '발목 건 손상'},
}
LIMB = {'arm', 'hip', 'thigh', 'knee', 'calf', 'ankle'}

FATIGUE_BANDS = ((20, 1.0), (40, 1.2), (60, 1.5), (80, 2.0), (101, 3.0))
PREVENTION_CAP = .30
RESILIENCE = (0, .20, .28, .35, .43, .50)
DISCIPLINE = (0, .12, .18, .225, .27, .30)
MEDICAL = {'A': (.30, .20), 'B': (.20, .10), 'C': (.10, .05)}   # (recovery days, injury risk) from economy.MEDICAL

# activity effects: (fatigue, floating, prevention points)
EFFECT = {
    'normal': (2, .5, 0), 'high': (2, 1, 0), 'recovery': (-10, -3, 0), 'prevention': (-3, -3, .1),
    'rest': (-5, -1, 0),
}
# Normalisation of the state multipliers on the standard schedule (computed by calibrate(), see tests).
NORM = {'match': 1.0414, 'training': 1.0329}


# ---------------------------------------------------------------- pure formulas

def season_hazard(age, stamina, recovery):
    A = min(1.6, max(0.0, (age - 20) / 15))
    S = max(0.0, min(1.0, (0.4 * stamina + 0.6 * recovery) / 100))
    return min(5.0, (0.0513 + 0.3054 * A ** 2.2) * exp((2.94 - 0.51 * A) * (1 - S)))


def season_p(age, stamina, recovery):
    return 1 - exp(-season_hazard(age, stamina, recovery))


def fatigue_mult(f):
    for top, m in FATIGUE_BANDS:
        if f <= top:
            return m
    return 3.0


def fatigue_band(f):
    for i, (top, _) in enumerate(FATIGUE_BANDS):
        if f <= top:
            return i
    return 4


def match_fatigue(minutes, stamina, recovery):
    S = max(0.0, min(1.0, (0.4 * stamina + 0.6 * recovery) / 100))
    return 20 * minutes / 90 * (1.25 - 0.5 * S)


def base_hazard(kind, H, minutes=90):
    if kind == 'match':
        return H * MATCH_SHARE / SEASON_MATCHES * minutes / 90
    return H * (1 - MATCH_SHARE) / SEASON_SESSIONS


def protection(prevention, discipline_lv=0, medical_grade=None):
    """Multiplier from prevention points, discipline skill and medical staff (1 = none)."""
    prev = min(PREVENTION_CAP, max(0.0, prevention) * .01)
    med = MEDICAL.get(medical_grade, (0, 0))[1]
    return (1 - prev) * (1 - DISCIPLINE[discipline_lv]) * (1 - med)


def activity_p(kind, H, fatigue, floating, prot, minutes=90):
    h = base_hazard(kind, H, minutes) * fatigue_mult(fatigue) * (1 + max(0.0, floating) / 20) * prot / NORM[kind]
    return 1 - exp(-h)


# ---------------------------------------------------------------- state

def state(d):
    b = d.setdefault('body', {})
    b.setdefault('version', VERSION)
    b.setdefault('fatigue', 0.0)
    b.setdefault('floating', 0.0)
    b.setdefault('prevention', 0.0)
    b.setdefault('parts', {p: 0 for p in PARTS})
    b.setdefault('current', None)
    b.setdefault('history', [])
    b.setdefault('serial', 0)
    b.setdefault('retire_offer', None)
    b.setdefault('log', [])
    return b


def rng(d, *parts):
    hero = (d.get('profile') or {}).get('hero_id', 'hero')
    return Random(int.from_bytes(sha256(repr((hero, 'body') + parts).encode()).digest()[:8], 'big'))


def apply(b, effect, scale=1.0, resilience_lv=0):
    df, dl, dp = EFFECT[effect]
    if df < 0:
        df *= scale * (1 + RESILIENCE[resilience_lv]) if effect == 'rest' else scale
    else:
        df *= scale
    b['fatigue'] = max(0.0, min(100.0, b['fatigue'] + df))
    b['floating'] = max(0.0, b['floating'] + dl * scale)
    b['prevention'] = max(0.0, b['prevention'] + dp * scale)


def apply_match(b, minutes, stamina, recovery):
    if minutes <= 0:
        return
    b['fatigue'] = max(0.0, min(100.0, b['fatigue'] + match_fatigue(minutes, stamina, recovery)))
    b['floating'] = max(0.0, b['floating'] + 3 * minutes / 90)


# ---------------------------------------------------------------- injury draw

def _pick(r, weights):
    keys = list(weights)
    total = sum(weights.values())
    x = r.random() * total
    for k in keys:
        x -= weights[k]
        if x <= 0:
            return k
    return keys[-1]


def severity_weights(kind, fatigue):
    tilt = (0 if kind == 'match' else -.15) + .08 * fatigue_band(fatigue)
    return {i: p * (1 + tilt) ** i for i, p in enumerate(SEVERITY_P)}


def part_weights(kind, parts, severity=0):
    out = {}
    for p in PARTS:
        w = PART_BASE[kind][p] * HISTORY_W[min(4, parts.get(p, 0))]
        if severity >= 4 and p in ('head', 'arm'):
            w *= .2
        out[p] = w
    return out


def draw(r, kind, fatigue, parts, age, recovery, medical_grade=None):
    """Severity first (keeps the stated distribution), then body part, then a compatible type."""
    sev = _pick(r, severity_weights(kind, fatigue))
    part = _pick(r, part_weights(kind, parts, sev))
    types = {t: w for t, w in PART_TYPES[part].items() if TYPE_RANGE[t][0] <= sev <= TYPE_RANGE[t][1]}
    typ = _pick(r, types)
    lo, hi = SEVERITY_DAYS[sev]
    base = r.randint(lo, hi)
    factor = (1.2 - 0.4 * max(0, min(100, recovery)) / 100) * (1 - MEDICAL.get(medical_grade, (0, 0))[0])
    days = max(1, round(base * factor))
    side = r.choice(('왼쪽', '오른쪽')) if part in LIMB else ''
    detail = (side + ' ' if side else '') + DETAIL[part][typ]
    return dict(severity=SEVERITY[sev], severity_ko=SEVERITY_KO[SEVERITY[sev]], part=part, part_ko=PART_KO[part],
                type=typ, type_ko=TYPE_KO[typ], detail=detail, base_days=base, days=days)


def retire_chance(age, severity):
    if age < 35 or severity not in ('major', 'severe'):
        return 0.0
    p = .10 + .10 * (age - 35)
    return min(1.0, p * (2 if severity == 'severe' else 1))


def start_injury(d, b, inj, *, kind, day, week, age):
    b['serial'] += 1
    inj = dict(inj, id=f'INJ{b["serial"]}', activity=kind, date=str(day), week=week, age=age, remaining=inj['days'])
    b['current'] = inj
    b['parts'][inj['part']] = b['parts'].get(inj['part'], 0) + 1
    r = rng(d, 'retire', inj['id'])
    chance = retire_chance(age, inj['severity'])
    if chance and r.random() < chance:
        b['retire_offer'] = dict(injury=inj['id'], week=week, date=str(day), chance=round(chance, 3), status='pending')
    return inj


def close_injury(b, day):
    cur = b['current']
    if not cur:
        return
    cur = dict(cur, ended=str(day), remaining=0)
    b['history'].append(cur)
    b['current'] = None


def log(b, week, text, kind):
    b['log'].append(dict(week=week, text=text, kind=kind))
    b['log_n'] = b.get('log_n', 0) + 1
    del b['log'][:-40]
