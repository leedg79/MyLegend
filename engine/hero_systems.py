"""Hero condition, injury, aging, tactical familiarity and skill effects (V30 web build).

Approved by the user 2026-12-13 (numbers provisional):
- V35: condition = 100 - fatigue (injury_engine). Old: 90 minutes played -15, +3 per day without a match. Below 70: pace/acceleration/stamina
  penalty in matches of round((70-c)/5), at most -6. Resilience skill: daily recovery +20/28/35/43/50%.
- Injury: V35 injury_engine (season hazard). Self-management skill: injury risk -12..-30%.
- Aging: the hero follows the same NPC aging rule (npc_aging.Curve) with the superrookie curve.
  Applied once per season start (July). Self-management skill: decline -12..-30%.
- Tactical familiarity 0.5-1.0: 0.6 at a new club, grows with training sessions and appearances,
  used as the hero team's familiarity in the match engine (default 0.8). Adaptation skill: +20..+50% speed.
- Skills (level 1-5, strength 40/60/75/90/100%):
  focus = AXP gain +4/6/7.5/9/10%, resilience = condition recovery, discipline = injury and aging,
  adaptation = language (tutor months 12 -> 11/10/9/8/7) + familiarity speed + relationship gains +10% (from level 1),
  others = match attribute bonuses, primary +3/5/6/7/8, secondary +2/2/3/4/4.
State: d['hero_sys'].
"""
from datetime import date
from random import Random
from hashlib import sha256

import npc_aging

STRENGTH = (0, .40, .60, .75, .90, 1.)
PRIMARY = (0, 3, 5, 6, 7, 8)
SECONDARY = (0, 2, 2, 3, 4, 4)
MATCH_SKILLS = {
    'calm': ('composure', 'shooting'), 'vision': ('vision', 'decisions'), 'teamwork': ('decisions', 'vision'),
    'leadership': ('leadership', 'composure'), 'touch': ('touch', 'dribble'), 'movement': ('acceleration', 'concentration'),
    'confidence': ('shooting', 'dribble'), 'creativity': ('creativity', 'kick'),
}
FOCUS = (0, .04, .06, .075, .09, .10)
RESILIENCE = (0, .20, .28, .35, .43, .50)
DISCIPLINE = (0, .12, .18, .225, .27, .30)
ADAPT_SPEED = (0, .20, .28, .35, .43, .50)
ADAPT_LANG_MONTHS = (12, 11, 10, 9, 8, 7)
RELATION_BONUS = .10

ATTR_KO = {'touch': '퍼스트터치', 'dribble': '드리블', 'kick': '킥 테크닉', 'shooting': '슈팅', 'heading': '헤딩', 'tackle': '태클',
           'step': '스텝', 'vision': '시야', 'decisions': '판단력', 'concentration': '집중력', 'composure': '침착성',
           'creativity': '창의성', 'leadership': '리더십', 'pace': '주력', 'acceleration': '가속력', 'agility': '민첩성',
           'strength': '힘', 'stamina': '지구력', 'recovery': '회복력', 'jump': '탄력'}


def describe(key, level):
    """Effect text for a skill at a level (Korean)."""
    if level <= 0:
        return '효과 없음'
    if key in MATCH_SKILLS:
        a, b = MATCH_SKILLS[key]
        return f'경기 중 {ATTR_KO[a]} +{PRIMARY[level]}, {ATTR_KO[b]} +{SECONDARY[level]}'
    if key == 'focus':
        return f'AXP 수집 +{FOCUS[level] * 100:g}%'
    if key == 'resilience':
        return f'휴식일 피로 회복 +{RESILIENCE[level] * 100:g}%'
    if key == 'discipline':
        return f'부상 확률 -{DISCIPLINE[level] * 100:g}%, 노화 하락 -{DISCIPLINE[level] * 100:g}%'
    if key == 'adaptation':
        return (f'언어 한 단계 {ADAPT_LANG_MONTHS[level]}개월, 전술 숙련 속도 +{ADAPT_SPEED[level] * 100:g}%, '
                f'친밀도·신뢰도 획득 +{RELATION_BONUS * 100:g}%')
    return ''


def state(d):
    s = d.setdefault('hero_sys', {})
    s.setdefault('condition', 100.0)
    s.setdefault('fam', {})
    s.setdefault('aged_season', None)
    s.setdefault('age_carry', {})
    s.setdefault('lang_extra', 0.0)
    s.setdefault('lang_seen', None)
    s.setdefault('log', [])
    return s


def level(d, key):
    sp = d.get('skill_progress') or {}
    if key not in sp.get('unlocked', []):
        return 0
    return min(5, sp.get('levels', {}).get(key, 0))


def rng(d, *parts):
    hero = (d.get('profile') or {}).get('hero_id', 'hero')
    return Random(int.from_bytes(sha256(repr((hero,) + parts).encode()).digest()[:8], 'big'))


def _log(d, week, text, kind):
    s = state(d)
    s['log'].append(dict(week=week, text=text, kind=kind))
    s['log_n'] = s.get('log_n', 0) + 1
    del s['log'][:-40]


# ---------------------------------------------------------------- match-time attribute effects

def condition_penalty(cond):
    return 0 if cond >= 70 else min(6, round((70 - cond) / 5))


def condition(d):
    """V35: condition = 100 - cumulative fatigue (one penalty only, never stacked with fatigue)."""
    return round(100.0 - float((d.get('body') or {}).get('fatigue', 0.0)), 1)


def effects(d):
    """Skill bonuses + condition penalty, {attr: delta} and a breakdown {attr: [(source, delta)]}."""
    out, parts = {}, {}
    from skill_progress import CATALOGUE
    for key, (a, b) in MATCH_SKILLS.items():
        lv = level(d, key)
        if not lv:
            continue
        for attr, v in ((a, PRIMARY[lv]), (b, SECONDARY[lv])):
            out[attr] = out.get(attr, 0) + v
            parts.setdefault(attr, []).append((f'스킬 {CATALOGUE.get(key, key)}', v))
    pen = condition_penalty(condition(d))
    if pen:
        for attr in ('pace', 'acceleration', 'stamina'):
            out[attr] = out.get(attr, 0) - pen
            parts.setdefault(attr, []).append(('컨디션', -pen))
    return out, parts


def axp_multiplier(d):
    return 1 + FOCUS[level(d, 'focus')]


def familiarity(d, club):
    return state(d)['fam'].get(club, .6)


def relation_bonus(d):
    return 1 + RELATION_BONUS if level(d, 'adaptation') >= 1 else 1.0


# ---------------------------------------------------------------- weekly update (after the week is played)

def after_week(d, c, row, before_day, after_day):
    """row: scheduled_week result. Updates condition, injury, familiarity, language, aging."""
    s = state(d)
    social = c.social_state()
    week = c.week
    minutes = float(row.get('minutes') or 0)
    matches = int(row.get('matches') or 0)
    days = (after_day - before_day).days
    # V35: condition follows cumulative fatigue (body_week/injury_engine); the flat injury roll is removed.
    s['condition'] = condition(d)
    # tactical familiarity at the current club
    club = c.social_club_id
    fam = s['fam'].get(club, .6)
    sessions = int(row.get('sessions') or 0)
    gain = (.001 * sessions + .004 * matches) * (1 + ADAPT_SPEED[level(d, 'adaptation')])
    s['fam'][club] = round(min(1.0, fam + gain), 4)
    # language: extra tutor months for the adaptation skill
    _language(d, social, c)
    # aging at season start
    _aging(d, c, after_day)


def _language(d, social, c):
    s = state(d)
    from economy import state as economy_state, save as economy_save
    e = economy_state(social)
    if not e.tutor:
        s['lang_seen'] = None
        return
    months = e.tutor.get('months', 0)
    seen = s['lang_seen'] if s['lang_seen'] is not None else months
    real = max(0, months - seen)
    need = ADAPT_LANG_MONTHS[level(d, 'adaptation')]
    s['lang_extra'] += real * (12 / need - 1)
    while s['lang_extra'] >= 1:
        s['lang_extra'] -= 1
        e.tutor['months'] += 1
        if e.tutor['months'] % 12 == 0:
            lang = e.tutor['language']
            old = social.languages.get(lang, 0)
            social.languages[lang] = min(100, 25 * (max(1, old // 25) + 1))
            _log(d, c.week, f'{lang} 실력 향상 ({social.languages[lang]})', 'language')
    s['lang_seen'] = e.tutor['months']
    economy_save(social, e)
    c.update_social(social)


def _aging(d, c, day):
    s = state(d)
    season = day.year if day.month >= 7 else day.year - 1
    if s['aged_season'] is None:
        s['aged_season'] = season
        return
    if season <= s['aged_season']:
        return
    hero = (d.get('profile') or {}).get('hero_id', 'hero')
    curve = npc_aging.Curve.for_player(hero, True)
    slow = 1 - DISCIPLINE[level(d, 'discipline')]
    changes = []
    for _ in range(season - s['aged_season']):
        age = c.age
        for key in c.attributes:
            loss = (curve.loss(age, key) - curve.loss(age - 1, key)) * slow
            if loss <= 0:
                continue
            carry = s['age_carry'].get(key, 0.0) + loss
            whole = int(carry)
            s['age_carry'][key] = round(carry - whole, 4)
            if whole:
                c.attributes[key] = max(1, c.attributes[key] - whole)
                changes.append((key, whole))
    s['aged_season'] = season
    if changes:
        _log(d, c.week, '노화: ' + ', '.join(f'{ATTR_KO.get(k, k)} -{v}' for k, v in changes), 'aging')


def _chains():
    try:
        import social_world
        return social_world.CHAINS
    except Exception:
        return {}


def public(d):
    s = state(d)
    from skill_progress import CATALOGUE, COSTS
    sp = d.get('skill_progress') or {}
    skills = []
    for key, name in CATALOGUE.items():
        lv = level(d, key)
        unlocked = key in sp.get('unlocked', [])
        chain = [v[0] for v in _chains().values() if v[5] == key]
        unlock = None if unlocked else ('인연 이벤트(친밀도 25 이상 인물, 주당 약 12/52 확률)에서 무작위 해금'
                                        + (f" 또는 미션 ‘{chain[0]}’ 완료" if chain else ''))
        skills.append(dict(id=key, name=name, unlocked=unlocked, level=lv, unlock=unlock,
                           now=describe(key, lv), next=describe(key, lv + 1) if lv < 5 else None,
                           cost=COSTS[lv] if unlocked and lv < 5 else None))
    return dict(condition=condition(d), condition_penalty=condition_penalty(condition(d)),
                log=s['log'][-12:], log_n=s.get('log_n', 0), skills=skills, sp=sp.get('sp', 0))
