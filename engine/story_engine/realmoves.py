"""Real transfers of the story (story_ext/real_moves.json), story-mode saves only.

- pin: the listed player cannot be signed by any club until the date (Messi stays at Barcelona in 2021)
- moves: on the first market update on or after the date the player joins the club. The fee is the player's
  current market value in the transfer world (the game's own formula); the buying club pays it, the selling
  club receives it, exactly like an ordinary deal. Done once; recorded in the transfer news.
- notices: dated story notices (injury, award) appended to the story notice feed.
Normal (non-story) saves are never touched: install() hooks npc_market but returns at once without d['story'].
"""
from datetime import date

import npc_market as nm


def _cfg():
    from .loader import catalog
    return getattr(catalog(), 'real_moves', None) or {}


def pins(d, day):
    if not (d.get('story') or {}).get('mode'):
        return set()
    from .db_players import DAVID, RECRUITS, ids
    done = d['story'].get('real_moves', {})
    return ({p['player'] for p in _cfg().get('pin') or [] if day <= date.fromisoformat(p['until'])}
            | ({DAVID} | {p for p in RECRUITS if p not in done}) & ids())


def apply(d, w, day, moves=None):
    """Run due forced moves in world w (already loaded). Returns the new transfer-news rows."""
    st = d.get('story') or {}
    if not st.get('mode'):
        return []
    done = st.setdefault('real_moves', {})
    rows = []
    for mv in (moves if moves is not None else _cfg().get('moves') or []):
        pid = mv['player']
        if pid in done or day < date.fromisoformat(mv['date']):
            continue
        p = w.players.get(pid)
        buyer = w.clubs.get(mv['to'])
        if p is None or buyer is None:
            done[pid] = dict(state='missing', date=day.isoformat())
            continue
        if p.club == mv['to']:
            done[pid] = dict(state='already', date=day.isoformat())
            continue
        seller = w.clubs.get(p.club)
        fee = round(p.value or 0)
        old = p.club
        buyer.finance.cash -= fee
        buyer.finance.transfer_budget -= fee
        if seller is not None:
            seller.finance.sale(fee)
        w.rosters[old].discard(pid)
        w.rosters[mv['to']].add(pid)
        p.club, p.last_fee, p.tier, p.request, p.sale, p.dissatisfaction = mv['to'], fee, 'first', False, 20, 0
        p.years = max(p.years or 0, 2)
        p.signed_value = p.value
        w.moved.add(pid)
        ev = dict(date=day.isoformat(), player=pid, name=p.name, source=old, destination=mv['to'], role=p.roles[0] if p.roles else None,
                  fee=fee, kind='story', weekly_wage=None)
        rows.append(ev)
        done[pid] = dict(state='moved', date=day.isoformat(), fee=fee, source=old)
    return rows


def notices(d, day):
    st = d.get('story') or {}
    if not st.get('mode'):
        return []
    seen = st.setdefault('notice_ids', [])
    out = []
    for n in _cfg().get('notices') or []:
        if n['id'] in seen or day < date.fromisoformat(n['date']):
            continue
        req = n.get('require') or {}
        if req.get('club'):
            w = nm.world(nm.state(d)['seed'], d)
            p = w.players.get(req['person'])
            if not p or p.club != req['club']:
                seen.append(n['id'])
                continue
        seen.append(n['id'])
        out.append(dict(id=n['id'], date=n['date'], title='소식', lines=[dict(speaker='narration', text=n['text'])], kind='real'))
    return out


def install():
    """Wrap npc_market.advance once: pinned players skip every round, due moves run after the rounds."""
    if getattr(nm.advance, '_story', False):
        return
    orig_advance, orig_round = nm.advance, nm._run_round
    box = {}

    def run_round(w, day):
        p = box.get('pins')
        if p:
            w.moved |= p
        return orig_round(w, day)

    def advance(d, old_day, new_day):
        if not (d.get('story') or {}).get('mode'):
            return orig_advance(d, old_day, new_day)
        box['pins'] = pins(d, new_day)
        try:
            out = orig_advance(d, old_day, new_day)
        finally:
            box['pins'] = None
        st = nm.state(d)
        w = nm.world(st['seed'], d)
        rows = apply(d, w, new_day)
        if rows:
            st['events'].extend(rows)
            nm._store(w, d)
            out = list(out or []) + rows
        return out
    advance._story = True
    nm.advance, nm._run_round = advance, run_round
