// Normalized dialogue pack, schema 1. Install via streaming JSONL, not raw authoring ZIPs.
// Uses a separate local dialoguePacks store. Only the active index and one body enter the worker.
const PREFIX = 'dialogue-v1/';
const ACTIVE = PREFIX + 'active';
const ID = /^[A-Za-z0-9_.-]{1,100}$/;
const categories = new Set(['daily','interest','job','values','emotions','romance','greeting','work']);
const channels = new Set(['call','meeting','sms']);
const attitudes = new Set(['neutral','empathy','respect','listen','honesty','responsibility','rude','boundary','decline']);
const validLine = (x,deep=false) => x && typeof x.polite === 'string' && x.polite.length>0 && x.polite.length<=700 && (!x.casual || typeof x.casual==='string' && x.casual.length<=700) && (!x.sms || !deep && validLine(x.sms,true));
const validateMeta = m => m && typeof m.id==='string' && ID.test(m.id) && categories.has(m.category) && Array.isArray(m.channels) && m.channels.length && m.channels.every(x=>channels.has(x)) && !m.draft && typeof m.topic==='string' && m.topic.length<=150 && ['status','groups','jobs','tags'].every(k=>m[k]===undefined || Array.isArray(m[k]) && m[k].length<=64 && m[k].every(x=>typeof x==='string' && x.length<=100)) && ['age','npc_age','trust','respect','intimacy'].every(k=>m['min_'+k]===undefined || Number.isFinite(m['min_'+k]) && m['min_'+k]>=0 && m['min_'+k]<=100) && (m.category!=='job' || m.groups?.length || m.jobs?.length);
export function validateRecord(r, version) {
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
  let header=null,index=[],ids=new Set(),batch=[],remaining='',count=0;
  const flush=async()=>{ if(!batch.length)return; const rows=batch; batch=[]; await tx('dialoguePacks','readwrite',s=>{for(const [key,text] of rows)s.put(text,key);}); };
  const remove=async generation=>{if(!generation)return; const keys=await tx('dialoguePacks','readonly',s=>s.getAllKeys()); const prefix=PREFIX+generation+'/'; await tx('dialoguePacks','readwrite',s=>{for(const k of keys)if(typeof k==='string'&&k.startsWith(prefix))s.delete(k);});};
  const accept=async raw=>{
    if(!raw.trim())return;
    if(raw.length>65536)throw new Error('대화 레코드 크기 오류');
    const r=JSON.parse(raw);
    if(!header){if(r.schema_version!==1 || typeof r.pack_id!=='string' || !ID.test(r.pack_id) || typeof r.version!=='string' || !ID.test(r.version) || !Number.isInteger(r.record_count) || r.record_count<1 || r.record_count>10000)throw new Error('대화팩 헤더 오류');header=r;return;}
    validateRecord(r,header.version);
    if(ids.has(r.meta.id)||++count>header.record_count)throw new Error('중복 대화 ID 또는 개수 오류');ids.add(r.meta.id);
    const checksum=await digest(raw);index.push({...r.meta,checksum});batch.push([base+r.meta.id,raw]);if(batch.length>=50) await flush();
  };
  try{
    const reader=file.stream().getReader(),decoder=new TextDecoder('utf-8',{fatal:true});
    try{for(;;){const {done,value}=await reader.read(); if(done)break; remaining+=decoder.decode(value,{stream:true}); const lines=remaining.split('\n');remaining=lines.pop();for(const raw of lines)await accept(raw.trim());if(remaining.length>65536)throw new Error('대화 레코드 크기 오류');}remaining+=decoder.decode();await accept(remaining.trim());}finally{await reader.cancel().catch(()=>{});}
    if(!header||count!==header.record_count)throw new Error('대화 개수 불일치');await flush();
    const previous=await tx('dialoguePacks','readonly',s=>s.get(ACTIVE));
    // Only publish after every record has been validated and committed.
    await tx('dialoguePacks','readwrite',s=>s.put({gen,pack_id:header.pack_id,version:header.version,index,record_count:count,schema_version:1},ACTIVE));
    // Cleanup is best effort. Do not delete the newly active pack on cleanup failure.
    await remove(previous?.gen).catch(()=>{});
    return {count,version:header.version};
  }catch(e){await remove(gen).catch(()=>{});throw e;}
}
function eligible(m,c){
  return !['work','greeting'].includes(m.category) && (!m.requires?.length||m.requires.every(k=>c.flags?.includes(k))) && m.channels.includes(c.channel) && (!c.story||m.story_safe===true) && (!(m.category==='romance'||m.romantic)||c.romantic) && (!m.status?.length||m.status.includes(c.status)) && (!m.groups?.length||m.groups.includes(c.group)) && (!m.jobs?.length||m.jobs.includes(c.job)) && ['intimacy','trust','respect','age','npc_age'].every(k=>(c[k]||0)>=(m['min_'+k]||0));
}
export function clearDialogueCache(){}
export async function nextDialogue(ctx,tx){
  const pack=await tx('dialoguePacks','readonly',s=>s.get(ACTIVE));
  if(!pack||pack.schema_version!==1||!Array.isArray(pack.index)||pack.index.length>10000)return null;
  // No body cache: a preview is the only selected record, so even the worst case stays bounded.
  const recent=new Set(ctx.recent||[]), choices=pack.index.filter(m=>validateMeta(m)&&eligible(m,ctx)&&!recent.has(m.id));
  if(!choices.length)return null;
  // Prioritize interests of the NPC, but permit other valid categories.
  let seed=0;for(const c of `${ctx.person}:${ctx.week}:${ctx.count}:${ctx.channel}`)seed=(Math.imul(seed,31)+c.charCodeAt(0))>>>0;
  const favorite=choices.filter(m=>m.tags?.some(t=>ctx.hobbies?.some(h=>h&&(t.includes(h)||h.includes(t)))));
  const job=choices.filter(m=>m.category==='job'),deep=choices.filter(m=>['values','emotions','romance'].includes(m.category));
  const pool=job.length&&seed%4===0?job:deep.length&&seed%5===1?deep:favorite.length&&seed%3!==0?favorite:choices;
  const item=pool[seed%pool.length];
  const raw=await tx('dialoguePacks','readonly',s=>s.get(PREFIX+pack.gen+'/'+item.id));
  if(typeof raw!=='string'||raw.length>65536||await digest(raw)!==item.checksum)return null;
  const r=JSON.parse(raw);validateRecord(r,pack.version);
  // Only a generic call greeting is guaranteed by the current actual context.
  const greetIds=ctx.channel==='call'?['GRT_05_001','GRT_13_001']:ctx.channel==='sms'?['GRT_04_001','GRT_12_001']:[];
  const greetings=[];
  for(const id of greetIds){const g=pack.index.find(m=>m.id===id&&m.category==='greeting');if(!g)continue;
    const body=await tx('dialoguePacks','readonly',s=>s.get(PREFIX+pack.gen+'/'+id));
    if(typeof body==='string'&&await digest(body)===g.checksum){const rec=JSON.parse(body);validateRecord(rec,pack.version);greetings.push(rec);}
  }
  return greetings.length?JSON.stringify({...r,greetings}):raw;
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
