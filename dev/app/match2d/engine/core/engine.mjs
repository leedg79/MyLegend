import {PhysicsEngine} from "../physics/physics-engine.mjs";
import {DecisionEngine} from "../decision/decision-engine.mjs";
import {TacticalEngine} from "../tactics/tactical-engine.mjs";
export {DT,L,W,player} from "../physics/physics-engine.mjs";
export class Match extends PhysicsEngine {
 constructor(...args){super(...args);this.tacticalEngine={shape:()=>this.shape()};this.decisionEngine={decide:p=>this.decide(p)};}
 shape(){return TacticalEngine.prototype.shape.call(this)}
 decide(p){return DecisionEngine.prototype.decide.call(this,p)}
 passCandidate(...args){return DecisionEngine.prototype.passCandidate.apply(this,args)}
}
