// Visual presentation only. Does not change any psychological coordinate or relationship.
export const EXPRESSIONS=['neutral','angry','sad','disappointed','surprised','shy','smile','worried'];
const betaCells={neutral:0,angry:1,sad:2,disappointed:1,surprised:4,shy:0,smile:5,worried:3};
export const FACE_ATLASES={
 ariana:{phase:['beta'],cells:betaCells},valeria:{phase:['beta'],cells:betaCells},
 schoolgirl:{phase:['beta'],cells:betaCells},schoolboy:{phase:['beta'],cells:betaCells},
 guillermo:{phase:['beta'],cells:betaCells},coach:{phase:['beta'],cells:betaCells},
 cc:{phase:['school'],cells:{neutral:0,angry:1,sad:2,disappointed:3,surprised:4,shy:5,smile:0,worried:3}},
 ines:{phase:['school'],cells:{neutral:0,angry:1,sad:2,disappointed:2,surprised:4,shy:5,smile:0,worried:2}},
 father:{cells:{neutral:0,angry:1,sad:2,disappointed:3,surprised:4,shy:0,smile:5,worried:2}},
 david:{phase:['active','rehab'],cells:{neutral:0,angry:1,sad:2,disappointed:3,surprised:4,shy:0,smile:5,worried:2}},
 angelina:{cells:{neutral:0,angry:1,sad:2,disappointed:2,surprised:4,shy:0,smile:5,worried:3}}
};
export const moodExpression=m=>({'불쾌함':'angry','긴장함':'worried','속상함':'sad','기분 좋음':'smile'}[m]||'neutral');
export function reactionExpression(plan,fallback='neutral'){
 if(!plan)return EXPRESSIONS.includes(fallback)?fallback:'neutral';
 if(plan.pattern==='confront'||plan.emotions?.anger?.intensity>=50)return 'angry';
 if(plan.emotions?.sorrow?.intensity>=45)return 'sad';
 if(['withdraw','explain_boundary'].includes(plan.pattern))return 'disappointed';
 if(plan.pattern==='clarify')return 'surprised';
 if(plan.pattern==='celebrate')return 'smile';
 if(plan.expression?.tone==='shy')return 'shy';
 return EXPRESSIONS.includes(fallback)?fallback:'neutral';
}
export function faceRect(id,phase,expression='neutral'){
 const a=FACE_ATLASES[id];if(!a||(a.phase&&!a.phase.includes(phase)))return null;
 const cell=a.cells[expression]??0;
 return {file:'assets/faces/'+id+'.webp',rect:[cell%3*400,Math.floor(cell/3)*550,400,550]};
}
export function displayedExpression(transcript,count){
 for(let i=Math.min(count,transcript.length)-1;i>=0;i--)if(transcript[i].who==='npc')return EXPRESSIONS.includes(transcript[i].expression)?transcript[i].expression:'neutral';
 return 'neutral';
}

