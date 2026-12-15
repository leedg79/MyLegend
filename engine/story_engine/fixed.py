"""Fixed matches (fixed_matches.json) for story-mode saves, applied when fixed_matches.apply is on
(story_ext/overrides.json, user decision 2026-12-16). Independent of whether the linked scene event runs.
Starting on the bench, entry minute and other scorers are ignored by user decision.

How a fixed result is produced: the hero's match is played by the same match engine, trying the fixture's own
seed and then the next seeds until the engine's own result matches the requested score / hero goals /
assists / dribbles / shots on target. No numbers are written over the engine output, so every other stat stays
consistent. If no seed matches within max_tries, the match keeps its normal result (if_not_possible: skip).
The hero is only in the match when the game selected him (injured or dropped → no forced appearance).
Fields the engine cannot reproduce (starting on the bench, entry minute, named scorers) are reported.
"""
import competitions as comp
import player_stats as ps

from . import world as W

UNSUPPORTED_FIELDS = ('starts', 'enter_minute')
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
    if 'timeline' not in ignore and any(x.get('player') not in (None, 'hero') for x in fx.get('timeline') or []):
        out.append('timeline_other_scorer')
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
    if d is None or not (d.get('story') or {}).get('mode'):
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
        if fx['fixed_id'] in done:
            continue
        if trigger_ok(fx, w, f, c):
            return fx
    return None


def _fixture(f, c=None, tier=2, item_effects=None):
    fx = armed_for(f, c) if c is not None and tier == 2 else None
    if fx:
        _arm.update(fx=fx, slot=c.slot, tries=0, hit=None)
    try:
        rec = _orig_fixture(f, c, tier, item_effects)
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
                       unsupported=unsupported(fx), event=fx.get('event_id'))
            d['story'].setdefault('fixed', {})[fx['fixed_id']] = rec
        _arm.clear()


def _simulate(*args, **kw):
    fx = _arm.get('fx')
    if not fx or kw.get('hero') is None:
        return _orig_sim(*args, **kw)
    from .loader import catalog
    tries = int((catalog().runtime.get('fixed_matches') or {}).get('max_tries') or 400)
    base = kw.get('seed', 0)
    tg = targets(fx)
    first = None
    for i in range(tries):
        res = _orig_sim(*args, **dict(kw, seed=base + i * 7919))
        first = first or res
        _arm['tries'] = i + 1
        if _matches(res, _arm['slot'], tg):
            _arm['hit'] = i
            ps._last['r'] = res
            return res
    ps._last['r'] = first
    return first


def install():
    global _orig_fixture, _orig_sim
    if _orig_fixture is not None:
        return
    _orig_fixture, _orig_sim = comp.simulate_fixture, comp.simulate
    comp.simulate_fixture, comp.simulate = _fixture, _simulate
