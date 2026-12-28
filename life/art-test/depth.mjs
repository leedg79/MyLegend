// Ground contact coordinates of each generated building atlas crop.
// Left, nearest and right corners; measured at the walls' bases, not roof edges.
const BASE=[
 [[8,377],[102,439],[320,388]],
 [[10,332],[134,392],[351,357]],
 [[10,305],[137,365],[339,326]],
 [[3,367],[110,435],[404,367]],
 [[8,338],[102,401],[343,344]],
 [[7,369],[87,433],[329,386]]
];
const SIZES=[[324,440],[369,409],[353,386],[410,437],[357,403],[334,436]];
export const project=(x,z)=>[(x-z)*43,(x+z)*21.5];
const unproject=([x,y])=>({x:x/86+y/43,z:y/43-x/86});
export function buildingGeometry(p){
 const [sw,sh]=SIZES[p.sprite], [l,f,r]=BASE[p.sprite];
 const width=(p.w+p.d)*43*.94, s=width/sw;
 // The visual footprint's center must coincide with its map coordinate.
 const [cx,cy]=project(p.x,p.z), ox=cx-(l[0]+r[0])*s/2, oy=cy-(l[1]+r[1])*s/2;
 const point=([x,y])=>[ox+x*s,oy+y*s];
 const left=point(l),front=point(f),right=point(r),back=point([l[0]+r[0]-f[0],l[1]+r[1]-f[1]]);
 return {x:ox+width/2,y:oy+sh*s,width,height:sh*s,left,front,right,back,polygon:[left,front,right,back].map(unproject)};
}
export function frontDepth(g,x){
 const l=g.left,f=g.front,r=g.right;
 if(x<=l[0])return l[1];
 if(x>=r[0])return r[1];
 const [a,b]=x<f[0]?[l,f]:[f,r];
 return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);
}
export function isInFront(g,x,z){
 const [sx,sy]=project(x,z);
 return sy>=frontDepth(g,sx)-.01;
}
export function hitsBuilding(g,x,z,radius=.2){
 let pos=false,neg=false,min=Infinity;
 for(let i=0;i<4;i++){
  const a=g.polygon[i],b=g.polygon[(i+1)%4],dx=b.x-a.x,dz=b.z-a.z;
  const cross=dx*(z-a.z)-dz*(x-a.x);pos||=cross>1e-8;neg||=cross< -1e-8;
  const t=Math.max(0,Math.min(1,((x-a.x)*dx+(z-a.z)*dz)/(dx*dx+dz*dz)));
  min=Math.min(min,Math.hypot(x-a.x-t*dx,z-a.z-t*dz));
 }
 return !(pos&&neg)||min<radius;
}
export function entrance(g){
 // Front-right facade, where the generated artwork places doors.
 const a=g.polygon[1],b=g.polygon[2],dx=b.x-a.x,dz=b.z-a.z;
 const len=Math.hypot(dx,dz),cx=(a.x+b.x)/2,cz=(a.z+b.z)/2;
 let x=cx-dz/len*.48,z=cz+dx/len*.48;
 if(hitsBuilding(g,x,z,.25)){x=cx+dz/len*.48;z=cz-dx/len*.48;}
 return {x,z};
}
export function orderScene(buildings,actors){
 const sorted=[...buildings].sort((a,b)=>a.geometry.front[1]-b.geometry.front[1]);
 const buckets=Array.from({length:sorted.length+1},()=>[]);
 for(const actor of actors){
  const [x,y]=project(actor.x,actor.z);let lo=0,hi=sorted.length,normal=0;
  sorted.forEach((building,i)=>{
   const g=building.geometry;
   if(y>=g.front[1])normal=i+1;
   if(x<g.x-g.width/2-12||x>g.x+g.width/2+12)return;
   if(y>=frontDepth(g,x)-.01)lo=Math.max(lo,i+1);
   else hi=Math.min(hi,i);
  });
  // When overlapping scenery creates conflicting constraints, prioritize the
  // foreground actor rather than let a facade cover someone standing outside.
  const slot=lo>hi?lo:Math.max(lo,Math.min(hi,normal));
  buckets[slot].push(actor);
 }
 const out=[];for(let i=0;i<buckets.length;i++){
  out.push(...buckets[i].sort((a,b)=>a.x+a.z-b.x-b.z));
  if(i<sorted.length)out.push(sorted[i]);
 }return out;
}
export function obscuresPlayer(g,p,height=73){
 const [x,y]=project(p.x,p.z);
 return x>=g.x-g.width/2-10&&x<=g.x+g.width/2+10&&y>=g.y-g.height&&y-height<g.y&& !isInFront(g,p.x,p.z);
}
