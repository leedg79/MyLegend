# LEGEND 엔진 API — V35 (P0: 훈련·피로·부상 / P1·P2 조회)

UI는 기존과 같이 Worker를 통해 `web_bridge.get(path)` / `web_bridge.post(path, body)`를 호출한다.
브라우저 코드에서는 `api(path)`(GET)와 `action(path, body)`(POST, 저장됨)를 그대로 쓴다.
모든 POST는 성공하면 전체 화면 데이터(`GET state`와 같은 모양)를 돌려준다. 실패하면 `{"error": "..."}`이고 저장 상태는 바뀌지 않는다.

조회(GET)는 읽기 전용이다. 저장 상태와 난수 흐름을 바꾸지 않으며 테스트 `tests35/test_v35.py: test_readonly_queries`로 확인한다.

## 1. 주간 진행

`POST advance` — 본문 `{ "play_match": true, "extras": [...]? }`

- 월~금 오전·오후 구단 훈련 10회는 자동으로 들어간다. 포지션 그룹(GK/DF/MF/FW)마다 프리셋 3개를 주마다 돌아가며 쓴다.
- `extras`를 보내면 개인 추가 훈련 계획이 저장된 뒤 진행된다. 보내지 않으면 저장된 계획을 쓴다.
- 예전 본문의 `sessions`와 `session_types`는 무시된다.
- 진행 순서: 첫 경기 전 날들(훈련·휴식·부상 판정) → 경기 시뮬레이션 → 남은 날들(경기 부상은 그날 실제 출전 시간으로 판정)
- 훈련 중 부상을 당하면 그 주 경기에 나가지 않는다.

## 2. 개인 추가 훈련 계획

`POST training_plan` — 본문 `{ "extras": [ {"day": 0~6, "slot": "am"|"pm"|"eve", "type": "<훈련 종류>"} ] }`

- `day`: 0=월 … 6=일. 평일은 `eve`(저녁)만 가능하다. 주말은 `am`·`pm`·`eve` 모두 가능하다. 경기 날에는 자동으로 빠진다.
- 같은 칸에 두 개를 넣을 수 없다. 최대 21개.
- 오류 메시지: `평일 오전·오후는 구단 훈련 시간`, `같은 시간에 두 훈련 불가`, `추가 훈련 오류`

훈련 종류(`type`)

| id | 이름 | 분류 | 강도 | 피로 | 유동 위험 | 기타 |
|---|---|---|---|---|---|---|
| technique | 기술 | 기술 | normal | +2 | +0.5 | |
| finishing | 마무리 | 기술 | normal | +2 | +0.5 | |
| defending | 수비 | 기술 | normal | +2 | +0.5 | |
| tactics | 전술 | 전술 | normal | +2 | +0.5 | |
| position | 포지션 | 전술 | normal | +2 | +0.5 | |
| team | 팀 훈련 | 전술 | normal | +2 | +0.5 | |
| analysis | 영상 분석 | 정신 | normal | +2 | +0.5 | 판단력·시야·집중력 AXP |
| speed | 스피드 | 신체 | high | +2 | +1 | |
| strength | 근력 | 신체 | high | +2 | +1 | |
| recovery | 회복 | 회복 | recovery | −10 | −3 | |
| prevention | 부상 예방 | 예방 | prevention | −3 | −3 | 예방 점수 +0.1 |

모든 날 밤에 일일 휴식이 적용된다(피로 −5 × 회복 탄력성 스킬, 유동 위험 −1).
경기 피로는 `20 × 출전분/90 × (1.25 − 0.5 × S)`, 유동 위험은 `+3 × 출전분/90`이다. S는 지구력·회복력 지수다.

## 3. 훈련 화면 데이터

`GET training` 또는 `GET training?extras=<URL 인코딩한 JSON 배열>`

`extras`를 주면 저장하지 않고 그 계획으로 예측만 다시 계산한다(미리보기).

```
{
  "forecast": {
    "schedule": { "group": "FW", "preset": 2, "days": [
      { "date": "2018-07-09", "weekday": 0, "day_ko": "월", "match": false,
        "slots": [ { "slot": "am", "kind": "club", "type": "recovery", "name": "회복",
                     "category": "회복", "intensity": "recovery", "risk": 0.0142 } ],
        "fatigue_end": 0.0 } ] },
    "expected_minutes": 0,          // 최근 5경기 평균(선발 예상이 아니면 0)
    "sessions": 11,
    "by_category": { "회복": 1, "전술": 5, "기술": 4, "신체": 1 },
    "axp": { "touch": 21.3, ... },  // 다음 주 예상 AXP(실제 진행과 같은 함수 growth_core)
    "axp_total": 287.4,
    "gains": { "shooting": 1 },     // 예상 능력치 상승
    "familiarity": { "now": 0.6, "after": 0.611 },
    "fatigue_start": 0.0, "fatigue_path": [0.0, 1.0, ...], "fatigue_end": 0.0, "floating_end": 0.0,
    "week_injury_p": 0.17,          // 이번 주 한 번 이상 다칠 확률(%)
    "staff": [ { "id": "CLUB:club-…:2", "name": "Diego Torres", "job": "감독", "role": "manager", "text": "…" } ]
  },
  "last_week": { … 아래 5절 … },
  "extras": [ { "day": 1, "slot": "eve", "type": "technique" } ],
  "types": [ { "id": "recovery", "name": "회복", "category": "회복", "intensity": "recovery" }, … ],
  "slots": { "club": "월~금 오전·오후", "extra": "평일 저녁, 경기 없는 주말 오전·오후·저녁" },
  "group": "FW", "preset": 2, "presets": 3
}
```

- 슬롯 `kind`: `club`, `extra`, `match`, `rest`
- 슬롯 `intensity`: `normal`, `high`, `recovery`, `prevention`, `match`, `rest`
- `risk`: 그 활동 1회의 부상 확률(%)
- 부상 중이면 훈련 슬롯에 `"skipped": "injury"`가 붙는다.
- `staff[].id`는 인물 ID다. 얼굴과 인물 화면은 기존 인물 ID 체계로 연결된다.

## 4. 몸 상태와 부상

`GET state`의 `body`(요약)와 `GET injury`(전체)

```
{
  "risk": {
    "fixed": 26.4,          // 고정 위험: 지금 나이·지구력·회복력으로 한 시즌 정상 일정 시 부상 확률(%), 예방 효과 반영
    "season_base": 26.4,    // 예방 효과 빼기 전
    "floating": 2.0,        // 유동 위험(0 이상)
    "fatigue": 12.2, "fatigue_band": 0, "fatigue_mult": 1.0,
    "match_p": 0.679,       // 지금 상태로 90분 경기 1회 부상 확률(%)
    "training_p": 0.0163,   // 지금 상태로 훈련 1회 부상 확률(%)
    "protection": { "prevention_points": 0, "prevention": 0, "discipline": 0, "medical": 0, "medical_recovery": 0 },
    "parts": [ { "part": "thigh", "name": "허벅지", "count": 0, "weight": 0.28 }, … ],
    "note": "부위 값은 부상이 났을 때 그 부위일 상대 비중이며 부위별 절대 확률이 아님"
  },
  "current": null | { "id": "INJ3", "severity": "moderate", "severity_ko": "경증", "part": "thigh", "part_ko": "허벅지",
                      "type": "muscle", "type_ko": "근육 손상", "detail": "오른쪽 햄스트링 부상", "days": 18,
                      "remaining": 11, "activity": "match"|"training", "date": "2019-02-16", "week": 33, "age": 17 },
  "history": [ … 끝난 부상, 최근순, "ended" 날짜 포함 … ],      // injury 전체 조회에만
  "counts": { "head": 0, "arm": 0, "trunk": 0, "hip": 0, "thigh": 1, "knee": 0, "calf": 0, "ankle": 0 },
  "retire_offer": null | { "injury": "INJ9", "chance": 0.4, "status": "pending"|"rehab"|"retire" },
  "severity_table": [ { "id": "micro", "name": "미세손상", "days": [1, 5], "p": 0.35 }, … ],   // injury 전체 조회에만
  "log": [ { "week": 33, "text": "경기 중 부상 — 오른쪽 햄스트링 부상 (경증, 18일)", "kind": "injury" } ], "log_n": 1,
  "last_week": { … 요약 … }, "extras": [ … ], "condition": 87.8
}
```

- 부위 id: `head` 머리, `arm` 팔, `trunk` 허리(몸통), `hip` 고관절, `thigh` 허벅지, `knee` 무릎, `calf` 종아리, `ankle` 발목
- 종류 id: `sprain` 염좌, `contusion` 타박, `fracture` 골절, `laceration` 자상·열상, `muscle` 근육 손상, `ligament` 인대 손상, `tendon` 건 손상, `dislocation` 탈구, `concussion` 뇌진탕
- 강도 id: `micro` 1~5일(35%), `minor` 1~2주(30%), `moderate` 2~4주(20%), `serious` 4주~3달(10%), `major` 3~6달(4%), `severe` 6달~1년(1%)
- 결장일 = 기본일 × (1.2 − 0.4 × 회복력/100) × (1 − 전담 의료진 회복 효과)
- `current.legacy: true`는 V34 이전 세이브의 부상이다. 세부 기록이 없으므로 부위·종류를 만들어 넣지 않는다.
- 실루엣 색 표시는 `parts[].weight`(상대 비중)와 `counts`를 쓴다. 절대 확률처럼 표기하지 않는다.
- `condition = 100 − fatigue`. 경기 능력치 페널티는 이 값 하나로만 계산한다(피로 30 초과 시 주력·가속·지구력 −1~−6).

### 은퇴 권유

35세 이상이 중상·심각 부상을 당하면 확률적으로 `retire_offer.status = "pending"`이 된다.
확률은 중상 기준 35세 10%이고 1살마다 +10%p이며, 심각은 2배다.

`POST retire_advice` — `{ "retire": true|false }`
- `false`: 재활을 선택한다(`status: "rehab"`).
- `true`: `status: "retire"`가 된다. 실제 은퇴 처리는 기존 Worker `retire` 기능(설정 → 은퇴)으로 한다.

## 5. 지난주 실적

`GET training`의 `last_week`(전체), `GET state`의 `body.last_week`(요약)

```
{ "week": 6, "schedule": { … 실제로 진행된 일정, 슬롯마다 done/skipped/injury/minutes/risk … },
  "attended": ["recovery", "technique", …], "sessions": 11, "by_category": { … },
  "injuries": [ … 그 주에 생긴 부상 … ],
  "fatigue_start": 0.0, "fatigue_end": 16.1, "floating_start": 0, "floating_end": 2.0,
  "prevention_start": 0, "prevention_end": 0, "injury_days": 0,
  "axp": { "touch": 20.1, … }, "gains": { "shooting": 1 } }
```

## 6. 상점(부상·피로 관련)

`POST shop_buy {key}` → `POST shop_use {key}`

| key | 이름 | 효과 | RP(잠정) |
|---|---|---|---|
| fatigue50 | 피로 회복 포션 | 피로 50% 제거 | 1,000 |
| fatigue100 | 완전 회복 포션 | 피로 100% 제거 | 2,500 |
| prevent1 | 부상 예방 밴드 | 예방 점수 +1 (부상 위험 −1%) | 3,000 |
| prevent3 | 부상 예방 키트 | 예방 점수 +3 | 7,000 |
| prevent5 | 맞춤 깔창 | 예방 점수 +5 | 12,000 |
| prevent10 | 전신 예방 프로그램 | 예방 점수 +10 | 20,000 |
| injury25~100 | 부상 포션 | 남은 부상 기간 25~100% 단축(기존) | 기존 |

- 예방 효과는 모두 합쳐 최대 −30%다. 상한에 이미 도달했으면 `예방 효과 최대` 오류가 나고 아이템은 소모되지 않는다.

## 7. 저장 호환

- 불러올 때 `migrate()`가 `save_version: 35`를 붙인다.
- 기존 키는 그대로 두고 `body`와 `training_plan` 기본값을 추가한다.
- 기존 컨디션은 피로로 옮긴다(`fatigue = 100 − condition`).
- 과거 부상 이력은 만들어 넣지 않는다.
- 테스트 저장소는 IndexedDB `legend-db-dev`를 쓰므로 원본 게임 세이브(`legend-db`)와 섞이지 않는다.

## 8. 조회 API (P1·P2, 모두 읽기 전용)

| 요청 | 내용 |
|---|---|
| `GET club/<id>` | 기존 `id,name,league,roster`에 더해 `country, country_code, continent, reputation, grade(세계/대륙/국가), strength, finance{revenue,cash,transfer_budget,reserve,payroll,source}, policy{scouting_scope,scouting_accuracy,risk_aversion}, results[{competition,position,teams,played,points,won,drawn,lost,gf,ga} 또는 컵 {alive,winner}], stats_season`. `roster[].stats = {apps,minutes,goals,assists,dribbles,rating,tackles:null,saves:null}` |
| `GET matches?season=&competition=` | 주인공 경기 기록 `rows[{id(경기 ID),date,season,competition,club,tier,opponent,score,minutes,goals,assists,shots,passes,completed,key_pass,dribbles,tackles,interceptions,rating}]`, `totals{apps,minutes,…,rating,per90{…}}`(출전 0분이면 per90은 null), `filters{seasons,competitions}` |
| `GET standings?league=&tier=0\|1\|2&date=YYYY-MM-DD` | 해당 날짜까지 끝난 경기로 다시 계산한 순위표. `dates`(경기일 목록)로 라운드별 순위 이력을 그릴 수 있다. `table[{position,team,name,P,W,D,L,GF,GA,GD,Pts}]` |
| `GET world` | `continents[{name, countries[{code,name,leagues[{code,division,teams}]}]}]`, `club_competitions[{code,name,season,remaining,winner}]`, `national[{code,fixtures}]`, `national_events` |
| `GET market?q=&nation=&league=&role=&tier=&club_id=&age_min=&age_max=&value_min=&value_max=&sort=<열>&order=asc\|desc&page=&size=` | 기존 시장 목록과 열 구성이 같다. 이름·구단 검색, 필터, 정렬, 페이지(`total,page,size,pages`)를 지원한다. 쿼리가 없으면 예전 응답 그대로 |
| `GET next_match` | 다음 경기 `match{id,date,competition,home,away}`, 엔진이 쓰는 포메이션, 양 팀 최근 5경기, 상대 전적. 결과를 미리 계산하지 않음 |
| `GET missions` | 미션 `{…기존 필드, person{id,name,job}, condition, left, reward_text, fail_penalty}`, 약속 `{…, person, topic_name, hours, cost, when{week,date:null,time:null,place:null}, missed_penalty{intimacy:-3,trust:-5}}`, 연락함 |
| `GET assets` | `net_worth = 현금 + 투자 평가액 + 소유 주택 + 차량 − 미납금`(임대 주택 제외), `investments[{kind,principal,value,profit,rate}]`, `snapshots[{month,net_worth,cash,investments,house,cars,arrears,income{분류:합계},expenses{living,house,cars,staff{역할:월비용},tutor}}]`, `ledger`(최근 300건, 최신순), `by_month{YYYY-MM:{분류:합계}}` |
| `GET personal_staff` | `staff[{role,label,hired,person{id,name,job},grade,months_left,effect,monthly_fee}]`, `fees{A,B,C}` |

- 스킬: `GET state`의 `hero_sys.skills[]`에 `now, next, cost`와 함께 `unlock`(해금 조건)이 붙는다.
- 월 스냅샷은 V35로 진행한 달부터 저장된다. 그 이전 달의 세부 지출은 원장에 `monthly_expenses` 한 줄만 남아 있어서 쪼갤 수 없다.

## 9. 아직 없는 것

- NPC의 부상과 은퇴: 웹 세계에는 NPC 은퇴 시스템 자체가 없어서, 부상 은퇴를 붙일 대상이 아직 없다.
- 경미한 부상을 안고 출전하거나 부상이 악화되는 규칙: 부상 중에는 출전하지 않는 기존 규칙을 유지한다.
- 경기 직후 스태미나 80% 즉시 회복 안: 명세상 미확정이라 넣지 않았다.
- 직전 경기의 실제 위치, 평균 위치, 히트맵: 매치엔진에서 좌표를 모으는 작업이 필요하다. 지금은 `next_match.last_match_detail`가 null이다.
- 선수 태클·세이브 시즌 기록, 이적 선수의 구단별 분할 기록: player_stats에 해당 필드가 없어 null이다.
- 리그 팀 점유율·슈팅·패스 성공률: NPC 간이 경기에는 이 통계가 없어 `unsupported`로 표시한다.
- 구단 명성 등급 지역·무명: DB 구단 명성이 64/72/84 세 값뿐이라 세계·대륙·국가만 나온다.
- 시장가치 변동 이력, 이적 뉴스 분류(확정·협상·이적설·만료), 에이전트 연락망·소개 요청: 다음 단계.
- 미션 실패 패널티: 현재 엔진에 없다(`fail_penalty`로 '없음'을 표시).
- 약속 날짜·시간·장소: 약속이 주 단위라 null이다.

## 10. GPT UI10 연동 (`data.ui_v4`)

`GET state`(모든 POST 응답 포함)에 `ui_v4`가 붙는다. 엔진 `ui_adapter.build()`가 실제 상태로 만든다. 값이 없는 항목은 null이고, 이때 UI는 예시 데이터가 아니라 '연동 대기'를 표시한다.

| 필드 | 출처 |
|---|---|
| training_schedule `[7][오전,오후,추가]` | 다음 주 예측 일정(경기일 `match`, 빈 날 `rest`) |
| training_forecast `{axp, fatigue, injury, sessions}`, training_result `{axp, familiarity, sessions}` | 예측 / 지난주 실적 |
| coaches `[{id,name,role,advice}]` | 구단 스태프 조언 |
| injury_regions `[8]`, injury_history `[{region,date,diagnosis,days}]` | 부위 상대 위험 지수(고정 위험 × 부위 비중 × 8, 최대 100), 부상 이력 |
| hero_sys.fatigue / injury_risk / fixed_injury_risk / dynamic_injury_risk | 피로, 이번 주 부상 위험 %, 고정 위험(시즌 %), 유동 위험 |
| attribute_history `{기술,정신,신체: [월별 평균]}`, market_value_history `[백만 €]`, net_worth_history `[백만 €]` | V35 이후 매달 저장 |
| rank_history `{리그: [경기일별 순위]}`, league_players `{리그: [...]}` | 순위 재계산, 시즌 선수 기록(태클·세이브 null) |
| next_formation, opponent_formation, head_to_head, next_analysis | 다음 경기 조회 |
| match_position, previous_analysis | 직전 경기(평균 위치는 null) |
| staff_effects, mission_history, appointment_effect, appointment_penalty, capabilities | 개인 스태프 효과, 완료·실패·불이행 기록, 약속 효과·불이행 감점, 지원 기능 |
| club_details, roster_stats | 화면 쪽 `app/ui_v4.js`가 `club/<id>` 조회 결과로 채움 |
| match_heatmap, average_position, agent_contacts, agent_work | 엔진 미지원(null) |

훈련 화면의 '추가' 칸을 고르면 `app/ui_v4.js`가 `POST training_plan`(그 요일 저녁 칸)으로 저장한다.
