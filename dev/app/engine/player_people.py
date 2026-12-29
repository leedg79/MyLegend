"""Real football players as people (V36).

- A player becomes a person 'PLY:<player id>' (group 'PLY', job 축구선수) only when the hero knows him.
- Teammates of the hero's team (same club and tier) are registered as '안면' (intimacy/trust 10-25).
  The relationship stays after a transfer ('전 동료').
- Players the hero does not know cannot be contacted directly. The hero can ask someone who knows the player
  (a teammate or another known player, or the hero's agent) for an introduction. Who knows whom:
    same current club · former club in common (transfers since 2018) · same first club (DB debut) ·
    same nationality and within 3 years of age (30 %, fixed per pair) · same agent ·
    an agent knows his own clients, and the clients of the agents in his network.
- Players and club people only appear on the relationship map from intimacy 80 (UI rule).
Read-only queries never change the save or any game RNG (all randomness is seeded from fixed strings).
"""
from roles import josa
from random import Random

PREFIX = 'PLY:'
TEAM_BONUS_BASE = 30        # 기존 소속팀 선수 · 국가대표 동료의 기본 친밀도 가산
TEAM_BONUS_TRANSFER = 10    # 이적해 온 팀 선수의 친밀도 가산
MANAGER_PREFIX = 'NTM:'     # 국가대표 감독 'NTM:<팀 id>'
TIER_NAME = ('youth', 'reserve', 'first')
TIER_KO = {'youth': '유소년', 'reserve': '리저브', 'first': '1군'}
COUNTRY = {'England': 'EN', 'Scotland': 'SC', 'Spain': 'ES', 'France': 'FR', 'Italy': 'IT', 'Germany': 'DE',
           'Netherlands': 'NL', 'Portugal': 'PT', 'Turkey': 'TR', 'Korea Republic': 'KR', 'Japan': 'JP', 'Brazil': 'BR'}
MBTI = [a + b + c + e for a in 'EI' for b in 'SN' for c in 'TF' for e in 'JP']
HOBBIES = ['게임', '음악', '영화', '골프', '독서', '요리', '여행', '패션', '카페', '낚시', '농구', '사진']
INTRO_HOURS = 1
INTRO_COOLDOWN = 4      # weeks before the same player can be asked for again
_meta = {}


def is_ply(ident):
    return isinstance(ident, str) and ident.startswith(PREFIX)


def pid_of(ident):
    return ident[len(PREFIX):]


def _db():
    import server
    from world_db import read_db
    return read_db(server.DB)


def meta(pids):
    """Static facts from the DB (name, nation, birth, club at start, first club, ovr)."""
    missing = [p for p in pids if p not in _meta]
    if missing:
        with _db() as db:
            for i in range(0, len(missing), 500):
                part = missing[i:i + 500]
                q = ','.join('?' * len(part))
                for pid, name, nation, birth, age, club, ovr, orig in db.execute(
                        f'select p.id,p.name,p.nation,p.birth_date,p.start_age,p.club_id,p.ovr,d.original_club '
                        f'from player p left join debut d on d.player_id=p.id where p.id in ({q})', part):
                    if not birth:
                        birth = f'{2018 - int(age or 20)}-01-01'
                    _meta[pid] = dict(name=name, nation=nation, birth=birth, club=club, ovr=ovr, first_club=orig)
    return {p: _meta.get(p) for p in pids}


def _world():
    import npc_market
    return npc_market._cache.get('world')


def current_club(pid):
    w = _world()
    p = w.players.get(pid) if w else None
    if p:
        return p.club, p.tier
    m = meta([pid])[pid] or {}
    return m.get('club'), None


def profile(ident):
    """Profile in the catalogue format (SocialState adds age)."""
    pid = pid_of(ident)
    m = meta([pid])[pid]
    if not m:
        raise KeyError(ident)
    r = Random(f'ply-person:{pid}')
    club, tier = current_club(pid)
    try:
        import career_market as cm
        club_name = cm.clubs().get(club, {}).get('name', '')
    except Exception:
        club_name = ''
    w = _world()
    value = w.players[pid].value if w and pid in w.players else 0
    country = COUNTRY.get(m['nation'], 'EN')
    vals = {k: r.randint(30, 85) for k in ('성취', '안정', '공감', '자율')}
    return dict(id=ident, name=m['name'], country=country, residence=country, nation=m['nation'], sex='M', birth=m['birth'],
                appearance='A', mbti=r.choice(MBTI), fame=int(max(5, min(95, 20 + (value / 1e6) ** .5 * 6))),
                wealth=int(value * .1), job='축구선수', future_job='축구선수', career_age=16, group='PLY',
                hobbies=r.sample(HOBBIES, 3), values=vals, skill=int(m['ovr'] or 50), photo_id=pid,
                club=club, club_name=club_name, tier=tier, player_id=pid)


def install():
    """Let SocialState.profile build 'PLY:' people on demand."""
    import social
    if getattr(social.SocialState.profile, '_v36', False):
        return
    orig = social.SocialState.profile

    def prof(self, ident):
        if is_ply(ident):
            p = profile(ident)
            p['age'] = social.age_on(p['birth'], self.date)
            return p
        if isinstance(ident, str) and ident.startswith(MANAGER_PREFIX):
            p = manager_profile(ident)
            p['age'] = social.age_on(p['birth'], self.date)
            return p
        return orig(self, ident)
    prof._v36 = True
    social.SocialState.profile = prof


# ---------------------------------------------------------------- registering teammates
def state(d):
    return d.setdefault('player_people', dict(club=None, tier=None, intro={}, incoming=[], log=[]))


def _hero_tier(d):
    return TIER_NAME[(d.get('career_market') or {}).get('tier', 0)]


def register_teammates(d, c):
    """Register the hero's teammates (same club and tier). Returns the number of new people."""
    import career_market as cm
    import relation_perf as rp
    st = state(d)
    s = c.social_state()
    club, tier = c.social_club_id, _hero_tier(d)
    hero = (d.get('profile') or {}).get('hero_id')
    rows = [r for r in cm.roster(club) if r[4] == tier and r[0] != hero and not str(r[0]).startswith('story-')]   # V37: story players are story people, not PLY contacts
    new = 0
    my_ovr = None
    try:
        import web_bridge
        my_ovr = web_bridge._ovr_float(c)
    except Exception:
        pass
    meta([r[0] for r in rows])
    # 처음부터 같은 팀이던 선수는 친밀도 +30, 이적해 온 뒤 새로 만난 팀 선수는 +10 (거기서부터 시작)
    bonus = TEAM_BONUS_TRANSFER if (st.get('club') and st['club'] != club) else TEAM_BONUS_BASE
    for row in rows:
        ident = PREFIX + row[0]
        r = s.relationships.get(ident)
        if r is not None:
            r['active'] = True
            r['club'] = club
            if r.get('status') == '전 동료':
                r['status'] = '안면' if r.get('intimacy', 0) < 40 else '친구'
            continue
        g = Random(f'teammate:{row[0]}:{club}')
        ovr = (_meta.get(row[0]) or {}).get('ovr') or 50
        age_gap = row[3] - s.age
        respect = 25 + ((my_ovr or ovr) - ovr) * 1.2 - age_gap * 1.5 + g.uniform(-6, 6)
        inti = round(g.uniform(10, 25) + bonus, 2)
        s.relationships[ident] = dict(origin='teammate', since=s.day, last=s.day, intimacy=inti,
                                      trust=round(g.uniform(10, 25), 2), respect=round(max(5, min(70, respect)), 2),
                                      affinity=20, conflict=0, status='친구' if inti >= 40 else '안면', active=True, club=club)
        rp.state(d)['init'][ident] = 1
        new += 1
    # players who left the hero's team stay as former teammates
    for ident, r in s.relationships.items():
        if is_ply(ident) and r.get('origin') == 'teammate' and r.get('status') == '안면':
            pc, _ = current_club(pid_of(ident))
            if pc != club:
                r['status'] = '전 동료'
    st['club'], st['tier'] = club, tier
    c.update_social(s)
    return new


def weekly(d, c, sessions, played):
    """Training together and playing together with the hero's current team (called once per simulated week).
    played: number of matches the hero played this week (the match line-ups are not recorded, so the whole team counts)."""
    import social_world as sw
    s = c.social_state()
    club = c.social_club_id
    tier = _hero_tier(d)
    for ident, r in s.relationships.items():
        if not is_ply(ident) or not r.get('active'):
            continue
        pc, pt = current_club(pid_of(ident))
        mate = pc == club and pt in (None, tier)
        if mate and sessions:
            sw.change(r, intimacy=.15)
            r['last'] = s.day
        if mate and played:
            sw.change(r, intimacy=.1 * played, trust=.05 * played)
        if r.get('status') == '안면' and r['intimacy'] >= 40:
            r['status'] = '친구'
    c.update_social(s)


# ---------------------------------------------------------------- who knows whom
def _clubs_of(d, pid):
    """Clubs the player belonged to since 2018 (start club + transfers)."""
    out = {(meta([pid])[pid] or {}).get('club')}
    for e in (d.get('npc_market') or {}).get('events', ()):
        if e['player'] == pid:
            out.add(e['source'])
            out.add(e['destination'])
    out.discard(None)
    return out


def _age(pid, day):
    from social import age_on
    m = meta([pid])[pid]
    return age_on(m['birth'], day) if m else None


def knows(d, a, b, day):
    """Does player a know player b? Returns the reason or None (deterministic)."""
    if a == b:
        return None
    ca, cb = current_club(a), current_club(b)
    if ca[0] and ca[0] == cb[0]:
        return '같은 팀'
    if _clubs_of(d, a) & _clubs_of(d, b):
        return '전 동료'
    ma, mb = meta([a, b]).values()
    if ma and mb and ma.get('first_club') and ma['first_club'] == mb.get('first_club'):
        return '같은 출신 구단'
    if ma and mb and ma['nation'] == mb['nation']:
        aa, ab = _age(a, day), _age(b, day)
        if aa is not None and ab is not None and abs(aa - ab) <= 3:
            x, y = sorted((a, b))
            if Random(f'compat:{x}:{y}').random() < .30:
                return '같은 나라 또래'
    import agents_world as aw
    ga, gb = aw.agent_of(d, a), aw.agent_of(d, b)
    if ga and gb and ga['id'] == gb['id']:
        return '같은 에이전트'
    return None


def connectors(d, c, target):
    """People the hero knows who can introduce him to player `target`, with success chance."""
    import agents_world as aw
    s = c.social_state()
    out = []
    for ident, r in s.relationships.items():
        if not is_ply(ident) or not r.get('active'):
            continue
        why = knows(d, pid_of(ident), target, s.date)
        if why:
            chance = max(.05, min(.9, .20 + r['intimacy'] / 200 + r['trust'] / 250))
            out.append(dict(id=ident, name=s.profile(ident)['name'], why=why, chance=round(chance, 2), kind='player'))
    ag = s.contracts.get('agent')
    if ag:
        a = aw.info(ag)
        ta = aw.agent_of(d, target)
        if a and ta:
            r = s.relationships.get(ag, {})
            bonus = (r.get('trust', 30) - 30) / 300
            if ta['id'] == ag:
                out.append(dict(id=ag, name=a['name'], why='내 에이전트의 고객', chance=round(min(.95, aw.INTRO[a['grade']] + .15 + bonus), 2), kind='agent'))
            elif ta['id'] in a['network']:
                out.append(dict(id=ag, name=a['name'], why=f'내 에이전트의 인맥({ta["name"]})의 고객',
                                chance=round(max(.05, min(.9, aw.INTRO[a['grade']] - .10 + bonus)), 2), kind='agent'))
    out.sort(key=lambda x: -x['chance'])
    return out


# ---------------------------------------------------------------- actions
def intro(d, c, target, via):
    """Ask `via` (a known player or my agent) to introduce player `target`."""
    from datetime import date
    import social_world as sw
    import relation_perf as rp
    st = state(d)
    s = c.social_state()
    ident = PREFIX + target
    if ident in s.relationships and s.relationships[ident].get('active'):
        raise ValueError('이미 아는 선수입니다')
    last = st['intro'].get(target)
    if last is not None and c.week - last < INTRO_COOLDOWN:
        raise ValueError(f'{INTRO_COOLDOWN - (c.week - last)}주 뒤에 다시 부탁할 수 있습니다')
    opt = next((x for x in connectors(d, c, target) if x['id'] == via), None)
    if not opt:
        raise ValueError('그 사람을 통해서는 소개받을 수 없습니다')
    if s.hours_used + INTRO_HOURS > 6:
        raise ValueError('이번 주는 여유 시간이 부족합니다.')
    s.hours_used += INTRO_HOURS
    st['intro'][target] = c.week
    ok = Random(f'intro:{c.growth_seed}:{c.week}:{target}:{via}').random() < opt['chance']
    name = (meta([target])[target] or {}).get('name', target)
    if ok:
        g = Random(f'intro-meet:{target}')
        s.relationships[ident] = dict(origin='intro', since=s.day, last=s.day, intimacy=round(g.uniform(8, 15), 2),
                                      trust=round(g.uniform(8, 15), 2), respect=round(g.uniform(15, 45), 2), affinity=20,
                                      conflict=0, status='지인', active=True, introduced_by=via)
        rp.state(d)['init'][ident] = 1
        text = f'{opt["name"]}의 소개로 {josa(name, "과/와")} 인사를 나눴습니다.'
    else:
        text = f'{josa(opt["name"], "이/가")} 연락해 봤지만 {name} 쪽에서 이번에는 답이 없었습니다.'
    if via in s.relationships and s.relationships[via].get('active'):
        sw.change(s.relationships[via], intimacy=.3 if ok else 0)
    st['log'].append(dict(week=c.week, target=target, via=via, ok=ok, text=text))
    del st['log'][:-30]
    c.update_social(s)
    if ok:
        try:
            w = sw.state(d)
            sw.record(w, s, ident, 'introduction', text)
            c.update_social(s)
        except Exception:
            pass
    return dict(ok=ok, text=text, target=ident)


def incoming_week(d, c):
    """Sometimes a player who is connected to the hero asks to meet (via a teammate or the agent)."""
    st = state(d)
    st['incoming'] = [x for x in st['incoming'] if x['expires'] >= c.week]
    if st['incoming']:
        return
    s = c.social_state()
    rng = Random(f'incoming:{c.growth_seed}:{c.week}')
    if rng.random() > .12 + s.fame / 400:
        return
    w = _world()
    if not w:
        return
    known = [pid_of(i) for i, r in s.relationships.items() if is_ply(i) and r.get('active') and r['intimacy'] >= 30]
    if not known:
        return
    via = rng.choice(sorted(known))
    club = current_club(via)[0]
    pool = sorted(p for p in w.rosters.get(club, ()) if PREFIX + p not in s.relationships)
    if not pool:
        return
    target = rng.choice(pool)
    st['incoming'].append(dict(target=target, via=PREFIX + via, week=c.week, expires=c.week + 1))


def respond_incoming(d, c, target, accept):
    import relation_perf as rp
    import social_world as sw
    st = state(d)
    item = next((x for x in st['incoming'] if x['target'] == target), None)
    if not item:
        raise ValueError('만료된 연락입니다')
    st['incoming'].remove(item)
    if not accept:
        return dict(ok=False, text='이번에는 정중히 거절했습니다.')
    s = c.social_state()
    if s.hours_used + INTRO_HOURS > 6:
        raise ValueError('이번 주는 여유 시간이 부족합니다.')
    s.hours_used += INTRO_HOURS
    ident = PREFIX + target
    g = Random(f'intro-meet:{target}')
    s.relationships[ident] = dict(origin='incoming', since=s.day, last=s.day, intimacy=round(g.uniform(10, 18), 2),
                                  trust=round(g.uniform(8, 15), 2), respect=round(g.uniform(15, 45), 2), affinity=20,
                                  conflict=0, status='지인', active=True, introduced_by=item['via'])
    rp.state(d)['init'][ident] = 1
    c.update_social(s)
    name = (meta([target])[target] or {}).get('name', target)
    text = f'{s.profile(item["via"])["name"]}의 자리에서 {josa(name, "과/와")} 처음 인사를 나눴습니다.'
    st['log'].append(dict(week=c.week, target=target, via=item['via'], ok=True, text=text))
    del st['log'][:-30]
    try:
        sw.record(sw.state(d), s, ident, 'introduction', text)
        c.update_social(s)
    except Exception:
        pass
    return dict(ok=True, text=text, target=ident)


# ---------------------------------------------------------------- views
def sheet(d, c, target):
    """What the player screen shows about the hero's relationship with `target`."""
    import agents_world as aw
    s = c.social_state()
    ident = PREFIX + target
    r = s.relationships.get(ident)
    a = aw.agent_of(d, target)
    agent = aw.public_agent(d, c, a['id']) if a else None
    if r and r.get('active'):
        return dict(id=ident, known=True, status=r.get('status'), intimacy=round(r['intimacy'], 1), trust=round(r['trust'], 1),
                    respect=round(r.get('respect', 0), 1), agent=agent)
    last = state(d)['intro'].get(target)
    wait = max(0, INTRO_COOLDOWN - (c.week - last)) if last is not None else 0
    return dict(id=ident, known=False, agent=agent, connectors=connectors(d, c, target), wait=wait)


def public(d, c):
    st = state(d)
    s = c.social_state()
    inc = []
    for x in st['incoming']:
        m = meta([x['target']])[x['target']] or {}
        try:
            via = s.profile(x['via'])['name']
        except KeyError:
            via = ''
        inc.append(dict(target=x['target'], name=m.get('name'), via=x['via'], via_name=via, expires=x['expires']))
    return dict(incoming=inc, last=st['log'][-1] if st['log'] else None)


# ---------------------------------------------------------------- national team (대표팀 동료 · 감독)
def manager_profile(ident):
    """국가대표 감독: 팀 id 에서 항상 같은 사람이 만들어진다."""
    import national_team as nt
    from national_calendar import country_name
    tid = ident[len(MANAGER_PREFIX):]
    m = nt.manager(tid)
    r = Random(f'ntm:{tid}')
    code = COUNTRY.get(nt.nation(country_name(tid).removesuffix(' U23')), 'EN')
    return dict(id=ident, name=m['name'], country=code, residence=code, nation=country_name(tid), sex='M', birth=f'{2018 - r.randint(45, 66)}-07-01',
                appearance=r.choice('BCCCD'), mbti=r.choice(['ESTJ', 'ENTJ', 'ISTJ', 'ENFJ', 'INTJ', 'ISFJ']), fame=r.randint(35, 80),
                wealth=r.randint(500000, 5000000), job='감독', future_job='감독', career_age=18, group='CLUB', hobbies=['축구', '독서'],
                values={'성취': r.randint(55, 90)}, skill=r.randint(65, 92), photo_id='generated_common', club=tid, club_name=country_name(tid))


def register_national(d, c, tid, pool):
    """대표팀에 소집되면 대표팀 선수들을 알게 된다: 기본 친밀도 +30 (이미 아는 선수는 그대로), 감독도 만난다. 새로 만난 사람 수를 돌려준다."""
    import relation_perf as rp
    s = c.social_state()
    hero = (d.get('profile') or {}).get('hero_id')
    new = 0
    ids = [p['id'] for p in pool if p['id'] != hero]
    meta(ids)
    for pid in ids:
        ident = PREFIX + pid
        r = s.relationships.get(ident)
        if r is not None:
            r['active'] = True
            continue
        g = Random(f'national:{pid}:{tid}')
        inti = round(g.uniform(10, 25) + TEAM_BONUS_BASE, 2)
        s.relationships[ident] = dict(origin='national', since=s.day, last=s.day, intimacy=inti, trust=round(g.uniform(10, 25), 2),
                                      respect=round(g.uniform(20, 40), 2), affinity=20, conflict=0, status='친구' if inti >= 40 else '안면', active=True, club=tid)
        rp.state(d)['init'][ident] = 1
        new += 1
    new += _meet_manager(s, tid)
    c.update_social(s)
    return new


def _meet_manager(s, tid):
    mid = MANAGER_PREFIX + tid
    if mid in s.relationships:
        s.relationships[mid]['active'] = True
        return 0
    s.club_people[mid] = manager_profile(mid)
    s.register(mid, 'basic')
    return 1


def register_manager(d, c, tid):
    """대표팀 감독만 연락처에 추가한다(다른 나라 대표팀 포함)."""
    s = c.social_state()
    n = _meet_manager(s, tid)
    c.update_social(s)
    return n
