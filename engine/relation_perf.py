"""Relationship values driven by what actually happens (V32 web build). Approved by the user 2026-12-13.

Meaning: intimacy = how close in private life, trust = can rely on you (consistency, promises, attitude),
respect = recognises your ability and achievements.

1) Initial values (random per person, fixed by hero id + person id):
   family: intimacy, trust, respect 70-80 each; everyone else: intimacy and trust 20-40, respect 20-60.
   Existing saves are shifted by (new initial - old engine default) so earned progress is kept.
2) Weekly performance (after each advance), positive and negative:
   (V33) rating baseline by level: youth 6.3, reserve 6.5, first team 6.8.
   (V33) every change is scaled by the person's elasticity (size x positive/negative, 0.5-2.0) and a 0.5-1.5 random factor.
   manager/assistant: per match respect += 1.2 x (rating - baseline) + 0.4 per goal/assist; trust +0.8 if the last 4 ratings
   are all 6.8+, -0.5 if one of them is below 6.0; training 4+ sessions +0.2, 0-1 sessions -0.3.
   domain coaches: respect += 0.25 x attribute points gained in their domain this week; trust by training attendance.
   medical: trust +0.2 per week without injury, -0.5 when injured.  director/owner: respect += 0.8 x OVR change,
   trust +0.1 per week (loyalty), -0.3 per week while a transfer request is active.
   agent/lawyer/business: respect += 0.6 x OVR change + 0.3 x fame change. media/celebrities/athletes: respect += 0.3 x fame change.
   friends: respect += 0.2 x OVR change. family: respect += 0.25 x OVR change.
   Only staff of the current club get the club-work changes; current club staff also get intimacy +0.1 per week with training.
   Weekly cap per person: respect +-2, trust +-1.5 (events below are added on top of the cap).
3) Events (one-off): call-up +3, demotion -2, first-team debut +4, first goal +2, hat-trick +2, transfer
   (old club staff trust -3, agent respect +3, family respect +2). Non-family x1.5, family x0.4.
   All family changes (weekly and events, both directions) are damped x0.4.
State: d['rel_perf'].
"""
from datetime import date
from hashlib import sha256
from random import Random

import social_world as sw
from staff_world import ROLE_BY_JOB, DOMAIN

FAMILY_DAMP = .4
EVENT_NONFAMILY = 1.5
CAP = dict(respect=2.0, trust=1.5, intimacy=1.5)
ROLE_KO = {'manager': '감독', 'assistant': '수석코치', 'attack': '공격코치', 'defence': '수비코치', 'gk': '골키퍼코치',
           'fitness': '체력코치', 'medical': '의료진', 'director': '단장', 'owner': '구단주'}
FIELD_KO = dict(intimacy='친밀도', trust='신뢰도', respect='존중도')


def state(d):
    s = d.setdefault('rel_perf', {})
    s.setdefault('init', {})
    s.setdefault('flags', {})
    s.setdefault('log', [])
    s.setdefault('n', 0)
    return s


def _rng(d, *parts):
    hero = (d.get('profile') or {}).get('hero_id', 'hero')
    return Random(int.from_bytes(sha256(repr((hero,) + parts).encode()).digest()[:8], 'big'))


# ---------------------------------------------------------------- 1) initial values

def _elastic_for(d, s, ident):
    rng = _rng(d, 'elastic', ident)
    try:
        p = s.profile(ident)
    except KeyError:
        p = {}
    size = max(.6, min(1.6, rng.gauss(1.0, .22)))
    mbti = str(p.get('mbti') or '')
    if len(mbti) == 4:
        size *= 1.1 if mbti[2] == 'F' else .9
    pos = rng.uniform(.7, 1.4)
    neg = rng.uniform(.7, 1.4) * (1 + ((p.get('values') or {}).get('안정', 60) - 60) / 200)
    return dict(size=round(size, 3), pos=round(pos, 3), neg=round(max(.7, min(1.5, neg)), 3))


_noise = Random()


def elastic(r, kw):
    """Scale intimacy/trust/respect changes by the person's elasticity and a 0.5-1.5 random factor."""
    e = r.get('elastic')
    out = {}
    for k, v in kw.items():
        if k in ('intimacy', 'trust', 'respect') and v:
            m = 1.0
            if e:
                m = max(.5, min(2.0, e['size'] * (e['pos'] if v > 0 else e['neg'])))
            v = v * m * _noise.uniform(.5, 1.5)
        out[k] = v
    return out


def describe_elastic(e):
    if not e:
        return ''
    size, pos, neg = e['size'], e['size'] * e['pos'], e['size'] * e['neg']
    a = '크게 반응하는 편' if size >= 1.15 else '덤덤한 편' if size <= .85 else '보통으로 반응'
    b = '칭찬·좋은 일에 민감' if pos >= 1.2 else '좋은 일엔 무던' if pos <= .85 else ''
    c = '실망·나쁜 일에 민감' if neg >= 1.2 else '나쁜 일엔 무던' if neg <= .85 else ''
    return ' · '.join(x for x in (a, b, c) if x)


def ensure_init(d, s):
    """s: SocialState. Returns True if anything changed."""
    st = state(d)
    changed = False
    for ident, r in s.relationships.items():
        if 'elastic' not in r:
            r['elastic'] = _elastic_for(d, s, ident)
            changed = True
        if ident in st['init']:
            continue
        fam = ident.startswith('FAM')
        rng = _rng(d, 'init', ident)
        if fam:
            target = dict(intimacy=rng.uniform(70, 80), trust=rng.uniform(70, 80), respect=rng.uniform(70, 80))
            default = dict(intimacy=60, trust=65, respect=20)
        else:
            target = dict(intimacy=rng.uniform(20, 40), trust=rng.uniform(20, 40), respect=rng.uniform(20, 60))
            default = dict(intimacy=25 if r.get('origin') == 'basic' else 5, trust=20, respect=20)
        r.setdefault('respect', r.get('affinity', 20))
        for k in target:
            r[k] = round(max(0, min(100, r.get(k, default[k]) + target[k] - default[k])), 2)
        st['init'][ident] = 1
        changed = True
    return changed


# ---------------------------------------------------------------- helpers

def _role(s, ident):
    try:
        return ROLE_BY_JOB.get(s.profile(ident).get('job'))
    except KeyError:
        return None


def _group(s, ident):
    try:
        return s.profile(ident).get('group')
    except KeyError:
        return None


class _Acc:
    def __init__(self):
        self.week = {}      # ident -> {field: delta}   (capped)
        self.event = {}     # ident -> {field: delta}   (not capped)
        self.why = {}       # ident -> [reasons]

    def add(self, ident, reason, event=False, **kw):
        box = (self.event if event else self.week).setdefault(ident, {})
        for k, v in kw.items():
            if v:
                box[k] = box.get(k, 0) + v
        if any(kw.values()):
            self.why.setdefault(ident, []).append(reason)


def weekly(d, c, before, after_day, week_matches, row):
    """before: snapshot taken before the advance. week_matches: hero history entries of this week."""
    s = c.social_state()
    st = state(d)
    acc = _Acc()
    club = c.social_club_id
    BASE = {0: 6.3, 1: 6.5, 2: 6.8}
    rate = lambda m: m['stats'].get('rating_sum', 0) / max(1, m['stats'].get('appearances', 1))
    ratings = [(rate(m), BASE.get(m.get('tier'), 6.8)) for m in week_matches if m['stats'].get('appearances')]
    goals = sum(m['stats'].get('goals', 0) for m in week_matches)
    assists = sum(m['stats'].get('assists', 0) for m in week_matches)
    recent = [(rate(m), BASE.get(m.get('tier'), 6.8)) for m in (c.history or [])[-4:] if m['stats'].get('appearances')]
    sessions = int(row.get('sessions') or 0)
    gains = row.get('gains') or {}
    d_ovr = (after_ovr(d) - before['ovr']) if before.get('ovr') is not None else 0
    d_fame = s.fame - before.get('fame', s.fame)
    injured_now = s.injured and not before.get('injured')
    tier = before.get('tier_after', before.get('tier'))
    req = (d.get('staff_world') or {}).get('transfer_request')

    for ident, r in s.relationships.items():
        if not r.get('active'):
            continue
        g = _group(s, ident)
        here = ident.startswith(f'CLUB:{club}:')
        role = _role(s, ident) if ident.startswith('CLUB:') else None
        if here and role:
            if sessions:
                acc.add(ident, '함께 훈련', intimacy=.1)
            if role in ('manager', 'assistant'):
                for x, base in ratings:
                    acc.add(ident, f'경기 평점 {x:.1f}(기준 {base})', respect=1.2 * (x - base))
                if goals or assists:
                    acc.add(ident, f'{goals}골 {assists}도움', respect=.4 * (goals + assists))
                if len(recent) >= 4 and all(x >= b for x, b in recent) and ratings:
                    acc.add(ident, '4경기 연속 기준 평점 이상', trust=.8)
                elif ratings and recent and min(x - b for x, b in recent) < -.8:
                    acc.add(ident, '최근 부진한 경기', trust=-.5)
            if role in DOMAIN:
                pts = sum(gains.get(k, 0) for k in DOMAIN[role])
                if pts:
                    acc.add(ident, f'담당 능력치 +{pts}', respect=.25 * pts)
            if role in ('manager',) + tuple(DOMAIN):
                if sessions >= 4:
                    acc.add(ident, f'훈련 {sessions}회 참여', trust=.2)
                elif sessions <= 1:
                    acc.add(ident, '훈련 불참', trust=-.3)
            if role == 'medical':
                acc.add(ident, '부상' if injured_now else '부상 없이 한 주', trust=-.5 if injured_now else .2)
            if role in ('director', 'owner'):
                if d_ovr:
                    acc.add(ident, f'OVR {d_ovr:+.2f}', respect=.8 * d_ovr)
                acc.add(ident, '이적 요청 중' if req else '구단에 충실', trust=-.3 if req else .1)
        elif g in ('AGT', 'LAW', 'BIZ'):
            acc.add(ident, f'OVR {d_ovr:+.2f} · 명성 {d_fame:+.1f}', respect=.6 * d_ovr + .3 * d_fame)
        elif g in ('MED', 'ACT', 'MOD', 'SNG', 'SPM', 'SPF', 'WFC'):
            acc.add(ident, f'명성 {d_fame:+.1f}', respect=.3 * d_fame)
        elif g == 'FRD':
            acc.add(ident, f'OVR {d_ovr:+.2f}', respect=.2 * d_ovr)
        elif g == 'FAM':
            acc.add(ident, f'OVR {d_ovr:+.2f}', respect=.25 * d_ovr)

    _events(d, c, s, before, week_matches, tier, acc)
    return _apply(d, c, s, acc)


def after_ovr(d):
    h = (d.get('profile') or {}).get('ovr_hist') or []
    return h[-1][2] if h else 0


def _events(d, c, s, before, week_matches, tier, acc):
    st = state(d)
    flags = st['flags']
    club = c.social_club_id
    new_tier = before.get('tier_after')
    ev = []
    if new_tier is not None and before.get('tier') is not None and new_tier != before['tier']:
        ev.append(('콜업', 3) if new_tier > before['tier'] else ('강등', -2))
    if not flags.get('debut') and any(m.get('tier') == 2 and m['stats'].get('appearances') for m in week_matches):
        flags['debut'] = 1
        ev.append(('1군 데뷔', 4))
    if not flags.get('first_goal') and any(m['stats'].get('goals') for m in week_matches):
        flags['first_goal'] = 1
        ev.append(('첫 골', 2))
    if any(m['stats'].get('goals', 0) >= 3 for m in week_matches):
        ev.append(('해트트릭', 2))
    for name, v in ev:
        for ident, r in s.relationships.items():
            if not r.get('active'):
                continue
            here = ident.startswith(f'CLUB:{club}:')
            if ident.startswith('CLUB:') and not here:
                continue
            acc.add(ident, name, event=True, respect=v * (FAMILY_DAMP if ident.startswith('FAM') else EVENT_NONFAMILY))
    if before.get('club') and before['club'] != club:
        for ident, r in s.relationships.items():
            g = _group(s, ident)
            if ident.startswith(f"CLUB:{before['club']}:"):
                acc.add(ident, '팀을 떠남', event=True, trust=-3 * EVENT_NONFAMILY)
            elif g == 'AGT' and s.contracts.get('agent') == ident:
                acc.add(ident, '이적 성사', event=True, respect=3 * EVENT_NONFAMILY)
            elif ident.startswith('FAM'):
                acc.add(ident, '이적', event=True, respect=2 * FAMILY_DAMP)


def _apply(d, c, s, acc):
    st = state(d)
    out = []
    for ident in set(acc.week) | set(acc.event):
        r = s.relationships.get(ident)
        if not r:
            continue
        fam = ident.startswith('FAM')
        total = {}
        for k, v in acc.week.get(ident, {}).items():
            v = max(-CAP[k], min(CAP[k], v))
            total[k] = total.get(k, 0) + (v * FAMILY_DAMP if fam else v)
        for k, v in acc.event.get(ident, {}).items():
            total[k] = total.get(k, 0) + v
        total = {k: round(v, 2) for k, v in total.items() if abs(v) >= .01}
        if not total:
            continue
        r.setdefault('respect', r.get('affinity', 20))
        old = {k: r.get(k, 0) for k in total}
        sw.change(r, **total)
        total = {k: round(r.get(k, 0) - old[k], 2) for k in total}
        total = {k: v for k, v in total.items() if abs(v) >= .01}
        if not total:
            continue
        reasons = list(dict.fromkeys(acc.why.get(ident, [])))
        entry = dict(week=c.week, person=ident, delta=total, why=' · '.join(reasons[:3]))
        st['log'].append(entry)
        out.append(entry)
    del st['log'][:-300]
    st['n'] += len(out)
    c.update_social(s)
    return out


def recent_for(d, ident, n=6):
    return [e for e in reversed(state(d)['log']) if e['person'] == ident][:n]


def week_summary(d, c, n=4):
    """Biggest changes of the latest week, for the weekly popup."""
    st = state(d)
    rows = [e for e in st['log'] if e['week'] == c.week]
    rows.sort(key=lambda e: -sum(abs(v) for v in e['delta'].values()))
    return rows[:n]
