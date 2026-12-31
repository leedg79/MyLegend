import {toWorld,transformPolygon,transformLine} from './geo.mjs?v=30';
import {doorFor} from './projection.mjs?v=30';
// Original compressed gameplay geography, north up. Coordinates are fictional game units.
// Cádiz municipal 2017 tourist map is used as a geographic guide only.
// Old city NW, Puerta de Tierra at the neck, Victoria and Carranza southeast.
export const MAP_BOUNDS={w:760,h:1120};
const GEO_LAND=[[52,136],[70,78],[115,37],[191,20],[280,33],[340,53],[398,101],[435,151],[440,214],[405,265],[430,305],[470,352],[505,414],[525,465],[567,495],[607,555],[645,620],[674,710],[697,808],[720,909],[743,1014],[738,1090],[624,1090],[590,1005],[552,937],[520,850],[480,779],[453,710],[416,638],[390,568],[358,510],[342,455],[319,402],[302,348],[269,315],[215,311],[168,304],[120,288],[78,257],[48,223],[38,180]];
export const LAND=transformPolygon(GEO_LAND);
export const DISTRICTS=[
 {id:'old',name:'구시가지',es:'Casco antiguo',x:210,y:174},
 {id:'gate',name:'푸에르타 데 티에라',es:'Puerta de Tierra',x:365,y:345},
 {id:'santa',name:'산타 마리아 델 마르',es:'Santa María del Mar',x:430,y:474},
 {id:'victoria',name:'빅토리아 · 신시가지',es:'Playa de la Victoria',x:510,y:663},
 {id:'stadium',name:'라 라구나 · 경기장',es:'La Laguna',x:612,y:855},
 {id:'cortadura',name:'코르타두라',es:'Cortadura',x:665,y:1020}
];
export const districtAt=(x,y)=>y<312?DISTRICTS[0]:y<401?DISTRICTS[1]:y<545?DISTRICTS[2]:y<755?DISTRICTS[3]:y<960?DISTRICTS[4]:DISTRICTS[5];
const R=(n,p,w=12,kind='street')=>({n,p,w,kind});
const GEO_ROADS=[
 R('Paseo de Santa Bárbara',[[78,147],[89,92],[143,59],[210,47],[284,61],[350,91]],13,'coast'),
 R('Alameda Apodaca',[[210,47],[284,61],[350,91],[397,139]],15,'coast'),
 R('Calle Ancha',[[102,131],[154,131],[218,131],[282,131],[352,131],[394,139]],14),
 R('Calle de la Rosa',[[78,209],[145,209],[218,209],[282,209],[347,209],[411,205]],12),
 R('Calle Hospital de Mujeres',[[95,254],[145,259],[218,259],[282,259],[347,251]],12),
 R('Calle Sagasta',[[145,64],[145,131],[145,209],[145,259],[168,280]],12),
 R('Calle de la Torre',[[218,53],[218,131],[218,209],[218,259],[218,292]],12),
 R('Calle San Francisco',[[282,61],[282,131],[282,209],[282,259],[306,291]],13),
 R('Paseo de Canalejas',[[350,91],[397,139],[411,205],[390,259],[386,304],[400,346]],16,'coast'),
 R('Campo del Sur',[[78,209],[95,254],[168,280],[218,292],[272,296],[306,291],[342,318],[368,365]],14,'coast'),
 R('Puerta de Tierra',[[342,318],[386,304],[400,346],[407,388]],19,'main'),
 R('Avenida de Andalucía',[[400,346],[407,388],[430,435],[460,484],[480,545],[515,605],[548,661],[577,717],[603,775],[632,833],[661,895],[683,960],[697,1040]],25,'main'),
 R('Paseo Marítimo',[[368,365],[376,410],[390,462],[420,521],[442,578],[470,636],[494,696],[522,752],[548,813],[574,873],[601,934],[626,994],[650,1050]],16,'coast'),
 R('Avenida de la Bahía',[[452,376],[476,441],[491,486],[535,542],[560,602],[591,660],[618,720],[648,780],[680,843],[700,908],[716,980]],17,'main'),
 ...[[407,388,376,410,452,376],[430,435,390,462,476,441],[460,484,420,521,491,486],[480,545,442,578,535,542],[515,605,470,636,560,602],[548,661,494,696,591,660],[577,717,522,752,618,720],[603,775,548,813,648,780],[632,833,574,873,680,843],[661,895,601,934,700,908],[683,960,626,994,716,980]].map((a,i)=>R(i===8?'Avenida José León de Carranza':'Barrio · '+(i+1),[[a[2],a[3]],[a[0],a[1]],[a[4],a[5]]],12))
];
const street=(r,p)=>({...r,p});
export const ROADS=GEO_ROADS.map(r=>{
 const points=transformLine(r.p);
 if(r.n==='Avenida de Andalucía')return street(r,[[400,346],[400,800],[438,800],[438,908],[400,908],[400,1040]]);
 if(r.n==='Paseo Marítimo')return street(r,[[368,365],[352,365],[352,645],[326,645],[326,942],[352,942],[352,1050]]);
 if(r.n==='Avenida de la Bahía')return street(r,[[452,376],[447,376],[447,800],[438,800],[438,908],[447,908],[447,970]]);
 if(r.n.startsWith('Barrio')||r.n==='Avenida José León de Carranza'){
  const oldY=r.p[1][1],y=oldY===717?770:oldY===775?800:oldY===833?908:oldY===895?935:oldY;const x1=y>=645&&y<=942?326:352,x2=y>=800&&y<=908?438:447;
  return street(r,[[x1,y],[400,y],[x2,y]]);
 }
 if(r.n==='Calle Ancha')return street(r,[[102,131],[394,131],[394,139]]);
 if(r.n==='Calle de la Rosa')return street(r,[[78,209],[411,209],[411,205]]);
 if(r.n==='Calle Hospital de Mujeres')return street(r,[[95,259],[347,259],[347,251]]);
 if(r.n==='Calle Sagasta')return street(r,[[145,64],[145,280],[168,280]]);
 if(r.n==='Calle San Francisco')return street(r,[[282,61],[282,310]]);
 if(r.n==='Campo del Sur')return street(r,[[78,209],[95,254],[168,280],[218,292],[272,292],[272,310],[342,310],[368,365]]);
 if(r.n==='Puerta de Tierra')return street(r,[[342,318],[400,318],[400,388]]);
 return street(r,points);
});
const P=(id,name,es,x,y,w,h,door,opts={})=>({id,name,es,x,y,w,h,door,...opts});
export const PLACES=[
 P('home','도현의 집','Casa de Hio',157,147,36,43,[175,138],{sprite:0,private:true,room:0,fictional:true}),
 P('dojo','태권도장','Dojang',232,148,35,43,[250,138],{sprite:4,room:2,fictional:true}),
 P('school','학교','Instituto',293,147,46,45,[316,138],{sprite:3,fictional:true}),
 P('cafe','카페','Cafetería',156,220,34,30,[173,213],{sprite:1,room:1,fictional:true,bg:'BG001_cafe.webp'}),
 P('market','중앙시장','Mercado Central',230,220,42,31,[250,212],{landmarkArt:3,landmark:true}),
 P('ccHome','동네 주택','Casa del barrio',159,79,38,34,[178,123],{sprite:5,private:true,fictional:true}),
 P('inesHome','이네스의 집','Casa de Inés',235,81,31,32,[250,123],{sprite:0,private:true,owner:'ines',fictional:true}),
 P('davidHome','미쿠 가족의 집','Casa de la familia Micu',355,155,33,39,[371,145],{sprite:5,private:true,owner:'david',fictional:true}),
 P('park','헤노베스 공원','Parque Genovés',86,100,43,55,[101,158],{open:true,kind:'park',bg:'BG005_park.webp'}),
 P('beach','라 칼레타 해변','Playa de la Caleta',44,179,45,67,[89,209],{open:true,kind:'beach',bg:'BG006_beach.webp'}),
 P('cathedral','카디스 대성당','Catedral de Cádiz',288,267,44,35,[309,309],{landmark:true,landmarkArt:1}),
 P('plaza','산 후안 데 디오스 광장','Plaza de San Juan de Dios',353,219,42,35,[367,213],{open:true,kind:'plaza'}),
 P('gate','푸에르타 데 티에라','Puerta de Tierra',353,322,45,29,[404,344],{landmark:true,landmarkArt:2}),
 P('training','도심 축구 연습장','Campo de entrenamiento (ficticio)',515,698,48,49,[569,730],{landmarkArt:5,fictional:true}),
 P('stadium','라몬 데 카란사 경기장','Estadio Ramón de Carranza',598,821,76,75,[638,910],{landmark:true,landmarkArt:0,bg:'BG020_stadium_stands.webp'}),
 P('alameda','알라메다 산책로','Alameda Apodaca',290,70,45,27,[314,111],{open:true,kind:'park'}),
 P('port','카디스 항구','Puerto de Cádiz',395,144,24,45,[392,193],{open:true,kind:'port'}),
 P('santaBeach','산타 마리아 델 마르 해변','Playa de Santa María del Mar',357,445,43,64,[399,487],{open:true,kind:'beach'}),
 P('victoriaBeach','빅토리아 해변','Playa de la Victoria',450,632,42,72,[502,682],{open:true,kind:'beach'}),
 P('cortadura','코르타두라 해변','Playa de Cortadura',599,974,41,70,[649,1039],{open:true,kind:'beach'}),
 P('sanAntonio','산 안토니오 광장','Plaza de San Antonio',226,145,0,0,[220,145],{open:true,kind:'plaza'}),
 P('flower','꽃집','Floristería',107,221,28,28,[122,213],{sprite:2,fictional:true})
] ;
// Entrances face the visible street facade rather than the rear wall.
for(const p of PLACES){const [cx]=toWorld(p.x+p.w/2,p.y+p.h/2);p.x=cx-p.w/2;p.door=p.open?toWorld(...p.door):doorFor(p);}
// Larger scenic beach strips follow the coast; they are not independent collision blockers.
const GEO_BEACHES=[[[38,180],[48,223],[78,257],[95,253],[75,208],[65,179]],
 [[319,402],[342,455],[358,510],[390,568],[409,558],[376,499],[359,435],[340,397]],
 [[390,568],[416,638],[453,710],[480,779],[520,850],[552,937],[590,1005],[624,1090],[646,1090],[615,999],[574,925],[541,843],[504,768],[477,704],[439,632],[409,562]]];
export const BEACHES=GEO_BEACHES.map(transformPolygon);
export const pointIn=(x,y,poly=LAND)=>{let yes=false;for(let i=0,j=poly.length-1;i<poly.length;j=i++){const [a,b]=poly[i],[c,d]=poly[j];if((b>y)!==(d>y)&&x<(c-a)*(y-b)/(d-b)+a)yes=!yes;}return yes;};
export function segDist(x,y,a,b){const dx=b[0]-a[0],dy=b[1]-a[1],t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)));return Math.hypot(x-a[0]-t*dx,y-a[1]-t*dy);}
const overlapping=(a,b,pad=0)=>a[0]<b[0]+b[2]+pad&&a[0]+a[2]+pad>b[0]&&a[1]<b[1]+b[3]+pad&&a[1]+a[3]+pad>b[1];
const roadSegs=ROADS.flatMap(r=>r.p.slice(1).map((b,i)=>({a:r.p[i],b,w:r.w})));
const reserved=PLACES.map(p=>[p.x,p.y,p.w,p.h]);
// Dense, deterministic urban fabric with setbacks for sidewalks and venue entrances.
export const BLOCKS=[];
let seed=2018;const rand=()=>((seed=(seed*1664525+1013904223)>>>0)/4294967296);
for(let y=52;y<1080;y+=19)for(let x=57;x<740;x+=19){
 const old=y<315,w=old?13+Math.floor(rand()*6):15+Math.floor(rand()*5),h=old?14+Math.floor(rand()*6):16+Math.floor(rand()*5),xx=x,yy=y,b=[xx,yy,w,h];
 const points=[[xx-6,yy-6],[xx+w+6,yy-6],[xx-6,yy+h+6],[xx+w+6,yy+h+6]];
 if(!points.every(p=>pointIn(...p))||points.some(p=>BEACHES.some(q=>pointIn(...p,q))))continue;
 if(reserved.some(p=>overlapping(b,p,4))||BLOCKS.some(p=>overlapping(b,p,2)))continue;
 if(PLACES.some(p=>p.door[0]>xx-9&&p.door[0]<xx+w+9&&p.door[1]>yy-9&&p.door[1]<yy+h+9))continue;
 const cx=xx+w/2,cy=yy+h/2;if(roadSegs.some(r=>segDist(cx,cy,r.a,r.b)<r.w/2+Math.min(w,h)/2+2))continue;
 const style=rand();
 BLOCKS.push([...b,old?Math.floor(style*6):style<.42?6:style<.66?0:style<.86?5:3]);
}
// Roadside props are cosmetic; their positions stay clear of collision footprints.
export const SCENERY=[];
for(let i=0;i<ROADS.length;i++){
 const road=ROADS[i];if(road.kind!=='coast'&&road.kind!=='main')continue;
 for(let j=1;j<road.p.length;j++){
  const a=road.p[j-1],b=road.p[j],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);
  for(let d=12;d<len-6;d+=38){const x=a[0]+dx*d/len-dy/len*(road.w/2+4),y=a[1]+dy*d/len+dx/len*(road.w/2+4);if(pointIn(x,y)&&!PLACES.some(p=>x>p.x-4&&x<p.x+p.w+4&&y>p.y-4&&y<p.y+p.h+4)&&!BLOCKS.some(p=>x>p[0]-3&&x<p[0]+p[2]+3&&y>p[1]-3&&y<p[1]+p[3]+3))SCENERY.push({x,y,sprite:(j+i)%3===0?0:1});}
 }
}

