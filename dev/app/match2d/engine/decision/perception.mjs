// New decision engine, step 1: perception (what a player knows).
// vision 0..100 -> radius R = DIAG * vision/100. vision 100 = every player on the pitch is known, vision 0 = only himself.
// Everything inside R is known (position + velocity); nothing outside R is known. No view cone yet.
export const DIAG=Math.hypot(105,68); // 125.1 m
export const visionRadius=p=>DIAG*Math.max(0,Math.min(100,p.vision??75))/100;
export function perceive(m,p){
 const R=visionRadius(p),all=m.p,known=all.filter(e=>e===p||Math.hypot(e.x-p.x,e.y-p.y)<=R);
 return {R,mates:known.filter(e=>e.team===p.team&&e!==p),opps:known.filter(e=>e.team!==p.team)};
}
