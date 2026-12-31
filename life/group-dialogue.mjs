// Shared encounter graph. The engine supplies actual present, free participants.
// No private facts, invented relationship agreements or automatic player decisions.
const choices=[
 {text:'가볍게 함께 이야기한다',kind:'talk'},
 {text:'인사만 한다',kind:'bye'},
 {text:'다음 기회로 미룬다',kind:'bye'}
];
const sets={
 family:['david','cc','angelina'],
 school:['cc','ines','schoolgirl','schoolboy'],
 training:['david','coach','guillermo','ariana']
};
const third={family:'마침 잘 왔네.',school:'어, 너도 왔구나!',training:'그래, 다 모였구나.'};
const lines={
 family:['다들 여기 있었구나.','잠깐 이야기하고 갈래?','그래, 편하게 있다 가.','다음에 또 보자.'],
 school:['안녕! 여기서 같이 보네.','잠깐 이야기하고 갈래?','좋아. 각자 할 일도 있으니까 잠깐만 이야기하자.','응, 다음에 또 봐!'],
 training:['오늘도 훈련하러 왔구나.','잠깐 이야기할 시간은 있겠다.','그래. 몸 상태에 맞춰서 꾸준히 하자.','그래, 다음에 보자.']
};
export function groupCandidates(present,venue){
 const type=venue==='davidHome'?'family':venue==='school'?'school':venue==='training'||venue==='stadium'?'training':null;
 if(!type)return null;
 const ids=sets[type].filter(id=>present.includes(id)).slice(0,3);
 return ids.length>=2?{type,ids}:null;
}
export function beginGroup(s,group,venue,channel){
 if(!group||s.dialogueSession)return null;
 const {ids,type}=group,l=lines[type];if(!l||ids.length<2)return null;
 const d={schema:1,group:true,policy:true,groupType:type,npc:ids[0],participants:ids.slice(),venue,channel,origin:'player',title:'함께 이야기',started:s.minute,phase:'choice',delta:0,appointment:false,
 transcript:[{who:'system',text:'함께 만난 사람들과 어떻게 대화할까요?'}]};
 s.dialogueSession=d;return d;
}
export const groupChoices=d=>d?.group&&d.phase==='choice'?choices:[];
export const groupToken=d=>'group:'+d.phase+':'+d.transcript.length;
export function stepGroup(s,index,token,{available,commit,advance}){
 const d=s.dialogueSession,ch=groupChoices(d)[index];
 if(!ch||!Number.isInteger(index)||token!==undefined&&token!==groupToken(d))return null;
 const present=d.participants.filter(id=>available(id,d));
 if(present.length!==d.participants.length){
  if(present.length)d.transcript.push({who:'npc',speaker:present[0],text:'지금은 다 같이 이야기하기 어렵겠네요. 다음에 봐요.',expression:'neutral'});
  d.phase='end';d.reason='unavailable';return d;
 }
 if(ch.kind==='talk'&&!commit(d,present)){d.phase='end';d.reason='exhausted';return d;}
 const add=(who,text,speaker)=>d.transcript.push(who==='npc'?{who,text,speaker,expression:'neutral'}:{who,text});
 const respectful=d.groupType!=='school';
 add('me',respectful?'안녕하세요!':'다들 안녕!');
 const hellos={david:'그래, 도현아.',cc:'어, 도현아!',angelina:'어머, 잘 왔구나.',ines:'안녕!',schoolgirl:'반가워!',schoolboy:'어, 왔네!',coach:'그래, 반갑다.',guillermo:'그래, 왔냐?',ariana:'안녕!'};
 present.forEach(id=>add('npc',hellos[id],id));
 if(ch.kind==='talk'){
  if(d.groupType==='training'){
   add('me','잠깐 쉬는 시간인가요?');
   add('npc','그래, 잠깐은 괜찮다.',present[0]);
   add('npc','쉴 때는 좀 쉬어야 다시 집중할 수 있지.',present[1]);
   add('me','네, 알겠습니다.');
  }else if(d.groupType==='family'){
   add('me','잠깐 같이 이야기해도 될까요?');
   add('npc','그럼, 편히 있다 가렴.',present.includes('angelina')?'angelina':present[0]);
   add('npc','잠깐 얼굴 보고 가도 좋지!',present.includes('cc')?'cc':present[1]);
   add('me','네, 감사합니다.');
  }else{
   add('me','잠깐 이야기할 시간 있어?');
   add('npc','응, 잠깐은 괜찮아.',present[0]);
   add('npc','다 같이 보니까 반갑네!',present[1]);
   add('me','그러게, 얼굴 보니까 좋네.');
  }
 }
 add('me',respectful?'그럼 저는 먼저 가 볼게요.':'그럼 나중에 또 봐!');
 present.forEach(id=>add('npc',id==='angelina'?'그래, 조심해서 가렴.':id==='guillermo'||id==='coach'||id==='david'?'그래, 다음에 보자.':'응, 잘 가!',id));
 d.phase='end';d.reason=ch.kind==='talk'?'complete':'greeting';advance(s,ch.kind==='talk'?3:1);return d;
}
export function restoreGroup(s){
 const d=s.dialogueSession;
 const valid=d?.group===true&&d.schema===1&&sets[d.groupType]&&Array.isArray(d.participants)&&d.participants.length>=2&&d.participants.length<=3&&new Set(d.participants).size===d.participants.length&&d.participants.every(id=>sets[d.groupType].includes(id))&&d.npc===d.participants[0]&&groupCandidates(d.participants,d.venue)?.type===d.groupType&&['street','in-person'].includes(d.channel)&&Number.isFinite(d.started)&&d.started<=s.minute&&['choice','end'].includes(d.phase)&&Array.isArray(d.transcript)&&d.transcript.length>=1&&d.transcript.length<=16&&d.transcript.every(l=>typeof l.text==='string'&&(l.who==='me'||l.who==='system'&&d.policy===true||l.who==='npc'&&d.participants.includes(l.speaker)));
 if(!valid){delete s.dialogueSession;return null;}if(!Number.isInteger(d.displayed)||d.displayed<1||d.displayed>d.transcript.length)delete d.displayed;return d;
}
