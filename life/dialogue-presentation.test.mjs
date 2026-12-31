import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {PLACES} from './city.mjs';
import {dialogueBackground,VENUE_BACKGROUNDS,mattePortrait,portraitPlacement,canAdvanceOnTap,isPortrait,venueScenes,resolveVenueScene,TRANSIT_SCENES} from './dialogue-presentation.mjs';
test('every current venue resolves to a scene, phone has no scene',()=>{
 for(const p of PLACES){assert(VENUE_BACKGROUNDS[p.id],p.id);const file=dialogueBackground('face',p.id);assert.match(file,/\.webp$/);const bytes=readFileSync(new URL('./assets/backgrounds/'+file,import.meta.url));assert.equal(bytes.toString('ascii',8,12),'WEBP',file);}
 assert.equal(dialogueBackground('street','home'),'BG014_city_street.webp');
 assert.equal(dialogueBackground('phone','home'),null);
});
test('perimeter matte is transparent, enclosed white clothing stays opaque',()=>{
 const w=20,h=20,a=new Uint8ClampedArray(w*h*4).fill(255);
 for(let y=4;y<18;y++)for(let x=5;x<15;x++){const p=(y*w+x)*4;a[p]=a[p+1]=a[p+2]=60;}
 for(let y=8;y<14;y++)for(let x=7;x<13;x++){const p=(y*w+x)*4;a[p]=a[p+1]=a[p+2]=255;}
 assert.deepEqual(mattePortrait(a,w,h),[5,4,10,14]);
 assert.equal(a[3],0);assert.equal(a[(10*w+10)*4+3],255);
 // A very light gi sleeve is not background; the father neutral cell uses a stricter matte.
 const sleeve=new Uint8ClampedArray(w*h*4).fill(255);for(let y=4;y<18;y++)for(let x=5;x<15;x++){const p=(y*w+x)*4;sleeve[p]=sleeve[p+1]=sleeve[p+2]=60;}
 for(let x=10;x<15;x++){const p=(10*w+x)*4;sleeve[p]=sleeve[p+1]=sleeve[p+2]=240;}
 mattePortrait(sleeve,w,h,{threshold:245});assert.equal(sleeve[(10*w+11)*4+3],255);
 const native=new Uint8ClampedArray(16);native.set([255,255,255,255],4);
 assert.deepEqual(mattePortrait(native,2,2),[1,0,1,1]);assert.equal(native[7],255);
});
test('landscape sprite height fills scene even on small landscape phones',()=>{
 for(const [w,h] of [[852,393],[1366,768],[740,360]]){const [x,y,dw,dh]=portraitPlacement(w,h,[80,125,245,299]);assert(dh>=h*.98);assert(y>=0&&x>=0&&x+dw<=w);}
});
test('tap advances pending line only, never selects choice or advances in portrait',()=>{
 const d={channel:'face',transcript:[{},{}]};const tap={target:{tagName:'DIV'}};
 assert(canAdvanceOnTap(tap,d,1));assert(!canAdvanceOnTap(tap,d,2));assert(!canAdvanceOnTap(tap,d,1,true));
 assert(!canAdvanceOnTap({target:{tagName:'BUTTON'}},d,1));assert(!canAdvanceOnTap({target:{closest:()=>({})}},d,1));
 assert(!canAdvanceOnTap(tap,{...d,channel:'phone'},1));assert(canAdvanceOnTap(tap,{...d,channel:'phone',policy:true},1));
 globalThis.matchMedia=()=>({matches:true});assert(isPortrait());delete globalThis.matchMedia;
});

test('all 15 supplied backgrounds are mapped to valid room or transit scenes',()=>{
 const supplied=['BG_HIO_LIVING','BG_HIO_KITCHEN','BG_HIO_BEDROOM','BG_DAVID_LIVING','BG_INES_LIVING','BG_SCHOOL_HALLWAY','BG_SCHOOL_YARD','BG_SCHOOL_GATE','BG_CLUB_MANAGER','BG_CLUB_COACH','BG_CLUB_LOUNGE','BG_CLUB_LOCKER','BG_BUS_STOP','BG_TRAIN_STATION','BG_AIRPORT'];
 const linked=new Set([...PLACES.flatMap(p=>venueScenes(p.id)),...TRANSIT_SCENES].map(x=>x.file));
 for(const id of supplied){const file=id+'.webp';assert(linked.has(file),file);const b=readFileSync(new URL('./assets/backgrounds/'+file,import.meta.url));assert.equal(b.toString('ascii',8,12),'WEBP');}
 assert.equal(resolveVenueScene('home','bedroom').file,'BG_HIO_BEDROOM.webp');
 assert.equal(resolveVenueScene('home','bogus',{activity:'아침 식사'}).file,'BG_HIO_KITCHEN.webp');
 assert.equal(resolveVenueScene('stadium',null,{npc:'guillermo',activity:'구단 업무'}).id,'manager');
 assert.equal(resolveVenueScene('training',null,{npc:'coach',activity:'구단 업무'}).id,'coach');
 assert.equal(resolveVenueScene('training',null,{activity:'훈련 휴식'}).id,'lounge');
 assert.equal(resolveVenueScene('training',null,{activity:'훈련 정리'}).id,'locker');
 assert.equal(dialogueBackground('street','home','bedroom'),'BG014_city_street.webp');
 assert.equal(dialogueBackground('phone','home','bedroom'),null);
});
