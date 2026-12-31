// Visual-only scene selection and white-matte sprite compositing.
// Backgrounds are project Drive CGs plus newly generated game scenes.
const street='BG014_city_street.webp';
export const VENUE_BACKGROUNDS=Object.freeze({
 home:'BG_HIO_LIVING.webp',ccHome:'BG_home_living.webp',inesHome:'BG_INES_LIVING.webp',davidHome:'BG_DAVID_LIVING.webp',
 dojo:'BG_dojo.webp',school:'BG_school_classroom.webp',cafe:'BG001_cafe.webp',market:'BG_market.webp',
 park:'BG005_park.webp',alameda:'BG005_park.webp',beach:'BG006_beach.webp',santaBeach:'BG006_beach.webp',
 victoriaBeach:'BG006_beach.webp',cortadura:'BG006_beach.webp',training:'BG015_football_training_ground.webp',
 stadium:'BG020_stadium_stands.webp',cathedral:'BG_cathedral.webp',plaza:'BG_plaza.webp',gate:'BG_gate.webp',port:'BG_port.webp',sanAntonio:'BG_san_antonio.webp',flower:'BG_flower.webp'
});
// A subscene changes presentation, not the engine venue, NPC availability or rewards.
const scene=(id,label,file)=>Object.freeze({id,label,file});
const clubRooms=Object.freeze([scene('manager','감독실','BG_CLUB_MANAGER.webp'),scene('coach','코치실','BG_CLUB_COACH.webp'),scene('lounge','선수 휴게실','BG_CLUB_LOUNGE.webp'),scene('locker','라커룸','BG_CLUB_LOCKER.webp')]);
const SCENES=Object.freeze({
 home:Object.freeze([scene('living','거실',VENUE_BACKGROUNDS.home),scene('kitchen','주방 · 식당','BG_HIO_KITCHEN.webp'),scene('bedroom','도현의 방','BG_HIO_BEDROOM.webp')]),
 davidHome:Object.freeze([scene('living','거실',VENUE_BACKGROUNDS.davidHome)]),
 inesHome:Object.freeze([scene('living','거실',VENUE_BACKGROUNDS.inesHome)]),
 school:Object.freeze([scene('classroom','교실',VENUE_BACKGROUNDS.school),scene('hallway','복도','BG_SCHOOL_HALLWAY.webp'),scene('yard','운동장','BG_SCHOOL_YARD.webp'),scene('gate','정문','BG_SCHOOL_GATE.webp')]),
 training:Object.freeze([scene('field','연습장',VENUE_BACKGROUNDS.training),...clubRooms]),
 stadium:Object.freeze([scene('stands','경기장',VENUE_BACKGROUNDS.stadium),...clubRooms])
});
export const TRANSIT_SCENES=Object.freeze([
 scene('bus','버스정류장','BG_BUS_STOP.webp'),scene('train','카디스 기차역','BG_TRAIN_STATION.webp'),scene('airport','지역공항','BG_AIRPORT.webp')
]);
export function venueScenes(venue){return SCENES[venue]|| (Object.hasOwn(VENUE_BACKGROUNDS,venue)?[scene('default','',VENUE_BACKGROUNDS[venue])]:[]);}
export function resolveVenueScene(venue,selected,context={}){
 const scenes=venueScenes(venue);if(!scenes.length)return null;
 const requested=scenes.find(x=>x.id===selected);if(requested)return requested;
 const activity=String(context.activity||''),npc=context.npc;
 let preferred;
 if(venue==='home'&&/식사|점심/.test(activity))preferred='kitchen';
 else if(venue==='school'&&/점심|자율활동/.test(activity))preferred='hallway';
 else if(['training','stadium'].includes(venue)){
  if(/구단 업무/.test(activity))preferred=npc==='guillermo'?'manager':'coach';
  else if(/훈련 휴식|점심|회복/.test(activity))preferred='lounge';
  else if(/훈련 정리/.test(activity))preferred='locker';
 }
 return scenes.find(x=>x.id===preferred)||scenes[0];
}
export function dialogueBackground(channel,venue,selected,context={}){
 return channel==='phone'?null:channel==='street'?street:resolveVenueScene(venue,selected,context)?.file||street;
}
export const isPortrait=()=>globalThis.matchMedia?.('(orientation: portrait)')?.matches===true;
export function canAdvanceOnTap(event,active,displayed,portrait=false){
 return !!active&&!portrait&&(active.channel!=='phone'||!!active.policy)&&displayed<active.transcript.length
  && !event.target?.closest?.('button,a,input,select,textarea,label,[role="button"]')
  && !['BUTTON','A','INPUT','SELECT','TEXTAREA','LABEL'].includes(event.target?.tagName);
}
// Existing 400x550 atlas cells contain white paper margins, sometimes a thin
// collage border. Remove light neutral pixels connected to the perimeter only;
// keep enclosed whites (shirts, eyes). Isolate the largest visible component
// to reject detached collage borders. Native alpha images are left intact.
export function mattePortrait(pixels,w,h,{threshold=235}={}){
 const n=w*h,seen=new Uint8Array(n),queue=new Int32Array(n);
 let hasAlpha=false;for(let p=0;p<n;p++)if(pixels[p*4+3]<240){hasAlpha=true;break;}
 let tail=0,head=0;
 const pale=p=>{const i=p*4,r=pixels[i],g=pixels[i+1],b=pixels[i+2];return Math.min(r,g,b)>=threshold&&Math.max(r,g,b)-Math.min(r,g,b)<=13;};
 function enqueue(p){if(!seen[p]&&pale(p)){seen[p]=1;queue[tail++]=p;}}
 function adjacent(p,fn){const x=p%w,y=Math.floor(p/w);if(x)fn(p-1);if(x+1<w)fn(p+1);if(y)fn(p-w);if(y+1<h)fn(p+w);}
 if(!hasAlpha){
  for(let x=0;x<w;x++){enqueue(x);enqueue((h-1)*w+x);}
  for(let y=0;y<h;y++){enqueue(y*w);enqueue(y*w+w-1);}
  while(head<tail)adjacent(queue[head++],enqueue);
  for(let p=0;p<n;p++)if(seen[p])pixels[p*4+3]=0;
  // Keep the dominant connected figure. This removes separator lines and dust.
  seen.fill(0);let best=[];
  for(let p=0;p<n;p++){
   if(seen[p]||!pixels[p*4+3])continue;
   head=0;tail=0;seen[p]=1;queue[tail++]=p;
   while(head<tail)adjacent(queue[head++],q=>{if(!seen[q]&&pixels[q*4+3]){seen[q]=1;queue[tail++]=q;}});
   if(tail>best.length)best=Array.from(queue.subarray(0,tail));
  }
  if(best.length){
   seen.fill(0);for(const p of best)seen[p]=1;for(let p=0;p<n;p++)if(!seen[p])pixels[p*4+3]=0;
   // A sheet separator can touch the figure at its bottom. Reject only
   // sparse outer columns, retaining real limbs and hair inside the silhouette.
   const cols=new Uint16Array(w);for(const p of best)cols[p%w]++;
   const dense=Math.max(2,Math.ceil(h*.025));let lo=0,hi=w-1;
   while(lo<hi&&cols[lo]<dense)lo++;while(hi>lo&&cols[hi]<dense)hi--;
   if(hi-lo>w*.1)for(const p of best)if(p%w<lo-2||p%w>hi+2)pixels[p*4+3]=0;
  }
  // Suppress bright fringe left by white-backed JPEG/WebP antialiasing.
  // Evaluate against a snapshot so only the first two silhouette pixels change.
  for(let p=0;p<n;p++)seen[p]=pixels[p*4+3]>0?1:0;
  for(let p=0;p<n;p++){
   if(!seen[p])continue;const i=p*4,r=pixels[i],g=pixels[i+1],b=pixels[i+2],light=Math.min(r,g,b);
   if(light<185||Math.max(r,g,b)-light>20)continue;
   let edge=0;adjacent(p,q=>{if(!seen[q])edge=1;});
   if(!edge)adjacent(p,q=>{adjacent(q,j=>{if(!seen[j])edge=2;});});
   if(edge){const strength=edge===1?1:.55;pixels[i+3]=Math.round(255*(1-strength*Math.min(1,(light-185)/50)));}
  }
 }
 let left=w,top=h,right=-1,bottom=-1;
 for(let p=0;p<n;p++)if(pixels[p*4+3]>12){const x=p%w,y=Math.floor(p/w);left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);}
 return right>=left?[left,top,right-left+1,bottom-top+1]:null;
}
export function portraitPlacement(viewW,viewH,bounds){
 const [,,w,h]=bounds,scale=Math.min(viewH*.995/h,viewW*.76/w);
 const dw=w*scale,dh=h*scale,center=viewW*.60;
 return [Math.max(0,Math.min(viewW-dw,center-dw/2)),viewH-dh,dw,dh];
}
