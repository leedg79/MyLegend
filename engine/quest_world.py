"""Situational quests (V36 stage 1): templates in quest_data.py, rules here.

- At most one new quest a week, at most 3 open at once; each template has its own cooldown.
- Quests start from the hero's situation (a friend while the hero has money, a negative article after a bad
  run or when he is known, a withdrawn offer during a transfer window when he has an agent).
- The hidden facts are drawn once when the quest starts and never change (saved in the quest).
- Actions are short talks this week (1 hour of free time, some cost money) with someone the hero already knows.
  If nobody fits, the action shows a hint on how to find such a person instead of failing silently.
- A choice ends the quest; its result depends on the hidden facts and on what the hero found out.
- Results reuse the existing systems: relationships (social_world.change), cash/stress/happiness (economy),
  recognition/fans (career_market), SP (social_world.reward), transfer offers (career_market.make_offer),
  market probe (people_world).
Read-only views never change the save or the RNG.
"""
from random import Random

import quest_data as QD

MAX_OPEN = 3
HOURS_LIMIT_MSG = '이번 주는 여유 시간이 부족합니다.'


def state(d):
    return d.setdefault('quest_world', dict(serial=0, quests=[], last={}, payouts=[]))


def _rng(c, *parts):
    return Random(':'.join(['quest', str(c.growth_seed)] + [str(p) for p in parts]))


def _open(st):
    return [q for q in st['quests'] if q['status'] in ('offered', 'active')]


# ---------------------------------------------------------------- people selectors
FIN_WORDS = ('세무', '투자', '금융', '회계', '자산')
LAW_WORDS = ('법률', '계약', '국제법')


def _active(s, ident):
    r = s.relationships.get(ident)
    return r if r and r.get('active') else None


def _best(s, idents, key='trust'):
    cands = [(s.relationships[i].get(key, 0), i) for i in idents if _active(s, i)]
    return max(cands)[1] if cands else None


def _staff(s, role):
    from economy import state as es
    return (es(s).staff.get(role) or {}).get('id')


def who(d, c, s, q, sel):
    """Person for a selector, or None."""
    import player_people as pp
    if sel == 'giver':
        return q['giver'] if _active(s, q['giver']) else None
    if sel == 'agent':
        a = s.contracts.get('agent')
        return a if a and _active(s, a) else None
    groups = {i: (s.profile(i).get('group'), s.profile(i).get('job') or '') for i, r in s.relationships.items() if r.get('active')}
    if sel == 'finance':
        hired = _staff(s, 'legal')
        if hired and _active(s, hired) and any(w in groups.get(hired, ('', ''))[1] for w in FIN_WORDS):
            return hired
        return _best(s, [i for i, (g, j) in groups.items() if g == 'LAW' and any(w in j for w in FIN_WORDS)])
    if sel == 'legal':
        hired = _staff(s, 'legal')
        if hired and _active(s, hired):
            return hired
        return _best(s, [i for i, (g, j) in groups.items() if g == 'LAW' and any(w in j for w in LAW_WORDS)])
    if sel == 'biz':
        return _best(s, [i for i, (g, j) in groups.items() if g == 'BIZ'])
    if sel == 'media':
        return _best(s, [i for i, (g, j) in groups.items() if g == 'MED'])
    if sel == 'club':
        here = [i for i in groups if i.startswith(f'CLUB:{c.social_club_id}:')]
        mates = [i for i, (g, j) in groups.items() if g == 'PLY' and s.relationships[i]['intimacy'] >= 30
                 and s.profile(i).get('club') == c.social_club_id]
        return _best(s, here + mates)
    if sel == 'coach':
        return _best(s, [i for i in groups if i.startswith(f'CLUB:{c.social_club_id}:')], key='intimacy')
    if sel == 'insider':
        club = q['facts'].get('club')
        out = []
        for i, (g, j) in groups.items():
            if g == 'PLY' and club in pp._clubs_of(d, pp.pid_of(i)) | {s.profile(i).get('club')}:
                out.append(i)
        return _best(s, out, key='intimacy')
    return None


def _name(s, ident):
    try:
        return s.profile(ident)['name']
    except KeyError:
        return ident


# ---------------------------------------------------------------- starting quests
def _friend(s):
    cands = []
    for i, r in s.relationships.items():
        if not r.get('active') or r.get('intimacy', 0) < 40:
            continue
        p = s.profile(i)
        if (p.get('age') or 0) >= 18 and p.get('group') in ('FRD', 'CIV', 'BIZ') and p.get('residence') == (s.location or s.country) and not any(w in (p.get('job') or '') for w in ('학생', '유소년', '축구 선수', '축구선수')):
            cands.append(i)
    return sorted(cands, key=lambda i: -s.relationships[i]['intimacy'])


def _trigger_D(d, c, s, rng):
    friends = _friend(s)
    if s.age < 18 or not friends or s.cash < 800:
        return None
    giver = friends[0] if rng.random() < .6 else rng.choice(friends)
    amount = int(max(200, min(60000, s.cash * rng.uniform(.2, .4))) // 100 * 100)
    quality = rng.choices(['sound', 'risky', 'scam'], [.45, .38, .17])[0]
    return dict(giver=giver, facts=dict(amount=amount, quality=quality, **QD.D_TEXT[quality]))


def _trigger_E(d, c, s, rng):
    import career_market as cm
    m = cm.market_state(d, c)
    apps = sum(1 for x in (c.history or []) if (x.get('stats') or {}).get('appearances'))
    known = s.fame >= 8 or m.get('recognition', 0) >= 5 or m.get('tier', 0) >= 1 or apps >= 6   # youth: local press after a few games
    bad = [x for x in (c.history or [])[-3:] if (x.get('stats') or {}).get('appearances')]
    slump = bool(bad) and sum((x['stats'].get('rating_sum', 0) / max(1, x['stats'].get('appearances', 1))) for x in bad) / len(bad) < 6.4
    if not known or (not slump and rng.random() > .7):
        return None
    src = rng.choices(['misquote', 'insider', 'rival'], [.4, .3, .3])[0]
    headline = QD.TEMPLATES['E']['headlines'][src].format(name=c.name)
    insider = None
    staff = [i for i in s.relationships if i.startswith(f'CLUB:{c.social_club_id}:')]
    if src == 'insider' and staff:
        insider = rng.choice(sorted(staff))
    giver = 'MEDIA'
    return dict(giver=giver, facts=dict(source_kind=src, headline=headline, insider=insider, **QD.E_TEXT[src]))


def _trigger_A(d, c, s, rng):
    import career_market as cm
    from roster_management import market_open
    agent = s.contracts.get('agent')
    if not agent or not _active(s, agent) or c.age < 18 or not market_open(s.date):
        return None
    m = cm.market_state(d, c)
    if m.get('tier', 0) < 1:
        return None
    clubs = cm.clubs()
    mine = clubs[c.social_club_id]
    league = mine['league'][:3]
    pool = sorted(k for k, x in clubs.items() if x['league'][:3] != league and x['rep'] >= mine['rep'] - 5 and k != c.social_club_id)
    if not pool:
        return None
    club = rng.choice(pool)
    cause = rng.choices(['evaluation', 'finance', 'rival', 'tactics'], [.3, .25, .25, .2])[0]
    return dict(giver=agent, facts=dict(club=club, club_name=clubs[club]['name'], cause_kind=cause,
                                        cause=QD.TEMPLATES['A']['causes'][cause], internal=QD.A_TEXT['internal'],
                                        cause_rough=QD.A_TEXT['rough'][cause], coach_view=QD.A_TEXT['coach'][cause]))


TRIGGERS = dict(D=(_trigger_D, .25), E=(_trigger_E, .20), A=(_trigger_A, .45))


def weekly(d, c):
    """Expire old quests, pay delayed results, maybe start one new quest."""
    st = state(d)
    s = c.social_state()
    for q in _open(st):
        if c.week > q['deadline']:
            _expire(d, c, s, q)
    _payouts(d, c, s)
    c.update_social(s)
    if len(_open(st)) >= MAX_OPEN:
        return None
    rng = _rng(c, c.week, 'start')
    for tpl in sorted(TRIGGERS, key=lambda k: rng.random()):
        fn, p = TRIGGERS[tpl]
        last = st['last'].get(tpl)
        if last is not None and c.week - last < QD.TEMPLATES[tpl]['cooldown']:
            continue
        if any(q['tpl'] == tpl for q in _open(st)):
            continue
        r2 = _rng(c, c.week, tpl)
        if r2.random() > p:
            continue
        got = fn(d, c, s, r2)
        if not got:
            continue
        return start(d, c, tpl, **got)
    return None


def start(d, c, tpl, giver, facts):
    st = state(d)
    s = c.social_state()
    t = QD.TEMPLATES[tpl]
    st['serial'] += 1
    q = dict(id=f'q{st["serial"]}', tpl=tpl, title=t['title'], giver=giver, week=c.week, deadline=c.week + t['weeks'],
             status='offered' if t['offered'] else 'active', facts=facts, clues=[], done=[], tries={}, log=[], result=None)
    q['log'].append(dict(week=c.week, text=_intro(s, q)))
    st['quests'].append(q)
    st['last'][tpl] = c.week
    protected = {p['quest'] for p in st['payouts']} | {x['id'] for x in _open(st)}
    st['quests'] = [x for i, x in enumerate(st['quests']) if i >= len(st['quests']) - 40 or x['id'] in protected]
    if tpl == 'E':
        _news_hit(d, c, s, q)
    return q


def _intro(s, q):
    t = QD.TEMPLATES[q['tpl']]
    f = q['facts']
    from roles import josa
    g = _name(s, q['giver']) if q['giver'] != 'MEDIA' else '언론'
    return t['intro'].format(giver=g, giver_ga=josa(g, '이/가'), amount=f'{f.get("amount", 0):,}',
                             headline=f.get('headline', ''), club=f.get('club_name', ''))


def _news_hit(d, c, s, q):
    """The article itself: a little stress and recognition loss right away."""
    import career_market as cm
    from economy import state as es, save as esave
    e = es(s)
    e.stress = min(100, e.stress + 5)
    esave(s, e)
    m = cm.market_state(d, c)
    m['recognition'] = round(max(0, m.get('recognition', 0) - .5), 2)
    c.update_social(s)


# ---------------------------------------------------------------- player actions
def _get(st, qid):
    q = next((x for x in st['quests'] if x['id'] == qid), None)
    if not q:
        raise ValueError('없는 사건입니다')
    return q


def accept(d, c, qid, yes):
    import social_world as sw
    st = state(d)
    q = _get(st, qid)
    if q['status'] != 'offered' or c.week > q['deadline']:
        raise ValueError('이미 처리한 제안입니다')
    s = c.social_state()
    if yes:
        q['status'] = 'active'
        if q['tpl'] == 'D':
            q['deadline'] = max(q['deadline'], c.week + 1)
        q['log'].append(dict(week=c.week, text='이야기를 더 들어 보기로 했다.'))
    else:
        q['status'] = 'declined'
        r = _active(s, q['giver'])
        if r:
            sw.change(r, intimacy=-1)
        q['log'].append(dict(week=c.week, text='바로 거절했다.'))
        q['result'] = dict(choice='decline', text='제안을 바로 거절했다. 친구가 조금 서운해한다.')
    c.update_social(s)
    return q


def _action_def(q, aid):
    a = next((x for x in QD.TEMPLATES[q['tpl']]['actions'] if x['id'] == aid), None)
    if not a:
        raise ValueError('없는 행동입니다')
    return a


def act(d, c, qid, aid):
    import social_world as sw
    st = state(d)
    q = _get(st, qid)
    if q['status'] != 'active' or c.week > q['deadline']:
        raise ValueError('진행 중인 사건이 아닙니다')
    a = _action_def(q, aid)
    if aid in q['done'] and not a.get('retry'):
        raise ValueError('이미 한 행동입니다')
    if a.get('retry') and q['tries'].get(aid) == c.week:
        raise ValueError('이번 주에는 이미 부탁했습니다. 다음 주에 다시 물어볼 수 있습니다')
    s = c.social_state()
    person = who(d, c, s, q, a['who'])
    if not person:
        raise ValueError(_hint(q, a))
    hours, cost = a.get('hours', 1), a.get('cost', 0)
    if s.hours_used + hours > 6:
        raise ValueError(HOURS_LIMIT_MSG)
    if s.cash < cost:
        raise ValueError('비용이 부족합니다')
    s.hours_used += hours
    if cost:
        s.cash -= cost
        s.ledger.append(dict(day=s.day, kind='quest_cost', amount=-cost))
    r = s.relationships[person]
    rng = _rng(c, q['id'], aid, c.week)
    gained, text = _resolve(d, c, s, q, a, person, r, rng)
    q['tries'][aid] = c.week
    if gained:
        if aid not in q['done']:
            q['done'].append(aid)
        for k in gained:
            if k not in q['clues']:
                q['clues'].append(k)
        sw.change(r, intimacy=.3, trust=.2)
    q['log'].append(dict(week=c.week, text=f'{_name(s, person)}: {text}', person=person))
    try:
        sw.record(sw.state(d), s, person, 'quest', f'[{q["title"]}] {text}')
    except Exception:
        pass
    c.update_social(s)
    return q


def _hint(q, a):
    return (a.get('hint') or '이 일을 맡길 사람이 없습니다.').format(club=q['facts'].get('club_name', ''))


def _resolve(d, c, s, q, a, person, r, rng):
    """Does the person help, and what do they say? Returns (clue keys, text)."""
    f = q['facts']
    tpl, aid = q['tpl'], a['id']
    clue = a['clue']
    trust, inti = r.get('trust', 0), r.get('intimacy', 0)
    # people need some trust to share sensitive things
    need = {'reporter': 30, 'club': 25, 'insider': 20, 'coach': 30}.get(aid, 0)
    if tpl == 'A' and aid == 'insider':
        if inti < 20 and trust < 20:
            return [], '그 얘기는 좀… 우리가 더 친해지면 말해 줄게.'
    elif need and trust < need and inti < need + 10:
        return [], '그건 말하기 곤란하네요. 조금 더 가까워지면 이야기해 드릴게요.'
    if tpl == 'A' and aid == 'network':
        import agents_world as aw
        g = aw.grade_of(d, person) or 'C'
        if rng.random() > aw.INTRO[g]:
            return [], '아직 아는 사람들한테서 소식이 없습니다. 다음 주에 다시 물어보죠.'
    text = QD.CLUE_TEXT[tpl][clue].format(**{clue: f.get(clue, '')})
    gained = [clue]
    if tpl == 'E' and clue == 'source' and f['source_kind'] == 'insider' and f.get('insider'):
        gained.append('source_known')
        text += f' (누군지 짐작 가는 사람: {_name(s, f["insider"])})'
    if tpl == 'E' and clue == 'source' and f['source_kind'] == 'misquote':
        gained.append('source_known')
    return gained, text


# ---------------------------------------------------------------- choices and results
def options(q):
    out = []
    for ch in QD.TEMPLATES[q['tpl']]['choices']:
        ok = not ch['needs'] or any(k in q['clues'] for k in ch['needs'])
        out.append(dict(id=ch['id'], label=ch['label'], available=ok, needs=ch['needs']))
    return out


def choose(d, c, qid, cid):
    st = state(d)
    q = _get(st, qid)
    if q['status'] != 'active' or c.week > q['deadline']:
        raise ValueError('진행 중인 사건이 아닙니다')
    opt = next((x for x in options(q) if x['id'] == cid), None)
    if not opt:
        raise ValueError('없는 선택입니다')
    if not opt['available']:
        raise ValueError('아직 그 방법을 쓸 근거가 없습니다')
    s = c.social_state()
    fn = {'D': _end_D, 'E': _end_E, 'A': _end_A}[q['tpl']]
    text, effects = fn(d, c, s, q, cid)
    q['status'] = 'waiting' if q['tpl'] == 'D' and cid != 'decline' else 'done'
    q['result'] = dict(choice=cid, label=opt['label'], text=text, effects=effects, week=c.week)
    q['log'].append(dict(week=c.week, text=f'선택: {opt["label"]} — {text}'))
    c.update_social(s)
    return q


def _rel(s, ident, **kw):
    import social_world as sw
    r = _active(s, ident) if ident else None
    if r:
        sw.change(r, **kw)
        return {ident: kw}
    return {}


def _life(s, stress=0, happy=0):
    from economy import state as es, save as esave
    e = es(s)
    e.stress = max(0, min(100, e.stress + stress))
    e.happiness = max(0, min(100, e.happiness + happy))
    esave(s, e)


def _sp(d, n):
    import social_world as sw
    if n:
        sw.reward(d, dict(reward=n, skill=None, title='사건 해결'))


def _end_D(d, c, s, q, cid):
    f = q['facts']
    amount, quality = f['amount'], f['quality']
    known = len(q['clues'])
    eff = {}
    if cid == 'decline':
        eff.update(_rel(s, q['giver'], intimacy=-1.5 if quality == 'sound' else -.5))
        if quality == 'scam':
            _life(s, stress=-2)
            _sp(d, 3 if known >= 2 else 1)
            return '거절했다. 나중에 들어 보니 그 사업은 처음부터 문제가 많았다.', eff
        return '거절했다. 친구는 아쉬워했지만 이해한다고 했다.', eff
    stake = amount if cid == 'invest' else amount // 2
    if s.cash < stake:
        raise ValueError('투자할 현금이 부족합니다')
    s.cash -= stake
    s.ledger.append(dict(day=s.day, kind='quest_invest', amount=-stake))
    eff.update(_rel(s, q['giver'], intimacy=2, trust=2))
    rng = _rng(c, q['id'], 'outcome')
    if quality == 'sound':
        mult = rng.uniform(1.3, 1.6)
    elif quality == 'risky':
        mult = rng.uniform(1.1, 1.4) if rng.random() < .45 else rng.uniform(.3, .6)
    else:
        mult = 0.0
    if cid == 'conditional':
        mult = max(mult, .7)          # the protection clause limits the loss
    st = state(d)
    st['payouts'].append(dict(quest=q['id'], week=c.week + 8, amount=round(stake * mult), stake=stake, giver=q['giver'], quality=quality))
    _sp(d, 2 if known >= 3 else 1)
    return f'€{stake:,}를 투자했다. 8주 뒤에 결과가 나온다.', eff


def _payouts(d, c, s):
    st = state(d)
    keep = []
    for p in st['payouts']:
        if p['week'] > c.week:
            keep.append(p)
            continue
        s.cash += p['amount']
        if p['amount']:
            s.ledger.append(dict(day=s.day, kind='quest_return', amount=p['amount']))
        q = next((x for x in st['quests'] if x['id'] == p['quest']), None)
        gain = p['amount'] - p['stake']
        if q:
            q['log'].append(dict(week=c.week, text=f'투자 결과: €{p["amount"]:,} 회수 ({"+" if gain >= 0 else ""}{gain:,})'))
            q['status'] = 'done'
            q['result'].update(payout=p['amount'], gain=gain, settled_week=c.week, text=f'투자금 €{p["stake"]:,} · 회수 €{p["amount"]:,} · 순손익 {gain:+,}유로')
        if gain < 0:
            _rel(s, p['giver'], trust=-3 if p['quality'] == 'scam' else -1)
            _life(s, stress=4 if p['quality'] == 'scam' else 2)
        else:
            _rel(s, p['giver'], intimacy=1, trust=1)
            _life(s, happy=3)
    st['payouts'] = keep


E_TABLE = {  # choice -> source -> (recognition, fans %, stress, reporter trust, club trust)
    'statement': {'misquote': (1.0, 1, -3, 0, 0), 'insider': (.3, 0, -1, 0, -2), 'rival': (.4, 0, -2, 0, 0)},
    'interview': {'misquote': (1.5, 2, -3, 2, 0), 'insider': (.5, 1, -2, 1, -3), 'rival': (2.0, 3, -4, 2, 0)},
    'direct': {'misquote': (.5, 0, -2, 1, 0), 'insider': (.8, 1, -5, 0, 4), 'rival': (0, 0, -1, 0, 0)},
    'correction': {'misquote': (2.0, 2, -5, -1, 0), 'insider': (-.5, -1, 0, -2, -2), 'rival': (-.3, 0, 1, -2, 0)},
    'ignore': {'misquote': (-.5, -1, 2, 0, 0), 'insider': (-1.0, -1, 3, 0, -1), 'rival': (-.3, 0, 1, 0, 0)},
}
E_TEXT_END = {
    'statement': '해명문이 나갔다. 반응은 엇갈렸지만 오해는 조금 풀렸다.',
    'interview': '직접 이야기하자 팬들의 반응이 달라졌다.',
    'direct': '당사자와 마주 앉아 이야기를 나눴다.',
    'correction': '정정보도를 요청했다.',
    'ignore': '아무 대응도 하지 않았다. 기사는 시간이 지나며 잊혀 간다.',
}


def _end_E(d, c, s, q, cid):
    import career_market as cm
    f = q['facts']
    src = f['source_kind']
    rec, fans, stress, rep_t, club_t = E_TABLE[cid][src]
    m = cm.market_state(d, c)
    m['recognition'] = round(max(0, m.get('recognition', 0) + rec), 2)
    m['fan_count'] = max(0, int(m.get('fan_count', 0) * (1 + fans / 100)))
    _life(s, stress=stress)
    eff = dict(recognition=rec, fans_pct=fans, stress=stress)
    reporter = next((x['person'] for x in q['log'] if x.get('person') in s.relationships and s.profile(x['person']).get('group') == 'MED'), None)
    if rep_t and reporter:
        eff.update(_rel(s, reporter, trust=rep_t))
    if club_t:
        target = f.get('insider') or next((x['person'] for x in q['log'] if x.get('person', '').startswith('CLUB:')), None)
        if target:
            eff.update(_rel(s, target, trust=club_t, conflict=-2 if club_t > 0 else 2))
    good = rec >= 1
    _sp(d, 3 if good else 1)
    tail = {'misquote': ' 원문이 공개되자 기사가 슬그머니 수정됐다.', 'insider': ' 구단 안의 서운함이 오해에서 시작됐다는 걸 알게 됐다.',
            'rival': ' 기사 뒤에 경쟁 선수 쪽 사정이 있었다는 이야기가 돌았다.'}[src] if good else ''
    return E_TEXT_END[cid] + tail, eff


def _end_A(d, c, s, q, cid):
    import career_market as cm
    import people_world as pw
    f = q['facts']
    cause = f['cause_kind']
    eff = {}
    agent = s.contracts.get('agent')
    if cid == 'drop':
        return '이번 건은 접었다. 지금 팀에 집중하기로 했다.', eff
    if cid == 'other':
        pw.state(d)['probe_until'] = max(pw.state(d).get('probe_until') or 0, c.week + pw.PROBE_WEEKS)
        eff.update(_rel(s, agent, trust=1))
        return f'에이전트가 다른 구단들에 의사를 타진하기 시작했다. 앞으로 {pw.PROBE_WEEKS}주 동안 제안이 들어올 가능성이 높아진다.', eff
    fits = (cid == 'clear' and cause in ('evaluation', 'rival')) or (cid == 'terms' and cause in ('finance', 'tactics'))
    rng = _rng(c, q['id'], 'reopen')
    if fits and rng.random() < (.75 if 'cause' in q['clues'] else .5):
        offer = cm.make_offer(d, c, f['club'])
        if offer:
            m = cm.market_state(d, c)
            m['offers'][f['club']] = offer
            m['events'].append(dict(week=c.week, text=f'{f["club_name"]} 이적 제안 재개'))
            eff.update(_rel(s, agent, trust=2, respect=1))
            _sp(d, 3)
            from roles import josa
            return f'{josa(f["club_name"], "이/가")} 다시 제안을 보냈다. 축구 › 이적에서 확인할 수 있다.', eff
    eff.update(_rel(s, agent, trust=.5))
    _sp(d, 1)
    return f'{f["club_name"]}의 마음을 돌리지는 못했다. 그래도 이유를 알게 된 건 도움이 됐다.', eff


def _expire(d, c, s, q):
    if q['status'] == 'offered':
        q['status'] = 'declined'
        q['result'] = dict(choice='expired', text='답을 미루다 제안이 흐지부지됐다.')
        _rel(s, q['giver'], intimacy=-.5)
        return
    if q['tpl'] == 'E':
        text, eff = _end_E(d, c, s, q, 'ignore')
        q['status'] = 'done'
        q['result'] = dict(choice='ignore', label='무대응(기한 경과)', text=text, effects=eff, week=c.week)
        return
    q['status'] = 'failed'
    q['result'] = dict(choice='expired', text='기한 안에 결정을 내리지 못했다.')
    _rel(s, q['giver'], trust=-1)


# ---------------------------------------------------------------- view
def public(d, c):
    st = state(d)
    s = c.social_state()
    out = []
    pending = {p['quest']: p for p in st['payouts']}
    for q in reversed(st['quests']):
        t = QD.TEMPLATES[q['tpl']]
        result = q['result']
        if result and 'payout' in result and 'settled_week' not in result:
            settlement = next((x['text'] for x in reversed(q['log']) if x['text'].startswith('투자 결과:')), None)
            if settlement:
                result = dict(result, text=settlement)
        item = dict(id=q['id'], tpl=q['tpl'], title=q['title'], kind=t['kind'], status='waiting' if q['id'] in pending else q['status'], payout_week=pending.get(q['id'], {}).get('week'),
                    giver=q['giver'] if q['giver'] != 'MEDIA' else None, giver_name=_name(s, q['giver']) if q['giver'] != 'MEDIA' else '언론',
                    week=q['week'], deadline=q['deadline'], weeks_left=q['deadline'] - c.week,
                    log=q['log'][-12:], result=result,
                    clues=[QD.CLUE_TEXT[q['tpl']][k].format(**{k: q['facts'].get(k, '')}) for k in q['clues'] if k in QD.CLUE_TEXT[q['tpl']]])
        if q['status'] == 'active':
            acts = []
            for a in t['actions']:
                if a['id'] in q['done'] and not a.get('retry'):
                    continue
                person = who(d, c, s, q, a['who'])
                tried = a.get('retry') and q['tries'].get(a['id']) == c.week
                acts.append(dict(id=a['id'], label=a['label'].format(club=q['facts'].get('club_name', '')), hours=a.get('hours', 1),
                                 cost=a.get('cost', 0), person=person, person_name=_name(s, person) if person else None,
                                 available=bool(person) and not tried, hint=None if person else _hint(q, a),
                                 note='이번 주에는 이미 부탁했습니다' if tried else None))
            item['actions'] = acts
            item['choices'] = options(q)
        out.append(item)
    pend = [p for p in st['payouts']]
    return dict(quests=out, open=len(_open(st)), due=[q['id'] for q in _open(st) if q['deadline'] == c.week],
                payouts=[dict(quest=p['quest'], week=p['week']) for p in pend])
