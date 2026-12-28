// Event-level test of real talk.js, using a minimal DOM adapter when a browser is unavailable.
// This checks click routing and save boundaries, not rendered layout.
import {readFileSync} from 'node:fs';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const fixture=JSON.parse(readFileSync(process.argv[2]||'/tmp/stage6_mobile_fixture.json','utf8'));
class El {
 constructor(){this.dataset={};this.children=[];this.classList={contains:()=>false,toggle(){}};this.scrollHeight=100;this.scrollTop=0;this.innerHTML=''}
 append(...items){this.children.push(...items)}
 replaceChildren(){this.children=[]}
}
const modal=new El();let cast,transcript,footer,heading,lastMarkup;
Object.defineProperty(modal,'innerHTML',{set(v){
 lastMarkup=v;
 if(v.includes('talk-cast')){cast=new El();transcript=new El();footer=new El();heading=new El();cast.firstElementChild=new El();cast.lastElementChild=new El();cast.querySelector=q=>q==='.talk-transcript'?transcript:footer;
 footer.innerHTML=v.slice(v.indexOf('talk-footer')); }
}});
modal.querySelector=q=>q==='.talk-cast'?cast:q==='.talk-transcript'?transcript:q==='h2'?heading:null;
modal.showModal=()=>{modal.open=true};modal.close=()=>{modal.open=false};modal.open=false;
const sent=[];
const ctx=vm.createContext({
 data:{player:{name:'테스트 선수'},relationships:[{id:'ST_ARIANA',name:'아리아나'}],social_world:{}},busy:false,
 $:()=>modal,esc:x=>x,btn:(label,action)=>'<button onclick="'+action+'">'+label+'</button>',
 portrait:()=>'',heroId:()=> 'hero',api:async()=>fixture,
 document:{createElement:()=>new El(),createTextNode:x=>x},console,commitFixture:async(...a)=>{sent.push(a);modal.close()}
});
ctx.window=ctx;
vm.runInContext(readFileSync(resolve(root,'app/talk.js'),'utf8'),ctx);
const run=code=>vm.runInContext(code,ctx);
const choices=()=>[...footer.innerHTML.matchAll(/<button onclick="([^"]+)">([^<]+)<\/button>/g)].map(m=>({code:m[1],label:m[2]}));
const pick=label=>{const x=choices().find(x=>x.label===label);assert(x,label+' missing');return run(x.code)};
await run("branchDialog('ST_ARIANA','commitFixture','전화')");
assert(lastMarkup.includes('talk-unified talk-call'));assert.equal((lastMarkup.match(/<figure/g)||[]).length,1);
await run(choices()[0].code);
assert(choices().length>=4 && choices().length<=6);
const first=choices()[0];await run(first.code);const after=footer.innerHTML;await run(first.code);assert.equal(footer.innerHTML,after);
await pick('오늘은 여기까지');await pick('계속');const finish=choices()[0];await run(finish.code);await run(finish.code);
assert.equal(sent.length,1);assert.equal(sent[0][4].editorial_paths.length,1);
await run("branchDialog('ST_ARIANA','commitFixture','전화')");modal.close();assert.equal(sent.length,1);
// A real prepared common topic with a multi-turn reverse question.
fixture.rich.topics=[fixture.rich.topics.find(t=>!t.special&&t.nodes.some(n=>n.id==='follow')),...fixture.rich.topics.filter(t=>t.special)].filter(Boolean);
const common=fixture.rich.topics[0];assert(!common.special&&common.nodes.some(n=>n.id==='follow'));
await run("branchDialog('ST_ARIANA','commitFixture','전화')");
await run(choices()[0].code);
await pick(common.topic);
while(choices().some(c=>c.label==='계속')) await pick('계속');
assert(!choices().some(c=>['그렇군요.','그렇구나.'].includes(c.label)));
const c=common.nodes[0].choices.find(c=>c.id==='ask')||common.nodes[0].choices.find(c=>c.id==='react');
assert(c);await pick(c.label);
while(choices().some(c=>c.label==='계속'))await pick('계속');
if(c.next==='follow'){
 const follow=common.nodes.find(n=>n.id==='follow').choices[0];
 await pick(follow.label);
 while(choices().some(c=>c.label==='계속'))await pick('계속');
}
await pick('오늘은 여기까지');await pick('계속');await pick('대화 마치기');
assert.equal(sent.length,2);
assert.deepEqual(Array.from(sent[1][4].editorial_paths[0].choices),c.next==='follow'?['ask','follow_a']:['react']);
console.log('PASS contextual reply, follow-up and terminal route');
console.log('PASS editorial UI: topic routing, stale click rejection, soft ending, one commit, cancel without commit');

ctx.data.life_world={encounter:{id:'encounter-fixture',activity:'cafe'}};
await run("branchDialog('ST_ARIANA','commitFixture','우연한 만남','encounter-fixture')");
assert(lastMarkup.includes('talk-unified talk-meeting'));
assert(lastMarkup.includes('BG001_cafe.webp'));
assert.equal((lastMarkup.match(/<figure/g)||[]).length,1);
assert(lastMarkup.indexOf('talk-transcript')<lastMarkup.indexOf('talk-footer'));
console.log('PASS common call/meeting markup, one portrait, location background and separate answers');
