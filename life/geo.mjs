// Straighten the southern peninsula around Avenida de Andalucía for the
// gameplay street grid, while retaining the original geographic overview.
const spine=[[346,400],[388,407],[435,430],[484,460],[545,480],[605,515],[661,548],[717,577],[775,603],[833,632],[895,661],[960,683],[1040,697],[1090,710]];
export function shiftAt(y){if(y<=spine[0][0])return 0;for(let i=1;i<spine.length;i++){const [a,x]=spine[i-1],[b,z]=spine[i];if(y<=b)return x+(z-x)*(y-a)/(b-a)-400;}return spine.at(-1)[1]-400;}
export const toWorld=(x,y)=>[x-shiftAt(y),y];
export const toGeo=(x,y)=>[x+shiftAt(y),y];
export function transformLine(points){const out=[];for(let i=0;i<points.length-1;i++){const a=points[i],b=points[i+1];if(i===0)out.push(toWorld(...a));if(a[1]!==b[1]){const ys=spine.map(p=>p[0]).filter(y=>y>Math.min(a[1],b[1])&&y<Math.max(a[1],b[1])).sort((x,y)=>(b[1]>a[1]?1:-1)*(x-y));for(const y of ys){const t=(y-a[1])/(b[1]-a[1]);out.push(toWorld(a[0]+t*(b[0]-a[0]),y));}}out.push(toWorld(...b));}return out;}
export function transformPolygon(p){return transformLine([...p,p[0]]).slice(0,-1);}

