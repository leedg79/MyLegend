# LEGEND LIFE v0.1.0 — Cádiz
Standalone browser experiment. Open `life/index.html` through an HTTP server or GitHub Pages. Does not write root or DEV saves; storage key `legend-life-v1`.

## Play
Start at home on 2 July 2018, talk to father, go outside. Use WASD / arrow keys or the touch joystick; E / action enters nearby places. At a venue, talk to residents or wait. The clock advances during walks, activities, conversations and waiting. Meet NPCs in person before calling them. Book an appointment, go to its place within ±60 game minutes. Private homes need a valid appointment. See memories, relationship values, pending/fulfilled/missed appointments and event history in Records.
Five NPC schedules, 10 prototype scenes grouped over the GIO00–19 range, per-character free topics, once-only events, relationship cooldown, save/recovery. Dialogues are new prototype adaptations of the previously discussed character/episode outlines, not an exhaustive or verbatim GIO script. The original full set of branching events and expression/portrait CGs is not included. Characters are temporary low-poly avatars.
  
## Geography and sources
- Cádiz municipal tourist map, May 2017: https://turismo.cadiz.es/system/files_force/documentos/PLANO%20CADIZ%20PDF.pdf?download=1
- Old town coastline, main geographic axes (Alameda Apodaca, Campo del Sur, Avenida de Andalucía, Paseo Marítimo), major landmarks and stadium's 2018 name are referenced. Original game schematic, not a reproduction of map artwork, not a 2018 cadastral or GIS snapshot. Simplified street segments and distances; schools, houses, dojo and training site are fictional placements. Low-poly extruded geometry is projected to 2D Canvas (no external 3D library).
- Optional existing background CG references are read-only relative links to DEV; scene falls back to procedural interior if no asset. No root/DEV modification.

## Tests
`node life/engine.test.mjs` — pure JS state, relationship, event duplication, collision, all 15 doors reachable via walkable flood-fill, event gating, appointment overlap and expiry, save/recovery. 
iPhone landscape responsive CSS supplied with safe area handling, flex transcript scrolling and compact choices. Local Playwright browser launch was blocked by missing Chromium executable; actual viewport/device verification is not certified.

## v0.2.0 — Cádiz city map
The primary playable app remains `/life/`. It now uses the approved 2.5D sprite artwork, rather than its earlier low-poly block renderer. The art-test sandbox remains under `/life/art-test/`.

- Six north-up compressed districts connect the old town, Puerta de Tierra, Santa María del Mar, Victoria, La Laguna/Carranza, and Cortadura. 22 usable place entrances, 30 decorative urban buildings, coastal roads, parks, street furniture, pavement and beach strips.
- Historic landmarks are independent original game sprites: Ramón de Carranza stadium (2018 name), cathedral, Puerta de Tierra, Mercado Central, modern residential building, and training pitch. The stadium is inspired by the 2018 steep blue/yellow stands, not a measured reconstruction. Cathedral/gate/market are likewise artistic approximations.
- Existing public SD character sprites are used in the map and dialogue portraits until separate approval is granted for the revised reference-derived atlas. Previous Hio directional walk cycle is retained. No reference photos are shipped. Public access to third-party sites is not required for map rendering or navigation. Existing optional DEV scene CG paths remain unchanged.
- Click 지도, choose a pin or a place, then 길 따라 이동 (collision-aware walking) or 직접 이동 (manual joystick/WASD). The walking mode may be interrupted by joystick or keyboard. Zoom controls allow closer inspection of buildings. Entrances use the visual street facades; buildings that genuinely obstruct the player fade.
- Original relationship, event, appointment and time systems remain in place. The existing LIFE-only save key is preserved. Older coordinates are migrated to the revised home/active venue entrance; progress, relationships, memories and appointments are retained. The root/DEV game is not modified.

### Geographic basis and limitations
- 2017 Cádiz municipal tourist map: https://turismo.cadiz.es/sites/default/files/documentos/PLANO%20CADIZ%20PDF.pdf
- 2016 provincial beach catalogue: https://www.dipucadiz.es/export/sites/default/transicion-ecologica-y-desarrollo-urbano-sostenible/.galeria_de_ficheros/docu_playas/CATALOGO-DE-PLAYAS-2016.pdf
- September 2018 Carranza stadium feature: https://aegreenkeepers.com/wp-content/uploads/2018/11/AF_GREENKEEPERS_N_68_sep_2018_WEB-1.pdf (p.23)
- Stadium location/2018 naming: https://es.wikipedia.org/wiki/Estadio_Nuevo_Mirandilla
- Real landmarks and coastal order are referenced, but road coordinates, distances, the fictional school, homes, café, dojo, shop, and city practice field are gameplay approximations. No surveyed map or official club training facility is reproduced.
- Existing story venue activities remain prototypes. Three approved interior illustrations (home, cafe, dojo) are actual room sprites; other venues use exterior/open-space art previews rather than complete custom interior rooms or a football match simulation.

### Verification
`node life/engine.test.mjs` and `node life/navigation.test.mjs`: existing story state, walkability, all 22 routes, migration; `node life/art-test/depth.test.mjs`: 60 facade tests. Chromium mobile touch emulation at 390×740 and 844×390: home exit, map selection, physical automated walking to the stadium, entry, art and JS checks. Real iPhone/Safari hardware and sustained performance not yet verified.

### Interior design direction
Building entry will use scene CGs and character portraits with conversation and activity choices rather than explorable floorplans. Per-venue CG integration is a future step.

## v0.2.1 — Facade-aligned street projection
- Existing artwork is preserved. The ground and urban streets share a measured asymmetric projection (32.7° / 12.1°), fitted to the building base edges. The coastline retains its natural shape, and the overview remains north-up.
- Shared footprint geometry aligns ground shadows, doorway positions, collision and depth sorting; screen-based joystick and keyboard inputs use the inverse projection. The southern street grid is regularized, preserving 22 destinations across six districts, with 36 decorative buildings. Existing v0.2.0 outdoor save coordinates migrate to the updated grid.
- `node life/projection.test.mjs`, `node life/navigation.test.mjs`, and `node life/engine.test.mjs` passed, including 54 aligned urban road segments, all 22 destination routes and save migration. Chromium mobile viewport checks (390×740 and 844×390) passed at home, Alameda and stadium; real iPhone/Safari hardware is not verified. Individual sprite angles remain approximate.

## v0.3.0 — Autonomous NPC life
- Loads the independent character JSON (same origin; HTTP server required). Five autonomous NPCs, not the player template. Daily routines cover sleep, meals, duties, school terms, summer workshops, weekends, hobbies and role-specific work. The calendar is a gameplay approximation, not a historical Spanish school/holiday database.
- NPCs travel for ten game minutes between local destinations; outdoor rendering follows cached collision-aware paths. Distant cities are simulated semantically; no Paris/Madrid playable map yet. While no panel/dialogue is open the clock advances at one minute per five idle seconds, or one minute per walking second. Panels pause the clock; existing explicit wait actions remain.
- Dated independent anchors run on day boundaries; major education/job transitions use September 1, other dated anchors January 1. Undated anchors are not fabricated. The temporary retirement rule treats continuous unresolved rehabilitation through 2020 (at least 600 days) as grounds for retirement unless explicitly prevented; the real football engine may supply recovery/retirement facts. No actual match outcomes are generated. The default sports reporter employer is Marca; no romance/relationship outcomes are forced.
- Protected work/school/sleep and authoritative commitments block new appointments. Existing appointments are retained for legacy save compatibility; official commitments can cancel conflicting appointments. Use `addLifeCommitment(state,{id,npc,start,end,city,place,activity})` for future external fixture/work inputs; `setLifeFact(state,key,value)` for career decisions. No fixture feed is currently integrated. Distant NPCs can still be phoned, but cannot physically meet in Cádiz.
- Existing schema 1 and key remain unchanged. `state.life` adds the NPC phases/cities, event log, facts and commitments; legacy saves reconstruct deterministic past milestones without rewriting player history, and invalid NPC substate is rebuilt. The life clock is game time, not wall-clock elapsed while the game is closed.
- Run `node life/life-schedule.test.mjs`, `node life/characters.test.mjs`, `node life/engine.test.mjs`, `node life/navigation.test.mjs`, and `node life/projection.test.mjs`.

## v0.3.1 — Street life
- Optional 20-minute excursions during free periods (minute 25–45 of selected daytime hours): walk from the scheduled venue, pause in the street, return. Existing appointments, work, sleep and scheduled transit take priority. Indoor occupants and street interaction use the same deterministic actor positions. Named NPCs living outside Cádiz are not spawned.
- CC/Inés and David/Angelina share an excursion only when both are free at the same venue. The companions walk together, pause with short ambient dialogue, then return. This does not yet model evolving NPC-to-NPC relationship scores.
- Nearby NPCs are interactable through E / action; when a door or more than one NPC is nearby, choose the target from the interaction panel. Reach is limited to 14 map units with a clear line between actors. Busy commuters offer a quick greeting; casual encounters use existing response, contacts and affinity logic without consuming venue story events. Familiar NPCs (affinity >=20) and initially outgoing CC can greet first; the 180-minute per-person cooldown is saved. A greeting does not force dialogue or grant affinity.
- Up to 20 anonymous citizens by day, 10 in early/late hours and 4 overnight use prevalidated short sidewalk segments local to the camera area; they aren't saved or romance/contact NPCs. Walking and standing cycles are deterministic game-time behavior. Named NPC art retains the existing individual sprites with lightweight procedural bob, body sway and facing; unique eight-direction walk sheets remain future asset work.
- Bounded route cache (256 entries), local crowd-cell cache (64 cells), one-time sidewalk validation and off-screen render culling. No crowd A* per frame. These are workload limits, not a measured iPhone FPS guarantee.
- Existing storage schema/key and world coordinates retained; a v0.3.0 save adds the optional greeting cooldown only when needed. No new story assets required.
- Tests: `node life/street.test.mjs` covers street behavior, collision, proximity, crowd and save migration; `node life/street-ui.test.mjs` runs production module startup and interactions against a minimal DOM/canvas adapter (not a real device or visual test). Previous five regression suites still apply.

## v0.4.0 — Personality and social causality
- `personality.json` is a read-only field subset exported from the supplied LEGEND-DB-rebuilt.zip / world_real.sqlite, 101 social NPCs and 59 story characters. Six explicitly mapped LIFE IDs use it; the other 154 profiles are available for later expansion, not autonomously spawned. No club, location, birth date, career or source SQLite data was changed. The latest LIFE character DB remains authoritative for family, age and career. David's source MBTI ESTP is used for behavioral scoring while LIFE narrative traits remain intact.
- `social.mjs` implements directed relationships (30 edges across six people), affinity, trust, respect, conflict and optional adult romantic interest, as well as NPC joy/sadness/anger/anxiety. Existing `relations` remains the compatible affinity projection. A player's outward edge records their expressed choices, not an inferred emotional state. Missing source numerical values use documented MBTI/trait-based gameplay defaults; these are not additional measured source attributes.
- Appraisal sequence: fixed personality, actual schedule/context, relationship and recent memory, decaying emotion, deterministic score/threshold, action/outcome, directed relation and emotion change, bounded memory/audit. Scores are gameplay heuristics, not psychological predictions. Declining politely does not cost affinity; disrespect and missed promises can impair trust. Recovery/repair is possible. Approved story event text and original affinity awards are preserved.
- Existing phone, free dialogue, street greetings, companion walks, appointment consent/cancellation/attendance/missed appointments use this layer. Phone calls during protected duties and invitations with invalid times are refused. New proposals appear under Contacts; no appointment is made before explicit acceptance and schedule recheck. Player decisions aren't automated. New adult interest choice is gated by both ages, source permission, relationship and acceptance; age with unknown birthday is conservative. Other adult romance dimensions are preserved in the source subset for future relationship/romance systems; no automatic relationship, marriage or breakup.
- Autonomous NPC-NPC exchanges occur at 13:00 and 20:00 only when both are free and co-located or established friends/family communicating remotely. Small diminishing changes avoid daily affinity inflation. Actual life milestones cause one-time emotional appraisals, including family reactions; no fictional career outcome is added. Time jumps visit chronological life-day boundaries, scheduled interaction times and appointment expiry; legacy saves start causality at their saved date without fabricated past exchanges.
- Save schema/key unchanged; optional `social` substate contains the directed edges, bounded memories (24/edge), audit (180), proposals (40), and life appraisal history. Legacy affinity/coordinates, schedule, and player memories remain intact. Tests: `node life/social.test.mjs` `node life/social-ui.test.mjs` plus existing seven regression suites. Browser adapter tests verify UI wiring, not a physical device, visual output, or framerate.

## v0.5.0 — layered psychology, durable memories and relationship routes

- The existing social schema and save key remain unchanged. Optional `social.psyche` schema 1 seeds 30 directed edges and 15 shared pair records; it imports only authentic retained v0.4 memories, never invents events. Source character/personality DBs, teams, schedules and scripted dialogue stay untouched.
- L1 separates personal mood (18-hour half-life) and directed momentary feelings (2 days); L2 tracks attachment, love, resentment, jealousy and longing (120 days); L3 reads existing affinity, trust, respect, attraction and conflict; L4 reads source-derived temperament. The player has no synthesized personal or directed feelings; player signals are explicitly expressed. The half-lives and gates are initial tuning, not empirical psychological measurements.
- Every existing outcome (including NPC-to-NPC interactions, appointments and story answers) feeds independent directed memories, with lower-weight reverse observations. Per edge: 48 recent events, 128 ranked milestones, up to 128 named facts, cumulative counts/valence; memory recall scores importance/age and optional topic. Old low-priority events are compacted, not kept individually forever. Facts are visible only to the receiving edge. Legacy retained events are migrated without replaying their effects.
- Friend/close friend gates use observed distinct days, trust and affinity. Interest/explore/flirt/confirm require explicit directional signals, thresholds and 7 days between later stages. Rejection or loss of trust clears progression signals and creates a cooldown (14 days); withdrawal creates a 30-day cooldown. No fallback into a romantic or adult partnership is automatic. Known family and spouse definitions are preserved; source-ineligible pairs cannot enter new romantic agreements.
- `psychology(s,a,b)`, `recallMemory(s,a,b,{topic,outcome,limit})`, `knownFact(s,a,b,key)` and `relationshipState(s,a,b)` expose internal data to future dialogue/report modules, not player-facing secret readings. `relationshipSignal(s,a,b,stage,accepted)`, `setRelationshipWish(s,a,b,wish)`, `relationshipAgreement(s,a,b,kind,accept)` are engine hooks for authored dialogue/decisions: each participant must explicitly consent to the same status within 14 days, and either can withdraw. No adult interaction scenes are implemented. The existing game UI can still express interest via v0.4 dialogue; later stages/agreements need v0.5.x dialogue wiring. NPCs already process autonomous ordinary interaction, but no new romantic preferences for NPC pairs are invented. A-D category and coarse traits are available; the full 58-type taxonomy, detailed motivations and relationship reports remain future content.
- Test: `node psychology.test.mjs` (20-year elapsed vs daily equivalence, directed mood/facts/recall, refusal/return, mutual agreement and mismatched wishes, migration); run all `*.test.mjs` for regression. Actual iPhone hardware not tested.

## v0.5.1 — situations, reaction policy and information

- `situations.mjs` records the approved 5 subject groups, 12 motivations, 17 interpretations, 12 reactions, 10 flows, five expression axes, six disclosure levels, eight action strategies, three player intervention kinds, seven basic emotion axes and 50:30:20 target content split. Pattern IDs describe semantic beats, not randomly generated sentences. The split is a soft priority in `topicPlan` when a future content caller supplies session mix and eligible candidates.
- `response.mjs` uses the v0.5.0 four-layer coordinates to compute a seven-emotion **derived view**, with intensity/depth and approximate dominant half-life. Existing emotion fields and relationship values remain the source of truth for compatibility; no extra seven persistent meters. It computes interpretations, understanding/misunderstanding, confidence, attitude, motivation, disclosure range/desire/inhibition, response pattern/flow, expression and whether a future authored node requires an opinion or decision. Thresholds and weights are initial tuning. Existing story and free-topic wording remains unchanged; the current UI attaches internal plans and still renders its existing choices. `resolveInteraction` is the new authored-node API for appraisal-driven outcomes; the player must explicitly provide opinions/decisions. No automatic romantic consent or player feelings.
- Memories receive individualized impact/depth/importance and retention tiers (30, 365, 1,825, or 36,500 days, still subject to existing bounded storage); a revision records a new interpretation without deleting the old event. Domain-specific learning uses a small bounded adjustment anchored to original temperament, stored in the existing edge memory bank. Explicit experiences can update this via `learnFromExperience` or `recordOutcome(...,{lesson})`; no fabricated experiences. NPC autonomous contact offers consider drive, inhibition and real availability.
- `knowledge.mjs` adds optional `social.knowledge` per-person belief books, with original source, evidence identity, method, subjective sensitivity and credibility. Conflicting claims are compared; independent sources can corroborate but relayed copies cannot count again. Direct observations and verified documents are evidence only for the proposition recorded; `inferInformation` explicitly creates a separate lower-weight inference rather than rewriting facts. A trusted simulation/authoring caller registers real evidence using `receiveInformation`, and `knownInformation` retrieves the individual's belief. NPC conversations exchange at most one recent report per direction per day when disclosure and deterministic sharing judgment permit. Explicit confidentiality increases sensitivity; no automatic omniscient access to world truth. Current life milestones supply the owner's own observed information. NPC co-location and actual player in-person encounters can produce presence-only witness reports; phone calls cannot. Outdoor witnesses are bounded by nearby walkable line of sight from the player; same-venue observations are venue-level abstractions (no modeled indoor seating/overheard words). No forced encounter or generated false allegations. Automatic gossip distortion is not generated without an authored inference or claim.
- After the initial 21-day story window, designated flexible Cádiz leisure outings cycle through preferred existing venues 80% of the time and other venues 20%. Protected duties, home, appointments, initial event reachability, and other-city schedules remain authoritative. No new locations or team assignments. Free conversations share a three-rewarded-session weekly budget per NPC across phone/street/venue; old three-hour reward cooldown remains; story events bypass the budget. Rest of current dialogue content remains the same pending v0.5.2/.3.
- v0.5.0 save key and schemas unchanged; new optional knowledge and weekly budget are initialized/migrated without changing existing history or source DBs. Run `node response.test.mjs` and all `*.test.mjs`. Actual device visual tests not included.

## v0.5.2 — dialogue execution

- `dialogue.mjs` executes serializable authored graphs loaded from `dialogue-content.json` (offline/local static assets; no AI API). Nodes support automatic utterances, explicit opinions/decisions, reaction-specific branches, convergence, NPC topic switches and endings. Automatic player speech is limited to neutral acknowledgements.
- `engine.beginDialogue / stepDialogue / closeDialogue` bridges the original dialogue/respond API. The original event IDs, authored lines, one-time event rewards, appointments and weekly free-talk cap remain compatible. No new quest or affinity reward is attached to follow-up nodes; at most two distinct topic appraisals, each at 0.2 scale, use `resolveInteraction` with zero additional affinity. Important decisions are explicit; an appointment still requires the existing calendar and acceptance logic.
- NPC topic selection uses `topicPlan`, disclosure depth and `responsePlan`. A remembered explicit preference requires the directed memory, fact and matching non-uncertain belief. Street greetings can initiate an optional reply without forcing a meeting. A character becoming unavailable ends the follow-up; dialogue choice replays are rejected by node/transcript tokens.
- Active transcript/cursor and per-NPC weekly topic history are saved alongside existing state. A v0.5.1 save retains valid world coordinates; invalid dialogue state is discarded. The UI restores the open dialogue on reload, automatically shows authored utterances, and offers close/appointment controls.
- Content is a small execution fixture for the five NPCs (17 short topics), not the full GIO dialogue packs. The 50/30/20 target informs selection, not a guarantee with limited authored content. Full story/interest/era coverage, special events, responsive portrait design and actual iPhone testing remain future work.
- Verification: `node --test life/*.test.mjs` from repo root (including graph and mock-DOM reload tests).


### 대화팩 통합 베타 · 2026-12-31

- 원본 루시아 b18 체크포인트에 b19 증분을 적용하고 정규화 SHA256 `622df770e9db4915425fcbfe9968acf3f18a8ce631db61e73d258378e6af5d05` 검증. 기존 대화 그래프에서 실제 실행되는 첫 두 사례: 루시아 `LUCIA_001`(원문 분기), 일반 NPC v15 `C15/S15`(카페 상황에 맞춰 명시적 플레이어 선택으로 변환, 이네스에 제한).
- 위 두 상황은 직접 대면·현재 장소·관계·현재 생애 단계·실제 접근 가능 여부를 확인한다. 과거 활동, 소문, 사건, 관계전환을 임의로 확정하지 않는다. 나머지 원본 대화팩은 자동 활성화하지 않았다. 추후 실제 활동·기억 조건을 매핑해 같은 그래프 스키마로 확장한다.
- 일반 장문의 대화는 NPC별 한 주 한 번. 인사만 선택하면 친밀도·신뢰 보상 및 주간 소모가 없다. 이미 실행한 일반 주제는 최근 사용 주차를 기준으로 순환한다. 검증된 기억은 최초 회상을 우선한다. 기존 서사 보상은 유지한다.
- 대화 UI는 저장한 발화 위치부터 재개한다. 사용자 제공 루시아·이네스·아버지·다비드·앙헬리나 이미지에서 자체 WebP 표정 아틀라스 5종(각 3×2 셀)을 제작했다. 표정은 기존 심리 반응에서 매핑하고 미지원 표정은 가까운 표현으로 대체한다. 학교 이후 루시아/이네스 등 해당 시기 이미지가 없으면 월드 아바타로 돌아간다. 원본 사진의 흰 배경은 그대로 보존했다.
- `ccHome`에 남아 있는 루시아의 미완료 예약은 `davidHome`으로 이동한다. 과거 완료 기록은 변경하지 않는다.
- 검증: `node --test *.test.mjs` 11/11 통과. 기존 지도·이동·심리·관계·기억·생애·저장 회귀 포함. Chromium 실행은 환경에 실제 바이너리가 없어 실패하므로 화면 렌더링 및 배포는 미검증. 추가 6명, Google Drive 장소 배경 전체 연결, 다자 대화, 전체 팩 자동 조건 매핑은 후속 단계.


### 카디스 월드 확장 베타 · 2026-12-31

- 시범 등장인물 11명: 기존 5명 및 아리아나, 발레리아, 남녀 학교 친구, 기예르모 감독, 구단 코치. 추가 6명은 첫 시즌에 한해 역할별 일정과 기존 관계 API를 사용한다. 원본 캐릭터 설정/연령별 등장 확정은 하지 않으며 추가 인물의 고유 서사 및 로맨스는 활성화하지 않는다. 기존 저장의 관계·심리·정보 기록은 그대로 유지하며 누락된 인물만 추가한다.
- 루시아 b19 555 주제+28 전환, 일반 v15 204 사례+30 패턴의 전체 원본은 분할 압축 보관한다. `pack-catalog.json`은 총 817개 항목의 원본 ID, 활성 여부 및 요구 조건을 기록한다. 현재 실행 그래프 39개(기존 20개 유지 및 19개 추가); 미매핑 원본은 자동 발화하지 않는다. 압축 원본은 초기 로딩 경로에 포함되지 않는다.
- 가족/학교/구단의 실제 동석 NPC 2~3명에 공통 짧은 다자 대화를 제공한다. 참여자별 일반 대화 주간 한도를 공유하며 인사만으로 보상은 없고, 개인 기억이나 특별 사건을 다른 NPC에게 자동 공개하지 않는다. 발화자/선택/진행 상태 저장·복원 지원. 고유 다자 이벤트 대본은 아직 미작성.
- 추가 6명 표정 아틀라스 및 카페·공원·해변·거리·훈련장 기존 CG를 LIFE 로컬 자산으로 연결했다. 장소에 맞는 CG가 없으면 기존 배경을 유지한다. 월드 보행 아바타는 기존 스타일/역할별 재사용이며 독립적인 새 보행 스프라이트 제작은 별도 작업이다.
- 검증 명령: `node --test life/*.test.mjs`. 신규 `beta-world.test.mjs` 및 `pack-catalog.test.mjs`는 NPC 등장/퇴장, 기존 저장 확장, 다자 대화/복원/주간 한도, 압축 원본 해시/실행 그래프 매핑을 검사한다.
- 이번 전체 회귀 13/13 통과(약 71초), 이후 다자 발화자 표시 및 복원 조건 수정에 대한 신규 테스트 1/1 재통과. 실제 브라우저·배포 상태는 별도 확인이 필요하다.

### 대화 실행 체계 재정비 · 방침 우선 (2026-12-31)

- 플레이 UI는 구형 `beginDialogue` 대신 `beginConversation`을 사용한다. 진입 시 실제 첫 만남/면식, 최근 접촉, 약속, 예상된 일과 장소, 상대의 대화 가능 여부와 주간 한도를 판정한다. 명시적으로 방침(인사/가벼운 안부/깊은 대화/기존 특별 이야기)을 선택하고, 실제 대사는 이어서 자동 재생한다. 자동 진행 일시정지 및 한 발화씩 진행도 제공한다. 의견 표명·약속 등 실질적인 선택에서만 대화가 멈춘다. 예전 API와 기존 활성 세션의 저장 복원은 유지한다.
- `encounter-dialogue.mjs`는 일반 v15 S15/S16 및 C15의 장면 원칙을 사용한 상황별 완결 변형을 제공한다. 실제 주문·공동 관람·부상 등의 증거가 없는 사례는 자동 실행하지 않는다. 아버지 반말, 앙헬리나/다비드/감독/코치에게 도현의 존댓말, 또래 화법, 초면과 친분의 차이를 명시적으로 작성했다. 기존 이벤트의 화면상 일부 말투·이미 면식이 있는 경우의 개시 발화만 조정하고 원본 이벤트 ID, 보상 및 의미 기록은 유지한다.
- v0.5.1 반응·심리·관계·정보·기억 판단을 그대로 재사용한다. 실제 성격/지역/역할/관계 및 부정적 감정에 따라 일상 장면을 고르고, 대화 거부/경계 시 종료한다. 휴식·약속·정보 공개·관계 전환을 자동 확정하지 않는다. 일상 안부는 기존 일반 대화의 최대 +2 친밀도와 NPC별 주 1회 제한을 유지하고, 인사 반복은 친밀/신뢰 보상 및 주간 슬롯 소모 없이 처리한다.
- 실제 대화에서 확인된 장면 식별자는 지향 기억과 지식에 기록한다. 다음 주 이후 해당 인물의 일치하는 기억/믿음이 있을 때만 소수 작성된 회상 변형을 사용한다. 같은 기억을 반복 재생하지 않는다. 기존 아버지 목표·루시아 디자인 선호 등의 깊은 기억 그래프도 재사용한다.
- 루시아 b19의 기존 매핑 중 실제 장소/단계/관계와 별도 소품 전제가 없는 고유 상황을 심층 대화 후보로 사용한다. 낮은 부담의 관심 발화 일부는 방침에 따라 자동 진행하되 의견·의사결정·사실 표명은 사용자에게 맡긴다. 일반 v15/루시아 전체 817개 원본 항목은 보존하며 미매핑 조건을 무시해 활성화하지 않는다.
- 다자 대화도 먼저 방침을 선택하고 실제 동석자별 화자·반응·작별을 이어서 재생한다. 개인 비밀이나 확인되지 않은 관계/사건을 발화하지 않는다.
- 전문직 alpha.1 명세를 확인했다. 실제 구단 소속·직책·검증 이벤트·접촉 및 정보 권한의 호스트 입력이 없는 상태에서는 전문 업무 전용 원본을 자동 활성화하지 않는다. 베타 구단 NPC의 일반적 훈련 조언은 업무 효력을 발생시키지 않는다. 아버지 v1.1 원본 파일은 Drive/Library 검색에서 확보하지 못해 기존 LIFE 아버지 그래프와 일상 변형만 연결했다. 전체 전문직/아버지 원본 조건 매핑은 미완료.
- 신규 `encounter-dialogue.test.mjs`: 11명 초면·재회, 존댓말/반말, 반복 차단, 대화 방침, 자동 발화, 실제 기억 회상, 기존 이벤트 보상, 저장 복원 및 중복 클릭 차단. 기존 `beta-world.test.mjs`는 다자 방침 및 화자별 발화를 검증한다.


### 아버지 LIFE v1.1 전용팩 연동 (2026-12-31)

- Drive 원본 `LEGEND_FATHER_LIFE_v1.1.zip`의 `dist/father-v11-pack.json`을 SHA-256 검증 가능한 gzip 분할 원본으로 보존했다(180 상황·900 기본 경로·118 후속). 원본 실험 엔진의 가상 사건, 독립 세션 기억, 기본 친밀도 92 및 보상은 게임 상태에 덮어쓰지 않는다.
- `father-content.json`은 원본 ID를 유지한 18개 상황·54개 기본 경로 및 선택된 심화 후속의 검토된 실행용 매핑이다. 도장, 운동, 식사, 부자 일상, 취미, 어머니·조부모 추억 등 실제 설정과 충돌하지 않는 대화를 사용한다. 식사/집의 시간대와 가족 전용 사적 장소를 제한하며, 근거 없는 소품·당일 사건·약속을 전제하는 일부 원문을 수정했다. 162개 상황의 미검증 사건·연애·경기·부상·경제·가사 등 전제는 자동 활성화하지 않으며, 추후 해당 게임 상태가 구현되면 검토하여 확장한다.
- 기존 방침 우선 UI와 `social.mjs`의 반응·관계·기억·정보 판단을 사용한다. 분위기에 맞는 원본 경로와 중복 방지/회상을 연결하고, 부정적 감정 또는 장소 조건 불충족 시 기존 일반 안부를 사용한다. 실제 축구 목표 기억은 최초 회상 우선이며, 특별 이벤트는 기존 선택 및 보상 유지. 주간 의미 있는 대화 1회, 인사 무료, 자동 대화는 기존 최대 +2 친밀도. 게임 내 약속·자원·실제 사건을 생성하지 않는다.
- `father-dialogue.test.mjs`는 원본 해시/180·900·118 수량, ID 연결, 18·54 실행 매핑, 방침/자동 발화, 실제 기억 회상, 사적 조건, 주간 제한, 보상·세이브 호환을 검증한다.
- 기존 UI 검수의 DOM 어댑터 및 방침 선택 전제를 최신 UI에 맞췄으며, 기존 세이브의 전화 대화 그래프에서 의견 선택 후 전체 발화가 표시되지 않던 표시 커서 오류를 수정했다. 기존 인물 DB 테스트는 베타 추가 NPC와 고유 서사 인물 DB를 분리해 각각 검증한다.


### 대면 UI v33 (가로 화면 · CG · 자동 대화 터치)
- 기존 저장·대화팩·관계/보상 엔진의 실행 규약은 그대로 둔다. 대면/다자 대화에는 장소 CG를 화면 끝까지 덮어 표시하고, 전화는 기존 UI를 유지한다.
- 11명의 기존 표정 아틀라스(66셀)는 원본을 변경하지 않고 셀별 외곽의 밝은 중성 배경과 콜라주 여백을 캔버스에서 제거·캐시한다. 흰 옷의 내부 흰색은 유지하며, 실제 인물 경계 기준으로 가로 화면 높이 약 99.5%를 채운다. 기존 생애 단계별 이미지 대체 규칙도 유지한다.
- 장소 CG 출처: Drive `background_asset`의 기존 카페·공원·해변·거리·훈련장, Drive `LEGEND_BG_ASSETS.zip` 안의 BG02(거실), BG03(식당), BG04(교실), BG11(경기장). 추가 생성한 도장·시장·꽃집·항구·성당·산 후안 데 디오스 광장·푸에르타 데 티에라·산 안토니오 광장 CG를 연결한다. 생성한 실제 장소 이미지는 게임용 재현이며 실사 지리 자료가 아니다. 집/해변/공원 일부는 유사한 기존 CG를 공유한다. 거리 대화는 범용 거리 CG를 사용한다.
- 발화 진행 중 배경/인물/대사 영역 터치는 다음 발화로 이동한다. 명시적인 대화 방침·선택지·종료 버튼은 자동 선택되지 않으며 기존 자동 타이머와 일시정지는 유지한다. 세로 화면에서는 회전 안내만 보이고 시뮬레이션/대화 자동 진행은 정지한다. 설치형 웹앱 매니페스트는 landscape 지향이며 일반 Safari의 물리 방향을 강제할 수는 없다. viewport/touch-action 및 gesture 이벤트로 확대를 억제한다.
- 검증: 전체 `node --test life/*.test.mjs` 23/23, 실제 아틀라스 66셀의 투명 합성 결과 검사, 신규 배경 파일/매핑 검증. 로컬 Chromium 실행 파일이 없어 실브라우저 및 iPhone 터치/회전은 미검증.
- v34 후속: 실제 Pages에서 아버지 도복의 밝은 부분과 흰 테두리 문제를 발견하여 해당 셀의 매트 임계값 및 공통 경계 알파 처리를 보완했다. 실제 배포 페이지에서 v33의 대면 CG·자동 인사 진행은 확인했으며, iPhone 실기기 조작은 미검증.

### 대면·장소 UI v35 (사용자 제공 배경 15장)
- 사용자 업로드 WebP 원본 15장(주거 5, 학교 3, 구단 4, 교통 3)을 이름별로 확인하여 `assets/backgrounds/`에 원본 그대로 저장한다. 기존 인물/표정 아틀라스와 나머지 CG는 변경하지 않는다.
- 실제 월드 장소를 방문하면 전면 CG가 보이고, 우측의 활동/대화 패널에서 같은 장소 내 세부 공간 배경을 선택할 수 있다. 집(거실/주방/방), 학교(교실/복도/운동장/정문), 구단(연습장/경기장/감독실/코치실/휴게실/라커룸), 다비드 및 이네스 집의 고유 CG를 지원한다. 선택하지 않은 경우 활동 맥락(식사·구단 업무·훈련 휴식 등)에 따른 대화 배경 선택을 지원한다.
- 공간 선택은 시각적 하위 장면이다. NPC의 실제 위치, 시간, 친밀도, 기억, 퀘스트 또는 보상을 변경하지 않는다. 유효한 공간 ID만 저장하며 대화 재개 시 배경을 유지한다. 구형 세이브는 기본 CG로 복원된다.
- 지도에서 교통시설을 열면 버스정류장·기차역·공항 CG를 미리 볼 수 있다. 기존 시내 버스 이동은 그대로 작동하며 도시 간 기차/항공 이동은 미구현이므로 미리보기에서 실제 이동을 제공하지 않는다.
- 가로 화면 전용, 표정 투명 합성, 전체 화면 터치 진행, 확대 방지, 자동 대화 및 선택지 규칙은 v34와 동일하다.
- 검증: 15개 WebP 매핑/파일 검사, 장소·대화 CG 저장 복원, 교통시설 미리보기와 게임 상태 불변, 기존 회귀 테스트.
