"""Weekly training schedule (V35, spec P0).

- Club training Monday-Friday morning and afternoon (10 sessions), position presets cycling weekly.
- Personal extra sessions only in empty slots: weekday evenings and match-free weekend morning/afternoon.
- Match days have no training; the morning after a match is a recovery session.
- Injured: club sessions become rehab (rest), extras are skipped, no AXP from training.
- AXP per session is half the old per-session value (10 sessions ~ the old 5).
Session types reuse reward_growth.SESSIONS (+ prevention, analysis).
"""
from datetime import date, timedelta

SLOTS = ('am', 'pm', 'eve')
SLOT_KO = dict(am='오전', pm='오후', eve='저녁')
DAY_KO = '월화수목금토일'
SESSION_SCALE = .5

# type -> (Korean name, category, intensity)
TYPES = {
    'recovery': ('회복', '회복', 'recovery'),
    'technique': ('기술', '기술', 'normal'),
    'tactics': ('전술', '전술', 'normal'),
    'position': ('포지션', '전술', 'normal'),
    'team': ('팀 훈련', '전술', 'normal'),
    'speed': ('스피드', '신체', 'high'),
    'strength': ('근력', '신체', 'high'),
    'finishing': ('마무리', '기술', 'normal'),
    'defending': ('수비', '기술', 'normal'),
    'prevention': ('부상 예방', '예방', 'prevention'),
    'analysis': ('영상 분석', '정신', 'normal'),
}
EXTRA_TYPES = tuple(TYPES)
R, T, A, P, M, S, G, F, D = 'recovery technique tactics position team speed strength finishing defending'.split()
PRESETS = {
    'FW': [[R, T, F, S, A, M, F, G, P, A], [R, M, F, T, S, A, P, F, M, A], [R, T, S, F, G, M, A, P, T, A]],
    'MF': [[R, T, M, A, S, T, P, M, G, A], [R, A, T, M, P, S, T, M, D, A], [R, M, T, A, G, T, P, S, M, A]],
    'DF': [[R, D, A, G, M, D, P, S, M, A], [R, A, D, M, G, P, D, S, T, A], [R, D, M, S, A, D, G, P, M, A]],
    'GK': [[R, P, G, A, M, S, P, M, G, A], [R, M, P, S, A, P, G, M, T, A], [R, P, A, G, M, P, S, A, M, A]],
}
GROUP = dict(GK='GK', CB='DF', LB='DF', RB='DF', FB='DF', LWB='DF', RWB='DF', DM='MF', CM='MF', AM='MF', LM='MF', RM='MF',
             LW='FW', RW='FW', WG='FW', ST='FW', CF='FW')


def group(position):
    return GROUP.get((position or 'CM').upper(), 'MF')


def preset(position, week):
    g = group(position)
    rows = PRESETS[g]
    return g, week % len(rows), rows[week % len(rows)]


def plan_state(d):
    p = d.setdefault('training_plan', {})
    p.setdefault('extras', [])     # [{day:0-6 (Mon..Sun), slot:'am'|'pm'|'eve', type}]
    return p


def validate_extras(extras):
    if not isinstance(extras, list) or len(extras) > 21:
        raise ValueError('추가 훈련 오류')
    seen, out = set(), []
    for e in extras:
        if not isinstance(e, dict):
            raise ValueError('추가 훈련 오류')
        day, slot, typ = e.get('day'), e.get('slot'), e.get('type')
        if type(day) is not int or not 0 <= day <= 6 or slot not in SLOTS or typ not in EXTRA_TYPES:
            raise ValueError('추가 훈련 오류')
        if day < 5 and slot != 'eve':
            raise ValueError('평일 오전·오후는 구단 훈련 시간')
        if (day, slot) in seen:
            raise ValueError('같은 시간에 두 훈련 불가')
        seen.add((day, slot))
        out.append(dict(day=day, slot=slot, type=typ))
    return out


def build(position, week, start, match_dates, extras, injured_until=None):
    """Schedule of the 7 days after `start`. match_dates: set of ISO dates of the hero club's fixtures.
    Returns a list of days: {date, weekday, match, slots:[{slot, kind, type, name, category, intensity}]}."""
    g, idx, club = preset(position, week)
    by_slot = {(e['day'], e['slot']): e['type'] for e in extras}
    days, prev_match = [], False
    for i in range(1, 8):
        day = start + timedelta(days=i)
        wd = day.weekday()
        is_match = str(day) in match_dates
        slots = []
        if is_match:
            slots.append(dict(slot='pm', kind='match', type='match', name='경기', category='경기', intensity='match'))
        else:
            for j, slot in enumerate(SLOTS):
                typ, kind = None, None
                if wd < 5 and slot != 'eve':
                    typ, kind = club[wd * 2 + j], 'club'
                    if prev_match and slot == 'am':
                        typ = 'recovery'
                elif (wd, slot) in by_slot:
                    typ, kind = by_slot[(wd, slot)], 'extra'
                if typ:
                    name, cat, inten = TYPES[typ]
                    slots.append(dict(slot=slot, kind=kind, type=typ, name=name, category=cat, intensity=inten))
            if not slots:
                slots.append(dict(slot='day', kind='rest', type='rest', name='휴식', category='휴식', intensity='rest'))
        days.append(dict(date=str(day), weekday=wd, day_ko=DAY_KO[wd], match=is_match, slots=slots))
        prev_match = is_match
    return dict(group=g, preset=idx + 1, days=days)


def hero_match_dates(d, c, start, end, tier=None):
    """ISO dates of the hero club's fixtures in (start, end], read-only."""
    w = d.get('competitions') or {}
    club = c.social_club_id
    out = set()
    for s in (w.get('seasons') or {}).values():
        for f in s.get('fixtures', ()):
            if str(start) < f['date'] <= str(end) and club in (f.get('home'), f.get('away')) and (tier is None or f.get('tier') == tier):
                out.add(f['date'])
    return out
