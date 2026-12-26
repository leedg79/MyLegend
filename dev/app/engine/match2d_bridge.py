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


def team_payload(rows, formation, club_name, hero=None, hero_attrs=None, hero_slot=None, hero_call=None):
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
                                attrs=from20(hero_attrs, gk) if hero_attrs is not None else from20(a20, gk)))
            continue
        got = db.get(pid)
        if got and set(got[0]) >= set(AGK if gk else A32):
            attrs, foot, mass = {k: float(got[0][k]) for k in (AGK if gk else A32)}, got[1], got[2]
        else:
            attrs, foot, mass = from20(a20, gk), 'right', 75
        players.append(dict(id=pid, name=name, callName=calls[i], foot=foot, mass=mass, attrs=attrs))
    return dict(name=club_name, formation=formation, players=players)


class _P:
    """simulate()가 돌려주던 Player와 같은 최소 모양(기록 저장 코드가 읽는 부분만)."""
    def __init__(self, side, slot, attrs, stats):
        self.team, self.slot, self.a, self.stats = side, slot, attrs, stats


def rating(s, result, clean, role):
    r = 6.3 + .8 * s['goals'] + .5 * s['assists'] + .08 * s['shotsOn'] + .04 * s['keyPasses'] + .03 * s['tackles'] \
        + .02 * s['interceptions'] + .06 * s['saves'] + result + (.35 if clean and role in ('GK', 'CB', 'FB') else 0)
    if s['passes'] >= 10:
        r += (s['passesOk'] / s['passes'] - .78) * 1.2
    r -= .15 * s['ownGoals'] + .03 * s['tackleFails'] + .04 * s['fouls']
    return round(max(4.5, min(9.8, r)), 2)


def convert(data, attrs, formation, hero_slot):
    """화면이 돌려준 결과 → (totals, players). attrs = [[20능력치 dict]*11]*2"""
    score = [int(data['score'][0]), int(data['score'][1])]
    roles = ENGINE_ROLE[formation]
    players = [[], []]
    for side in (0, 1):
        res = (score[side] > score[1 - side]) - (score[side] < score[1 - side])
        for slot in range(11):
            raw = data['stats'].get(f'{side}-{slot}', {})
            s = Counter({k: int(v) for k, v in raw.items() if isinstance(v, (int, float))})
            for k in ('goals', 'assists', 'shots', 'shotsOn', 'passes', 'passesOk', 'keyPasses', 'tackles', 'tackleFails',
                      'interceptions', 'fouls', 'saves', 'ownGoals'):
                s[k] += 0
            st = Counter(
                appearances=1, minutes=90, starts=1, goals=s['goals'], assists=s['assists'], shots=s['shots'],
                on_target=s['shotsOn'], passes=s['passes'], completed=s['passesOk'], key_passes=s['keyPasses'],
                tackles=s['tackles'] + s['tackleFails'], tackle_success=s['tackles'], interceptions=s['interceptions'],
                fouls=s['fouls'], saves=s['saves'], distance=int(raw.get('distance', 0)),
                clean_sheets=int(score[1 - side] == 0))
            st['rating_sum'] = rating(s, .35 * res, score[1 - side] == 0, roles[slot])
            players[side].append(_P(side, slot, attrs[side][slot], st))
    totals = []
    for side in (0, 1):
        t = data.get('teams', [{}, {}])[side]
        c = Counter(goals=score[side], shots=int(t.get('shots', 0)), on_target=int(t.get('shotsOn', 0)),
                    passes=int(t.get('passes', 0)), completed=int(t.get('passesOk', 0)), tackles=int(t.get('tackles', 0)),
                    fouls=int(t.get('fouls', 0)), corners=0, possession_seconds=int(t.get('poss', 0)))
        totals.append(c)
    return totals, players


def run(session, fixture, payload, attrs, formation, hero_slot):
    """화면에 2D 경기를 요청하고 결과를 기록 구조로 변환한다. 다시 재생돼도 같은 응답이면 같은 결과."""
    session.ask('match2d', fixture, payload)
    data = session.last_answer.get('data')
    if not isinstance(data, dict) or 'score' not in data or 'stats' not in data:
        raise ValueError('invalid match response')
    return convert(data, attrs, formation, hero_slot)
