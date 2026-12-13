"""Display labels for people (V36).

Some catalogue groups keep a specialty in `job` (agents: '스페인 시장', doctors: '정형외과', tutors: '영어', ...).
life_world matches staff hiring by keywords in that text, so the profile is left untouched and only the label
shown to the player is built here.
"""

LAW = {'스포츠 계약': '스포츠 변호사', '법률 자문': '변호사', '국제법': '국제법 변호사',
       '세무·자산관리': '세무사', '투자관리': '자산관리사', '금융·회계': '회계사'}
DOC = {'스포츠 의학': '스포츠 의학 전문의', '정형외과': '정형외과 전문의', '재활 트레이닝': '재활 트레이너',
       '체력관리': '피지컬 트레이너', '운동생리학': '운동생리학자', '영양관리': '영양사'}
POS = {'ST': '스트라이커', 'CB': '센터백', 'CM': '중앙 미드필더', 'AM': '공격형 미드필더', 'RW': '윙어'}


def label(p, grade=None):
    """(title, sub) for a non-family, non-club person."""
    g, job = p.get('group'), p.get('job') or ''
    if g == 'AGT':
        sub = f'{job} 전문'
        return '에이전트', (f'{grade}급 · {sub}' if grade else sub)
    if g == 'LAW':
        return LAW.get(job, '법률 전문가'), job
    if g == 'DOC':
        return DOC.get(job, '의료 전문가'), job
    if g == 'TUT':
        return f'{job} 교사', '언어 교사'
    if g == 'BIZ':
        return '사업가', job
    if g in ('SPM', 'SPF'):
        return f'{job} 선수', '스포츠 선수'
    if g == 'WFC':
        pos = job.split()[-1]
        youth = job.startswith('유소년')
        return ('유소년 ' if youth else '') + '여자축구 선수', POS.get(pos, pos)
    if g in ('ACT', 'MOD', 'SNG'):
        return job, '연예인'
    if g == 'CIV':
        return job, '지인'
    if g == 'PLY':
        return '축구선수', p.get('club_name') or ''
    return job, ''


def short(p, grade=None):
    """One-word job for lists (relationship bubbles)."""
    if p.get('group') in ('FAM', 'CLUB', 'FRD', 'CIV', 'MED', 'ACT', 'MOD', 'SNG'):
        return p.get('job') or ''
    return label(p, grade)[0]
