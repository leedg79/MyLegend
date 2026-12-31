import assert from 'node:assert/strict';
import * as E from './engine.mjs?v=29';
import {CONTENT,validateContent,selectAuthored} from './dialogue.mjs?v=29';
const D=1440,save=s=>E.restore({getItem:()=>JSON.stringify(s)});
const click=(s,i)=>E.stepDialogue(s,i,E.dialogueToken(s.dialogueSession));
function visit(id,at,place,met=true){
 const s=E.newState();E.advance(s,at-s.minute);s.inside=place;[s.x,s.y]=E.place(place).door;
 if(met)s.met.push(id);s.completed.push(id==='cc'?'cc-meet':'ines-meet');return s;
}
assert(validateContent(CONTENT));
const base=visit('cc',960,'park');
const initial=E.beginDialogue(base,'cc');
assert.equal(initial.topic,'authored-lucia-shirt');assert.equal(initial.phase,'choice');
assert.equal(initial.transcript[0].text,'아빠한테 셔츠 하나 사 드리려고 하는데 두 가지 중에 못 고르겠어. 나중엔 직접 만들어 드릴 거야.');
assert.equal(base.talkBudget?.cc,undefined);
const branch=save(base);const stamp=E.dialogueToken(initial);
assert(click(base,0));assert.equal(initial.node,'branch0');
assert.equal(E.stepDialogue(base,0,stamp),null);
assert(click(branch,1));assert.equal(branch.dialogueSession.node,'branch1');
base.dialogueSession.displayed=2;
const resumed=save(base);assert.deepEqual(resumed.dialogueSession,base.dialogueSession);
assert.equal(click(resumed,0).phase,'end');
assert(resumed.dialogueSession.transcript.some(l=>l.text.includes('재단')));
assert.equal(click(branch,2).phase,'end');assert(branch.dialogueSession.transcript.some(l=>l.text.includes('놀리지')));
assert.equal(resumed.talkBudget.cc.count,1);
assert.equal(resumed.relations.cc,10);
assert.equal(resumed.social.audit.filter(a=>a.source==='dialogue-graph').length,1);
assert.equal(resumed.dialogueLastUsed.cc['authored-lucia-shirt'],0);
E.closeDialogue(resumed);const exhausted=E.beginDialogue(resumed,'cc');assert.equal(exhausted.phase,'end');assert.equal(E.dialogueChoices(exhausted).length,0);
E.closeDialogue(resumed);E.advance(resumed,7*D);resumed.inside='park';
const next=E.beginDialogue(resumed,'cc');assert(next);assert.notEqual(next.topic,'authored-lucia-shirt');E.closeDialogue(resumed);
// In-person context only: phone, wrong venue, unknown acquaintance and protected story do not auto-launch.
const phone=visit('cc',960,'park');assert.equal(E.beginDialogue(phone,'cc',true).direct,undefined);
const unknown=visit('cc',960,'park',false);assert.equal(E.beginDialogue(unknown,'cc').direct,undefined);
const school=visit('cc',600,'school');school.completed=[];assert.equal(E.beginDialogue(school,'cc').legacy.id,'cc-meet');
const legacy={npc:'cc',kind:'free',channel:'in-person',choices:[{}]};
assert.equal(selectAuthored(base,legacy,{known:true,available:true,place:'beach',phase:'school'}),null);
assert.equal(selectAuthored(base,legacy,{known:true,available:true,place:'park',phase:'model'}),null);
// General pack C15/S15: a short greeting is free and no forced purchase, player input or affinity gain.
const g=visit('ines',960,'cafe');let d=E.beginDialogue(g,'ines');assert.equal(d.topic,'authored-general-cafe');
const audit=g.social.audit.length;click(g,2);assert.equal(d.phase,'end');assert.equal(g.talkBudget?.ines,undefined);assert.equal(g.social.audit.length,audit);E.closeDialogue(g);
d=E.beginDialogue(g,'ines');click(g,1);assert.equal(d.node,'rest');click(g,1);assert.equal(d.phase,'end');assert.equal(g.talkBudget.ines.count,1);assert.equal(g.relations.ines,10);
E.closeDialogue(g);
// Legacy greeting only must not farm trust, affinity, or audit.
const h=E.newState();E.advance(h,1200-h.minute);h.met.push('cc');
const oldAudit=h.social.audit.length;const oldTrust=E.relation(h,'cc','player').trust;
for(let n=0;n<3;n++){d=E.beginDialogue(h,'cc',true);assert(d);click(h,1);E.closeDialogue(h);}
assert.equal(h.social.audit.length,oldAudit);assert.equal(E.relation(h,'cc','player').trust,oldTrust);assert.equal(h.talkBudget?.cc,undefined);
// Old pending Lucia household appointment survives relocation from the retired house.
const old=E.newState();old.met.push('cc');old.appointments.push({id:'cc-legacy',npc:'cc',place:'ccHome',at:old.minute+60,status:'pending'});
const restored=save(old);assert.equal(restored.appointments[0].place,'davidHome');assert.equal(restored.appointments[0].id,'cc-legacy');
console.log('PASS: b19 Lucia branch, general v15 cafe, explicit responses, cursor restore, one-week budget, no greeting farming, location/stage/knowledge gating and legacy dwelling migration');
