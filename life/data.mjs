import {BETA_NPCS,BETA_TOPICS} from './beta-roster.mjs?v=30';
export const VERSION='0.5.2';
export {LAND, ROADS, PLACES, BLOCKS} from './city.mjs?v=30';
export const NPCS=[
{id:'father',name:'아버지',es:'Padre',color:'#385569',hair:'#29282c',role:'태권도장 관장',start:65,week:['home','dojo','dojo','home']},
{id:'cc',name:'루시아 (CC)',es:'Lucía',color:'#c97c66',hair:'#71513a',role:'학생 · 패션 디자인',start:10,week:['davidHome','school','park','davidHome']},
{id:'ines',name:'이네스',es:'Inés',color:'#597e8e',hair:'#2d292c',role:'학생 · 교내 신문',start:10,week:['inesHome','school','cafe','inesHome']},
{id:'david',name:'다비드',es:'David',color:'#e2b84c',hair:'#584435',role:'프로 축구선수',start:15,week:['davidHome','training','training','davidHome']},
{id:'angelina',name:'앙헬리나',es:'Angelina',color:'#9d7490',hair:'#45332b',role:'다비드의 가족',start:10,week:['davidHome','market','cafe','davidHome']},...BETA_NPCS];
const opt=(text,reply,delta=0,memory=null)=>({text,reply,delta,memory});
// Prototype adaptations; chapter IDs are source-range references, not verbatim episode transcriptions.
export const EVENTS=[
{id:'father-start',chapter:'GIO00',npc:'father',place:'home',day:0,title:'새로운 아침',line:'도현아, 오늘부터 네가 할 일을 스스로 정해 봐라. 축구도 중요하지만 생활도 잊지 말고.',choices:[opt('축구부터 할게요.','그래. 네 목표를 꾸준히 지켜라.',4,'football-goal'),opt('도장부터 도울게요.','고맙다. 같이 준비하자.',6,'help-father')]},
{id:'father-dojo',chapter:'GIO01',npc:'father',place:'dojo',requires:['father-start'],title:'도장의 일상',line:'기본 자세는 축구에서도 중요하다. 몸을 다루는 법을 익혀야 해.',choices:[opt('자세를 배울게요.','좋다. 천천히 반복해 보자.',5,'balance-training'),opt('오늘은 가볍게 할게요.','무리하지 않는 것도 중요하지.',1)]},
{id:'cc-meet',chapter:'GIO02–04',npc:'cc',place:'school',title:'새로운 친구',line:'안녕! 같은 학교지? 나는 루시아야. CC라고 불러도 돼.',choices:[opt('반가워, CC.','좋아! 앞으로 자주 보자.',8,'cc-nickname'),opt('나는 도현이야.','기억할게, 도현!',4,'cc-nickname')]},
{id:'ines-meet',chapter:'GIO05–07',npc:'ines',place:'school',title:'교내 신문',line:'혹시 축구 하는 도현이 맞아? 학교 신문을 만들고 있는데… 나중에 이야기를 들어도 될까?',choices:[opt('언제든 물어봐.','고마워. 준비해서 다시 올게.',7,'ines-interview'),opt('조금 생각해 볼게.','괜찮아. 부담 갖지 마.',2)]},
{id:'david-meet',chapter:'GIO08–10',npc:'david',place:'training',title:'훈련장에서',line:'축구를 하고 있구나. 공을 다루는 것만큼 주변을 보는 습관도 중요해.',choices:[opt('한 수 가르쳐 주세요.','좋아. 기본부터 확인하자.',8,'david-mentor'),opt('혼자 연습해 볼게요.','그래, 목표를 정하고 해 봐.',2)]},
{id:'cc-dream',chapter:'GIO11–13a',npc:'cc',place:'park',requires:['cc-meet'],day:1,title:'서로의 꿈',line:'나는 언젠가 옷을 디자인하고 싶어. 너는 어떤 선수가 되고 싶어?',choices:[opt('세계에서 뛰고 싶어.','멋져. 우리 각자 꿈을 잊지 말자!',7,'cc-design'),opt('아직 고민 중이야.','천천히 찾아도 돼.',4,'cc-design')]},
{id:'ines-study',chapter:'GIO14–15',npc:'ines',place:'cafe',requires:['ines-meet'],day:1,title:'카페의 노트',line:'수학 노트를 정리하고 있어. 축구 훈련하고 공부를 같이 하려면 힘들지?',choices:[opt('같이 공부할까?','좋아. 내가 아는 건 설명해 줄게.',8,'ines-study'),opt('오늘은 이야기만 하자.','그래. 잠깐 쉬는 것도 좋겠다.',3)]},
{id:'angelina-meet',chapter:'GIO16–17',npc:'angelina',place:'market',title:'시장에서의 인사',line:'안녕, 처음 보는 얼굴이네. 카디스 생활에는 좀 익숙해졌니?',choices:[opt('네, 조금씩요.','다행이다. 어려운 일이 있으면 말해.',6,'angelina-met'),opt('아직 낯설어요.','시간이 지나면 익숙해질 거야.',4,'angelina-met')]},
{id:'david-training',chapter:'GIO18',npc:'david',place:'training',requires:['david-meet'],day:2,title:'다시 훈련',line:'지난번 이야기 기억하니? 오늘은 고개를 들고 다음 동작을 생각해 보자.',choices:[opt('배운 걸 써 볼게요.','좋다. 계속 연습하자.',7,'training-progress'),opt('다시 설명해 주세요.','당연하지. 차근차근 해 보자.',4)]},
{id:'father-next',chapter:'GIO19',npc:'father',place:'home',requires:['father-start'],day:3,title:'앞으로의 길',line:'요즘 생활은 어떠냐? 네가 만나는 사람들과 좋은 관계를 만들어 가면 좋겠다.',choices:[opt('제 선택을 믿어 주세요.','그래. 언제든 집으로 돌아오너라.',6,'father-trust'),opt('조금 더 생각해 볼게요.','네 속도로 가면 된다.',3)]}];
export const TOPICS={...BETA_TOPICS,
father:['오늘 훈련은 어땠냐?','몸 상태를 확인하고 꾸준히 연습해라.'],
cc:['요즘 어떤 모습의 옷을 만들면 좋을지 생각하고 있어.','나중에 스케치도 보여 줄게.'],
ines:['요즘 신문에 넣을 주제를 찾고 있어.','다음에 이야기 더 들려줘.'],
david:['연습할 때 목표 하나를 정해 보는 건 어떠니?','꾸준함이 실력을 만든다.'],
angelina:['오늘은 장을 보고 돌아가는 길이야.','잘 지내고 있다니 다행이네.']};
export const BG='assets/backgrounds/';

