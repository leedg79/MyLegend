# LEGEND 스토리 엔진 (V37)

스토리 대본·이벤트·인물·CG를 코드 수정 없이 데이터 파일로 추가하는 구조. 일반 커리어와 기존 세이브는 그대로 둔다.

## 1. 폴더

| 위치 | 내용 | 누가 고치나 |
|---|---|---|
| `engine/story_data/` | 인수인계 데이터 v8 그대로(`data/`). **공개 저장소·engine.zip에 넣지 않음**(.gitignore). 게임에서는 기기에 불러온 스토리 팩을 엔진이 시작할 때 `/app/story_data`에 푼다 | 대본·설정 작업 |
| `engine/story_ext/` | 엔진 쪽 설정: 실행 허용 목록, 조건 연결, 예외 규칙, 중복 사건, 대회 이름, 실존 선수 DB ID, **사용자 결정(overrides.json)** | 엔진 검증 후 |
| `engine/story_engine/` | 코드: loader(등록·검사), world(실제 게임 상태 판정), scheduler(상태), quests, route, fixed, cg, runtime(API) | 코드 |
| 기기 IndexedDB | 스토리 팩: 대본·이벤트 데이터(`storydata/…`)와 CG·프로필 사진(`story/assets/…`) — 공개 저장소에 올리지 않음 | 사용자 |

스토리 팩 불러오기: 일상 › 스토리 › 검토 › '스토리 팩 불러오기'(또는 새 선수 만들기에서 스토리 모드 체크). 인수인계 zip을 그대로 고르면
data/ 폴더와 assets/ 폴더를 찾아 저장하고, 앱을 다시 열면 적용된다. 새 대본이 오면 같은 방법으로 다시 불러오면 된다(코드·배포 불필요).

## 2. 새 콘텐츠 넣기 (코드 수정 없음)

1. **이벤트**: `story_data/stories/<아무 폴더>/<EVENT_ID>.json` (형식: `docs/story_templates/EVENT_TEMPLATE.json`).
   파일 이름 = event_id. 대사는 원문 그대로, `{hero}`는 주인공 이름으로 바뀐다. 선택지는 `choices`(id·text·next·effects).
2. **발동 조건**: `story_data/config/triggers/<EVENT_ID>.json` 한 파일(또는 `trigger_adapter_review.json`에 항목).
   조건표가 없으면 실행되지 않는다(fail closed).
3. **실행 허용**: 조건·원문·분기·예외를 확인한 뒤 `story_ext/runtime.json`의 `enabled_events`에 ID를 하나씩 추가.
4. **인물**: `story_data/characters/<id>.json`. 진로가 시간에 따라 바뀌면 `job_timeline: [{from:'YYYY-MM', key, value}]`
   (예: Cici `study=madrid`) — 장면을 보지 않아도 NPC 진로는 이 시간축대로 진행된다.
5. **CG·프로필**: `cg/manifest.json` / `cg/portraits.json`에 `approved:true, available:true, files:[assets/...]`로 등록하고,
   그림 파일은 일상 › 스토리 › 검토 › 스토리 팩 불러오기로 기기에 넣는다(zip 안 `assets/cg/`, `assets/portraits/`).
   승인되지 않은 그림은 파일이 있어도 나오지 않는다. 그림이 없으면 그림 없이 진행, 프로필이 없으면 실루엣.
6. 검사: `python tools/check_story.py` (오류가 있으면 종료 코드 1).

## 3. 사용자 결정 (story_ext/overrides.json, 2026-12-16)

- David Micu: 능력치를 같은 비율로 낮춰 엔진 OVR 83. 신규 동료 3명(Rubén Ortega ST·Diego Navarro CM·Sergio Morales CB): 엔진 능력치 생성으로 OVR 82,
  라스팔마스가 실제로 승격한 다음 시즌에 1군 합류. 나이·국적은 데이터에 없어 임시값(placeholder).
- 고정 경기: 스토리 모드 경기에서 장면 실행과 무관하게 적용. 교체 투입·출전 시각·다른 선수 득점은 무시. LP03b는 드리블 4·유효슈팅 5.
  결승 해트트릭(copa_final → LP17)은 실제로 우승했을 때만 칭호 '어린왕자'.
- 바르셀로나 이적 제안: 승격·코파와 무관하게 라스팔마스 두 번째 시즌이 끝난 뒤 여름, 거절하면 다음 여름.
- T01 재정회의의 David 은퇴 전제 삭제. 득점왕 공동 수상. 같은 사건은 장면이 알림보다 먼저.
- 스토리 모드는 선택지·관계 수치 없음(스토리 인물은 버블맵에 분류별 고정 위치). 자유연애모드 전환 뒤 선택지·수치 활성(전환 시점 `free_romance.after_event` 미정).

## 4. 판정 규칙

- 조건은 실제 게임 기록으로만 판정한다(경기 기록·대진·순위·득점표·이적·나이). 날짜만으로 성취를 가정하지 않는다.
- 원문 조건(`required_signals`) 중 `story_ext/signal_bindings.json`에서 `covers: full`로 연결된 것만 판정하고, 나머지는 false.
- 상태: locked(조건 미충족) · eligible(볼 수 있음) · deferred(연기: 부상·승격 대기·이적 재제안 대기) · completed(실제로 봄) ·
  skipped(보지 않음, 완료 아님) · dormant(휴면: 관계 단절·다른 구단) · expired(기간·고유 경기 지남).
- 선행 이벤트가 skipped/expired면 다음 이벤트는 `story_ext/progression.json`의 대체 사실(예: LP01c → 실제 첫 리그 출전)로만 진행.
  대체 사실이 없으면 그 상황의 규칙대로 대기·생략·휴면.
- 첫 경기류 조건(고유 경기)은 그 경기가 있던 주에만 발동한다. 그 주를 놓치면 expired.
- 같은 사건(`story_ext/duplicates.json`)은 한 번만 실행. 먼저 본 이벤트가 사건을 차지하고 나머지는 skipped(duplicate).
- 연인 조건이 있는 이벤트는 주인공·상대 모두 18세 이상이어야 하며, 상대 나이 자료가 없으면 열리지 않는다.
- 퀘스트 보상(TP)은 `config/story_quests.json`만 지급원. 실제 성취 시 보상 키로 한 번만 지급(세이브에 키 저장). 장면 생략은 지급 사유가 아님.

## 5. 세이브

- 일반 커리어: `story` 키 없음 — 기존과 완전히 같은 저장 구조.
- 스토리 모드(개발 화면 `dev/`에서만 시작 가능): `d['story']` (`v`, `content` 데이터 지문, events, claims 등). 데이터가 바뀌어도
  진행 상태를 지우지 않고 새 데이터로 다시 판정한다.

## 6. API (web_bridge)

| 요청 | 설명 |
|---|---|
| `GET story` | 스토리 세이브 요약(상태 수, 볼 수 있는 장면, 퀘스트) |
| `GET story/review` | 검사 결과·조건 연결표·미연결 목록·예외 규칙·중복 사건·CG 현황(세이브 변경 없음) |
| `GET story/event/<ID>?preview=1` | 대화 데이터 미리보기(세이브 변경 없음). `preview` 없이 부르면 eligible일 때만 |
| `GET story/diagnose/<ID>` | 조건별 판정 근거 |
| `POST story {action:'complete', event, choices:[{scene, choice}]}` | 장면 완료(선택 기록·효과·사건 기록) |
| `POST story {action:'decline', event}` | `declinable:true` 이벤트만 거절 |
| `POST new {..., story_mode:'las_palmas'}` | 스토리 모드 시작(라스팔마스에서만, 스토리 데이터가 있을 때) |

## 7. 테스트

- 빠른 단위: `cd engine && python3 -m unittest tests_story.test_story`
- 인수 테스트(실제 2시즌): `python tools/story_season_run.py` → `python tools/story_acceptance.py` → `docs/STORY-ACCEPTANCE.md`

## 8. V38 — 대본 v10 통합 (2026-12-16)

- 대본 변환: `tools/story_convert_v10.py 빈이벤트.json 아리아나.txt 바르사S2(docx→txt) cc_choices.json` → `engine/story_data/stories/**`에 `screens`(한 번 누르면 한 화면, 화면마다 여러 줄)를 쓴다. 대사 문장은 바꾸지 않고 작업 메모만 뺀다(빠진 줄은 `tools/out/story_convert_report.json`, 공개 저장소에 올리지 않음).
- 주인공 이름: 대본의 `경헌`·`주인공`은 `{hero:은|는}` 같은 표시로 바꾸고, 실행 때 사용자 이름(한글 3자 이상이면 성 뺀 이름)과 받침에 맞는 조사로 바꾼다.
- 선택지: 스토리 모드에서 제약 없이 고른다. 관계 수치는 계속 끈다. 관계 상태(연인 등)만 선택(CC17)·완료(VV04, VV10)로 기록하고, 관계별 대사 묶음(`rel`)과 이전 선택 분기(`pick`, `only`)가 그 기록을 따른다.
- 발동 조건: `tools/story_triggers_v10.py` → `story_ext/triggers_v10.json`. 이 표에 있는 이벤트만 켠다. `after`는 [선행 이벤트, 최소 경과일]. 새 조건: date_after, any_of, season_month_after(구단 N번째 시즌 M월 이후), season_done, season_apps, route_offered, event_done_days.
- 보상: `story_ext/quests_v10.json`(기존 6 + 신규 32). 판정할 수 없는 목표는 `q_auto`(대상 이벤트 완료 시 달성). RP는 reward_points로 지급. 보상키당 한 번.
- NPC 진로: `story_ext/npc_timeline.json`(씨씨·이네스·아리아나·미유).
- 실제 이적: `story_ext/real_moves.json` + `story_engine/realmoves.py`. 스토리 세이브만, npc_market.advance를 감싸서 고정(메시)·날짜 이적(음바페·그리즈만·알베스·쿠티뉴·뎀벨레)·날짜 소식을 처리. 이적료는 이적 세계의 현재 시장가치.
- 대회·경기 소식: `story_engine/notices.py` + 스토리 팩 `config/notice_templates.json`(LG·CL·CP·SC·BM). 만들지 않는 것: LG04, CP02, BM03, BM05~08, BM11, BM12.
- 시험: `tools/story_playthrough_v10.py`(2018-07부터 212주, 장면 자동 재생, 바르사 제안 수락).
