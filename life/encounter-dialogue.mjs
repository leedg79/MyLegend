// Runtime encounter layer. Whole reviewed exchanges, not random sentence/ending substitution.
// General v15 S15/S16 semantics: context -> complete exchange -> closure; no invented shared history.
export const INTENTS={greet:'인사만 한다',light:'가볍게 안부를 나눈다',deep:'조금 더 깊게 이야기한다',story:'특별한 이야기를 듣는다'};
const adult=new Set(['angelina','david','guillermo','coach']);
const staff=new Set(['guillermo','coach']);
const names={cc:'루시아',ines:'이네스',ariana:'아리아나',valeria:'발레리아',schoolgirl:'학교 친구',schoolboy:'학교 친구',angelina:'앙헬리나',david:'다비드',guillermo:'기예르모',coach:'코치'};
export function register(id,relation,known){
 if(id==='father')return 'family';
 if(adult.has(id))return 'respect';
 if(id==='valeria')return 'formal';
 return known&&['friend','close_friend','family'].includes(relation)?'friend':'peer';
}
const me=text=>({who:'me',text}),npc=text=>({who:'npc',text});
const pairs=lines=>lines.map((t,i)=>i%2===0?me(t):npc(t));
const npairs=lines=>lines.map((t,i)=>i%2===0?npc(t):me(t));
const title=id=>id==='angelina'?'안녕하세요.':id==='david'?'안녕하세요, 다비드 선배님.':id==='guillermo'?'안녕하세요, 감독님.':id==='coach'?'안녕하세요, 코치님.':'안녕하세요.';
export function opening(id,c){
 const r=c.register,first=!c.known;
 if(c.origin==='npc'&&first&&id==='cc')return npairs(['안녕! 나는 루시아야.','안녕, 나는 도현이야.','반가워. 앞으로 보면 인사하자!','응, 반가워.']);
 if(c.origin==='npc'&&!first){
  if(r==='respect')return npairs(['어, 도현아.','안녕하세요.']);
  if(r==='family')return npairs(['도현아!','응, 아빠.']);
  return npairs([r==='formal'?'안녕하세요.':'어, 안녕!',r==='formal'?'안녕하세요.':'안녕!']);
 }
 if(c.channel==='phone')return pairs([r==='family'?'아빠, 나야.':r==='respect'||r==='formal'?'안녕하세요. 도현이에요.':'안녕, 나 도현이야.',r==='family'?'어, 무슨 일이냐?':r==='respect'?'그래, 도현아.':r==='formal'?'아, 도현 씨. 안녕하세요.':'어, 도현아!']);
 if(r==='family')return c.repeat?pairs(['아빠!','왜, 아까 봤는데 또 왔어?']):pairs(['아빠!', '어, 도현아.']);
 if(first){
  if(id==='angelina')return pairs(['안녕하세요. 저는 김도현이라고 해요.','어머, 반갑구나. 나는 앙헬리나야.','반갑습니다.','그래, 편하게 인사하렴.']);
  if(id==='david')return pairs(['안녕하세요. 저는 김도현입니다.','반갑다. 나는 다비드야.','잘 부탁드립니다.','그래, 반갑다.']);
  if(staff.has(id))return pairs([title(id)+' 저는 김도현입니다.',id==='guillermo'?'그래, 도현이구나. 기예르모 감독이다.':'반갑다. 구단에서 코치로 일하고 있어.','잘 부탁드립니다.','그래.']);
  if(r==='formal')return pairs(['안녕하세요. 저는 도현이라고 해요.','안녕하세요. 저는 발레리아예요.','반가워요.','저도 반가워요.']);
  const reply=id==='schoolgirl'||id==='schoolboy'?'반가워. 같은 학교에서 보면 인사하자.':'반가워! 나는 '+names[id]+'야.';
  return pairs(['안녕! 나는 도현이야.',reply,'반가워.', '응, 반가워.']);
 }
 if(c.repeat)return pairs([r==='respect'||r==='formal'?'아, 또 뵙네요.':'어, 또 보네!',r==='respect'?'그러게. 무슨 일 있니?':r==='formal'?'그러게요. 무슨 일이세요?':'그러게! 무슨 일 있어?']);
 if(c.meeting==='reunion')return pairs([r==='respect'||r==='formal'?'오랜만이에요. 그동안 잘 지내셨어요?':'오랜만이야! 잘 지냈어?',r==='respect'?'그래, 잘 지냈지. 얼굴 보니 반갑다.':r==='formal'?'네, 잘 지냈어요. 반갑네요.':'응, 잘 지냈지. 반갑다!']);
 if(c.meeting==='appointment')return pairs([r==='respect'||r==='formal'?'안녕하세요. 약속 시간에 맞춰 왔어요.':'안녕! 약속 시간에 맞춰 왔어.',r==='respect'?'그래, 잘 왔다.':r==='formal'?'네, 잘 오셨어요.':'응, 잘 왔어!']);
 if(c.meeting==='scheduled')return pairs([r==='respect'?title(id):r==='formal'?'안녕하세요.':'안녕!',r==='respect'?(staff.has(id)?'그래, 왔냐?':'그래, 도현아.') :r==='formal'?'안녕하세요.':'어, 안녕!']);
 return pairs([r==='respect'?'안녕하세요.':r==='formal'?'안녕하세요.':c.relation==='friend'||c.relation==='close_friend'?'어, 여기 있었네!':'안녕!',id==='angelina'?'어머, 도현아. 반갑구나.':r==='respect'?'그래, 도현아. 반갑다.':r==='formal'?'안녕하세요. 반가워요.':c.relation==='friend'||c.relation==='close_friend'?'어, 도현아!':'안녕!']);
}
export function closing(id,c,reason='complete'){
 const r=c.register,phone=c.channel==='phone',first=!c.known;
 if(c.repeat&&reason==='greeting')return pairs([r==='respect'?'아니요, 그냥 인사드리려고요.':r==='formal'?'아니요, 그냥 인사하려고요.':'아니, 그냥 인사하려고.',r==='respect'?'그래, 잘 가렴.':r==='formal'?'네, 다음에 봬요.':'응, 나중에 봐!']);
 if(r==='family')return pairs([phone?'나중에 다시 전화할게.':'아빠, 나 이만 갈게.',phone?'그래, 잘 지내고.':'그래, 조심해서 다녀.']);
 if(r==='respect')return pairs([phone?'그럼 다음에 다시 연락드릴게요.':first?'그럼 저는 이만 가 볼게요. 만나 뵙게 돼서 반가웠어요.':'그럼 저는 이만 가 볼게요.',id==='angelina'?'그래, 조심해서 가렴.':staff.has(id)?'그래. 다음에 보자.':'그래, 조심해서 가라.']);
 if(r==='formal')return pairs([phone?'그럼 다음에 연락할게요.':'그럼 먼저 가 볼게요. 반가웠어요.','네, 다음에 봬요.']);
 return pairs([phone?'그럼 나중에 또 얘기하자.':first?'그럼 먼저 갈게. 만나서 반가웠어.':'그럼 나중에 또 봐!',first?'응, 다음에 보자!':'응, 잘 가!']);
}
export const decline=(id,c)=>npc(c.register==='formal'?'미안해요. 지금은 길게 이야기하기 어려워요.':c.register==='respect'||c.register==='family'?'미안하다. 지금은 길게 이야기하기 어렵구나.':'미안, 지금은 길게 이야기하기 어려울 것 같아.');
// A source-derived routine is a complete role-specific exchange. No auto opinions, promises,
// past experiences, purchases, attendance, or personal moods are asserted by the player.
const scenes={
 father:[
 ['food','S15R2/father','아빠, 식사는 챙겼어?','그럼, 아빠가 밥은 잘 챙기지. 너도 거르지 마라.','응, 알았어.','축구든 태권도든 결국 잘 먹고 잘 쉬어야 오래 하는 거야.'],
 ['career','S15R2/father','아빠, 도장 일은 어때?','도장에서는 기본 동작을 제대로 가르치는 게 제일 중요하지.','그렇구나.','급하게 다음 동작으로 넘어가는 것보다 하나씩 익히는 게 낫다니까.']
 ],
 angelina:[
 ['food','S15R2/angelina','오늘은 좀 여유 있으세요?','응, 잠깐 한숨 돌리고 있었단다.','바쁘실 때도 식사는 꼭 챙기세요.','어머, 내 걱정도 해 주네. 그래, 너도 잘 챙겨 먹으렴.'],
 ['daily','S15R2/angelina','요즘 어떻게 지내세요?','날마다 할 일은 있지만 이렇게 잠깐 쉬는 것도 좋더라.','쉬는 시간도 필요하죠.','그러렴. 네 나이에는 뭐든 열심히 하고 싶겠지만 쉬엄쉬엄 해도 된단다.']
 ],
 david:[
 ['career','S15R2/david','선배님, 훈련할 때 기본기를 계속 반복하는 게 중요하겠죠?','그렇지. 익숙한 동작일수록 경기에서 실수가 적어져.','잘 기억해 둘게요.','그래. 중요한 건 매번 조금이라도 집중해서 하는 거다.'],
 ['sport','S15R2/david','경기할 때 주변을 보는 연습은 어떻게 하면 좋을까요?','공이 오기 전에 고개를 드는 습관부터 들여 봐.','공을 받기 전부터요?','그래. 공을 받은 뒤에 생각하면 그만큼 늦어지니까.']
 ],
 cc:[
 ['fashion','S15R2/cc','루시아, 요즘에도 디자인 공부해?','응! 옷은 생각할수록 이것저것 해 보고 싶어져.','어떤 부분이 제일 재미있어?','평범한 옷이라도 작은 차이로 분위기가 바뀌는 거! 그게 재미있어.'],
 ['daily','S15R2/cc','오늘은 시간 좀 있어?','응, 잠깐은 괜찮아.','그래, 잠깐 얼굴 보니까 좋네.','그러게! 꼭 뭔가 할 얘기가 있어야 만나는 건 아니잖아.']
 ],
 ines:[
 ['school','S15R2/ines','학교 신문은 어떤 이야기를 다루고 싶어?','사람들이 그냥 지나치는 이야기를 좀 살펴보고 싶어.','어떤 이야기인지 궁금하다.','아직 정한 건 아니야. 천천히 생각해 보려고.'],
 ['hobby','S15R2/ines','쉬는 시간에는 뭘 하는 편이야?','가끔 글을 읽거나 조용히 있는 것도 좋아해.','그렇구나.','사람들하고 이야기하는 것도 좋지만 혼자 생각할 시간도 필요하더라.']
 ],
 ariana:[
 ['sport','S15R2/ariana','공 다루는 연습 좋아해?','그럼! 공이 생각한 대로 움직일 때 제일 재미있어.','어떤 연습을 많이 하고 싶어?','새로운 움직임을 하나씩 시도해 보는 거!'],
 ['daily','S15R2/ariana','잠깐 쉬고 있어?','응! 잠깐 쉬었다가 움직여야지.','그래, 쉬는 것도 중요하지.','맞아! 그래야 다시 신나게 할 수 있잖아.']
 ],
 valeria:[
 ['daily','S15R2/valeria','오늘 하루는 좀 어떠세요?','잠깐 여유가 생겼어요.','그렇군요. 천천히 쉬세요.','네, 고마워요.'],
 ['daily','S15R2/valeria','잠깐 이야기해도 괜찮을까요?','네, 잠깐은 괜찮아요.','감사해요. 이렇게 인사할 기회가 있어서 좋네요.','저도 반가워요.']
 ],
 schoolgirl:[
 ['school','S15R2/schoolgirl','학교에서 가장 재미있는 시간이 언제야?','아무래도 쉬는 시간이지. 친구들하고 이야기할 수 있으니까.','하하, 쉬는 시간도 중요하지.','그러게. 수업 사이에 쉬어야 집중이 되잖아.'],
 ['daily','S15R2/schoolgirl','잠깐 시간 있어?','응, 잠깐은 괜찮아.','앞으로 학교에서 보면 인사하자.','좋아, 그러자!']
 ],
 schoolboy:[
 ['sport','S15R2/schoolboy','축구 같은 운동은 쉬는 시간에 하는 게 재미있지?','가볍게 공 차는 건 재미있지. 너무 진지하게 하면 힘들잖아.','하하, 그럴 수도 있지.','응, 가끔은 그냥 노는 것도 좋아.'],
 ['school','S15R2/schoolboy','학교 끝나면 보통 뭐 하려고 해?','아직 딱히 정한 건 없어.','그렇구나. 그때 정해도 되지.','응, 시간 봐서 생각해 보려고.']
 ],
 guillermo:[
 ['career','S15R2/guillermo','감독님, 연습할 때 어떤 점을 가장 신경 써야 할까요?','동작 하나를 해도 목적을 알고 해라. 무작정 뛰는 건 훈련이 아니야.','네, 의식하면서 하겠습니다.','좋다. 모르는 건 그때그때 물어봐.'],
 ['sport','S15R2/guillermo','감독님, 경기 볼 때 어떤 점을 눈여겨보면 좋을까요?','공만 쳐다보지 마. 공 없는 선수들이 어디로 움직이는지 봐.','네, 주변 움직임도 보겠습니다.','그래, 그게 경기를 읽는 시작이다.']
 ],
 coach:[
 ['career','S15R2/coach','코치님, 기본 연습은 어떻게 하면 좋을까요?','한 번에 많이 하려 하지 말고 동작을 정확하게 해 봐.','네, 정확하게 해 보겠습니다.','그래. 정확해지면 그다음에 속도를 높이는 거야.'],
 ['daily','S15R2/coach','코치님, 훈련 사이에 쉬는 시간도 중요한가요?','그렇지. 쉬는 시간은 몸을 회복시키는 시간이야.','네, 기억하겠습니다.','좋아. 무리해서 계속하는 게 꼭 좋은 건 아니란다.']
 ]
};
export function routineCandidates(id,c){
 if(['불쾌함','속상함','긴장함'].includes(c.mood)){
  const r=c.register,polite=r==='respect'||r==='formal',adultRole=r==='respect'||r==='family';
  const question=polite?'오늘은 좀 어떠세요?':r==='family'?'아빠, 오늘 좀 어때?':'오늘은 좀 어때?';
  const answer=c.mood==='속상함'?(adultRole?'오늘은 좀 마음이 복잡하구나.':r==='formal'?'오늘은 마음이 좀 복잡해요.':'오늘은 좀 마음이 복잡해.'):c.mood==='긴장함'?(adultRole?'오늘은 생각할 일이 좀 있구나.':r==='formal'?'오늘은 조금 정신이 없어요.':'오늘은 조금 정신이 없어.'):(adultRole?'지금은 조금 조용히 있고 싶구나.':r==='formal'?'지금은 조금 조용히 있고 싶어요.':'지금은 조금 조용히 있고 싶어.');
  const response=polite?'네, 지금은 이야기 안 하셔도 괜찮아요.':'응, 지금은 얘기 안 해도 괜찮아.';
  const thanks=adultRole?'그래, 이해해 줘서 고맙다.':r==='formal'?'네, 이해해 줘서 고마워요.':'응, 이해해 줘서 고마워.';
  return [{id:'S08/'+id+'/'+c.mood,group:'B',topic:'concern',pack:'interest',urgency:50,lines:[question,answer,response,thanks]}];
 }

 const first={cc:['fashion','S15R2/cc-first','평소에 뭘 좋아해?','나는 옷을 디자인하는 데 관심 있어.','그렇구나.','응, 재미있어!'],ines:['school','S15R2/ines-first','학교에서 어떤 활동을 좋아해?','나는 글을 쓰는 데 관심 있어.','그렇구나.','응.']};
 const base=(!c.known&&first[id]?[first[id]]:(scenes[id]||[])).filter(row=>!(row[0]==='career'||row[0]==='sport')||!staff.has(id)||['training','stadium'].includes(c.venue)).map(row=>({id:row[1]+':'+row[0],group:row[0]==='career'?'A':row[0]==='school'?'B':'E',topic:row[0],pack:'interest',lines:row.slice(2)}));
 if(c.venue==='cafe'&&c.known){
  const r=c.register,lines=r==='respect'?['잠깐 쉬러 오셨어요?','응, 이렇게 잠깐 쉬기 좋은 곳이지.','그렇죠. 편히 쉬다 가세요.','그래, 고맙다.']:r==='formal'?['잠깐 쉬러 오셨어요?','네, 잠깐 쉬기에 좋네요.','그렇군요. 편히 쉬세요.','고마워요.']:r==='family'?['아빠, 잠깐 쉬고 있어?','응, 좀 쉬었다 가려고.','그래, 천천히 쉬다 가.','그래, 너도 무리하지 말고.']:['잠깐 쉬고 있어?','응, 여기서 잠깐 쉬려고.','그럼 편하게 쉬다 가.','응, 고마워.'];
  base.unshift({id:'C15/S15-cafe:'+r,group:'E',topic:'daily',pack:'interest',urgency:15,lines});
 }
 if(c.meeting==='reunion')base.unshift({id:'S16R1/reunion:'+c.register,group:'C',topic:'meeting',pack:'interest',urgency:30,lines:c.register==='respect'?['그동안 잘 지내시는지 궁금했어요.','그래, 이렇게 얼굴 보니 반갑다.','네, 이렇게 마주쳐서 좋네요.','그래, 다음에 또 인사하렴.']:c.register==='formal'?['그동안 통 못 뵌 것 같아요.','그러게요. 이렇게 마주치니 반갑네요.','네, 얼굴 뵙게 돼서 좋네요.','저도 그래요.']:['그동안 어떻게 지내는지 궁금했어.','그러게, 이렇게 만나니까 좋네.','응, 잠깐이라도 만나서 좋다.','나도 반가워!']});
 if(c.known&&['friend','close_friend'].includes(c.relation)&&['cc','ines','ariana','schoolgirl','schoolboy'].includes(id)){
  const line=id==='cc'?['바쁠 땐 가끔 잠깐 이야기하는 것도 좋지?','응! 꼭 대단한 이야기가 없어도 괜찮잖아.','그래, 편하게 이야기할 수 있으니까 좋네.','그러게. 그냥 이렇게 지내는 것도 좋은 것 같아.','하하, 오늘도 반가웠어.','나도!']:['시간 있을 때 잠깐 이야기하면 괜찮은 것 같아.','응. 편하게 얘기할 사람이 있다는 게 좋지.','그래, 꼭 무슨 일이 있어야 만나는 건 아니니까.','맞아. 그렇게 편하게 보면 좋겠다.','오늘도 마주쳐서 반가웠어.','나도 그래.'];
  base.unshift({id:'S15R3/friend:'+id,group:'C',topic:'relationship',pack:'interest',urgency:10,lines:line});
 }
 return base.map(x=>({...x,desire:(x.topic==='career'||x.topic==='sport')?((c.initiative??50)/5):((c.empathy??50)/5),importance:x.group==='C'&&c.relation==='close_friend'?15:0}));
}
export function routineExchange(scene,c){
 const lines=scene.lines;
 // Brief acquaintance: do not force a second conversational beat.
 return pairs(c.known?lines:lines.slice(0,2));
}
export function routineFallback(id,c){
 const r=c.register;
 if(r==='respect')return pairs(['잠깐 인사드리고 싶었어요.','그래, 인사해 줘서 고맙다.']);
 if(r==='formal')return pairs(['잠깐 인사하고 싶었어요.','네, 반가워요.']);
 return pairs(['잠깐 얼굴 보고 가려고.','응, 반가워!']);
}

const recalls={
 'S15R2/angelina:daily':['지난번에 쉬는 시간도 필요하다는 이야기를 했었지?','네, 기억하고 있어요.','바쁘더라도 잠깐씩 쉬어 가면 좋겠구나.','네, 알겠어요.'],
 'S15R2/angelina:food':['지난번에 내가 밥 잘 챙겨 먹으라고 했었지?','네, 기억하고 있어요.','바쁠 때일수록 잘 먹어야 한단다.','네, 알겠어요.'],
 'S15R2/father:food':['지난번에 밥 거르지 말라고 했지?','응, 기억해.','운동할 때는 잘 먹는 것도 연습의 일부야.','응, 알았어.'],
 'S15R2/cc:fashion':['저번에 옷의 작은 차이가 분위기를 바꾼다고 이야기했잖아.','응, 기억나.','같은 옷도 색이나 단추 하나만 달라져도 느낌이 다르더라.','아, 그런 부분을 생각하는구나.'],
 'S15R2/david:career':['지난번에 기본기를 반복하는 이야기를 했었지?','네, 기억하고 있어요.','반복할 때는 그냥 횟수만 세지 말고 동작이 달라지는지 봐.','네, 잘 기억하겠습니다.']
};
export function recallExchange(prior){const lines=recalls[prior];return lines?npairs(lines):null;}
