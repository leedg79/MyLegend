"""Match-derived David injury and return facts, using the existing injury model."""
from datetime import date, timedelta
from random import Random
from hashlib import sha256
from .db_players import DAVID, LP

def state(d):
    return d.setdefault('story', {}).setdefault('david_health', {})

def unavailable(d, day):
    h = (d.get('story') or {}).get('david_health', {})
    return bool(h.get('until') and h['injured_on'] < day < h['until'])

def record(d, f, attrs, stats):
    st = d.get('story') or {}
    if not st.get('mode') or LP not in (f['home'], f['away']) or f['tier'] != 2 or not stats.get('minutes'):
        return
    day = f['date']
    h = state(d)
    if h.get('until'):
        if day >= h['until'] and not h.get('returned_on'):
            h.update(returned_on=day, return_rating=stats.get('rating_sum', 0))
        return
    if not ('2019-03-01' <= day < '2019-07-01') or st.get('events', {}).get('LP01d', {}).get('state') != 'completed':
        return
    import injury_engine as ie
    r = Random(int.from_bytes(sha256(('david:'+f['id']).encode()).digest()[:8], 'big'))
    if not {'stamina','recovery'} <= attrs.keys():
        return
    hazard = ie.season_hazard(37, attrs['stamina'], attrs['recovery'])
    if r.random() < ie.activity_p('match', hazard, 0, 0, 1, stats['minutes']):
        inj = ie.draw(r, 'match', 0, {}, 37, attrs['recovery'])
        h.update(injured_on=day, until=(date.fromisoformat(day)+timedelta(days=inj['days'])).isoformat(), injury=inj)
