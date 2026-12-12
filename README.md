# LEGEND (V23 웹판)

축구선수 성장 RPG. 파이썬 V44 엔진을 브라우저 안(Pyodide)에서 그대로 돌리므로 서버 없이 GitHub Pages에서 실행된다.

- 실행 주소: https://leedg79.github.io/MyLegend/
- 아이폰: Safari로 열고 **공유 → 홈 화면에 추가** 후 홈 화면 아이콘으로 실행(데이터 보존에 필요)
- 처음 실행할 때 엔진·실행기 약 13MB를 내려받는다. 이후에는 브라우저 캐시를 쓴다.
- **선수 DB(world_real.sqlite)는 이 저장소에 없다.** 처음 실행하면 `LEGEND-worlddb.zip`(또는 world_real.sqlite)을 기기에서 한 번 불러온다. DB는 기기 내부 IndexedDB(`legend-db/worlddb`)에만 저장된다.

## 저장 위치

| 데이터 | 위치 | 백업 |
|---|---|---|
| 커리어 진행 | 기기 내부 IndexedDB (`legend-db/save`) | 시스템 > 설정 > 저장 파일 내보내기 / 불러오기 |
| 선수 DB | 기기 내부 IndexedDB (`legend-db/worlddb`) | 원본 파일 보관, 시스템 > 설정 > 선수 DB 다시 불러오기 |
| 얼굴 사진 | 기기 내부 IndexedDB (`legend-db/faces`) | 시스템 > 설정 > 페이스팩 내보내기 / 불러오기 |

얼굴 사진은 저장소에 올라가지 않는다. 게임 화면에서 얼굴을 누르면 사진을 바꿀 수 있고, 바꾼 사진은 즉시 얼굴 DB에 저장된다.
페이스팩 zip 구조는 기존과 같다: `LEGEND-facepack/portraits/<선수ID>.webp|png|jpg` (+ manifest.csv 등은 그대로 보관했다가 내보낼 때 다시 넣음).

## V23 변경 (V22 기준)

- 시작 흐름: 로고 → 타이틀(새로하기·이어하기·아카이브·설정) → 선수 생성 → 인트로 → 홈
- 선수 생성: 이름, 국적, 생일(2002년 고정·월일 선택), 키·몸무게·주발 숙련도(프로필 표시만), 1·2포지션, 시작 리그·구단
- 세이브 슬롯 10개, 은퇴 시 아카이브에 기록 보관
- 가로 화면 전용, 화면 전체 스크롤 없음(넘치는 칸만 내부 스크롤), 두 번 탭 확대 금지
- 홈 대시보드, 능력치 20개 한 화면, 팀·인물 이름 터치 시 해당 화면 이동, 상단 뒤로가기
- 얼굴 DB: 원본/사용자 사진/백업 분리, 768px WebP 저장, 원본 복원
- 엔진 계산식은 V22(V44) 그대로. 새 선수 생성만 web_bridge.py에서 server.fresh() 순서를 따라 구성

## V26 변경

- NPC 이적시장 연동(`engine/npc_market.py`): 7·8·1월 이적 기간마다 transfer_world 규칙으로 전 구단 영입·판매·재계약 처리
- 성사된 이적은 선수단·경기 선발·구단 화면·이적시장 탭에 반영, 이적 기록(날짜·이전/이후 구단·이적료) 저장
- 세이브에는 바뀐 선수 정보·구단 재정·이적 기록만 저장(기본 세계는 같은 시드로 다시 생성)
- 주간 진행 알림에 이적시장 결과·우리 구단 이적 표시, 이적시장 탭에 최근 이적 기록
- 알려진 한계: NPC 계약 기간 감소·FA·임대·노화 미연동(원본 모듈 범위), 시장가치 보정 전

## V25 변경

- 선수·인물 정보는 새 창(시트)으로, ✕로 닫기. 창 겹쳐 열기 가능
- 주간 진행 창(진행 중… → 경기 결과·개인 기록), 알림 창(한 창에 모아 표시)
- 6각형 레이더(주인공: 실제 능력치, 다른 선수: 공개 스카우팅 추정치)
- 인물 대시보드: 기분(엔진 감정값), 관계 지표, 나와의 약속·연락, 최근 일
- 축구 > 전술(엔진이 쓰는 포메이션·선발), 축구 > 이적시장(전체 선수, 필터·정렬, 시장가치순)
- `engine/npc_market.py`: transfer_world 초기 모델로 시장가치·주급·계약 표시(잠정값)

## V24 변경

- 구단 선수단에 주인공 표시(현재 단계 그룹, '나' 표시)
- 인물 구분 정리: 가족(호칭: 아버지·어머니·누나 등) / 구단(소속+직책) / 친구 / 전문가 / 지인, 버블 색 범례
- 구단 인물 업무 메뉴(`engine/staff_world.py`): 감독 면담·출전 요구·콜업 요구·이적 요청, 단장·구단주 재계약·이적, 코치 개인 지도·약점 분석, 의료진 점검·재활. 잠정 수치
- 구단 로고 DB: `LEGEND-logopack/logos/{club_id}.png|webp|jpg|svg`, 설정에서 불러오기·내보내기, 구단 화면 큰 로고 눌러 변경
- 얼굴 ID의 `:`는 파일 이름에서 `_`로 (구단 인물: `CLUB_club-xxxx_2`)

## 폴더 구조

- `index.html`, `integration.js`, `style.css`, `integration.css` — 게임 화면(legend-v04 통합 UI)
- `app/web.js` — 엔진 워커 연결, 얼굴 DB, 선수 DB 불러오기, 파일 저장
- `app/start.js` — 시작 화면·선수 생성·슬롯·아카이브
- `app/intro.js`, `app/land.json` — 인트로(해안선: Natural Earth / world-atlas, ISC)
- `app/ui.js` — 게임 화면(홈·능력치·팀/선수/인물·설정)
- `app/worker.mjs` — Pyodide로 엔진 실행, 세이브 저장
- `app/engine.zip` — `engine/` 폴더를 묶은 실행용 파일 (직접 고치지 말 것)
- `engine/` — 파이썬 엔진 원본(server.py, V44 engine) + `web_bridge.py`(server.py의 HTTP 부분 대체). DB는 제외(.gitignore)
- `vendor/` — Pyodide 314.0.8, fflate (같은 주소에서 받도록 포함)

## 엔진을 고친 뒤

```
python tools/build_engine.py   # engine/ → app/engine.zip 다시 만들기
git add -A && git commit -m "..." && git push
```

`app/engine-version.txt`가 바뀌므로 기기에서도 새 엔진을 받는다.

## PC에서 시험

```
python -m http.server 8000
```

엔진을 PC 파이썬으로 직접 돌릴 때는 `engine/v44/world_real.sqlite`에 DB를 넣는다(커밋되지 않음).

브라우저에서 http://localhost:8000 (파일을 더블클릭해서 여는 방식은 동작하지 않음)

이전 파일: `LEGEND-v04.html`(단일 HTML 데모), `ui-preview.html`(UI 미리보기)
