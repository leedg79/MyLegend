// Observation only: no RNG, engine mutations or decisions. One duel per defender
// in a continuous carry. Success requires actually passing the defender with the ball.
export class TakeOnStats {
  constructor(match) { this.match = match; this.active = null; this.owner = null; this.seen = new Set(); this.loose = null; }
  finish(result, lost = false) {
    const a = this.active;
    if (!a) return;
    const s = this.match.stats[a.id];
    s[result === 'success' ? 'dribbleSuccess' : result === 'foul' ? 'dribbleFouled' : 'dribbleFailed']++;
    if (lost) s.dribbleLost++;
    this.active = null;
  }
  reset() { this.finish('failed'); this.owner = null; this.seen.clear(); this.loose = null; }
  before(o) {
    if (!o || o.out || o.role === 'GK' || o.target?.task !== 'carry') return;
    if (this.owner !== o.id) { this.owner = o.id; this.seen.clear(); }
    if (this.active) return;
    const dx=o.target.x-o.x, dy=o.target.y-o.y, len=Math.hypot(dx,dy);
    if (len<.7) return;
    const ux=dx/len, uy=dy/len;
    let best=null, bd=Infinity;
    for (const d of this.match.m.p) {
      if (d.team===o.team || d.out || this.seen.has(d.id)) continue;
      const x=d.x-o.x,y=d.y-o.y,dist=Math.hypot(x,y),ahead=x*ux+y*uy;
      if (dist<=2.8 && ahead>=-.15 && Math.abs(x*uy-y*ux)<=1.65 && dist<bd) {best=d;bd=dist;}
    }
    if (!best) return;
    this.seen.add(best.id);
    this.active={id:o.id,def:best.id,x:o.x,y:o.y,ux,uy,t:this.match.m.t};
    this.match.stats[o.id].dribbles++;
  }
  after(prior, events) {
    const m=this.match.m, owner=m.owner, a=this.active;
    const foul=prior && events.some(e=>e.type==='foul'&&e.on===prior.id);
    const released=prior && events.some(e=>['pass','shot','clear'].includes(e.type)&&(e.by??e.from)===prior.id);
    if (a) {
      const p=this.match.byId[a.id], d=this.match.byId[a.def];
      if (foul && prior.id===a.id) this.finish('foul');
      else if (owner?.id===a.id && d && (p.x-a.x)*a.ux+(p.y-a.y)*a.uy>=1.0 &&
        (p.x-d.x)*a.ux+(p.y-d.y)*a.uy>=.65 && Math.hypot(p.x-d.x,p.y-d.y)>=1.1) this.finish('success');
      else if (owner?.id!==a.id && (owner || released || m.restart)) this.finish('failed',!released&&((!!owner&&owner.team!==p.team)||(!owner&&m.restart&&m.restart.team!==p.team)));
      else if (owner?.id===a.id && p.target?.task!=='carry') this.finish('failed');
      else if (m.t-a.t>4) this.finish('failed');
    }
    // Unforced ball loss from a controlled possession; passes are counted separately.
    if (prior && owner?.id!==prior.id && !released && !foul) {
      this.loose={id:prior.id,team:prior.team,t:m.t};
    }
    if (this.loose) {
      const l=this.loose;
      if (owner || m.restart || m.t-l.t>5) {
        if ((owner && owner.team!==l.team) || (m.restart && m.restart.team!==l.team && !foul)) this.match.stats[l.id].possessionLost++;
        this.loose=null;
      }
    }
    if (owner?.id!==this.owner && !this.active) {this.owner=owner?.id??null;this.seen.clear();}
    this.before(owner);
  }
}
