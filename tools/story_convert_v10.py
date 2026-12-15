"""V38: turn the three new script sources into screen-based story events (engine/story_data).

Sources (kept outside the repo):
  missing-events JSON   69 entries, "화자: 대사" inline, IN entries split by newline
  Ariana AR11-21 txt    [화면 NNN] blocks
  Barcelona S2 docx     MS201-216 numbered screens, " / " separates parts

Rules (user decisions 2026-12-16):
  - dialogue wording is not rewritten; only work memos are removed (listed in the report)
  - the hero is written as 경헌 / 주인공 -> {hero:...} tokens (given name + particle at runtime)
  - LP12 keeps the original script; X05 is deleted; X01, T04, T06, LP19 are not played on their own
  - existing proposed scenes keep their lines, minus memo lines, grouped into screens

Usage: python3 tools/story_convert_v10.py MISSING.json AR.txt BS2.txt [CC_CHOICES.json]
Writes into engine/story_data/stories and prints a report (also tools/out/story_convert_report.json).
"""
import json
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
DATA = ROOT / 'engine' / 'story_data'
STORIES = DATA / 'stories'

SPEAKERS = {
    '경헌': 'hero', '주인공': 'hero', '김경헌': 'hero',
    '이네스': 'ines', '씨씨': 'cici', '다비드': 'david_miku', '아버지': 'father', '아빠': 'father', '어머니': 'mother', '엄마': 'mother',
    '베르너': 'werner', '에이전트': 'werner', '미유': 'miyu', '구단주': 'owner', '단장': 'director', '페레스': 'perez',
    '메시': 'ply:fifa-158023', '레오': 'ply:fifa-158023', '앙헬리나': 'angelina', '안젤리나': 'angelina', '아리아나': 'ariana',
    '라모스': 'ply:fifa-155862', '카르바할': 'ply:fifa-204963', '요렌테': 'ply:fifa-226161', '쿠르투아': 'ply:fifa-192119',
    '바르토메우': 'bartomeu', '뎀벨레': 'ply:fifa-231443', '페드리': 'ply:fifa-251854', '수아레스': 'real_9',
    '피케': 'real_7', '부스케츠': 'real_8', '그리즈만': 'real_10', '아구에로': 'real_11', '가비': 'real_12', '쿠티뉴': 'real_13',
    '알베스': 'real_14', '음바페': 'real_15', '안수 파티': 'real_16', '이강인': 'real_17', '발레리아': 'valeria',
    '아주머니': 'bakery_owner', '파티': 'real_16', '임대 선수': 'new_mf', '공격수': 'new_st', '수비수': 'new_df', '변호사': 'lawyer', '경비원': 'guard', '클라라': 'ariana_mother',
}
EXTRAS = ['감독', '코치', '기자', '상대 수비수', '동료', '친구', '친구 A', '친구 B', '선생님', '직원',
          '아이', '학생', '관람객', '안토넬라', '가상 MARCA 기사', '가상 기사', '기사']
LABELS = sorted(list(SPEAKERS) + EXTRAS, key=len, reverse=True)
LABEL_RE = re.compile(r'(?:(?<=^)|(?<=[\s/]))(' + '|'.join(map(re.escape, LABELS)) + r'):\s*')

REPORT = {'removed': [], 'events': {}, 'warnings': []}


# ------------------------------------------------------------------ hero name tokens
# {hero} = given name; {hero:A|B} = name + A after a final consonant, B after a vowel; same for {herofull}
PARTICLES = [('이에요', '예요'), ('이었', '였'), ('으로', '로'), ('이랑', '랑'), ('이라고', '라고'), ('이라는', '라는'),
             ('이야', '야'), ('이요', '요'), ('은', '는'), ('을', '를'), ('과', '와'), ('아', '야')]


def heroize(text):
    def rep(m):
        base = 'herofull' if m.group(1) == '김경헌' else 'hero'
        rest = m.group(2) or ''
        for a, b in PARTICLES:
            if rest.startswith(a):
                return '{%s:%s|%s}%s' % (base, a, b, rest[len(a):])
        if rest.startswith('이'):
            after = rest[1:2]
            if after and re.match(r'[가-힣]', after):
                return '{%s:이|}%s' % (base, rest[1:])            # name suffix (경헌이가 -> 민수가)
            return '{%s:이|가}%s' % (base, rest[1:])               # subject particle
        return '{%s}%s' % (base, rest)
    text = text.replace('{hero}', '경헌')
    return re.sub(r'(김경헌|경헌|주인공)([가-힣]*)', rep, text)


def line(label, text, **kw):
    label = (label or '').strip()
    text = heroize(text.strip())
    if not label:
        return dict(speaker='narration', text=text, **kw)
    sp = SPEAKERS.get(label)
    if sp:
        return dict(speaker=sp, text=text, **kw)
    return dict(speaker='extra', name=label, text=text, **kw)


def split_inline(s, eid=None):
    """'narr 다비드: x 경헌: y' -> [narr, (다비드, x), (경헌, y)]"""
    s = re.sub(r'경우(?=(' + '|'.join(map(re.escape, LABELS)) + r'):)', '경우 ', s)
    out = []
    pos = 0
    cur = None
    for m in LABEL_RE.finditer(s):
        chunk = s[pos:m.start()].strip()
        if chunk and cur is None and eid:
            chunk = narr_filter(eid, chunk)
        if chunk:
            out.append(line(cur, chunk))
        cur = m.group(1)
        pos = m.end()
    chunk = s[pos:].strip()
    if chunk and cur is None and eid:
        chunk = narr_filter(eid, chunk)
    if chunk:
        out.append(line(cur, chunk))
    return out


NARR_MEMO = ['교체한다', '연동한다', '연동.', '발생할 수 있다', '활성화', '저장한다', '조정한다', '처리한다', '분기한다', '대체한다',
             '추가된다', '선택했다면', '선택 사항', '불이익', '※', '플레이어', '시스템', '평가한다', '실제 값', '자격이 확인되면',
             '실제 만남이 성립하면', '실제 생활권', '실제 제출 일정', '실제 이적 대상', '실제 거주지', '실제 경기 일정', '실제 경기 엔진',
             '실제로 경험한', '실제 관계에 따라', '관계 분기 이후', '기존 기준 연출', '선택한 경우 발생', '관계 상태에서만', '순서를 변경',
             '서운함이 발생', '이 시점에서 CC', '반드시 성공하지는']
NARR_MEMO_RE = [r'^[A-F]-[①-⑨]\.', r'^\d+\.?$']


def narr_filter(eid, text):
    text = text.replace('플레이어가 자정에 축하한 경우', ' ')
    keep = []
    for sent in re.split(r'(?<=[.!?…])\s+', text.strip()):
        if any(k in sent for k in NARR_MEMO) or any(re.search(p, sent) for p in NARR_MEMO_RE):
            memo(eid, sent, '서술 속 구현 메모 문장')
            continue
        keep.append(sent)
    return ' '.join(keep).strip()


def memo(eid, text, why):
    REPORT['removed'].append(dict(event=eid, text=text, why=why))


# ------------------------------------------------------------------ missing-events JSON
SKIP_MISSING = {'LP12': 'LP12는 기존 원문 대본 사용', 'X05': '마요르카 여행 삭제', 'X06': '제외 이벤트',
                'T04': 'CC20~22와 같은 사건 — 단독 재생 없음', 'X01': 'CC04→IN04 순서 재생 — 단독 재생 없음',
                'T06': 'LP20과 같은 사건 — 단독 재생 없음', 'LP19': 'T05 원문 대본 우선 — 압축본은 재생하지 않음',
                'BC03': '단계별 하위 이벤트(BC03, BC03b~f)로 분할'}
T01_CUT = '다비드까지 은퇴하면 공격진도 다시 꾸려야 합니다.'


def missing_screens(x):
    eid = x['id']
    screens = list(x['screens'])
    if screens and screens[0].strip() == (x.get('trigger') or '').strip():
        memo(eid, screens[0], '첫 화면이 발동 조건 메모')
        screens = screens[1:]
    out = []
    branch = None
    choice_n = 0
    for raw in screens:
        sc = dict(lines=[])
        for part in raw.split('\n'):
            part = part.strip()
            if eid == 'T01' and T01_CUT in part:
                part = part.replace(T01_CUT, '').strip()
                memo(eid, T01_CUT, '사용자 결정: T01 문장 삭제')
            for pat, why in ((r'\s*\(대학 소재지 미정\)', '미정 메모'), (r'\s*\(키스 없음[^)]*\)?', '연출 메모'),
                             (r'\s*\[부진 시:[^\]]*\]', '부진 시 대체 대사(실제 활약 분기 없음)')):
                mm = re.search(pat, part)
                if mm:
                    memo(eid, mm.group(0).strip(), why)
                    part = (part[:mm.start()] + part[mm.end():]).strip()
            if not part:
                continue
            m = re.match(r'^\[([^\]]+)\]\s*(.*)$', part)
            tag = None
            if m:
                tag, part = m.group(1), m.group(2)
                if tag == '선택':
                    choice_n += 1
                    opts = [o.strip() for o in part.split(' / ') if o.strip()]
                    sc['choice'] = dict(id=f'c{choice_n}', options=[dict(id=str(i + 1), text=heroize(o)) for i, o in enumerate(opts)])
                    continue
                if tag in ('수락', '보류·거절'):
                    branch = tag
                    tag = None
                elif tag in ('메시지', '저녁 메시지'):
                    pass
                elif tag == '친구':
                    pass
                elif re.match(r'^선택 \d+$', tag):
                    memo(eid, f'[{tag}]', '실행된 선택 표기만 제거(지문 유지)')
                    tag = None
                else:
                    sc['scene'] = re.sub(r'^\d+\s*', '', tag)
                    tag = None
            ls = split_inline(part, eid)
            for ln in ls:
                if tag in ('메시지', '저녁 메시지'):
                    ln['tag'] = tag
                if tag == '친구':
                    ln['rel'] = ['친구', None]
            sc['lines'].extend(ls)
        if branch:
            sc['branch'] = branch
        if sc['lines'] or sc.get('choice'):
            out.append(sc)
    # IN06B: option 1 (응) -> 수락, others -> 보류·거절
    ch = next((s['choice'] for s in out if s.get('choice')), None)
    if ch and any(s.get('branch') for s in out):
        names = []
        for s in out:
            if s.get('branch') and s['branch'] not in names:
                names.append(s['branch'])
        for i, o in enumerate(ch['options']):
            o['branch'] = names[0] if i == 0 else names[-1]
        for s in out:
            if s.get('branch'):
                s['only'] = [f'{ch["id"]}:{o["id"]}' for o in ch['options'] if o['branch'] == s['branch']]
                del s['branch']
    return out


def bc03_split(x):
    names = ['BC03', 'BC03b', 'BC03c', 'BC03d', 'BC03e', 'BC03f']
    out = {}
    for n, raw in zip(names, x['screens']):
        m = re.match(r'^\[(\d+)\s*([^\]]+)\]\s*(.*)$', raw)
        out[n] = dict(title=f'{x["title"]} · {m.group(2)}', screens=[dict(scene=m.group(2), lines=split_inline(m.group(3)))])
    return out


# ------------------------------------------------------------------ AR11-21
def parse_ar(text):
    events = {}
    cur = None
    scene = None
    block = None
    for raw in text.splitlines():
        s = raw.strip().lstrip('﻿')
        m = re.match(r'^(AR\d{2})\.\s*(.+)$', s)
        if m:
            cur = dict(id=m.group(1), title=m.group(2), screens=[], meta=[])
            events[cur['id']] = cur
            scene, block = None, None
            continue
        if cur is None:
            continue
        if s.startswith('구현 참고') or s.startswith('화면 수 검수'):
            cur = None
            continue
        if not s:
            block = None
            continue
        if re.match(r'^\[화면 \d+\]$', s):
            block = dict(lines=[])
            if scene:
                block['scene'] = scene
                scene = None
            cur['screens'].append(block)
            continue
        if block is None:
            if s.startswith('시기:') or s.startswith('장소:'):
                cur['meta'].append(s)
                memo(cur['id'], s, '시기·장소 메타 정보')
            else:
                scene = re.sub(r'^장면 \d+\.\s*', '', s).rstrip('.')
            continue
        m = re.match(r'^([가-힣A-Za-z ]{1,8}):\s*(.*)$', s)
        if m and (m.group(1) in SPEAKERS or m.group(1) in EXTRAS):
            block['lines'].append(line(m.group(1), m.group(2)))
        else:
            block['lines'].append(line(None, s))
    return events


# ------------------------------------------------------------------ MS201-216
MS_MEMO = [r'(?:MS|AR)\d{2,3}', r'^\d+ 연계', '대체', '출력', '실제 ', '등록', '이월', '중복', '플레이어 선택', '전용',
           '실행한다', '시즌 결산 시점', '목표를 갱신', r'장면\.$']


def ms_clean(eid, text):
    # parenthetical directions "(실제 장면이 있을 때만 출력.)" "(활약 부족 시: ...)"
    for m in list(re.finditer(r'\s*\((?:[^()]*(?:시:|출력|실제)[^()]*)\)', text)):
        memo(eid, m.group(0).strip(), '연출 조건 메모')
    text = re.sub(r'\s*\((?:[^()]*(?:시:|출력|실제)[^()]*)\)', '', text)
    sents = re.split(r'(?<=[.!?…])\s+', text)
    keep = []
    for s in sents:
        if ':' not in s and any(re.search(p, s) for p in MS_MEMO):
            memo(eid, s, '구현 메모 문장')
            continue
        keep.append(s)
    return ' '.join(keep).strip()


def parse_ms(text):
    events = {}
    cur = None
    for raw in text.splitlines():
        m = re.match(r'^\[(\w[\w ]*)\]\s*(.*)$', raw)
        if not m:
            continue
        style, s = m.groups()
        h = re.match(r'^(MS\d{3})\s+(\d+)월\s*·\s*(.+)$', s)
        if style == 'Heading 2' and h:
            cur = dict(id=h.group(1), month=int(h.group(2)), title=h.group(3).strip(), screens=[])
            events[cur['id']] = cur
            continue
        if style.startswith('Heading'):
            cur = None
            continue
        if not cur:
            continue
        if s.startswith('발동:'):
            cur['trigger'] = s
            memo(cur['id'], s, '발동 조건(엔진 설정으로 옮김)')
            continue
        n = re.match(r'^(\d{2})\s+(.*)$', s)
        if not n:
            continue
        sc = dict(lines=[])
        for part in n.group(2).split(' / '):
            part = ms_clean(cur['id'], part)
            if not part:
                continue
            sc['lines'].extend(split_inline(part))
        if sc['lines']:
            cur['screens'].append(sc)
    return events


def parse_templates(text):
    """Section 2·3 of the Barcelona S2 file: generic competition / match notices. ' / ' = separate screen."""
    out = {}
    cur = None
    for raw in text.splitlines():
        m = re.match(r'^\[(\w[\w ]*)\]\s*(.*)$', raw)
        if not m:
            continue
        style, s = m.groups()
        h = re.match(r'^((?:LG|CL|CP|SC|BM)\d{2})\s*·\s*(.+)$', s)
        if style == 'Heading 2' and h:
            cur = dict(id=h.group(1), title=h.group(2).strip(), parts=[])
            out[cur['id']] = cur
            continue
        if style.startswith('Heading'):
            cur = None
            continue
        if cur and style == 'Normal' and not cur['parts']:
            parts = [x.strip() for x in s.split(' / ')]
            if parts and parts[0].startswith('조건:'):
                cur['condition'] = parts.pop(0)[3:].strip()
            if parts and parts[0].startswith('출력:'):
                parts[0] = parts[0][3:].strip()
            cur['parts'] = [heroize(x) for x in parts if x]
    return out


# ------------------------------------------------------------------ existing proposed scenes
MEMO_EXACT = {'상세 대화 · 원문 발췌', '내부 변수 처리', '반복 일상 이벤트', '관계 분기 구조', '관계 상태 관리', '장기 복선',
              '미래 복선 회수 예시', '히든 장기 퀘스트', '신규 퀘스트', '관계별 분기', '주거지 탐색 선택지', '장기 복선 및 회수'}
MEMO_START = ('일반 교류 포인트 보상 없음', '게임 연동:', '조건:', '효과:', '관계 효과 후보:', '후일담:', '훈련 관찰:', '첫 만남:',
              '스토리라인 진행 현황', 'CC17 초안 포함', 'LM06/11/12/13/14', '이후 사과, 사정 설명', '퀘스트 정상 진행 시',
              '실제 게임 일정에 따라', '최종 이별 대사 적용', 'X04 공통 사진', 'CC19 핵심 대사 수정', '[행사 이후', '[초반 승인',
              '이적 발표 문구(')
MEMO_RE = [r'^[A-F]-[①-⑨⑩]\t', r'\(퀘스트 설계 예시\)$', r'^CC\d{2}-Q\d', r'^Q\d{2} ', r'^\d장\. ', r'^CC\d{2}\. ',
           r'^[A-F]-[①-⑨]( 추가| 선택| 호감)', r'^[A-F]-[①-⑨]~[①-⑨]', r'선택 시 (발생|방문)', r'^CC\d{2} · ',
           r'^CC\d{2}[0-9 ]', r'복선\.?$', r'^\d+ / 45$']
REL_HEAD = [(r'공식 연인', '연인'), (r'상호 호감', '호감'), (r'(친한 친구|친구 관계|친구로서만)', '친구'),
            (r'(과거 연인|고백 거절)', '과거'), (r'이성적 호감이 높은', '호감')]
SECTION_HEAD = re.compile(r'^(.{1,14}):\s*$')


PROSE_LABEL = {'고정': 'hero', '인터뷰': 'hero', '내부': '협회 관계자', '묘사': None, '감독실': '감독', '상대': '상대 선수', '어른': '동네 어른'}
PROSE_MEMO = ['기준', '필요', '미작성', '실제 ', '분기', '사실 주장', '플레이어 선택', '분산', '휴면', '보관 제안', '게임 창작']


def prose_split(eid, sp, t):
    """LP-style prose: 'narr. 다비드: “..” narr' -> lines; memo sentences dropped."""
    out = []
    pos = 0
    who = None if sp == 'narration' else sp
    first_quote = True
    for m in re.finditer(r'(?:([가-힣A-Za-z]{1,6}(?: [A-Z])?):\s*)?“([^”]*)”', t):
        pre = t[pos:m.start()].strip()
        if pre:
            keep = []
            for sent in re.split(r'(?<=[.!?…])\s+', pre):
                if any(k in sent for k in PROSE_MEMO) or re.match(r'^(첫 소집 거절 고정|해변 묘사|인터뷰)\s*:?$', sent.strip()):
                    memo(eid, sent, '작업 메모 문장')
                    continue
                keep.append(sent)
            pre = ' '.join(keep).strip()
            if pre:
                out.append(line(None, pre))
        lab = m.group(1)
        if lab and lab in ('터널',):
            lab = None
        if lab in PROSE_LABEL:
            v = PROSE_LABEL[lab]
            if lab == '고정' and out and out[-1]['speaker'] == 'narration' and out[-1]['text'].endswith('거절'):
                memo(eid, out.pop()['text'], '고정 연출 표기')
            if v is None:
                out.append(line(None, m.group(2)))
                who = None
            elif v == 'hero':
                out.append(dict(speaker='hero', text=heroize(m.group(2))))
                who = 'hero'
            else:
                out.append(dict(speaker='extra', name=v, text=heroize(m.group(2))))
                who = ('extra', v)
            first_quote = False
            pos = m.end()
            continue
        if lab:
            out.append(line(lab, m.group(2)) if (lab in SPEAKERS or lab in EXTRAS) else dict(line(None, m.group(2)), speaker='extra', name=lab))
            who = out[-1]['speaker'] if out[-1]['speaker'] != 'extra' else ('extra', lab)
        else:
            if first_quote and sp != 'narration':
                out.append(dict(speaker=sp, text=heroize(m.group(2))))
            elif isinstance(who, tuple):
                out.append(dict(speaker='extra', name=who[1], text=heroize(m.group(2))))
            elif who:
                out.append(dict(speaker=who, text=heroize(m.group(2))))
            else:
                out.append(line(None, '“' + m.group(2) + '”'))
        first_quote = False
        pos = m.end()
    rest = t[pos:].strip()
    if rest:
        keep = []
        for sent in re.split(r'(?<=[.!?…])\s+', rest):
            if any(k in sent for k in PROSE_MEMO):
                memo(eid, sent, '작업 메모 문장')
                continue
            keep.append(sent)
        if keep:
            out.append(line(None, ' '.join(keep)))
    return out


def is_memo(t):
    if t in MEMO_EXACT or t.startswith(MEMO_START):
        return True
    return any(re.search(p, t) for p in MEMO_RE)


def summary_line(eid, lines, idx):
    """The first narration of a CC/AR/VV event before the dialogue is the work summary."""
    return idx == 0


def clean_existing(ev, cc_choices):
    eid = ev['event_id']
    flat = []
    for s in ev.get('scenes') or []:
        first_in_scene = True
        for ln in s.get('lines') or []:
            flat.append((s.get('title'), ln, first_in_scene))
            first_in_scene = False
    # drop everything after the memo tail marker
    out_lines = []
    tail = False
    has_detail = any(ln['text'].strip() == '상세 대화 · 원문 발췌' for _, ln, _ in flat)
    seen_detail = False
    for i, (title, ln, first) in enumerate(flat):
        t = (ln.get('text') or '').strip()
        if t.startswith('미션 · 보상 · 게임 연동') or (title or '').startswith('미션 · 보상'):
            tail = True
        if tail:
            memo(eid, t, '미션·보상 메모 구간')
            continue
        if has_detail and not seen_detail:
            if t == '상세 대화 · 원문 발췌':
                seen_detail = True
            memo(eid, t, '요약·원문 발췌 표시')
            continue
        if ln['speaker'] == 'narration':
            if i == 0 and not has_detail and len(flat) > 3 and '“' not in t and len(t) > 25 and not t.endswith(('다.', '다', '.)', ')')):
                memo(eid, t, '첫 줄 작업 요약')
                continue
            if is_memo(t):
                memo(eid, t, '작업 메모')
                continue
        out_lines.append((title, ln))
    # rebuild into screens with relationship blocks, section headers and CC choices
    groups = (cc_choices.get(eid) or {}).get('groups') or []
    anchors = {}
    for gi, g in enumerate(groups):
        a = g['anchor'].strip()
        anchors.setdefault(a, []).append((gi, g))
    screens = []
    cur = dict(lines=[])
    rel = None
    pick = None
    last_title = None

    def flush():
        nonlocal cur
        if cur['lines'] or cur.get('choice'):
            screens.append(cur)
        cur = dict(lines=[])
        if pick:
            cur['pick'] = pick
    for title, ln in out_lines:
        t = (ln.get('text') or '').strip()
        if title != last_title:
            rel = None
            pick = None
            flush()
            if title:
                cur['scene'] = title
            last_title = title
        if '“' in t:
            parts = prose_split(eid, ln['speaker'], t)
            if rel:
                for x in parts:
                    x['rel'] = [rel]
            for x in parts:
                if len(cur['lines']) >= 3 or (x['speaker'] == 'narration' and cur['lines'] and cur['lines'][-1]['speaker'] != 'narration'):
                    flush()
                cur['lines'].append(x)
            continue
        vc = re.match(r'^선택 ([①-⑤])\s*([^:]+):\s*(.+)$', t)
        if vc:
            if not cur.get('choice'):
                flush()
                cur['choice'] = dict(id='c1', options=[])
            cur['choice']['options'].append(dict(id=str('①②③④⑤'.index(vc.group(1)) + 1), text=heroize(vc.group(2).strip()),
                                                 reply=[line(None, vc.group(3))]))
            continue
        vp = re.match(r'^([①-⑤])\s*(.+)경우$', t) if eid == 'VV04' else None
        if vp:
            rel = None
            pick = 'VV03:c1:' + str('①②③④⑤'.index(vp.group(1)) + 1)
            flush()
            memo(eid, t, '이전 선택 분기 머리말')
            continue
        bt = re.match(r'^\[([^\]]{1,12})\]\s*(.+)$', t)
        if bt and ln['speaker'] == 'narration':
            flush()
            cur['scene'] = bt.group(1)
            t = bt.group(2)
            ln = dict(ln, text=t)
        if ln['speaker'] == 'narration':
            head = re.match(r'^[A-F]\.\s*(.+?)(인 경우|경우)?$', t)
            relhit = None
            if head:
                for pat, val in REL_HEAD:
                    if re.search(pat, head.group(1)):
                        relhit = val
                        break
            if relhit:
                flush()
                rel = relhit
                memo(eid, t, '관계 분기 머리말(관계 상태로 분기)')
                continue
            sec = SECTION_HEAD.match(t)
            if sec:
                flush()
                cur['scene'] = sec.group(1)
                memo(eid, t, '구간 머리말 → 장면 제목')
                continue
            parts = split_inline(t, eid)
            if not parts:
                continue
            for x in parts[:-1]:
                if rel:
                    x['rel'] = [rel]
                if len(cur['lines']) >= 3:
                    flush()
                cur['lines'].append(x)
            ln = parts[-1]
        else:
            ln = dict(speaker=ln['speaker'], text=heroize(t))
        if rel:
            ln['rel'] = [rel]
        if len(cur['lines']) >= 3 or (ln['speaker'] == 'narration' and cur['lines'] and cur['lines'][-1]['speaker'] != 'narration'):
            flush()
        cur['lines'].append(ln)
        key = None
        for sp_label, sp in SPEAKERS.items():
            if sp == ln['speaker']:
                cand = f'{sp_label}: {t}'
                if cand in anchors:
                    key = cand
                    break
        if key is None and t in anchors:
            key = t
        if key:
            gi, g = anchors[key].pop(0)
            if not anchors[key]:
                del anchors[key]
            cur['choice'] = dict(id=f'c{gi + 1}', options=[])
            hdr = g.get('header') or []
            reactor = 'cici'
            if len(hdr) > 1 and '반응' in hdr[1]:
                who = hdr[1].replace('의 반응', '').strip()
                reactor = SPEAKERS.get(who, 'cici')
            for oi, opt in enumerate(g['opts']):
                text = re.sub(r'^[①-⑨]\s*', '', opt[0]).strip()
                reply = []
                is_reply = len(hdr) < 2 or '반응' in hdr[1] or '답장' in hdr[1]
                if not is_reply and len(opt) > 1:
                    memo(eid, f'{text} → {opt[1]}', '선택 결과 설명(대사 아님)')
                if is_reply and len(opt) > 1 and opt[1].strip() and opt[1].strip() not in ('—', '-'):
                    r = opt[1].strip()
                    if r.startswith(('씨씨가', '미소를', '웃으며')) or r.endswith('다.'):
                        reply.append(line(None, r))
                    else:
                        reply.append(dict(speaker=reactor, text=heroize(r)))
                o = dict(id=str(oi + 1), text=heroize(text), reply=reply)
                res = opt[1] if len(opt) > 1 else ''
                if eid == 'CC17' and not is_reply:
                    st = {'상호 고백 및 연애 제안 가능': '연인', '상호 감정 확인': '호감', '친구 관계 유지 시도': '친구',
                          '씨씨의 감정 정리 분기': '친구', '친구 관계 유지': '친구'}.get(res)
                    if st:
                        o['effects'] = [dict(type='set_relation', person='cici', status=st)]
                cur['choice']['options'].append(o)
            for n in g.get('notes') or []:
                memo(eid, n, '선택 결과 메모(분기 없이 진행)')
            flush()
    flush()
    for a in anchors:
        REPORT['warnings'].append(f'{eid}: 선택지 기준 대사를 찾지 못함 — {a[:30]}')
    return screens


# ------------------------------------------------------------------ writing
DIRS = {'LP': 'main', 'T0': 'main', 'D0': 'main', 'F0': 'family', 'CC': 'cc', 'IN': 'in', 'AR': 'ar', 'MY': 'my', 'BC': 'main',
        'MS': 'ms', 'VV': 'vv', 'LM': 'main', 'X0': 'common'}


def path_for(eid):
    for p in STORIES.rglob(f'{eid}.json'):
        return p
    return STORIES / DIRS.get(eid[:2], 'common') / f'{eid}.json'


def norm_title(t):
    if not t:
        return None
    t = re.sub(r'^\[|\]$', '', t.strip())
    t = re.sub(r'^장면\s*\d+\.\s*', '', t).strip()
    return t or None


def scenes_from(screens):
    out = []
    for i, s in enumerate(screens):
        out.append(dict(scene_id=f's{i + 1}', title=s.get('scene'), cg=None, lines=s['lines'],
                        choices=[dict(id=o['id'], text=o['text']) for o in (s.get('choice') or {}).get('options', [])]))
    return out


def write_event(eid, title, screens, source, base=None, category=None):
    p = path_for(eid)
    for sc in screens:
        if 'scene' in sc:
            sc['scene'] = norm_title(sc['scene'])
            if not sc['scene']:
                del sc['scene']
    ev = dict(base or {})
    if not ev and p.exists():
        ev = json.loads(p.read_text())
    ev.update(event_id=eid, title=title or ev.get('title'), mode='scene', screens=screens, scenes=scenes_from(screens),
              script_source=source)
    if ev.get('status') in (None, 'unwritten'):
        ev['status'] = 'scripted'
    ev.setdefault('category', category or 'main')
    for k, v in (('revision', 1), ('window', {'from': None, 'to': None}), ('characters', []), ('prerequisites', []),
                 ('conditions', []), ('priority', 50), ('completion_key', eid), ('repeat', 'once'), ('cg', None),
                 ('background', None), ('rewards', {'items': [], 'title': None, 'unlock': []}), ('mission', None),
                 ('on_complete', []), ('fallback', None), ('shared_with', []), ('source_text', []), ('timeline_source', []),
                 ('season', None), ('source', source)):
        ev.setdefault(k, v)
    ev['characters'] = sorted({ln['speaker'] for s in screens for ln in s['lines'] if ln['speaker'] not in ('narration', 'extra')}
                              | set(ev.get('characters') or []))
    p.parent.mkdir(parents=True, exist_ok=True)
    p.write_text(json.dumps(ev, ensure_ascii=False, indent=1))
    REPORT['events'][eid] = dict(screens=len(screens), lines=sum(len(s['lines']) for s in screens),
                                 choices=sum(1 for s in screens if s.get('choice')), source=source)


def main(missing, ar, bs2, ccj=None):
    cc = json.loads(Path(ccj).read_text()) if ccj else {}
    # 1. existing proposed scenes (only once: keep their original scenes in 'scenes_original')
    for p in sorted(STORIES.rglob('*.json')):
        ev = json.loads(p.read_text())
        if ev.get('status') != 'proposed' or ev.get('mode') != 'scene':
            continue
        orig = ev.get('scenes_original') or ev.get('scenes')
        ev['scenes_original'] = orig
        ev['scenes'] = orig
        screens = clean_existing(ev, cc)
        write_event(ev['event_id'], ev['title'], screens, ev.get('source') or 'existing', base=ev)
    # 2. missing-events JSON
    for x in json.loads(Path(missing).read_text()):
        eid = x['id']
        if eid in SKIP_MISSING:
            REPORT['warnings'].append(f'{eid}: {SKIP_MISSING[eid]}')
            if eid == 'BC03':
                for n, v in bc03_split(x).items():
                    write_event(n, v['title'], v['screens'], 'missing_events_v1', category='main')
            continue
        write_event(eid, x['title'], missing_screens(x), 'missing_events_v1')
    # 3. AR11-21
    for eid, v in parse_ar(Path(ar).read_text(encoding='utf-8-sig')).items():
        write_event(eid, v['title'], v['screens'], 'ariana_ar11_21', category='sub')
    # 4. MS201-216
    for eid, v in parse_ms(Path(bs2).read_text()).items():
        write_event(eid, v['title'], v['screens'], 'barcelona_s2_v1', category='main')
    tpl = parse_templates(Path(bs2).read_text())
    (DATA / 'config' / 'notice_templates.json').write_text(json.dumps(dict(
        source='LEGEND_Barcelona_S2 2·3장 범용 출력 대본', templates=tpl), ensure_ascii=False, indent=1))
    REPORT['templates'] = sorted(tpl)
    out = ROOT / 'tools' / 'out'
    out.mkdir(exist_ok=True)
    (out / 'story_convert_report.json').write_text(json.dumps(REPORT, ensure_ascii=False, indent=1))
    print('events', len(REPORT['events']), 'screens', sum(v['screens'] for v in REPORT['events'].values()),
          'removed memo', len(REPORT['removed']), 'warnings', len(REPORT['warnings']))


if __name__ == '__main__':
    main(*sys.argv[1:])
