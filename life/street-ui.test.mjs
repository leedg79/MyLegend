// Dependency-free integration smoke: production game/render modules with a
// minimal DOM/canvas adapter. This proves event wiring, not pixel fidelity.
import assert from 'node:assert/strict';
import * as E from './engine.mjs?v=26';
import {streetActor} from './street.mjs?v=26';
const state=E.newState();E.exit(state);state.minute=9*60+33;
const a=streetActor(state,'cc');state.x=a.x;state.y=a.y;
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
 constructor(tag='div'){this.tagName=tag.toUpperCase();this.children=[];this.style={};this.classList={toggle(){}};this.hidden=false;this.dataset={};this._text='';this.scrollHeight=0;}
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
await import('./game.mjs?v=32');
assert(get('loading').hidden);
assert.match(get('action').textContent,/상호작용|대화/);
assert(frame);frame(performance.now()+20);assert(drawCalls>0);
get('action').onclick();
function findButton(el,title){if(el.tagName==='BUTTON'&&el.textContent===title)return el;for(const c of el.children||[]){const result=findButton(c,title);if(result)return result;}return null;}
if(!get('panel').hidden){
 const ccTile=get('panel').children.flatMap(c=>c.children||[]).find(c=>c.textContent.includes('루시아'));
 assert(ccTile);
 const greeting=JSON.parse(storage.get(E.KEY)).streetGreetings?.cc;
 const reply=Number.isFinite(greeting)&&state.minute-greeting<=2;
 const talk=findButton(ccTile,reply?'인사에 답하기':'말 걸기');assert(talk);talk.onclick();
}
assert(!get('dialog').hidden);assert.equal(get('topic').textContent,'대화 방침');
assert.match(get('speaker').textContent,/루시아/);
findButton(get('choices'),'가볍게 안부를 나눈다').onclick();
while(findButton(get('choices'),'계속 ▶'))findButton(get('choices'),'계속 ▶').onclick();
const saved=JSON.parse(storage.get(E.KEY));
assert(saved.met.includes('cc'));assert.equal(saved.relations.cc,12);assert(!saved.completed.includes('cc-meet'));
findButton(get('choices'),'대화 종료 · 친밀도 +2').onclick();
assert(get('dialog').hidden);
get('journalBtn').onclick();assert.match(get('panel').textContent,/생활 기록/);
console.log('PASS: production UI startup, canvas render calls, street action chooser, dialogue, response, persistence, journal (mock DOM/canvas; not a device test)');

