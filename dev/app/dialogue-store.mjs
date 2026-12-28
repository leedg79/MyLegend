// Normalized dialogue pack, schema 1. Install via streaming JSONL, not raw authoring ZIPs.
// Uses a separate local dialoguePacks store. Only the active index and one body enter the worker.
const PREFIX = 'dialogue-v1/';
const ACTIVE = PREFIX + 'active';
const ID = /^[A-Za-z0-9_.-]{1,100}$/;
const categories = new Set(['daily','interest','job','values','emotions','romance','greeting','work','flow']);
const channels = new Set(['call','meeting','sms']);
const attitudes = new Set(['neutral','empathy','respect','listen','honesty','responsibility','rude','boundary','decline']);
const validLine = (x,deep=false) => x && typeof x.polite === 'string' && x.polite.length>0 && x.polite.length<=700 && (!x.casual || typeof x.casual==='string' && x.casual.length<=700) && (!x.sms || !deep && validLine(x.sms,true));
const validateMeta = m => m && typeof m.id==='string' && ID.test(m.id) && categories.has(m.category) && Array.isArray(m.channels) && m.channels.length && m.channels.every(x=>channels.has(x)) && !m.draft && typeof m.topic==='string' && m.topic.length<=150 && ['status','groups','jobs','tags'].every(k=>m[k]===undefined || Array.isArray(m[k]) && m[k].length<=64 && m[k].every(x=>typeof x==='string' && x.length<=100)) && ['age','npc_age','trust','respect','intimacy'].every(k=>m['min_'+k]===undefined || Number.isFinite(m['min_'+k]) && m['min_'+k]>=0 && m['min_'+k]<=100) && (m.category!=='job' || m.groups?.length || m.jobs?.length);
const DEEP=new Set(['values','emotions','romance']);
const DEEP_MEET=new Set(['dinner','date','family','travel']);
const FLOW_KINDS=new Set(['group','bank']);
const OUTCOMES=['same','mixed','different','light','neutral','cool','early'];
const flowGroupId=x=>typeof x==='string'&&/^[A-Z][0-9]{2}$/.test(x);
const validPair=x=>x&&typeof x.id==='string'&&ID.test(x.id)&&validLine(x.npc)&&validLine(x.player);
const validScene=(v,min,max)=>v&&typeof v.id==='string'&&ID.test(v.id)&&Array.isArray(v.turns)&&v.turns.length>=min&&v.turns.length<=max&&v.turns.every((t,i)=>['npc','me'].includes(t.who)&&validLine(t.text)&&(i===0||t.who!==v.turns[i-1].who));
const validScenes=(rows,min,max,size)=>Array.isArray(rows)&&rows.length>=size&&rows.length<=24&&new Set(rows.map(v=>v?.id)).size===rows.length&&rows.every(v=>validScene(v,min,max));
const validBuckets=(obj,keys,min,max,size)=>obj&&keys.every(k=>validScenes(obj[k],min,max,size));
function validateConversation(x,kind){
  if(x===undefined)return;
  if(!x||x.revision!==2)throw new Error('잡담 대화 버전 오류');
  if(kind==='group'){
    if(!validScenes(x.scenes,4,6,3)||!x.scenes.some(v=>v.style==='anecdote')||!Array.isArray(x.after)||x.after.length<2||x.after.length>8||!x.after.every(t=>validLine(t)))throw new Error('주제별 잡담 데이터 오류');
  }else if(!validBuckets(x.warmups,['call','meeting'],3,5,3)||!validBuckets(x.replies,['same','different','any'],2,4,3)||
      !validBuckets(x.transitions,['same','different','any'],1,2,3)||!validLine(x.boundary?.label)||!validLine(x.boundary?.reaction)||!validLine(x.rude?.label)||!validLine(x.rude?.reaction)||!validLine(x.disagreement?.npc)){
    throw new Error('잡담 공용 대화 데이터 오류');
  }
}
function validateFlow(r,version){
  const m=r.meta, x=r.payload;
  if(r.version!==version||!validateMeta(m)||!FLOW_KINDS.has(m.flow_kind)||!x||typeof x!=='object')throw new Error('대화 흐름 규격 오류');
  validateConversation(x.conversation,m.flow_kind);
  if(m.flow_kind==='group'){
    if(!flowGroupId(x.id)||m.id!=='FLOW_'+x.id||!categories.has(x.category)||['flow','work','greeting'].includes(x.category)||!Array.isArray(x.topics)||!x.topics.length||x.topics.length>32||
      !x.topics.every(t=>ID.test(t.id)&&typeof t.topic==='string'&&validLine(t.npc)&&Array.isArray(t.record_ids)&&t.record_ids.length>0&&t.record_ids.length<=150&&t.record_ids.every(i=>typeof i==='string'&&ID.test(i)))||
      new Set(x.topics.map(t=>t.topic)).size!==x.topics.length||!Array.isArray(x.related_topic_edges)||!x.related_topic_edges.every(e=>Array.isArray(e)&&e.length===2&&e[0]!==e[1]&&e.every(v=>x.topics.some(t=>t.topic===v)))||
      !Array.isArray(x.opening_heads)||!x.opening_heads.length||!x.opening_heads.every(h=>validLine(h.npc))||!validLine(x.general_transition?.npc))throw new Error('대화 주제군 오류');
  }else{
    if(m.id!=='FLOW_BANK'||!Array.isArray(x.player_cues)||!x.player_cues.length||!x.player_cues.every(v=>ID.test(v.id)&&validLine(v.player))||
      !Array.isArray(x.closing_bank)||!x.closing_bank.every(v=>validPair(v)&&OUTCOMES.includes(v.outcome))||!OUTCOMES.every(o=>x.closing_bank.some(v=>v.outcome===o))||
      !Array.isArray(x.fallback_farewells)||!x.fallback_farewells.every(v=>validPair(v)&&['call','meeting'].includes(v.channel))||
      !Array.isArray(x.optional_followup_prompts)||!x.optional_followup_prompts.every(v=>ID.test(v.id)&&validLine(v.npc)&&['same','different','any'].includes(v.stance_match))||
      !Array.isArray(x.transition_bank)||!x.transition_bank.every(validPair)||!Array.isArray(x.conditional_heads)||!x.conditional_heads.every(validPair))throw new Error('대화 흐름 공용 대사 오류');
  }
}
export function validateRecord(r, version) {
  if(r?.meta?.category==='flow'){validateFlow(r,version);return;}
  if (r?.meta?.category==='work') {
    if(r.version!==version||!validateMeta(r.meta)||!Array.isArray(r.source_text)||r.source_text.length>100||!r.source_text.every(t=>typeof t==='string'&&t.length<=3000))throw new Error('업무 대본 오류');
    return;
  }
  if (!r || r.version!==version || !validateMeta(r.meta) || !validLine(r.opening) || !Array.isArray(r.choices) || r.choices.length<2 || r.choices.length>4 || new Set(r.choices.map(x=>x.id)).size!==r.choices.length || !r.choices.every(x=>typeof x.id==='string' && ID.test(x.id) && validLine(x.text) && validLine(x.reaction) && attitudes.has(x.attitude||'neutral'))) throw new Error('대화 데이터 규격 오류: '+(r?.meta?.id||'?'));
  if(r.followup && (!validLine(r.followup.question)||!Array.isArray(r.followup.choices)||r.followup.choices.length<2||r.followup.choices.length>4||new Set(r.followup.choices.map(x=>x.id)).size!==r.followup.choices.length||!r.followup.choices.every(x=>ID.test(x.id)&&validLine(x.text)&&validLine(x.reaction)&&attitudes.has(x.attitude))))throw new Error('후속 대화 오류');
  if(r.stances && (!Array.isArray(r.stances)||r.stances.length!==3||!r.stances.every(x=>ID.test(x.id)&&validLine(x.text))))throw new Error('NPC 관점 오류');
  if(r.disclosure&&!validLine(r.disclosure))throw new Error('NPC 대사 오류');
}
const digest = async text => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(text))),x=>x.toString(16).padStart(2,'0')).join('');
export async function installDialogueFile(file, tx) {
  if (!file || file.size>64*1024*1024) throw new Error('대화팩은 최대 64MB입니다.');
  const gen=crypto.randomUUID(), base=PREFIX+gen+'/';
  let header=null,index=[],ids=new Set(),batch=[],remaining='',count=0,flowGroups=new Map(),flowBank=null;
  const flush=async()=>{ if(!batch.length)return; const rows=batch; batch=[]; await tx('dialoguePacks','readwrite',s=>{for(const [key,text] of rows)s.put(text,key);}); };
  const remove=async generation=>{if(!generation)return; const keys=await tx('dialoguePacks','readonly',s=>s.getAllKeys()); const prefix=PREFIX+generation+'/'; await tx('dialoguePacks','readwrite',s=>{for(const k of keys)if(typeof k==='string'&&k.startsWith(prefix))s.delete(k);});};
  const accept=async raw=>{
    if(!raw.trim())return;
    if(raw.length>65536)throw new Error('대화 레코드 크기 오류');
    const r=JSON.parse(raw);
    if(!header){if(r.schema_version!==1 || typeof r.pack_id!=='string' || !ID.test(r.pack_id) || typeof r.version!=='string' || !ID.test(r.version) || !Number.isInteger(r.record_count) || r.record_count<1 || r.record_count>10000)throw new Error('대화팩 헤더 오류');if(r.conversation_revision!==undefined&&(r.conversation_revision!==2||r.flow_schema!==1))throw new Error('잡담 대화팩 버전 오류');header=r;return;}
    validateRecord(r,header.version);
    if(r.meta.category==='flow'){
      if(header.flow_schema!==1)throw new Error('대화 흐름 버전 오류');
      if(r.meta.flow_kind==='group')flowGroups.set(r.payload.id,r.payload);
      else flowBank=r.payload;
    }
    if(ids.has(r.meta.id)||++count>header.record_count)throw new Error('중복 대화 ID 또는 개수 오류');ids.add(r.meta.id);
    const checksum=await digest(raw);index.push({...r.meta,checksum});batch.push([base+r.meta.id,raw]);if(batch.length>=50) await flush();
  };
  try{
    const reader=file.stream().getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
    try{for(;;){const {done,value}=await reader.read(); if(done)break; remaining+=decoder.decode(value,{stream:true}); const lines=remaining.split('\n');remaining=lines.pop();for(const raw of lines)await accept(raw.trim());if(remaining.length>65536)throw new Error('대화 레코드 크기 오류');}remaining+=decoder.decode();await accept(remaining.trim());}finally{await reader.cancel().catch(()=>{});}
    if(!header||count!==header.record_count)throw new Error('대화 개수 불일치');
    const bodyIndex=index.filter(m=>m.category!=='flow'), byId=new Map(bodyIndex.map(m=>[m.id,m]));
    if(header.flow_schema===1){
      const mapped=new Set();
      if(header.conversation_revision===2&&(!flowBank?.conversation||[...flowGroups.values()].some(g=>g.conversation?.revision!==2)))throw new Error('잡담 대사 누락');
      if(header.conversation_revision!==2&&(flowBank?.conversation||[...flowGroups.values()].some(g=>g.conversation)))throw new Error('잡담 대화팩 헤더 오류');
      if(!flowBank||!flowGroups.size||header.dialogue_count!==bodyIndex.length)throw new Error('대화 흐름 누락');
      for(const g of flowGroups.values())for(const t of g.topics)for(const id of t.record_ids){
        const m=byId.get(id);
        if(mapped.has(id)||!m||m.category!==g.category||m.topic!==t.topic||m.flow_group!==g.id)throw new Error('대화 주제 ID 불일치: '+id);
        mapped.add(id);
      }
      if(bodyIndex.some(m=>!['greeting','work'].includes(m.category)&&!mapped.has(m.id)))throw new Error('연결 주제 누락');
    }else if(flowBank||flowGroups.size)throw new Error('대화 흐름 버전 오류');
    await flush();
    const previous=await tx('dialoguePacks','readonly',s=>s.get(ACTIVE));
    // Only publish after every record has been validated and committed.
    await tx('dialoguePacks','readwrite',s=>s.put({gen,pack_id:header.pack_id,version:header.version,index,record_count:count,dialogue_count:bodyIndex.length,flow_schema:header.flow_schema||0,conversation_revision:header.conversation_revision||0,schema_version:1},ACTIVE));
    // Cleanup is best effort. Do not delete the newly active pack on cleanup failure.
    await remove(previous?.gen).catch(()=>{});
    return {count:bodyIndex.length,version:header.version};
  }catch(e){await remove(gen).catch(()=>{});throw e;}
}
function eligible(m,c){
  if(c.policy==='work'&&m.category!=='job')return false;
  if(c.policy==='social'&&m.category==='job')return false;
  return !['work','greeting','flow'].includes(m.category) && (!DEEP.has(m.category)||c.channel==='sms'||(c.channel==='meeting'&&DEEP_MEET.has(c.meeting_topic))) && (!m.requires?.length||m.requires.every(k=>c.flags?.includes(k))) && m.channels.includes(c.channel) && (!c.story||m.story_safe===true) && (!(m.category==='romance'||m.romantic)||c.romantic) && (!m.status?.length||m.status.includes(c.status)) && (!m.groups?.length||m.groups.includes(c.group)) && (!m.jobs?.length||m.jobs.includes(c.job)) && ['intimacy','trust','respect','age','npc_age'].every(k=>(c[k]||0)>=(m['min_'+k]||0));
}
export function clearDialogueCache(){}
function seedOf(value){
  let seed=0;for(const c of value)seed=(Math.imul(seed,31)+c.charCodeAt(0))>>>0;return seed;
}
async function fetchBody(pack,m,tx){
  if(!m)return null;
  const raw=await tx('dialoguePacks','readonly',s=>s.get(PREFIX+pack.gen+'/'+m.id));
  if(typeof raw!=='string'||raw.length>65536||await digest(raw)!==m.checksum)return null;
  const r=JSON.parse(raw);validateRecord(r,pack.version);return r;
}
function preferredPool(choices,ctx,seed){
  const favorite=choices.filter(m=>m.tags?.some(t=>ctx.hobbies?.some(h=>h&&(t.includes(h)||h.includes(t)))));
  const job=choices.filter(m=>m.category==='job'),deep=choices.filter(m=>DEEP.has(m.category));
  if(ctx.policy==='mixed'&&job.length&&seed%10<7)return job;
  if(ctx.meeting_topic==='cafe'){
    const light=choices.filter(m=>m.category==='daily'||m.flow_group==='I02'||m.flow_group==='I14');
    if(light.length&&seed%4!==0)return light;
  }
  if(DEEP_MEET.has(ctx.meeting_topic)&&deep.length&&seed%3!==0)return deep;
  return job.length&&seed%4===0?job:favorite.length&&seed%3!==0?favorite:choices;
}
function plan(group,first,choices,ctx,seed){
  const pool=choices.filter(m=>m.flow_group===group.id);
  const target=2+(seed%3===0?0:1);
  const pick=(rows,n)=>rows[seedOf(String(seed)+':'+n)%rows.length];
  // Jobs are a single actual profession; never jump to another role.
  if(group.category==='job'){
    const rows=pool.filter(m=>m.topic===first.topic&&m.id!==first.id);
    const selected=[first];while(rows.length&&selected.length<target){const m=pick(rows,selected.length);selected.push(m);rows.splice(rows.indexOf(m),1);}
    return selected;
  }
  const byTopic=new Map();
  for(const m of pool){if(!byTopic.has(m.topic))byTopic.set(m.topic,[]);byTopic.get(m.topic).push(m);}
  const adjacent=new Map();
  for(const [a,b] of group.related_topic_edges){if(!adjacent.has(a))adjacent.set(a,[]);if(!adjacent.has(b))adjacent.set(b,[]);adjacent.get(a).push(b);adjacent.get(b).push(a);}
  const paths=[];
  function walk(path){paths.push(path);if(path.length<target)for(const t of adjacent.get(path.at(-1))||[])if(byTopic.has(t)&&!path.includes(t))walk([...path,t]);}
  walk([first.topic]);
  const longest=Math.max(...paths.map(p=>p.length));
  const path=pick(paths.filter(p=>p.length===longest),'path');
  return [first,...path.slice(1).map((t,i)=>pick(byTopic.get(t),i+1))];
}
export async function nextDialogue(ctx,tx){
  const pack=await tx('dialoguePacks','readonly',s=>s.get(ACTIVE));
  if(!pack||pack.schema_version!==1||!Array.isArray(pack.index)||pack.index.length>10000)return null;
  const recent=new Set(ctx.recent||[]), choices=pack.index.filter(m=>validateMeta(m)&&eligible(m,ctx)&&!recent.has(m.id));
  if(!choices.length)return null;
  const seed=seedOf(`${ctx.person}:${ctx.week}:${ctx.count}:${ctx.channel}:${ctx.meeting_topic||''}`);
  let pool=preferredPool(choices,ctx,seed);
  const previous=ctx.recent?.length?pack.index.find(m=>m.id===ctx.recent.at(-1)):null;
  if(pack.flow_schema===1&&ctx.channel!=='sms'&&previous?.flow_group&&seed%6===0){
    // Preference, not a gate: only eligible, non-repeated records in the remembered group.
    const related=choices.filter(m=>m.flow_group===previous.flow_group);
    if(related.length)pool=related;
  }
  const item=pool[seed%pool.length], first=await fetchBody(pack,item,tx);
  if(!first)return null;
  const greetIds=ctx.channel==='call'?['GRT_05_001','GRT_13_001']:ctx.channel==='sms'?['GRT_04_001','GRT_12_001']:[];
  const greetings=[];
  for(const id of greetIds){const rec=await fetchBody(pack,pack.index.find(m=>m.id===id&&m.category==='greeting'),tx);if(rec)greetings.push(rec);}
  // Old JSONL and SMS preserve the existing single-record route.
  if(pack.flow_schema!==1||ctx.channel==='sms'||!flowGroupId(item.flow_group))return JSON.stringify({...first,greetings});
  const groupRecord=await fetchBody(pack,pack.index.find(m=>m.id==='FLOW_'+item.flow_group&&m.category==='flow'),tx);
  const bankRecord=await fetchBody(pack,pack.index.find(m=>m.id==='FLOW_BANK'&&m.category==='flow'),tx);
  if(!groupRecord||!bankRecord)return JSON.stringify({...first,greetings});
  const group=groupRecord.payload,bank=bankRecord.payload;
  const selected=plan(group,item,choices,ctx,seed);
  const records=[first];
  // Never pull the entire pack into the Python worker. At most 3 authored bodies.
  for(const m of selected.slice(1)){const r=await fetchBody(pack,m,tx);if(!r)break;records.push(r);}
  const recall=previous?.flow_group===group.id&&seed%6===0?previous.id:null;
  return JSON.stringify({flow_schema:1,conversation_revision:pack.conversation_revision||0,records,group,bank,greetings,seed,recall});
}

export async function workScript(kind,tx){
  const pack=await tx('dialoguePacks','readonly',s=>s.get(ACTIVE));
  const m=pack?.index?.find(x=>x.category==='work'&&(x.work_kind===kind||x.work_kind?.split(' / ').includes(kind)));
  if(!m)return null;
  const raw=await tx('dialoguePacks','readonly',s=>s.get(PREFIX+pack.gen+'/'+m.id));
  if(typeof raw!=='string'||await digest(raw)!==m.checksum)return null;
  const r=JSON.parse(raw);validateRecord(r,pack.version);
  // Only the opening authored NPC line; the real engine still owns all outcomes.
  const first=r.source_text.find(x=>/^(NPC|에이전트|감독|코치|의료진|변호사|사업가|기자|선수|교사):\s*“/.test(x)&&!x.startsWith('선수:'));
  return first?.match(/^[^:]+:\s*“([^”]+)”\s*$/)?.[1]||null;
}
