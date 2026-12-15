"""V38: trigger table, quests and NPC timeline for the story v10 content (engine config, no dialogue).

Writes engine/story_ext/triggers_v10.json, quests_v10.json, npc_timeline.json, real_moves.json.
Decisions (2026-12-16): first school day 2018-09-10 (year 1 = 2018/19, year 2 = 2019/20, graduation 2020-06);
'previous scene completed' = satisfied; real transfers move players; NPC careers on their own calendar;
quest goals the game cannot judge count as achieved; CC24-45, AR22-23, X05 and the excluded events stay off.
"""
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
EXT = ROOT / 'engine' / 'story_ext'
LP, BAR, RM = 'club-69347063ef05', 'club-09c58af5e0ed', 'club-4bea3ac923fc'
ATM, AVL, PSG = 'club-fbaeb3cd8d89', 'club-2fa9bd880a4d', 'club-47694a61db4f'
MESSI, DEMBELE, MBAPPE = 'ply:fifa-158023', 'ply:fifa-231443', 'real_15'

T = {}


def ev(eid, after=(), conds=(), pr=50, note='', on_complete=None, declinable=False):
    aft = []
    for a in after:
        aft.append(list(a) if isinstance(a, (list, tuple)) else [a, 0])
    e = dict(after=aft, all_of=list(conds), priority=pr, note=note)
    if on_complete:
        e['on_complete'] = on_complete
    if declinable:
        e['declinable'] = True
    T[eid] = e


club = lambda c: dict(type='club', club_id=c)
after_date = lambda d: dict(type='date_after', date=d)
smf = lambda c, i, m, d=1: dict(type='season_month_after', club_id=c, index=i, month=m, day=d)
at_club = lambda p, c: dict(type='person_at_club', person=p, club_id=c)
apps = lambda c, n, comp='official': dict(type='appearance_count', club_id=c, competition=comp, min=n)
rel = lambda p, v: dict(type='relation_status', person=p, value=v)
adult = lambda p: dict(type='person_age_at_least', person=p, value=18)
any_of = lambda *xs: dict(type='any_of', of=list(xs))
done = lambda e: dict(type='event_done', event_id=e)

# ------------------------------------------------------------------ opening, Las Palmas
ev('F01', conds=[dict(type='story_started', date='2018-07')], pr=99, note='스토리 시작(2018-07)')
ev('F02', ['F01'], pr=98, note='입단 테스트 전')
ev('LP01a', ['F02'], [club(LP)], pr=97, note='유스 입단·첫 훈련')
ev('LP01b', [('LP01a', 7)], [club(LP)], pr=90, note='개막 전 1군 테스트')
ev('LP01c', ['LP01b'], [club(LP), dict(type='hero_match', competition='league', club_id=LP, first_time=True)], pr=95,
   note='첫 리그 출전(고정 데뷔)')
ev('LP01d', ['LP01c'], [club(LP), apps(LP, 3)], pr=90, note='공식 3번째 출전 이후')
ev('LP02', [('LP01d', 7)], [club(LP), apps(LP, 6)], pr=60, note='6번째 출전 이후')
ev('LP03a', [('LP01c', 14)], [club(LP), after_date('2018-10-15')], pr=60, note='시즌 중 발목 통증(대본 연출)')
ev('LP03b', ['LP01c'], [club(LP), dict(type='hero_match', competition='copa', opponent_club=RM, club_id=LP, first_time=True)], pr=95,
   note='코파 첫 레알전(고정 경기)')
ev('LP03c', ['LP03b'], [club(LP)], pr=90, note='레알전 직후 기사')
ev('LP03d', ['LP01c'], [club(LP), dict(type='cup_eliminated', competition='copa', club_id=LP)], pr=70, note='코파 탈락')
ev('LP04a', [('LP01c', 14)], [club(LP), after_date('2018-11-01')], pr=60, note='시즌 중반 한국 U18 소집 제안')
ev('LP04b', ['LP04a'], [club(LP)], pr=60)
ev('LP04c', ['LP04b'], [club(LP)], pr=60)
ev('LP05', ['LP01c'], [club(LP), dict(type='promoted', club_id=LP, to_tier=1)], pr=90, note='실제 승격')
ev('LP06a', ['LP05'], [club(LP), after_date('2019-07-01')], pr=80, note='승격 후 여름 보강')
ev('LP06b', ['LP05'], [club(LP), after_date('2019-07-01')], pr=75, note='RFEF 행사')
ev('LP06c', ['LP06b'], [club(LP)], pr=75)
ev('LP06d', [('LP06c', 7)], [club(LP)], pr=60)
ev('LP07', [('LP06a', 7)], [club(LP), dict(type='hero_match', competition='league', club_id=LP, first_time=False)], pr=60,
   note='1부 개막 이후')
ev('LP08', ['LP05'], [club(LP), dict(type='scored_and_lost', club_id=LP, league_tier=1, first_n=10, min=2)], pr=60)
ev('LP09', [('LP06a', 14)], [club(LP), at_club('new_mf', LP)], pr=55, note='전반기, Diego 재적')
ev('LP10', [('LP06a', 21)], [club(LP), at_club('new_st', LP)], pr=55, note='전반기, Rubén 재적')
ev('LP11', [('LP06a', 28)], [club(LP), at_club('new_df', LP)], pr=55, note='전반기, Sergio 재적')
ev('LP12', ['LP01c'], [club(LP), dict(type='hero_match', competition='copa', opponent_club=BAR, club_id=LP, first_time=True)], pr=95,
   note='코파 첫 바르사전(원문 대본)')
ev('LP12b', ['LP12'], [club(LP)], pr=90)
ev('LP13', [('LP01c', 21)], [club(LP), apps(LP, 12)], pr=50, note='집중 견제(12번째 출전 이후)')
ev('LP14', ['LP01c'], [club(LP), dict(type='award', award='league_top_scorer', tier=2, club_id=LP),
                         any_of(dict(type='date_after', date='2019-12-01'), dict(type='date_after', date='2020-12-01'))],
   pr=70, note='2부 득점왕(실제 수상) 뒤 12월 시상식')
ev('LP15', ['LP05'], [club(LP), dict(type='season_apps', competition='league', opponent_club=RM, min=1)], pr=55,
   note='강팀 재대결(1부 레알전)')
ev('LP16', [('LP06a', 30)], [club(LP), at_club('new_st', LP), after_date('2020-01-07')], pr=55, note='후반기 잔류 도전')
ev('LP17', ['LP01c'], [club(LP), dict(type='hero_match', competition='copa', stage='final', club_id=LP)], pr=95, note='코파 결승')
ev('LP-AG01', ['LP01c'], [club(LP), after_date('2019-06-01')], pr=60, note='첫 시즌 종료 무렵 계약 검토')
ev('LP-AG02', [('LP-AG01', 7)], [club(LP)], pr=60)
ev('LP-AG03', [('LP-AG02', 7)], [club(LP)], pr=60)
ev('D01', [('LP01c', 28)], [club(LP), after_date('2019-03-01')], pr=55, note='2부 후반 다비드 부상·병문안')
ev('D02', [('D01', 21)], [club(LP)], pr=55, note='다비드 복귀전')
ev('D03', ['LP05'], [club(LP)], pr=60, note='승격 후 현역 연장')
# transfer prelude: end of the second Las Palmas season (independent of promotion)
ev('T01', [], [club(LP), dict(type='seasons_completed', club_id=LP, min=2)], pr=85, note='두 번째 시즌 종료 재정회의')
ev('T02', ['T01'], [club(LP)], pr=84, note='다비드 은퇴 의사(완료 시 은퇴 기록)',
   on_complete=[dict(type='set_npc', person='david_miku', key='retired', value=True)])
ev('T03', ['T01'], [club(LP)], pr=83)
ev('T05', ['T03'], [club(LP)], pr=82, note='주인공 이적 의사(LP19와 같은 사건)')
ev('LP18', ['T05'], [club(LP), dict(type='route_offered', route='barcelona')], pr=80, note='실제 영입 제안 도착')
ev('LP-AG04', ['LP18'], [club(LP)], pr=78)
ev('LP20', [], [dict(type='transferred', from_club=LP)], pr=90, note='실제 이적 확정 후 작별(T06과 같은 사건)')
ev('T07', ['LP20'], [dict(type='transferred', from_club=LP)], pr=89)
# family
ev('F03', [('CC05', 14)], [after_date('2019-02-01')], pr=40, note='부모 만남')
ev('F04', [('F03', 30)], [dict(type='age_between', min=19, max=23)], pr=40)

# ------------------------------------------------------------------ school (year 1 = 2018/19, year 2 = 2019/20)
ev('CC01', ['LP01a'], [after_date('2018-09-10')], pr=70, note='첫 등교(2018-09-10)')
ev('IN01', ['CC01'], [after_date('2018-09-10')], pr=70, note='첫 등교 주')
ev('IN02', [('IN01', 3)], [], pr=69)
ev('IN03', [('IN02', 3)], [], pr=69)
ev('CC02', [('IN03', 3)], [], pr=68)
ev('CC03', [('CC02', 3)], [], pr=68)
ev('CC04', [('CC03', 1)], [], pr=67)
ev('IN04', ['CC04'], [], pr=67, note='CC04 다음 같은 점심')
ev('CC05', ['IN04'], [], pr=66)
ev('CC06', [('CC05', 7)], [after_date('2018-10-01')], pr=55)
ev('CC07', [('CC06', 7)], [after_date('2019-01-07'), club(LP), dict(type='season_apps', club_id=LP, competition='official', min=1)],
   pr=60, note='1~2월 실제 경기 관람')
ev('IN05', ['CC07'], [], pr=60, note='CC07과 같은 경기')
ev('CC08', [('CC07', 7)], [after_date('2019-03-01')], pr=55)
ev('IN06', [('IN05', 14)], [after_date('2019-03-15')], pr=55)
ev('CC09', [('CC08', 7)], [after_date('2019-05-01')], pr=55)
ev('CC10', [('CC09', 7)], [after_date('2019-09-09')], pr=55, note='둘째 학년 9월')
ev('CC11', [('CC10', 7)], [after_date('2019-10-01')], pr=55)
ev('IN06A', [('IN06', 14)], [after_date('2019-11-01')], pr=55)
ev('CC12', [('CC11', 7)], [after_date('2019-11-01')], pr=55)
ev('CC13', [('CC12', 7)], [after_date('2019-12-01')], pr=55)
ev('CC14', [('CC13', 7)], [after_date('2020-01-07')], pr=55)
ev('IN06B', [('IN06A', 28)], [after_date('2020-01-07')], pr=55)
ev('CC15', [('CC14', 7)], [after_date('2020-02-01')], pr=55)
ev('CC16', [('CC15', 7)], [after_date('2020-02-15')], pr=55)
ev('CC17', [('CC16', 7)], [after_date('2020-03-15')], pr=55)
ev('CC18', [('CC17', 7)], [after_date('2020-04-15')], pr=55)
ev('CC19', [('CC18', 7)], [after_date('2020-05-15')], pr=55)
ev('CC20', ['CC19'], [after_date('2020-06-01')], pr=60, note='합격·진학(T04와 같은 사건)')
ev('CC21', ['CC20'], [after_date('2020-06-08')], pr=60, note='졸업')
ev('CC22', ['CC21'], [after_date('2020-06-15')], pr=60, note='마지막 등교일')
ev('IN07', ['CC22'], [], pr=60, note='졸업(CC21~22 연계)')
ev('IN08', [('IN07', 30)], [after_date('2020-09-01')], pr=40, note='이네스 언론학 진학 이후')
ev('IN09', ['IN06'], [after_date('2024-03-01')], pr=40, note='성인 기자(2024)')
ev('CC23', ['CC20'], [club(BAR), dict(type='season_apps', club_id=BAR, competition='league', opponent_club=LP, min=1)], pr=45,
   note='라스팔마스 원정(같은 리그일 때)')

# ------------------------------------------------------------------ Barcelona season 1
ev('BC01', ['T07'], [club(BAR)], pr=95, note='입단 직후(작별 뒤)')
ev('BC02', [('BC01', 7)], [club(BAR), at_club(MESSI, BAR)], pr=94)
ev('BC04', [('BC01', 7)], [club(BAR), smf(BAR, 1, 7)], pr=80)
ev('BC03', [('BC02', 7)], [club(BAR), at_club(DEMBELE, BAR), smf(BAR, 1, 7)], pr=70, note='뎀벨레 단계 1 프리시즌')
ev('BC05', [('BC04', 14)], [club(BAR), smf(BAR, 1, 9)], pr=70, note='9월 초 A매치 전후')
ev('BC03b', [('BC03', 28)], [club(BAR), at_club(DEMBELE, BAR), smf(BAR, 1, 11)], pr=50, note='단계 2 부상(알림 연출)')
ev('BC03c', [('BC03b', 14)], [club(BAR), smf(BAR, 1, 12)], pr=50, note='단계 3 기회')
ev('BC03d', [('BC03c', 28)], [club(BAR), at_club(DEMBELE, BAR), smf(BAR, 1, 2)], pr=50, note='단계 4 복귀')
ev('BC03e', [('BC03d', 30)], [club(BAR), at_club(DEMBELE, BAR), smf(BAR, 3, 1)], pr=50, note='단계 5 불만')
ev('BC03f', [('BC03e', 30)], [club(BAR), at_club(DEMBELE, BAR), smf(BAR, 3, 5)], pr=50, note='단계 6 이적 요구(2023 여름 PSG)')
ev('AR01', [('BC01', 7)], [club(BAR), smf(BAR, 1, 9)], pr=65, note='첫 시즌 9월 A매치 휴식기')
ev('AR02', [('AR01', 7)], [club(BAR)], pr=65)
ev('AR03', ['AR02'], [club(BAR), dict(type='club_goals', club_id=BAR, competition='official', min=1)], pr=65, note='첫 공식 득점 이후')
ev('AR04', [('AR03', 7)], [club(BAR), smf(BAR, 1, 11, 20)], pr=60)
ev('AR05', [('AR04', 3)], [club(BAR), smf(BAR, 1, 12, 18)], pr=60, note='12월 24일')
ev('AR06', ['AR05'], [club(BAR), smf(BAR, 1, 1, 1), after_date('2021-01-01')], pr=60, note='아리아나 후베닐 승격(2021-01-01)')
ev('AR07', ['AR06'], [club(BAR), smf(BAR, 1, 1, 3)], pr=60, note='1월 초 1군 초청훈련')
ev('AR08', [('AR07', 14)], [club(BAR), smf(BAR, 1, 2)], pr=60)
ev('AR09', [('AR08', 14)], [club(BAR), smf(BAR, 1, 3, 15)], pr=60)
ev('AR10', [('AR09', 7)], [club(BAR), at_club(MESSI, BAR), smf(BAR, 1, 4)], pr=60)
for i, (eid, m) in enumerate([('LM01', 10), ('LM02', 11), ('LM03', 12), ('LM04', 2), ('LM05', 3)]):
    ev(eid, [('BC02', 21 * (i + 1))], [club(BAR), at_club(MESSI, BAR), smf(BAR, 1, m)], pr=50, note='메시와의 대화')
ev('LM07', ['BC02'], [club(BAR), at_club(MESSI, BAR), after_date('2021-11-29')], pr=60, note='메시 7번째 발롱도르(2021-11-29)')
ev('LM09', ['BC02'], [club(BAR), at_club(MESSI, BAR), smf(BAR, 2, 2)], pr=50)
ev('LM10', ['BC02'], [club(BAR), at_club(MESSI, BAR), dict(type='season_apps', club_id=BAR, competition='league', opponent_club=RM, min=1)],
   pr=55, note='엘 클라시코 이후')

# ------------------------------------------------------------------ Barcelona season 2 (2021/22)
ev('BC2-T01', ['BC01'], [club(BAR), smf(BAR, 2, 7)], pr=70, note='재정 위기·메시 잔류(고정)')
ev('BC2-T02', [('BC2-T01', 7)], [club(BAR), smf(BAR, 2, 7, 15)], pr=60)
ev('BC2-T03', ['BC2-T01'], [club(BAR), at_club('real_10', ATM), after_date('2021-09-01')], pr=60, note='그리즈만 이적(2021-08 말)')
ev('BC2-T04', [('BC2-T01', 14)], [club(BAR), smf(BAR, 2, 8, 20)], pr=55)
ev('BC2-T05', ['BC2-T01'], [club(BAR), at_club('real_14', BAR), after_date('2021-11-15')], pr=60, note='다니 알베스 복귀(2021-11)')
ev('BC2-T06', ['BC2-T01'], [club(BAR), smf(BAR, 2, 11)], pr=55)
ev('BC2-T07', ['BC2-T01'], [club(BAR), at_club('real_13', AVL), after_date('2022-01-10')], pr=55, note='쿠티뉴 이적(2022-01)')
ev('MS201', ['BC01'], [club(BAR), smf(BAR, 2, 7)], pr=75, note='프리시즌 복귀')
ev('MS202', ['MS201'], [club(BAR), at_club(MBAPPE, RM), smf(BAR, 2, 8)], pr=70, note='음바페 레알 입단 발표')
ev('MS203', [('MS202', 7)], [club(BAR), smf(BAR, 2, 8, 15)], pr=60, note='급여 입금')
ev('MS204', [('MS203', 7)], [club(BAR), dict(type='season_apps', club_id=BAR, competition='ucl', min=1)], pr=60, note='챔스 조별리그 출전 후')
ev('MS205', ['MS204'], [club(BAR), dict(type='season_apps', club_id=BAR, competition='league', opponent_club=RM, min=1)], pr=70,
   note='첫 엘 클라시코')
ev('MS206', [('MS205', 7)], [club(BAR), smf(BAR, 2, 11)], pr=60)
ev('MS207', [('MS206', 7)], [club(BAR), smf(BAR, 2, 11, 15)], pr=55, note='휴식일')
ev('MS208', [('MS207', 7)], [club(BAR), smf(BAR, 2, 12)], pr=55, note='VV09 이전')
ev('MS209', ['MS208'], [club(BAR), smf(BAR, 2, 1), any_of(done('VV09'), smf(BAR, 2, 1, 15))], pr=55, note='VV09·AR15 이후')
ev('MS210', [('MS209', 7)], [club(BAR), smf(BAR, 2, 1, 15)], pr=55)
ev('MS211', [('MS210', 7)], [club(BAR), smf(BAR, 2, 2)], pr=55, note='챔스 16강 준비')
ev('MS212', [('MS211', 7)], [club(BAR), dict(type='season_apps', club_id=BAR, competition='league', opponent_club=RM, min=2)], pr=70,
   note='두 번째 엘 클라시코')
ev('MS213', ['MS212'], [club(BAR), at_club(MBAPPE, RM)], pr=65, note='음바페와의 대화')
ev('MS214', ['AR19'], [club(BAR), smf(BAR, 2, 4, 20)], pr=40, note='AR20과 같은 사건 — AR20이 먼저면 생략')
ev('MS215', [('MS213', 7)], [club(BAR), smf(BAR, 2, 5)], pr=55, note='리그 막바지')
ev('MS216', ['MS215'], [club(BAR), dict(type='season_done', club_id=BAR)], pr=60, note='시즌 결산')
ev('AR11', ['AR10'], [club(BAR), smf(BAR, 2, 8)], pr=60)
ev('AR12', [('AR11', 14)], [club(BAR), smf(BAR, 2, 9)], pr=60)
ev('AR13', [('AR12', 14)], [club(BAR), smf(BAR, 2, 10)], pr=60)
ev('AR14', [('AR13', 14)], [club(BAR), smf(BAR, 2, 11)], pr=60)
ev('AR15', ['AR14'], [club(BAR), any_of(done('VV09'), smf(BAR, 2, 12, 28))], pr=60, note='발레리아와의 이별 직후(없으면 연말)')
ev('AR16', ['AR15'], [club(BAR), smf(BAR, 2, 1, 1), after_date('2022-01-01')], pr=65, note='아리아나 1군 콜업(2022-01-01)')
ev('AR17', [('AR16', 14)], [club(BAR), smf(BAR, 2, 2)], pr=60)
ev('AR18', [('AR17', 7)], [club(BAR), smf(BAR, 2, 2, 20)], pr=60)
ev('AR19', [('AR18', 14)], [club(BAR), smf(BAR, 2, 4)], pr=60)
ev('AR20', [('AR19', 7)], [club(BAR), smf(BAR, 2, 4, 20)], pr=70, note='MS214와 같은 사건')
ev('AR21', ['AR20'], [club(BAR), dict(type='season_done', club_id=BAR)], pr=60, note='시즌 종료')
ev('VV01', ['BC01'], [club(BAR), smf(BAR, 2, 9), adult('valeria'), dict(type='age_between', min=18)], pr=65,
   note='두 번째 시즌 9월 마드리드 행사(양측 성인)')
ev('VV02', [('VV01', 7)], [club(BAR)], pr=60)
ev('VV03', [('VV02', 14)], [club(BAR)], pr=60)
ev('VV04', ['VV03'], [club(BAR)], pr=60, note='완료 시 공식 연인',
   on_complete=[dict(type='set_relation', person='valeria', status='연인')])
ev('VV05', [('VV04', 14)], [club(BAR)], pr=55)
ev('VV06', [('VV05', 14)], [club(BAR)], pr=55)
ev('VV07', [('VV06', 14)], [club(BAR), rel('valeria', '연인'), adult('valeria')], pr=55)
ev('VV08', [('VV07', 14)], [club(BAR), rel('valeria', '연인'), adult('valeria')], pr=55)
ev('VV09', ['VV01'], [club(BAR), rel('valeria', '연인'), adult('valeria'), smf(BAR, 2, 12)], pr=60, note='12월 가족 위기')
ev('VV10', ['VV09'], [club(BAR)], pr=60, note='완료 시 이별',
   on_complete=[dict(type='set_relation', person='valeria', status='과거')])
ev('MY01', ['BC01'], [club(BAR), smf(BAR, 2, 7, 15), after_date('2021-07-15')], pr=50, note='2021 여름 일본 투어(미유 18세)')
ev('MY02', [('MY01', 14)], [club(BAR)], pr=50)
ev('MY03', [('MY02', 60)], [club(BAR)], pr=45)
ev('MY04', ['MY03'], [club(BAR), after_date('2023-09-01')], pr=45, note='미유 바르셀로나 유학(2023/24)')
ev('MY05', [('MY04', 14)], [club(BAR)], pr=45)

OFF = {'CC24-45': '대본 없음', 'AR22-23': '보류', 'X05': '삭제', 'LP01/LP03/LP04/LP06/X06': '제외', 'X01/T04/T06/LP19': '같은 사건의 다른 이벤트가 재생'}
DUP = dict(remove=['same_lunch', 'same_match_view'],
           add=[dict(key='messi_relief', members=['AR20', 'MS214'], mode='exclusive', source='MS214 "AR20과 중복 재생 금지"'),
                dict(key='leave_decision', members=['T05', 'LP19'], mode='exclusive', source='LP19 "T05와 동일 사건"')])

# ------------------------------------------------------------------ quests (all sources; RP = reward points)
Q = []


def quest(qid, target, title, objective, tp=0, rp=0, club_id=None, after=None, source=''):
    act = dict(story_mode=True, events_done=[after or target])
    if club_id:
        act['club_id'] = club_id
    reward = {}
    if tp:
        reward['TP'] = tp
    if rp:
        reward['RP'] = rp
    Q.append(dict(id=qid, target_event=target, title=title, objective=objective, reward=reward, activation=act,
                  reward_key=f'story:{qid}', source=source))


auto = dict(type='q_auto')
# missing-events JSON (2026-12 materials)
quest('Q_LP01a', 'LP01a', '유스 훈련 3회', auto, tp=100, source='missing_events_v1')
quest('Q_LP01b', 'LP01b', '1군 훈련 3회', auto, tp=100, source='missing_events_v1')
quest('Q_LP03a', 'LP03a', '의료진 지시 준수 및 회복훈련', auto, tp=100, source='missing_events_v1')
quest('Q_LP09', 'LP09', '동료에게 키패스 5회 누적', dict(type='q_sum', stats=['key_pass'], min=5, club_id=LP, since_event='LP09'), tp=150,
      club_id=LP, source='missing_events_v1')
quest('Q_LP10', 'LP10', '슈팅 훈련 3회', auto, tp=100, source='missing_events_v1')
quest('Q_LP11', 'LP11', '영상 분석 1회 및 키패스 3회', dict(type='q_sum', stats=['key_pass'], min=3, club_id=LP, since_event='LP11'),
      tp=150, club_id=LP, source='missing_events_v1')
quest('Q_LP13', 'LP13', '한 경기 키패스 3회', dict(type='q_single', need=dict(key_pass=3), club_id=LP, since_event='LP13'), tp=200,
      club_id=LP, source='missing_events_v1')
quest('Q_LP15', 'LP15', '강팀 상대 평점 7.5 이상', dict(type='q_single', need={}, rating_min=7.5, club_id=LP, since_event='LP03b',
                                                    opponent_clubs=[RM, BAR, ATM]), tp=200, club_id=LP, source='missing_events_v1')
quest('Q_LP16', 'LP16', '라리가 잔류 확정', dict(type='q_league_rank', club_id=LP, tier=1, max_rank=17), tp=300, club_id=LP,
      source='missing_events_v1')
quest('Q_LP17w', 'LP17', '코파 델 레이 우승', dict(type='q_cup_won', competition='copa', club_id=LP), tp=300, club_id=LP,
      source='missing_events_v1')
quest('Q_BC04', 'BC04', '공식 경기 3회 출전', dict(type='q_apps', min=3, club_id=BAR, since_event='BC04'), tp=100, club_id=BAR,
      source='missing_events_v1 (BC03 출전 보상과 중복 → BC04만 지급)')
quest('Q_F02', 'F02', '입단 테스트 참가', auto, tp=100, source='missing_events_v1')
quest('Q_IN09', 'IN09', 'IN06 약속에 따른 정식 인터뷰 완료', auto, rp=100, source='missing_events_v1')
quest('Q_T07', 'T07', '라스팔마스 복귀 후 라리가 우승(장기)', dict(type='q_league_rank', club_id=LP, tier=1, max_rank=1, since_event='T07'),
      tp=300, club_id=LP, source='missing_events_v1')
quest('Q_D02', 'D02', '복귀한 다비드와 같은 경기 출전', auto, rp=100, source='missing_events_v1')
# Ariana AR11-21
quest('Q_AR11', 'AR11', '공식경기 3경기 출전', dict(type='q_apps', min=3, club_id=BAR, since_event='AR11'), tp=100, club_id=BAR, source='AR')
quest('Q_AR12', 'AR12', '공식경기 누적 키패스 5회', dict(type='q_sum', stats=['key_pass'], min=5, club_id=BAR, since_event='AR12'), tp=150,
      club_id=BAR, source='AR')
quest('Q_AR13', 'AR13', '아리아나 경기 관람 약속 이행', auto, rp=100, source='AR')
quest('Q_AR14', 'AR14', '최근 3경기 평균 평점 7.0 이상', dict(type='q_last', n=3, metric='rating_avg', min=7.0, club_id=BAR,
                                                     since_event='AR14'), tp=150, club_id=BAR, source='AR')
quest('Q_AR16', 'AR16', '아리아나 1군 승격 및 축구화 선물', auto, rp=100, source='AR')
quest('Q_AR17', 'AR17', '한 경기 드리블 성공 3회·슈팅 2회', dict(type='q_single', need=dict(dribble_success=3, shots=2), club_id=BAR,
                                                       since_event='AR17'), tp=200, club_id=BAR, source='AR')
quest('Q_AR18', 'AR18', '아리아나 데뷔골 경기 관람', auto, rp=100, source='AR')
quest('Q_AR19', 'AR19', '한 경기 드리블 성공 3회·키패스 3회', dict(type='q_single', need=dict(dribble_success=3, key_pass=3), club_id=BAR,
                                                        since_event='AR19'), tp=250, club_id=BAR, source='AR')
quest('Q_AR20', 'AR20', '개인 돌파 후 득점·평점 8.0', dict(type='q_single', need=dict(goals=1, dribble_success=1), rating_min=8.0,
                                                   club_id=BAR, since_event='AR19'), tp=300, club_id=BAR,
      source='AR (돌파 직후 득점 여부는 기록이 없어 같은 경기 드리블 성공+득점으로 판정, MS214와 중복 없음)')
quest('Q_AR21', 'AR21', '시즌 종료 및 에피소드 완료', auto, tp=200, source='AR')
# Barcelona season 2
quest('Q_MS202', 'MS202', '공식 경기 누적 3골', dict(type='q_sum', stats=['goals'], min=3, club_id=BAR, since_event='MS202'), tp=100,
      club_id=BAR, source='MS')
quest('Q_MS205', 'MS205', '한 경기 성공 드리블 3회', dict(type='q_single', need=dict(dribble_success=3), club_id=BAR, since_event='MS205'),
      tp=150, club_id=BAR, source='MS')
quest('Q_MS206', 'MS206', '최근 3경기 유효슈팅률 50% 이상', dict(type='q_last', n=3, metric='on_target_rate', min=0.5, club_id=BAR,
                                                      since_event='MS206'), tp=150, club_id=BAR, source='MS')
quest('Q_MS209', 'MS209', '최근 3경기 평균 평점 7.0 이상', dict(type='q_last', n=3, metric='rating_avg', min=7.0, club_id=BAR,
                                                     since_event='MS209'), tp=150, club_id=BAR, source='MS')
quest('Q_MS211', 'MS211', '한 경기 성공 드리블 4회', dict(type='q_single', need=dict(dribble_success=4), club_id=BAR, since_event='MS211'),
      tp=200, club_id=BAR, source='MS')
quest('Q_MS212', 'MS212', '엘 클라시코 공격포인트', dict(type='q_sum', stats=['goals', 'assists'], min=1, club_id=BAR, since_event='MS211',
                                                  opponent_clubs=[RM]), tp=250, club_id=BAR, source='MS')
quest('Q_MS215', 'MS215', '시즌 누적 공격포인트 목표(목표값 미정 → 달성 처리)', auto, tp=300, source='MS')

# ------------------------------------------------------------------ NPC careers (own calendar) and real transfers
NPC = [
    dict(person='cici', key='study', value='madrid', **{'from': '2020-09'}),
    dict(person='cici', key='designer_selected', value=True, **{'from': '2021-06'}),
    dict(person='ines', key='study', value='journalism', **{'from': '2020-09'}),
    dict(person='ines', key='job', value='journalist', **{'from': '2024-01'}),
    dict(person='ariana', key='level', value='juvenil', **{'from': '2021-01'}),
    dict(person='ariana', key='first_team_training', value=True, **{'from': '2021-01'}),
    dict(person='ariana', key='level', value='first_team', **{'from': '2022-01'}),
    dict(person='miyu', key='japan_tour_met', value=True, **{'from': '2021-07'}),
    dict(person='miyu', key='study', value='barcelona', **{'from': '2023-09'}),
]
MOVES = dict(
    note='실제 이적(사용자 결정 2026-12-16): 스토리 모드 세이브에서만, 날짜가 지난 뒤 첫 이적 처리 때 한 번 실행. 이적료는 게임 공식(시장가치·계약 잔여) 사용.',
    pin=[dict(player='fifa-158023', club=BAR, until='2022-06-30', note='메시 2021 여름 바르사 잔류(고정) — 2021/22 시즌 끝까지 이적 없음, 이후는 게임 시장')],
    moves=[
        dict(player='fifa-231747', to=RM, date='2021-07-01', note='음바페 → 레알 마드리드(2021 여름)'),
        dict(player='fifa-194765', to=ATM, date='2021-08-31', note='그리즈만 → 아틀레티코(2021-08 말)'),
        dict(player='fifa-146530', to=BAR, date='2021-11-12', note='다니 알베스 → 바르사 복귀(2021-11)'),
        dict(player='fifa-189242', to=AVL, date='2022-01-07', note='쿠티뉴 → 애스턴 빌라(2022-01)'),
        dict(player='fifa-231443', to=PSG, date='2023-07-12', note='뎀벨레 → PSG(2023 여름)'),
    ],
    notices=[dict(id='N_DEMBELE_INJ', date='2020-11-15', text='뎀벨레가 부상으로 이탈한다.', require=dict(person='fifa-231443', club=BAR)),
             dict(id='N_DEMBELE_BACK', date='2021-02-01', text='뎀벨레가 부상에서 복귀한다.', require=dict(person='fifa-231443', club=BAR)),
             dict(id='N_MESSI_BALLON', date='2021-11-29', text='메시가 일곱 번째 발롱도르를 받는다.', require=dict(person='fifa-158023'))],
)


def main():
    EXT.mkdir(exist_ok=True)
    (EXT / 'triggers_v10.json').write_text(json.dumps(dict(
        status='user_decisions_2026-12-16', note='이벤트별 발동 조건(대본 없음). after=[이벤트, 최소 경과일]. 이 표에 있는 이벤트만 켠다.',
        off=OFF, duplicates=DUP, events=T), ensure_ascii=False, indent=1))
    (EXT / 'quests_v10.json').write_text(json.dumps(dict(
        note='보상 합산: 기존 6 + 신규 자료. 게임이 판정할 수 없는 목표(q_auto)는 대상 이벤트 완료 시 달성. 보상키당 1회.', quests=Q),
        ensure_ascii=False, indent=1))
    (EXT / 'npc_timeline.json').write_text(json.dumps(dict(note='NPC 진로 시간축(사용자 결정 G)', steps=NPC), ensure_ascii=False, indent=1))
    (EXT / 'real_moves.json').write_text(json.dumps(MOVES, ensure_ascii=False, indent=1))
    print('events', len(T), 'quests', len(Q))


if __name__ == '__main__':
    main()
