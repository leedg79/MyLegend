import {VERSION,PLACES,NPCS,BG} from './data.mjs?v=30';
import * as E from './engine.mjs?v=32';
import {drawWorld,drawInterior,drawMap,portrait,ready,mapHit,adjustZoom} from './render.mjs?v=34';
import {districtAt,DISTRICTS} from './city.mjs?v=30';
import {findRoute} from './navigation.mjs?v=30';
import {project,screenDelta} from './projection.mjs?v=30';
import {displayedExpression} from './face-expression.mjs?v=30';
import {dialogueBackground,isPortrait,canAdvanceOnTap,venueScenes,resolveVenueScene,TRANSIT_SCENES} from './dialogue-presentation.mjs?v=35';
const $=id=>document.getElementById(id), world=$('world'),g=world.getContext('2d');
let s=E.restore(localStorage),active=null, panelType='',transitScene='bus',destination=null,toastTimer=0,moveTime=0,acc=0,streetClock=0;
const keys=new Set();let joy=[0,0],pid=null,route=[],autoWalk=false,dir=0,motionClock=0,motion={};
function notify(t){$('toast').textContent=t;clearTimeout(toastTimer);toastTimer=setTimeout(()=>$('toast').textContent='',2700);}
function persist(){if(!E.save(s,localStorage))notify('저장 공간을 사용할 수 없습니다.');}
function button(t,fn,disabled=false){const b=document.createElement('button');b.textContent=t;b.disabled=disabled;b.onclick=fn;return b;}
function node(tag,text,cls){const e=document.createElement(tag);if(text!==undefined)e.textContent=text;if(cls)e.className=cls;return e;}
function currentRoom(){return s.presentationRoom?.venue===s.inside?s.presentationRoom.id:null;}
function roomScene(){return resolveVenueScene(s.inside,currentRoom());}
const sceneImage=file=>file?'url("'+BG+file+'")':'';
function syncScene(){
 const layer=$('venueScene'),room=panelType==='transit'?TRANSIT_SCENES.find(x=>x.id===transitScene):roomScene();
 layer.hidden=!room;layer.style.backgroundImage=sceneImage(room?.file);
 $('joystick').hidden=!!s.inside||panelType==='transit';
}
function update(){
 syncScene();
 const near=E.near(s),p=E.place(s.inside)||near.p,people=s.inside?[]:E.nearbyStreet(s,acc);
 $('zoomControls').hidden=!!s.inside;const pending=E.pendingSocial(s).length;$('phoneBtn').textContent='연락처'+(pending?' · '+pending:'');$('date').textContent=E.date(s)+' · '+E.clock(s);
 $('location').replaceChildren(node('strong',s.inside?p.name:districtAt(s.x,s.y).name),node('small',s.inside?(roomScene()?.label||p.es):destination?'목적지: '+E.place(destination).name:'Cádiz · '+districtAt(s.x,s.y).es));
 $('action').textContent=s.inside?'활동 / 대화':people.length?(near.d<14||people.length>1?'주변 상호작용':((Number.isFinite(s.streetGreetings?.[people[0].id])&&s.minute-s.streetGreetings[people[0].id]<=2)?'답하기 · ':'대화 · ')+people[0].n.name):near.d<14?'들어가기 · '+p.name:'가까이 이동';
 $('action').disabled=!s.inside&&!people.length&&near.d>=14&&!busOrigin();
 $('hint').textContent=s.inside?'활동 버튼에서 대화하거나 밖으로 나갈 수 있어요':people.length?'근처 인물과 대화할 수 있습니다':busOrigin()?'버스정류장 · 지도에서 목적지 선택':autoWalk?'목적지로 이동 중 · 조이스틱으로 중단':'조이스틱 / WASD · E 상호작용';
}
function panel(title,type){autoWalk=false;panelType=type;keys.clear();joy=[0,0];$('stick').style.transform='';const el=$('panel');el.hidden=false;el.dataset.kind=type;syncScene();const head=node('div',undefined,'panelHead');head.append(node('h2',title),button('닫기 ×',closePanel));el.replaceChildren(head);return el;}
function closePanel(){$('panel').hidden=true;panelType='';update();}
function enterVenue(id){
 if(!E.enter(s,id)){notify('개인 주거지는 약속 후 방문할 수 있습니다.');return;}
 delete s.presentationRoom;persist();update();interior();
}
function action(){
 if(active||panelType)return;autoWalk=false;
 if(s.inside){interior();return;}
 const {p,d}=E.near(s),people=E.nearbyStreet(s,acc);
 if(busOrigin()&&!people.length&&d>=14){transit('bus');return;}
 if(people.length===1&&d>=14){startTalk(people[0].id,false,true);return;}
 if(people.length){
  const el=panel('주변 상호작용','street'),grid=node('div',undefined,'cards');
  for(const a of people){const t=node('div',undefined,'tile');t.append(node('strong',a.n.name),node('small',a.activity),button(Number.isFinite(s.streetGreetings?.[a.id])&&s.minute-s.streetGreetings[a.id]<=2?'인사에 답하기':'말 걸기',()=>startTalk(a.id,false,true)));grid.append(t);}
  if(E.availableGroup(s,true,acc))grid.append(button('함께 이야기하기',()=>startGroup(true)));
  if(busOrigin())grid.append(button('버스정류장',()=>transit('bus')));
  if(d<14){const t=node('div',undefined,'tile');t.append(node('strong',p.name),button('들어가기',()=>enterVenue(p.id)));grid.append(t);}
  el.append(grid);return;
 }
 if(d<14)enterVenue(p.id);
}
function interior(){const p=E.place(s.inside);if(!p)return;const el=panel(p.name,'interior'),grid=node('div',undefined,'cards');
 const scenes=venueScenes(p.id);
 if(scenes.length>1){const rooms=node('div',undefined,'roomChoices');rooms.append(node('small','대화 공간'));
 for(const room of scenes){const b=button(room.label,()=>{s.presentationRoom={venue:p.id,id:room.id};persist();update();interior();});b.dataset.selected=String(roomScene()?.id===room.id);b.setAttribute?.('aria-pressed',b.dataset.selected);rooms.append(b);}
 el.append(rooms);}
 const present=NPCS.filter(n=>E.npcLocation(s,n.id)===p.id);for(const n of present){const t=node('div',undefined,'tile');t.append(node('strong',n.name),node('small',E.npcStatus(s,n.id).role+' · '+E.npcStatus(s,n.id).activity),button('말 걸기',()=>startTalk(n.id)));grid.append(t);}if(E.availableGroup(s))grid.append(button('함께 이야기하기',()=>startGroup(false)));if(!present.length)grid.append(node('div','현재 만날 수 있는 사람이 없습니다.','tile'));const t=node('div',undefined,'tile');if(p.id==='training'||p.id==='dojo')t.append(button('기본 훈련 · 1시간',()=>{s.training++;E.advance(s,60);persist();update();notify('기본 훈련 완료');interior();}));if(p.id==='home')t.append(button('다음 날 아침까지 쉬기',()=>{E.advance(s,1440-(s.minute%1440)+480);persist();update();interior();}));t.append(button('30분 기다리기',()=>{E.advance(s,30);persist();update();interior();}),button('밖으로 나가기',()=>{E.exit(s);delete s.presentationRoom;persist();closePanel();}));grid.append(t);el.append(grid);}
function setDestination(id){const p=E.place(id);if(!p)return;destination=id;const start=s.inside?E.place(s.inside).door:[s.x,s.y];route=findRoute(start,p.door);autoWalk=false;}
function startRoute(){if(!destination)return;if(s.inside){E.exit(s);delete s.presentationRoom;}setDestination(destination);if(!route.length){notify('이동 가능한 경로를 찾지 못했습니다.');return;}autoWalk=true;closePanel();persist();}
// Stops share existing verified venue entrances; no private-home teleport.
const BUS_STOPS=['school','market','park','beach','training','stadium','victoriaBeach','plaza','gate'];
function busOrigin(){return !s.inside&&BUS_STOPS.map(id=>E.place(id)).find(p=>p&&E.dist([s.x,s.y],p.door)<18);}
function busTravel(id){const from=busOrigin(),to=E.place(id);if(!from||!to||!BUS_STOPS.includes(id)||id===from.id||!E.walkable(...to.door))return false;
 const minutes=Math.max(5,Math.ceil(E.dist(from.door,to.door)/25));if(!E.advance(s,minutes))return false;
 [s.x,s.y]=to.door;destination=null;route=[];autoWalk=false;persist();closePanel();notify('버스 이동 · '+minutes+'분');return true;}
function transit(id='bus'){
 transitScene=TRANSIT_SCENES.some(x=>x.id===id)?id:'bus';
 const selected=TRANSIT_SCENES.find(x=>x.id===transitScene),el=panel(selected.label,'transit'),tabs=node('div',undefined,'roomChoices');
 for(const t of TRANSIT_SCENES){const b=button(t.label,()=>transit(t.id));b.dataset.selected=String(t.id===transitScene);b.setAttribute?.('aria-pressed',b.dataset.selected);tabs.append(b);}el.append(tabs);
 const tile=node('div',undefined,'tile');
 if(transitScene==='bus'){const from=busOrigin();tile.append(node('strong',from?from.name+' 정류장':'시내 버스'),node('small',from?'지도에서 다른 정류장으로 이동할 수 있습니다.':'버스 이동은 정류장 근처에서 가능합니다.'),button('카디스 지도',map));}
 else tile.append(node('strong','교통시설 미리보기'),node('small','도시 간 이동은 향후 확장됩니다. 지금은 이동할 수 없습니다.'),button('카디스 지도',map));
 el.append(tile);
}
function map(){
 const el=panel('카디스 지도 · 2018','map'),layout=node('div',undefined,'mapLayout'),c=node('canvas');c.id='mapCanvas';layout.append(c);
 const side=node('div',undefined,'mapSide'),selected=node('div',undefined,'mapSelected'),list=node('div',undefined,'mapList');
 function refresh(){selected.replaceChildren();if(destination){const p=E.place(destination);const pts=[[s.x,s.y],...route],length=pts.slice(1).reduce((sum,q,i)=>sum+E.dist(pts[i],q),0);selected.append(node('strong',p.name),node('small',p.es+(p.fictional?' · 창작 장소':'')+' · '+(route.length?Math.ceil(length/46)+'초 내외':'경로 없음')),button('길 따라 이동',startRoute,route.length===0),...(busOrigin()&&BUS_STOPS.includes(p.id)&&busOrigin().id!==p.id?[button('버스 이동',()=>busTravel(p.id))]:[]),button('직접 이동',()=>{closePanel();notify('목적지: '+p.name);}),button('경로 해제',()=>{destination=null;autoWalk=false;route=[];refresh();}));}else{selected.append(node('strong','목적지 선택'),node('small','지도 핀이나 장소 목록에서 선택'));}for(const btn of list.querySelectorAll('button'))btn.classList.toggle('selected',btn.dataset.place===destination);drawMap(c,s,route,destination);}
 for(const district of DISTRICTS){const items=PLACES.filter(p=>districtAt(...p.door).id===district.id);if(!items.length)continue;list.append(node('div',district.name,'districtTitle'));for(const p of items){const btn=button(p.name,()=>{setDestination(p.id);refresh();});btn.dataset.place=p.id;list.append(btn);}}
 side.append(selected,list,button('교통시설',()=>transit('bus')),node('small','실제 지형을 참고한 축약 도시 · 주거지·학교·도심 연습장은 창작 위치','mapNote'));layout.append(side);el.append(layout);
 c.addEventListener('click',e=>{const r=c.getBoundingClientRect(),id=mapHit(e.clientX-r.left,e.clientY-r.top);if(id){setDestination(id);refresh();}});
 if(destination&&!autoWalk)setDestination(destination);requestAnimationFrame(refresh);
}
function contacts(){const el=panel('연락처 · 관계','contacts'),grid=node('div',undefined,'cards');
 const incoming=E.pendingSocial(s);if(incoming.length){
  el.append(node('h3','새 연락 · '+incoming.length));
  for(const i of incoming){
   const t=node('div',undefined,'tile'),name=E.npc(i.npc).name;
   t.append(node('strong',name+' · '+(i.kind==='invite'?'만남 제안':'안부 메시지')),node('small',i.kind==='invite'?E.date({minute:i.when})+' '+E.clock({minute:i.when})+' · '+E.place(i.place).name:'잘 지내는지 궁금해서 연락했어.'),
    button(i.kind==='invite'?'수락':'답장 보내기',()=>{if(E.answerProposal(s,i.id,true)){persist();notify(i.kind==='invite'?'약속을 잡았습니다.':'답장을 보냈습니다.');contacts();}else notify('일정이 바뀌어 지금은 수락하기 어렵습니다.');}),
    button('정중히 거절',()=>{if(E.answerProposal(s,i.id,false)){persist();contacts();}}));el.append(t);
  }
 }
 for(const n of NPCS){const known=s.met.includes(n.id),t=node('div',undefined,'tile');t.append(node('strong',known?n.name:'아직 만나지 않은 인물'),node('small',known?E.npcStatus(s,n.id).role+' · 친밀도 '+s.relations[n.id]:'직접 만나 연락처를 얻으세요.'));if(known){const status=E.npcStatus(s,n.id);t.append(node('small',({cadiz:'카디스',paris:'파리',madrid:'마드리드'}[status.city]||status.city)+' · '+status.activity));const rel=E.relation(s,n.id,'player');t.append(node('small','신뢰 '+Math.round(rel.trust)+' · 존중 '+Math.round(rel.respect)+' · '+(rel.conflict>=20?'갈등 있음':rel.conflict>=5?'다소 서먹함':'관계 안정')));const bar=node('div',undefined,'bar'),i=node('i');i.style.width=s.relations[n.id]+'%';bar.append(i);t.append(bar,button('전화하기',()=>startTalk(n.id,true)),button('약속 잡기',()=>appointment(n.id)));}grid.append(t);}el.append(grid);}
function journal(){const el=panel('생활 기록','journal');el.append(node('h3','이벤트 · '+s.completed.length+'개 완료'),...s.journal.map(j=>node('div',j.chapter+' · '+j.title,'tile')),node('h3','기억'),...s.memories.map(m=>node('div',E.npc(m.npc).name+' · '+m.text,'tile')),node('h3','약속'));for(const a of s.appointments){const t=node('div',undefined,'tile');t.append(node('strong',E.npc(a.npc).name+' · '+E.place(a.place).name),node('small',E.date({minute:a.at})+' '+E.clock({minute:a.at})+' · '+({pending:'예정',done:'완료',missed:'놓침',cancelled:'취소'}[a.status])));if(a.status==='pending')t.append(button('취소',()=>{E.cancelAppointment(s,a.id);persist();journal();}));el.append(t);}el.append(node('h3','인물 생애 기록'),...s.life.events.filter(e=>s.met.includes(e.npc)).map(e=>node('div',E.date({minute:e.at})+' · '+E.npc(e.npc).name+' · '+e.detail,'tile')));el.append(node('h3','저장'),button('지금 저장',()=>notify(E.save(s,localStorage)?'저장 완료':'저장 실패')),button('처음부터 시작',()=>{if(confirm('LIFE 전용 저장을 초기화할까요?')){s=E.newState();persist();closePanel();}}));}
function appointment(id){const el=panel(E.npc(id).name+' · 약속','appointment');const where=node('select'),when=node('select');for(const p of PLACES.filter(p=>!p.private||p.id==='home'||p.owner===id||(['angelina','cc'].includes(id)&&p.id==='davidHome'))){const o=node('option',p.name);o.value=p.id;where.append(o);}where.value='cafe';for(let i=0;i<3;i++)for(const h of [10,14,17,19]){const at=(E.day(s)+i)*1440+h*60;if(at<s.minute+30||!E.canSchedule(s,id,at))continue;const o=node('option',E.date({minute:at})+' '+E.clock({minute:at}));o.value=at;when.append(o);}const l=node('label','장소');l.append(where);const t=node('label','시간');t.append(when);const grid=node('div',undefined,'cards');if(!when.options.length)grid.append(node('small','앞으로 3일간 가능한 시간이 없습니다.'));grid.append(l,t,button('약속 확정',()=>{if(E.book(s,id,where.value,Number(when.value))){persist();notify('약속을 잡았습니다.');journal();}else {persist();notify(({hesitant:'아직 만나기 어렵다고 답했습니다.',conflict:'최근 관계 때문에 만남을 망설입니다.',busy:'현재 일정이 바쁩니다.',schedule:'친밀도, 일정 또는 지역을 확인하세요.'})[E.lastDecision(s,id)?.reason]||'현재 약속을 잡기 어렵습니다.');}},!when.options.length));el.append(grid);}
function bubble(who,line,speaker){const b=node('div',undefined,'bubble '+who);b.append(node('small',who==='npc'?E.npc(speaker||active.npc).name:who==='system'?'대화 방침':'도현'),document.createTextNode(line));$('transcript').append(b);$('transcript').scrollTop=$('transcript').scrollHeight;}
function showDialogue(d){
 active=d;$('dialog').hidden=false;$('dialog').classList.toggle('vn',d.channel!=='phone');
 const venue=d.venue||s.inside;
 const room=resolveVenueScene(venue,d.presentationScene||(s.inside===venue?currentRoom():null),d.group?{}:{npc:d.npc,activity:E.npcStatus(s,d.npc)?.activity});
 if(d.channel==='in-person'&&room)d.presentationScene=room.id;
 const bg=dialogueBackground(d.channel,venue,d.presentationScene);
 $('dialog').style.backgroundImage=bg?'linear-gradient(90deg,#102b3426,#102b3408), '+sceneImage(bg):'';
 $('sceneLabel').textContent=d.channel==='phone'?'전화':(E.place(venue)?.name||'카디스 거리')+(d.channel==='in-person'&&room?.label?' · '+room.label:'');
 $('speaker').textContent=E.npc(d.npc).name;$('topic').textContent=d.title;
 renderDialogue();
}
let displayedSession=null,displayedCount=0,autoTimer=0,autoDialogue=true;
function drawDialogueFace(){if(!active)return;const line=active.transcript.slice(0,displayedCount).findLast(l=>l.who==='npc');const id=line?.speaker||active.npc;$('speaker').textContent=E.npc(id).name;portrait($('face'),E.npc(id),displayedExpression(active.transcript,displayedCount),E.npcStatus(s,id)?.phase,active.channel!=='phone');}
function renderDialogue(advanceLine=false){
 const d=active;if(!d)return;
 $('topic').textContent=d.title;
 clearTimeout(autoTimer);
 const vn=d.channel!=='phone',sequential=vn||d.policy;
 if(displayedSession!==d){displayedSession=d;autoDialogue=true;displayedCount=sequential?(d.displayed||1):d.transcript.length;}else if(!sequential)displayedCount=d.transcript.length;else if(advanceLine)displayedCount++;
 displayedCount=Math.min(displayedCount,d.transcript.length);d.displayed=displayedCount;persist();drawDialogueFace();
 $('transcript').replaceChildren();for(const l of (vn?d.transcript.slice(displayedCount-1,displayedCount):d.transcript.slice(0,displayedCount)))bubble(l.who,l.text,l.speaker);
 const controls=$('choices');controls.replaceChildren();const stamp=E.dialogueToken(d);
 if(sequential&&displayedCount<d.transcript.length){
  controls.append(button('계속 ▶',()=>renderDialogue(true)));
  if(d.policy){controls.append(button(autoDialogue?'자동 진행 일시정지':'자동 진행',()=>{autoDialogue=!autoDialogue;renderDialogue();}));
   if(autoDialogue&&!isPortrait()){const l=d.transcript[displayedCount-1];autoTimer=setTimeout(()=>{if(active===d&&!isPortrait())renderDialogue(true);},Math.min(4600,Math.max(1300,(l?.text?.length||0)*65+500)));}}
  return;
 }
 for(const [i,c] of E.dialogueChoices(d).entries())controls.append(button(c.text,()=>{
  if(active!==d)return;
  const result=E.stepDialogue(s,i,stamp);if(!result)return;
  persist();update();renderDialogue(true);
 }));
 controls.append(button('대화 종료'+(d.delta?' · 친밀도 '+(d.delta>0?'+':'')+d.delta:''),closeDialog));
 if(d.phase==='end'&&d.appointment)controls.append(button('장소와 시간 선택',()=>{const id=d.npc;closeDialog();appointment(id);}));
 $('transcript').scrollTop=$('transcript').scrollHeight;
}
function startGroup(street=false){const d=E.beginGroupDialogue(s,street,acc);if(!d)return notify('지금 함께 이야기할 수 없습니다.');autoWalk=false;keys.clear();joy=[0,0];$('stick').style.transform='';closePanel();showDialogue(d);persist();}
function startTalk(id,phone=false,street=false){
 const d=E.beginConversation(s,id,phone,street,acc);
 if(!d){persist();notify(({busy:'지금은 통화할 수 없다고 답했습니다.',hesitant:'지금은 이야기하기 어렵다고 답했습니다.',conflict:'최근 관계 때문에 대화를 망설입니다.'})[phone?E.lastDecision(s,id)?.reason:null]||'현재 대화할 수 없습니다.');return;}
 autoWalk=false;keys.clear();joy=[0,0];$('stick').style.transform='';closePanel();showDialogue(d);persist();
}
function closeDialog(){clearTimeout(autoTimer);E.closeDialogue(s);$('dialog').hidden=true;active=null;displayedSession=null;displayedCount=0;persist();update();}

$('zoomOut').onclick=()=>adjustZoom(-.18);$('zoomIn').onclick=()=>adjustZoom(.18);$('closeDialog').onclick=closeDialog;$('mapBtn').onclick=()=>{if(!active)map();};$('phoneBtn').onclick=()=>{if(!active)contacts();};$('journalBtn').onclick=()=>{if(!active)journal();};$('waitBtn').onclick=()=>{if(active||panelType)return;E.advance(s,60);persist();update();notify('한 시간이 지났습니다.');};$('action').onclick=action;
$('dialog').addEventListener('click',e=>{if(canAdvanceOnTap(e,active,displayedCount,isPortrait()))renderDialogue(true);});
for(const ev of ['gesturestart','gesturechange','gestureend','dblclick'])addEventListener(ev,e=>e.preventDefault(),{passive:false});
addEventListener('touchstart',e=>{if(e.touches.length>1)e.preventDefault();},{passive:false});
const joystick=$('joystick');function pointer(e){const r=joystick.getBoundingClientRect(),x=e.clientX-r.left-r.width/2,y=e.clientY-r.top-r.height/2,lim=r.width*.32,m=Math.max(lim,Math.hypot(x,y));joy=[x/m,y/m];$('stick').style.transform='translate('+joy[0]*lim+'px,'+joy[1]*lim+'px)';}
joystick.addEventListener('pointerdown',e=>{pid=e.pointerId;joystick.setPointerCapture(pid);pointer(e);});joystick.addEventListener('pointermove',e=>{if(e.pointerId===pid)pointer(e);});for(const ev of ['pointerup','pointercancel','lostpointercapture'])joystick.addEventListener(ev,e=>{if(e.pointerId===pid){pid=null;joy=[0,0];$('stick').style.transform='';}});
addEventListener('keydown',e=>{const k=e.key.toLowerCase();if(isPortrait())return;if(['arrowup','arrowdown','arrowleft','arrowright','w','a','s','d','e'].includes(k)&&!['SELECT','INPUT'].includes(e.target.tagName)){e.preventDefault();keys.add(k);if(k==='e'&&!e.repeat)action();}if(k==='escape'){if(active)closeDialog();else closePanel();}});addEventListener('keyup',e=>keys.delete(e.key.toLowerCase()));addEventListener('blur',()=>{keys.clear();joy=[0,0];$('stick').style.transform='';persist();});addEventListener('pagehide',persist);
let width=1,height=1,ratio=1;function resize(){const r=world.getBoundingClientRect();width=r.width;height=r.height;ratio=Math.min(devicePixelRatio||1,2);world.width=width*ratio;world.height=height*ratio;if(active){if(isPortrait())clearTimeout(autoTimer);else renderDialogue();}if(panelType==='map')drawMap($('mapCanvas'),s,route,destination);}
await ready;document.querySelector('#loading').hidden=true;addEventListener('resize',resize);resize();update();if(s.dialogueSession)showDialogue(s.dialogueSession);
let last=performance.now(),updated=0,streetChecked=0,savedDay=E.day(s),lastSavedMinute=s.minute;
function loop(now){
 if(isPortrait()){last=now;keys.clear();joy=[0,0];requestAnimationFrame(loop);return;}
 const dt=Math.min(.07,(now-last)/1000);last=now;motion={dir,moving:false,frame:Math.floor(motionClock*6)%2};
 if(!active&&!panelType&&!s.inside){
  let x=joy[0]+(keys.has('d')||keys.has('arrowright')?1:0)-(keys.has('a')||keys.has('arrowleft')?1:0),y=joy[1]+(keys.has('s')||keys.has('arrowdown')?1:0)-(keys.has('w')||keys.has('arrowup')?1:0),mag=Math.max(1,Math.hypot(x,y));x/=mag;y/=mag;
  let dx=0,dy=0;
  if(Math.abs(x)+Math.abs(y)>.08){autoWalk=false;[dx,dy]=screenDelta(x,y,64*dt);}
  else if(autoWalk&&route.length){const target=route[0],d=E.dist([s.x,s.y],target),step=Math.min(d,dt*46);if(d<.8){route.shift();if(!route.length){autoWalk=false;notify('목적지에 도착했습니다.');update();}}else{dx=(target[0]-s.x)*step/d;dy=(target[1]-s.y)*step/d;}}
  if(dx||dy){const before=[s.x,s.y];if(E.move(s,dx,dy)&&E.dist(before,[s.x,s.y])>.001){
   const [sx,sy]=project(s.x-before[0],s.y-before[1]);dir=(Math.round(Math.atan2(sx,sy)/(Math.PI/4))+8)%8;motionClock+=dt;motion={dir,moving:true,frame:Math.floor(motionClock*6)%2};acc+=dt;if(now-updated>150){update();updated=now;}moveTime+=dt;if(moveTime>3){persist();moveTime=0;}
  }else if(autoWalk){autoWalk=false;notify('장애물 때문에 이동을 중단했습니다.');update();}}
 }
 if(!active&&!panelType){streetClock+=dt;if(!motion.moving)acc+=dt/5;if(acc>=1){E.advance(s,1);acc-=1;update();if(E.day(s)!==savedDay||s.minute-lastSavedMinute>=10){persist();savedDay=E.day(s);lastSavedMinute=s.minute;}}}
 if(!active&&!panelType&&!s.inside&&now-streetChecked>250){streetChecked=now;update();const greeting=E.pollGreeting(s,acc);if(greeting){notify(greeting.text);persist();}}
 g.setTransform(ratio,0,0,ratio,0,0);if(s.inside){if($('venueScene').hidden)drawInterior(g,width,height,s);}else if(panelType!=='transit')drawWorld(g,width,height,s,motion,route,acc,streetClock);requestAnimationFrame(loop);
}
requestAnimationFrame(loop);




