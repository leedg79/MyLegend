import {walkable,dist} from './engine.mjs?v=30';
import {MAP_BOUNDS} from './city.mjs?v=30';
const STEP=5,W=Math.ceil(MAP_BOUNDS.w/STEP)+1,H=Math.ceil(MAP_BOUNDS.h/STEP)+1;
const id=(x,y)=>y*W+x,xy=i=>[i%W,Math.floor(i/W)],world=i=>xy(i).map(a=>a*STEP);
let grid;
function prepare(){if(grid)return;grid=new Uint8Array(W*H);for(let y=0;y<H;y++)for(let x=0;x<W;x++)grid[id(x,y)]=walkable(x*STEP,y*STEP,3.0)?1:0;}
function closest(p){let best=-1,d=Infinity;const x=Math.round(p[0]/STEP),y=Math.round(p[1]/STEP);for(let dy=-3;dy<=3;dy++)for(let dx=-3;dx<=3;dx++){const a=x+dx,b=y+dy;if(a<0||b<0||a>=W||b>=H)continue;const n=id(a,b),dd=dist(p,world(n));if(grid[n]&&dd<d&&clear(p,world(n))){d=dd;best=n;}}return best;}
function clear(a,b){const len=dist(a,b),n=Math.max(1,Math.ceil(len/2));for(let i=0;i<=n;i++)if(!walkable(a[0]+(b[0]-a[0])*i/n,a[1]+(b[1]-a[1])*i/n,i===0||i===n?2.2:3.0))return false;return true;}
class Heap{constructor(){this.a=[]} push(v){let a=this.a,i=a.push(v)-1;while(i){const p=(i-1)>>1;if(a[p][0]<=v[0])break;a[i]=a[p];i=p}a[i]=v} pop(){let a=this.a,top=a[0],last=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let c=i*2+1;if(c+1<a.length&&a[c+1][0]<a[c][0])c++;if(a[c][0]>=last[0])break;a[i]=a[c];i=c}a[i]=last}return top}}
export function findRoute(start,end){
 if(clear(start,end))return [end];prepare();const from=closest(start),to=closest(end);if(from<0||to<0)return [];
 const cost=new Float32Array(grid.length);cost.fill(Infinity);const prev=new Int32Array(grid.length);prev.fill(-1);const done=new Uint8Array(grid.length),heap=new Heap();cost[from]=0;heap.push([0,from]);
 const [tx,ty]=xy(to);while(heap.a.length){const [,u]=heap.pop();if(done[u])continue;done[u]=1;if(u===to)break;
 const [x,y]=xy(u);for(const [dx,dy] of [[1,0],[-1,0],[0,1],[0,-1],[1,1],[-1,1],[1,-1],[-1,-1]]){const nx=x+dx,ny=y+dy;if(nx<0||ny<0||nx>=W||ny>=H)continue;const v=id(nx,ny);if(!grid[v]||done[v]||!clear(world(u),world(v)))continue;const c=cost[u]+Math.hypot(dx,dy);if(c>=cost[v])continue;cost[v]=c;prev[v]=u;heap.push([c+Math.hypot(tx-nx,ty-ny),v]);}}
 if(!done[to])return [];let path=[];for(let n=to;n!==from&&n!==-1;n=prev[n])path.push(world(n));path.push(world(from));path.reverse();path.push(end);
 const result=[];let anchor=start;for(let i=0;i<path.length;){let j=i;while(j+1<path.length&&clear(anchor,path[j+1]))j++;result.push(path[j]);anchor=path[j];i=j+1;}return result;
}

// Reuse the same walkable routes for NPC transit; compute once per venue pair.
const npcRoutes=new Map();
export function routePosition(start,end,progress){
 const key=start.join(',')+'>'+end.join(',');
 if(!npcRoutes.has(key)){
  const path=findRoute(start,end);
  const points=path.length?[start,...path]:[];
  const lengths=points.slice(1).map((p,i)=>dist(p,points[i]));
  if(npcRoutes.size>=256)npcRoutes.delete(npcRoutes.keys().next().value);
  npcRoutes.set(key,{points,lengths,total:lengths.reduce((a,b)=>a+b,0)});
 }
 const {points,lengths,total}=npcRoutes.get(key);
 if(!points.length)return null;
 let d=Math.max(0,Math.min(1,progress))*total;
 for(let i=0;i<lengths.length;i++){
  if(d<=lengths[i]||i===lengths.length-1){
   const f=lengths[i]?Math.min(1,d/lengths[i]):0;
   return [points[i][0]+(points[i+1][0]-points[i][0])*f,points[i][1]+(points[i+1][1]-points[i][1])*f];
  }
  d-=lengths[i];
 }
 return end;
}

