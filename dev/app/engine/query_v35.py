"""Read-only data queries for the new UI (V35, spec P1/P2). Nothing here changes the save or any RNG.

Unsupported values are returned as None (never estimated and presented as measured):
- tackles/saves for players (not in player_stats), per-club split of a season after a transfer,
- club reputation grades 지역/무명 (the club DB only has 64/72/84 reputations).
"""
from datetime import date
from statistics import mean

import career_market as cm
import competitions as comp
import player_stats as ps

GRADE = ((84, '세계'), (72, '대륙'), (64, '국가'), (50, '지역'), (0, '무명'))
CONTINENT = {'ENG': '유럽', 'ESP': '유럽', 'GER': '유럽', 'ITA': '유럽', 'FRA': '유럽', 'NED': '유럽', 'POR': '유럽',
             'SCO': '유럽', 'TUR': '유럽', 'KOR': '아시아'}
COUNTRY_KO = {'ENG': '잉글랜드', 'ESP': '스페인', 'GER': '독일', 'ITA': '이탈리아', 'FRA': '프랑스', 'NED': '네덜란드',
              'POR': '포르투갈', 'SCO': '스코틀랜드', 'TUR': '튀르키예', 'KOR': '대한민국'}
CUP_KO = {'UCL': 'UEFA 챔피언스리그', 'UEL': 'UEFA 유로파리그', 'UECL': 'UEFA 컨퍼런스리그', 'ACL': 'AFC 챔피언스리그',
          'CWC': 'FIFA 클럽 월드컵'}
TIER_KO = ('U19', '리저브', '1군')


def grade(rep):
    for lo, name in GRADE:
        if rep >= lo:
            return name
    return '무명'


def _today(d):
    return date.fromisoformat(d['career']['social']['day'])


def _season_key(d, league):
    t = _today(d)
    return f'K{t.year}' if league == 'KOR1' else f'E{comp.year_for(t)}'


def _season_year(d, league):
    t = _today(d)
    return t.year if league == 'KOR1' else comp.year_for(t)


def _per90(v, minutes):
    return round(v * 90 / minutes, 2) if minutes else None


# ---------------------------------------------------------------- club

def club_extra(d, club_id, roster):
    """Extra fields for GET club/<id>: grade, finance, policy, competition results, squad stats."""
    info = cm.clubs().get(club_id) or {}
    league = info.get('league', '')
    out = dict(country=COUNTRY_KO.get(league[:3]), country_code=league[:3], continent=CONTINENT.get(league[:3]),
               reputation=info.get('rep'), grade=grade(info.get('rep', 0)), strength=info.get('strength'))
    finance, policy, w = None, None, None
    if d is not None:
        try:
            import npc_market
            st = npc_market.state(d)
            w = npc_market.world(st['seed'], d)
            c = w.clubs.get(club_id)
            if c is not None:
                out.update(reputation=round(c.rep,1),grade=grade(c.rep),league=c.league)
                league=c.league
                a=w.finance_data.get('accounts',{}).get(club_id,{})
                finance = dict(revenue=round(c.revenue), cash=round(c.finance.cash), transfer_budget=round(c.finance.available()),
                               reserve=round(c.finance.reserve), payroll=round(w.payroll(c)/52), annual_payroll=round(w.payroll(c)),
                               forecast=a.get('forecast'), cost_rates=a.get('rates'),
                               last_settlement=w.finance_data.get('last_settlement',{}).get('clubs',{}).get(club_id),
                               source='통합 구단 재정')
                policy = dict(scouting_scope=c.scope, scouting_accuracy=round(c.accuracy, 2), risk_aversion=round(c.aversion, 2))
        except Exception:
            finance = None
    if finance is None:
        b = cm.club_budget(info.get('rep', 64))
        finance = dict(revenue=round(sum(b['income'].values())), cash=round(b['cash']), transfer_budget=None, reserve=None,
                       payroll=None, source='구단 규모 기본값')
    out['finance'], out['policy'] = finance, policy
    if d is None:
        return out
    # competition results this season (league position)
    market_world = w
    w = d.get('competitions') or {}
    s = (w.get('seasons') or {}).get(_season_key(d, league))
    results = []
    if s:
        for code, teams in s['members'].items():
            if club_id in teams:
                table = comp.ranking(s, code, teams)
                pos = next((i + 1 for i, r in enumerate(table) if r['team'] == club_id), None)
                row = table[pos - 1] if pos else {}
                results.append(dict(competition=code, position=pos, teams=len(teams), played=row.get('P'), points=row.get('Pts'),
                                    won=row.get('W'), drawn=row.get('D'), lost=row.get('L'), gf=row.get('GF'), ga=row.get('GA')))
        for code, cup in s.get('cups', {}).items():
            if club_id in cup.get('teams', []) or cup.get('winner') == club_id:
                results.append(dict(competition=code, name=CUP_KO.get(code, code), alive=club_id in cup.get('teams', []),
                                    winner=cup.get('winner') == club_id))
    out['results'] = results
    # squad season stats
    year = str(_season_year(d, league))
    rows = {}
    for code, players in (ps.state(d)['seasons'].get(year) or {}).items():
        for pid, r in players.items():
            if r[ps.CLUB] != club_id:
                continue
            a = rows.setdefault(pid, [0, 0, 0, 0, 0, 0.0])
            for i in range(5):
                a[i] += r[i]
            a[5] += r[ps.RATING]
    for p in roster:
        r = rows.get(p['id'])
        p['stats'] = dict(apps=r[0], minutes=r[1], goals=r[2], assists=r[3], dribbles=r[4],
                          rating=round(r[5] / 10 / r[0], 2) if r and r[0] else None, tackles=None, saves=None) if r else \
            dict(apps=0, minutes=0, goals=0, assists=0, dribbles=0, rating=None, tackles=None, saves=None)
        detail=d.get('squad_detail',{}).get(year,{}).get(club_id,{}).get(p['id'])
        if detail and detail[0]==p['stats']['apps']:
            p['stats'].update(starts=detail[1],subs=detail[0]-detail[1],clean_sheets=detail[2])
        elif not p['stats']['apps']:
            p['stats'].update(starts=0,subs=0,clean_sheets=0)
        mp=market_world.players.get(p['id']) if market_world is not None else None
        p['stats']['value']=mp.value if mp is not None else None
        p['stats']['grade'] = None
        if mp is not None and mp.id in market_world.attrs:
            from npc_market import _report
            p['stats']['grade'] = _report(mp.id, mp.roles[0], mp.age, market_world.attrs[mp.id])['current']
    out['stats_season'] = year
    out['unsupported'] = ['tackles', 'saves']
    return out


# ---------------------------------------------------------------- hero matches

def hero_matches(d, season=None, competition=None):
    from weekly import WeeklyCareer
    c = WeeklyCareer(**d['career'])
    ids = {}
    for m in (d.get('competitions') or {}).get('hero_matches', []):
        ids[(m.get('date'), m.get('competition'))] = m.get('fixture_id')
    rows = []
    for r in c.history or []:
        if season is not None and str(r.get('season')) != str(season):
            continue
        if competition and r.get('competition') != competition:
            continue
        st = r.get('stats') or {}
        rows.append(dict(id=ids.get((r.get('date'), r.get('competition'))), date=r.get('date'), season=r.get('season'),
                         competition=r.get('competition'), club=r.get('club'), tier=TIER_KO[r.get('tier', 0)],
                         opponent=r.get('opponent'), score=r.get('score'), minutes=r.get('minutes', 0),
                         goals=st.get('goals', 0), assists=st.get('assists', 0), shots=st.get('shots'), passes=st.get('passes'),
                         completed=st.get('completed'), key_pass=st.get('key_pass'), dribbles=st.get('dribbles'), dribble_success=st.get('dribble_success'),
                         dribble_failed=st.get('dribble_failed'), dribble_fouled=st.get('dribble_fouled'), dribble_lost=st.get('dribble_lost'),
                         tackles=st.get('tackles'), interceptions=st.get('interceptions'), rating=st.get('rating_sum')))
    mins = sum(r['minutes'] for r in rows)
    tot = {k: sum((r[k] or 0) for r in rows) for k in ('goals', 'assists', 'shots', 'dribbles', 'dribble_success', 'dribble_failed', 'dribble_fouled', 'dribble_lost', 'tackles', 'interceptions', 'key_pass')}
    for k in ('dribbles','dribble_success','dribble_failed','dribble_fouled','dribble_lost'):
        if not any(r.get(k) is not None for r in rows): tot[k] = None
    totals = dict(apps=len(rows), minutes=mins, **tot,
                  rating=round(mean(r['rating'] for r in rows if r['rating'] is not None), 2) if any(r['rating'] is not None for r in rows) else None,
                  per90={k: _per90(v, mins) if v is not None else None for k, v in tot.items()})
    seasons = sorted({str(r.get('season')) for r in c.history or []})
    comps = sorted({r.get('competition') for r in c.history or [] if r.get('competition')})
    return dict(rows=list(reversed(rows)), totals=totals, filters=dict(seasons=seasons, competitions=comps))


# ---------------------------------------------------------------- standings history

def standings(d, league=None, tier=2, upto=None):
    from weekly import WeeklyCareer
    c = WeeklyCareer(**d['career'])
    league = league or cm.clubs()[c.social_club_id]['league']
    w = d.get('competitions') or {}
    s = (w.get('seasons') or {}).get(_season_key(d, league))
    if not s or league not in s['members']:
        raise ValueError('순위 정보 없음')
    teams = s['members'][league]
    code = league if tier == 2 else league + (' : U19' if tier == 0 else ' : RES')
    fixtures = [f for f in comp.rows(s, code, tier) if f['home'] in teams and f['away'] in teams]
    days = sorted({f['date'] for f in fixtures if f['score'] is not None})
    upto = upto or (days[-1] if days else None)
    played = [comp.Fixture(league, date.fromisoformat(f['date']), f['home'], f['away'], score=tuple(f['score']))
              for f in fixtures if f['score'] is not None and f['date'] <= (upto or '')]
    table = comp.standings(teams, played)
    return dict(league=league, code=code, tier=TIER_KO[tier], season=_season_year(d, league), dates=days, upto=upto,
                table=[dict(r, position=i + 1, name=comp.name(r['team'])) for i, r in enumerate(table)],
                unsupported=['possession', 'shots', 'pass_accuracy'])


# ---------------------------------------------------------------- world tree

def world(d):
    t = _today(d)
    w = d.get('competitions') or {}
    seasons = w.get('seasons') or {}
    tree = {}
    leagues = sorted({v['league'] for v in cm.clubs().values()})
    for lg in leagues:
        cont = CONTINENT.get(lg[:3], '기타')
        country = tree.setdefault(cont, {}).setdefault(lg[:3], dict(code=lg[:3], name=COUNTRY_KO.get(lg[:3], lg[:3]), leagues=[]))
        country['leagues'].append(dict(code=lg, division=int(lg[3:]) if lg[3:].isdigit() else None,
                                       teams=sum(1 for v in cm.clubs().values() if v['league'] == lg)))
    club_cups, national = [], []
    for key in (f'E{comp.year_for(t)}', f'K{t.year}'):
        for code, cup in (seasons.get(key) or {}).get('cups', {}).items():
            club_cups.append(dict(code=code, name=CUP_KO.get(code, code), season=key, remaining=len(cup.get('teams', [])),
                                  winner=comp.name(cup['winner']) if cup.get('winner') else None))
        for code, g in (seasons.get(key) or {}).get('groups', {}).items():
            club_cups.append(dict(code=code, name=CUP_KO.get(code, code), season=key, stage='group', done=g.get('done')))
    ns = seasons.get(f'N{t.year}') or {}
    for code in sorted(set(ns.get('cups', {})) | set(ns.get('groups', {})) | {f['competition'] for f in ns.get('fixtures', [])}):
        national.append(dict(code=code, fixtures=sum(1 for f in ns.get('fixtures', []) if f['competition'] == code)))
    return dict(continents=[dict(name=k, countries=list(v.values())) for k, v in tree.items()],
                club_competitions=club_cups, national=national, national_events=ns.get('events', []),
                note='국가대표 대회는 세이브에 생성된 일정만 반환한다. 대진표 진출 관계는 대회 화면(cup_details) 사용')


# ---------------------------------------------------------------- market filter

def market(res, q):
    """Filter/sort/page the existing market list (columns unchanged)."""
    cols = res['columns']
    ix = {k: i for i, k in enumerate(cols)}
    rows = res['rows']
    text = (q.get('q') or '').strip().lower()
    if text:
        rows = [r for r in rows if text in str(r[ix['name']]).lower() or text in str(r[ix['club']]).lower()]
    for key in ('nation', 'league', 'role', 'tier', 'club_id'):
        if q.get(key):
            rows = [r for r in rows if str(r[ix[key]]) == q[key]]
    for key, col in (('age_min', 'age'), ('value_min', 'value')):
        if q.get(key):
            rows = [r for r in rows if r[ix[col]] >= float(q[key])]
    for key, col in (('age_max', 'age'), ('value_max', 'value')):
        if q.get(key):
            rows = [r for r in rows if r[ix[col]] <= float(q[key])]
    sort = q.get('sort', 'value')
    if sort not in ix:
        raise ValueError('정렬 항목 오류')
    desc = q.get('order', 'desc' if sort in ('value', 'weekly_wage') else 'asc') == 'desc'
    rows = sorted(rows, key=lambda r: (r[ix[sort]] is None, r[ix[sort]]), reverse=desc)
    page, size = max(1, int(q.get('page', 1))), max(1, min(200, int(q.get('size', 50))))
    total = len(rows)
    return dict(res, rows=rows[(page - 1) * size: page * size], total=total, page=page, size=size, pages=(total + size - 1) // size)


# ---------------------------------------------------------------- missions / appointments

def missions(d, c):
    import social_world as sw
    w = sw.state(d)
    s = c.social_state()

    def who(i):
        try:
            p = s.profile(i)
            return dict(id=i, name=p['name'], job=p.get('job'))
        except Exception:
            return dict(id=i, name=i, job=None)
    ms = []
    for m in w['missions']:
        if m.get('kind')=='professional_goal':
            ms.append(dict(m,person=who(m['person']),condition=m['description'],left=m['deadline']-c.week,reward_text=f"TP +{m['reward_tp']} · 신뢰 +{m['reward_trust']} · 존중 +{m['reward_respect']} (관계 탄성 적용)",fail_penalty=f"신뢰 {m['fail_trust']} (관계 탄성 적용)" if m['fail_trust'] else '성장 보상 미지급'));continue
        ms.append(dict(m, person=who(m['person']), condition=f"{m.get('description') or m.get('title')} ({m['target']})",
                       left=m['deadline'] - c.week, reward_text=f"SP +{m['reward']}" + (f", 특성 해금 {m['skill']}" if m.get('skill') else ''),
                       fail_penalty='없음(현재 엔진은 실패 시 별도 감점 없음)'))
    aps = []
    for a in w['appointments']:
        topic = sw.TOPICS.get(a.get('topic'), ('만남', 1, 0))
        aps.append(dict(a, person=who(a['person']), topic_name=topic[0], hours=topic[1], cost=topic[2],
                        when=dict(week=a['week'], date=None, time=None, place=None, note='주 단위 약속(날짜·시간·장소 미정)'),
                        missed_penalty=dict(intimacy=-3, trust=-5)))
    return dict(missions=ms, appointments=aps, inbox=w.get('inbox', []))


# ---------------------------------------------------------------- assets

def assets(d, c):
    from economy import state as economy_state
    s = c.social_state()
    e = economy_state(s)
    inv = []
    for kind, a in e.investments.items():
        pl = a['value'] - a['principal']
        inv.append(dict(kind=kind, principal=round(a['principal'], 2), value=round(a['value'], 2), profit=round(pl, 2),
                        rate=round(pl / a['principal'] * 100, 2) if a['principal'] else None, manager=a.get('manager')))
    house = e.house or {}
    owned_house = 0 if not house or house.get('rent') else house.get('price', 0)
    cars = sum(a.get('price', 0) for a in e.cars.values())
    net = round(s.cash + sum(a['value'] for a in e.investments.values()) + owned_house + cars - e.arrears, 2)
    hist = (d.get('assets_v35') or {}).get('months', [])
    ledger = s.ledger[-300:]
    by_month = {}
    for x in s.ledger:
        k = str(x['day'])[:7]
        cat = str(x['kind']).split(':')[0]
        m = by_month.setdefault(k, {})
        m[cat] = round(m.get(cat, 0) + x['amount'], 2)
    return dict(currency='EUR', net_worth=net, cash=round(s.cash, 2), investments=inv, house=house or None,
                house_owned_value=owned_house, cars_value=cars, cars=e.cars, arrears=round(e.arrears, 2),
                snapshots=hist, ledger=list(reversed(ledger)), by_month=by_month,
                note='임대 주택은 순자산에 넣지 않음. 월 생활비는 monthly_expenses 한 줄로 기록되며 세부 분해는 V35 이후 달부터 snapshots[].expenses에 저장')


def record_month(d, c, breakdown=None):
    """Called after each week: store one snapshot per settled month (idempotent)."""
    from economy import state as economy_state
    s = c.social_state()
    e = economy_state(s)
    key = e.last_month
    if not key:
        return
    st = d.setdefault('assets_v35', dict(months=[]))
    if st['months'] and st['months'][-1]['month'] == key:
        return
    a = assets(d, c)
    st['months'].append(dict(month=key, net_worth=a['net_worth'], cash=a['cash'],
                             investments=round(sum(x['value'] for x in a['investments']), 2),
                             house=a['house_owned_value'], cars=a['cars_value'], arrears=a['arrears'],
                             income=a['by_month'].get(key, {}), expenses=breakdown))
    del st['months'][:-120]


# ---------------------------------------------------------------- personal staff

def personal_staff(d, c):
    from economy import state as economy_state, MEDICAL, staff_fee
    s = c.social_state()
    e = economy_state(s)
    out = []
    for role, label in (('coach', '개인 트레이너'), ('medical', '전담 의료진'), ('legal', '법률 전문가'), ('manager', '자산관리사'),
                        ('tutor', '언어 교사')):
        a = e.staff.get(role) if role != 'tutor' else e.tutor
        person = None
        if a and a.get('id'):
            try:
                p = s.profile(a['id'])
                person = dict(id=a['id'], name=p['name'], job=p.get('job'))
            except Exception:
                person = dict(id=a['id'], name=a['id'])
        if role == 'coach':
            eff = f"훈련 AXP ×{e.training_multiplier():g}" if a else '고용 시 훈련 AXP ×1.05~1.2(등급별)'
        elif role == 'medical':
            m = MEDICAL.get((a or {}).get('grade'), (0, 0))
            eff = f"부상 결장일 −{m[0] * 100:g}%, 부상 위험 −{m[1] * 100:g}%" if a else '고용 시 결장일 −10~30%, 부상 위험 −5~20%(등급별)'
        elif role == 'tutor':
            eff = f"{a.get('language')} 학습 {a.get('months', 0)}개월째" if a else '고용 시 12개월마다 언어 한 단계'
        else:
            eff = '계약·투자 관련 기능 사용 가능' if a else '고용 시 계약·투자 관련 기능 사용'
        out.append(dict(role=role, label=label, hired=bool(a), person=person, grade=(a or {}).get('grade'),
                        months_left=(a or {}).get('months'), effect=eff,
                        monthly_fee=round(staff_fee(e.annual_salary, a['grade']) / 12, 2) if a and a.get('grade') else None))
    return dict(staff=out, fees={g: staff_fee(e.annual_salary, g) for g in 'ABC'},
                note='효과는 경제 엔진의 기존 계산식 값. 중복 가산 없음(의료진 부상 위험 효과는 부상 엔진에 한 번만 곱함)')


# ---------------------------------------------------------------- next match preview

def next_match(d, c):
    """Next hero-team fixture: formations used by the engine, last 5 results of both teams, head-to-head.
    Never simulates or reveals the future result."""
    tier = (d.get('career_market') or {}).get('tier', 0)
    club = c.social_club_id
    today = str(_today(d))
    w = d.get('competitions') or {}
    allf = [f for s in (w.get('seasons') or {}).values() for f in s.get('fixtures', []) if f.get('tier') == tier]
    nxt = sorted((f for f in allf if club in (f['home'], f['away']) and f['score'] is None and f['date'] > today), key=lambda f: f['date'])
    if not nxt:
        return dict(match=None)
    f = nxt[0]
    opp = f['away'] if f['home'] == club else f['home']

    def last5(team):
        done = sorted((x for x in allf if team in (x['home'], x['away']) and x['score'] is not None and x['date'] <= today),
                      key=lambda x: x['date'])[-5:]
        out = []
        for x in reversed(done):
            home = x['home'] == team
            gf, ga = (x['score'][0], x['score'][1]) if home else (x['score'][1], x['score'][0])
            out.append(dict(date=x['date'], competition=x['competition'], opponent=comp.name(x['away'] if home else x['home']),
                            home=home, score=x['score'], preview=x.get('preview',{}).get(team), result='W' if gf > ga else 'L' if gf < ga else 'D'))
        return out
    h2h = sorted((x for x in allf if {x['home'], x['away']} == {club, opp} and x['score'] is not None), key=lambda x: x['date'])
    formation = '4231' if c.position == 'AM' else '433'
    return dict(match=dict(id=f['id'], date=f['date'], competition=f['competition'], stage=f.get('stage'),
                           home=dict(id=f['home'], name=comp.name(f['home'])), away=dict(id=f['away'], name=comp.name(f['away']))),
                formations={club: formation, opp: formation}, tactics_note='현재 엔진은 양 팀 모두 같은 포메이션을 쓴다',
                recent={club: last5(club), opp: last5(opp)},
                head_to_head=[dict(date=x['date'], competition=x['competition'], home=comp.name(x['home']), away=comp.name(x['away']),
                                   score=x['score']) for x in h2h[-10:]],
                last_match_detail=dict(position=None, average_position=None, heatmap=None,
                                       note='매치엔진 좌표 수집은 아직 없음(P1 후속)'))
