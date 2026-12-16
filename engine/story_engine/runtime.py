"""Story runtime: the only module web_bridge calls.

Feature flag: everything runs only for saves started in a story mode (d['story']['mode']). A normal career gets no
'story' key at all, so old saves and new normal careers are unchanged. Events run only when listed in
story_ext/runtime.json → enabled_events (empty now: all 171 events are on hold).

Save layout (d['story'], version STORY_VERSION):
  v, mode, started, content (data fingerprint), last_tick
  events {id: {state, reason, since, at?, mode?, final?, incident?}}   pending [ids]   log [[date,id,state,reason]]
  clubs [{date, from, to}]   awards [...]   award_checked [...]   npc {}   relations {}   incidents {}
  choices {id: [{scene, choice}]}   quests {}   claims {reward_key: {...}}   route {}   fixed {}
"""
import hashlib
import json
from datetime import date

import competitions as comp

from . import cg, quests, route, roster
from . import world as W
from .loader import catalog
from .scheduler import Scheduler

STORY_VERSION = 1


def content_version(cat):
    h = hashlib.sha256()
    for eid in sorted(cat.events):
        h.update(eid.encode())
        h.update(str(cat.events[eid].get('revision')).encode())
    h.update(json.dumps(cat.runtime, sort_keys=True).encode())
    return h.hexdigest()[:10]


def active(d):
    return isinstance(d, dict) and bool((d.get('story') or {}).get('mode'))


# ------------------------------------------------------------------ start
def modes():
    cat = catalog()
    return [dict(id=k, club_id=m.get('club_id'), start_date=m.get('start_date'), status=m.get('status'),
                 hero_defaults=m.get('hero_defaults')) for k, m in cat.modes.items()]


def check_new(body, club_id):
    """Validate a story-mode request for new_career. Returns the mode dict or None (normal career)."""
    mid = body.get('story_mode')
    if not mid:
        return None
    if not catalog().has_data:
        raise ValueError('이 기기에 스토리 데이터가 없습니다 — 스토리 팩을 먼저 불러오세요')
    m = catalog().modes.get(mid)
    if not m:
        raise ValueError('스토리 모드 오류')
    if club_id != m.get('club_id'):
        raise ValueError('스토리 모드는 지정 구단에서만 시작합니다')
    return m


def start(d, c, m):
    """Called once at career creation for a story-mode save."""
    cat = catalog()
    s = c.social_state()
    s.story_restricted = True
    if m.get('start_date') and s.date.isoformat() != m['start_date']:
        raise ValueError('스토리 시작일 불일치')
    removed = []
    for ident in list(s.relationships):
        try:
            g = s.profile(ident).get('group')
        except KeyError:
            continue
        if g in set(m.get('disable_random_groups') or []):
            s.relationships.pop(ident, None)
            removed.append(ident)
    c.update_social(s)
    st = dict(v=STORY_VERSION, mode=m['id'], started=s.date.isoformat(), content=content_version(cat), last_tick=None,
              events={}, pending=[], log=[], clubs=[dict(date=s.date.isoformat(), **{'from': None, 'to': c.social_club_id})],
              awards=[], award_checked=[], npc={}, relations={}, incidents={}, choices={}, quests={}, claims={},
              route={}, fixed={}, roster={}, titles=[], removed_random=removed,
              people={p['character']: {k: p.get(k) for k in ('intimacy', 'trust', 'respect', 'status')}
                      for p in m.get('initial_people') or []})
    d['story'] = st
    tick(d, c)
    return st


def migrate(d):
    """Old saves: nothing (no story key). Story saves: fill keys added in later versions."""
    st = d.get('story') if isinstance(d, dict) else None
    if not isinstance(st, dict) or not st.get('mode'):
        return d
    for k, v in dict(events={}, pending=[], log=[], clubs=[], awards=[], award_checked=[], npc={}, relations={},
                     incidents={}, choices={}, quests={}, claims={}, route={}, fixed={}, people={}, roster={}, titles=[]).items():
        st.setdefault(k, v)
    st['v'] = max(st.get('v') or 0, STORY_VERSION)
    return d


# ------------------------------------------------------------------ weekly
def _ledger(w, st, c):
    """Record facts that would otherwise be lost later (club moves, season-end awards)."""
    today = w.today.isoformat()
    last = st['clubs'][-1]['to'] if st.get('clubs') else None
    if last != c.social_club_id:
        st.setdefault('clubs', []).append({'date': today, 'from': last, 'to': c.social_club_id})
    # NPC careers run on their own calendar (characters/<id>.json job_timeline: [{from: 'YYYY-MM', key, value}])
    month = today[:7]
    for cid, ch in w.cat.characters.items():
        for step in ch.get('job_timeline') or []:
            if isinstance(step, dict) and step.get('key') and step.get('from') and month >= step['from']:
                cur = st.setdefault('npc', {}).setdefault(cid, {})
                if cur.get(step['key']) != step.get('value') and step.get('from') >= cur.get('_since_' + step['key'], ''):
                    cur[step['key']] = step.get('value')
                    cur['_since_' + step['key']] = step['from']
    hero = (w.d.get('profile') or {}).get('hero_id')
    import player_stats as ps
    for key, s in sorted((w.d.get('competitions') or {}).get('seasons', {}).items()):
        if not key.startswith('E'):
            continue
        for club in {x['to'] for x in st.get('clubs', [])}:
            code = w.league_of(s, club)
            if not code:
                continue
            tag = f'{s["year"]}:{code}:{club}'
            if tag in st['award_checked']:
                continue
            done, last_day = w.league_done(s, code)
            if not done:
                continue
            st['award_checked'].append(tag)
            rows = ps.state(w.d)['seasons'].get(str(s['year']), {}).get(code, {})
            me = rows.get(hero)
            if me and me[ps.CLUB] == club and me[ps.GOALS] > 0 and all(r[ps.GOALS] <= me[ps.GOALS] for r in rows.values()):
                st['awards'].append(dict(award='league_top_scorer', tier=int(code[-1]), club=club, season=s['year'],
                                         goals=me[ps.GOALS], date=last_day))


def _titles(cat, w, st):
    """Titles from fixed matches (e.g. copa_final hat-trick → '어린왕자' only if the final is actually won)."""
    for fx in cat.fixed:
        t = fx.get('title')
        rec = (st.get('fixed') or {}).get(fx.get('fixed_id'))
        if not t or not rec or rec.get('title_result'):
            continue
        if not rec.get('applied'):
            rec['title_result'] = 'failed:no_fixed_result'
            continue
        year = rec['fixture'].split(':')[0]
        s = w.season_rows(f'E{year}') or {}
        code = rec['fixture'].split(':')[1]
        winner = (s.get('cups', {}).get(code) or {}).get('winner')
        if not winner:
            continue
        club = (fx.get('trigger') or {}).get('club_id')
        if winner == club:
            st.setdefault('titles', []).append(dict(id=t['id'], name=t['name'], date=w.today.isoformat(), source=fx['fixed_id']))
            rec['title_result'] = 'won'
        else:
            rec['title_result'] = 'failed:not_won'


def roster_rows(d):
    if not active(d):
        return {}
    return roster.rows(catalog(), d['story'])


def player_card(d, pid, years_passed=0):
    if not active(d):
        return None
    return roster.card(catalog(), d['story'], pid, years_passed)


def tick(d, c):
    """Weekly update after the career advanced. Returns a short report (also stored for the UI)."""
    if not active(d):
        return None
    cat = catalog()
    st = d['story']
    w = W.World(d, c, cat, st)
    if st.get('last_tick') != w.today.isoformat():
        # facts dated after window_from are "this week"; repeated ticks on the same day keep the same window
        st['window_from'] = st.get('last_tick')
    _ledger(w, st, c)
    rstate = route.tick(cat, w, st, d, c)
    joined = roster.tick(cat, w, st)
    from . import db_players
    db_players.sync(d, w)
    _titles(cat, w, st)
    sch = Scheduler(cat, w, st)
    changed = sch.run()
    paid = quests.tick(cat, w, st, c)
    try:
        from . import notices as NT, realmoves as RM
        new = RM.notices(d, w.today) + NT.build(cat, w, st, d)
    except Exception as e:          # a broken notice never blocks the week
        new = []
        st['notice_error'] = str(e)[:200]
    if new:
        st.setdefault('notices', []).extend(new)
        del st['notices'][:-60]
    fr = cat.story_rules.get('free_romance_after')
    if fr and not st.get('free_romance') and (st.get('events') or {}).get(fr, {}).get('state') == 'completed':
        st['free_romance'] = w.today.isoformat()
    st['last_tick'] = w.today.isoformat()
    st['last_report'] = dict(date=st['last_tick'], changed=changed[-20:], paid=paid, route=rstate, roster=joined)
    return st['last_report']


# ------------------------------------------------------------------ playing an event
def _hero_name(d):
    return (d.get('career') or {}).get('name') or '주인공'


# ------------------------------------------------------------------ hero name in the scripts (V38)
# Scripts write the hero as {hero} (given name) / {herofull}; {hero:A|B} adds A after a final consonant, B after a vowel.
import re as _re
_TOK = _re.compile(r'\{(hero|herofull)(?::([^|}]*)\|([^}]*))?\}')


def hero_names(full):
    full = (full or '주인공').strip()
    if full == '주인공':
        return full, full
    hangul = all('가' <= ch <= '힣' for ch in full)
    given = full[1:] if hangul and len(full) >= 3 else full
    return full, given


def _jong(word):
    ch = (word or ' ')[-1]
    if '가' <= ch <= '힣':
        return (ord(ch) - 0xAC00) % 28
    if ch.isalpha():
        return 0 if ch.lower() in 'aeiouy' else 4      # foreign names: vowel ending reads like no final consonant
    return 0


def render(text, full, given):
    def rep(m):
        base = full if m.group(1) == 'herofull' else given
        if m.group(2) is None:
            return base
        a, b = m.group(2), m.group(3)
        j = _jong(base)
        if a == '으로' and j == 8:
            return base + '로'
        return base + (a if j else b)
    return _TOK.sub(rep, text or '')


REL_PERSON = {'CC': 'cici', 'IN': 'ines', 'VV': 'valeria'}


def _rel_ok(tags, status):
    if not tags:
        return True
    eff = status or '친구'
    return eff in tags or (status is None and None in tags)


def _pick_ok(st, pick):
    eid, cid, oid = pick.split(':')
    recs = (st.get('choices') or {}).get(eid)
    if not recs:
        return oid == '1'          # no record (played before choices existed): first branch
    return any(r.get('scene') == cid and str(r.get('choice')) == oid for r in recs)


def event_view(d, c, eid, preview=False):
    """Dialogue data of one event, one screen per tap. preview=True (review screen) never changes the save."""
    cat = catalog()
    ev = cat.events.get(eid)
    if not ev:
        raise ValueError('이벤트 없음')
    st = (d or {}).get('story') or {}
    if not preview:
        if not active(d):
            raise ValueError('스토리 모드가 아닙니다')
        if (st.get('events') or {}).get(eid, {}).get('state') != 'eligible':
            raise ValueError('지금 진행할 수 있는 이벤트가 아닙니다')
    full, given = hero_names(_hero_name(d) if d else '주인공')
    hero_age = c.social_state().age if c else None
    people = {}
    status = ((st.get('relations') or {}).get(REL_PERSON.get(eid[:2])) or {}).get('status')

    def mk(ln):
        sp = ln.get('speaker')
        if sp not in ('narration', 'extra', None) and sp not in people:
            age = hero_age if sp == 'hero' else (W.World(d, c, cat).person_age(sp) if d and c else None)
            import npc_catalogue as npc
            face_id = 'ST_PLAYER' if sp == 'hero' else (cat.characters.get(sp, {}).get('db_player_id') or npc.source_id(sp))
            if face_id == sp and npc.story_profile('ST_' + sp.upper()):
                face_id = 'ST_' + sp.upper()
            people[sp] = dict(name=cat.display_name(sp, given), portrait=cg.portrait(cat, sp, age), face_id=face_id, age=age)
        name = ln.get('name') if sp == 'extra' else (cat.display_name(sp, given) if sp else '')
        if ln.get('tag'):
            name = f'{name} · {ln["tag"]}' if name else ln['tag']
        return dict(speaker=sp, name=name, text=render(ln.get('text'), full, given), original=ln.get('original'))
    show = preview or choices_on(st, cat)
    screens = []
    if ev.get('screens'):
        for sc in ev['screens']:
            if sc.get('pick') and not preview and not _pick_ok(st, sc['pick']):
                continue
            lines = [mk(ln) for ln in sc.get('lines') or [] if preview or _rel_ok(ln.get('rel'), status)]
            ch = sc.get('choice') if show else None
            choice = dict(id=ch['id'], options=[dict(id=o['id'], text=render(o['text'], full, given),
                                                    reply=[mk(r) for r in o.get('reply') or []]) for o in ch['options']]) if ch else None
            if not lines and not choice:
                continue
            screens.append(dict(scene=sc.get('scene'), lines=lines, choice=choice, only=sc.get('only'),
                                pick=sc.get('pick') if preview else None))
    else:      # old data: one line per screen
        for s in ev.get('scenes') or []:
            for i, ln in enumerate(s.get('lines') or []):
                screens.append(dict(scene=s.get('title') if i == 0 else None, lines=[mk(ln)], choice=None, only=None))
    return dict(event_id=eid, title=render(ev.get('title'), full, given), status=ev.get('status'), mode=ev.get('mode'),
                category=ev.get('category'), cg=cg.event_cg(cat, eid), people=people, screens=screens, preview=bool(preview),
                state=(st.get('events') or {}).get(eid), declinable=bool(ev.get('declinable')),
                timeline_source=ev.get('timeline_source') if preview else None)


EFFECTS = ('set_relation', 'set_npc', 'relation_delta')


def choices_on(st, cat=None):
    """Story mode: choices are shown and free to pick; relationship numbers stay off (user decision 2026-12-16, 2nd)."""
    cat = cat or catalog()
    if st.get('free_romance'):
        return True
    return bool(cat.story_rules.get('choices', True)) if cat.story_rules else True


def _apply_effects(st, effects, today, numbers=True):
    for e in effects or []:
        t = e.get('type')
        if t == 'relation_delta' and not numbers:
            continue
        if t == 'set_relation' and e.get('person') and e.get('status') is not None:
            st['relations'][e['person']] = dict(status=e['status'], since=today)
        elif t == 'set_npc' and e.get('person') and e.get('key'):
            st['npc'].setdefault(e['person'], {})[e['key']] = e.get('value')
        elif t == 'relation_delta':
            # unconfirmed numbers stay null: only numeric values are applied
            r = st['people'].setdefault(e.get('person'), {})
            for k in ('intimacy', 'affinity', 'trust', 'respect'):
                v = e.get(k)
                if isinstance(v, (int, float)):
                    r[k] = (r.get(k) or 0) + v


def act(d, c, body):
    """POST story {action: complete|decline, event, choices:[{scene, choice}]}."""
    if not active(d):
        raise ValueError('스토리 모드가 아닙니다')
    cat = catalog()
    st = d['story']
    kind, eid = body.get('action'), body.get('event')
    if kind not in ('complete', 'decline'):
        raise ValueError('스토리 동작 오류')
    tick(d, c)       # re-check against the current state before acting
    rec = (st.get('events') or {}).get(eid) or {}
    if rec.get('state') != 'eligible':
        raise ValueError('지금 진행할 수 있는 이벤트가 아닙니다')
    ev = cat.events[eid]
    today = c.social_state().date.isoformat()
    if kind == 'decline':
        if not ev.get('declinable'):
            raise ValueError('거절할 수 없는 이벤트입니다')
        st['events'][eid] = dict(state='skipped', reason='declined', since=today, final=True)
    else:
        on = choices_on(st, cat)
        picked = (body.get('choices') or []) if on else []
        valid = {(s.get('scene_id'), ch.get('id')): ch for s in ev.get('scenes') or [] for ch in s.get('choices') or []} \
            if not ev.get('screens') else \
            {(sc['choice']['id'], o['id']): o for sc in ev['screens'] if sc.get('choice') for o in sc['choice']['options']}
        clean = []
        for p in picked:
            ch = valid.get((p.get('scene'), p.get('choice')))
            if ch is None:
                raise ValueError('선택지 오류')
            clean.append(dict(scene=p.get('scene'), choice=p.get('choice')))
            _apply_effects(st, ch.get('effects'), today, numbers=bool(cat.story_rules.get('relation_effects', True)) or bool(st.get('free_romance')))
        if clean:
            st['choices'][eid] = clean
        _apply_effects(st, ev.get('on_complete'), today, numbers=bool(cat.story_rules.get('relation_effects', True)) or bool(st.get('free_romance')))
        st['events'][eid] = dict(state='completed', reason=None, since=today, at=today)
        for g in cat.group_of.get(eid, []):
            if g.get('mode') == 'exclusive':
                st['incidents'].setdefault(g['key'], dict(event=eid, at=today))
    st.setdefault('log', []).append([today, eid, st['events'][eid]['state'], kind])
    if eid == 'S1_FREEPLAY' and kind == 'complete':
        st['freeplay'] = True
        st['relation_transition_pending'] = dict(st.get('relations') or {})
        st['ended_mode'] = st['mode']
        st['mode'] = None
        st['pending'] = []
        for q in st['quests'].values():
            if q.get('state') != 'claimed': q['state'] = 'expired'
        social = c.social_state()
        social.story_restricted = False
        c.update_social(social)
    else:
        tick(d, c)
    return st['events'][eid]


# ------------------------------------------------------------------ views
def public(d, c):
    """Small block for the main state view (only story saves)."""
    if not active(d):
        return None
    cat = catalog()
    st = d['story']
    counts = {}
    for e in cat.events:
        s = (st.get('events') or {}).get(e, {}).get('state', 'locked')
        counts[s] = counts.get(s, 0) + 1
    pend = [dict(id=e, title=cat.events[e].get('title'), mode=cat.events[e].get('mode')) for e in st.get('pending', [])]
    return dict(mode=st['mode'], started=st.get('started'), counts=counts, pending=pend,
                quests=quests.public(cat, st), route=st.get('route'), enabled=len(cat.summary()['enabled']),
                stale=st.get('content') != content_version(cat), people=story_people(d, c), titles=st.get('titles', []),
                free_romance=bool(st.get('free_romance')), choices=choices_on(st, cat),
                notices=[dict(n, lines=[dict(l, name=l.get('name') or (cat.display_name(l['speaker'], hero_names(_hero_name(d))[1]) if l.get('speaker') not in ('narration', 'extra') else ''),
                                             text=render(l.get('text'), *hero_names(_hero_name(d)))) for l in n['lines']])
                         for n in (st.get('notices') or [])[-12:]][::-1],
                roster=[dict(id=v.get('id'), name=(roster.players(cat).get(v.get('id')) or {}).get('name'), character=k, club=v.get('club'),
                            status=v.get('status')) for k, v in (st.get('roster') or {}).items()])


def story_people(d, c):
    """Story characters for the relationship map: family from the start, others after their first scene, story
    teammates while at the club. No relationship numbers in story mode (user decision 2026-12-16)."""
    cat = catalog()
    st = d['story']
    first = {}
    for p in st.get('people') or {}:
        first.setdefault(p, 'start')
    for eid, r in sorted((st.get('events') or {}).items(), key=lambda x: x[1].get('at') or ''):
        if r.get('state') != 'completed':
            continue
        ev = cat.events.get(eid) or {}
        who = set(ev.get('characters') or []) | {ln.get('speaker') for s in ev.get('scenes') or [] for ln in s.get('lines') or []}
        for p in who:
            first.setdefault(p, eid)
    jobs = {}
    for ch, r in (st.get('roster') or {}).items():
        first.setdefault(ch, 'roster')
        jobs[ch] = {'active': '팀 동료', 'coach': '코치'}.get(r.get('status'), r.get('status'))
    w = W.World(d, c, cat, st)
    out = []
    import npc_catalogue as npc
    social = d.get("career", {}).get("social", {})
    represented = {p.get("source_id") for i, p in social.get("club_people", {}).items()
                   if social.get("relationships", {}).get(i, {}).get("active")}
    for cid, src in first.items():
        ch = cat.characters.get(cid)
        if not ch or cid in ('hero', 'narration') or ch.get('real_player'):
            continue
        rel = (st.get('relations') or {}).get(cid) or {}
        if npc.source_id(cid) in represented:
            continue
        raw = npc.story_profile(npc.source_id(cid))
        profile = npc.current_profile(raw,w.today) if raw else {}
        out.append(dict(id='STORY:' + cid, character=cid, source_id=npc.source_id(cid),
                        photo_id=profile.get('photo_id'), db_name=profile.get('name'), age=profile.get('age'),
                        name=profile.get('name') or cat.display_name(cid), original=ch.get('name_original'),
                        name_ko=ch.get('name_ko'), category=ch.get('category') or '지인', role=ch.get('role'),
                        job=jobs.get(cid) or profile.get('job'), status=rel.get('status') or ((st.get('people') or {}).get(cid) or {}).get('status'),
                        since=src, portrait=cg.portrait(cat, cid, w.person_age(cid)).get('file')))
    order = ['가족', '구단', '선수', '친구', '전문가', '지인']
    out.sort(key=lambda x: (order.index(x['category']) if x['category'] in order else 9, x['name']))
    return out


def review(d=None, c=None):
    """Developer review: catalogue checks, producer mapping, unmapped list, scenario policies, CG report."""
    cat = catalog()
    w = W.World(d, c, cat) if active(d) else None
    sch = Scheduler(cat, w, d['story']) if w else None
    mapping, unmapped = [], []
    for eid, a in sorted(cat.adapter.items()):
        for sig in a.get('required_signals', []):
            b = cat.bindings.get(sig['signal_id'])
            row = dict(event=eid, signal=sig['signal_id'], requirement=sig['requirement'],
                       producer=('; '.join(x['type'] for x in b['all_of']) if b else None),
                       covers=b.get('covers') if b else None, note=b.get('note') if b else None)
            (mapping if b and b.get('covers') == 'full' else unmapped).append(row)
    conds = {}
    for a in cat.adapter.values():
        for x in a.get('all_of', []):
            conds[x['type']] = conds.get(x['type'], 0) + 1
    events = []
    for eid in sorted(cat.events):
        ev = cat.events[eid]
        rec = ((d or {}).get('story') or {}).get('events', {}).get(eid) if d else None
        events.append(dict(id=eid, title=ev.get('title'), status=ev.get('status'), mode=ev.get('mode'), category=ev.get('category'),
                           lines=sum(len(s.get('lines') or []) for s in ev.get('scenes') or []),
                           choices=sum(len(s.get('choices') or []) for s in ev.get('scenes') or []),
                           enabled=cat.enabled(eid), state=(rec or {}).get('state'), reason=(rec or {}).get('reason'),
                           excluded=(cat.adapter.get(eid) or {}).get('resolution') == 'excluded',
                           cg=len(cg.event_cg(cat, eid))))
    return dict(summary=cat.summary(), issues=cat.issues, mapping=mapping, unmapped=unmapped,
                condition_types=conds, events=events, scenarios=cat.contract.get('scenarios', []),
                rules=cat.progression.get('rules', []), alternatives=cat.progression.get('alternatives', {}),
                duplicates=cat.duplicates, cg=cg.report(cat), quests=quests.public(cat, (d or {}).get('story') or {}),
                modes=modes(), content=content_version(cat))


def diagnose(d, c, eid):
    cat = catalog()
    if eid not in cat.events:
        raise ValueError('이벤트 없음')
    if not active(d):
        return dict(event=eid, rows=[], note='스토리 모드 세이브에서만 실제 상태로 판정합니다')
    w = W.World(d, c, cat)
    sch = Scheduler(cat, w, d['story'])
    state, reason, _ = sch.evaluate(eid)
    return dict(event=eid, rows=sch.diagnose(eid), would_be=state, reason=reason, prerequisites=cat.prerequisites(eid))
