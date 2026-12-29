"""주인공 출전 경기를 2D 엔진(브라우저 JS)으로 돌리고, 결과를 기존 기록 구조로 되돌리는 다리.

흐름: simulate_fixture → run() → session.ask('match2d', payload) → 화면이 2D 경기를 진행하고
결과(score, 선수별 기록)를 answer['data']로 돌려줌 → 기존 simulate()와 같은 모양의 (totals, players)로 변환.
같은 응답으로 다시 재생(replay)해도 결과가 같아야 하므로, 이 모듈은 난수를 쓰지 않는다.
"""
from collections import Counter

F20 = ['touch', 'dribble', 'kick', 'shooting', 'heading', 'tackle', 'step', 'vision', 'decisions', 'concentration',
       'composure', 'creativity', 'leadership', 'pace', 'acceleration', 'agility', 'strength', 'stamina', 'recovery', 'jump']

# 2D 엔진 포지션 칸(레이아웃 순서)별 엔진 역할
ENGINE_ROLE = {
    '433': ['GK', 'FB', 'CB', 'CB', 'FB', 'DLP', 'CM', 'CM', 'W', 'ST', 'W'],
    '4231': ['GK', 'FB', 'CB', 'CB', 'FB', 'DLP', 'DM', 'W', 'AM', 'W', 'ST'],
    '442': ['GK', 'FB', 'CB', 'CB', 'FB', 'W', 'CM', 'CM', 'W', 'ST', 'ST'],
}
A32 = ['speed', 'accel', 'agility', 'stamina', 'strength', 'balance', 'jump', 'passing', 'longPass', 'firstTouch', 'dribbling',
       'technique', 'finishing', 'longShots', 'heading', 'crossing', 'weakFoot', 'tackling', 'interception', 'marking', 'pressing',
       'judgment', 'vision', 'composure', 'positioning', 'offBall', 'determination', 'reaction', 'leadership', 'patience',
       'anticipation', 'creativity']
AGK = ['reflexes', 'diving', 'handling', 'gkPositioning', 'rushing', 'aerial', 'kickAccuracy', 'kickRange', 'distribution',
       'composure', 'jump']


def _avg(*v):
    return sum(v) / len(v)


def from20(a, gk=False):
    """20개 능력치 → 2D 엔진 능력치(DB에 값이 없을 때만 쓰는 대체값)."""
    g = lambda k: float(a.get(k, 50))
    if gk:
        return dict(reflexes=g('step'), diving=g('agility'), handling=g('touch'), gkPositioning=g('concentration'),
                    rushing=g('pace'), aerial=g('heading'), kickAccuracy=g('kick'), kickRange=g('kick'),
                    distribution=g('vision'), composure=g('composure'), jump=g('jump'))
    return dict(
        speed=g('pace'), accel=g('acceleration'), agility=g('agility'), stamina=g('stamina'), strength=g('strength'),
        balance=_avg(g('agility'), g('strength')), jump=g('jump'), passing=g('kick'), longPass=g('kick'),
        firstTouch=g('touch'), dribbling=g('dribble'), technique=_avg(g('touch'), g('dribble')), finishing=g('shooting'),
        longShots=g('shooting'), heading=g('heading'), crossing=g('kick'), weakFoot=max(20, g('touch') - 12),
        tackling=g('tackle'), interception=_avg(g('step'), g('decisions')), marking=_avg(g('concentration'), g('tackle')),
        pressing=_avg(g('stamina'), g('step')), judgment=g('decisions'), vision=g('vision'), composure=g('composure'),
        positioning=_avg(g('decisions'), g('concentration')), offBall=_avg(g('decisions'), g('step')),
        determination=_avg(g('recovery'), g('leadership')), reaction=g('step'), leadership=g('leadership'),
        patience=g('composure'), anticipation=_avg(g('step'), g('decisions')), creativity=g('creativity'))


def db_attrs(ids):
    """player_match_attributes에서 32능력치(GK는 11개)를 읽는다. 없으면 빈 dict."""
    ids = [i for i in ids if isinstance(i, (str, int)) and i != 'hero']
    if not ids:
        return {}
    import json
    from world_db import DB, read_db
    out = {}
    try:
        with read_db(DB) as db:
            for i in range(0, len(ids), 200):
                part = ids[i:i + 200]
                q = ','.join('?' * len(part))
                for pid, foot, mass, js in db.execute(
                        f'select player_id,preferred_foot,mass,attributes_json from player_match_attributes where player_id in ({q})', part):
                    try:
                        out[pid] = (json.loads(js), foot or 'right', float(mass or 75))
                    except Exception:
                        pass
    except Exception:
        return {}
    return out


def call_names(names):
    """이름에서 부르는 이름(성)을 뽑고, 같으면 이름 머리글자를 붙인다."""
    surname = []
    for n in names:
        parts = (n or '').replace('.', ' ').split()
        surname.append(parts[-1] if parts else '선수')
    seen = Counter(surname)
    out = []
    for n, s in zip(names, surname):
        if seen[s] > 1:
            parts = (n or '').split()
            out.append((parts[0][0] + '. ' + s) if len(parts) > 1 else s)
        else:
            out.append(s)
    return out


GROUPS = {'att': ('ST', 'LW', 'RW', 'W', 'LST', 'RST', 'CF', 'SS'), 'mid': ('DM', 'LDM', 'RDM', 'CM', 'LCM', 'RCM', 'AM', 'LM', 'RM', 'DLP'),
          'def': ('CB', 'LCB', 'RCB', 'LB', 'RB', 'FB', 'WB'), 'gk': ('GK',)}
# 교체 명단 규칙: 선발 11명을 뺀 나머지에서 공격 2(ST 1+윙 1), 미드 2(DM 1+그 외 1), 수비 2(CB 1+풀백 1), GK 1.
# 칸에 맞는 선수가 없으면 같은 줄의 다른 선수, 그래도 없으면 가까운 줄(GK는 GK만)에서 채운다. 선정 점수는 능력치 평균.
SLOTS = [('att', ('ST', 'LST', 'RST', 'CF', 'SS')), ('att', ('LW', 'RW', 'W')), ('mid', ('DM', 'LDM', 'RDM')),
         ('mid', ('CM', 'LCM', 'RCM', 'AM', 'LM', 'RM', 'DLP')), ('def', ('CB', 'LCB', 'RCB')), ('def', ('LB', 'RB', 'FB', 'WB')), ('gk', ('GK',))]
NEAR = {'att': ('mid', 'def'), 'mid': ('att', 'def'), 'def': ('mid', 'att'), 'gk': ()}


def _group(pos):
    for g, ps in GROUPS.items():
        if any(p in ps for p in pos):
            return g
    return 'mid'


def pick_bench(pool, starter_ids, injured=()):
    """pool = [(id, positions(list), attrs20, name)]. 반환: [(id, positions, attrs20, name, group)] 최대 7명."""
    used = set(starter_ids) | set(injured)
    score = lambda r: sum(r[2].values()) / max(1, len(r[2]))
    avail = sorted([r for r in pool if r[0] not in used], key=lambda r: -score(r))
    out = []
    for grp, codes in SLOTS:
        pick = next((r for r in avail if r[0] not in {o[0] for o in out} and _group(r[1]) == grp and any(c in codes for c in r[1])), None)
        if pick is None:
            pick = next((r for r in avail if r[0] not in {o[0] for o in out} and _group(r[1]) == grp), None)
        if pick is None:
            for ng in NEAR[grp]:
                pick = next((r for r in avail if r[0] not in {o[0] for o in out} and _group(r[1]) == ng), None)
                if pick:
                    break
        if pick:
            out.append(pick + (grp,))
    return out


def bench_payload(bench):
    db = db_attrs([b[0] for b in bench])
    calls = call_names([b[3] for b in bench])
    res = []
    for b, call in zip(bench, calls):
        gk = b[4] == 'gk'
        got = db.get(b[0])
        if got and set(got[0]) >= set(AGK if gk else A32):
            attrs, foot, mass = {k: float(got[0][k]) for k in (AGK if gk else A32)}, got[1], got[2]
        else:
            attrs, foot, mass = from20(b[2], gk), 'right', 75
        res.append(dict(id=b[0], name=b[3], callName=call, foot=foot, mass=mass, attrs=attrs, group=b[4], pos=b[1][0] if b[1] else ''))
    return res


def team_payload(rows, formation, club_name, hero=None, hero_attrs=None, hero_slot=None, hero_call=None, bench=(), hero_attrs32=None):
    """rows = [(id, positions, attrs20, name)] 레이아웃 순서 11명."""
    db = db_attrs([r[0] for r in rows])
    roles = ENGINE_ROLE[formation]
    names = [r[3] for r in rows]
    if hero_slot is not None:
        names[hero_slot] = hero or '주인공'
    calls = call_names(names)
    if hero_slot is not None:
        calls[hero_slot] = hero_call or hero or '주인공'
    players = []
    for i, r in enumerate(rows):
        gk = roles[i] == 'GK'
        pid, _, a20, name = r
        if hero_slot is not None and i == hero_slot:
            players.append(dict(id='hero', name=names[i], callName=calls[i], hero=True, foot='right', mass=75,
                                attrs=hero_attrs32 if hero_attrs32 is not None else (from20(hero_attrs, gk) if hero_attrs is not None else from20(a20, gk))))
            continue
        got = db.get(pid)
        if got and set(got[0]) >= set(AGK if gk else A32):
            attrs, foot, mass = {k: float(got[0][k]) for k in (AGK if gk else A32)}, got[1], got[2]
        else:
            attrs, foot, mass = from20(a20, gk), 'right', 75
        players.append(dict(id=pid, name=name, callName=calls[i], foot=foot, mass=mass, attrs=attrs))
    return dict(name=club_name, formation=formation, players=players, bench=bench_payload(bench))


LAST_HURT = False   # 직전 2D 경기에서 주인공이 경기 중 다쳤는지(게임의 부상 시스템이 이어받는다)


class _P:
    """simulate()가 돌려주던 Player와 같은 최소 모양(기록 저장 코드가 읽는 부분만)."""
    def __init__(self, side, slot, attrs, stats):
        self.team, self.slot, self.a, self.stats = side, slot, attrs, stats


def rating(s, result, clean, role):
    r = 6.7 + .8 * s['goals'] + .5 * s['assists'] + .08 * s['shotsOn'] + .04 * s['keyPasses'] + .03 * s['tackles'] \
        + .02 * s['interceptions'] + .06 * s['saves'] + result + (.35 if clean and role in ('GK', 'CB', 'FB') else 0)
    if s['passes'] >= 10:
        r += (s['passesOk'] / s['passes'] - .78) * 1.2
    r -= .15 * s['ownGoals'] + .03 * s['tackleFails'] + .04 * s['fouls'] + .2 * s['yellows'] + 1.3 * s['reds']
    r += .06 * s.get('dribbleSuccess', 0) - .025 * s.get('possessionLost', 0)
    return round(max(4.5, min(9.8, r)), 2)


STAT_MAP = dict(dribbles='dribbles', dribbleSuccess='dribble_success', dribbleFailed='dribble_failed',
                dribbleFouled='dribble_fouled', dribbleLost='dribble_lost', possessionLost='possession_lost',
                fouled='fouled', clearances='clearances', xg='xg', xa='xa', corners='corners',
                keyPasses='key_pass', interceptions='interceptions')


def convert(data, a20, formation):
    """화면이 돌려준 결과 → (totals, players, ids). a20 = {선수 id: 20능력치}. 교체로 뛴 선수도 각자 한 줄."""
    score = [int(data['score'][0]), int(data['score'][1])]
    fm = lambda side: formation[side] if isinstance(formation, (list, tuple)) else formation
    players, ids = [[], []], [[], []]
    occ = data.get('occupants') or []
    for side in (0, 1):
        roles = ENGINE_ROLE[fm(side)]
        res = (score[side] > score[1 - side]) - (score[side] < score[1 - side])
        mine = sorted([o for o in occ if o['side'] == side and o['to'] - o['from'] >= 0.5], key=lambda o: (o['from'] > 0, o['idx'], o['from']))
        for o in mine:
            raw = o['stats']
            s = Counter({k: int(v) for k, v in raw.items() if isinstance(v, (int, float))})
            for k in ('goals', 'assists', 'shots', 'shotsOn', 'passes', 'passesOk', 'keyPasses', 'tackles', 'tackleFails',
                      'interceptions', 'fouls', 'saves', 'ownGoals'):
                s[k] += 0
            mins = max(1, int(round(o['to'] - o['from'])))
            clean = score[1 - side] == 0 and mins >= 60
            st = Counter(
                appearances=1, minutes=mins, starts=int(o['from'] == 0), goals=s['goals'], assists=s['assists'], shots=s['shots'],
                on_target=s['shotsOn'], passes=s['passes'], completed=s['passesOk'], key_pass=s['keyPasses'], key_passes=s['keyPasses'],
                tackles=s['tackles'] + s['tackleFails'], tackle_success=s['tackles'], interceptions=s['interceptions'],
                fouls=s['fouls'], yellow_cards=s['yellows'], red_cards=s['reds'], saves=s['saves'], distance=int(raw.get('distance', 0)), clean_sheets=int(clean))
            # Old replay payloads lack these fields: preserve missing, not synthetic zeros.
            for js, py in STAT_MAP.items():
                if js in raw:
                    st[py] = float(raw[js]) if js in ('xg','xa') else int(raw[js])
            st['rating_sum'] = rating(s, .35 * res, clean, roles[o['idx']])
            players[side].append(_P(side, o['idx'], a20.get(o['person'], {}), st))
            ids[side].append(o['person'])
    global LAST_HURT
    LAST_HURT = bool(data.get('heroInjury'))
    totals = []
    for side in (0, 1):
        t = data.get('teams', [{}, {}])[side]
        c = Counter(goals=score[side], shots=int(t.get('shots', 0)), on_target=int(t.get('shotsOn', 0)),
                    passes=int(t.get('passes', 0)), completed=int(t.get('passesOk', 0)), tackles=int(t.get('tackles', 0))+int(t.get('tackleFails', 0)), tackle_success=int(t.get('tackles', 0)),
                    fouls=int(t.get('fouls', 0)), possession_seconds=int(t.get('poss', 0)))
        for js, py in STAT_MAP.items():
            if js in t: c[py] = t[js]
        totals.append(c)
    return totals, players, ids


def run(session, fixture, payload, a20, formation):
    """화면에 2D 경기를 요청하고 결과를 기록 구조로 변환한다. 다시 재생돼도 같은 응답이면 같은 결과."""
    session.ask('match2d', fixture, payload)
    data = session.last_answer.get('data')
    if not isinstance(data, dict) or 'score' not in data or 'stats' not in data:
        raise ValueError('invalid match response')
    return convert(data, a20, formation)
