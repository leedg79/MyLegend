# v3 발동조건 검토

의미 조건 설계안이며 엔진 매핑 및 원문 전수 대조 전 실행 금지. 중복 ID 유지. David OVR 83 고정, 세부 수치는 제안이며 실제 OVR 산식 미확인.

| ID | 경로 | 상태 | 선행 | 발동 조건 |
|---|---|---|---|---|
| AR01 | data/stories/ar/AR01.json | defined_review_required | BC01 | Barcelona 첫 시즌 9월 A매치 휴식기, 실제 만남 가능 |
| AR02 | data/stories/ar/AR02.json | defined_review_required | AR01 | A매치 휴식기 종료 |
| AR03 | data/stories/ar/AR03.json | defined_review_required | AR02 | Barcelona 첫 공식 득점 이후 |
| AR04 | data/stories/ar/AR04.json | defined_review_required | AR03 | 첫 시즌 11월 말~12월 초, 훈련 대화 |
| AR05 | data/stories/ar/AR05.json | defined_review_required | AR01 | 12월 24일 가족 일정 |
| AR06 | data/stories/ar/AR06.json | defined_review_required | AR01 | 1월 1일 실제 Juvenil 승격 |
| AR07 | data/stories/ar/AR07.json | defined_review_required | AR06 | 1월 초 실제 1군 초청훈련 |
| AR08 | data/stories/ar/AR08.json | defined_review_required | AR01 | 첫 시즌 2~3월 실제 만남 |
| AR09 | data/stories/ar/AR09.json | defined_review_required | AR01 | 첫 시즌 3~4월 연락 가능 |
| AR10 | data/stories/ar/AR10.json | defined_review_required | AR01 | 첫 시즌 4월, Messi 재적 및 만남 가능 |
| AR11 | data/stories/ar/AR11.json | awaiting_script |  | 사용자 원본 대본 대기 |
| AR12 | data/stories/ar/AR12.json | awaiting_script |  | 사용자 원본 대본 대기 |
| AR13 | data/stories/ar/AR13.json | awaiting_script |  | 사용자 원본 대본 대기 |
| AR14 | data/stories/ar/AR14.json | awaiting_script |  | 사용자 원본 대본 대기 |
| AR15 | data/stories/ar/AR15.json | awaiting_script |  | 사용자 원본 대본 대기 |
| AR16 | data/stories/ar/AR16.json | awaiting_script |  | 사용자 원본 대본 대기 |
| AR17 | data/stories/ar/AR17.json | awaiting_script |  | 사용자 원본 대본 대기 |
| AR18 | data/stories/ar/AR18.json | awaiting_script |  | 사용자 원본 대본 대기 |
| AR19 | data/stories/ar/AR19.json | awaiting_script |  | 사용자 원본 대본 대기 |
| AR20 | data/stories/ar/AR20.json | awaiting_script |  | 사용자 원본 대본 대기 |
| AR21 | data/stories/ar/AR21.json | awaiting_script |  | 사용자 원본 대본 대기 |
| AR22 | data/stories/ar/AR22.json | awaiting_script |  | 사용자 원본 대본 대기 |
| AR23 | data/stories/ar/AR23.json | awaiting_script |  | 사용자 원본 대본 대기 |
| BC01 | data/stories/main/BC01.json | defined_review_required |  | Barcelona 입단 확정, 입단 일정 |
| BC02 | data/stories/main/BC02.json | defined_review_required | BC01 | 입단 초기, Messi 재적; Piqué·Busquets 대사는 각각 재적 시 |
| BC03 | data/stories/main/BC03.json | defined_review_required | BC01 | Dembélé 재적 및 실제 부상·복귀·이적 상태별 분기 |
| BC04 | data/stories/main/BC04.json | defined_review_required | BC01 | 시즌 중 경기 부담 발생 |
| BC05 | data/stories/main/BC05.json | defined_review_required | BC01 | 22~23세, 실제 계약·부상·대회 선택 발생 |
| BC2-T01 | data/stories/main/BC2-T01.json | defined_review_required | BC01 | 두 번째 구단 시즌, 실제 재정 위기 및 Messi 감봉 동의 |
| BC2-T02 | data/stories/main/BC2-T02.json | defined_review_required | BC01 | 두 번째 구단 시즌, Messi 및 Suárez 관련 실제 만남 |
| BC2-T03 | data/stories/main/BC2-T03.json | defined_review_required | BC01 | 두 번째 구단 시즌, Griezmann 실제 이적 확정 |
| BC2-T04 | data/stories/main/BC2-T04.json | defined_review_required | BC01 | 두 번째 구단 시즌, 신규 어린 선수 합류 |
| BC2-T05 | data/stories/main/BC2-T05.json | defined_review_required | BC01 | 두 번째 구단 시즌, Dani Alves 실제 복귀 및 Messi·Piqué 재적 |
| BC2-T06 | data/stories/main/BC2-T06.json | defined_review_required | BC01 | 두 번째 구단 시즌, 해당 대본의 실제 사건 확인 |
| BC2-T07 | data/stories/main/BC2-T07.json | defined_review_required | BC01 | 두 번째 구단 시즌, Coutinho 실제 이적 확정 |
| CC01 | data/stories/cc/CC01.json | defined_review_required |  | 9월 전학 첫 등교 |
| CC02 | data/stories/cc/CC02.json | defined_review_required | IN03 | David 식사 초대, 거절 시 재초대 |
| CC03 | data/stories/cc/CC03.json | defined_review_required | CC02 | 초대 수락 및 실제 방문 |
| CC04 | data/stories/cc/CC04.json | defined_review_required | CC03 | 다음 등교일 공통 점심 |
| CC05 | data/stories/cc/CC05.json | defined_review_required | CC04 | 연락처 교환 동의 |
| CC06 | data/stories/cc/CC06.json | defined_review_required | CC05 | 첫 학년 10~11월 언어 교환 |
| CC07 | data/stories/cc/CC07.json | defined_review_required | CC04 | 첫 학년 1~2월 실제 경기 관람 |
| CC08 | data/stories/cc/CC08.json | defined_review_required | CC05 | 첫 학년 3~4월 등하교 |
| CC09 | data/stories/cc/CC09.json | defined_review_required | CC05 | 첫 학년 5~6월 외출 수락 |
| CC10 | data/stories/cc/CC10.json | defined_review_required | CC05 | 둘째 학년 9월 학교 소문 |
| CC11 | data/stories/cc/CC11.json | defined_review_required | CC03 | 둘째 학년 10월 가족 식사 |
| CC12 | data/stories/cc/CC12.json | defined_review_required | CC05 | 둘째 학년 11월 관계 대화 |
| CC13 | data/stories/cc/CC13.json | defined_review_required | CC05 | 둘째 학년 12월 디자인 대화 |
| CC14 | data/stories/cc/CC14.json | defined_review_required | CC05 | 둘째 학년 1월 영화 초대 |
| CC15 | data/stories/cc/CC15.json | defined_review_required | CC05 | Cici 생일 14일 전 준비, 생일 파티 |
| CC16 | data/stories/cc/CC16.json | defined_review_required | CC05 | 둘째 학년 2~3월 학교 전시 |
| CC17 | data/stories/cc/CC17.json | defined_review_required | CC05 | 둘째 학년 3~4월 상호 감정 및 관계 대화 |
| CC18 | data/stories/cc/CC18.json | defined_review_required | CC05 | 둘째 학년 4~5월 포트폴리오 |
| CC19 | data/stories/cc/CC19.json | defined_review_required | CC05 | 실제 이적 제안, 5~6월 우선 |
| CC20 | data/stories/cc/CC20.json | defined_review_required |  | Cici 합격 및 졸업 후 진학 |
| CC21 | data/stories/cc/CC21.json | defined_review_required | CC05 | 졸업, 현재 관계 유형별 분기 |
| CC22 | data/stories/cc/CC22.json | defined_review_required | CC05 | 졸업 및 마지막 등교일 |
| CC23 | data/stories/cc/CC23.json | defined_review_required | CC20 | 독립 진로 진행, 연락은 관계 유지 시 |
| CC24 | data/stories/cc/CC24.json | defined_review_required | CC20 | Cici 19세 및 디자이너 발탁 |
| CC25 | data/stories/cc/CC25.json | defined_review_required | CC24 | 진로 선택 발생 |
| CC26 | data/stories/cc/CC26.json | defined_review_required | CC25 | 첫 런웨이 |
| CC27 | data/stories/cc/CC27.json | defined_review_required | CC24 | 실제 재회 일정 및 상호 동의 |
| CC28 | data/stories/cc/CC28.json | defined_review_required | CC26 | 잡지 게재 |
| CC29 | data/stories/cc/CC29.json | defined_review_required | CC27 | 실제 만남 및 각자 활동 |
| CC30 | data/stories/cc/CC30.json | defined_review_required | CC27 | 일정·거리 충돌 |
| CC31 | data/stories/cc/CC31.json | defined_review_required | CC26 | 브랜드 대표 모델 발탁 |
| CC32 | data/stories/cc/CC32.json | defined_review_required | CC31 | 공식 행사 동반 참석 동의 |
| CC33 | data/stories/cc/CC33.json | defined_review_required | CC32 | 실제 언론 관심 |
| CC34 | data/stories/cc/CC34.json | defined_review_required | CC27 | 일상 만남 동의 |
| CC35 | data/stories/cc/CC35.json | defined_review_required | T02 | David 은퇴 결정 및 가족 모임 |
| CC36 | data/stories/cc/CC36.json | defined_review_required | CC27 | 학창 시절 회고 가능한 만남 |
| CC37 | data/stories/cc/CC37.json | defined_review_required | CC27 | 양측 성인, 교제 중, 동거 상호 동의 |
| CC38 | data/stories/cc/CC38.json | defined_review_required | CC27 | 양측 성인, 교제 중, 미래 대화 동의 |
| CC39 | data/stories/cc/CC39.json | defined_review_required | CC26 | 패션위크 실제 참석 |
| CC40 | data/stories/cc/CC40.json | defined_review_required | CC31 | 브랜드 창업 결정 |
| CC41 | data/stories/cc/CC41.json | defined_review_required | CC38 | 양측 성인, 교제 중, 프러포즈 동의 및 배타성 확인 |
| CC42 | data/stories/cc/CC42.json | defined_review_required | CC41 | 실제 결혼식 및 David 참석 가능 |
| CC43 | data/stories/cc/CC43.json | defined_review_required | CC42 | 실제 자녀·육아 선택 |
| CC44 | data/stories/cc/CC44.json | defined_review_required |  | 주인공 실제 은퇴 경기 |
| CC45 | data/stories/cc/CC45.json | defined_review_required | CC27 | 오랜 인연 회고 및 만남 |
| D01 | data/stories/main/D01.json | defined_review_required | LP01c | 2부 후반~1부, David 실제 부상 및 병문안 가능 |
| D02 | data/stories/main/D02.json | defined_review_required | D01 | David 복귀전 및 낮은 평점 |
| D03 | data/stories/main/D03.json | defined_review_required | LP05 | 승격 후 David 현역 연장 결정 |
| F01 | data/stories/family/F01.json | defined_review_required |  | 스토리 시작, 2018년 7월 이주 |
| F02 | data/stories/family/F02.json | defined_review_required | F01 | 입단 테스트 전 |
| F03 | data/stories/family/F03.json | defined_review_required |  | 부모 실제 만남 및 일정 일치 |
| F04 | data/stories/family/F04.json | defined_review_required |  | 주인공 19~23세, 부모와 대화 가능 |
| IN01 | data/stories/in/IN01.json | defined_review_required |  | 첫 등교 주, 학교 재학 |
| IN02 | data/stories/in/IN02.json | defined_review_required | IN01 | 다음 등교일 |
| IN03 | data/stories/in/IN03.json | defined_review_required | IN02 | 9월 이후 도서관 일정 |
| IN04 | data/stories/in/IN04.json | defined_review_required | IN03,CC03 | 다음 등교일 공통 점심 |
| IN05 | data/stories/in/IN05.json | defined_review_required | IN04 | 1~2월 실제 경기 관람 |
| IN06 | data/stories/in/IN06.json | defined_review_required | IN03 | 3~4월 인터뷰 일정 |
| IN06A | data/stories/in/IN06A.json | defined_review_required | IN03 | 11월 이후 실제 후배 보호 사건 |
| IN06B | data/stories/in/IN06B.json | defined_review_required | IN03 | 1월 이후 상호 감정 및 배타성 충돌 없음 |
| IN07 | data/stories/in/IN07.json | defined_review_required | IN03 | 졸업 및 마지막 등교일 |
| IN08 | data/stories/in/IN08.json | defined_review_required | IN07 | 졸업 이후 독립 진로 |
| IN09 | data/stories/in/IN09.json | defined_review_required | IN06 | 성인 기자 활동 및 실제 인터뷰 |
| LM01 | data/stories/main/LM01.json | defined_review_required | BC02 | Messi Barcelona 재적 및 실제 대화 가능; 잔류 이유 대화 |
| LM02 | data/stories/main/LM02.json | defined_review_required | BC02 | Messi Barcelona 재적 및 실제 대화 가능; 훈련 중 공 받기 전 조언 |
| LM03 | data/stories/main/LM03.json | defined_review_required | BC02 | Messi Barcelona 재적 및 실제 대화 가능; 자택 초대 수락 |
| LM04 | data/stories/main/LM04.json | defined_review_required | BC02 | Messi Barcelona 재적 및 실제 대화 가능; 구단 정체성 대화 |
| LM05 | data/stories/main/LM05.json | defined_review_required | BC02 | Messi Barcelona 재적 및 실제 대화 가능; 신문 관련 대화 |
| LM07 | data/stories/main/LM07.json | defined_review_required | BC02 | Messi Barcelona 재적 및 실제 대화 가능; 실제 일곱 번째 발롱도르 수상 |
| LM09 | data/stories/main/LM09.json | defined_review_required | BC02 | Messi Barcelona 재적 및 실제 대화 가능; 실제 개인 돌파 상황 |
| LM10 | data/stories/main/LM10.json | defined_review_required | BC02 | Messi Barcelona 재적 및 실제 대화 가능; 실제 라이벌 경기 관련 대화 |
| LP-AG01 | data/stories/main/LP-AG01.json | defined_review_required |  | 계약 검토 및 전문 에이전트 필요 인지 |
| LP-AG02 | data/stories/main/LP-AG02.json | defined_review_required | LP-AG01 | Werner 제안 및 만남 |
| LP-AG03 | data/stories/main/LP-AG03.json | defined_review_required | LP-AG02 | 계약 제안 수락 및 미성년 보호자 동의 |
| LP-AG04 | data/stories/main/LP-AG04.json | defined_review_required | T05 | 실제 이적 협상 및 Werner 계약 유지 |
| LP01 | data/stories/main/LP01.json | container_only |  | 상위 묶음 ID, 독립 실행 금지 |
| LP01a | data/stories/main/LP01a.json | defined_review_required | F02 | 유스 입단 확정 및 첫 훈련, David 재활 중 |
| LP01b | data/stories/main/LP01b.json | defined_review_required | LP01a | 개막 및 1군 테스트 기회 확보; 공격진 공백 없으면 감독 특별 테스트 |
| LP01c | data/stories/main/LP01c.json | defined_review_required | LP01b | 첫 리그 출전, 주인공과 David 출전 가능, 고정 경기 적용 |
| LP01d | data/stories/main/LP01d.json | defined_review_required | LP01c | 실제 2~5번째 출전; 2·3번째 개인 기록 고정 |
| LP02 | data/stories/main/LP02.json | defined_review_required | LP01d | 6~18번째 출전, 후반 체력 저하 또는 교체 후 패배 |
| LP03 | data/stories/main/LP03.json | container_only |  | 상위 묶음 ID, 독립 실행 금지 |
| LP03a | data/stories/main/LP03a.json | defined_review_required | LP01c | 발목 통증 발생, 기존 부상 중복 금지 |
| LP03b | data/stories/main/LP03b.json | defined_review_required | LP01c | 실제 코파 첫 Real Madrid전, 주인공 출전 |
| LP03c | data/stories/main/LP03c.json | defined_review_required | LP03b | 경기 직후 기사 |
| LP03d | data/stories/main/LP03d.json | defined_review_required | LP03b | 실제 코파 탈락 |
| LP04 | data/stories/main/LP04.json | container_only |  | 상위 묶음 ID, 독립 실행 금지 |
| LP04a | data/stories/main/LP04a.json | defined_review_required | LP01c | 실제 한국 U18 소집 제안, 연령 자격 |
| LP04b | data/stories/main/LP04b.json | defined_review_required | LP04a | 첫 소집 거절 분기 |
| LP04c | data/stories/main/LP04c.json | defined_review_required | LP04b | 거절 후 협회 및 언론 반응 |
| LP05 | data/stories/main/LP05.json | defined_review_required | LP01c | 실제 승격 확정 |
| LP06 | data/stories/main/LP06.json | container_only |  | 상위 묶음 ID, 독립 실행 금지 |
| LP06a | data/stories/main/LP06a.json | defined_review_required | LP05 | 승격 후 여름, 가상 선수 3명 영입 처리 및 재정 기록 |
| LP06b | data/stories/main/LP06b.json | defined_review_required | LP05 | 승격 후 7월 RFEF 행사 참석 |
| LP06c | data/stories/main/LP06c.json | defined_review_required | LP06b | 행사 중 해당 인물 참석 |
| LP06d | data/stories/main/LP06d.json | defined_review_required | LP06c | 실제 비공식 문의 또는 이적설 발생 |
| LP07 | data/stories/main/LP07.json | defined_review_required | LP05 | 1부 개막, 라스팔마스 잔류 의사 |
| LP08 | data/stories/main/LP08.json | defined_review_required | LP05 | 1부 첫 10경기 중 주인공 득점 경기 패배 2회 이상 |
| LP09 | data/stories/main/LP09.json | defined_review_required | LP06a | 전반기, Diego 재적 및 실제 득점 기회 제공 |
| LP10 | data/stories/main/LP10.json | defined_review_required | LP06a | 전반기, Rubén 재적 및 훈련 가능 |
| LP11 | data/stories/main/LP11.json | defined_review_required | LP06a | 전반기, Sergio 재적 및 훈련 가능 |
| LP12 | data/stories/main/LP12.json | defined_review_required | LP01c | 실제 코파 첫 Barcelona전, 주인공 출전 |
| LP12b | data/stories/main/LP12b.json | defined_review_required | LP12 | 경기 직후 인터뷰, Messi 반응은 재적 시 |
| LP13 | data/stories/main/LP13.json | defined_review_required | LP01c | 실제 집중 견제 및 동료 공간 활용 |
| LP14 | data/stories/main/LP14.json | defined_review_required | LP01c | 실제 2부 득점왕 수상, 12월 시상식 |
| LP15 | data/stories/main/LP15.json | defined_review_required | LP01c | 실제 강팀 재대결 및 향상된 활약 |
| LP16 | data/stories/main/LP16.json | defined_review_required | LP06a | 후반기, 신규 3명 및 David 재적, 잔류 도전 |
| LP17 | data/stories/main/LP17.json | defined_review_required | LP01c | 실제 코파 결승 진출 및 주인공 출전 |
| LP18 | data/stories/main/LP18.json | defined_review_required | LP01c | 시즌 종료, 실제 공식 영입 제안 |
| LP19 | data/stories/main/LP19.json | defined_review_required | T05 | 이적 의사 확정 |
| LP20 | data/stories/main/LP20.json | defined_review_required |  | 실제 이적 확정 및 작별 일정 |
| MY01 | data/stories/my/MY01.json | defined_review_required |  | 실제 일본 투어, Miyu 팬클럽 활동 및 만남 |
| MY02 | data/stories/my/MY02.json | defined_review_required | MY01 | 투어 후 그림 공개 및 Messi 등장 가능 |
| MY03 | data/stories/my/MY03.json | defined_review_required | MY01 | 시즌 중 유학 준비 |
| MY04 | data/stories/my/MY04.json | defined_review_required | MY03 | Miyu 20세, 실제 Barcelona 유학 |
| MY05 | data/stories/my/MY05.json | defined_review_required | MY04 | 실제 경기 직전 및 Ariana 만남 가능 |
| T01 | data/stories/main/T01.json | defined_review_required | LP05 | 이적 대상 시즌 종료, 재정회의 및 David 은퇴 결정 상태 |
| T02 | data/stories/main/T02.json | defined_review_required | D03 | 이적 대상 시즌 종료, David 은퇴 의사 확정 |
| T03 | data/stories/main/T03.json | defined_review_required | T01 | 주인공 구단 재정 인지 |
| T04 | data/stories/main/T04.json | defined_review_required |  | 실제 졸업 및 Cici 마드리드 진학 |
| T05 | data/stories/main/T05.json | defined_review_required | T03 | 주인공 자발적 이적 의사 확인 |
| T06 | data/stories/main/T06.json | defined_review_required |  | 실제 이적 확정 |
| T07 | data/stories/main/T07.json | defined_review_required | T06 | 실제 이적 완료 |
| VV01 | data/stories/vv/VV01.json | defined_review_required | BC01 | Barcelona 두 번째 시즌 9월 Madrid 행사 참석, 양측 성인 |
| VV02 | data/stories/vv/VV02.json | defined_review_required | VV01 | 연락처 교환 및 연락 동의 |
| VV03 | data/stories/vv/VV03.json | defined_review_required | VV02 | 상호 만남 동의 |
| VV04 | data/stories/vv/VV04.json | defined_review_required | VV03 | 실제 데이트 일정 |
| VV05 | data/stories/vv/VV05.json | defined_review_required | VV04 | 실제 방문 일정 및 상호 동의 |
| VV06 | data/stories/vv/VV06.json | defined_review_required | VV05 | 휴식일 및 상호 만남 동의 |
| VV07 | data/stories/vv/VV07.json | defined_review_required | VV06 | 양측 성인, 교제 및 상호 동의 |
| VV08 | data/stories/vv/VV08.json | defined_review_required | VV07 | 양측 성인, 교제 및 실제 만남 동의 |
| VV09 | data/stories/vv/VV09.json | defined_review_required | VV01 | 12월, 실제 교제 중 및 가족 위기 |
| VV10 | data/stories/vv/VV10.json | defined_review_required | VV09 | 이별 완료 |
| X01 | data/stories/common/X01.json | defined_review_required | CC03,IN03 | 공통 점심, 다음 등교일 |
| X05 | data/stories/common/X05.json | hold |  | 기존 비활성 또는 미확정 유지 |
| X06 | data/stories/common/X06.json | hold |  | 기존 비활성 또는 미확정 유지 |