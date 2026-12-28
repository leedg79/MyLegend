// Production UI integration with a minimal DOM/canvas adapter.
import assert from 'node:assert/strict';
import * as E from './engine.mjs?v=27';
const state=E.newState();state.met.push('cc');E.advance(state,1200-state.minute);
const storage=new Map([[E.KEY,JSON.stringify(state)]]);
globalThis.localStorage={getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)};
let frame=null,drawCalls=0;
const ctx=new Proxy({},{
 get(_,k){if(k==='measureText')return x=>({width:String(x).length*6});
 if(k==='getTransform')return ()=>({multiply:()=>({})});
 if(k==='createLinearGradient')return ()=>({addColorStop(){}});
 if(k==='drawImage')return ()=>{drawCalls++;};
 return ()=>{};},set(){return true;}
});
class Elem{
 constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.style={};this.hidden=false;this.dataset={};this._text='';this.scrollHeight=0;}
 set textContent(t){this._text=String(t??'');this.children=[];}
 get textContent(){return this._text+this.children.map(c=>c.textContent??'').join('');}
 append(...v){this.children.push(...v);}
 replaceChildren(...v){this._text='';this.children=v;}
 getContext(){return ctx;}
 getBoundingClientRect(){return {width:852,height:393,left:0,top:0};}
 addEventListener(){}
 get options(){return this.children;}
}
const nodes=new Map();
const get=id=>{if(!nodes.has(id))nodes.set(id,new Elem());return nodes.get(id);};
globalThis.document={getElementById:get,querySelector:s=>get(s.slice(1)),createElement:t=>new Elem(t),createTextNode:t=>({textContent:t})};
globalThis.Image=class{async decode(){}};
globalThis.DOMMatrix=class{};
globalThis.devicePixelRatio=2;
globalThis.addEventListener=()=>{};
globalThis.requestAnimationFrame=fn=>{frame=fn;};
globalThis.confirm=()=>false;
get('loading').hidden=false;get('panel').hidden=true;get('dialog').hidden=true;

function findButton(el,title){if(el.tagName==='BUTTON'&&el.textContent===title)return el;for(const c of el.children||[]){const result=findButton(c,title);if(result)return result;}return null;}
const saved=()=>JSON.parse(storage.get(E.KEY));
await import('./game.mjs?v=27');
get('phoneBtn').onclick();
const cc=get('panel').children.flatMap(c=>c.children||[]).find(c=>c.textContent.includes('루시아'));
assert(cc);findButton(cc,'전화하기').onclick();
assert(!get('dialog').hidden);
const support=findButton(get('choices'),'응, 더 이야기해 줘.');
assert(support);support.onclick();
assert.match(get('transcript').textContent,/처음 보는 옷/);
const pending=saved();assert.equal(pending.dialogueSession.phase,'choice');
assert.equal(pending.relations.cc,12);
support.onclick();assert.equal(saved().dialogueSession.transcript.length,pending.dialogueSession.transcript.length);
const transcript=get('transcript').textContent;
// Simulate full page reload: fresh nodes and production game module, same storage.
nodes.clear();get('loading').hidden=false;get('panel').hidden=true;get('dialog').hidden=true;
await import('./game.mjs?v=27-reload');
assert(!get('dialog').hidden);assert.equal(get('transcript').textContent,transcript);
findButton(get('choices'),'색이 먼저 보여.').onclick();
assert.match(get('transcript').textContent,/같이 스케치 구경할래/);
findButton(get('choices'),'좋아, 시간과 장소를 정하자.').onclick();
assert.equal(saved().appointments.length,0);
assert.equal(saved().dialogueSession.appointment,true);
findButton(get('choices'),'장소와 시간 선택').onclick();
assert(get('dialog').hidden);assert.equal(saved().dialogueSession,undefined);
assert.match(get('panel').textContent,/약속/);
assert.equal(saved().relations.cc,12);
console.log('PASS: phone dialogue UI, automatic transcript, persisted reload, stale button, opinion, explicit appointment decision and calendar handoff (mock DOM/canvas)');
