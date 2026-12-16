"""Story-only secondary striker eligibility; no new position training."""
BARCELONA = 'club-09c58af5e0ed'

def validate_new(body):
    if body.get('story_mode') and body.get('pos1') == 'ST':
        raise ValueError('스토리 모드에서는 주 포지션으로 ST를 선택할 수 없습니다')

def locked(d):
    st = d.get('story') or {}
    if not (st.get('mode') or st.get('ended_mode')):
        return False
    return not (d.get('career', {}).get('social_club_id') == BARCELONA or
                any(x.get('to') == BARCELONA for x in st.get('clubs', [])) or
                st.get('secondary_st_unlocked'))

def refresh(d):
    st = d.get('story') or {}
    if (st.get('mode') or st.get('ended_mode')) and not locked(d):
        st['secondary_st_unlocked'] = True

def public_profile(d):
    p = dict(d.get('profile') or {'hero_id':'hero-demo'})
    if p.get('pos2') == 'ST' and locked(d):
        p.update(locked_pos2='ST', pos2=None)
    return p

def secondary_available(d):
    st = d.get('story') or {}
    return bool((st.get('mode') or st.get('ended_mode')) and not locked(d) and
                d.get('profile', {}).get('pos2') == 'ST')
