// Production UI integration with a minimal DOM/canvas adapter.
import assert from 'node:assert/strict';
import * as E from './engine.mjs?v=27';
const state=E.newState();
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
 addEventListener(name,handler){this.listeners??={};this.listeners[name]=handler;}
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
await import('./game.mjs?v=35');
get('action').onclick();
assert.match(get('venueScene').style.backgroundImage,/BG_HIO_LIVING/);
const beforeRoom=saved();findButton(get('panel'),'주방 · 식당').onclick();
assert.match(get('venueScene').style.backgroundImage,/BG_HIO_KITCHEN/);
assert.equal(saved().inside,beforeRoom.inside);assert.equal(saved().minute,beforeRoom.minute);
assert.deepEqual(saved().relations,beforeRoom.relations);
const father=get('panel').children.flatMap(c=>c.children||[]).find(c=>c.textContent.includes('아버지'));assert(father);findButton(father,'말 걸기').onclick();
assert(!get('dialog').hidden);
assert.match(get('dialog').style.backgroundImage,/BG_HIO_KITCHEN/);
assert.equal(saved().dialogueSession.presentationScene,'kitchen');
const support=findButton(get('choices'),'가볍게 안부를 나눈다');assert(support);support.onclick();
const pending=saved();assert.equal(pending.dialogueSession.phase,'end');assert.match(pending.dialogueSession.routine,/^father-v11:/);assert.equal(pending.relations.father,67);
assert(findButton(get('choices'),'자동 진행 일시정지'));
support.onclick();assert.equal(saved().dialogueSession.transcript.length,pending.dialogueSession.transcript.length);
findButton(get('choices'),'자동 진행 일시정지').onclick();
const beforeTap=saved().dialogueSession.displayed;
get('dialog').listeners.click({target:get('transcript')});
assert.equal(saved().dialogueSession.displayed,beforeTap+1);
get('dialog').listeners.click({target:{tagName:'BUTTON'}});
assert.equal(saved().dialogueSession.displayed,beforeTap+1);
const transcript=get('transcript').textContent;
// Fresh page, same storage: resumes the exact displayed dialogue turn.
nodes.clear();get('loading').hidden=false;get('panel').hidden=true;get('dialog').hidden=true;
await import('./game.mjs?v=35-reload');
assert(!get('dialog').hidden);assert.equal(get('transcript').textContent,transcript);assert.match(get('dialog').style.backgroundImage,/BG_HIO_KITCHEN/);
while(findButton(get('choices'),'계속 ▶'))findButton(get('choices'),'계속 ▶').onclick();
findButton(get('choices'),'대화 종료 · 친밀도 +2').onclick();
assert(get('dialog').hidden);assert.equal(saved().dialogueSession,undefined);
assert.equal(saved().relations.father,67);assert.equal(saved().appointments.length,0);
const preTransit=saved();get('mapBtn').onclick();findButton(get('panel'),'교통시설').onclick();
assert.match(get('venueScene').style.backgroundImage,/BG_BUS_STOP/);
findButton(get('panel'),'카디스 기차역').onclick();assert.match(get('venueScene').style.backgroundImage,/BG_TRAIN_STATION/);
findButton(get('panel'),'지역공항').onclick();assert.match(get('venueScene').style.backgroundImage,/BG_AIRPORT/);
findButton(get('panel'),'닫기 ×').onclick();assert.match(get('venueScene').style.backgroundImage,/BG_HIO_KITCHEN/);
assert.equal(saved().minute,preTransit.minute);assert.equal(saved().inside,preTransit.inside);
console.log('PASS: supplied venue CG, persisted subscene, transit previews and no gameplay changes');
console.log('PASS: father policy UI, automatic controls, persisted line reload, stale button and weekly reward (mock DOM/canvas)');
// Saved pre-policy phone graph remains interactive after upgrade, including explicit appointment.
const old=E.newState();old.met.push('cc');E.advance(old,1200-old.minute);
const legacy=E.beginDialogue(old,'cc',true);assert(legacy);
assert(E.stepDialogue(old,0,E.dialogueToken(legacy)));assert.equal(old.dialogueSession.phase,'choice');
storage.set(E.KEY,JSON.stringify(old));
nodes.clear();get('loading').hidden=false;get('panel').hidden=true;get('dialog').hidden=true;
await import('./game.mjs?v=35-legacy');
assert(!get('dialog').hidden);assert.match(get('transcript').textContent,/처음 보는 옷/);
findButton(get('choices'),'색이 먼저 보여.').onclick();
assert.match(get('transcript').textContent,/같이 스케치 구경할래/);
findButton(get('choices'),'좋아, 시간과 장소를 정하자.').onclick();
assert.equal(saved().appointments.length,0);assert.equal(saved().dialogueSession.appointment,true);
findButton(get('choices'),'장소와 시간 선택').onclick();
assert(get('dialog').hidden);assert.equal(saved().dialogueSession,undefined);
assert.match(get('panel').textContent,/약속/);assert.equal(saved().relations.cc,12);
console.log('PASS: restored legacy phone graph, explicit appointment handoff preserved');

