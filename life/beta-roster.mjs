// First-season guest cast. No new canonical biography or romance is established by the beta.
export const CORE_IDS=['player','father','cc','ines','david','angelina'];
export const BETA_NPCS=[
 {id:'ariana',name:'아리아나',es:'Ariana',role:'축구 선수 · 베타 방문',start:10,color:'#953a4c',hair:'#3d302e',sprite:1,source:'ST_ARIANA',birth:2006,kind:'guest',venues:['training','park']},
 {id:'valeria',name:'발레리아',es:'Valeria',role:'축구 선수 · 베타 방문',start:10,color:'#976e88',hair:'#563c34',sprite:2,source:'ST_VALERIA',kind:'guest',venues:['beach','cafe']},
 {id:'schoolgirl',name:'여학생',es:'Compañera',role:'학교 친구',start:10,color:'#687eac',hair:'#5d3d30',sprite:2,source:'ST_INES_FRIEND',kind:'school',venues:['school','park']},
 {id:'schoolboy',name:'남학생',es:'Compañero',role:'학교 친구',start:10,color:'#526d8c',hair:'#362c26',sprite:0,source:'ST_SCHOOL_BOY',kind:'school',venues:['school','plaza']},
 {id:'guillermo',name:'기예르모 감독',es:'Guillermo',role:'카디스 감독',start:15,color:'#455c68',hair:'#303030',sprite:3,source:null,kind:'staff',venues:['training','stadium']},
 {id:'coach',name:'구단 코치',es:'Entrenador',role:'구단 코치',start:15,color:'#285573',hair:'#3d302e',sprite:4,source:'ST_COACH',kind:'staff',venues:['training','stadium']}
];
export const ALL_IDS=[...CORE_IDS,...BETA_NPCS.map(n=>n.id)];
export const betaById=id=>BETA_NPCS.find(n=>n.id===id);
export const BETA_TOPICS={
 ariana:['공 다루는 연습은 할수록 재미있지 않아?','그래! 꾸준히 하자.'],
 valeria:['여기 바닷바람이 좋네요.','잠깐 쉬어 가기 좋겠어요.'],
 schoolgirl:['요즘 학교에서 지내는 건 어때?','학교에서 또 보자.'],
 schoolboy:['학교 끝나고 뭐 할 생각이야?','나는 조금 더 쉬다가 갈래.'],
 guillermo:['훈련할 때는 주어진 시간에 집중해라.','그래. 몸 상태도 확인해.'],
 coach:['훈련할 때 몸 상태는 잘 살펴야 해.','무리하지 말고 꾸준히 해.']
};
export const BETA_GREETINGS={ariana:'안녕! 잠깐 쉬는 중이야.',valeria:'안녕하세요. 반가워요.',schoolgirl:'안녕, 여기서 보네!',schoolboy:'어, 안녕!',guillermo:'그래, 무슨 일이냐?',coach:'반갑다. 무슨 일이니?'};
