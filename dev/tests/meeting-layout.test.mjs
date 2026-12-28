import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
import assert from 'node:assert/strict';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
try {
 for(const [width,height] of [[852,393],[844,390],[667,375]]){
  const page=await browser.newPage({viewport:{width,height},isMobile:true,hasTouch:true,deviceScaleFactor:2});
  await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><dialog id="modal"></dialog>');
  for(const f of ['style.css','integration.css','app/web.css','app/story.css','app/interaction-layout.css'])await page.addStyleTag({path:resolve(root,f)});
  await page.evaluate(()=>{
   window.data={player:{name:'주인공'},relationships:[{id:'p',name:'상대방',group:'DOC',job:'트레이너'}],life_world:{encounter:{id:'encounter-test',activity:'cafe'}},social_world:{appointments:[]}};
   window.busy=false;window.$=id=>document.getElementById(id);window.esc=s=>String(s);window.portrait=(id,cls)=>'<img class="'+cls+'" src="data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%22200%22 height=%22200%22%3E%3Crect width=%22200%22 height=%22200%22 fill=%22gray%22/%3E%3C/svg%3E">';
   window.btn=(l,a)=>'<button onclick="'+a+'">'+l+'</button>';
   window.api=async()=>({scene:'pack',rich:{editorial:true,pack_token:'t',greeting:'몸 상태는 어떠세요?',openings:['업무 상담을 하고 싶습니다.'],opening_replies:['알겠습니다.'],topics:[{id:'a',topic:'훈련',entry:'start',nodes:[{id:'start',lines:['오늘은 훈련과 회복 상태를 살펴보고 앞으로 어떤 계획을 세울지 자세하게 이야기해 보고 싶습니다.'],choices:[1,2,3,4,5].map(i=>({id:String(i),label:'답변 선택지 '+i+' — 다음 훈련 계획을 자세히 상담합니다.',response:['알겠습니다.'],next:'topic_or_soft_end'}))}]}],closing:{npc:'다음에 뵙겠습니다.',player:'감사합니다.'},max_topics:3}});
   window.finish=async()=>{};
  });
  await page.addScriptTag({path:resolve(root,'app/talk.js')});
  await page.evaluate(()=>window.branchDialog('p','finish','우연한 만남','encounter-test'));
  const cast=page.locator('.talk-meeting');await cast.waitFor();
  // Force five real-sized buttons to validate worst-case response region using existing styles.
  await cast.locator('.talk-footer').evaluate(el=>{el.innerHTML='<div class="talk-choices">'+Array.from({length:5},(_,i)=>'<button>선택 '+(i+1)+' — 다음 훈련 계획을 자세히 상담합니다.</button>').join('')+'</div>';});
  const geom=await cast.evaluate(el=>{const b=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};const tr=el.querySelector('.talk-transcript'),ft=el.querySelector('.talk-footer'),im=el.querySelector('img');return {cast:b(el),portrait:b(el.querySelector('figure')),tr:b(tr),ft:b(ft),fit:getComputedStyle(im).objectFit,bg:getComputedStyle(im).backgroundColor,buttons:[...ft.querySelectorAll('button')].map(b),scroll:ft.scrollHeight-ft.clientHeight};});
  assert(geom.cast.right<=width+1&&geom.cast.bottom<=height+1,JSON.stringify(geom));
  assert(Math.abs(geom.tr.w-geom.cast.w)<20&&geom.tr.h>=geom.cast.h*.29);
  assert(geom.ft.x>=geom.portrait.right-1&&geom.ft.bottom<=geom.tr.y+1);
  assert(geom.buttons.every(b=>b.h>=35&&b.w>90));
  assert(geom.fit==='contain'&&geom.bg==='rgba(0, 0, 0, 0)');
  console.log('PASS meeting layout',width,height,JSON.stringify({transcript:Math.round(geom.tr.h),portrait:Math.round(geom.portrait.h),choices:geom.buttons.length,scroll:geom.scroll}));
  await page.close();
 }
} finally { await browser.close(); }
