# 발동조건 보완 검토표

실행 보류 유지. 원문 단서는 확정 조건과 구분. unsupported는 Claude 구현 또는 추가 검수 필요. 이름은 display_name 원어 우선. 대사 원문은 변경하지 않음.

| ID | 제목 | 조건 검토 |
|---|---|---|
| AR01 | 어린 왕자와의 만남 — 9월 A매치 휴식기 두 만남 통합 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "club_season_index", "club_id": "club-09c58af5e0ed", "min": 1, "max": 1}; {"type": "unsupported", "note": "9월 A매치 휴식기"} |
| AR02 | 수상한 침입자 — A매치 종료 후 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "event_done", "event_id": "AR01"}; {"type": "unsupported", "note": "A매치 휴식기 종료"} |
| AR03 | 첫 골 축하해! — 첫 실제 공식 득점 이후 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "event_done", "event_id": "AR02"}; {"type": "hero_stat", "scope": "season", "stat": "goals", "min": 1}; {"type": "unsupported", "note": "바르셀로나 첫 공식 득점 직후"} |
| AR04 | 아무도 내 패스를 못 받아 — 11월 하순~12월 초 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: AR04 / 11월 말~12월 초 / 아무도 내 패스를 못 받아; 구체적인 엔진 조건 미확정"} |
| AR05 | 크리스마스, 엄마 아빠가 이상해요 — 12월 24일 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: AR05 / 12월 24일 / 크리스마스, 엄마 아빠가 이상해요; 구체적인 엔진 조건 미확정"} |
| AR06 | 후베닐 — 2021.1.1 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: AR06 / 1월 1일 / 후베닐; 구체적인 엔진 조건 미확정"} |
| AR07 | 1군 초청훈련장은 저쪽이야, 아리아나 — 1월 초 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: AR07 / 1월 초 / 1군 초청훈련장은 저쪽이야, 아리아나; 구체적인 엔진 조건 미확정"} |
| AR08 | 나도 이제 여자 같지? — 2~3월 잠정 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: AR08 / 2~3월 / 나도 이제 여자 같지?; 구체적인 엔진 조건 미확정"} |
| AR09 | 이상한 남자아이 (3~4월) | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: AR09 / 3~4월 / 이상한 남자아이; 구체적인 엔진 조건 미확정"} |
| AR10 | 메시와 아리아나 (4월) | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "person_at_club", "person": "ply:fifa-158023", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "4월 실제 만남 일정"} |
| AR11 | AR11 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: AR11; 구체적인 엔진 조건 미확정"} |
| AR12 | AR12 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: AR12; 구체적인 엔진 조건 미확정"} |
| AR13 | AR13 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: AR13; 구체적인 엔진 조건 미확정"} |
| AR14 | AR14 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: AR14; 구체적인 엔진 조건 미확정"} |
| AR15 | AR15 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: AR15; 구체적인 엔진 조건 미확정"} |
| AR16 | AR16 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: AR16; 구체적인 엔진 조건 미확정"} |
| AR17 | AR17 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: AR17; 구체적인 엔진 조건 미확정"} |
| AR18 | AR18 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: AR18; 구체적인 엔진 조건 미확정"} |
| AR19 | AR19 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: AR19; 구체적인 엔진 조건 미확정"} |
| AR20 | AR20 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: AR20; 구체적인 엔진 조건 미확정"} |
| AR21 | AR21 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: AR21; 구체적인 엔진 조건 미확정"} |
| AR22 | AR22 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: AR22; 구체적인 엔진 조건 미확정"} |
| AR23 | AR23 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: AR23; 구체적인 엔진 조건 미확정"} |
| BC01 | 구단 협상·시설·선수단·19번·다비드 조언 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: BC01~05 / 여름~9월 / 구단 협상·시설·선수단·19번·다비드 조언; 구체적인 엔진 조건 미확정"} |
| BC02 | 메시 재회(재적 시), 피케·부스케츠 농담, 신의 아들/왕 농담은 친해진 뒤 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: BC02 / 초반 / 메시 재회(재적 시), 피케·부스케츠 농담, 신의 아들/왕 농담은 친해진 뒤; 구체적인 엔진 조건 미확정"} |
| BC03 | 뎀벨레 부상·복귀·태업·이적(재적 조건) | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: BC03 / 9월~겨울 / 뎀벨레 부상·복귀·태업·이적(재적 조건); 구체적인 엔진 조건 미확정"} |
| BC04 | 빅클럽 기대·경기 부담(세부 미작성) | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: BC04 / 시즌 중 / 빅클럽 기대·경기 부담(세부 미작성); 구체적인 엔진 조건 미확정"} |
| BC05 | 계약·부상·대회·커리어 선택(세부 미작성) | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: BC05 / 22~23세 / 계약·부상·대회·커리어 선택(세부 미작성); 구체적인 엔진 조건 미확정"} |
| BC2-T01 | 재정 위기 — 저도 깎으면 되잖아요 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: 재정 위기 — 저도 깎으면 되잖아요; 구체적인 엔진 조건 미확정"} |
| BC2-T02 | 메시의 오랜 친구 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: 메시의 오랜 친구; 구체적인 엔진 조건 미확정"} |
| BC2-T03 | 그리즈만의 작별 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: 그리즈만의 작별; 구체적인 엔진 조건 미확정"} |
| BC2-T04 | 새로운 꼬맹이 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: 새로운 꼬맹이; 구체적인 엔진 조건 미확정"} |
| BC2-T05 | 악동의 귀환 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: 악동의 귀환; 구체적인 엔진 조건 미확정"} |
| BC2-T06 | 끝나지 않을 것 같았던 축구 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: 끝나지 않을 것 같았던 축구; 구체적인 엔진 조건 미확정"} |
| BC2-T07 | 쿠티뉴의 새로운 도전 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: 쿠티뉴의 새로운 도전; 구체적인 엔진 조건 미확정"} |
| CC01 | 같은 학교 | {"type": "unsupported", "note": "원문 발동 단서: CC01 / 9월 전학 / 복도에서 교실 안내, 이름 미교환; 구체적인 엔진 조건 미확정"} |
| CC02 | 저녁 식사 초대 | {"type": "event_done", "event_id": "IN03"}; {"type": "unsupported", "note": "다비드 식사 초대; 거절 시 재초대"} |
| CC03 | 우리 아빠가 말한 애구나? | {"type": "event_done", "event_id": "CC02"}; {"type": "unsupported", "note": "식사 초대 수락 및 실제 방문"} |
| CC04 | 학교에서의 재회 | {"type": "event_done", "event_id": "CC03"}; {"type": "unsupported", "note": "다음 등교일; IN04와 X01 공통 실행"} |
| CC05 | 연락처 교환 | {"type": "event_done", "event_id": "CC04"}; {"type": "unsupported", "note": "공통 점심 이후 연락처 교환"} |
| CC06 | 스페인어 선생님 | {"type": "unsupported", "note": "원문 발동 단서: CC06 / 10~11월 / 스페인어 회화·한국어 교환; 구체적인 엔진 조건 미확정"} |
| CC07 | 첫 경기 관람 | {"type": "unsupported", "note": "IN05와 X02 공통 경기 관람"} |
| CC08 | 함께하는 등하교 | {"type": "unsupported", "note": "원문 발동 단서: CC08 / 3~4월 / 등하교, 초콜릿; 구체적인 엔진 조건 미확정"} |
| CC09 | 첫 번째 외출 | {"type": "unsupported", "note": "원문 발동 단서: CC09 / 5~6월 / 식사·쇼핑, 커플 오해; 구체적인 엔진 조건 미확정"} |
| CC10 | 학교의 소문 | {"type": "unsupported", "note": "원문 발동 단서: CC10 / 9월 / 학교 소문, 불편함 확인; 구체적인 엔진 조건 미확정"} |
| CC11 | 사위 후보 | {"type": "unsupported", "note": "원문 발동 단서: CC11 / 10월 / 사위 농담, 가족 식사; 구체적인 엔진 조건 미확정"} |
| CC12 | 너희 사귀는 거 아니었어? | {"type": "unsupported", "note": "원문 발동 단서: CC12 / 11월 / 친구와 연인 차이; 구체적인 엔진 조건 미확정"} |
| CC13 | 나한테 어울려? | {"type": "unsupported", "note": "원문 발동 단서: CC13 / 12월 / 스케치북, 디자인·가상 런웨이; 구체적인 엔진 조건 미확정"} |
| CC14 | 다른 이성 | {"type": "unsupported", "note": "원문 발동 단서: CC14 / 1월 / 다른 남학생 영화 초대; 구체적인 엔진 조건 미확정"} |
| CC15 | 특별한 생일 | {"type": "unsupported", "note": "원문 발동 단서: CC15 / 생일 / 14일 전 준비, 파티; 구체적인 엔진 조건 미확정"} |
| CC16 | 축구선수의 여자친구? | {"type": "unsupported", "note": "원문 발동 단서: CC16 / 2~3월 / 학교 전시, 독립적 꿈; 구체적인 엔진 조건 미확정"} |
| CC17 | 친구 이상, 연인 미만 | {"type": "unsupported", "note": "원문 발동 단서: CC17 / 3~4월 / 관계 정의; 구체적인 엔진 조건 미확정"} |
| CC18 | 나도 꿈이 있어 | {"type": "unsupported", "note": "원문 발동 단서: CC18 / 4~5월 / 패션 포트폴리오; 구체적인 엔진 조건 미확정"} |
| CC19 | 이적 제안 | {"type": "unsupported", "note": "원문 발동 단서: CC19 / 5~6월 또는 실제 제안 / 이적 도시 대화; 구체적인 엔진 조건 미확정"} |
| CC20 | 마드리드 | {"type": "unsupported", "note": "원문 발동 단서: CC20 / 합격·졸업 이후 진학 / 마드리드 진학; 구체적인 엔진 조건 미확정"} |
| CC21 | 우리의 앞으로 | {"type": "unsupported", "note": "원문 발동 단서: CC21 / 졸업 / 교제 중 기존 이별 분기, 친구는 각자 진로; 주인공 이적의 원인 아님; 구체적인 엔진 조건 미확정"} |
| CC22 | 마지막 등굣길 | {"type": "unsupported", "note": "졸업 및 마지막 등교일; IN07과 X04 공통 실행"} |
| CC23 | 씨씨 독립 진로·관계 유지 | {"type": "unsupported", "note": "원문 발동 단서: CC23 / 시즌 중 / 씨씨 독립 진로·관계 유지; 구체적인 엔진 조건 미확정"} |
| CC24 | 이탈리아 디자이너 발탁 | {"type": "person_age_at_least", "person": "cici", "value": 19} |
| CC25 | 디자이너인가 모델인가 | {"type": "unsupported", "note": "원문 발동 단서: CC25 / 이후 / 디자이너인가 모델인가; 구체적인 엔진 조건 미확정"} |
| CC26 | 첫 런웨이 | {"type": "unsupported", "note": "원문 발동 단서: CC26 / 이후 / 첫 런웨이; 구체적인 엔진 조건 미확정"} |
| CC27 | 오랜만이야 — 달라진 모습으로 재회 | {"type": "unsupported", "note": "원문 발동 단서: CC27 / 오랜만이야 — 달라진 모습으로 재회; 구체적인 엔진 조건 미확정"} |
| CC28 | 잡지 속의 그녀 — 유명세 상승 | {"type": "unsupported", "note": "원문 발동 단서: CC28 / 잡지 속의 그녀 — 유명세 상승; 구체적인 엔진 조건 미확정"} |
| CC29 | 서로의 세계 — 각자의 삶 | {"type": "unsupported", "note": "원문 발동 단서: CC29 / 서로의 세계 — 각자의 삶; 구체적인 엔진 조건 미확정"} |
| CC30 | 바쁜 두 사람 — 일정과 거리 | {"type": "unsupported", "note": "원문 발동 단서: CC30 / 바쁜 두 사람 — 일정과 거리; 구체적인 엔진 조건 미확정"} |
| CC31 | 세계적인 모델 — 브랜드 대표 모델 | {"type": "unsupported", "note": "원문 발동 단서: CC31 / 세계적인 모델 — 브랜드 대표 모델; 구체적인 엔진 조건 미확정"} |
| CC32 | 공식 석상 — 조건부 동반 참석 | {"type": "unsupported", "note": "원문 발동 단서: CC32 / 공식 석상 — 조건부 동반 참석; 구체적인 엔진 조건 미확정"} |
| CC33 | 세상이 보는 우리 — 언론 관심 | {"type": "unsupported", "note": "원문 발동 단서: CC33 / 세상이 보는 우리 — 언론 관심; 구체적인 엔진 조건 미확정"} |
| CC34 | 화려함 뒤의 일상 — 평범한 일상 | {"type": "unsupported", "note": "원문 발동 단서: CC34 / 화려함 뒤의 일상 — 평범한 일상; 구체적인 엔진 조건 미확정"} |
| CC35 | 다비드의 은퇴 — T02와 연동, 가족 모임 중복 금지 | {"type": "unsupported", "note": "다비드 실제 은퇴; T02 동일 사건"} |
| CC36 | 기억나? — 학창 시절 회고 | {"type": "unsupported", "note": "원문 발동 단서: CC36 / 기억나? — 학창 시절 회고; 구체적인 엔진 조건 미확정"} |
| CC37 | 함께 살까? — 성인 동거 선택 | {"type": "unsupported", "note": "원문 발동 단서: CC37 / 함께 살까? — 성인 동거 선택; 구체적인 엔진 조건 미확정"} |
| CC38 | 우리의 미래 — 결혼·가족 대화 | {"type": "unsupported", "note": "원문 발동 단서: CC38 / 우리의 미래 — 결혼·가족 대화; 구체적인 엔진 조건 미확정"} |
| CC39 | 패션위크 — 다른 유명 인물과 교차 | {"type": "unsupported", "note": "원문 발동 단서: CC39 / 패션위크 — 다른 유명 인물과 교차; 구체적인 엔진 조건 미확정"} |
| CC40 | 나의 브랜드 — 디자인 꿈 재도전 | {"type": "unsupported", "note": "원문 발동 단서: CC40 / 나의 브랜드 — 디자인 꿈 재도전; 구체적인 엔진 조건 미확정"} |
| CC41 | 프러포즈 — 조건부 제안 | {"type": "unsupported", "note": "원문 발동 단서: CC41 / 프러포즈 — 조건부 제안; 구체적인 엔진 조건 미확정"} |
| CC42 | 다비드의 눈물 — 결혼식 가족 이야기 | {"type": "unsupported", "note": "원문 발동 단서: CC42 / 다비드의 눈물 — 결혼식 가족 이야기; 구체적인 엔진 조건 미확정"} |
| CC43 | 새로운 가족 — 자녀·육아 선택 | {"type": "unsupported", "note": "원문 발동 단서: CC43 / 새로운 가족 — 자녀·육아 선택; 구체적인 엔진 조건 미확정"} |
| CC44 | 마지막 경기 — 실제 은퇴 | {"type": "unsupported", "note": "원문 발동 단서: CC44 / 마지막 경기 — 실제 은퇴; 구체적인 엔진 조건 미확정"} |
| CC45 | 처음 만났던 그날 — 오랜 인연 회고 | {"type": "unsupported", "note": "원문 발동 단서: CC45 / 처음 만났던 그날 — 오랜 인연 회고; 구체적인 엔진 조건 미확정"} |
| D01 | 다비드 부상, 병문안, 몸의 한계 복선 | {"type": "unsupported", "note": "원문 발동 단서: D01 / 2부 후반~1부 / 다비드 부상, 병문안, 몸의 한계 복선; 구체적인 엔진 조건 미확정"} |
| D02 | 낮은 평점, 좋은 패스에도 몸이 따라주지 않음; 은퇴 자각 | {"type": "unsupported", "note": "원문 발동 단서: D02 / 복귀전 / 낮은 평점, 좋은 패스에도 몸이 따라주지 않음; 은퇴 자각; 구체적인 엔진 조건 미확정"} |
| D03 | 마지막 목표 달성, 꼬맹이와 더 뛰고 싶어 현역 연장 | {"type": "unsupported", "note": "실제 승격 이후 다비드 현역 연장 결정"} |
| F01 | 이혼 후 아버지와 이주, 새로운 인생 | {"type": "unsupported", "note": "원문 발동 단서: F01 / 7월 / 이혼 후 아버지와 이주, 새로운 인생; 구체적인 엔진 조건 미확정"} |
| F02 | 입단 테스트 전 길을 잃음, 아버지 격려 | {"type": "event_done", "event_id": "F01"}; {"type": "unsupported", "note": "입단 테스트 당일"} |
| F03 | 엄마와 아빠의 데이트?? 두 아이의 추리 | {"type": "unsupported", "note": "원문 발동 단서: F03 / 시즌 중 / 엄마와 아빠의 데이트?? 두 아이의 추리; 구체적인 엔진 조건 미확정"} |
| F04 | 부모의 과거 상처와 이해, 좋은 친구로 남음 | {"type": "unsupported", "note": "원문 발동 단서: F04 / 19~23세 / 부모의 과거 상처와 이해, 좋은 친구로 남음; 구체적인 엔진 조건 미확정"} |
| IN01 | 우유팩 사건, 차별에 맞서는 이네스 | {"type": "unsupported", "note": "원문 발동 단서: IN01 / 첫 주 / 우유팩 사건, 차별에 맞서는 이네스; 구체적인 엔진 조건 미확정"} |
| IN02 | 초콜릿 우유 감사, 공책 대여 | {"type": "event_done", "event_id": "IN01"}; {"type": "unsupported", "note": "다음 등교일"} |
| IN03 | 도서관 숙제, 연락처 교환 | {"type": "unsupported", "note": "원문 발동 단서: IN03 / 9월 이후 / 도서관 숙제, 연락처 교환; 구체적인 엔진 조건 미확정"} |
| IN04 | X01 공통 점심, 세 친구 | {"type": "event_done", "event_id": "CC03"}; {"type": "unsupported", "note": "CC04와 X01 공통 실행"} |
| IN05 | X02 실제 경기 관람, 이네스 전술 관심 | {"type": "unsupported", "note": "CC07과 X02 공통 경기 관람"} |
| IN06 | 기자 꿈, 첫 인터뷰 녹음 | {"type": "unsupported", "note": "원문 발동 단서: IN06 / 3~4월 / 기자 꿈, 첫 인터뷰 녹음; 구체적인 엔진 조건 미확정"} |
| IN06A | X03 후배 보호 사건, 부당한 질책 | {"type": "unsupported", "note": "원문 발동 단서: IN06A / 11월 이후 / X03 후배 보호 사건, 부당한 질책; 구체적인 엔진 조건 미확정"} |
| IN06B | 충분한 상호 감정, 배타성 충돌 없음 | {"type": "unsupported", "note": "충분한 상호 감정 및 배타성 충돌 없음; 임계값 미정"} |
| IN07 | X04 단체 사진 1회, 씨씨 꿈 약속, 이네스 볼펜·녹음 | {"type": "unsupported", "note": "졸업 및 마지막 등교일; CC22와 X04 공통 실행"} |
| IN08 | 이네스 독립 진로·관계 유지 | {"type": "unsupported", "note": "원문 발동 단서: IN08 / 시즌 중 / 이네스 독립 진로·관계 유지; 구체적인 엔진 조건 미확정"} |
| IN09 | 정식 인터뷰, 첫 녹음 회수 | {"type": "unsupported", "note": "원문 발동 단서: IN09 / 성인 기자 활동 / 정식 인터뷰, 첫 녹음 회수; 구체적인 엔진 조건 미확정"} |
| LM01 | 내가 이곳에 남은 이유 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: 내가 이곳에 남은 이유; 구체적인 엔진 조건 미확정"} |
| LM02 | 공을 받기 전에 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: 공을 받기 전에; 구체적인 엔진 조건 미확정"} |
| LM03 | 메시의 집 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: 메시의 집; 구체적인 엔진 조건 미확정"} |
| LM04 | 바르셀로나라는 이름 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: 바르셀로나라는 이름; 구체적인 엔진 조건 미확정"} |
| LM05 | 신문을 읽니? | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: 신문을 읽니?; 구체적인 엔진 조건 미확정"} |
| LM07 | 일곱 번째 발롱도르 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: 일곱 번째 발롱도르; 구체적인 엔진 조건 미확정"} |
| LM09 | 축구는 가끔 혼자 해야 할 때도 있다 (주제 확정, 대본 초안) | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: 축구는 가끔 혼자 해야 할 때도 있다 (주제 확정, 대본 초안); 구체적인 엔진 조건 미확정"} |
| LM10 | 라이벌이라는 것 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: 라이벌이라는 것; 구체적인 엔진 조건 미확정"} |
| LP-AG01 | 옆집 변호사의 계약 검토에서 전문 에이전트 필요성 인지 | {"type": "unsupported", "note": "원문 발동 단서: LP-AG01 / RFEF 전후 / 옆집 변호사의 계약 검토에서 전문 에이전트 필요성 인지; 구체적인 엔진 조건 미확정"} |
| LP-AG02 | 베르너 첫 만남, 선수 목표 확인 | {"type": "unsupported", "note": "원문 발동 단서: LP-AG02 / 행사 전 제안 / 베르너 첫 만남, 선수 목표 확인; 구체적인 엔진 조건 미확정"} |
| LP-AG03 | 좋은 제안과 좋은 선택, 보호자 동의 후 계약 | {"type": "unsupported", "note": "원문 발동 단서: LP-AG03 / 행사 후 제안 / 좋은 제안과 좋은 선택, 보호자 동의 후 계약; 구체적인 엔진 조건 미확정"} |
| LP-AG04 | 구단 재정과 선수의 미래를 함께 고려한 협상 | {"type": "unsupported", "note": "원문 발동 단서: LP-AG04 / T05 이후 / 구단 재정과 선수의 미래를 함께 고려한 협상; 구체적인 엔진 조건 미확정"} |
| LP01 | 데뷔와 정착 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: 데뷔와 정착; 구체적인 엔진 조건 미확정"} |
| LP01a | 유스 합격, 언어·동료 적응, 재활 다비드 만남 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "season", "from": 2018, "to": 2018}; {"type": "tier", "value": "youth"}; {"type": "unsupported", "note": "유스 합격 확정"} |
| LP01b | 공격진 부상·이탈, 5경기 테스트 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "event_done", "event_id": "LP01a"}; {"type": "unsupported", "note": "공격진 부상·이탈 및 5경기 테스트 결정"} |
| LP01c | 고정 데뷔 2:1 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "event_done", "event_id": "LP01b"}; {"type": "match", "competition": "league", "played": true, "first_time": true} |
| LP01d | 2경기째 교체 득점, 3경기째 첫 선발 1골1도움(개인 기록 고정), 이후 실제 결과 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "event_done", "event_id": "LP01c"}; {"type": "unsupported", "note": "2~5번째 실제 출전 및 테스트 진행"} |
| LP02 | 아직은 작은 카나리아 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: LP02 / 6~18경기 / 체력 부족, 교체 후 패배 또는 후반 저하, 다비드 조언; 구체적인 엔진 조건 미확정"} |
| LP03 | 더 높은 곳 / 그 녀석을 상대하는 기분 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: 더 높은 곳 / 그 녀석을 상대하는 기분; 구체적인 엔진 조건 미확정"} |
| LP03a | 발목 통증, 검진·두 경기 휴식 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: LP03a / 시즌 중 / 발목 통증, 검진·두 경기 휴식; 구체적인 엔진 조건 미확정"} |
| LP03b | 고정 0:2, 라모스·카르바할·요렌테가 놀람, 쿠르투아 선방 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "match", "competition": "cup", "opponent_club": "club-4bea3ac923fc", "played": true, "first_time": true} |
| LP03c | 메시 그림자 기사, 아버지 농담 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "event_done", "event_id": "LP03b"}; {"type": "unsupported", "note": "경기 직후 언론 보도"} |
| LP03d | 내가 사랑하는 도시 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "event_done", "event_id": "LP03b"}; {"type": "unsupported", "note": "실제 코파 탈락"} |
| LP04 | 태극마크 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: 태극마크; 구체적인 엔진 조건 미확정"} |
| LP04a | 한국 U18 제안, 한국과 어머니에 대한 불안 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: LP04a / 중반 / 한국 U18 제안, 한국과 어머니에 대한 불안; 구체적인 엔진 조건 미확정"} |
| LP04b | 첫 소집 거절 고정, 승격 우선 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: LP04b / 이후 / 첫 소집 거절 고정, 승격 우선; 구체적인 엔진 조건 미확정"} |
| LP04c | 가상 협회의 명분용 소집·언론 대응, 이강인과 비교 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: LP04c / 직후 / 가상 협회의 명분용 소집·언론 대응, 이강인과 비교; 구체적인 엔진 조건 미확정"} |
| LP05 | 승격 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "promoted", "season": 2018} |
| LP06 | 보강 및 이적설 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: 보강 및 이적설; 구체적인 엔진 조건 미확정"} |
| LP06a | 구단주 개인 자금·대출, 3명 방출/3명 영입(노망주 공격수, 스타병 임대 MF, 자유계약 베테랑 DF; 세부 인물 미정) | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: LP06a / 여름 / 구단주 개인 자금·대출, 3명 방출/3명 영입(노망주 공격수, 스타병 임대 MF, 자유계약 베테랑 DF; 세부 인물 미정); 구체적인 엔진 조건 미확정"} |
| LP06b | RFEF 행사, 구단주·감독·다비드·주인공 참석 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: LP06b / 7월 / RFEF 행사, 구단주·감독·다비드·주인공 참석; 구체적인 엔진 조건 미확정"} |
| LP06c | 페레스의 재정 압박과 구단주의 응수, 바르토메우 성장 관심, 양 구단 내부 관찰 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: LP06c / 행사 / 페레스의 재정 압박과 구단주의 응수, 바르토메우 성장 관심, 양 구단 내부 관찰; 구체적인 엔진 조건 미확정"} |
| LP06d | 비공식 문의·언론 이적설, 아버지·다비드 농담 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: LP06d / 여름 / 비공식 문의·언론 이적설, 아버지·다비드 농담; 구체적인 엔진 조건 미확정"} |
| LP07 | 여기서 우승하고 싶어요 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: LP07 / 개막 / 라스팔마스에서 라리가 우승하겠다는 인터뷰: Quiero ganar la Liga con Las Palmas. 강팀을 이기면 된다는 순수한 답변, 언어 실수는 별도; 구체적인 엔진 조건 미확정"} |
| LP08 | 여기는 1부리그다 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: LP08 / 초반 10경기 / 득점하고 패배 2회 이상, 동료·빵집 위로; 구체적인 엔진 조건 미확정"} |
| LP09 | 임대 MF 경쟁심, 실제 득점 기회 제공 후 신뢰 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: LP09 / 전반기 / 임대 MF 경쟁심, 실제 득점 기회 제공 후 신뢰; 구체적인 엔진 조건 미확정"} |
| LP10 | 노망주 슈팅 기술에 감탄, 자신감 회복 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: LP10 / 전반기 / 노망주 슈팅 기술에 감탄, 자신감 회복; 구체적인 엔진 조건 미확정"} |
| LP11 | 베테랑 수비수의 공간 유도 설명 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: LP11 / 전반기 / 베테랑 수비수의 공간 유도 설명; 구체적인 엔진 조건 미확정"} |
| LP12 | 메시와 친구들 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "match", "competition": "cup", "opponent_club": "club-09c58af5e0ed", "played": true, "first_time": true} |
| LP12b | 경기에서 메시에게 배웠다는 인터뷰, 메시 반응 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "event_done", "event_id": "LP12"}; {"type": "unsupported", "note": "경기 직후 인터뷰"} |
| LP13 | 집중 견제에서 동료 공간 활용 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: LP13 / 전반기~후반기 / 집중 견제에서 동료 공간 활용; 구체적인 엔진 조건 미확정"} |
| LP14 | MARCA 2부 득점왕 시상식(실제 수상 조건), 유명 선수 교류 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "실제 2부 득점왕 수상 및 MARCA 시상식"} |
| LP15 | 실제 강팀 재대결에서 향상된 활약, 상대 놀람 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: LP15 / 후반기 / 실제 강팀 재대결에서 향상된 활약, 상대 놀람; 구체적인 엔진 조건 미확정"} |
| LP16 | 신규 3명과 다비드의 팀워크, 잔류 도전 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: LP16 / 후반기 / 신규 3명과 다비드의 팀워크, 잔류 도전; 구체적인 엔진 조건 미확정"} |
| LP17 | 실제 진출 시 해트트릭 우승 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "두 번째 코파 참가 시즌 이후 실제 결승 진출"} |
| LP18 | 실제 성적에 따른 공식 영입 경쟁(레알·바르샤·맨시티·아스널·맨유·PSG·유벤투스·로마 후보) | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: LP18 / 종료 / 실제 성적에 따른 공식 영입 경쟁(레알·바르샤·맨시티·아스널·맨유·PSG·유벤투스·로마 후보); 구체적인 엔진 조건 미확정"} |
| LP19 | 이적 모듈 T01~T05 연동; 주인공이 먼저 떠나겠다고 말함 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "원문 발동 단서: LP19 / 이적 대상 시즌 / 이적 모듈 T01~T05 연동; 주인공이 먼저 떠나겠다고 말함; 구체적인 엔진 조건 미확정"} |
| LP20 | 팬·동료·도시 작별; 졸업과 독립 | {"type": "club", "club_id": "club-69347063ef05"}; {"type": "unsupported", "note": "실제 이적 확정; T06 동일 사건"} |
| MY01 | 18세 미유 팬클럽 지부장, 그림 선물, 레알 가지 말라 부탁 | {"type": "unsupported", "note": "원문 발동 단서: MY01 / 일본 투어 / 18세 미유 팬클럽 지부장, 그림 선물, 레알 가지 말라 부탁; 구체적인 엔진 조건 미확정"} |
| MY02 | 메시와 주인공 그림 바이럴, 구단 저작권 구매 | {"type": "unsupported", "note": "원문 발동 단서: MY02 / 투어 후 / 메시와 주인공 그림 바이럴, 구단 저작권 구매; 구체적인 엔진 조건 미확정"} |
| MY03 | 미유 언어·유학 준비 | {"type": "unsupported", "note": "원문 발동 단서: MY03 / 시즌 중 / 미유 언어·유학 준비; 구체적인 엔진 조건 미확정"} |
| MY04 | 미유 20세 바르셀로나 미술 유학, 작품 활동 | {"type": "unsupported", "note": "원문 발동 단서: MY04 / 21세 시즌 / 미유 20세 바르셀로나 미술 유학, 작품 활동; 구체적인 엔진 조건 미확정"} |
| MY05 | 경기 직전 팬심 폭발, 아리아나와 바르샤 팬으로 친해짐 | {"type": "unsupported", "note": "원문 발동 단서: MY05 / 이후 / 경기 직전 팬심 폭발, 아리아나와 바르샤 팬으로 친해짐; 구체적인 엔진 조건 미확정"} |
| T01 | 구단 재정회의: 다비드 은퇴로 공격자원 사실상 주인공만 남음, 추가 2~3명 은퇴 고려, 전 시즌 채무, 주급 불만, 중계권료는 경기장 보수·훈련시설 개선에 소진, 티켓 인상은 스몰마켓 팬 부담으로 곤란 | {"type": "unsupported", "note": "원문 발동 단서: T01 / 이적 대상 시즌 종료 / 구단 재정회의: 다비드 은퇴로 공격자원 사실상 주인공만 남음, 추가 2~3명 은퇴 고려, 전 시즌 채무, 주급 불만, 중계권료는 경기장 보수·훈련시설 개선에 소진, 티켓 인상은 스몰마켓 팬 부담으로 곤란; 구체적인 엔진 조건 미확정"} |
| T02 | 다비드가 은퇴 의사 전달, 안젤리나와 대화; 꼬맹이 덕분에 행복했던 마지막 시간 | {"type": "unsupported", "note": "원문 발동 단서: T02 / 은퇴 결정 / 다비드가 은퇴 의사 전달, 안젤리나와 대화; 꼬맹이 덕분에 행복했던 마지막 시간; 구체적인 엔진 조건 미확정"} |
| T03 | 주인공이 구단 사정을 알게 됨; 구단은 차마 매각을 말하지 못함 | {"type": "unsupported", "note": "원문 발동 단서: T03 / 재정 인지 / 주인공이 구단 사정을 알게 됨; 구단은 차마 매각을 말하지 못함; 구체적인 엔진 조건 미확정"} |
| T04 | 씨씨 마드리드 진학; CC20~22와 동일 사건, 이적 조건 아님 | {"type": "unsupported", "note": "원문 발동 단서: T04 / 졸업 / 씨씨 마드리드 진학; CC20~22와 동일 사건, 이적 조건 아님; 구체적인 엔진 조건 미확정"} |
| T05 | 제가 떠날게요 (현재 대화 대본) | {"type": "unsupported", "note": "원문 발동 단서: 제가 떠날게요 (현재 대화 대본); 구체적인 엔진 조건 미확정"} |
| T06 | 팬·동료·도시 작별, LP20과 동일 사건 | {"type": "unsupported", "note": "실제 이적 확정; LP20 동일 사건"} |
| T07 | 언제나 너의 집; 라리가 우승 꿈은 휴면 장기 미션으로 유지 | {"type": "unsupported", "note": "이적 완료"} |
| VV01 | 적진에서 만난 여자 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "club_season_index", "club_id": "club-09c58af5e0ed", "min": 2, "max": 2}; {"type": "unsupported", "note": "9월 마드리드 행사 참석"} |
| VV02 | 아직 안 자? | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "event_done", "event_id": "VV01"}; {"type": "unsupported", "note": "연락처 교환 완료"} |
| VV03 | 보고 싶은데 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: 보고 싶은데; 구체적인 엔진 조건 미확정"} |
| VV04 | 시간이 너무 빨리 가 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: 시간이 너무 빨리 가; 구체적인 엔진 조건 미확정"} |
| VV05 | 이번엔 내가 갈게 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: 이번엔 내가 갈게; 구체적인 엔진 조건 미확정"} |
| VV06 | 아무것도 하지 않는 하루 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: 아무것도 하지 않는 하루; 구체적인 엔진 조건 미확정"} |
| VV07 | 넌 참 사랑스럽다 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: 넌 참 사랑스럽다; 구체적인 엔진 조건 미확정"} |
| VV08 | 한여름 밤의 꿈 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "unsupported", "note": "원문 발동 단서: 한여름 밤의 꿈; 구체적인 엔진 조건 미확정"} |
| VV09 | 한여름 밤의 끝 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "relation_status", "person": "valeria", "value": "연인"}; {"type": "unsupported", "note": "12월 이별 사건"} |
| VV10 | 꿈에서 깨어나다 | {"type": "club", "club_id": "club-09c58af5e0ed"}; {"type": "event_done", "event_id": "VV09"}; {"type": "unsupported", "note": "이별 완료"} |
| X01 | 씨씨 연락처 | {"type": "unsupported", "note": "원문 발동 단서: 씨씨 연락처; 구체적인 엔진 조건 미확정"} |
| X05 | 마요르카 5인 여행: 주인공·아버지·서윤·아리아나·어머니. 아리아나 소외감, 부모 호감 | {"type": "unsupported", "note": "원문 발동 단서: [구안·실행 금지] X05 / 여름 / 마요르카 5인 여행: 주인공·아버지·서윤·아리아나·어머니. 아리아나 소외감, 부모 호감; 구체적인 엔진 조건 미확정"} |
| X06 | 아리아나의 깜짝 등장, 미유·서윤·씨씨 등과 교차. 미성년은 비연애 장면 | {"type": "unsupported", "note": "원문 발동 단서: [구안·실행 금지] X06 / 이후 / 아리아나의 깜짝 등장, 미유·서윤·씨씨 등과 교차. 미성년은 비연애 장면; 구체적인 엔진 조건 미확정"} |
