export const defaults = {
  philosophy: 'possession', width: .75, line: .5, pressStart: .55,
  intensity: .6, mentality: .5, tempo: .5, passLength: .45, playmaker: null, attackLane: .5
};
const layouts = {
  '433': [['GK'],['FB','CB','CB','FB'],['DLP','CM','CM'],['W','ST','W']],
  '442': [['GK'],['FB','CB','CB','FB'],['W','CM','CM','W'],['ST','ST']],
  '4231': [['GK'],['FB','CB','CB','FB'],['DLP','DM'],['W','AM','W'],['ST']],
  '352': [['GK'],['CB','CB','CB'],['FB','CM','DLP','CM','FB'],['ST','ST']],              // 윙백 2 + 중앙 MF 3
  '532': [['GK'],['FB','CB','CB','CB','FB'],['CM','DLP','CM'],['ST','ST']],               // 5백(윙백이 수비 라인에 섬)
  '442d': [['GK'],['FB','CB','CB','FB'],['DM'],['CM','CM'],['AM'],['ST','ST']],           // 4-4-2 다이아몬드(DM · CM 2 · AM)
  '4411': [['GK'],['FB','CB','CB','FB'],['W','CM','CM','W'],['AM'],['ST']],               // 4-4-1-1(AM 이 세컨드 스트라이커)
  '433d': [['GK'],['FB','CB','CB','FB'],['DM','DM','CM'],['W','ST','W']],                 // 4-3-3 투 볼란치(정삼각형: 수비 강화) — 기본 '433' 은 원 볼란치(역삼각형: 점유·공격)
  '4231d': [['GK'],['FB','CB','CB','FB'],['DM','DM'],['W','AM','W'],['ST']],              // 4-2-3-1 더블 피벗(수비형 MF 둘, 윙어는 옆)
  '424': [['GK'],['FB','CB','CB','FB'],['CM','CM'],['W','ST','ST','W']]                   // 4-2-4(중앙 MF 둘, 윙어를 위로 올림)
};
// 한 줄에 4~5명이 서는 줄의 가로(y) 위치
const ROWY = { '352:2': [6,20,34,48,62], '532:1': [6,20,34,48,62], '4411:2': [9,26,42,59], '442:2': [9,26,42,59], '442d:3': [22,46], '424:3': [8,26,42,60] };
// 4-4-2 role instructions (individual traits, scale -1..+1 added on top of the position base): target-man ST (stays forward, holds the line, fewer risks/dribbles), shadow ST (drops, riskier passes, dribbles),
// classic wingers on the wide midfield spots (dribble, cross, hug the side line, defend at medium+ level); everything else = the 4-3-3 position defaults
const ROLES442=(role,i,row)=>{
  if(role==='ST') return i===0?{traits:{attack:.2,hold:.5,passRisk:-.2,carry:-.3,shot:.1}}:{traits:{attack:-.5,hold:-.2,passRisk:.4,carry:.4},dynGap:8};
  if(role==='W'&&row===2) return {traits:{carry:.3,cross:.6,side:.6,defWork:.6,attack:-.2}};
  return {};
};
export function lineup(team, formation, make) {
  const rows = layouts[formation];
  if (!rows) throw Error('Unknown formation');
  const result = [];
  rows.forEach((roles,row) => roles.forEach((role,i) => {
    let y = 34 + (i-(roles.length-1)/2) * (roles.length===2?16:17);
    let x = row===0?4:19+(row-1)*44/(rows.length-2);
    if(ROWY[formation+':'+row]) y=ROWY[formation+':'+row][i];
    if(formation==='352' && row===2 && (role==='FB')) x+=6;   // 윙백은 중앙 MF 보다 조금 앞
    if(formation==='433d' && row===2){y=[22,46,34][i];x+=i<2?-6:7;}
    if(formation==='433' && row===2) {
      y=[34,18,50][i];
      if(role==='DLP') x-=8;
    }
    const pl=make(team+'-'+result.length,team,team?105-x:x,y,role);
    if(formation==='442') Object.assign(pl,ROLES442(role,i,row));
    else if(formation==='4411' && role==='W') Object.assign(pl,ROLES442(role,i,row));
    result.push(pl);
  }));
  return result;
}
const bound=(v,a,b)=>Math.min(b,Math.max(a,v));
export function support(p,ball,t,attacking) {
  const dir=p.team===0?1:-1;
  const bx=dir===1?ball.x:105-ball.x;
  const home=dir===1?p.home.x:105-p.home.x;
  let x=home+(bx-52.5)*(attacking?.63:.78);
  let y=34+(p.home.y-34)*(attacking?.85+.45*t.width:.54+.13*t.width);
  if(p.role==='GK') x=bound(3+bx*.065,3,10);
  else if(attacking) {
    const side=Math.sign(p.home.y-34);
    if(['W','FB'].includes(p.role)) y=34+side*(19+12*t.width);
    if(t.philosophy==='possession' && ['CM','AM'].includes(p.role))
      y=34+side*(9+5*t.width);
    if(['ST','W'].includes(p.role))
      x+=4*t.mentality+(t.philosophy==='direct'?8:0);
    if(p.role==='FB' && bx>60) x+=10*t.mentality;
  } else {
    x=bound(x+(t.line-.5)*13, 3+(home-19)*.55, 103);
    y+=(ball.y-34)*.20;
  }
  x=bound(x,2,103);
  return {x:dir===1?x:105-x,y:bound(y,2,66)};
}
