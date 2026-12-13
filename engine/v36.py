"""V36 hooks used by web_bridge: agents, free time, real-player relationships.

Kept in one module so web_bridge only calls a few entry points:
  before_action(d, c, path, body)  - validation (blocked actions, agent eligibility)
  after_week(d)                    - season re-rank of agents, rest effect, next week's free time
  view(d, c, v)                    - extra view data (ui_v4.agent, time, ...)
"""
import agents_world as aw
import people_world
import player_people as pp
import quest_world as qw
from economy import state as economy_state

AGENT_FEE = 10          # % of salary (economy.agent_rate default .10)


# ---------------------------------------------------------------- agents
def _my_agent(d, c, s):
    ident = s.contracts.get('agent')
    if not ident:
        return None
    try:
        p = s.profile(ident)
    except KeyError:
        return None
    r = s.relationships.get(ident, {})
    a = aw.info(ident) or {}
    e = economy_state(s)
    pw = people_world.state(d)
    menu = people_world.public(d, c)['menus'].get(ident, [])
    probe = pw.get('probe_until')
    return dict(id=ident, name=p['name'], age=p.get('age'), sex=p.get('sex'), nation=aw.NATION_KO.get(aw.CODE_NATION.get(p.get('country')), p.get('country')),
                agency=a.get('agency'), specialty=p.get('job'), grade=aw.grade_of(d, ident),
                intimacy=round(r.get('intimacy', 0), 1), trust=round(r.get('trust', 0), 1), respect=round(r.get('respect', 0), 1),
                fee=round((getattr(e, 'agent_rate', .1) or .1) * 100), clients=len(aw.clients(d, ident)), network=len(a.get('network') or []),
                probe_weeks=max(0, probe - c.week + 1) if probe is not None and probe >= c.week else 0,
                work=[dict(kind=x['kind'], label=x['label'], wait=x['wait']) for x in menu if x['kind'] != 'agent_sign'])


def _candidates(d, c, s):
    band = aw.hero_band(d, c)
    offers = set(s.offers.get('agent_offer', []))
    out = []
    for ident, r in s.relationships.items():
        if not ident.startswith('AGT') or not r.get('active'):
            continue
        p = s.profile(ident)
        g = aw.grade_of(d, ident)
        out.append(dict(id=ident, name=p['name'], grade=g, specialty=p.get('job'), offer=ident in offers,
                        eligible=aw.GRADES.index(g) >= aw.GRADES.index(band), intimacy=round(r.get('intimacy', 0), 1)))
    for ident in offers:
        if ident not in s.relationships:
            p = s.profile(ident)
            g = aw.grade_of(d, ident)
            out.append(dict(id=ident, name=p['name'], grade=g, specialty=p.get('job'), offer=True,
                            eligible=aw.GRADES.index(g) >= aw.GRADES.index(band), intimacy=0))
    out.sort(key=lambda x: (not x['offer'], aw.GRADES.index(x['grade'])))
    return band, out


def check_agent(d, c, ident):
    if not aw.can_sign(d, c, ident):
        g = aw.grade_of(d, ident)
        raise ValueError(f'{g}급 에이전트는 아직 계약할 수 없습니다. 선수 가치 순위가 더 올라야 합니다.')


def prune_offers(d, c):
    """Agent offers from agents above the hero's band are dropped."""
    s = c.social_state()
    offers = s.offers.get('agent_offer')
    if not offers:
        return False
    keep = [i for i in offers if aw.can_sign(d, c, i)]
    if keep != offers:
        s.offers['agent_offer'] = keep
        c.update_social(s)
        return True
    return False


# ---------------------------------------------------------------- free time
# Every day the hero has 16 active hours. Club days (training/events) take 8, leaving 8 free hours.
# A personal training session costs 2 more hours. Match days leave 8 hours, a weekend day without a
# match leaves 16, an injured day leaves 12 (rehab and treatment).
# The engine checks `hours_used + h > 6` in many places, so the week starts with hours_used = 6 - free.
DAY_FREE = dict(club=8, match=8, weekend=16, injured=12)
SESSION_HOURS = 2
REST_BLOCK, REST_FATIGUE = 8, 1.0       # each 8 unused hours of match-free weekend days: fatigue -1 (max -4 a week)
WEEK_GAIN_CAP = 7.0                      # most intimacy one person can give per week through interactions
SAME_WEEK_FACTOR = .5                    # 2nd and later interactions with the same person in a week


def week_days(d, c, extras=None):
    import training_plan as tp
    import career_market as cm
    s = c.social_state()
    tier = (d.get('career_market') or {}).get('tier', 0)
    if extras is None:
        extras = tp.plan_state(dict(training_plan=d.get('training_plan') or {}))['extras']
    start = s.date
    from datetime import timedelta
    dates = tp.hero_match_dates(d, c, start, start + timedelta(days=7), tier)
    sched = tp.build(c.position, c.week, start, dates, extras)
    hurt = s.injury_days if s.injured else 0
    out = []
    for i, e in enumerate(sched['days']):
        personal = sum(1 for x in e['slots'] if x['kind'] == 'extra')
        if i < hurt:
            kind, personal = 'injured', 0
        elif e['match']:
            kind = 'match'
        elif e['weekday'] >= 5:
            kind = 'weekend'
        else:
            kind = 'club'
        out.append(dict(date=e['date'], day=e['day_ko'], kind=kind, personal=personal,
                        free=max(0, DAY_FREE[kind] - SESSION_HOURS * personal)))
    return out


def time_state(d):
    return d.setdefault('time', dict(week=None, free=None, unused=None))


def spent(d, c):
    t = time_state(d)
    if t['week'] != c.week or t['free'] is None:
        return c.social_state().hours_used
    return c.social_state().hours_used - (6 - t['free'])


def start_week(d, c):
    """Give the hero this week's free hours (keeps anything already used)."""
    t = time_state(d)
    if t['week'] == c.week and t['free'] is not None:
        return
    s = c.social_state()
    free = sum(x['free'] for x in week_days(d, c))
    used = max(0, s.hours_used) if t['week'] != c.week else 0
    s.hours_used = 6 - free + used
    t.update(week=c.week, free=free)
    c.update_social(s)


def replan(d, c, extras):
    """Training plan changed: recompute free hours; refuse if hours already spent do not fit."""
    t = time_state(d)
    start_week(d, c)
    used = spent(d, c)
    free = sum(x['free'] for x in week_days(d, c, extras))
    if free < used:
        raise ValueError(f'이번 주에 이미 {used}시간을 써서 개인 훈련을 더 넣을 수 없습니다 (남는 시간 {free}시간).')
    s = c.social_state()
    s.hours_used = 6 - free + used
    t['free'] = free
    c.update_social(s)


def time_view(d, c):
    t = time_state(d)
    days = week_days(d, c)
    free = t['free'] if t['week'] == c.week and t['free'] is not None else sum(x['free'] for x in days)
    used = spent(d, c)
    reserved = 0
    try:
        import social_world as sw
        reserved = sum(sw.TOPICS[a['topic']][1] for a in sw.state(d)['appointments'] if a['week'] == c.week and a['status'] == 'booked')
    except Exception:
        pass
    return dict(free=free, used=used, reserved=reserved, left=max(0, free - used - reserved), days=days,
                rule='평일 8시간 · 경기일 8시간 · 경기 없는 주말 16시간 · 부상일 12시간, 개인 훈련 1회마다 2시간 차감')


# ---------------------------------------------------------------- interaction limits
_ctx = dict(week=None)


def limit_change(r, kw):
    """Called from the social_world.change wrapper during the hero's own actions only."""
    week = _ctx.get('week')
    if week is None:
        return kw
    gain = kw.get('intimacy', 0)
    if gain <= 0:
        return kw
    if r.get('wk') != week:
        r['wk'], r['wk_n'], r['wk_g'] = week, 0, 0.0
    r['wk_n'] += 1
    kw = dict(kw)
    if r['wk_n'] >= 2:
        for k in ('intimacy', 'trust', 'respect'):
            if kw.get(k, 0) > 0:
                kw[k] = kw[k] * SAME_WEEK_FACTOR
    room = max(0.0, WEEK_GAIN_CAP - r['wk_g'])
    kw['intimacy'] = min(kw['intimacy'], room)
    r['wk_g'] = round(r['wk_g'] + kw['intimacy'], 2)
    return kw


# ---------------------------------------------------------------- entry points
BLOCKED = {'social_text': '문자는 받은 연락에 답장만 할 수 있습니다. 통화나 만남을 이용해 주세요.',
           'talk': '문자는 받은 연락에 답장만 할 수 있습니다. 통화나 만남을 이용해 주세요.'}


def quest_action(d, c, body):
    kind, qid = body.get('kind'), body.get('id')
    if kind == 'accept':
        return qw.accept(d, c, qid, body.get('accept') is True)
    if kind == 'act':
        return qw.act(d, c, qid, body.get('action'))
    if kind == 'choose':
        return qw.choose(d, c, qid, body.get('choice'))
    raise ValueError('알 수 없는 요청입니다')


def player_action(d, c, body):
    kind = body.get('kind')
    target = str(body.get('target') or '')
    if kind == 'intro':
        return pp.intro(d, c, target, body.get('via'))
    if kind == 'incoming':
        return pp.respond_incoming(d, c, target, body.get('accept') is True)
    raise ValueError('알 수 없는 요청입니다')


def before_action(d, c, path, body):
    if path in BLOCKED:
        raise ValueError(BLOCKED[path])
    if path == 'agent_accept':
        check_agent(d, c, body.get('id'))
    if path == 'people' and body.get('kind') == 'agent_sign':
        check_agent(d, c, body.get('id'))
    if path == 'advance':
        t = time_state(d)
        start_week(d, c)
        # only time left on match-free weekend days counts as rest; hours spent are taken from weekdays first
        days = week_days(d, c)
        weekend = sum(x['free'] for x in days if x['kind'] == 'weekend')
        t['unused'] = max(0, min(weekend, t['free'] - spent(d, c)))
    _ctx['week'] = c.week


def after_action(d, path, body):
    """After any action: the week's free time must exist (new game, old saves)."""
    from weekly import WeeklyCareer
    from dataclasses import asdict
    _ctx['week'] = None
    c = WeeklyCareer(**d['career'])
    t = time_state(d)
    if t['week'] != c.week:
        start_week(d, c)
        t.setdefault('prev_day', c.social_state().day)
        d['career'] = asdict(c)
    st = pp.state(d)
    if st['club'] is None:
        teammates(d, c)
        d['career'] = asdict(c)
    elif path == 'training_plan':
        replan(d, c, None)
        d['career'] = asdict(c)


def rest_effect(d):
    import injury_engine as ie
    t = time_state(d)
    blocks = int((t.get('unused') or 0) // REST_BLOCK)
    if blocks:
        b = ie.state(d)
        b['fatigue'] = round(max(0.0, b['fatigue'] - REST_FATIGUE * blocks), 1)
    t['rested'] = dict(hours=t.get('unused') or 0, fatigue=-REST_FATIGUE * blocks)
    t['unused'] = None


def after_week(d, c):
    """Called after the week is simulated (c is a fresh WeeklyCareer that the caller saves)."""
    season = (d.get('npc_market') or {}).get('season')
    if season is not None:
        aw.rerank(d, season)
    prune_offers(d, c)
    rest_effect(d)
    teammates(d, c)
    lw = (d.get('body') or {}).get('last_week') or {}
    played = sum(1 for m in (c.history or [])[-3:] if m.get('minutes') and m.get('date', '') > (d.get('time') or {}).get('prev_day', ''))
    pp.weekly(d, c, int(lw.get('sessions') or 0), played)
    pp.incoming_week(d, c)
    start_week(d, c)
    qw.weekly(d, c)
    time_state(d)['prev_day'] = c.social_state().day


def teammates(d, c):
    """Register the current team's players when the club or the team (tier) changed."""
    st = pp.state(d)
    tier = pp.TIER_NAME[(d.get('career_market') or {}).get('tier', 0)]
    if st['club'] != c.social_club_id or st['tier'] != tier:
        pp.register_teammates(d, c)


def view(d, c, v):
    s = c.social_state()
    u = v.setdefault('ui_v4', {})
    if not isinstance(u, dict):
        return
    try:
        u['agent'] = _my_agent(d, c, s)
        band, cands = _candidates(d, c, s)
        rank, value = aw.hero_rank(d, c)
        u['agent_band'] = dict(grade=band, rank=rank + 1, value=round(value))
        u['agent_candidates'] = cands
        u['capabilities'] = dict(u.get('capabilities') or {}, agent_work=True, agent_text=False)
    except Exception as e:      # the agent tab must never break the main view
        u['agent_error'] = str(e)
    try:
        v['quests'] = qw.public(d, c)
    except Exception as e:
        v['quests'] = dict(error=str(e), quests=[])
    try:
        v['player_people'] = pp.public(d, c)
    except Exception as e:
        v['player_people'] = dict(error=str(e))
    try:
        v['time'] = time_view(d, c)
        v['time']['rested'] = time_state(d).get('rested')
        if isinstance(v.get('life_world'), dict):
            v['life_world']['hours_left'] = v['time']['left']
            v['life_world']['hours_free'] = v['time']['free']
    except Exception as e:
        v['time'] = dict(error=str(e))
