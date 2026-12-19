import fs from 'node:fs';import vm from 'node:vm';import assert from 'node:assert/strict';
const data={date:'2018-07-08',player:{name:'Test'},profile:{hero_id:'x'},week:1,career_market:{},social_world:{inbox:[{id:'safe',person:'npc',kind:'call'}],people:{}},life_world:{},relationships:[{id:'npc',name:'NPC'}],inbox_center:{unread:2,pending:1,total:2,rows:[
{id:'pending',status:'pending',kind:'contact',ref:'safe',title:'NPC <script>',date:'2018-07-08',week:1,read:false},
{id:'article',status:'notice',kind:'article',ref:[1,'news','Title'],title:'Title',detail:'Archived article',date:'2018-07-08',week:1,read:false}]}};
let calls=[];const ctx={data,tabs:{홈:['홈'],선수:['능력치'],일상:['생활']},STUDIO_ICONS:{},SCREENS:{},section:'홈',sub:'홈',document:{querySelector:()=>null},legendStart:{currentSlot:()=>1},busy:false,esc:x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c])),btn:(t,a)=>'<button onclick="'+a+'">'+t+'</button>',portrait:()=>'',render(){},lifeHighlights(){},action:async(path,b)=>{calls.push([path,b]);if(path==='advance'){data.date='2018-07-15';data.week++;}if(path==='inbox_read')data.inbox_center.rows.find(r=>r.id===b.id).read=true;return true;}};
ctx.window=ctx;vm.createContext(ctx);vm.runInContext(fs.readFileSync(new URL('../app/inbox.js',import.meta.url),'utf8'),ctx);
assert.deepEqual(Object.keys(ctx.tabs),['홈','뉴스','선수','일상']);
let html=ctx.SCREENS.뉴스.수신함();assert(html.includes('NPC &lt;script&gt;'));assert(html.includes('incoming('));assert(html.includes('social_inbox'));assert(html.includes('inbox-scroll inbox-left'));
await ctx.inboxSelect('pending');assert.equal(calls[0][0],'inbox_read');assert.equal(data.inbox_center.rows[0].status,'pending');
await ctx.action('advance',{});assert.equal(ctx.section,'뉴스');assert.equal(ctx.sub,'수신함');
console.log('PASS inbox navigation, escaping, direct action, read separation and week return');
