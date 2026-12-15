"""Writes docs/STORY-MAPPING.md: game-state producer table, bound requirements, unmapped/undecided lists.

    python tools/story_report.py
"""
import collections
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
sys.path[:0] = [str(ROOT / 'engine'), str(ROOT / 'engine' / 'v44' / 'engine')]

from story_engine import loader, runtime  # noqa: E402

PRODUCERS = [
    ('story_mode', 'd.story.mode (스토리 모드로 시작한 세이브)', '연결'),
    ('event_done', 'd.story.events[ID].state == completed (skipped·expired는 아님)', '연결'),
    ('club', '현재 소속 career.social_club_id', '연결'),
    ('tier', 'career_market.tier (0 유소년 · 1 리저브 · 2 1군)', '연결'),
    ('season', '시즌 연도(7월 시작) — 날짜 범위 조건으로만 사용', '연결'),
    ('injured', 'social.injured', '연결'),
    ('age_between', '주인공 나이(생일 기준)', '연결'),
    ('person_age_at_least', '인물 birth/birth_year(연도만 있으면 1살 낮게 잡음). 자료 없으면 판정 불가', '부분: 대부분 인물 생년 없음'),
    ('relation_status', 'd.story.relations (스토리 선택·효과로만 바뀜)', '연결(현재 값을 만드는 데이터 없음)'),
    ('person_at_club', '실존 선수: 이적 시장 현재 소속(npc_market). 가상 선수: 스토리 명단', '부분: 가상 선수 명단 미투입'),
    ('contract', "에이전트 계약 social.contracts['agent']", '연결'),
    ('club_season_index', '스토리 기록의 입단일 기준 시즌 수', '연결'),
    ('promoted', '실제 2부 리그 최종 순위(승격권) — 리그 종료 후', '연결'),
    ('match / hero_match', '주인공 1군 경기 기록 + 대진(상대 구단·라운드)', '연결'),
    ('hero_stat', '이번 시즌 현재 구단 1군 기록 합계', '연결'),
    ('appearance_count / club_goals', '구단별 1군 공식 경기(리그·컵·대륙) 출전·득점', '연결'),
    ('scored_and_lost', '1부 첫 N경기 중 주인공 득점 경기의 패배 수', '연결'),
    ('cup_eliminated / competition_stage_reached', '실제 코파 대진표(탈락일·결승 진출)', '연결'),
    ('award(league_top_scorer)', '리그 종료 시 득점표 1위(공동 포함) — 스토리 기록에 저장', '연결(공동 득점왕 처리 확인 필요)'),
    ('transferred', '스토리 기록의 소속 변경(이적 수락 즉시)', '연결'),
    ('npc_state', 'd.story.npc — characters job_timeline 또는 이벤트 효과', '연결(시간축 데이터 없음)'),
    ('story_started', '스토리 시작일', '연결'),
    ('unsupported', '—', '항상 false'),
]


def main():
    cat = loader.catalog()
    r = runtime.review()
    out = ['# LEGEND 스토리 — 게임 상태 연결표', '',
           f'데이터 {r["content"]} · 이벤트 {r["summary"]["events"]} · 발동 조건표 {r["summary"]["adapter"]} · '
           f'원문 조건 {len(r["mapping"]) + len(r["unmapped"])}건(연결 {len(r["mapping"])} · 부분 {sum(1 for x in r["unmapped"] if x["covers"] == "partial")} · '
           f'미연결 {sum(1 for x in r["unmapped"] if not x["covers"])})', '',
           '## 1. 조건 종류별 실제 게임 상태(producer)', '', '| 조건 | 판정 근거(엔진 상태) | 상태 | 조건표 사용 수 |', '|---|---|---|---:|']
    used = r['condition_types']
    for name, src, st in PRODUCERS:
        n = sum(used.get(k.strip(), 0) for k in name.split('/') for k in [k.split('(')[0]])
        out.append(f'| {name} | {src} | {st} | {n or ""} |')
    out += ['', '## 2. 원문 조건 → 연결된 producer (covers=full, 사용자 확인 필요)', '', '| 이벤트 | 원문 조건 | producer | 설명 |', '|---|---|---|---|']
    for m in r['mapping']:
        out.append(f"| {m['event']} | {m['requirement']} | {m['producer']} | {m['note']} |")
    out += ['', '## 3. 부분 연결(계속 false)', '', '| 이벤트 | 원문 조건 | 판정 가능한 부분 · 남은 부분 |', '|---|---|---|']
    for m in r['unmapped']:
        if m['covers'] == 'partial':
            out.append(f"| {m['event']} | {m['requirement']} | {m['note']} |")
    out += ['', '## 4. 미연결(producer 없음 → false, 이벤트 실행 차단)', '']
    groups = collections.OrderedDict()
    for m in r['unmapped']:
        if m['covers']:
            continue
        key = ''.join(ch for ch in m['event'].split('-')[0] if not ch.isdigit()).rstrip('ab') or m['event']
        groups.setdefault(key, []).append(m)
    for key, rows in groups.items():
        out.append(f'### {key} ({len(rows)})')
        for m in rows:
            out.append(f"- {m['event']}: {m['requirement']}")
        out.append('')
    out += ['## 5. 실행 대상에서 제외·대기', '',
            '- 조건표 resolution=excluded(실행 금지): ' + ', '.join(e['id'] for e in r['events'] if e['excluded']),
            '- 조건표 없음(AR11~23, 원문 대기): ' + ', '.join(i['where'].split('/')[-1][:-5] for i in r['issues'] if i['code'] == 'no_trigger_entry'),
            '- 실행 허용 목록(story_ext/runtime.json enabled_events): ' + (', '.join(r['summary']['enabled']) or '없음')]
    (ROOT / 'docs' / 'STORY-MAPPING.md').write_text('\n'.join(out) + '\n', encoding='utf-8')
    print('wrote docs/STORY-MAPPING.md')


if __name__ == '__main__':
    main()
