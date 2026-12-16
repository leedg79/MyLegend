"""Story data loader and validator.

Reads engine/story_data (the handoff data, kept byte-for-byte) and engine/story_ext (engine-side settings),
registers every event by its event_id, and checks references. Nothing here changes game state.

Adding content needs no code change:
- a new event: drop <EVENT_ID>.json anywhere under story_data/stories/ and its trigger as
  config/triggers/<EVENT_ID>.json (or an entry in config/trigger_adapter_review.json); without a trigger it stays
  fail-closed. To let it run, add the id to story_ext/runtime.json enabled_events,
- a new character: characters/<id>.json,
- a new CG or portrait: an entry in cg/manifest.json or cg/portraits.json (approved=true, available=true)
  plus the image file in the story asset pack.
Missing resources are allowed and reported as warnings.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / 'story_data'
EXT = ROOT / 'story_ext'

EVENT_KEYS = ('event_id', 'status', 'title', 'category', 'mode', 'window', 'characters', 'prerequisites',
              'conditions', 'priority', 'completion_key', 'repeat', 'scenes')
STATES = ('locked', 'eligible', 'deferred', 'completed', 'skipped', 'dormant', 'expired')

# Condition vocabulary the engine can evaluate (conditions.py). Anything else fails closed.
KNOWN_CONDITIONS = {
    'story_mode', 'event_done', 'club', 'person_age_at_least', 'relation_status', 'person_at_club', 'match',
    'age_between', 'club_season_index', 'contract', 'promoted', 'season', 'tier', 'injured', 'hero_stat',
    # engine facts used by signal bindings / alternatives / quests
    'story_started', 'hero_match', 'cup_eliminated', 'scored_and_lost', 'club_goals', 'transferred',
    'appearance_count', 'award', 'npc_state', 'competition_stage_reached', 'incident_done', 'promotion', 'seasons_completed',
    'unsupported', 's1_trigger', 's1_quest',
    # V38 (story v10)
    'date_after', 'date_before', 'any_of', 'season_month_after', 'season_done', 'season_apps', 'route_offered',
    'event_done_days', 'q_auto', 'q_sum', 'q_apps', 'q_single', 'q_last', 'q_cup_won', 'q_league_rank',
}


def _read(p):
    with open(p, encoding='utf-8') as f:
        return json.load(f)


class Catalog:
    def __init__(self, data=DATA, ext=EXT, extra_dirs=()):
        self.data, self.ext = Path(data), Path(ext)
        self.issues = []            # dict(level=error|warning, code, where, msg)
        self.events, self.files = {}, {}
        self._load(extra_dirs)
        self._validate()

    # ------------------------------------------------------------ helpers
    def issue(self, level, code, where, msg):
        self.issues.append(dict(level=level, code=code, where=where, msg=msg))

    def _opt(self, rel, default, base=None):
        p = (base or self.data) / rel
        if not p.exists():
            self.issue('warning', 'missing_file', rel, '파일 없음 — 기본값 사용')
            return default
        try:
            return _read(p)
        except (ValueError, OSError) as e:
            self.issue('error', 'bad_json', rel, str(e))
            return default

    # ------------------------------------------------------------ load
    def _load(self, extra_dirs):
        for folder in [self.data / 'stories', *map(Path, extra_dirs)]:
            for p in sorted(folder.rglob('*.json')):
                rel = str(p.relative_to(folder.parent))
                try:
                    ev = _read(p)
                except (ValueError, OSError) as e:
                    self.issue('error', 'bad_json', rel, str(e))
                    continue
                if not isinstance(ev, dict) or not isinstance(ev.get('event_id'), str):
                    self.issue('error', 'no_event_id', rel, 'event_id 없음')
                    continue
                eid = ev['event_id']
                if eid in self.events:
                    self.issue('error', 'duplicate_event_id', rel, f'{eid}가 이미 {self.files[eid]}에 있음 — 두 번째 파일 무시')
                    continue
                if p.stem != eid:
                    self.issue('warning', 'file_name', rel, f'파일 이름과 event_id({eid})가 다름')
                self.events[eid], self.files[eid] = ev, rel
        adapter = self._opt('config/trigger_adapter_review.json', {'events': {}})
        self.adapter = dict(adapter.get('events', {}))
        # one trigger file per event (config/triggers/<EVENT_ID>.json) so a new event needs no edit of the big table
        for p in sorted((self.data / 'config' / 'triggers').glob('*.json')):
            try:
                entry = _read(p)
            except (ValueError, OSError) as e:
                self.issue('error', 'bad_json', str(p.relative_to(self.data)), str(e))
                continue
            eid = entry.get('event_id', p.stem)
            if eid in self.adapter:
                self.issue('warning', 'trigger_override', f'config/triggers/{p.name}', f'{eid} 발동 조건을 이 파일로 대체')
            self.adapter[eid] = entry
        self.contract = self._opt('config/story_progression_contract_v8.json', {'scenarios': []})
        self.exception_policy = self._opt('config/story_exception_policy.json', {})
        self.quest_doc = self._opt('config/story_quests.json', {'policy': {}, 'quests': []})
        self.rewards = self._opt('config/story_rewards.json', {})
        self.fixed = self._opt('fixed_matches.json', [])
        self.cg_manifest = self._opt('cg/manifest.json', [])
        self.portraits = self._opt('cg/portraits.json', [])
        self.portrait_candidates = self._opt('cg/portrait_candidates.json', [])
        self.resource_policy = self._opt('cg/resource_policy.json', {})
        self.roster = self._opt('rosters/fictional_players.json', [])
        self.routes = {}
        for p in sorted((self.data / 'routes').glob('*.json')):
            r = _read(p)
            self.routes[r.get('route', p.stem)] = r
        self.modes = {}
        for p in sorted((self.data / 'story_mode').glob('*.json')):
            m = _read(p)
            self.modes[m.get('id', p.stem)] = m
        self.managers = {}
        for p in sorted((self.data / 'managers').glob('*.json')):
            m = _read(p)
            self.managers[m.get('club_id', p.stem)] = m
        self.characters = {}
        for p in sorted((self.data / 'characters').glob('*.json')):
            c = _read(p)
            if isinstance(c, list):          # real_players.json
                for r in c:
                    self.characters[r['id']] = dict(r, real_person=True, real_player=True, category='선수')
            else:
                self.characters[c['id']] = c
        # engine-side settings
        self.runtime = self._opt('runtime.json', {}, self.ext)
        self.competitions = self._opt('competitions.json', {}, self.ext)
        self.bindings = self._opt('signal_bindings.json', {'bindings': {}}, self.ext).get('bindings', {})
        self.progression = self._opt('progression.json', {'alternatives': {}, 'rules': []}, self.ext)
        self.duplicates = self._opt('duplicates.json', {'groups': []}, self.ext)
        ids = self._opt('real_player_ids.json', {'ids': {}}, self.ext).get('ids', {})
        for cid, pid in ids.items():
            c = self.characters.get(cid)
            if c is not None and not c.get('db_player_id'):
                self.characters[cid] = dict(c, db_player_id=pid, db_id_source='story_ext/real_player_ids.json')
        self.overrides = self._opt('overrides.json', {}, self.ext)
        self._apply_overrides()
        self.quests = {q['id']: q for q in self.quest_doc.get('quests', [])}
        self._apply_v10()
        from .s1 import configure
        configure(self, self._opt("config/s1_v2_schedule.json", {}), self._opt("config/s1_v2_quests.json", {}))
        self.group_of = {}
        for g in self.duplicates.get('groups', []):
            for m in g['members']:
                self.group_of.setdefault(m, []).append(g)

    # ------------------------------------------------------------ user decisions (story_ext/overrides.json)
    def _apply_overrides(self):
        import copy
        o = self.overrides or {}
        self.applied = []
        fm = o.get('fixed_matches') or {}
        for fx in self.fixed:
            ch = (fm.get('set') or {}).get(fx.get('fixed_id'))
            if ch:
                for k, v in ch.items():
                    if isinstance(v, dict) and isinstance(fx.get(k), dict):
                        fx[k] = dict(fx[k], **v)
                    else:
                        fx[k] = v
                self.applied.append(f'fixed:{fx["fixed_id"]}')
        if 'apply' in fm:
            self.runtime.setdefault('fixed_matches', {})['apply'] = bool(fm['apply'])
        self.fixed_ignore = set(fm.get('ignore_fields') or [])
        for rid, ch in (o.get('routes') or {}).items():
            r = self.routes.get(rid)
            if r is None:
                continue
            if 'first_offer_conditions' in ch:
                r['first_offer'] = dict(r.get('first_offer') or {}, conditions=copy.deepcopy(ch['first_offer_conditions']))
            if 'enabled' in ch:
                self.runtime.setdefault('routes', {}).setdefault(rid, {})['enabled'] = bool(ch['enabled'])
            self.applied.append(f'route:{rid}')
        for eid, ch in (o.get('events') or {}).items():
            ev, a = self.events.get(eid), self.adapter.get(eid)
            cut = lambda s: s if not isinstance(s, str) else self._cut(s, ch.get('remove_text') or [])
            if ev:
                ev['timeline_source'] = [cut(x) for x in ev.get('timeline_source') or []]
                ev['title'] = cut(ev.get('title'))
            if a:
                a['unmapped_requirements'] = [cut(x) for x in a.get('unmapped_requirements') or []]
                for s in a.get('required_signals') or []:
                    s['requirement'] = cut(s['requirement'])
            self.applied.append(f'event:{eid}')
        self.story_rules = dict(o.get('story_mode') or {}, scene_before_notice=bool((o.get('duplicates') or {}).get('scene_before_notice')),
                                free_romance_after=(o.get('free_romance') or {}).get('after_event'))
        self.roster_rules = o.get('roster') or {}

    # ------------------------------------------------------------ V38: trigger table / quests / NPC calendar (story_ext)
    def _apply_v10(self):
        tv = self._opt('triggers_v10.json', {}, self.ext)
        self.v10 = tv.get('events') or {}
        enabled = list(self.runtime.get('enabled_events') or [])
        for eid, t in self.v10.items():
            if eid not in self.events:
                continue
            ev = self.events[eid]
            conds = [dict(type='story_mode')]
            pre = []
            for p, days in t.get('after') or []:
                pre.append(p)
                conds.append(dict(type='event_done', event_id=p))
                if days:
                    conds.append(dict(type='event_done_days', event_id=p, days=days))
            conds += t.get('all_of') or []
            self.adapter[eid] = dict(event_id=eid, all_of=conds, required_signals=[], resolution='v10', note=t.get('note'))
            ev['prerequisites'] = pre
            ev['window'] = t.get('window') or {'from': None, 'to': None}
            ev['priority'] = t.get('priority', ev.get('priority', 50))
            if t.get('on_complete'):
                ev['on_complete'] = t['on_complete']
            if t.get('declinable'):
                ev['declinable'] = True
            if eid not in enabled:
                enabled.append(eid)
        if self.v10:
            self.runtime['enabled_events'] = enabled
        dup = tv.get('duplicates') or {}
        groups = [g for g in self.duplicates.get('groups', []) if g['key'] not in set(dup.get('remove') or [])]
        groups += [g for g in dup.get('add') or [] if all(m in self.events for m in g['members'])]
        self.duplicates = dict(self.duplicates, groups=groups)
        for q in self._opt('quests_v10.json', {}, self.ext).get('quests') or []:
            if q.get('target_event') in self.events:
                self.quests[q['id']] = q
        for st in self._opt('npc_timeline.json', {}, self.ext).get('steps') or []:
            c = self.characters.get(st['person'])
            if c is not None:
                tl = [x for x in c.get('job_timeline') or [] if isinstance(x, dict)]
                if not any(x.get('key') == st['key'] and x.get('from') == st['from'] for x in tl):
                    tl.append(dict(st))
                self.characters[st['person']] = dict(c, job_timeline=tl)
        self.real_moves = self._opt('real_moves.json', {}, self.ext)
        self.notice_templates = self._opt('config/notice_templates.json', {})

    @staticmethod
    def _cut(s, parts):
        import re
        for x in sorted(parts, key=len, reverse=True):
            s = s.replace(x, '')
        s = re.sub(r'\s+,', ',', re.sub(r'\s{2,}', ' ', s)).strip(' ,')
        return s

    # ------------------------------------------------------------ queries
    def display_name(self, cid, hero_name='주인공'):
        if cid in ('hero', '주인공'):
            return hero_name
        if cid == 'narration':
            return ''
        c = self.characters.get(cid)
        if not c:
            return cid
        return c.get('display_name') or c.get('name_original') or c.get('name_ko') or cid

    def enabled(self, eid):
        """An event may run only when the runtime config lists it AND it has a trigger entry that is not excluded."""
        a = self.adapter.get(eid)
        return (eid in set(self.runtime.get('enabled_events') or []) and a is not None
                and a.get('resolution') != 'excluded' and eid in self.events)

    def dependents(self):
        out = {}
        for eid in self.events:
            for p in self.prerequisites(eid):
                out.setdefault(p, []).append(eid)
        return out

    def prerequisites(self, eid):
        """Prerequisites = the event's own list plus event_done conditions of its trigger entry."""
        ev = self.events.get(eid, {})
        pre = list(ev.get('prerequisites') or [])
        for c in (self.adapter.get(eid) or {}).get('all_of', []):
            if c.get('type') == 'event_done' and c.get('event_id') not in pre:
                pre.append(c['event_id'])
        return pre

    # ------------------------------------------------------------ validation
    def _validate(self):
        ev = self.events
        if not ev:
            self.issues = [i for i in self.issues if i['code'] != 'missing_file']
            self.issue('warning', 'no_story_data', str(self.data), '스토리 데이터가 없습니다 — 스토리 팩(data 폴더)을 불러오세요')
            return
        speakers = set(self.characters) | {'narration', 'hero', 'extra'}
        for eid, e in ev.items():
            where = self.files[eid]
            for k in EVENT_KEYS:
                if k not in e:
                    self.issue('error', 'missing_key', where, f'{k} 없음')
            if not isinstance(e.get('scenes', []), list):
                self.issue('error', 'bad_scenes', where, 'scenes가 목록이 아님')
                continue
            for p in e.get('prerequisites') or []:
                if p not in ev:
                    self.issue('error', 'missing_prerequisite', where, f'선행 이벤트 {p} 없음')
            for c in e.get('characters') or []:
                if c not in self.characters and c != 'hero':
                    self.issue('warning', 'unknown_character', where, f'인물 {c} 데이터 없음')
            for c in e.get('conditions') or []:
                if c.get('type') not in KNOWN_CONDITIONS:
                    self.issue('warning', 'unknown_condition', where, f'조건 {c.get("type")} 해석 불가 — 실행 차단')
            seen_scene = set()
            for s in e.get('scenes') or []:
                sid = s.get('scene_id')
                if sid in seen_scene:
                    self.issue('error', 'duplicate_scene_id', where, f'장면 {sid} 중복')
                seen_scene.add(sid)
                for line in s.get('lines') or []:
                    if line.get('speaker') not in speakers:
                        self.issue('warning', 'unknown_speaker', where, f'화자 {line.get("speaker")} 인물 데이터 없음')
                for ch in s.get('choices') or []:
                    if not ch.get('id') or not ch.get('text'):
                        self.issue('error', 'bad_choice', where, '선택지에 id/text 없음')
                    nxt = ch.get('next')
                    if nxt and nxt not in seen_scene and nxt not in {x.get('scene_id') for x in e['scenes']}:
                        self.issue('error', 'bad_choice_target', where, f'선택지 다음 장면 {nxt} 없음')
            if eid not in self.adapter:
                self.issue('warning', 'no_trigger_entry', where, '발동 조건표에 없음 — 실행 차단')
            if self._romance(eid) and not self._age_guarded(eid):
                self.issue('warning', 'romance_without_age_check', where, '연인 조건에 상대 성인 나이 조건 없음 — 실행 시 나이 검사로 막음')
        for eid, a in self.adapter.items():
            if eid not in ev:
                self.issue('error', 'adapter_unknown_event', 'config/trigger_adapter_review.json', f'{eid} 이벤트 파일 없음')
            for c in a.get('all_of', []):
                if c.get('type') not in KNOWN_CONDITIONS:
                    self.issue('warning', 'unknown_condition', f'adapter:{eid}', f'조건 {c.get("type")} 해석 불가 — 실행 차단')
                if c.get('type') == 'event_done' and c.get('event_id') not in ev:
                    self.issue('error', 'missing_prerequisite', f'adapter:{eid}', f'{c.get("event_id")} 없음')
        for sid, b in self.bindings.items():
            if sid.split(':')[0] not in self.adapter:
                self.issue('error', 'binding_unknown_signal', 'story_ext/signal_bindings.json', sid)
        for x in self.cg_manifest:
            if x.get('event_id') and x['event_id'] not in ev:
                self.issue('warning', 'cg_unknown_event', 'cg/manifest.json', f'{x.get("cg_id")} → {x["event_id"]} 없음')
        for f in self.fixed:
            if f.get('event_id') is None:
                self.issue('warning', 'fixed_without_event', 'fixed_matches.json', f'{f.get("fixed_id")} event_id 없음 — 연결 전 미적용')
            elif f['event_id'] not in ev:
                self.issue('error', 'fixed_unknown_event', 'fixed_matches.json', f'{f.get("fixed_id")} → {f["event_id"]} 없음')
        for r in self.roster:
            if r.get('character') not in self.characters:
                self.issue('warning', 'roster_unknown_character', 'rosters/fictional_players.json', str(r.get('id')))
            if any(v is None for v in (r.get('attributes') or {}).values()):
                self.issue('warning', 'roster_attributes_missing', 'rosters/fictional_players.json', f'{r.get("id")} 능력치 미정 — 명단 투입 불가')
        for c in self.characters.values():
            if c.get('real_player') and not c.get('db_player_id'):
                self.issue('warning', 'real_player_no_db_id', 'characters/real_players.json', c['id'])
        self._validate_quests()
        for g in self.duplicates.get('groups', []):
            for m in g['members']:
                if m not in ev:
                    self.issue('error', 'duplicate_group_unknown_event', 'story_ext/duplicates.json', m)
        for eid in self.runtime.get('enabled_events') or []:
            if eid not in ev:
                self.issue('error', 'enabled_unknown_event', 'story_ext/runtime.json', eid)

    def _validate_quests(self):
        pol = self.quest_doc.get('policy', {})
        lo, hi = (pol.get('reward_range') or [100, 300])
        step = pol.get('reward_step') or 50
        keys = set()
        for q in self.quests.values():
            w = f'quest:{q["id"]}'
            rw = q.get('reward') or {}
            tp = rw.get('TP') if rw.get('TP') is not None else rw.get('RP')
            if not isinstance(tp, int) or not lo <= tp <= hi or tp % step:
                self.issue('error', 'quest_reward_range', w, f'보상 {tp}가 {lo}~{hi}·{step} 단위 밖')
            if q.get('fixed_result') and isinstance(tp, int) and tp > (pol.get('fixed_guaranteed_max_tp') or 100):
                self.issue('error', 'quest_fixed_cap', w, f'고정 보장 성취 TP {tp} > 한도')
            if q.get('target_event') not in self.events:
                self.issue('error', 'quest_unknown_event', w, str(q.get('target_event')))
            for e in (q.get('activation') or {}).get('events_done', []):
                if e not in self.events:
                    self.issue('error', 'quest_unknown_event', w, e)
            if q.get('reward_key') in keys:
                self.issue('error', 'quest_duplicate_key', w, q.get('reward_key'))
            keys.add(q.get('reward_key'))
            if (q.get('objective') or {}).get('type') not in KNOWN_CONDITIONS:
                self.issue('error', 'quest_unknown_objective', w, str((q.get('objective') or {}).get('type')))

    def _romance(self, eid):
        a = self.adapter.get(eid) or {}
        return any(c.get('type') == 'relation_status' and c.get('value') in ('연인', '약혼', '부부') for c in a.get('all_of', []))

    def _age_guarded(self, eid):
        a = self.adapter.get(eid) or {}
        people = {c.get('person') for c in a.get('all_of', []) if c.get('type') == 'relation_status'}
        guarded = {c.get('person') for c in a.get('all_of', []) if c.get('type') == 'person_age_at_least' and (c.get('value') or 0) >= 18}
        return people <= guarded

    @property
    def has_data(self):
        return bool(self.events)

    def summary(self):
        lv = lambda L: sum(1 for i in self.issues if i['level'] == L)
        return dict(events=len(self.events), adapter=len(self.adapter), characters=len(self.characters),
                    quests=len(self.quests), fixed_matches=len(self.fixed), errors=lv('error'), warnings=lv('warning'),
                    enabled=sorted(e for e in self.events if self.enabled(e)))


_catalog = None


def catalog():
    global _catalog
    if _catalog is None:
        _catalog = Catalog()
    return _catalog


def reset(cat=None):
    global _catalog
    _catalog = cat
