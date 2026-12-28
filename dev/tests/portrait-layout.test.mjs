import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createRequire} from 'node:module';
import {fileURLToPath} from 'node:url';
import {dirname,resolve} from 'node:path';
const require=createRequire(import.meta.url),{chromium}=require('playwright');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..');
const html=readFileSync(resolve(root,'index.html'),'utf8');
const css=[...html.matchAll(/<link rel="stylesheet" href="([^"?]+)/g)].map(m=>m[1]);
const src=readFileSync(resolve(root,'app/studio.js'),'utf8');
const encounter=src.slice(src.indexOf('function showEncounter()'),src.indexOf('async function dismissChance()'));
assert(encounter.includes('encounter-photo'));
const browser=await chromium.launch({headless:true,executablePath:process.env.CHROMIUM||undefined,args:['--no-sandbox']});
try {
 for (const [width,height] of [[852,393],[844,390],[667,375]]) {
  const page=await browser.newPage({viewport:{width,height},hasTouch:true,isMobile:true,deviceScaleFactor:2});
  await page.setContent('<meta name="viewport" content="width=device-width, initial-scale=1"><dialog id="modal"></dialog>');
  for(const f of css) await page.addStyleTag({path:resolve(root,f)});
  // Mixed aspect ratios: the entire source rectangle must fit in every portrait frame.
  for(const [iw,ih] of [[200,400],[400,200],[200,200]]) {
   const dataUri='data:image/svg+xml,'+encodeURIComponent('<svg xmlns="http://www.w3.org/2000/svg" width="'+iw+'" height="'+ih+'"><rect width="100%" height="100%" fill="red"/><rect width="100%" height="8" fill="green"/></svg>');
   await page.evaluate(uri=>{
    window.$=id=>document.getElementById(id);window.esc=s=>String(s);window.btn=(label,action)=>'<button onclick="'+action+'">'+label+'</button>';
    window.data={life_world:{encounter:{place:'카페',person:'p',name:'이네스'}}};
    window.portrait=(id,cls)=>'<img class="face '+cls+'" data-face="p" src="'+uri+'">';
    window.dialog=html=>{const m=$('modal');if(m.open)m.close();m.innerHTML=html+'<button>닫기</button>';m.showModal();};
   },dataUri);
   await page.addScriptTag({content:encounter+'\nshowEncounter();'});
   async function verify(selector) {
    const img=page.locator(selector);
    await img.evaluate(e=>e.decode());
    const g=await img.evaluate(e=>{const r=e.getBoundingClientRect(), c=getComputedStyle(e);return {width:r.width,height:r.height,x:r.x,y:r.y,right:r.right,bottom:r.bottom,fit:c.objectFit,pos:c.objectPosition,bg:c.backgroundColor,iw:e.naturalWidth,ih:e.naturalHeight}});
    assert(g.width>0&&g.height>0&&g.x>=-1&&g.y>=-1&&g.right<=width+1&&g.bottom<=height+1,JSON.stringify(g));
    assert.equal(g.fit,'contain');assert.equal(g.pos,'50% 50%');assert.equal(g.bg,'rgba(0, 0, 0, 0)');
    assert.equal(g.iw,iw);assert.equal(g.ih,ih);
   }
   await verify('.encounter-photo img');
   assert(await page.locator('.encounter-actions button').first().isVisible());
   await page.evaluate(()=>dialog('<h2>인물 카드</h2><div class="sheet"><div class="profile-grid npc-profile-grid"><div class="sheet-col profile-identity" style="height:180px"><div class="profile-photo">'+portrait('p','profile-face')+'</div><div class="profile-facts">이네스</div></div><div class="sheet-col"></div><div class="sheet-col"></div></div></div>'));
   await verify('.profile-photo img');
   for(const mode of ['meeting','call']){
    await page.evaluate(mode=>dialog('<h2>대화</h2><div class="talk-cast talk-unified talk-'+mode+'"><figure>'+portrait('p','talk-portrait')+'<figcaption>이네스</figcaption></figure><div class="talk-transcript">긴 대화 내용</div><div class="talk-footer"><div class="talk-choices"><button>선택</button></div></div></div>'),mode);
    await verify('.talk-portrait');
    if(mode==='meeting') {
      const g=await page.locator('.talk-unified').evaluate(e=>{const r=s=>e.querySelector(s).getBoundingClientRect();return {image:r('figure').right,choices:r('.talk-footer').left,log:r('.talk-transcript').width,w:e.clientWidth};});
      assert(g.choices>=g.image-1&&g.log>=g.w-20);
    }
   }
  }
  await page.close();console.log('PASS portrait ratio, encounter controls, profile, meeting and call',width,height);
 }
} finally{await browser.close();}
