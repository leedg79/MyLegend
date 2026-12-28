"""Per-player match records for the whole world (V29 web build).

- Top five leagues (first team) and the league the hero currently plays in: every fixture is played with
  the V44 match engine (same engine as the hero's matches), so player records come from the engine.
- Every other first-team fixture keeps the quick result model; goals, assists, dribbles and ratings are
  distributed to the starting XI by role and attributes, calibrated to the engine's per-role averages
  (V48 engine, ENG1 sample of 200 matches, 2026-12-13).
- Hero matches: the other 21 players' engine stats are kept too.
Approved by the user 2026-12-13 (top five leagues + hero league on the match engine).

Storage: d['pstats'] = {'seasons': {'2018': {'ESP1': {pid: [apps, minutes, goals, assists, dribbles, rating*10, club]}}}}
Seasons older than the previous one are folded into a single '_all' bucket per season.
"""
from functools import lru_cache
from random import Random

import competitions as comp
from competitions import role_score, strength, seed, FIELDS
from tactics import SHAPES, BASE_GROUP

TOP5 = {'ENG1', 'ESP1', 'GER1', 'ITA1', 'FRA1'}
FORMATION = '433'
APPS, MINS, GOALS, ASSISTS, DRIB, RATING, CLUB = range(7)

# per-player per-match averages from the V48 engine (ENG1 sample of 200 engine matches, 2026-12-13):
# goal share per player, assists per match, successful dribbles per match
GOAL_W = {'ST': .276, 'WG': .183, 'AM': .14, 'CM': .104, 'CB': .039, 'DM': .038, 'FB': .016, 'WM': .15, 'WB': .02, 'GK': 0}
ASSIST_W = {'ST': .185, 'WG': .159, 'AM': .17, 'CM': .079, 'FB': .043, 'DM': .025, 'WM': .14, 'WB': .05, 'CB': .014, 'GK': .002}
DRIB_W = {'WG': 2.84, 'AM': 1.6, 'ST': .92, 'CM': .84, 'FB': .25, 'DM': .23, 'WM': 1.8, 'WB': .5, 'CB': .03, 'GK': 0}
ASSIST_RATIO = .57

ctx = dict(d=None, hero_id=None, hero_league=None, rev=0, progress=None, done=0, total=0)
_orig_simulate = comp.simulate
_orig_fixture = comp.simulate_fixture
_last = {}


def state(d):
    return d.setdefault('pstats', {'seasons': {}})


@lru_cache(maxsize=4096)
def _lineup(club, tier, formation, rev):
    """Same selection rule as competitions.lineups, with player ids kept."""
    pool = [(ident, positions.split(','), dict(zip(FIELDS, attrs))) for ident, _, _, _, t, positions, attrs in comp.roster(club)
            if t == ('youth', 'reserve', 'first')[tier]]
    selected = []
    for position, role, _ in SHAPES[formation]:
        taken = {x[0] for x in selected}
        available = [p for p in pool if p[0] not in taken and any(k in p[1] for k in (position, role, BASE_GROUP.get(role, role)))]
        if not available:
            return None
        best = max(available, key=lambda p: role_score(p[2], role))
        selected.append((best[0], role, best[2]))
    return tuple(selected)


def lineup(club, tier, formation=FORMATION):
    from story_engine import fixed
    if ctx.get('fixture_day') and ctx.get('d') is not None and not fixed._arm.get('fx'):
        from fitness_rotation import lineup as fresh
        rows=fresh(ctx['d'],club,tier,formation,ctx['fixture_day'])
        if rows:return tuple((p[0],shape[1],p[2]) for p,shape in zip(rows,SHAPES[formation]))
    return _lineup(club, tier, formation, ctx['rev'])


def _season(f):
    return f['id'].split(':', 1)[0]


DETAIL_KEYS = ('dribbles', 'dribble_success', 'dribble_failed', 'dribble_fouled', 'dribble_lost', 'possession_lost')


def _dribble_detail(row, stats):
    # Keep the original seven array positions intact. No historical estimates.
    measured = {k: stats[k] for k in DETAIL_KEYS if k in stats}
    if not measured:
        return
    if len(row) == 7:
        row.append({})
    for k, v in measured.items():
        row[7][k] = row[7].get(k, 0) + v
    row[7]['measured_apps'] = row[7].get('measured_apps', 0) + 1


def drill_view(row):
    detail = row[7] if len(row) > 7 else {}
    a, ok = detail.get('dribbles'), detail.get('dribble_success')
    return {**detail, 'dribble_pct': round(100 * ok / a, 1) if a and ok is not None else None}


def _add(f, pid, club, apps=1, mins=90, goals=0, assists=0, drib=0, rating=0.0, stats=None):
    seasons = state(ctx['d'])['seasons']
    comp_rows = seasons.setdefault(_season(f), {}).setdefault(f['competition'], {})
    row = comp_rows.get(pid)
    if row is None:
        row = comp_rows[pid] = [0, 0, 0, 0, 0, 0, club]
    row[APPS] += apps
    row[MINS] += int(round(mins))
    row[GOALS] += goals
    row[ASSISTS] += assists
    row[DRIB] += drib
    row[RATING] += int(round(rating * 10))
    if f.get('tier')==2 and f['competition'] not in ('A','WORLD','OLYMPIC'):
        recent=state(ctx['d']).setdefault('national_recent',{}).setdefault(pid,[]);recent.append(round(rating,2));del recent[:-20]
    row[CLUB] = club
    if stats is not None: _dribble_detail(row, stats)


def _detail(f,pid,club,started,clean):
    row=ctx['d'].setdefault('squad_detail',{}).setdefault(_season(f),{}).setdefault(club,{}).setdefault(pid,[0,0,0])
    row[0]+=1; row[1]+=int(bool(started)); row[2]+=int(bool(clean))


def _record_engine(f, side_clubs, sides, players):
    for (club, ids), team in zip(zip(side_clubs, sides), players):
        for pid, p in zip(ids, team):
            if pid is None:
                continue
            st = p.stats
            if st.get('injury') or st.get('injured') or st.get('injury_days', 0):
                ctx['d'].setdefault('npc_season_injuries', {}).setdefault(_season(f), {})[pid] = True
            if not st.get('appearances'):
                continue
            if pid in ('story-david', 'story-david-miku'):
                from story_engine.david_health import record
                record(ctx['d'], f, next((dict(zip(FIELDS, row[-1])) for row in comp.roster(club) if row[0] == pid), {}), st)
            from fitness_rotation import condition,save,loss,activity
            mins=st.get('minutes',90)
            if pid != ctx.get('hero_id'):
                save(ctx['d'],pid,f['date'],condition(ctx['d'],pid,p.a,f['date'])-loss(mins,p.a.get('stamina',50),activity(st,mins)))
            _detail(f,pid,club,st.get('starts'),st.get('clean_sheets'))
            _add(f, pid, club, st.get('appearances', 1), st.get('minutes', 90), st.get('goals', 0), st.get('assists', 0),
                 st.get('dribble_success', 0), st.get('rating_sum', 0), stats=st)


def record_lifecycle(f,lc):
    from fitness_rotation import save
    for p,r,start,end,started in lc.history:
        pid=r.id
        if pid=='hero':pid=ctx['hero_id']
        else:save(ctx['d'],pid,f['date'],r.fitness)
        st=p.stats
        if pid and st.get('appearances'):
            _detail(f,pid,r.club,started,st.get('clean_sheets'))
            _add(f,pid,r.club,1,st.get('minutes',0),st.get('goals',0),st.get('assists',0),st.get('dribble_success',0),st.get('rating_sum',0),stats=st)

def _capture(*args, **kwargs):
    if ctx.get('hero_fam') is not None and 'familiarity' not in kwargs:
        kwargs['familiarity'] = (ctx['hero_fam'], .8)
    result = _orig_simulate(*args, **kwargs)
    _last['r'] = result
    return result


def _hero_league(f):
    return ctx['hero_league'] and f['competition'] == ctx['hero_league'][0] and f['tier'] == ctx['hero_league'][1]


def is_engine(f):
    return (f['tier'] == 2 and f['competition'] in TOP5) or _hero_league(f)


def save_preview(f, clubs, formation, totals, ids, players, lc=None):
    from dataclasses import asdict
    from tactics import Tactic
    for side, club in enumerate(clubs):
        st=totals[side]
        names={r[0]:r[1] for r in comp.roster(club)}
        if ctx.get('hero_id'):names[ctx['hero_id']]=(ctx.get('d') or {}).get('career',{}).get('name','주인공')
        rows=[]
        if lc:
            entries=[(r.id,p,started) for p,r,_,_,started in lc.history if r.club==club]
        else:
            entries=[(pid,p,True) for pid,p in zip(ids[side],players[side]) if pid]
        for pid,p,started in entries:
            if pid=='hero':pid=ctx.get('hero_id','hero')
            a=p.stats
            if not a.get('appearances'):continue
            rows.append(dict(id=pid,name=names.get(pid,pid),position=SHAPES[formation][p.slot][0],starter=started,rating=a.get('rating_sum',0),goals=a.get('goals',0),assists=a.get('assists',0)))
        f.setdefault('preview',{})[club]=dict(formation=formation,tactics=asdict(Tactic(formation=formation)),stats=dict({k:st.get(k,0) for k in ('possession_seconds','shots','passes','completed','goals')}, possession=100*st.get('possession_seconds',0)/max(1,sum(t.get('possession_seconds',0) for t in totals))),players=rows)

_ENGINE_CACHE = {}
def clear_engine_cache():
    _ENGINE_CACHE.clear()
def _answers_sig(sess):
    sig = getattr(sess, '_sigs', None)
    if sig is None: sig = sess._sigs = {}
    k = sess.index
    if k not in sig:
        import json, hashlib
        sig[k] = hashlib.md5(json.dumps(sess.answers[:k], sort_keys=True, default=str).encode()).hexdigest()
    return sig[k]

def _engine_fixture(f):
    h, a, tier = f['home'], f['away'], f['tier']
    q = (strength(h), strength(a))
    if tier < 2:
        q = tuple(max(35, v - (25 if tier == 0 else 13)) for v in q)
    lh, la = lineup(h, tier), lineup(a, tier)
    if not (lh and la):
        return False
    from fitness_rotation import lifecycle, lineup as fresh
    rows=[fresh(ctx['d'],cl,tier,FORMATION,f['date']) for cl in (h,a)]
    lc=lifecycle(ctx['d'],f,(h,a),rows,FORMATION) if all(rows) else None
    import match_session as ms
    feed=ms.watch.get()
    names=None
    if feed is not None:
        names=[]
        for club,xi in [(h,lh),(a,la)]:
            mapping={row[0]:row[1] for row in comp.roster(club)}
            mapping.update({i:mapping.get(row[0]) for i,row in enumerate(xi)})
            names.append(mapping)
    # 경기 선택 화면마다 같은 주를 처음부터 다시 계산하므로, 같은 입력(같은 경기·같은 응답 이력)의 엔진 결과는 재사용한다
    ck=None
    sess=ms.current.get()
    if sess is not None and not sess.answers and not getattr(sess,'_cc',0):
        _ENGINE_CACHE.clear(); sess._cc=1   # 새 경기 진행의 첫 호출: 이전 기록은 버린다
    if feed is None and sess is not None:
        ck=(f['id'],q,sess.index,_answers_sig(sess))
        hit=_ENGINE_CACHE.get(ck)
        if hit is not None:
            totals,players,lc=hit
    if ck is None or ck not in _ENGINE_CACHE:
        totals, players = _orig_simulate(seed=seed(f['id']), quality=q, hero=None,lifecycle=lc,commentary=feed,commentary_names=names,
                                         fixed_rosters=(tuple(x[2] for x in lh), tuple(x[2] for x in la)))
        if ck is not None:_ENGINE_CACHE[ck]=(totals,players,lc)
    f['score'] = [totals[0]['goals'], totals[1]['goals']]
    f['engine'] = 1
    save_preview(f,(h,a),FORMATION,totals,([x[0] for x in lh],[x[0] for x in la]),players,lc)
    if lc:record_lifecycle(f,lc)
    else:_record_engine(f, (h, a), ([x[0] for x in lh], [x[0] for x in la]), players)
    return True


def _pick(rng, items, weights):
    total = sum(weights)
    if total <= 0:
        return None
    x = rng.random() * total
    for it, w in zip(items, weights):
        x -= w
        if x <= 0:
            return it
    return items[-1]


def _estimate(f):
    if f.get('score') is None:
        return
    rng = Random(seed('est', f['id']))
    for side, club in ((0, f['home']), (1, f['away'])):
        xi = lineup(club, f['tier'])
        if not xi:
            continue
        mine, theirs = f['score'][side], f['score'][1 - side]
        goals, assists = {}, {}
        for _ in range(mine):
            scorer = _pick(rng, xi, [GOAL_W.get(r, .05) * (at['shooting'] / 65) ** 2 for _, r, at in xi])
            if scorer is None:
                continue
            goals[scorer[0]] = goals.get(scorer[0], 0) + 1
            if rng.random() < ASSIST_RATIO:
                others = [x for x in xi if x[0] != scorer[0]]
                helper = _pick(rng, others, [ASSIST_W.get(r, .1) * ((at['vision'] + at['kick']) / 130) ** 2 for _, r, at in others])
                if helper:
                    assists[helper[0]] = assists.get(helper[0], 0) + 1
        result = .25 if mine > theirs else -.25 if mine < theirs else 0
        for pid, role, at in xi:
            lam = DRIB_W.get(role, .3) * (at['dribble'] / 65) ** 2
            drib = int(lam) + (rng.random() < lam - int(lam))
            g, a = goals.get(pid, 0), assists.get(pid, 0)
            clean = .3 if theirs == 0 and role in ('GK', 'CB', 'FB', 'DM', 'WB') else 0
            rating = max(4.5, min(9.8, 6.75 + .7 * g + .35 * a + result + clean + rng.uniform(-.45, .45)))
            from fitness_rotation import condition,save,loss
            save(ctx['d'],pid,f['date'],condition(ctx['d'],pid,at,f['date'])-loss(90,at.get('stamina',50)))
            _detail(f,pid,club,True,theirs==0 and role in ('GK','CB','FB','DM','WB'))
            _add(f, pid, club, 1, 90, g, a, drib, rating)


def _simulate_fixture_inner(f, c=None, tier=2, item_effects=None):
    if ctx['d'] is None:
        return _orig_fixture(f, c, tier, item_effects)
    if c is not None:
        _last.pop('r', None)
        import hero_systems
        ctx['hero_fam'] = hero_systems.familiarity(ctx['d'], c.social_club_id)
        try:
            rec = _orig_fixture(f, c, tier, item_effects)
        finally:
            ctx['hero_fam'] = None
        _tick()
        r = _last.get('r')
        lc=ctx.pop('rotation_lifecycle',None)
        if lc:
            if r:
                side=int(c.social_club_id==f['away']); clubs=(f['away'],f['home']) if side else (f['home'],f['away'])
                save_preview(f,clubs,'4231' if c.position=='AM' else '433',r[0],([],[]),r[1],lc)
            record_lifecycle(f,lc)
            return rec
        if r and f.get('roster_source') == 'initial_db':
            side = int(c.social_club_id == f['away'])
            mine_club, opp_club = (f['away'], f['home']) if side else (f['home'], f['away'])
            formation = '4231' if c.position == 'AM' else '433'
            lm, lo = lineup(mine_club, tier, formation), lineup(opp_club, tier, formation)
            if lm and lo:
                ids = [x[0] for x in lm]
                ids[c.slot] = ctx['hero_id']
                from story_engine import fixed
                m2 = f.pop('m2d_ids', None)
                mapped = ([ctx['hero_id'] if x == 'hero' else x for x in m2[0]], m2[1]) if m2 else (fixed._arm.get('ids') or (ids, [x[0] for x in lo]))
                _record_engine(f, (mine_club, opp_club), mapped, r[1])
                save_preview(f,(mine_club,opp_club),formation,r[0],mapped,r[1])
        return rec
    import match_session as ms
    if (is_engine(f) or ms.watch_fixture.get()) and _engine_fixture(f):
        _tick()
        return None
    rec = _orig_fixture(f, None, tier, item_effects)
    if f['tier'] == 2:
        _estimate(f)
    return rec


def simulate_fixture(f,c=None,tier=2,item_effects=None):
    ctx['fixture_day']=f['date']
    try:return _simulate_fixture_inner(f,c,tier,item_effects)
    finally:ctx.pop('fixture_day',None)

def _tick():
    ctx['done'] += 1
    if ctx['progress'] and ctx['done'] % 4 == 0:
        try:
            ctx['progress'](ctx['done'], ctx['total'])
        except Exception:
            pass


def install():
    comp.simulate = _capture
    comp.simulate_fixture = simulate_fixture


def engine_count(d, until):
    """How many engine fixtures the coming advance will play (for the progress bar)."""
    w = comp.state(d)
    return sum(1 for s in w['seasons'].values() for f in s['fixtures']
               if f['score'] is None and f['date'] <= until and is_engine(f))


def fold_old(d, current_season):
    # Preserve competition-level history; never merge youth or national data.
    return


def sync_hero(d, hero_id, history):
    """Rebuild the hero's rows from the hero's own match history (one source for profile and rankings)."""
    if not hero_id:
        return
    seasons = state(d)['seasons']
    for comps in seasons.values():
        for rows in comps.values():
            rows.pop(hero_id, None)
    for m in history or []:
        st = m.get('stats') or {}
        if not st.get('appearances'):
            continue
        comps = seasons.setdefault(str(m['season']), {})
        rows = comps.setdefault(m['competition'], {})
        r = rows.get(hero_id)
        if r is None:
            r = rows[hero_id] = [0, 0, 0, 0, 0, 0, m.get('club')]
        r[APPS] += st.get('appearances', 1)
        r[MINS] += int(round(st.get('minutes', m.get('minutes', 0)) or 0))
        r[GOALS] += st.get('goals', 0)
        r[ASSISTS] += st.get('assists', 0)
        r[DRIB] += st.get('dribble_success', 0)
        r[RATING] += int(round((st.get('rating_sum') or 0) * 10))
        r[CLUB] = m.get('club') or r[CLUB]
        _dribble_detail(r, st)


# ---------------------------------------------------------------- views

def career(d, pid):
    """Per season, per club totals over all competitions, newest first."""
    out = []
    for key, comps in sorted(state(d)['seasons'].items(), reverse=True):
        by_club = {}
        for code, rows in comps.items():
            r = rows.get(pid)
            if not r:
                continue
            from national_team import category
            cat=category(dict(competition=code,tier=2 if code!='_all' else None))
            t = by_club.setdefault((r[CLUB],cat), [0] * 6 + [r[CLUB], {}])
            for i in range(6):
                t[i] += r[i]
            if len(r) > 7:
                for k, v in r[7].items(): t[7][k] = t[7].get(k, 0) + v
        for (club,cat), t in by_club.items():
            out.append(dict(season=int(key), club=club, category=cat, apps=t[APPS], minutes=t[MINS], goals=t[GOALS], assists=t[ASSISTS],
                            dribbles=t[DRIB], dribble_detail=drill_view(t), rating=round(t[RATING] / 10 / t[APPS], 2) if t[APPS] else None))
    return out


def leaders(d, season, code, n=5):
    rows = state(d)['seasons'].get(str(season), {}).get(code, {})
    out = {}
    for key, idx in (('goals', GOALS), ('assists', ASSISTS), ('dribbles', DRIB)):
        top = sorted(((r[idx], r[APPS], pid, r[CLUB]) for pid, r in rows.items() if r[idx] > 0), key=lambda x: (-x[0], x[1]))[:n]
        out[key] = [dict(id=pid, club=club, value=v, apps=apps) for v, apps, pid, club in top]
        hero = rows.get(ctx['hero_id'])
        if hero:
            rank = 1 + sum(1 for r in rows.values() if r[idx] > hero[idx])
            out[key + '_hero'] = dict(rank=rank, value=hero[idx])
    hero = rows.get(ctx['hero_id'])
    if hero:
        out['hero_row'] = dict(apps=hero[APPS], minutes=hero[MINS], goals=hero[GOALS], assists=hero[ASSISTS],
                               rating=round(hero[RATING] / 10 / hero[APPS], 2) if hero[APPS] else None)
    return out
