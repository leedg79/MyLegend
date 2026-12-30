"""Browser engine. A mutation is provisional until the worker acknowledges it."""
import save_compact
from copy import deepcopy
import json
import secrets
import sqlite3
from dataclasses import asdict
from datetime import date, timedelta

import server
from world_db import read_db
import career_market as cm
import re
import competitions as comp
from economy import state as economy_state, save as economy_save
from role_growth import profile as role_profile
from scouting_bridge import refresh as refresh_scouting, public_view as scouting_view
from social import SocialState, LANG
from weekly import WeeklyCareer
import staff_world
import people_world
import talk_rich
import roles
import v36
import player_people as _pp
_pp.install()
from story_engine import runtime as story_rt
import social_world as _sw
import social_progress as social_progress
import dialogue_pack as dialogue_pack
import professional_dialogue as professional_dialogue
import unified_inbox
import npc_market
from engine import FIELDS as FIELDS_ORDER
import competitions as comp_mod
from tactics import SHAPES, BASE_GROUP
from scouting import role_score, AREAS

_state = None
_checkpoint = None
_slot_summary = None
# These sections are read-only during conversations. All other actions use
# a full checkpoint. Keep the live dict identity used by npc_market caches.
COLD = ('competitions', 'npc_market', 'pstats', 'squad_detail', 'match_fitness', 'agents_world')
SOCIAL = {'social_inbox', 'social_call', 'social_complete', 'talk_followup',
          'social_text', 'social_book', 'social_mission', 'social_bond',
          'staff', 'people', 'player_people', 'nation_meet', 'work', 'inbox_read', 'inbox_decline'}



def part_names():
    return ('core',) + COLD


def part(name):
    d = _need_state()
    if name == 'core':
        return _dump({k:v for k,v in d.items() if k not in COLD})
    if name not in COLD:
        raise ValueError('잘못된 저장 구역')
    return save_compact.encode_world({name:d[name]} if name in d else {})


def _begin(kind):
    global _checkpoint
    if _checkpoint is not None:
        raise RuntimeError('처리 중인 행동이 있습니다')
    backup = None
    if kind != 'replace':
        d = _need_state()
        backup = deepcopy({k:v for k,v in d.items() if k not in COLD})
        if kind == 'full':
            # Store large sections separately instead of duplicating the Python world.
            backup.update({k:part(k) for k in COLD if k in d})
    _checkpoint = (kind, _state, backup, _slot_summary)


def accept():
    global _checkpoint
    _checkpoint = None


def rollback():
    global _state, _slot_summary
    if _checkpoint is None:
        return
    kind, _state, backup, _slot_summary = _checkpoint
    accept()
    if kind == 'core':
        backup.update({k:_state[k] for k in COLD if k in _state})
    elif kind == 'full':
        _state.clear()
        for k in COLD:
            if k in backup:
                backup[k] = json.loads(backup[k])[k]
    if backup is not None:
        _state.clear()
        _state.update(backup)
    if kind != 'core':
        npc_market.reset()
        comp_mod.lineups.cache_clear()
        ps._lineup.cache_clear()
    _sync_story_roster(_state)


def _publish(d, kind, *, light=False):
    global _state, _slot_summary
    _state = d
    v = _view(d, light=light)
    _slot_summary = _summary(v)
    return 200, _dump({'__patch':v} if light else v), kind


# ---------------------------------------------------------------- creation data

# Position chosen on screen -> (engine role group, match slot).
# The engine plays 4-2-3-1 for AM and 4-3-3 otherwise (competitions.py), slots follow tactics.SHAPES.
POSITIONS = {
    'GK': ('GK', 0), 'CB': ('CB', 2), 'LB': ('FB', 1), 'RB': ('FB', 4),
    'DM': ('DM', 5), 'CM': ('CM', 6), 'AM': ('AM', 7),
    'LW': ('WG', 8), 'RW': ('WG', 10), 'ST': ('ST', 9),
}
# Nationality shown to the player -> social-system country code (decides language and home friends).
NATIONS = {
    '대한민국': 'KR', '일본': 'JP', '스페인': 'ES', '잉글랜드': 'EN', '스코틀랜드': 'SC',
    '독일': 'DE', '이탈리아': 'IT', '프랑스': 'FR', '네덜란드': 'NL', '포르투갈': 'PT',
    '튀르키예': 'TR', '브라질': 'PT', '아르헨티나': 'ES', '우루과이': 'ES', '멕시코': 'ES',
    '콜롬비아': 'ES', '미국': 'EN', '오스트레일리아': 'EN', '아일랜드': 'EN', '오스트리아': 'DE',
    '스위스': 'DE', '벨기에': 'FR', '세네갈': 'FR', '코트디부아르': 'FR',
}
LEAGUE_COUNTRY = {'ENG': 'EN', 'ESP': 'ES', 'GER': 'DE', 'ITA': 'IT', 'FRA': 'FR',
                  'NED': 'NL', 'POR': 'PT', 'SCO': 'SC', 'TUR': 'TR', 'KOR': 'KR'}
START_OVR = 58
BIRTH_YEAR = 2002


def _dump(obj):
    return json.dumps(obj, ensure_ascii=False, allow_nan=False, separators=(',', ':'))


def _profile(d):
    return d.get('profile') or {'hero_id': 'hero-demo'}


def _view(d, light=False):
    # Agent assignment can reuse the first world snapshot. Building its
    # own seed world first would allocate two complete player databases.
    if d.get('npc_market') and not npc_market._cache['world']:
        npc_market.world(d['npc_market']['seed'], d)
    v = server.view(d, light=light)
    from story_engine.positions import public_profile
    v['profile'] = public_profile(d)
    import coach_match
    club=d['career']['social_club_id']
    v['coach'] = dict(trust=coach_match.trust(d,club), band=coach_match.band(coach_match.trust(d,club)), labels=coach_match.LABELS, recent=[r['coach'] for r in (d['career'].get('history') or []) if r.get('coach')][-5:])
    c = WeeklyCareer(**d['career'])
    v['staff_world'] = staff_world.public(d, c)
    v['people_world'] = people_world.public(d, c)
    v['people_info'] = people_info(c, d)
    for x in v.get('relationships') or []:   # V36: show the role, keep the specialty separately
        info = v['people_info'].get(x['id'])
        if info and x.get('group') not in ('FAM', 'CLUB'):
            x['specialty'] = x.get('job')
            x['job'] = info['title']
    v['hero_areas'] = npc_market.hero_areas(c.attributes)
    _talk_view(d, c, v)
    v['ovr_hist'] = d.get('profile', {}).get('ovr_hist', [])
    v['ovr_exact'] = _ovr_float(c)
    v['skill_labels'] = _skill_progress.CATALOGUE
    if not light:
        v['leaders'] = _leaders_view(d, c)
    v['press'] = _press_report(d, c)
    if v.get('scouting') is not None:
        v['scouting']['media'] = v['press']
        v['scouting']['media_note'] = v['press'].get('summary') if v['press'] else v['scouting'].get('media_note')
    v['hero_sys'] = hs.public(d)
    v['hero_sys']['familiarity'] = hs.familiarity(d, c.social_club_id)
    v['hero_sys']['injury_days'] = c.social_state().injury_days
    v['buffs'] = _buffs(d)
    v['body'] = _body_view(d, c)
    try:
        import ui_adapter
        hl = None if light else _hero_league(d, c)
        v['ui_v4'] = ui_adapter.build(d, c, v, _player_name, hl[0] if hl else None)
    except Exception as e:  # never break the main view because of the UI adapter
        v['ui_v4'] = dict(error=str(e))
    v36.view(d, c, v)
    if story_rt.active(d):
        try:
            v['story'] = story_rt.public(d, c)
        except Exception as e:      # the story layer never breaks the main view
            v['story'] = dict(error=str(e))
    st = rp.state(d)
    v['rel_perf'] = dict(n=st['n'], week=[dict(e, name=_rel_name(c, e['person'])) for e in rp.week_summary(d, c)])
    v['rel_recent'] = {i: rp.recent_for(d, i, 5) for i in {e['person'] for e in st['log'][-200:]}}
    # Actual weekly snapshots, updated on every published state; no invented history.
    hist = d.setdefault('relation_weekly', {})
    for r in v.get('relationships', []):
        ident = r['id']
        points = hist.setdefault(ident, [])
        point = dict(week=c.week, **{k:r[k] for k in ('intimacy','trust','respect')})
        if points and points[-1]['week'] == c.week: points[-1] = point
        else: points.append(point)
        hist[ident] = [x for x in points if c.week-11 <= x['week'] <= c.week]
    v['relation_weekly'] = hist

    if not light:
        st = d.get('npc_market') or {}
        v['npc_transfers'] = dict(rev=st.get('rev', 0), rounds=st.get('rounds', [])[-1:], count=len(st.get('events', [])),
                                  recent=npc_market.recent(d, 25) if st.get('events') else [])
    v["inbox_center"]=unified_inbox.project(d,v)
    return v


# ---------------------------------------------------------------- multi-turn talk (V27)
# 첫 선택은 원래 엔진(dialogue_engine.resolve)이 관계 변화를 결정하고,
# 이어지는 두 번째 답변은 talk_rich.close가 정한 작은 보정(±0.5~1.5)만 더한다.

def _meeting_context(d,i,week,channel,appointment):
    if channel!='meeting':return None,None
    if not appointment:return None,None
    if appointment.startswith('encounter-'):
        import encounter_world
        e=encounter_world.pending(d,WeeklyCareer(**d['career']))
        if not e or e['id']!=appointment or e['person']!=i:raise ValueError('유효한 우연한 만남이 아닙니다')
        return e['activity'],e['id']
    a=next((a for a in _sw.state(d)['appointments'] if a['id']==appointment and a['person']==i and a['week']==week and a['status']=='booked'),None)
    if not a:raise ValueError('이번 주 진행 가능한 약속이 아닙니다')
    return a['topic'],a['id']


def _dialogue(d, i, channel='call', record=None,appointment=None):
    c = WeeklyCareer(**d['career'])
    s = c.social_state()
    r, m = _sw.person(_sw.state(d), s, i)
    p = s.profile(i)
    meeting_topic,appointment=_meeting_context(d,i,c.week,channel,appointment)
    # Prefer the reviewed graph engine for supported contexts; old installed packs remain fallback.
    rich=dialogue_pack.prepare_editorial(s,p,r,m,c.week,channel,meeting_topic,appointment,c.name,bool(appointment and appointment.startswith('encounter-')))
    if rich:return dict(scene='pack',rich=rich,pack_token=rich['pack_token'])
    if record:
        try:
            rich=dialogue_pack.prepare(s,p,r,m,c.week,channel,record,meeting_topic,appointment)
            if rich:return dict(scene='pack',rich=rich,pack_token=rich['pack_token'])
        except (ValueError,KeyError,TypeError):
            pass  # invalid or ineligible pack record: use existing local dialogue
    dialogue_pack.clear()
    dlg = _sw.de.prompt(p, r, m, f'{s.seed}:{c.week}:{i}')
    dlg['rich'] = talk_rich.opening(p, r, m, s, c.week, d['career'], dlg['scene'])
    return dlg



def pack_context(path):
    i,channel=path.split('/',1)[1].split('?',1)[0],_q(path).get('channel','call')
    d=_need_state();c=WeeklyCareer(**d['career']);s=c.social_state();r,m=_sw.person(_sw.state(d),s,i)
    meeting_topic,appointment=_meeting_context(d,i,c.week,channel,_q(path).get('appointment'))
    return _dump(dialogue_pack.context(s,s.profile(i),r,m,c.week,channel,meeting_topic,appointment))


def pack_dialogue(path, raw):
    i=path.split('/',1)[1].split('?',1)[0];channel=_q(path).get('channel','call')
    return 200,_dump(_dialogue(_need_state(),i,channel,raw,_q(path).get('appointment')))

def _talk_view(d, c, v):
    v['talk'] = (d.get('talk_rich') or {}).get('pending')
    v['talk_last'] = (d.get('talk_rich') or {}).get('last')


def _talk_after(d):
    w = _sw.state(d)
    e = w.get('last') or {}
    if e.get('matched'):
        d['talk_rich'] = dict(pending=None,last=None)
        return
    if not e.get('reaction') or e.get('scene') not in talk_rich.THEME:
        return
    c = WeeklyCareer(**d['career'])
    s = c.social_state()
    i = e['person']
    p = s.profile(i)
    r, m = _sw.person(w, s, i)
    f = talk_rich.follow(p, r, m, s, c.week, e['scene'], e['reaction'], e['id'])
    # 기록에 남는 반응도 인물의 말투로 바꾼다.
    for ev in m['events']:
        if ev.get('id') == e['id']:
            ev['engine_text'] = ev.get('text')
            ev['text'] = f['react']
    w['last']['text'] = f['react']
    opening = None
    try:
        opening = talk_rich.opening(p, r, m, s, c.week, d['career'], e['scene'])
    except Exception:
        pass
    d['talk_rich'] = dict(pending=dict(person=i, name=p['name'], event=e['id'], scene=e['scene'], reaction=e['reaction'],
                                       user=_user_line(opening, e), react=f['react'], question=f['question'],
                                       choices=f['choices'], good=f['good']), last=None)


def _user_line(opening, e):
    if opening:
        for ch in opening['choices']:
            if ch['id'] == str(e.get('choice')):
                return ch['label']
    return e.get('user')


def _talk_followup(d, body):
    t = d.get('talk_rich') or {}
    pend = t.get('pending')
    if not pend:
        raise ValueError('이어갈 대화가 없습니다')
    if body.get('event', pend['event']) != pend['event']:
        raise ValueError('대화가 변경되었습니다. 다시 열어 주세요.')
    tone = body.get('tone')
    if tone not in talk_rich.TONES:
        raise ValueError('대화 선택 오류')
    c = WeeklyCareer(**d['career'])
    s = c.social_state()
    w = _sw.state(d)
    p = s.profile(pend['person'])
    r, m = _sw.person(w, s, pend['person'])
    line, delta = talk_rich.close(p, r, m, s, c.week, tone, pend['good'], pend['event'])
    _sw.change(r, **delta)
    said = next((ch['label'] for ch in pend['choices'] if ch['id'] == tone), '')
    for ev in m['events']:
        if ev.get('id') == pend['event']:
            ev['follow'] = dict(user=said, text=line, tone=tone, delta=delta)
    c.update_social(s)
    d['career'] = asdict(c)
    d['talk_rich'] = dict(pending=None, last=dict(person=pend['person'], name=pend['name'], user=said, text=line, delta=delta))


def _player_name(pid, club):
    if pid == (_state or {}).get('profile', {}).get('hero_id'):
        return WeeklyCareer(**_state['career']).name
    for row in cm.roster(club) if club else []:
        if row[0] == pid:
            return row[1]
    if pid not in _NAME_CACHE:
        with read_db(server.DB) as db:
            r = db.execute('select name from player where id=?', (pid,)).fetchone()
        _NAME_CACHE[pid] = r[0] if r else pid
    return _NAME_CACHE[pid]


_NAME_CACHE = {}


def _nation_view(d, tid):
    """National team page: manager, formation, starting XI (same pick rule as the match) and the rest of the squad."""
    import national_team as nt
    from tactics import SHAPES
    from scouting import role_key as _rk
    from role_growth import role_key as shape_role
    c = WeeklyCareer(**d['career'])
    day = str(c.social_state().date)
    mgr = nt.manager(tid)
    pool = nt.roster(d, c, tid, day)
    hero = d.get('profile', {}).get('hero_id', 'hero-demo')
    used, xi = set(), []
    for slot, r, _ in SHAPES[mgr['formation']]:
        cand = [p for p in pool if p['id'] not in used and shape_role(r) in p['roles']] or [p for p in pool if p['id'] not in used and ('GK' in p['roles']) == (r == 'GK')]
        if not cand:
            continue
        p = max(cand, key=lambda p: p['evaluation'])
        used.add(p['id'])
        xi.append(dict(slot=slot, role=r, id=p['id'], name=p['name'], age=p['age'], score=round(p['evaluation'], 1), hero=p['id'] == hero))
    rest = sorted((p for p in pool if p['id'] not in used), key=lambda p: -p['evaluation'])
    row = lambda p: dict(id=p['id'], name=p['name'], age=p['age'], roles=list(p['roles']), score=round(p['evaluation'], 1), hero=p['id'] == hero)
    t = mgr.get('tactic') or {}
    return dict(id=tid, name=nt.country_name(tid), manager=mgr['name'], formation=mgr['formation'], style=mgr.get('style'),
                tactic=dict(mentality=t.get('mentality'), buildup=t.get('buildup'), width=t.get('width'), press=t.get('press'), tempo=t.get('tempo')),
                lineup=xi, bench=[row(p) for p in rest[:9]], reserves=[row(p) for p in rest[9:]], hero_in_squad=any(p['id'] == hero for p in pool), olympic=tid.startswith('U23'))


def _leaders_view(d, c):
    hl = _hero_league(d, c)
    if not hl:
        return None
    code = hl[0]
    seasons = [k for k, comps in ps.state(d)['seasons'].items() if code in comps]
    if not seasons:
        return dict(code=code, season=None, goals=[], assists=[], dribbles=[])
    season = max(seasons, key=int)
    ps.ctx['hero_id'] = _profile(d)['hero_id']
    out = ps.leaders(d, season, code, 5)
    names = {k: x['name'] for k, x in cm.clubs().items()}
    for key in ('goals', 'assists', 'dribbles'):
        for r in out[key]:
            r['name'] = _player_name(r['id'], r['club'])
            r['club_name'] = names.get(r['club'], r['club'])
    out.update(code=code, season=int(season))
    return out


def _career_rows(d, pid):
    names = {k: x['name'] for k, x in cm.clubs().items()}
    rows = ps.career(d, pid)
    for r in rows:
        r['club_name'] = names.get(r['club'], r['club'])
    return rows


def _years_passed(d):
    return max(0, comp_mod.year_for(date.fromisoformat(d['career']['social']['day'])) - 2018) if d else 0


def tactics():
    """Formation and starting XI the engine uses for the hero's club matches."""
    d = _need_state()
    c = WeeklyCareer(**d['career'])
    formation = '4231' if c.position == 'AM' else '433'
    tier = cm.market_state(d, c)['tier']
    pool = [(ident, name, positions.split(','), dict(zip(FIELDS_ORDER, attrs)))
            for ident, name, _, _, t, positions, attrs in cm.roster(c.social_club_id) if t == ('youth', 'reserve', 'first')[tier]]
    slots, used = [], set()
    for i, (position, role, lane) in enumerate(SHAPES[formation]):
        if i == c.slot:
            slots.append(dict(position=position, role=role, lane=lane, id=_profile(d)['hero_id'], name=c.name, hero=True))
            continue
        cand = [x for x in pool if x[0] not in used and any(k in x[2] for k in (position, role, BASE_GROUP.get(role, role)))]
        if not cand:
            slots.append(dict(position=position, role=role, lane=lane, id=None, name='(생성 선수)', hero=False))
            continue
        best = max(cand, key=lambda x: role_score_attrs(x[3], role))
        used.add(best[0])
        slots.append(dict(position=position, role=role, lane=lane, id=best[0], name=best[1], hero=False))
    return dict(formation=formation, tier=('youth', 'reserve', 'first')[tier], club=c.social_club_id, slots=slots,
                note='엔진 규칙: 주인공이 AM이면 4-2-3-1, 그 외 4-3-3. 선발은 해당 단계 선수 중 역할 점수 순. 구단별 감독 전술은 아직 없음.')


# ---------------------------------------------------------------- engine hooks for staff interactions
# 출전 약속(감독)은 선발 판정을, 이적 요청은 타 구단 탐색 확률을 바꾼다. 원본 모듈은 그대로 두고 감싼다.
_original_selection = cm.selection
_original_discovery = cm.discovery_probability


def _selection_with_promise(d, c):
    tier, selected = _original_selection(d, c)
    from story_engine.s1 import CLUB, callup_due
    if callup_due(d, c):
        market = cm.market_state(d, c)
        if tier < 2:
            market['events'].append({'week': c.week, 'text': '스토리 1군 콜업'})
        tier = market['tier'] = 2
        selected = market['selected'] = not c.social_state().injured
    if not selected and staff_world.promise_active(d, c) and not c.social_state().injured:
        selected = True
        cm.market_state(d, c)['selected'] = True
    return tier, selected


def _discovery_with_request(*args, **kwargs):
    p = _original_discovery(*args, **kwargs)
    if _state is not None:
        c = WeeklyCareer(**_state['career'])
        if staff_world.request_active(_state, c):
            p *= 2
        if people_world.probe_active(_state, c):
            p *= 1.5
    return p


cm.selection = _selection_with_promise
cm.discovery_probability = _discovery_with_request

# 이적시장이 돌기 시작하면 경기 선발·선수단 비교·구단 화면이 현재 소속을 쓰도록 roster를 바꿔 끼운다.
_original_roster = cm.roster


def _roster_now(club):
    if npc_market.has_moves(_state):
        rows = npc_market.roster_rows(_state, club)
    else:
        rows = _original_roster(club)
    extra = _story_rows.get(club)
    from story_engine.db_players import filter_rows
    return filter_rows(_state or {}, list(rows) + extra if extra else rows)


# V37: fictional story players (story-mode saves only) are added to their club's roster.
_story_rows, _story_sig = {}, ()


def _sync_story_roster(d):
    """Refresh the story-player rows for the current save; clear roster caches only when they change."""
    global _story_rows, _story_sig
    # No loaded career is a valid state (boot, failed creation, rollback).
    d = d if isinstance(d, dict) else {}
    try:
        rows = story_rt.roster_rows(d) if story_rt.active(d) else {}
    except Exception:
        rows = {}
    sig = tuple(sorted((k, tuple(r[0] for r in v)) for k, v in rows.items()))
    sig = (sig, (d.get('npc_market') or {}).get('rev', 0), bool((d.get('story') or {}).get('mode')), bool(((d.get('story') or {}).get('npc') or {}).get('david_miku', {}).get('retired')))
    if sig != _story_sig:
        _story_rows, _story_sig = rows, sig
        comp_mod.lineups.cache_clear()
        cm.competitor_scores.cache_clear()
        try:
            ps._lineup.cache_clear()
        except NameError:
            pass


cm.roster = _roster_now
comp_mod.roster = _roster_now

import player_stats as ps
import skill_progress as _skill_progress
import hero_systems as hs
import relation_perf as rp
import media_rich
import media_world as _mw
import scouting_bridge as _scb

# 기사·SNS는 media_rich가 주간 진행 끝에 만든다(외부 AI 없이 상황별 문장 풀)
_mw.advance = lambda *a, **k: None
_mw.public = media_rich.public
import reward_growth as _rg
import social_world as _social_world
ps.install()
import story_engine.fixed as _story_fixed
_story_fixed.install()     # fixed story matches: inactive unless story runtime enables them
import story_engine.realmoves as _story_moves
_story_moves.install()     # real transfers of the story: story-mode saves only

# 스킬·컨디션은 장비 효과와 같은 통로(경기 중 능력치 보정)로 들어간다.
_orig_effects = _rg.effects
_orig_multiplier = _rg.multiplier
_orig_change = _social_world.change


def _effects_with_hero(d):
    out = dict(_orig_effects(d))
    extra, _ = hs.effects(d)
    for k, v in extra.items():
        out[k] = out.get(k, 0) + v
    return out


def _multiplier_with_focus(d, start, days=7):
    return _orig_multiplier(d, start, days) * hs.axp_multiplier(d)


def _change_with_bonus(r, **kw):
    # 사람마다 다른 관계 탄성(반응 크기 × 긍정/부정 탄력, 0.5~2배)과 매번 다른 효과 크기(0.5~1.5배)
    kw = rp.elastic(r, kw)
    if _state is not None:
        bonus = hs.relation_bonus(_state)
        if bonus != 1:
            kw = {k: (v * bonus if k in ('intimacy', 'trust') and v > 0 else v) for k, v in kw.items()}
    return _orig_change(r, **v36.limit_change(r, kw))


_rg.effects = _effects_with_hero
_rg.multiplier = _multiplier_with_focus
_social_world.change = _change_with_bonus


def _buffs(d):
    from item_shop import CATALOG
    parts = {}
    for key in _rg.state(d)['equipped'].values():
        for k, v in CATALOG.get(key, {}).get('effects', {}).items():
            if v:
                parts.setdefault(k, []).append(('장비 ' + CATALOG[key]['name'], v))
    for k, lst in hs.effects(d)[1].items():
        parts.setdefault(k, []).extend(lst)
    return parts


def _progress_poster():
    try:
        import js
        from pyodide.ffi import to_js
    except ImportError:
        return None

    def post(done, total):
        js.postMessage(to_js({'type': 'matchprogress', 'done': done, 'total': total}, dict_converter=js.Object.fromEntries))
    return post


def _hero_league(d, c):
    tier = cm.market_state(d, c)['tier']
    league = cm.clubs().get(c.social_club_id, {}).get('league')
    if not league:
        return None
    # 승강으로 리그가 바뀐 경우를 반영: 현재 시즌 대진의 소속 리그를 우선(competitions.public과 같은 규칙)
    try:
        today = c.social_state().date
        seasons = (d.get('competitions') or {}).get('seasons') or {}
        cur = seasons.get(f'K{today.year}' if league == 'KOR1' else f'E{comp_mod.year_for(today)}')
        if cur:
            league = next((k for k, ts in cur['members'].items() if c.social_club_id in ts), league)
    except Exception:
        pass
    return (league if tier == 2 else f"{league} : {'U19' if tier == 0 else 'RES'}", tier)


def _ovr_float(c):
    role = c.position or SHAPES['433'][c.slot][1]
    return round(comp_mod.role_score(c.attributes, role), 2)


def _ovr_mark(d):
    c = WeeklyCareer(**d['career'])
    hist = d['profile'].setdefault('ovr_hist', [])
    point = [c.week, c.social_state().date.isoformat(), _ovr_float(c)]
    if hist and hist[-1][0] == point[0]:
        hist[-1] = point
    else:
        hist.append(point)


def _sync_hero(d):
    # 주인공 기록은 주인공 경기 기록(career.history) 하나로 맞춘다(업데이트 전 경기 포함)
    if isinstance(d, dict) and d.get('profile', {}).get('hero_id') and 'career' in d:
        ps.sync_hero(d, d['profile']['hero_id'], d['career'].get('history'))


GRADES = [(97, 'S'), (92, 'A+'), (85, 'A'), (77, 'A-'), (68, 'B+'), (58, 'B'), (48, 'B-'), (38, 'C+'), (28, 'C'), (18, 'C-'), (8, 'D+'), (0, 'D')]


def _grade(x):
    return next(g for t, g in GRADES if x >= t)


_PRESS_CACHE = {}


def _press_report(d, c):
    """Press scouting of the hero: compared with players of a similar age in the hero's league this season."""
    hl = _hero_league(d, c)
    if not hl:
        return None
    code = hl[0]
    all_seasons = ps.state(d)['seasons']
    hid = _profile(d)['hero_id']
    base = code.partition(' : ')[0]
    if not any(hid in r for comps in all_seasons.values() for r in comps.values()):
        return dict(summary='시즌 기록이 쌓이면 언론 평가가 나옵니다.', lines=[], grade_now=None, grade_future=None)
    latest = max(all_seasons, key=int)
    # 새 시즌이 막 시작돼 3경기 미만이면 직전 시즌 기록으로 평가. 대회 코드가 달라도 같은 리그의 주인공 기록을 찾음.
    pick = None
    short = None
    for season in sorted(all_seasons, key=int, reverse=True):
        comps = all_seasons[season]
        suffix = code.partition(' : ')[2]
        cands = [k for k, r in comps.items() if hid in r and k.partition(' : ')[2] == suffix and re.fullmatch(r'[A-Z]{3}\d', k.partition(' : ')[0])]
        cands = [k for k in cands if k.partition(' : ')[0] == base] or cands
        if not cands:
            continue
        k = code if code in cands else max(cands, key=lambda x: comps[x][hid][ps.APPS])
        apps = comps[k][hid][ps.APPS]
        if apps >= 3 and sum(1 for r in comps[k].values() if r[ps.APPS] >= 3) >= 8:
            pick = (season, k)
            break
        if short is None and season == latest:
            short = apps
    if pick is None:
        n = short if short is not None else 0
        return dict(summary=f'출전 3경기 이상부터 언론 평가가 나옵니다. (이번 시즌 {n}경기)', lines=[], grade_now=None, grade_future=None, league=code)
    season, code = pick
    rows = all_seasons[season][code]
    key = (season, code, len(rows), c.week)
    if key in _PRESS_CACHE:
        return _PRESS_CACHE[key]
    hero = rows.get(hid)
    years = _years_passed(d)
    ages = {}
    for club_id in {r[ps.CLUB] for r in rows.values()}:
        for row in cm.roster(club_id) if club_id else []:
            ages[row[0]] = row[3] + years
    ages[hid] = c.age
    def met(r):
        apps = max(1, r[ps.APPS])
        return (r[ps.RATING] / 10 / apps, (r[ps.GOALS] + r[ps.ASSISTS]) / max(1, r[ps.MINS] / 90), r[ps.MINS])
    pool = [(pid, met(r)) for pid, r in rows.items() if r[ps.APPS] >= 3]
    near = [x for x in pool if abs(ages.get(x[0], c.age) - c.age) <= 2]
    peers = near if len(near) >= 8 else pool
    mine = met(hero)
    def pct(i):
        vals = [m[i] for pid, m in peers if pid != hid]
        if not vals:
            return 50
        return round(100 * (sum(1 for v in vals if v < mine[i]) + .5 * sum(1 for v in vals if v == mine[i])) / len(vals))
    pr, pg, pm = pct(0), pct(1), pct(2)
    comp_now = .5 * pr + .3 * pg + .2 * pm
    peer_age = sum(ages.get(pid, c.age) for pid, _ in peers) / max(1, len(peers))
    hist = d.get('profile', {}).get('ovr_hist') or []
    growth = (hist[-1][2] - hist[0][2]) if len(hist) > 1 else 0
    comp_future = max(0, min(100, comp_now + max(-15, min(20, (peer_age - c.age) * 8)) + max(-10, min(15, growth * 3))))
    top = lambda p: f'상위 {max(1, 100 - p)}%'
    lines = [f'평균 평점 {mine[0]:.2f} — {top(pr)}', f'90분당 공격 포인트 {mine[1]:.2f} — {top(pg)}', f'출전 시간 {int(mine[2])}분 — {top(pm)}']
    strong = max((pr, '경기력'), (pg, '결정력'), (pm, '꾸준한 출전'))[1]
    weak = min((pr, '경기력'), (pg, '공격 기여'), (pm, '출전 시간'))[1]
    summary = (f'{compname(code)} {c.age}세 전후 {len(peers)}명과 비교한 평가. 강점은 {strong}, 보완점은 {weak}. '
               f'현재 {_grade(comp_now)}, 잠재 {_grade(comp_future)}.' + ('' if season == latest else ' (새 시즌 3경기 전까지 직전 시즌 기록 기준)'))
    out = dict(league=code, season=int(season), peers=len(peers), grade_now=_grade(comp_now), grade_future=_grade(comp_future),
               lines=lines, summary=summary, pct=dict(rating=pr, ga=pg, minutes=pm))
    _PRESS_CACHE.clear()
    _PRESS_CACHE[key] = out
    return out


def compname(code):
    base, _, tier = code.partition(' : ')
    names = {'ENG1': '잉글랜드 1부', 'ENG2': '잉글랜드 2부', 'ESP1': '스페인 1부', 'ESP2': '스페인 2부', 'GER1': '독일 1부', 'GER2': '독일 2부',
             'ITA1': '이탈리아 1부', 'ITA2': '이탈리아 2부', 'FRA1': '프랑스 1부', 'FRA2': '프랑스 2부', 'NED1': '네덜란드 1부',
             'POR1': '포르투갈 1부', 'TUR1': '튀르키예 1부', 'SCO1': '스코틀랜드 1부', 'KOR1': 'K리그1'}
    return names.get(base, base) + (f' {tier}' if tier else '')


media_rich.comp_name = lambda code: compname(code)


def _hero_market_row(d):
    c = WeeklyCareer(**d['career'])
    s = c.social_state()
    e = economy_state(s)
    club = cm.clubs().get(c.social_club_id, {})
    value = (_scb.public_view(d, c).get('market') or {}).get('value') or 0
    end = (e.contract or {}).get('end_year')
    years = max(0, end - s.date.year) if end else 0
    prof = d.get('profile', {})
    return [prof.get('hero_id'), c.name, c.age, prof.get('nation', ''), c.social_club_id, club.get('name', ''), club.get('league', ''),
            c.position, round(value), round((e.annual_salary or 0) / 52), years, cm.market_state(d, c)['tier']]


def _rel_name(c, ident):
    try:
        return c.social_state().profile(ident)['name']
    except KeyError:
        return ident


def _ensure_rel(d):
    if not isinstance(d, dict) or 'career' not in d:
        return
    c = WeeklyCareer(**d['career'])
    s = c.social_state()
    if rp.ensure_init(d, s):
        c.update_social(s)
        d['career'] = asdict(c)


def _advance_with_stats(d, body):
    c = WeeklyCareer(**d['career'])
    _s0 = c.social_state()
    _m0 = cm.market_state(d, c)
    _e0 = economy_state(_s0)
    rel_before = dict(tier=_m0['tier'], club=c.social_club_id, fame=_s0.fame, injured=_s0.injured,
                      ovr=rp.after_ovr(d) or None, hist=len(c.history or []),
                      offers=len(_m0.get('offers') or []), contract=(_e0.contract or {}).get('end_year'), ads=len(_e0.ads or []),
                      debuted=any(x.get('tier') == 2 and (x.get('stats') or {}).get('appearances') for x in c.history or []),
                      scored=any((x.get('stats') or {}).get('goals') for x in c.history or []))
    _sync_story_roster(d)
    before = date.fromisoformat(d['career']['social']['day'])
    end = before + timedelta(days=7)
    rev = (d.get('npc_market') or {}).get('rev', 0)
    if rev != ps.ctx['rev']:
        comp_mod.lineups.cache_clear()
    ps.ctx.update(d=d, hero_id=_profile(d)['hero_id'], hero_league=_hero_league(d, c), rev=rev,
                  progress=_progress_poster(), done=0)
    ps.ctx['total'] = ps.engine_count(d, str(end)) + 1
    try:
        npc_market.advance(d, before, end)
        _sync_story_roster(d)
        ps.ctx['rev'] = (d.get('npc_market') or {}).get('rev', 0)
        d = server.mutate(d, 'advance', body)
    finally:
        ps.ctx['d'] = None
    c = WeeklyCareer(**d['career'])
    fam_before = hs.familiarity(d, c.social_club_id)
    if d.get('last'):
        hs.after_week(d, c, d['last'], before, date.fromisoformat(d['career']['social']['day']))
        d['career'] = asdict(c)
    if (d.get('body') or {}).get('last_week'):
        d['body']['last_week']['familiarity'] = dict(before=round(fam_before, 4), after=round(hs.familiarity(d, c.social_club_id), 4))
    _sync_hero(d)
    _ovr_mark(d)
    c = WeeklyCareer(**d['career'])
    rel_before['tier_after'] = cm.market_state(d, c)['tier']
    _ensure_rel(d)
    c = WeeklyCareer(**d['career'])
    rp.weekly(d, c, rel_before, date.fromisoformat(d['career']['social']['day']),
              (c.history or [])[rel_before['hist']:], d.get('last') or {})
    d['career'] = asdict(c)
    _media_week(d, rel_before)
    import query_v35 as qv
    qv.record_month(d, WeeklyCareer(**d['career']), _month_breakdown.pop('last', None))
    import ui_adapter
    c = WeeklyCareer(**d['career'])
    try:
        value = (scouting_view(d, c) or {}).get('market', {}).get('value')
    except Exception:
        value = None
    ui_adapter.record_month(d, c, value)
    c = WeeklyCareer(**d['career'])
    v36.after_week(d, c)
    d['career'] = asdict(c)
    if story_rt.active(d):          # story saves only (feature flag); normal careers skip this entirely
        c = WeeklyCareer(**d['career'])
        story_rt.tick(d, c)
        d['career'] = asdict(c)
        _sync_story_roster(d)
    return d


def _media_week(d, before):
    c = WeeklyCareer(**d['career'])
    s = c.social_state()
    m = cm.market_state(d, c)
    e = economy_state(s)
    week = (c.history or [])[before['hist']:]
    club = cm.clubs().get(c.social_club_id, {})
    info = dict(matches=week, nt=d.pop('nt_news', []), tier_before=before['tier'], tier_after=m['tier'],
                injury_days=s.injury_days if s.injured and not before['injured'] else 0,
                offers_new=len(m.get('offers') or []) > before['offers'],
                contract_new=bool(e.contract) and (e.contract or {}).get('end_year') != before['contract'],
                sponsor_new=len(e.ads or []) > before['ads'],
                debut=not before['debuted'] and any(x.get('tier') == 2 and (x.get('stats') or {}).get('appearances') for x in week),
                first_goal=not before['scored'] and any((x.get('stats') or {}).get('goals') for x in week))
    media_rich.weekly(d, c, info, club.get('name', ''), club.get('league', ''))

# ---------------------------------------------------------------- people categories
GROUP_CATEGORY = {
    'FAM': '가족', 'FRD': '친구', 'CLUB': '구단', 'PLY': '선수',
    'AGT': '전문가', 'DOC': '전문가', 'LAW': '전문가', 'TUT': '전문가', 'MED': '전문가', 'BIZ': '전문가',
    'ACT': '지인', 'MOD': '지인', 'SNG': '지인', 'SPM': '지인', 'SPF': '지인', 'WFC': '지인', 'CIV': '지인',
}
def _agent_grade(d, ident):
    try:
        import agents_world
        return agents_world.grade_of(d, ident)
    except Exception:
        return None


GROUP_TITLE = {'AGT': '에이전트', 'LAW': '법률', 'TUT': '언어 교사', 'DOC': '의료·재활', 'MED': '미디어', 'BIZ': '사업',
               'ACT': '배우', 'MOD': '모델', 'SNG': '가수', 'SPM': '스포츠 선수', 'SPF': '스포츠 선수', 'WFC': '여자축구 선수'}


def _family_title(p, hero_age):
    diff, male = p['age'] - hero_age, p.get('sex') == 'M'
    if diff >= 40:
        return '할아버지' if male else '할머니'
    if diff >= 18:
        return '아버지' if male else '어머니'
    if diff > 0:
        return '형' if male else '누나'
    return '남동생' if male else '여동생'


MOOD_LABEL = [('화남', 'anger', 25), ('서운함', 'hurt', 25), ('기분 좋음', 'positive', 25)]


def _mood(m):
    e = (m or {}).get('emotion') or {}
    label = '평온'
    top = max(((lbl, e.get(k, 0)) for lbl, k, _ in MOOD_LABEL), key=lambda x: x[1], default=('평온', 0))
    if top[1] >= 15:
        label = top[0]
    return dict(label=label, anger=round(e.get('anger', 0), 1), hurt=round(e.get('hurt', 0), 1),
                positive=round(e.get('positive', 0), 1), offenses=e.get('offenses', 0))


def people_info(c, d=None):
    s = c.social_state()
    mem = (d or {}).get('social_world', {}).get('people', {})
    names = {k: x['name'] for k, x in cm.clubs().items()}
    out = {}
    for ident, rel in s.relationships.items():
        try:
            p = s.profile(ident)
        except KeyError:
            continue
        group = p.get('group', '')
        category = GROUP_CATEGORY.get(group, '지인')
        if group == 'FAM':
            title, sub = _family_title(p, s.age), p['job']
        elif group == 'CLUB':
            club_id = ident.split(':')[1]
            title, sub = p['job'], names.get(club_id, '')
        elif group == 'PLY':
            title, sub = '축구선수', p.get('club_name') or ''
        else:
            title, sub = roles.label(p, _agent_grade(d, ident))
            if not sub:
                sub = GROUP_TITLE.get(group, '')
        stage = '업무 관계' if group == 'CLUB' else ('' if group == 'FAM' else rel.get('status', ''))
        out[ident] = dict(category=category, title=title, sub=sub, stage=stage, age=p.get('age'), sex=p.get('sex'), country=p.get('country'), nation=p.get('nation'),
                          club=ident.split(':')[1] if group == 'CLUB' else None, mood=_mood(mem.get(ident)),
                          face_id=p.get('source_id') or p.get('id') or ident, mbti=p.get('mbti'), group=group, elastic=rp.describe_elastic(rel.get('elastic')))
    return out


def options():
    """Choices for the creation screen."""
    return {'positions': list(POSITIONS), 'nations': list(NATIONS), 'birth_year': BIRTH_YEAR}


def _check_birthday(text):
    day = date.fromisoformat(text)
    if day.year != BIRTH_YEAR:
        raise ValueError('생년은 2002년으로 고정입니다')
    return day.isoformat()


def _number(body, key, low, high):
    value = body.get(key)
    if type(value) not in (int, float) or not low <= value <= high:
        raise ValueError(f'{key} 값 오류')
    return value


def new_career_state(body):
    from story_engine.positions import validate_new
    validate_new(body)
    name = str(body.get('name', '')).strip()[:24]
    if not name:
        raise ValueError('이름을 입력하세요')
    nation = body.get('nation')
    if nation not in NATIONS:
        raise ValueError('국적 오류')
    pos1, pos2 = body.get('pos1'), body.get('pos2') or body.get('pos1')
    if pos1 not in POSITIONS or pos2 not in POSITIONS:
        raise ValueError('포지션 오류')
    club_id = body.get('club')
    club = cm.clubs().get(club_id)
    if not club or club['league'] not in comp_leagues():
        raise ValueError('구단 오류')
    birthday = _check_birthday(str(body.get('birthday', '')))
    height = _number(body, 'height', 150, 210)
    weight = _number(body, 'weight', 45, 110)
    foot_r = _number(body, 'foot_right', 1, 5)
    foot_l = _number(body, 'foot_left', 1, 5)

    hero_id = 'hero-' + secrets.token_hex(4)
    group1, slot = POSITIONS[pos1]
    group2 = POSITIONS[pos2][0]
    attributes = role_profile(hero_id, [group1, group2], START_OVR)
    free_mode = False
    custom = body.get('attrs')
    if isinstance(custom, dict) and custom:
        # 생성 화면에서 직접 정한 능력치(1~99). 미리보기 기본값과 하나라도 다르면 자유 모드
        seed = 'hero-' + str(body.get('seed', ''))[:16]
        default = role_profile(seed, [group1, group2], START_OVR)
        chosen = {}
        for k in attributes:
            try:
                chosen[k] = max(1, min(99, int(round(float(custom.get(k, default[k]))))))
            except (TypeError, ValueError):
                raise ValueError('능력치 값 오류')
        free_mode = chosen != default
        attributes = chosen
    a32 = body.get('attrs32')
    if isinstance(a32, dict) and a32:
        # 32능력치 직접 입력: 20능력치는 환산값으로 두고, 성장은 32능력치로 이어간다
        import hero32 as _h32
        seed = 'hero-' + str(body.get('seed', ''))[:16]
        default = role_profile(seed, [group1, group2], START_OVR)
        d32 = _h32.from20(default)
        chosen32 = {}
        for k in d32:
            try:
                chosen32[k] = float(max(1, min(99, int(round(float(a32.get(k, d32[k])))))))
            except (TypeError, ValueError):
                raise ValueError('능력치 값 오류')
        free_mode = any(round(chosen32[k]) != round(d32[k]) for k in d32)
        attributes = {k: max(1, min(99, int(round(v)))) for k, v in _h32.to20(chosen32).items()}
        hero_a32 = chosen32
    else:
        import hero32 as _h32
        hero_a32 = {k: float(v) for k, v in _h32.from20(attributes).items()}
    club_country = LEAGUE_COUNTRY[club['league'][:3]]
    story_mode = story_rt.check_new(body, club_id)

    c = WeeklyCareer(name=name, position=group1, slot=slot, attributes=attributes,
                     social_club_id=club_id, social_country=club_country, booster_enabled=False)
    s = SocialState(country=NATIONS[nation], location=club_country, birthday=birthday, story_restricted=bool(story_mode))
    s.initialize()
    c.update_social(s)
    s = c.social_state()
    economy_save(s, economy_state(s))
    c.update_social(s)

    if hero_a32 is not None:
        c.axp['_h32'] = dict(attrs=hero_a32, axp={k: 0. for k in hero_a32 if k not in ('weakFoot', 'leadership')}, call=str(body.get('call_name') or '').strip()[:8] or None)
    d = dict(career=asdict(c), season_start=c.attributes.copy(), tp_gains={}, last=None)
    if hero_a32 is not None:
        d['season_start32'] = dict(hero_a32)
    refresh_scouting(d, c)
    cm.tick(d, c)
    comp.advance(d, c, 0, False, c.social_state().date)
    d['profile'] = dict(hero_id=hero_id, nation=nation, birthday=birthday, height=height, weight=weight,
                        foot_right=foot_r, foot_left=foot_l, pos1=pos1, pos2=pos2,
                        start_club=club_id, schema=23, free_mode=free_mode,
                        call_name=str(body.get('call_name') or '').strip()[:8] or None)
    _ovr_mark(d)
    _ensure_rel(d)
    migrate(d)
    if story_mode:
        c = WeeklyCareer(**d['career'])
        story_rt.start(d, c, story_mode)
        d['career'] = asdict(c)
    npc_market.initialize_new(d, c.social_state().date)
    _sync_story_roster(d)
    return d


def preview(query):
    """Creation screen: default attributes for the positions, and OVR/areas for the given attributes."""
    from urllib.parse import parse_qs
    q = {k: v[0] for k, v in parse_qs(query).items()}
    pos1, pos2 = q.get('pos1'), q.get('pos2') or q.get('pos1')
    if pos1 not in POSITIONS or pos2 not in POSITIONS:
        raise ValueError('포지션 오류')
    group1, _ = POSITIONS[pos1]
    default = role_profile('hero-' + q.get('seed', '')[:16], [group1, POSITIONS[pos2][0]], START_OVR)
    attrs = default
    import hero32 as _h32
    d32 = {k: int(round(v)) for k, v in _h32.from20(default).items()}
    a32 = dict(d32)
    if q.get('attrs32'):
        raw32 = json.loads(q['attrs32'])
        a32 = {k: max(1, min(99, int(round(float(raw32.get(k, d32[k])))))) for k in d32}
        attrs = {k: max(1, min(99, int(round(v)))) for k, v in _h32.to20({k: float(v) for k, v in a32.items()}).items()}
    elif q.get('attrs'):
        raw = json.loads(q['attrs'])
        attrs = {k: max(1, min(99, int(round(float(raw.get(k, default[k])))))) for k in default}
    return dict(defaults32=d32, attrs32=a32, defaults=default, attrs=attrs, ovr=round(comp_mod.role_score(attrs, group1), 2),
                default_ovr=round(comp_mod.role_score(default, group1), 2), areas=npc_market.hero_areas(attrs))


def comp_leagues():
    with read_db(server.DB) as db:
        return {r[0] for r in db.execute('select id from league where active=1')}


# ---------------------------------------------------------------- session

def boot(save_text=None):
    global _state, _slot_summary
    accept()
    dialogue_pack.clear()
    npc_market.reset()
    _state = _slot_summary = None
    _sync_story_roster(None)
    if save_text:
        status, text, _ = import_save(save_text)
        if status != 200:
            raise ValueError(text)
        accept()


def load_parts(items):
    try:
        d = {}
        for i, name in enumerate(part_names()):
            obj = json.loads(bytes(items[i].to_py()))
            if not isinstance(obj, dict) or any((k in COLD if name == 'core' else k != name) for k in obj):
                raise ValueError('저장 구역 오류')
            d.update(obj)
        return _load(d)
    except Exception as e:
        rollback()
        return 400, _dump({'error': str(e)}), None


def _need_state():
    if _state is None:
        raise ValueError('진행 중인 커리어가 없습니다')
    return _state


def get(path):
    """Returns (status, json_text)."""
    try:
        if path.startswith('inbox/history'):
            return 200,_dump(unified_inbox.page(_need_state(),max(0,int(_q(path).get('offset',0)))))
        if path.startswith('dialogue/'):
            return 200, _dump(_dialogue(_need_state(), path.split('/',1)[1].split('?',1)[0], _q(path).get('channel','call'),appointment=_q(path).get('appointment')))
        if path.startswith('work/'):
            _,source,ident,kind=path.split('/',3)
            d=_need_state();return 200,_dump(professional_dialogue.preview(d,WeeklyCareer(**d['career']),source,ident,kind))
        if path == 'state':
            return 200, _dump(_view(_need_state()))
        if path.startswith('preview?'):
            return 200, _dump(preview(path.split('?', 1)[1]))
        if path == 'roster':
            return 200, _dump(server.roster_view(server.DB, _need_state()['career']['social_club_id']))
        if path == 'save':
            _need_state()
            return 200, '{' + ','.join(s for k in part_names() if (s := part(k)[1:-1])) + '}'
        if path == 'options':
            return 200, _dump(options())
        if path == 'clubs':
            return 200, _dump(clubs())
        if path.startswith('nation/'):
            return 200, _dump(_nation_view(_need_state(), path[7:]))
        if path.startswith('club/'):
            import query_v35 as qv
            res = club(path[5:])
            res.update(qv.club_extra(_state, res['id'], res['roster']))
            return 200, _dump(res)
        if path.startswith('player/'):
            pid = path[7:]
            from world_db import canonical_player_id
            pid = canonical_player_id(pid)
            card = (story_rt.player_card(_state, pid, _years_passed(_state)) if pid.startswith('story-') else None) \
                or npc_market.card(pid, years_passed=_years_passed(_state), d=_state) or player(pid)
            if _state is not None and isinstance(card, dict):
                card['career'] = _career_rows(_state, pid)
                if pid != _profile(_state).get('hero_id'):
                    try:     # V36: relationship with this player, his agent, and who can introduce him
                        card['relation'] = _pp.sheet(_state, WeeklyCareer(**_state['career']), pid)
                    except Exception as e:
                        card['relation'] = dict(error=str(e))
            return 200, _dump(card)
        if path == 'market' or path.startswith('market?'):
            res = npc_market.market_list(years_passed=_years_passed(_state), d=_state)
            if _state is not None:
                res = dict(res, rows=sorted(res['rows'] + [_hero_market_row(_state)], key=lambda r: -r[8]), hero=_profile(_state)['hero_id'])
            if '?' in path:
                import query_v35 as qv
                res = qv.market(res, _q(path))
            return 200, _dump(res)
        if path.split('?')[0] in ('matches', 'standings', 'world', 'missions', 'assets', 'personal_staff', 'next_match'):
            import query_v35 as qv
            d = _need_state()
            q = _q(path)
            c = WeeklyCareer(**d['career'])
            name = path.split('?')[0]
            if name == 'matches':
                return 200, _dump(qv.hero_matches(d, q.get('season'), q.get('competition')))
            if name == 'standings':
                return 200, _dump(qv.standings(d, q.get('league'), int(q.get('tier', 2)), q.get('date')))
            if name == 'world':
                return 200, _dump(qv.world(d))
            if name == 'missions':
                return 200, _dump(qv.missions(d, c))
            if name == 'assets':
                return 200, _dump(qv.assets(d, c))
            if name == 'next_match':
                return 200, _dump(qv.next_match(d, c))
            return 200, _dump(qv.personal_staff(d, c))
        if path == 'transfers':
            return 200, _dump(npc_market.recent(_need_state(), 3000))
        if path == 'tactics':
            return 200, _dump(tactics())
        if path == 'training' or path.startswith('training?'):
            return 200, _dump(_training_view(_need_state(), path.split('?', 1)[1] if '?' in path else ''))
        if path == 'injury':
            d = _need_state()
            return 200, _dump(_body_view(d, WeeklyCareer(**d['career']), full=True))
        if path == 'story' or path.startswith('story/') or path.startswith('story?'):
            return 200, _dump(_story_get(path))
        return 404, _dump({'error': 'Not found'})
    except Exception as e:
        return 400, _dump({'error': str(e)})


def post(path, body_text):
    """Returns the response and the storage scope of this action."""
    try:
        if len(body_text) >= 100000:
            raise ValueError('요청 크기 오류')
        body = json.loads(body_text or '{}')
        kind = 'replace' if path == 'new' else 'core' if path in SOCIAL else 'full'
        _begin(kind)
        if path == 'new':
            npc_market.reset()
            d = new_career_state(body)
        elif path == 'inbox_read':
            d=_need_state();unified_inbox.mark(d,body.get('id'))
        elif path == 'inbox_decline':
            d=_need_state();unified_inbox.decline(d,WeeklyCareer(**d['career']),body.get('id'))
        elif path == 'work':
            d=_need_state();c=WeeklyCareer(**d['career'])
            professional_dialogue.execute(d,c,body,scouting_view(d,c) if body.get('source')=='staff' else None)
            d['career']=asdict(c)
        elif path == 'people':
            d = _need_state()
            c = WeeklyCareer(**d['career'])
            v36.before_action(d, c, path, body)
            people_world.act(d, c, body)
            d['career'] = asdict(c)
        elif path == 'quest':
            d = _need_state()
            c = WeeklyCareer(**d['career'])
            v36.before_action(d, c, path, body)
            v36.quest_action(d, c, body)
            d['career'] = asdict(c)
        elif path == 'nation_meet':
            d = _need_state()
            c = WeeklyCareer(**d['career'])
            import national_team as nt, player_people as pp
            tid = str(body.get('team', ''))
            own = tid == nt.team_id(d.get('profile', {}).get('nation') or c.social_state().country, tid.startswith('U23'))
            pool = nt.roster(d, c, tid, str(c.social_state().date)) if own else []
            if own and any(p['id'] == d.get('profile', {}).get('hero_id') for p in pool):
                pp.register_national(d, c, tid, pool)       # 같은 대표팀 선수: 기본 친밀도 +30
            else:
                pp.register_manager(d, c, tid)
            d['career'] = asdict(c)
        elif path == 'player_people':
            d = _need_state()
            c = WeeklyCareer(**d['career'])
            v36.before_action(d, c, path, body)
            v36.player_action(d, c, body)
            d['career'] = asdict(c)
        elif path == 'story':
            d = _need_state()
            c = WeeklyCareer(**d['career'])
            story_rt.act(d, c, body)
            d['career'] = asdict(c)
        elif path == 'staff':
            d = _need_state()
            c = WeeklyCareer(**d['career'])
            staff_world.act(d, c, body, scouting_view(d, c))
            d['career'] = asdict(c)
        elif path == 'talk_followup':
            d = _need_state()
            _talk_followup(d, body)
        elif path == 'advance':
            import match_session as ms
            from match_intervention import ChoiceRequired
            session = ms.Session(body['match_mode'], body.get('match_answers', [])) if 'match_mode' in body else None
            d = _need_state()
            v36.before_action(d, WeeklyCareer(**d['career']), path, body)
            v36._ctx['week'] = None
            d.pop('talk_rich', None)
            from story_engine import fixed
            fixed._seen.clear()
            token = ms.current.set(session)
            import player_stats as _ps
            if not body.get('match_answers'): _ps.clear_engine_cache()
            try:
                d = _advance_with_stats(d, body)
                _ps.clear_engine_cache()
                if session and session.index != len(session.answers): raise ValueError('unused match responses')
            except ChoiceRequired as pending:
                v36._ctx['week'] = None
                rollback()
                return 200, _dump({'match_pending': pending.scene}), None
            finally:
                ms.current.reset(token)
                fixed._seen.clear()
        else:
            v36.before_action(_need_state(), WeeklyCareer(**_need_state()['career']), path, body)
            last_id = ((_state.get('social_world') or {}).get('last') or {}).get('id')
            d = server.mutate(_need_state(), path, body)
            if 'profile' in _state and 'profile' not in d:
                d['profile'] = _state['profile']
            if path in ('social_call', 'social_inbox', 'social_complete') and (d['social_world'].get('last') or {}).get('id') != last_id:
                _talk_after(d)
        v36.after_action(d, path, body)
        from story_engine.positions import refresh
        refresh(d)
        _sync_story_roster(d)
        if path in ('advance', 'new'):
            save_compact.compact_previews(d)
            dialogue_pack.clear()
        if path in SOCIAL:
            social_progress.compact(_sw.state(d),d['career']['week'])
        # A promotion can change the competitions shown by the current tier.
        light = kind == 'core' and not (path in ('staff','work') and body.get('kind') == 'callup')
        unified_inbox.handled(d,path,body)
        return _publish(d, kind, light=light)
    except Exception as e:
        v36._ctx['week'] = None
        rollback()
        return 400, _dump({'error': str(e)}), None


def _load(d):
    global _state
    if not isinstance(d, dict) or not isinstance(d.get('career'), dict):
        raise ValueError('LEGEND 저장 파일이 아닙니다')
    try:
        import player_stats as _ps0; _ps0.clear_engine_cache()
    except Exception: pass
    _begin('replace')
    npc_market.reset()
    _state = d
    migrate(d)
    dialogue_pack.clear()
    social_progress.compact(_sw.state(d),d['career']['week'])
    _sync_hero(d)
    _ensure_rel(d)
    _sync_story_roster(d)
    save_compact.compact_previews(d)
    return _publish(d, 'replace')


def import_save(save_text):
    try:
        return _load(json.loads(save_text))
    except Exception as e:
        rollback()
        return 400, _dump({'error': '불러오기 실패 · ' + str(e)}), None


# ---------------------------------------------------------------- slot list / archive

def _ovr(v):
    return v['player']['ovr']


def summary():
    return _slot_summary


def _summary(v):
    p = v['player']
    return _dump(dict(name=p['name'], ovr=p['ovr'], age=p['age'], position=_profile(_state).get('pos1') or p['role'],
                      club=v['club'], club_id=v['career_market']['club_id'], date=v['date'], season=v['season'],
                      hero_id=_profile(_state)['hero_id']))


def retire():
    """Build the archive record of the current career."""
    d = _need_state()
    v = _view(d)
    prof = _profile(d)
    names = {k: x['name'] for k, x in cm.clubs().items()}
    seasons = {}
    from national_team import category
    for m in v['records']['matches']:
        if category(m)!='FIRST':continue
        key = (m.get('season'), m.get('club'))
        s = seasons.setdefault(key, dict(season=m.get('season'), club=names.get(m.get('club'), m.get('club')),
                                         apps=0, goals=0, assists=0, rating=0.0))
        s['apps'] += 1
        s['goals'] += m['stats'].get('goals', 0)
        s['assists'] += m['stats'].get('assists', 0)
        s['rating'] += m['stats'].get('rating_sum', 0)
    rows = []
    for s in seasons.values():
        s['rating'] = round(s['rating'] / s['apps'], 2) if s['apps'] else None
        rows.append(s)
    rows.sort(key=lambda s: (s['season'] or 0))
    career = v['records']['career']
    attrs = {r['label']: r['base'] for g in v['player']['groups'].values() for r in g}
    record = dict(
        free_mode=bool(prof.get('free_mode')),
        hero_id=prof['hero_id'], name=v['player']['name'], nation=prof.get('nation'), birthday=prof.get('birthday'),
        positions=[prof.get('pos1'), prof.get('pos2')], height=prof.get('height'), weight=prof.get('weight'),
        retired_on=v['date'], age=v['player']['age'], final_club=v['club'], final_ovr=_ovr(v),
        totals=dict(apps=career['totals'].get('appearances'), goals=career['totals'].get('goals'),
                    assists=career['totals'].get('assists'), minutes=career['totals'].get('minutes'),
                    rating=career.get('average_rating')),
        seasons=rows, attributes=attrs,
        rp_earned=v['reward_growth'].get('rp_earned'), tp_earned=v['reward_growth'].get('tp_earned'),
    )
    return _dump(record)


# ---------------------------------------------------------------- public lookups (no hidden values)

def clubs():
    active = comp_leagues()
    return [dict(id=k, name=x['name'], league=x['league']) for k, x in cm.clubs().items() if x['league'] in active]


def club(club_id):
    info = cm.clubs().get(club_id)
    if not info:
        raise ValueError('구단 정보 없음')
    rows = cm.roster(club_id)
    order = {'first': 0, 'reserve': 1, 'youth': 2}
    roster = [dict(id=r[0], name=r[1], nation=r[2], start_age=r[3] + _years_passed(_state), tier=r[4], positions=r[5]) for r in rows]
    roster.sort(key=lambda r: (order.get(r['tier'], 3), r['id']))
    return dict(id=club_id, name=info['name'], league=info['league'], roster=roster)


def player(player_id):
    with read_db(server.DB) as db:
        db.row_factory = sqlite3.Row
        r = db.execute('select p.id,p.name,p.nation,p.birth_date,p.start_age,p.club_id,p.tier,p.positions,'
                       'r.height,r.weight,r.foot,r.exact_positions from player p '
                       'left join real_source r on r.player_id=p.id where p.id=?', (player_id,)).fetchone()
    if not r:
        raise ValueError('선수 정보 없음')
    out = dict(r)
    c = cm.clubs().get(out['club_id'])
    out['club'] = c['name'] if c else None
    if _state is not None:
        year = date.fromisoformat(_state['career']['social']['day']).year
        out['age_now'] = out['start_age'] + max(0, year - 2018)
    return out


def role_score_attrs(attrs, role):
    """Same ranking the engine uses to pick starters (competitions.lineups)."""
    return comp_mod.role_score(attrs, role)


# ---------------------------------------------------------------- V35 training / fatigue / injury

SAVE_VERSION = 35


def migrate(d):
    """V34 -> V35: keep everything, add safe defaults. Unknown past injuries are not invented."""
    if not isinstance(d, dict) or 'career' not in d:
        return d
    if 'body' not in d:
        import injury_engine as ie
        b = ie.state(d)
        cond = (d.get('hero_sys') or {}).get('condition')
        if isinstance(cond, (int, float)):
            b['fatigue'] = round(max(0.0, min(100.0, 100.0 - cond)), 1)
    import training_plan as tplan
    tplan.plan_state(d)
    story_rt.migrate(d)
    import npc_migration
    npc_migration.migrate(d)
    try:
        v36.after_action(d, 'migrate', {})
    except Exception:
        pass
    d['save_version'] = max(SAVE_VERSION, d.get('save_version') or 0)
    return d


def _story_get(path):
    """GET story (summary of the loaded story save), story/review, story/modes, story/event/<id>[?preview=1],
    story/diagnose/<id>. Review and preview work without a loaded career and never change the save."""
    d = _state
    c = WeeklyCareer(**d['career']) if d else None
    name = path.split('?')[0]
    q = _q(path) if '?' in path else {}
    if name == 'story':
        return story_rt.public(d, c) if d else None
    if name == 'story/review':
        return story_rt.review(d, c)
    if name == 'story/modes':
        return story_rt.modes()
    if name.startswith('story/event/'):
        return story_rt.event_view(d, c, name[12:], preview=q.get('preview') == '1')
    if name.startswith('story/diagnose/'):
        return story_rt.diagnose(d, c, name[15:])
    raise ValueError('스토리 경로 오류')


def _body_view(d, c, full=False):
    import body_week as bw, injury_engine as ie, training_plan as tplan
    v = bw.injury_view(d, c)
    s = c.social_state()
    cur = v['current']
    if cur is not None:
        cur = dict(cur, remaining=s.injury_days) if s.injured and s.injury_days > 0 else None
    elif s.injured and s.injury_days > 0:
        cur = dict(id=None, detail='부상(세부 기록 없음)', severity_ko='기록 없음', part=None, remaining=s.injury_days, legacy=True)
    v['current'] = cur
    lw_ = bw.last_week(d)
    v['last_week'] = lw_ if full else (dict({k: lw_.get(k) for k in ('week', 'sessions', 'fatigue_start', 'fatigue_end', 'injuries', 'by_category')}) if lw_ else None)
    v['extras'] = tplan.plan_state(d)['extras'] if 'training_plan' in d else []
    v['condition'] = hs.condition(d)
    if not full:
        v.pop('history', None)
        v.pop('severity_table', None)
    return v


def _q(path):
    from urllib.parse import parse_qs
    return {k: v[-1] for k, v in parse_qs(path.split('?', 1)[1]).items()} if '?' in path else {}


def _training_view(d, query):
    import body_week as bw, training_plan as tplan
    from urllib.parse import parse_qs
    c = WeeklyCareer(**d['career'])
    q = {k: v[-1] for k, v in parse_qs(query).items()}
    extras = None
    if q.get('extras'):
        extras = tplan.validate_extras(json.loads(q['extras']))
    fc = bw.forecast(d, c, extras)
    g, idx, _ = tplan.preset(c.position, c.week)
    return dict(forecast=fc, last_week=bw.last_week(d), extras=tplan.plan_state(dict(training_plan=(d.get('training_plan') or {})))['extras'],
                types=[dict(id=k, name=v[0], category=v[1], intensity=v[2]) for k, v in tplan.TYPES.items()],
                slots=dict(club='월~금 오전·오후', extra='평일 저녁, 경기 없는 주말 오전·오후·저녁'),
                group=g, preset=idx + 1, presets=len(tplan.PRESETS[g]))


# Monthly expense breakdown: computed with the same formula just before economy.settle_month runs
# (the economy itself only records one 'monthly_expenses' line). Read-only copy of the formula inputs.
_month_breakdown = {}
import economy as _economy
_orig_settle = _economy.Economy.settle_month


def _settle_with_breakdown(self, s, **kw):
    key = s.day[:7]
    if key != self.last_month:
        try:
            living = _economy.living_cost(self.month_income + sum(a['annual'] / 12 for a in self.ads.values()), s.fame)
            house = (self.house['monthly'] if self.house['rent'] else self.house['price'] * .01 / 12) if self.house else 0
            cars = sum(a['price'] * .01 / 12 for a in self.cars.values())
            staff = {r: _economy.staff_fee(self.annual_salary, a['grade']) / 12 for r, a in self.staff.items()}
            _month_breakdown['last'] = dict(month=key, living=round(living, 2), house=round(house, 2), cars=round(cars, 2),
                                            staff={k: round(v, 2) for k, v in staff.items()},
                                            tutor=round(_economy.eur(5e6), 2) if self.tutor else 0, arrears_before=round(self.arrears, 2))
        except Exception:
            _month_breakdown.pop('last', None)
    return _orig_settle(self, s, **kw)


_economy.Economy.settle_month = _settle_with_breakdown


def binary_part(name):
    # Use a typed array across the WASM boundary, avoiding per-character
    # conversion of multi-megabyte Unicode strings.
    return part(name).encode('utf-8')
