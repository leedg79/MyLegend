// The painterly sprites are not symmetric 30°/30° isometric art.
// Median measured base-edge slopes: +0.64 (left face), -0.21 (right face).
// Both ground and interaction use this asymmetric dimetric projection.
export const AXIS=Object.freeze({xx:.78,xy:.50,yx:-.96,yy:.205});
const {xx,xy,yx,yy}=AXIS,det=xx*yy-yx*xy;
export const project=(x,y)=>[xx*x+yx*y,xy*x+yy*y];
export const unproject=(sx,sy)=>[(yy*sx-yx*sy)/det,(-xy*sx+xx*sy)/det];
export const screenDelta=(x,y,speed=1)=>unproject(x*speed,y*speed);
const BASES={
 buildings:[
  [324,440,8,377,102,439,320,388],
  [369,409,10,332,134,392,351,357],
  [353,386,10,305,137,365,339,326],
  [410,437,3,367,110,435,404,367],
  [357,403,8,338,102,401,343,344],
  [334,436,7,369,87,433,329,386]
 ],
 landmarks:[
  [555,451,5,310,182,450,550,328],
  [448,488,3,416,112,487,446,431],
  [463,431,2,382,100,430,461,380],
  [537,417,2,245,207,416,535,288],
  [332,480,3,400,102,479,329,421],
  [541,383,2,222,207,382,538,222]
 ]
};
export function geometry(p){
 const set=p.landmarkArt!==undefined?'landmarks':'buildings',i=p.landmarkArt??p.sprite??0;
 const [sw,sh,lx,ly,fx,fy,rx,ry]=BASES[set][i];
 const src=[[lx,ly],[fx,fy],[rx,ry],[lx+rx-fx,ly+ry-fy]];
 const local=src.map(v=>unproject(...v)),xs=local.map(v=>v[0]),ys=local.map(v=>v[1]);
 const dx=Math.max(...xs)-Math.min(...xs),dy=Math.max(...ys)-Math.min(...ys);
 // Uniformly scale artwork to fit the rectangular reserved plot, without distorting any facade.
 const k=Math.min(p.w/dx,p.h/dy)*.98;
 const [cx,cy]=project(p.x+p.w/2,p.y+p.h/2),ox=cx-(lx+rx)*k/2,oy=cy-(ly+ry)*k/2;
 const screen=src.map(([x,y])=>[ox+x*k,oy+y*k]),polygon=screen.map(v=>unproject(...v));
 return {...p,set,i,cx:ox+sw*k/2,baseY:oy+sh*k,width:sw*k,height:sh*k,left:screen[0],front:screen[1],right:screen[2],back:screen[3],screen,polygon};
}
export function bounds(poly){const xs=poly.map(p=>p[0]),ys=poly.map(p=>p[1]);const x=Math.min(...xs),y=Math.min(...ys);return [x,y,Math.max(...xs)-x,Math.max(...ys)-y];}
export function pointHits(poly,x,y,radius=0){
 let pos=false,neg=false,min=Infinity;for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],dx=b[0]-a[0],dy=b[1]-a[1],cross=dx*(y-a[1])-dy*(x-a[0]);pos||=cross>1e-8;neg||=cross< -1e-8;const t=Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/(dx*dx+dy*dy)));min=Math.min(min,Math.hypot(x-a[0]-dx*t,y-a[1]-dy*t));}return !(pos&&neg)||min<radius;
}
export function doorFor(p){const g=geometry(p),a=g.polygon[1],b=g.polygon[2],f=[a[0]*.45+b[0]*.55,a[1]*.45+b[1]*.55],dx=b[0]-a[0],dy=b[1]-a[1],len=Math.hypot(dx,dy);let x=f[0]-dy/len*5,y=f[1]+dx/len*5;if(pointHits(g.polygon,x,y,2.2)){x=f[0]+dy/len*5;y=f[1]-dx/len*5;}return [x,y];}
export function frontDepth(o,x){if(x<=o.left[0])return o.left[1];if(x>=o.right[0])return o.right[1];const [a,b]=x<o.front[0]?[o.left,o.front]:[o.front,o.right];return a[1]+(b[1]-a[1])*(x-a[0])/(b[0]-a[0]);}

