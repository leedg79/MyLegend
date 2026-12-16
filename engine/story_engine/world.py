"""Read-only view of the real game state for story conditions (the "state adapter").

Every fact comes from what the game actually recorded: the hero's match history (career.history),
the generated fixtures and cup draws (d['competitions']), the player-stat table (d['pstats']),
the transfer world (d['npc_market']) and the story ledger (d['story']). Dates alone never prove an
achievement. Anything the engine does not model returns None, which the scheduler treats as false.

evaluate(cond, world) -> Result(ok, when, why)
  ok    True / False / None(unknown → false)
  when  ISO date the fact became true (for first-time / unique-fixture timing), or None
  why   short Korean explanation for the review screen
"""
import re
from collections import namedtuple
from datetime import date

import competitions as comp

Result = namedtuple('Result', 'ok when why')
LEAGUE = re.compile(r'^[A-Z]{3}\d$')
TIER_NAMES = ('youth', 'reserve', 'first')


def year_for(day):
    return day.year if day.month >= 7 else day.year - 1


class World:
    def __init__(self, d, c, cat, story=None):
        self.d, self.c, self.cat = d, c, cat
        self.s = c.social_state()
        self.today = self.s.date
        self.story = story if story is not None else (d.get('story') or {})
        self._matches = None
        self._fixtures = None

    # ------------------------------------------------------------ raw facts
    @property
    def hero_age(self):
        return self.s.age

    @property
    def club(self):
        return self.c.social_club_id

    @property
    def tier(self):
        return (self.d.get('career_market') or {}).get('tier', 0)

    def fixture(self, fid):
        if self._fixtures is None:
            self._fixtures = {}
            for s in (self.d.get('competitions') or {}).get('seasons', {}).values():
                for f in s.get('fixtures', []):
                    self._fixtures[f['id']] = f
        return self._fixtures.get(fid)

    def matches(self):
        """First-team matches of the hero, oldest first, with opponent club id and cup stage."""
        if self._matches is not None:
            return self._matches
        ids = {}
        for m in (self.d.get('competitions') or {}).get('hero_matches', []):
            ids[(m.get('date'), m.get('competition'), m.get('club'))] = m.get('fixture_id')
        out = []
        for r in self.c.history or []:
            st = r.get('stats') or {}
            if r.get('tier') != 2 or not st.get('appearances'):
                continue
            fid = ids.get((r.get('date'), r.get('competition'), r.get('club')))
            f = self.fixture(fid) if fid else None
            opp, home, stage = None, None, None
            if f:
                home = f['home'] == r.get('club')
                opp = f['away'] if home else f['home']
                stage = f.get('stage')
            elif fid:
                parts = fid.split(':')
                if len(parts) >= 6:
                    home = parts[3] == r.get('club')
                    opp = parts[4] if home else parts[3]
            score = r.get('score') or [None, None]
            apps = st.get('appearances') or 1
            out.append(dict(fixture_id=fid, minutes=r.get('minutes',0), date=r['date'], season=r.get('season'), competition=r.get('competition'), club=r.get('club'),
                            opponent=opp, home=home, stage=stage, team=score[0], opp=score[1],
                            goals=st.get('goals', 0), assists=st.get('assists', 0), key_pass=st.get('key_pass', 0),
                            dribble_success=st.get('dribble_success', 0), shots=st.get('shots', 0), on_target=st.get('on_target', 0),
                            rating=round(st.get('rating_sum', 0) / apps, 2) if st.get('rating_sum') else None))
        out.sort(key=lambda x: x['date'])
        self._matches = out
        return out

    def comp_codes(self, name):
        m = self.cat.competitions.get(name) or {}
        return set(m.get('codes') or [])

    def in_competition(self, m, name):
        if name in (None, 'official'):
            return True
        if name == 'league':
            return bool(LEAGUE.match(m['competition'] or ''))
        codes = self.comp_codes(name)
        return m['competition'] in codes if codes else False

    def club_changes(self):
        return self.story.get('clubs') or []

    def joined(self, club):
        """Date the hero last joined the club (story ledger), or None."""
        last = None
        for x in self.club_changes():
            if x['to'] == club:
                last = x['date']
        return last

    def season_rows(self, key):
        return (self.d.get('competitions') or {}).get('seasons', {}).get(key)

    def league_of(self, s, club):
        return next((k for k, ts in s.get('members', {}).items() if club in ts and LEAGUE.match(k)), None)

    def league_done(self, s, code):
        fs = [f for f in s.get('fixtures', []) if f['competition'] == code and f['tier'] == 2 and f['stage'] == 'league']
        return bool(fs) and all(f['score'] is not None for f in fs), max((f['date'] for f in fs), default=None)

    def final_rank(self, s, code, club):
        rows = comp.ranking(s, code, s['members'][code])
        return next((i + 1 for i, r in enumerate(rows) if r['team'] == club), None)

    def promotions(self, club):
        """[(season_year, date)] seasons the club finished in a promotion place of a 2nd-tier league."""
        out = []
        for key, s in sorted((self.d.get('competitions') or {}).get('seasons', {}).items()):
            if not key.startswith('E'):
                continue
            code = self.league_of(s, club)
            if not code or not code.endswith('2'):
                continue
            done, last = self.league_done(s, code)
            if not done:
                continue
            nmove = 2 if code.startswith('GER') else 3
            rank = self.final_rank(s, code, club)
            out.append((s['year'], last, rank is not None and rank <= nmove, rank))
        return out

    def cup_status(self, codes, club):
        """[(season, entered, eliminated_date|None, reached_final_date|None, won)] from the real draw."""
        out = []
        for key, s in sorted((self.d.get('competitions') or {}).get('seasons', {}).items()):
            for code, cup in s.get('cups', {}).items():
                if code not in codes:
                    continue
                fs = sorted((f for f in s['fixtures'] if f['competition'] == code and club in (f['home'], f['away'])), key=lambda f: f['date'])
                if not fs:
                    continue
                final = next((f['date'] for f in fs if f['stage'] == (self.cat.competitions.get('final_stage') or '2')), None)
                alive = club in cup.get('teams', []) or cup.get('winner') == club
                played_all = all(f['score'] is not None for f in fs)
                elim = fs[-1]['date'] if not alive and played_all else None
                out.append((s['year'], True, elim, final, cup.get('winner') == club))
        return out

    def top_scorer(self, tier, club):
        """Persisted league top-scorer awards from the ledger (recorded at season end)."""
        return [a for a in self.story.get('awards', []) if a['award'] == 'league_top_scorer' and a['tier'] == tier and a['club'] == club]

    def person_club(self, person):
        c = self.cat.characters.get(person) or {}
        pid = c.get('db_player_id')
        if pid:
            import npc_market
            w = npc_market.world(npc_market.state(self.d)['seed'], self.d)
            p = w.players.get(pid)
            return p.club if p else None
        roster = (self.story.get('roster') or {}).get(person)
        return roster.get('club') if roster and roster.get('status') == 'active' else None

    def person_age(self, person):
        c = self.cat.characters.get(person) or {}
        import npc_catalogue as npc
        profile = npc.story_profile(npc.source_id(person)) or {}
        birth = profile.get('birth') or profile.get('birth_date') or c.get('birth')
        if birth:
            try:
                b = date.fromisoformat(birth)
                return self.today.year - b.year - ((self.today.month, self.today.day) < (b.month, b.day))
            except ValueError:
                pass
        if c.get('birth_year'):
            return self.today.year - int(c['birth_year']) - 1      # lower bound until the birthday is known
        return None


def _first(rows):
    return rows[0]['date'] if rows else None


def evaluate(cond, w):
    t = cond.get('type')
    if t in ("s1_trigger", "s1_quest"):
        from . import s1
        return (s1.trigger if t == "s1_trigger" else s1.objective)(cond,w)
    f = HANDLERS.get(t)
    if f is None:
        return Result(None, None, f'해석 불가 조건 {t}')
    try:
        return f(cond, w)
    except Exception as e:          # a broken fact never opens an event
        return Result(None, None, f'{t} 판정 오류: {e}')


def _story_mode(c, w):
    return Result(bool(w.story.get('mode')), w.story.get('started'), '스토리 모드')


def _story_started(c, w):
    st = w.story.get('started') or ''
    return Result(bool(st) and st.startswith(c.get('date', '')), st or None, f'스토리 시작 {st or "없음"}')


def _event_done(c, w):
    e = (w.story.get('events') or {}).get(c.get('event_id')) or {}
    return Result(e.get('state') == 'completed', e.get('at'), f'{c.get("event_id")} {e.get("state", "locked")}')


def _incident(c, w):
    inc = (w.story.get('incidents') or {}).get(c.get('key'))
    return Result(bool(inc), inc and inc.get('at'), f'사건 {c.get("key")}')


def _club(c, w):
    return Result(w.club == c.get('club_id'), w.joined(c.get('club_id')), '현재 소속')


def _tier(c, w):
    return Result(TIER_NAMES[w.tier] == c.get('value'), None, f'현재 {TIER_NAMES[w.tier]}')


def _season(c, w):
    y = year_for(w.today)
    return Result((c.get('from') is None or y >= c['from']) and (c.get('to') is None or y <= c['to']), None, f'시즌 {y}')


def _injured(c, w):
    return Result(bool(w.s.injured) == bool(c.get('value')), None, '부상 중' if w.s.injured else '부상 없음')


def _age_between(c, w):
    a = w.hero_age
    return Result(c.get('min', 0) <= a <= c.get('max', 200), None, f'주인공 {a}세')


def _person_age(c, w):
    a = w.person_age(c.get('person'))
    if a is None:
        return Result(None, None, f'{c.get("person")} 나이 자료 없음')
    return Result(a >= c.get('value', 0), None, f'{c.get("person")} {a}세 이상')


def _relation(c, w):
    r = (w.story.get('relations') or {}).get(c.get('person')) or {}
    return Result(r.get('status') == c.get('value'), r.get('since'), f'관계 {r.get("status") or "없음"}')


def _person_at_club(c, w):
    club = w.person_club(c.get('person'))
    if club is None and not (w.cat.characters.get(c.get('person')) or {}).get('db_player_id') \
            and c.get('person') not in (w.story.get('roster') or {}):
        return Result(False, None, f'{c.get("person")} 명단 없음')
    return Result(club == c.get('club_id'), None, f'{c.get("person")} 소속 {club}')


def _contract(c, w):
    has = 'agent' in (w.s.contracts or {})
    return Result(has == bool(c.get('has_agent')), None, '에이전트 계약' if has else '에이전트 없음')


def _club_season_index(c, w):
    j = w.joined(c.get('club_id'))
    if w.club != c.get('club_id') or not j:
        return Result(False, None, '해당 구단 소속 아님')
    idx = year_for(w.today) - year_for(date.fromisoformat(j)) + 1
    return Result(c.get('min', 1) <= idx <= c.get('max', 99), None, f'구단 {idx}번째 시즌')


def _rows(c, w, club_key='club_id'):
    club = c.get(club_key) or w.club
    rows = [m for m in w.matches() if m['club'] == club and w.in_competition(m, c.get('competition'))]
    if c.get('opponent_club'):
        rows = [m for m in rows if m['opponent'] == c['opponent_club']]
    if c.get('stage') == 'final':
        fs = w.cat.competitions.get('final_stage') or '2'
        rows = [m for m in rows if m['stage'] == fs]
    return rows


def _hero_match(c, w):
    rows = _rows(c, w)
    return Result(bool(rows), _first(rows), f'해당 경기 출전 {len(rows)}회')


def _match(c, w):
    # trigger form: {competition, opponent_club?, played, first_time} for the hero's current club
    rows = _rows(dict(c, club_id=w.club), w)
    ok = bool(rows) if c.get('played', True) else not rows
    return Result(ok, _first(rows) if ok else None, f'해당 경기 출전 {len(rows)}회')


def _appearances(c, w):
    rows = _rows(c, w)
    n = c.get('min', 1)
    return Result(len(rows) >= n, rows[n - 1]['date'] if len(rows) >= n else None, f'출전 {len(rows)}/{n}')


def _club_goals(c, w):
    total, when = 0, None
    for m in _rows(c, w):
        total += m['goals']
        if when is None and total >= c.get('min', 1):
            when = m['date']
    return Result(when is not None, when, f'득점 {total}/{c.get("min", 1)}')


def _hero_stat(c, w):
    y = year_for(w.today)
    rows = [m for m in w.matches() if m['club'] == w.club and (c.get('scope') != 'season' or m['season'] == y)]
    total = sum(m.get(c.get('stat', 'goals'), 0) for m in rows)
    return Result(total >= c.get('min', 1), None, f'{c.get("stat")} {total}')


def _scored_and_lost(c, w):
    tier = str(c.get('league_tier', 1))
    rows = [m for m in w.matches() if m['club'] == c.get('club_id') and LEAGUE.match(m['competition'] or '')
            and m['competition'].endswith(tier)][:c.get('first_n', 10)]
    hits = [m for m in rows if m['goals'] > 0 and m['team'] is not None and m['team'] < m['opp']]
    n = c.get('min', 2)
    return Result(len(hits) >= n, hits[n - 1]['date'] if len(hits) >= n else None, f'{len(rows)}경기 중 득점 패배 {len(hits)}')


def _promoted(c, w):
    club = c.get('club_id') or w.club
    ups = [(y, d) for y, d, ok, _ in w.promotions(club) if ok and (c.get('season') is None or y >= c['season'])]
    return Result(bool(ups), ups[0][1] if ups else None, f'승격 {[y for y, _ in ups] or "없음"}')


def _cup_eliminated(c, w):
    st = w.cup_status(w.comp_codes(c.get('competition')), c.get('club_id') or w.club)
    hit = [e for _, _, e, _, _ in st if e]
    return Result(bool(hit), hit[0] if hit else None, f'탈락 {hit or "없음"}')


def _stage_reached(c, w):
    st = w.cup_status(w.comp_codes(c.get('competition')), c.get('club_id') or w.club)
    hit = [f for _, _, _, f, _ in st if f]
    return Result(bool(hit), hit[0] if hit else None, f'결승 {hit or "없음"}')


def _transferred(c, w):
    hit = [x for x in w.club_changes() if x['from'] == c.get('from_club') and (not c.get('to_club') or x['to'] == c['to_club'])]
    return Result(bool(hit), hit[0]['date'] if hit else None, f'이적 {len(hit)}회')


def _award(c, w):
    hit = w.top_scorer(c.get('tier', 2), c.get('club_id') or w.club) if c.get('award') == 'league_top_scorer' else []
    return Result(bool(hit), hit[0]['date'] if hit else None, f'수상 {len(hit)}회')


def _npc_state(c, w):
    v = ((w.story.get('npc') or {}).get(c.get('person')) or {}).get(c.get('key'))
    return Result(v == c.get('value') if v is not None else None, None, f'{c.get("person")}.{c.get("key")}={v}')


def _unsupported(c, w):
    return Result(None, None, '미매핑: ' + str(c.get('note')))


def _seasons_completed(c, w):
    club = c.get('club_id')
    j = w.joined(club)
    if not j:
        return Result(False, None, '해당 구단 기록 없음')
    n = year_for(w.today) - year_for(date.fromisoformat(j))
    s = w.season_rows(f'E{year_for(w.today)}')
    code = w.league_of(s, club) if s else None
    if s and code and w.league_done(s, code)[0]:
        n += 1
    return Result(n >= c.get('min', 1), None, f'끝난 시즌 {n}')


# ------------------------------------------------------------------ V38 (story v10) conditions
def _parse(day):
    return date.fromisoformat(day if len(day) > 7 else day + '-01')


def _date_after(c, w):
    d0 = _parse(c['date'])
    return Result(w.today >= d0, d0.isoformat() if w.today >= d0 else None, f'{c["date"]} 이후')


def _date_before(c, w):
    return Result(w.today < _parse(c['date']), None, f'{c["date"]} 이전')


def _any_of(c, w):
    rs = [evaluate(x, w) for x in c.get('of', [])]
    hit = [r for r in rs if r.ok]
    return Result(bool(hit), min((r.when for r in hit if r.when), default=None), ' 또는 '.join(r.why for r in rs))


def season_start(w, club, index):
    j = w.joined(club)
    if not j:
        return None
    return W_year(j) + index - 1


def W_year(day):
    return year_for(date.fromisoformat(day))


def _season_month_after(c, w):
    """Club-relative calendar: today >= (month/day of the club's Nth season since the hero joined)."""
    club = c.get('club_id') or w.club
    if w.club != club:
        return Result(False, None, '해당 구단 소속 아님')
    y = season_start(w, club, c.get('index', 1))
    if y is None:
        return Result(False, None, '입단 기록 없음')
    m = c.get('month', 7)
    d0 = date(y if m >= 7 else y + 1, m, c.get('day', 1))
    return Result(w.today >= d0, d0.isoformat() if w.today >= d0 else None, f'구단 {c.get("index", 1)}번째 시즌 {m}월 이후')


def _current_league(w, club):
    s = w.season_rows(f'E{year_for(w.today)}')
    code = w.league_of(s, club) if s else None
    return s, code


def _season_done(c, w):
    club = c.get('club_id') or w.club
    s, code = _current_league(w, club)
    if not code:
        return Result(False, None, '리그 없음')
    done, last = w.league_done(s, code)
    return Result(done, last, '시즌 종료' if done else '시즌 진행 중')


def _season_apps(c, w):
    club = c.get('club_id') or w.club
    y = year_for(w.today)
    opp = c.get('opponent_club')
    if c.get('opponent_person'):
        opp = w.person_club(c['opponent_person'])
    rows = [m for m in w.matches() if m['club'] == club and m['season'] == y and w.in_competition(m, c.get('competition'))
            and (not opp or m['opponent'] == opp)]
    n = c.get('min', 1)
    return Result(len(rows) >= n, rows[n - 1]['date'] if len(rows) >= n else None, f'이번 시즌 해당 경기 {len(rows)}/{n}')


def _route_offered(c, w):
    r = ((w.story.get('route') or {}).get(c.get('route', 'barcelona')) or {})
    ok = bool(r.get('offers'))
    return Result(ok, r['offers'][0]['date'] if ok else None, f'영입 제안 {len(r.get("offers") or [])}회')


def _event_done_days(c, w):
    e = (w.story.get('events') or {}).get(c.get('event_id')) or {}
    if e.get('state') != 'completed':
        return Result(False, None, f'{c.get("event_id")} {e.get("state", "locked")}')
    at = date.fromisoformat(e.get('at') or e.get('since'))
    n = c.get('days', 0)
    return Result((w.today - at).days >= n, at.isoformat(), f'{c.get("event_id")} 완료 {(w.today - at).days}/{n}일')


# ------------------------------------------------------------------ quest objectives (V38)
def _since(c, w):
    e = (w.story.get('events') or {}).get(c.get('since_event')) or {}
    return e.get('at') or e.get('since') if e.get('state') == 'completed' else None


def _quest_rows(c, w):
    club = c.get('club_id') or w.club
    since = _since(c, w) if c.get('since_event') else None
    rows = [m for m in w.matches() if m['club'] == club and w.in_competition(m, c.get('competition'))]
    if since:
        rows = [m for m in rows if m['date'] >= since]
    if c.get('opponent_clubs'):
        rows = [m for m in rows if m['opponent'] in c['opponent_clubs']]
    return rows


def _q_auto(c, w):
    return Result(True, None, '게임에서 판정할 수 없는 목표 — 달성 처리')


def _q_sum(c, w):
    rows = _quest_rows(c, w)
    total, when = 0, None
    for m in rows:
        total += sum(m.get(s) or 0 for s in c['stats'])
        if when is None and total >= c['min']:
            when = m['date']
    return Result(when is not None, when, f'{"+".join(c["stats"])} {total}/{c["min"]}')


def _q_apps(c, w):
    rows = _quest_rows(c, w)
    n = c.get('min', 1)
    return Result(len(rows) >= n, rows[n - 1]['date'] if len(rows) >= n else None, f'출전 {len(rows)}/{n}')


def _q_single(c, w):
    for m in _quest_rows(c, w):
        if all((m.get(k) or 0) >= v for k, v in (c.get('need') or {}).items()) \
                and (c.get('rating_min') is None or (m.get('rating') or 0) >= c['rating_min']):
            return Result(True, m['date'], '한 경기 목표 달성')
    return Result(False, None, '한 경기 목표 미달')


def _q_last(c, w):
    rows = _quest_rows(c, w)
    n = c.get('n', 3)
    for i in range(n, len(rows) + 1):
        last = rows[i - n:i]
        if c['metric'] == 'rating_avg':
            rs = [m['rating'] for m in last if m.get('rating') is not None]
            v = sum(rs) / len(rs) if len(rs) == n else None
        else:
            shots = sum(m['shots'] for m in last)
            v = sum(m['on_target'] for m in last) / shots if shots else None
        if v is not None and v >= c['min']:
            return Result(True, last[-1]['date'], f'최근 {n}경기 {v:.2f}')
    return Result(False, None, f'최근 {n}경기 목표 미달')


def _q_cup_won(c, w):
    st = w.cup_status(w.comp_codes(c.get('competition')), c.get('club_id') or w.club)
    since = _since(c, w) if c.get('since_event') else None
    hit = [y for y, _, _, f, won in st if won and (not since or (f or '9') >= since)]
    return Result(bool(hit), None, f'우승 {hit or "없음"}')


def _q_league_rank(c, w):
    club = c.get('club_id') or w.club
    since = _since(c, w) if c.get('since_event') else None
    for key, s in sorted((w.d.get('competitions') or {}).get('seasons', {}).items()):
        if not key.startswith('E'):
            continue
        code = w.league_of(s, club)
        if not code or not code.endswith(str(c.get('tier', 1))):
            continue
        done, last = w.league_done(s, code)
        if not done or (since and last < since):
            continue
        rank = w.final_rank(s, code, club)
        if rank is not None and rank <= c.get('max_rank', 1):
            return Result(True, last, f'{s["year"]} 시즌 {rank}위')
    return Result(False, None, '해당 순위 없음')


def _promotion_objective(c, w):
    return _promoted(dict(club_id=c.get('club_id')), w)


HANDLERS = {
    'story_mode': _story_mode, 'story_started': _story_started, 'event_done': _event_done, 'incident_done': _incident,
    'club': _club, 'tier': _tier, 'season': _season, 'injured': _injured, 'age_between': _age_between,
    'person_age_at_least': _person_age, 'relation_status': _relation, 'person_at_club': _person_at_club,
    'contract': _contract, 'club_season_index': _club_season_index, 'match': _match, 'hero_match': _hero_match,
    'appearance_count': _appearances, 'club_goals': _club_goals, 'hero_stat': _hero_stat,
    'scored_and_lost': _scored_and_lost, 'promoted': _promoted, 'promotion': _promotion_objective,
    'cup_eliminated': _cup_eliminated, 'competition_stage_reached': _stage_reached, 'transferred': _transferred,
    'award': _award, 'npc_state': _npc_state, 'unsupported': _unsupported, 'seasons_completed': _seasons_completed,
    'date_after': _date_after, 'date_before': _date_before, 'any_of': _any_of, 'season_month_after': _season_month_after,
    'season_done': _season_done, 'season_apps': _season_apps, 'route_offered': _route_offered, 'event_done_days': _event_done_days,
    'q_auto': _q_auto, 'q_sum': _q_sum, 'q_apps': _q_apps, 'q_single': _q_single, 'q_last': _q_last, 'q_cup_won': _q_cup_won,
    'q_league_rank': _q_league_rank,
}
