"""Automatic scripted story matches; confirmed targets override the automatic baseline."""
import competitions as comp
import player_stats as ps

from . import world as W

UNSUPPORTED_FIELDS = ()
_arm = {}
_orig_fixture = None
_orig_sim = None


_seen = []     # hero first-team fixtures already played in the current advance (not yet in career.history)


def _prior(w, club, name):
    hist = w.matches()
    last = hist[-1]['date'] if hist else ''
    rows = hist + [m for m in _seen if m['date'] > last]
    return [m for m in rows if m['club'] == club and w.in_competition(m, name)]


def trigger_ok(fx, w, f, c):
    """Does fixture f (about to be played by the hero) match this fixed match's trigger?"""
    t = fx.get('trigger') or {}
    club = t.get('club_id')
    if club and c.social_club_id != club:
        return False
    opp = f['away'] if f['home'] == c.social_club_id else f['home']
    kind = t.get('type')
    league = bool(W.LEAGUE.match(f['competition']))
    if kind == 'first_appearance':
        return league and not _prior(w, club, 'league')
    if kind == 'appearance_number':
        return f['tier'] == 2 and len(_prior(w, club, 'official')) == t.get('number', 0) - 1
    if kind == 'first_opponent_any':
        return (f['competition'] in w.comp_codes(t.get('competition')) and opp in t.get('opponent_clubs',[])
                and int(f['id'].split(':')[0]) == 2018 and f['date'] >= '2019-03-01'
                and not w.s.injured and not any(m['opponent'] in t['opponent_clubs'] for m in _prior(w,club,t.get('competition')) if m['date'] >= '2019-03-01'))
    if kind == 'first_opponent':
        if f['competition'] not in w.comp_codes(t.get('competition')) or opp != t.get('opponent_club'):
            return False
        return not [m for m in _prior(w, club, t.get('competition')) if m['opponent'] == opp]
    if kind == 'final':
        if f['competition'] not in w.comp_codes(t.get('competition')) or f.get('stage') != (w.cat.competitions.get('final_stage') or '2'):
            return False
        seasons = {m['season'] for m in _prior(w, club, t.get('competition'))} | {int(f['id'].split(':')[0])}
        return len(seasons) >= (t.get('min_participation_season') or 1)
    if kind == 'club_season_opponent':
        j = w.joined(club)
        if not j or opp != t.get('opponent_club'):
            return False
        from datetime import date
        idx = W.year_for(date.fromisoformat(f['date'])) - W.year_for(date.fromisoformat(j)) + 1
        venue = 'home' if f['home'] == club else 'away'
        return idx == t.get('club_season_index') and venue == t.get('venue') and league
    return False


def targets(fx):
    h = fx.get('hero') or {}
    return dict(team=fx.get('team_score'), opp=fx.get('opponent_score'), goals=h.get('goals'), assists=h.get('assists'),
                dribble_success=h.get('dribbles'), on_target=h.get('shots_on_target'))


def unsupported(fx):
    from .loader import catalog
    ignore = getattr(catalog(), 'fixed_ignore', set())
    h = fx.get('hero') or {}
    out = [k for k in UNSUPPORTED_FIELDS if h.get(k) is not None and k not in ignore]
    return out


def _matches(res, slot, tg):
    totals, players = res
    st = players[0][slot].stats
    got = dict(team=totals[0]['goals'], opp=totals[1]['goals'], goals=st.get('goals', 0), assists=st.get('assists', 0),
               dribble_success=st.get('dribble_success', 0), on_target=st.get('on_target', 0))
    return all(v is None or got[k] == v for k, v in tg.items())


def armed_for(f, c):
    """Fixed match to apply to this hero fixture, or None. Needs the advance context (player_stats.ctx)."""
    d = ps.ctx.get('d')
    if d is None or not (d.get('story') or {}).get('mode') or (d.get('story') or {}).get('freeplay'):
        return None
    from .loader import catalog
    cat = catalog()
    if not (cat.runtime.get('fixed_matches') or {}).get('apply'):
        return None
    w = W.World(d, c, cat)
    done = (d['story'].get('fixed') or {})
    for fx in sorted(cat.fixed, key=lambda x: -(x.get('priority') or 0)):
        # user decision 2026-12-16: fixed matches are part of story-mode matches, independent of whether the scene runs
        if fx.get('status') != 'confirmed':
            continue
        if fx['fixed_id'] in done and ((done[fx['fixed_id']] or {}).get('applied') or fx.get('event_id') != 'LP03b'):
            continue
        if (done.get(fx['fixed_id']) or {}).get('fixture') == f['id']:
            continue
        if trigger_ok(fx, w, f, c):
            return fx
    # LP02 is a one-off scripted fatigue substitution, not a random injury.
    from .s1 import CLUB
    if (getattr(cat, 's1', None) and c.social_club_id == CLUB
            and f['date'] < '2019-07-01' and f['date'] >= '2018-07-01'
            and (d['story'].get('events', {}).get('LP01d') or {}).get('state') == 'completed'
            and not (done.get('LP02_fatigue') or {}).get('applied')
            and 5 <= len(_prior(w, CLUB, 'official')) < 18):
        return dict(fixed_id='LP02_fatigue', event_id='LP02', status='confirmed',
                    hero=dict(starts=True, exit_minute=70), force_loss=True,
                    timeline=[dict(event='substitution', player='hero', minute=70, reason='fatigue')])
    return None


def _fixture(f, c=None, tier=2, item_effects=None):
    fx = armed_for(f, c) if c is not None and tier == 2 else None
    if fx:
        formation = '4231' if c.position == 'AM' else '433'
        other = f['away'] if f['home'] == c.social_club_id else f['home']
        ids = [[x[0] for x in (ps.lineup(club,tier,formation) or [])] for club in (c.social_club_id,other)]
        ids = [row if len(row)==11 else [None]*11 for row in ids]
        ids[0][c.slot] = ps.ctx.get('hero_id')
        david = next((x[0] for x in comp.roster(c.social_club_id) if x[0] in ('story-david','story-david-miku')),None)
        _arm.update(fx=fx, slot=c.slot, tries=0, hit=None, formation=formation, ids=ids, david=david)
    try:
        rec = _orig_fixture(f, c, tier, item_effects)
        if fx and rec and _arm.get('hit') is not None:
            rec.update(fixed_id=fx['fixed_id'], timeline=_arm['timeline'])
            rec.pop('coach', None)  # scripted performance is not a user decision
            import match_session as ms
            session = ms.current.get()
            if session is not None:
                session.ask('result', f['id'], dict(score=rec['score'], stats=rec['stats'], opponent=rec['opponent'], minute=90, scripted=True))
        if c is not None and tier == 2 and rec and (rec.get('stats') or {}).get('appearances'):
            home = f['home'] == c.social_club_id
            _seen.append(dict(date=f['date'], season=int(f['id'].split(':')[0]), competition=f['competition'], club=c.social_club_id,
                              opponent=f['away'] if home else f['home'], home=home, stage=f.get('stage')))
            del _seen[:-40]
        return rec
    finally:
        if fx:
            d = ps.ctx.get('d')
            rec = dict(fixture=f['id'], date=f['date'], applied=_arm.get('hit') is not None, tries=_arm.get('tries'),
                       unsupported=[], event=fx.get('event_id'))
            d['story'].setdefault('fixed', {})[fx['fixed_id']] = rec
        _arm.clear()


def _simulate(*args, **kw):
    fx = _arm.get('fx')
    if not fx or kw.get('hero') is None:
        return _orig_sim(*args, **kw)
    from .scripted_match import apply
    res = _orig_sim(*args, **dict(kw, mode='auto', chooser=None))
    res, teams, timeline = apply(fx, res, _arm['slot'], _arm['formation'], _arm['ids'], _arm['david'])
    result = (res, teams)
    _arm.update(hit=0, tries=1, timeline=timeline)
    ps._last['r'] = result
    return result


def install():
    global _orig_fixture, _orig_sim
    if _orig_fixture is not None:
        return
    _orig_fixture, _orig_sim = comp.simulate_fixture, comp.simulate
    comp.simulate_fixture, comp.simulate = _fixture, _simulate
