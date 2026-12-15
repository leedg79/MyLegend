"""Barcelona transfer route (routes/barcelona_transfer.json), off unless runtime routes.barcelona.enabled.

Offer: in a summer window after the club's real promotion, Barcelona makes an offer through the game's own
offer formula (career_market.make_offer — no invented fee or terms). If the hero lets it lapse, the route is
'declined' and the next summer brings a new offer (no limit). Joining another club makes the route dormant.
Results of other clubs are never touched.
"""
import career_market as cm
from . import world as W


def _summer(day):
    return day.month in (6, 7, 8)


def tick(cat, w, st, d, c):
    route = cat.routes.get('barcelona')
    cfg = ((cat.runtime.get('routes') or {}).get('barcelona') or {})
    rs = st.setdefault('route', {}).setdefault('barcelona', dict(state='idle', offers=[]))
    if not route or not cfg.get('enabled') or not st.get('mode'):
        return None
    frm, to = route['from_club'], route['to_club']
    if w.club == to:
        if rs['state'] != 'accepted':
            rs.update(state='accepted', at=w.today.isoformat())
        return 'accepted'
    if w.club != frm:
        if w.joined(frm) and rs['state'] != 'dormant':
            rs.update(state='dormant', reason='다른 구단 이적', at=w.today.isoformat())
        return rs['state']
    m = cm.market_state(d, c)
    live = (m.get('offers') or {}).get(to)
    season = W.year_for(w.today)
    if rs['state'] == 'offered':
        if not live or live.get('status') != 'offered' or not cm.market_open(c.social_state().date):
            rs.update(state='declined', at=w.today.isoformat())
            rs['offers'][-1]['outcome'] = 'lapsed'
        return rs['state']
    conds = (route.get('first_offer') or {}).get('conditions', [])
    ok = all(W.evaluate(dict(cnd, club_id=frm) if cnd.get('type') == 'promoted' else cnd, w).ok for cnd in conds)
    tried = {o['season'] for o in rs['offers']}
    if ok and _summer(w.today) and cm.market_open(c.social_state().date) and season not in tried:
        offer = cm.make_offer(d, c, to)
        if offer:
            offer['source'] = 'story_route'
            m.setdefault('offers', {})[to] = offer
            rs['offers'].append(dict(season=season, date=w.today.isoformat(), fee=offer['neg'].get('offer')))
            rs.update(state='offered', at=w.today.isoformat())
    return rs['state']
