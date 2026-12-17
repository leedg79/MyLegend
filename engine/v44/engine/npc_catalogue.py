"""DB-backed people, date-sensitive careers and occupation eligibility.

No write to the source DB. Missing professional ratings remain unknown.
"""
from copy import deepcopy
from datetime import date
from functools import lru_cache
from pathlib import Path
import world_db

LAS_PALMAS = 'club-69347063ef05'
STAFF = {'0': ('ST_OWNER', '구단주'), '1': ('ST_DIRECTOR', '단장'), '2': ('ST_JAVIER', '감독')}
STORY_IDS = {'father':'ST_FATHER','mother':'ST_MOTHER','david_miku':'ST_DAVID',
             'angelina':'ST_ANGELINA','cici':'ST_CICI','ines':'ST_INES','guillermo':'ST_JAVIER',
             'werner':'ST_WERNER','owner':'ST_OWNER','director':'ST_DIRECTOR','ariana':'ST_ARIANA',
             'ariana_mother':'ST_ARIANA_MOTHER','valeria':'ST_VALERIA','miyu':'ST_MIYU',
             'sofia':'ST_SOFIA','elena':'ST_ELENA','emily':'ST_EMILY','charlotte':'ST_CHARLOTTE',
             'chaerin':'ST_CHAERIN','camille':'ST_CAMILLE','lena':'ST_LENA','haeun':'CIV01',
             'lawyer':'ST_RUIZ','new_st':'ST_RECRUIT_ST','new_mf':'ST_RECRUIT_MF','new_df':'ST_RECRUIT_DF'}
WORDS = {'coach': ('트레이닝','체력관리','운동생리','트레이너'),
         'injury': ('의학','정형외과','재활','의사'),
         'nutrition': ('영양',), 'legal': ('계약','법','변호사'),
         'finance': ('자산','투자','금융','회계','세무'),
         'broadcast': ('방송','아나운서','진행')}


def signature():
    p = Path(world_db.DB)
    if not p.exists():
        return None
    stat = p.stat()
    return str(p.resolve()), stat.st_size, stat.st_mtime_ns


@lru_cache(maxsize=2)
def _load(key):
    if key is None:
        return None, {}
    ordinary = world_db.npc_profiles('social_npc', world_db.DB)
    story = world_db.npc_profiles('story_character', world_db.DB) or {}
    return ordinary, story


def corrected_name(p):
    if p.get('name') == '한서린' and p.get('country') == 'JP' and p.get('sex') == 'F':
        if p.get('group') == 'WFC' or '축구' in (p.get('job') or ''):
            return dict(p, name='미즈키 하루나')
    return p


def db_catalogue():
    """None means a legacy DB without an NPC table (not an invalid JSON row)."""
    ordinary, story = _load(signature())
    if ordinary is None:
        return None
    people = {i: p for i,p in ordinary.items() if p.get('group') != 'FAM' and not p.get('story_only')}
    people.update({i: p for i,p in story.items() if p.get('free_mode_enabled') is True and i not in people})
    return deepcopy({i: corrected_name(p) for i,p in people.items()})


def raw_profile(ident):
    ordinary, story = _load(signature())
    if ordinary is None:
        return None
    p = ordinary.get(ident)
    if p and p.get('group') != 'FAM' and not p.get('story_only'):
        return p
    p = story.get(ident)
    if p and p.get('free_mode_enabled') is True:
        return p
    raise KeyError(ident)


def story_profile(ident):
    ordinary, story = _load(signature())
    return deepcopy(story.get(ident) or (ordinary or {}).get(ident))


def source_id(ident):
    return STORY_IDS.get(ident, ident)


def age_on(birth, day):
    b = date.fromisoformat(birth)
    return day.year - b.year - ((day.month,day.day) < (b.month,b.day))


def _birthday(birth, age):
    b = date.fromisoformat(birth)
    try:
        return b.replace(year=b.year+age)
    except ValueError:  # leap-day birthday, existing age convention: March 1
        return date(b.year+age,3,1)


def career_group(job):
    """Functional routing for STORY rows, not a change to the source group."""
    job = job or ''
    if '학생' in job or '연습생' in job:
        return 'CIV'
    for words, group in [(('모델',),'MOD'),(('축구선수',),'WFC'),(('테니스','피겨'),'SPF'),
                         (('배우',),'ACT'),(('가수',),'SNG'),(('기자',),'MED'),
                         (('의학','의사','전문의'),'DOC'),(('변호사',),'LAW'),(('CEO',),'BIZ')]:
        if any(w in job for w in words):
            return group
    return 'CIV'


def current_profile(raw, day):
    p = deepcopy(corrected_name(raw))
    birth = p.get('birth') or p.get('birth_date')
    p['age'] = age_on(birth, day) if birth else None
    career = p.get('career') or []
    if p.get('career_progression_enabled') is not False:
        if career:
            steps = []
            for index, step in enumerate(career):
                if step.get('from_date'):
                    raw_date = step['from_date']
                    when = date.fromisoformat(raw_date+'-01' if len(raw_date)==7 else raw_date)
                elif birth and step.get('from_age') is not None:
                    when = _birthday(birth, int(step['from_age']))
                else:
                    continue
                if when <= day:
                    steps.append((when,index,step))
            for _,_,step in sorted(steps):
                for k in ('job','group','fame','residence'):
                    if k in step and step[k] is not None:
                        p[k] = step[k]
        elif p.get('job') == '학생' and p['age'] is not None:
            if p['age'] >= (p.get('career_age') or 22):
                p['job'] = p.get('future_job') or p['job']
            elif p['age'] >= 18:
                p['job'] = '대학생'
    if p.get('group') == 'STORY' and p.get('free_mode_enabled'):
        p['source_group'] = 'STORY'
        p['group'] = career_group(p.get('job'))
    # Unknown numeric data stays None; do not produce invented grades/wealth.
    p.setdefault('skill',None)
    p.setdefault('wealth',None)
    p.setdefault('photo_id',p['id'])
    return p


def matches_job(p, purpose):
    words = WORDS.get(purpose, ())
    return not words or any(word in (p.get('job') or '') for word in words)


def rank_key(p, loc):
    skill = p.get('skill')
    return p.get('residence') != loc, skill is None, -(skill or 0), p['id']


def available(p, state):
    return not (p.get('story_only') or (p.get('free_mode_enabled') and state.story_restricted))


def staff_override(profile):
    """Keep old club-slot protocol while replacing the person, not their past relationship."""
    parts = profile['id'].split(':')
    if len(parts)!=3 or parts[0]!='CLUB' or parts[1]!=LAS_PALMAS or parts[2] not in STAFF:
        return profile
    ident, job = STAFF[parts[2]]
    source = story_profile(ident)
    if source is None:
        return profile
    source.update(id=profile['id'], source_id=ident, group='CLUB', job=job,
                  future_job=job, country=source.get('country') or profile['country'],
                  residence=source.get('residence') or profile['residence'], romance_enabled=False)
    return source
