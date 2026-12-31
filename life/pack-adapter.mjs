// External packs are not legacy reward graphs. Preserve authored lines and explicit choices.
export function indexLucia(pack){
 if(pack?.schema!=='legend-lucia-graph/1'||!Array.isArray(pack.topics))throw Error('Unsupported Lucia pack');
 const topics=new Map();
 for(const t of pack.topics){
  if(typeof t.id!=='string'||topics.has(t.id)||!t.nodes?.[t.start])throw Error('Invalid topic ID');
  topics.set(t.id,t);
 }
 return topics;
}
// Context must be supplied by the simulation, not inferred from the scene title.
export function eligibleLucia(t,ctx){
 if(!t||!ctx||ctx.npc!=='cc')return false;
 if(!Array.isArray(t.relations)||!Array.isArray(t.stages))return false;
 if(t.relations.length&&!t.relations.includes(ctx.relation))return false;
 if(t.stages.length&&!t.stages.includes(ctx.stage))return false;
 if(ctx.seen?.includes(t.id))return false;
 if(!Number.isFinite(ctx.age)||ctx.age<(t.minAge??0))return false;
 // Explicit authorization by the context resolver is required even for ordinary scenes.
 if(!ctx.allowedTopics?.includes(t.id))return false;
 if(t.fact!=null&&(typeof t.fact!=='string'||!ctx.facts?.includes(t.fact)))return false;
 if(t.event!=null){
  // Object triggers require explicit upstream validation of the complete predicate.
  if(typeof t.event==='string'){if(!ctx.events?.includes(t.event))return false;}
  else if(!ctx.verifiedEventTopics?.includes(t.id))return false;
 }
 return true;
}
export function authoredNode(t,id){
 const n=t?.nodes?.[id];
 if(!n||!['auto','opinion','decision','end'].includes(n.type)||!Array.isArray(n.lines))return null;
 if(n.lines.some(l=>!['npc','me'].includes(l.who)||typeof l.text!=='string'||!l.text))return null;
 if(n.type==='auto'&&!t.nodes[n.next])return null;
 if(['opinion','decision'].includes(n.type)&&(!n.choices?.length||n.choices.some(c=>!c.text||!t.nodes[c.next])))return null;
 return structuredClone(n);
}
export function eligibleGeneral(scene,ctx){
 if(!scene||!ctx||!ctx.allowedTopics?.includes(scene.id)||ctx.seen?.includes(scene.id))return false;
 return Array.isArray(scene.routes)&&scene.routes.some(r=>Number.isInteger(r.min)&&r.min<=ctx.stageIndex&&Array.isArray(r.lines)&&r.lines.length);
}

 // Serializable standalone graph runner. No affinity or memory effects are inferred.
export function startAuthored(t){
 const n=authoredNode(t,t.start);if(!n)return null;
 return {topic:t.id,node:t.start,transcript:structuredClone(n.lines),visited:[t.start],ended:n.type==='end'};
}
export function advanceAuthored(t,s,index){
 if(!s||s.ended||s.topic!==t.id)return null;
 const n=authoredNode(t,s.node);if(!n)return null;
 const choice=n.type==='auto'?null:n.choices?.[index];
 if(n.type!=='auto'&&(!Number.isInteger(index)||!choice))return null;
 const next=n.type==='auto'?n.next:choice.next;
 if(s.visited.includes(next)||s.visited.length>=64)return null;
 const target=authoredNode(t,next);if(!target)return null;
 return {...s,node:next,visited:[...s.visited,next],ended:target.type==='end',transcript:[...s.transcript,...(choice?[{who:'me',text:choice.text}]:[]),...target.lines]};
}

