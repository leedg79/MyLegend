"""One-way cleanup of obsolete people in imported V38 saves.

Historical event text and completed rewards are retained. No relationship with a
removed person is transferred to a different character.
"""
from social import catalogue, SocialState, EVENTS
from npc_catalogue import staff_override, available


def migrate(d):
    raw = d.get('career', {}).get('social')
    if not isinstance(raw, dict) or not raw:
        return
    s = SocialState(**raw)
    st = d.get('story') or {}
    s.story_restricted = bool(st.get('mode') and not st.get('free_relationships') and not st.get('freeplay'))
    people = catalogue()
    s.location = d['career'].get('social_country') or s.location or s.country
    loc = s.location
    # Remove only automatic initial contacts, not accepted encounters or contracts.
    if not d.get('residence_cleanup_v1'):
        protected = set(s.contracts.values()) | {v.get('id') for v in ((s.economy or {}).get('staff') or {}).values()}
        protected.update(x.get('person') for x in s.log if x.get('person'))
        for i, r in list(s.relationships.items()):
            if i in people and i not in protected and r.get('origin') == 'basic' and r.get('since') == r.get('last') and s.profile(i).get('group') != 'FAM' and s.profile(i).get('residence') != loc:
                r['active'] = False
                r['residence_blocked'] = True
        d['residence_cleanup_v1'] = True
    removed = {i for i in s.relationships if i.startswith('FAM') or
               (i not in people and i not in s.club_people and not i.startswith('PLY:'))}
    removed.update(i for i in s.relationships if i in people and not available(people[i],s))
    # Existing club slot identifiers remain compatible with staff actions. Do not
    # carry generated staff's previous relationship scores into their replacement.
    replaced = set()
    for ident, p in list(s.club_people.items()):
        new = staff_override(p)
        if new.get('source_id') and p.get('source_id') != new['source_id']:
            replaced.add(ident)
            s.club_people[ident] = new
    blocked = removed | replaced
    # Remove obsolete IDs even when the original relationship was already removed.
    blocked.update(f'FAM0{i}' for i in range(1,6))
    for i in sorted(blocked):
        old = s.relationships.pop(i,None)
        if i in replaced and old:
            s.register(i,'basic')
            s.relationships[i]['active'] = bool(old.get('active'))
    for role, i in list(s.contracts.items()):
        if i in blocked:
            del s.contracts[role]
    for key, ids in list(s.offers.items()):
        s.offers[key] = [i for i in ids if i not in blocked and i in people and available(people[i],s) and s.profile(i).get('residence') == loc and (EVENTS.get(key,('active',))[0]=='passive' or i not in s.relationships or s.relationships[i].get('residence_blocked'))]
    s.referral_offers = {i:v for i,v in s.referral_offers.items()
                         if i not in blocked and v.get('introducer') not in blocked and i in people and available(people[i],s) and s.profile(i).get('residence') == loc}
    if s.economy:
        e = s.economy
        e['staff'] = {k:v for k,v in (e.get('staff') or {}).items() if v.get('id') not in blocked}
        if (e.get('tutor') or {}).get('id') in blocked:
            e['tutor'] = {}
        for investment in (e.get('investments') or {}).values():
            if investment.get('manager') in blocked:
                investment['manager'] = None
    if d.get('life_manager') in blocked:
        d.pop('life_manager')
    w = d.get('social_world') or {}
    blocked_contacts = blocked | {i for i,r in s.relationships.items() if r.get('residence_blocked')}
    for i in sorted(blocked):
        # Old events remain in the original history log if present, but are not
        # attributed to the new occupant of a club slot.
        m = (w.get('people') or {}).pop(i,None)
        if m:
            w.setdefault('retired_people',{})[i] = m
        (d.get('rel_perf',{}).get('init') or {}).pop(i,None)
    for field, states in [('appointments',('booked',)),('inbox',('pending',)),('missions',('offered','active'))]:
        for item in w.get(field,[]):
            if item.get('person') in blocked_contacts and item.get('status') in states:
                item['status'] = 'cancelled'
    if (w.get('last') or {}).get('person') in blocked:
        w['last'] = None
    sp = d.get('skill_progress') or {}
    if (sp.get('pending') or {}).get('person') in blocked:
        sp['pending'] = None
    talk = d.get('talk_rich') or {}
    if (talk.get('pending') or {}).get('person') in blocked:
        talk['pending'] = None
    from dataclasses import asdict
    d['career']['social'] = asdict(s)
