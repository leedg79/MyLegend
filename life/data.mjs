export const VERSION='0.1.0';
export const LAND=[[0,90],[50,20],[180,0],[270,25],[345,65],[425,77],[500,110],[780,205],[824,255],[795,320],[725,310],[510,235],[440,220],[380,235],[300,275],[230,335],[120,330],[55,265],[0,180]];
export const ROADS=[
{n:'Alameda Apodaca',p:[[55,65],[135,48],[225,53],[310,82],[375,103],[435,112]]},
{n:'Campo del Sur',p:[[36,149],[70,237],[125,290],[220,298],[292,248],[365,205],[440,185]]},
{n:'Calle Ancha',p:[[83,116],[155,116],[235,116],[325,116],[435,112]]},
{n:'Calle de la Rosa',p:[[73,193],[155,193],[235,193],[325,193],[440,185]]},
{n:'Centro',p:[[155,48],[155,290]]},{n:'Mercado',p:[[235,53],[235,288]]},{n:'San Juan de Dios',p:[[325,82],[325,230]]},
{n:'Avenida de Andalucía',p:[[435,112],[440,185],[510,170],[600,206],[690,238],[780,265]]},
{n:'Paseo Marítimo',p:[[440,185],[510,218],[600,255],[690,285],[780,295]]},
{n:'Victoria',p:[[600,206],[600,255]]},{n:'Estadio',p:[[690,238],[690,285],[780,295]]}];
export const PLACES=[
{id:'home',name:'도현의 집',es:'Casa de Hio',x:106,y:129,w:33,h:32,door:[122,116],c:'#e6b88c',private:true},
{id:'dojo',name:'태권도장',es:'Dojang',x:171,y:129,w:42,h:35,door:[192,116],c:'#d9a26e'},
{id:'school',name:'학교',es:'Instituto',x:253,y:129,w:51,h:47,door:[278,116],c:'#e5c7a0'},
{id:'cafe',name:'카페',es:'Cafetería',x:177,y:209,w:38,h:28,door:[196,193],c:'#e0a095',bg:'BG001_cafe.webp'},
{id:'market',name:'중앙시장',es:'Mercado Central',x:252,y:205,w:55,h:28,door:[278,193],c:'#edcd9c'},
{id:'ccHome',name:'루시아의 집',es:'Casa de Lucía',x:175,y:66,w:40,h:30,door:[195,116],c:'#eec9ae',private:true,owner:'cc'},
{id:'inesHome',name:'이네스의 집',es:'Casa de Inés',x:248,y:65,w:45,h:31,door:[270,116],c:'#c7d4c5',private:true,owner:'ines'},
{id:'davidHome',name:'다비드의 집',es:'Casa de David',x:345,y:128,w:44,h:38,door:[365,116],c:'#d6c5b1',private:true,owner:'david'},
{id:'park',name:'헤노베스 공원',es:'Parque Genovés',x:59,y:78,w:77,h:27,door:[95,116],c:'#8caa79',open:true,bg:'BG005_park.webp'},
{id:'beach',name:'라 칼레타 해변',es:'La Caleta',x:18,y:161,w:25,h:47,door:[50,187],c:'#f3dca7',open:true,bg:'BG006_beach.webp'},
{id:'cathedral',name:'카디스 대성당',es:'Catedral',x:335,y:209,w:36,h:22,door:[345,193],c:'#ead5b8',landmark:true},
{id:'plaza',name:'산 후안 데 디오스 광장',es:'Plaza San Juan de Dios',x:380,y:153,w:41,h:24,door:[402,185],c:'#e4d3b1',open:true},
{id:'gate',name:'푸에르타 데 티에라',es:'Puerta de Tierra',x:459,y:135,w:23,h:30,door:[465,176],c:'#c0ac8f',landmark:true},
{id:'training',name:'축구 훈련장',es:'Campo de entrenamiento',x:554,y:202,w:32,h:24,door:[570,194],c:'#78a575',open:true},
{id:'stadium',name:'라몬 데 카란사 경기장',es:'Estadio Ramón de Carranza',x:707,y:257,w:57,h:25,door:[730,252],c:'#e7c788',landmark:true,bg:'BG020_stadium_stands.webp'}];
export const BLOCKS=[
[70,129,22,20],[98,166,33,14],[170,161,43,19],[251,159,48,18],[339,159,45,15],
[90,209,45,32],[170,250,45,22],[252,241,24,15],[76,252,24,12],[238,29,36,13],
[345,85,27,10],[395,126,24,15],[520,184,20,20],[615,232,39,15],[655,252,25,17],[735,231,32,12]
].filter(b=>!PLACES.some(p=>!p.open&&b[0]<p.x+p.w&&b[0]+b[2]>p.x&&b[1]<p.y+p.h&&b[1]+b[3]>p.y));
export const NPCS=[
{id:'father',name:'아버지',es:'Padre',color:'#385569',hair:'#29282c',role:'태권도장 관장',start:65,week:['home','dojo','dojo','home']},
{id:'cc',name:'루시아 (CC)',es:'Lucía',color:'#c97c66',hair:'#71513a',role:'학생 · 패션 디자인',start:10,week:['ccHome','school','park','ccHome']},
{id:'ines',name:'이네스',es:'Inés',color:'#597e8e',hair:'#2d292c',role:'학생 · 교내 신문',start:10,week:['inesHome','school','cafe','inesHome']},
{id:'david',name:'다비드',es:'David',color:'#e2b84c',hair:'#584435',role:'프로 축구선수',start:15,week:['davidHome','training','training','davidHome']},
{id:'angelina',name:'안젤리나',es:'Angelina',color:'#9d7490',hair:'#45332b',role:'다비드의 가족',start:10,week:['davidHome','market','cafe','davidHome']}];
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
export const TOPICS={
father:['오늘 훈련은 어땠냐?','몸 상태를 확인하고 꾸준히 연습해라.'],
cc:['요즘 어떤 모습의 옷을 만들면 좋을지 생각하고 있어.','나중에 스케치도 보여 줄게.'],
ines:['요즘 신문에 넣을 주제를 찾고 있어.','다음에 이야기 더 들려줘.'],
david:['연습할 때 목표 하나를 정해 보는 건 어떠니?','꾸준함이 실력을 만든다.'],
angelina:['오늘은 장을 보고 돌아가는 길이야.','잘 지내고 있다니 다행이네.']};
export const BG='../dev/app/background_asset/';
