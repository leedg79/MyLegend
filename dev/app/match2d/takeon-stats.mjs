// Statistics only: an actual tackle/foul against a forward-moving ball carrier
// is required. Proximity, routine carries and changes of direction alone are not
// take-ons. No changes to decisions, positions, or the RNG.
export class TakeOnStats {
  constructor(match) {
    this.match = match;
    this.active = null;
    this.owner = null;
    this.seen = new Set();
    this.loose = null;
    this.prior = null;
    this.recent = new Map();
  }
  finish(result, lost = false) {
    const a = this.active;
    if (!a) return;
    const s = this.match.stats[a.id];
    s[result === 'success' ? 'dribbleSuccess' : result === 'foul' ? 'dribbleFouled' : 'dribbleFailed']++;
    if (lost) s.dribbleLost++;
    this.active = null;
  }
  reset() {
    this.finish('failed');
    this.owner = null;
    this.seen.clear();
    this.loose = null;
    this.prior = null;
    this.recent.clear();
  }
  before(o) {
    this.prior = o ? {id:o.id,x:o.x,y:o.y,task:o.target?.task} : null;
  }
  start(o, e) {
    const m = this.match.m, d = this.match.byId[e.by], old = this.prior;
    if (!o || !old || old.id !== o.id || o.out || o.role === 'GK' ||
        !d || d.team === o.team || d.out || this.active ||
        (o.target?.task !== 'carry' && old.task !== 'carry')) return;
    const dir = o.team === 0 ? 1 : -1;
    const dx = (o.target?.x ?? o.x) - old.x, dy = (o.target?.y ?? o.y) - old.y;
    const len = Math.hypot(dx,dy);
    // A real forward run, not a standing shield, sideways or backward carry.
    if (len < .65 || dir*dx/len < .55 || dir*(o.x-old.x) < .025) return;
    // The defender must actually be in the path, not chasing from behind.
    const ux=dx/len,uy=dy/len,rx=d.x-old.x,ry=d.y-old.y;
    if (Math.hypot(rx,ry)>1.65 || rx*ux+ry*uy<-.25 || Math.abs(rx*uy-ry*ux)>1.15) return;
    if (this.owner !== o.id) { this.owner=o.id; this.seen.clear(); }
    const pair=o.id+':'+d.id;
    // A rebound or brief change in possession cannot immediately count the same duel again.
    if (this.seen.has(d.id) || m.t-(this.recent.get(pair)??-Infinity)<6) return;
    this.seen.add(d.id);
    this.recent.set(pair,m.t);
    this.active={id:o.id,def:d.id,x:old.x,y:old.y,ux,uy,t:m.t,dir};
    this.match.stats[o.id].dribbles++;
  }
  after(prior, events) {
    const m=this.match.m, owner=m.owner;
    const foul=prior && events.find(e=>e.type==='foul'&&e.on===prior.id);
    const released=prior && events.some(e=>['pass','shot','clear'].includes(e.type)&&(e.by??e.from)===prior.id);
    // These are actual defensive actions emitted by the physics engine.
    if (prior && !released && !this.active) {
      const challenge=foul || events.find(e=>['poke','tackleFail'].includes(e.type)&&e.from===prior.id);
      if (challenge) this.start(prior,challenge);
    }
    const a=this.active;
    if (a) {
      const p=this.match.byId[a.id], d=this.match.byId[a.def];
      if (foul && prior.id===a.id) this.finish('foul');
      else if (owner?.id===a.id && d && a.dir*(p.x-a.x)>=.9 &&
        (p.x-a.x)*a.ux+(p.y-a.y)*a.uy>=1.1 &&
        (p.x-d.x)*a.ux+(p.y-d.y)*a.uy>=.4 && Math.hypot(p.x-d.x,p.y-d.y)>=1.1) this.finish('success');
      // the dribbler got past the defender and then released the ball (pass/shot) = a won take-on
      else if (released && prior?.id===a.id && d && (p.x-d.x)*a.ux+(p.y-d.y)*a.uy>=.3 && (p.x-a.x)*a.ux+(p.y-a.y)*a.uy>=.6) this.finish('success');
      else if (owner?.id!==a.id && (owner || released || m.restart))
        this.finish('failed',!released&&((!!owner&&owner.team!==p.team)||(!owner&&m.restart&&m.restart.team!==p.team)));
      else if (owner?.id===a.id && p.target?.task!=='carry') this.finish('failed');
      else if (m.t-a.t>3) this.finish('failed');
    }
    // Possession loss is independent of take-ons, including non-dribble carries.
    if (prior && owner?.id!==prior.id && !released && !foul)
      this.loose={id:prior.id,team:prior.team,t:m.t};
    if (this.loose) {
      const l=this.loose;
      if (owner || m.restart || m.t-l.t>5) {
        if ((owner && owner.team!==l.team) || (m.restart && m.restart.team!==l.team && !foul))
          this.match.stats[l.id].possessionLost++;
        this.loose=null;
      }
    }
    // Keep the possession episode while the ball is loose; reset on confirmed change.
    if (!this.active && (released || m.restart || (owner && owner.id!==this.owner))) {
      this.owner=owner?.id??null;
      this.seen.clear();
    }
  }
}
