// Dependency-free integration smoke: production game/render modules with a
// minimal DOM/canvas adapter. This proves event wiring, not pixel fidelity.
import assert from 'node:assert/strict';
import * as E from './engine.mjs?v=26';
import {recordOutcome,pendingSocial} from './social.mjs?v=26';
const state=E.newState();state.met.push('cc');
for(let i=0;i<18;i++)recordOutcome(state,'player','cc','support',{key:'seed'+i});
let offer;
for(let d=0;d<45&&!offer;d++){
 E.advance(state,1440);
 offer=pendingSocial(state).find(i=>i.npc==='cc'&&i.kind==='invite'&&E.canSchedule(state,i.npc,i.when));
}
assert(offer,'actual autonomous invitation unavailable');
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
await import('./game.mjs?v=26');
assert(get('loading').hidden);
assert.match(get('phoneBtn').textContent,/연락처 ·/);
get('phoneBtn').onclick();
assert.match(get('panel').textContent,/새 연락/);
function findButton(el,title){if(el.tagName==='BUTTON'&&el.textContent===title)return el;for(const c of el.children||[]){const result=findButton(c,title);if(result)return result;}return null;}
const tile=get('panel').children.find(c=>c.textContent.includes('루시아')&&c.textContent.includes('만남 제안'));
assert(tile);findButton(tile,'수락').onclick();
const saved=JSON.parse(storage.get(E.KEY));assert.equal(saved.appointments.length,1);assert.equal(saved.appointments[0].npc,'cc');
assert.equal(saved.social.inbox.find(i=>i.id===offer.id).status,'accepted');
assert(!E.pendingSocial(saved).some(i=>i.id===offer.id));
console.log('PASS: autonomous invitation surfaces in Contacts, explicit acceptance writes one valid appointment and persists inbox (mock DOM/canvas)');
