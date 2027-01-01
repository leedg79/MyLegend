import "./core/fastmath.mjs";
// LEGEND 49 config: every experiment knob lives here. Edit a value here, never inside the engine files.
// Domains: body(신체·정신) | physics(물리) | tactics(전술) | decision(판단·결정) | execution(실행) | rules(규칙)
export const P={
 body:{},
 physics:{},
 tactics:{
  lineTacRange:14,            // defence line = table + (tactic line slider - .5) * this (m)
  trigBonus:4, trigPressureMax:3.5, // press-trigger raises the line (m) while opponent pressure time < trigPressureMax
  safeStepBonus:5, safeStepPressure:1.2, safeStepGap:8, // owner calm & far ahead of the line: line steps up
  lineStepDown:2.5, lineStepUp:2, // F46 sync: max line move per plan (m)
  speedRule:{base:.8,perM:.28,min:1.2,max:4.6}, // block-task speed cap = base+perM*dist
  retreat:{gap:3,vmax:6.8,a:2.5,b:.6}, // dsp: back players more than gap behind their target retreat at min(vmax,a+b*dist)
  zone:{boxX:88.5,boxHalfY:20,wingerBase:3,wingerWidthSlope:14,stFloorMargin:2,stFloorBallX:30}, // winger half-pitch limit, ST floor above midfield mean
  stMark:{cbRange:14,handoffGap:3,maxStep:12,midRoles:['DM','DLP','CM'],dmBonus:4}, // stmark: CB follows the striker up to cbRange ahead of the line (max step out of the line = maxStep), beyond that a DM/CM takes over (hysteresis handoffGap)
  compact:{k:.3,centerHalf:16,depth:14,full:2}, // compact: back-line width x (1-k*min(1,forwards in the central channel/full)); full-backs keep the gap to the CBs
  sep:{d:4,flee:5.5,hard:3,nudge:.15}, // sep: team-mates (not GK, not the ball holder) closer than d metres push their targets away from each other and from the holder
 spread:{minBall:7,flee:5.5}, // spread: attackers keep at least minBall metres from the ball holder when choosing a position (real nearest team-mate at pass: mean 8.5 m, <5 m in 15%)
 psup:{k:2,minD:6,maxD:28,dists:[10,16,22],angs:[-150,-120,-90,-60,-30,0,30,60,90,120,150],space:2.8,minFree:3,minLane:2.5,maxMove:14,speed:6.8,cbMaxCos:.1}, // psup: designated pass options move to playable spots
  lane2:{laneWidth:13.6,maxPerLane:2,maxSameHeight:3,heightWindow:5}, // forward players: max per lane / per height band
 },
 decision:{
  fwvK:.6,                    // forward-pass value damping (1 = off)
  shotWeight:{ST:1.35,W:1.25,AM:1.3,CM:1,DLP:.85,DM:.85,CB:.85,FB:.85}, // role bias on shot value
  scC0:.35,                   // sc: share of pass value kept when no open shot lane at the receiver
  clearThreshold:{box:.56,third:.47,boxOld:.8,thirdOld:.7}, // clr: minimum pass success before a clearance is allowed
  CROSS_CAL:1,LOFT_CAL:1,SHOT_GAIN:1,SECOND_BALL:.014,
  passLen:{min:3,max:65},
  gkBack:{pressure:1.6,bonus:.012,maxX:45}, // gkb: pass-back to the keeper bonus when the holder (CB/FB/DM) is pressed (nearest opponent arrives within `pressure` s) in his own half
  carryInertia:{k:.03,v:6}, // cinr: carry cost for turning away from the running direction (k*(angle/pi)^2 at full speed v)
  recvWeight:{ST:.6,W:.75}, // rpref: preference for passing to these roles (1 = neutral)
  contact:{radius:2.8,range:3.5,loss:.35}, // contact: a defender within radius of the receiving spot contests after the reception instead of cutting the ball; reception success falls by loss*(range-nearest)/range
  combo:{s1Min:.65,minLen:5,maxLen:28,oneTouch:.9,gagoAhead:9,thirdAhead:6,slack:.6,margin:.0008,cost:.001,bonus:.006,window:2}, // combo: pass via B (wall/give-and-go/third man)
  nav:{weight:1,floor:.35,shift:.3,k:3}, // nav: pass value x (1-weight+weight*readiness); readiness=floor+(1-floor)*sig((pressure time - turn time - shift)*k) // candidate pass length window (m)
 },
 execution:{
  heelSigma:.30,
  turn:{base:.42,exp:1.3,refAgility:75,free:.2}, // turn time = base*(angle/pi)^exp*refAgility/agility; <= free: kick without turning
  shotFree:{gain:.75,from:2,to:3}, // shfree: shot angular error x gain when no opponent within `to` m (blends to 1 at `from` m)
  kick:{sigma:.022,skillOff:1.45,lenDiv:40,pressure:1.1,loft:[1.8,50,1.6],weakFoot:.8}, // pass/shot-less kick angular noise

  kdir:{frontAngle:.52,sideAngle:1.57,loftMaxAngle:1.05,heelAngle:2.09,heelMaxLen:18,maxLen:65,sideMaxLen:36,sideSigmaGain:.35},
  shotPressure:{range:3.2,near:.8,probability:.8,errorGain:2.2,speedLoss:.28}, // shp
 },
 rules:{},
};

// ================= PARAMETER: global knobs (한 번에 전체 양상 조절) =================
// 1 = 기본(동작 동일). 아래 값만 바꾸면 해당 양상이 전체적으로 이동. 개별 세부값은 위 P에서.
// 환경변수로도 가능: G="shotTendency=1.2,kickNoise=.9"

// ---- tactical settings (core/settings.mjs, decision/settings48.mjs): sliders 0..100 in m.tactics[team][key]; neutral = 50 (passLength .45) -> no effect
// gain = effect size at slider 0/100 (s=+-1); q = geometry thresholds. roleTraits: {RoleName:{key:+-s}} added to the team setting (empty = none).
// Linked: shot carry takeOn cross crossHeight crossTiming passLength forward passRisk spacePass switch side halfspace behind (decision),
//         tackle (match42), defWidth buildWidth compactness (tactical48). Already linked before: width line pressStart intensity tempo mentality philosophy.
// Linked in tactical48 (attacker target value): side halfspace overlap underlap boxRun. Not linked yet: marking, lure, counter.
// zones (flag `zones`): candidate position penalty = k*(1 - min(1, fit(q)/max(fit(anchor), minRef))), fit from the real activity heat map of the role (data/zones.mjs, core/zones.mjs)
P.zones={k:.004,minRef:.25};
// dyn (flag `dyn`): zone fit is read relative to the team block (shifted by block centre minus reference centre); anchor pull per metre for non-CB, non-forward players
// clr2 (flag `clr2`): in the own box/third under pressure never keep holding: take the best safe pass, else clear; in the box under heavy pressure a risky pass (success < hiThr) becomes a clearance
P.lane0={R:2,defX:52.5,attSucc:.75}; // lane0: a ground pass whose line passes within R m of any opponent is dropped in the own half (x < defX); in the attacking half it is kept only if success >= attSucc
P.safe3={thr:.9,carryPress:1.5,pass:1.6}; // safe3: own third (non-GK): a pass with success < thr, or a carry under pressure < carryPress, is replaced by the best pass with success >= thr (not into the own box, not >6 m backwards), else a clearance
P.clr2={box:1.6,third:1.1,hiPress:.8,hiThr:.7,hiPress3:1.0,hiThr3:.75,touchPress:.6,touchX:30};
// gk2 (flag `gk2`): keeper dive reach r0 + rg*time (m), cap +capAdd, catch radius/speed, smother and dive-claim range/chance bonus
P.gk2={r0:1.5,rg:5.2,capAdd:.5,catchD:1.4,catchV:24,smotherR:2.4,smotherAdd:.2,diveR:3,diveAdd:.15};
// drop (flag `drop`): threat = ball ahead of the back line within range m running at our goal (speed >= vmin*vref) or ball behind the line; line drops min..max m (scaled by threat), step limit per plan `step`, retreat speed `cap`
P.drop={range:22,vref:6,vmin:.25,min:5,max:10,step:9,cap:9};
// defr (flag `defr`): the defending side reacts faster than the attacking side (acceleration x acc, ball-observation delay x obsMul, team plan interval plan s; the attacking side keeps the reflex plan interval)
P.defr={acc:1.2,obsMul:.6,plan:.15};
// trans (flag `trans`): after losing the ball (counter phase, first `window` s) the nearest defender presses at once and every defender level with/ahead of the ball runs back at `cap` m/s to depth below the ball
P.trans={window:6,cap:9,pressEta:3,depth:5,step:1.5,compress:.6};
// tfoul (flag `tfoul`): tactical foul in a counter: carrier running at goal, defender within `range` m, attackers (carrier + mates ahead) vs goal-side defenders; one roll per counter phase: chance pOut when outnumbered, pEq when level (checked every `cool` s while a defender is within range), never inside the own box
P.tfoul={window:8,range:2.0,pOut:.25,pEq:.08,cool:.3,vmin:3,maxX:70,mateAhead:4};
// gk3 (flag `gk3`): keeper path interception: samples the ball path every .1 s up to `horizon` s, points in the box (depth m from the goal line, half-width m, height <= maxZ), reaction `react` s; a fast ball (>= lungeSpeed m/s) that cannot be reached still sends him to the nearest point (lunge)
P.gk3={horizon:2.6,depth:17.5,half:21.5,maxZ:3.1,react:.18,minSpeed:5,lungeSpeed:14};
// fcalm (flag `fcalm`): referee whistles less: tackle foul probability x k, tactical foul chance x t
P.fcalm={k:.6,t:.5};
// fref (flag `fref`): referee calibration: tackle foul probability x k, x box more when the defender is inside his own box (so penalties are rarer), tactical foul chance x t
// cdef (flag `cdef`): a defender's unsecured touch near his own end line (tackle/interception of a cross, clearance he cannot turn for) is pushed out over the end line beside the goal when he faces away from the pitch (> turn rad off) or an opponent is within press m; chance prob; speed minSpeed..maxSpeed
// gkpunch (flag `gkpunch`): keeper parry that is not a catch: to an open teammate (no opponent within openR of him, within mateR of the keeper) with chance pMate; else wide (pSide) at sideSpeed; else behind over the end line beside the post
P.gkpunch={mateR:22,openR:5,pMate:.6,pSide:.5,sideFwd:1.5,sideSpeed:7,speedMin:6,speedMax:9};
// lanes (flag `lanes`): ST leans stShift m toward the ball side and stays within +-stHalf of that line; CM behind-ball depth `behind` when sharing the ball lane; vacated front-line lanes are filled from the second line when ball x >= fillFrom (candidate must be within fillMax m of the lane centre; behind the front line by fillBehind (CM) / fbBehind (FB))
P.lanes5={stShift:8,stHalf:6.8,behind:6,fillFrom:35,fillMax:16,fillBehind:3,fbBehind:8};
// fbret (flag `fbret`): defending full-backs go back to the CB line (+ahead m) at full speed unless the ball is within r m and no non-FB team-mate is closer to it by `closer` m; y = home + k * (ball - home)
P.fbret={r:5,ahead:2,k:.35,closer:1};
// dmcap (flag `dmcap`): DM/DLP target x <= mean CM x + ahead m (second line), no cap during restarts
P.dmcap={ahead:0};
// rdelay (flag `rdelay`): seconds until a dead ball may be restarted, per kind (real play: ~58 of 90 min in play)
P.rdelay={throw:20,goalKick:25,corner:28,freeKick:24,penalty:35,kickoff:50};
// pat (flag `pat`): preset pass patterns (2:1 wall, ㄴ forward-then-inside, ㄱ side-then-forward). prob = chance to start when the conditions hold; s1Min first-pass success; minLen/maxLen pass lengths; pressR passer pressed by an opponent within; wideY/sideMin/sideMax lane geometry; fwdMin/latMax first-leg direction; alongX/nAhead/gAhead/gAdd/wallAhead run targets; oneTouch/s2Min second pass; force = B plays the planned ball as soon as the route is open (success >= this; no one-touch needed, otherwise he plays his normal best option), window = seconds the plan stays valid after the first pass
P.attrBase=50; // neutral point (0 effect) of the newly wired attributes: creativity, interception, marking, pressing, positioning
P.fin={base:.8,acc:.3,spd:.12,gk:.15}; // fin: shots by converted-attribute players: angle/height error x base*(1-acc*d), shot speed x(1+spd*d), d=(finishing-GK level)/50; keeper reach x(1+gk*(GK-finishing)/50)
P.cal={gamma:2,defSig:.8,defJ:8,recv:.12,defRecv:.03,temp:.5}; // cal: gamma = kick sigma skill-sensitivity (sigma x ((off-skill)/(off-.5))^(gamma-1)); defSig/defJ = CB/FB kick sigma x and +judgment pts; recv = reception +recv*(skill-.5); defRecv = CB/FB reception +; temp = control-to-action wait x(1-temp*((touch+judg)/2-50)/50)
P.xcross={k:.006,min:.6,max:1.5}; // xcross: cross kick sigma x clamp(1-(crossing-base)*k)
P.patn={thr:.7,k:.03}; // patn: risky pass/carry (success<thr) value -= (patience-base)/50*k*(thr-success)
P.lead={r:15,fat:.4,def:6}; // lead: a leader (leadership>base) within r m gives teammates (w=(lead-base)/50): fatigue effect x(1-w*fat); while defending +w*def points on pressing/marking/positioning/interception
P.dpress={cap:.25,eta:.25}; // dpress: pressing<75 lowers press speedCap by up to cap*(75-p)/75 (min .7x); trigger eta threshold +/- eta s per 25 points
P.dmark={lag:.3,lead:.15}; // dmark: marker target uses opponent position lagged (low marking) or led (high) by (75-m)/25*lag s
P.dpos={amp:.6,lowK:2.4,pull:.25}; // dpos: low positioning = wandering target error (amp m per 25 pts); high = pulls y toward ball-goal line
P.dabs={ref:75,gain:1,posGain:2.5,markGain:2,reactK:2}; // dabs: defence attributes use an absolute reference (75) instead of the opponent's, differences x gain; positioning x posGain, marking x markGain, ball-observation delay deviation from 75 x reactK (applies to dint/dmark/dpress/dpos)
P.shotShare={k0:.2,k:.6}; // shot-hogging damper (only when the host sets m.shotN): value x 1/(1+k*(own shots-2-k0*team shots))
P.acc={k:.14,min:.3,max:1.6,paceK:.56}; // acc: tau = .9*(1-k*(acceleration-75)/25) (75 = unchanged .9 s, 100 -> x.4, 50 -> x1.6); pace deviation from 75 x paceK
P.gkabs={k:.6}; // gkabs: keeper reach x clamp(1+k*(mean(reflexes,diving,gkPositioning)-75)/50,.6,1.4), absolute (no opponent comparison)
P.wshot={k:1,min:.25}; // wshot: shot-attempt xG threshold x max(min,1-k*(75-shooter shooting skill)/50) (weaker shooters attempt lower-probability shots)
P.dint={k:.005}; // dint: interception scales the defender ball-touch range (reach 1.15 m and foot-action reach) by 1+(int-75)*k (min .6x)
P.crea={thr:.7,div:500};
P.pat={prob:1,xMin:25,s1Min:.62,minLen:5,maxLen:26,minLen2:5,pressR:4.5,wideY:12,sideMin:6,sideMax:18,fwdMin:.8,latMax:.5,alongX:8,nAhead:3,gAhead:8,gAdd:4,wallAhead:10,slack:.6,oneTouch:1,s2Min:.45,force:.65,window:3};
// gkk (flag `gkk`): keeper goal kick redirect thresholds: recvR short-kick receiver / landR long-kick landing point opponent distance, lineR opponent distance to the pass line, minLen..maxLen candidate range, vMin..vMax speed, wide fallback (wideX from own goal line, wideY from touchline)
P.gkk={recvR:3.5,landR:5.5,lineR:2.5,minLen:8,maxLen:45,vMin:12,vMax:30,wideX:45,wideY:6};
P.cdef={zone:22,width:24,turn:1.75,press:2.5,prob:.85,minSpeed:7,maxSpeed:13};
P.fref={k:.8,box:.4,t:.8};
// gk4 (flag `gk4`, use with gk2/gk3): bolder keeper: longer lateral stretch reach, slide/dive claims on loose balls up to diveR m at speed < diveSp, smother at attacker's feet within smotherR m; keeper slides to the ball (no foul called)
P.gk4={smotherR:3.2,smotherAdd:.2,diveR:4.8,diveAdd:.2,diveSp:22,reach:{r0:1.6,rg:6,capAdd:.8,catchD:1.6,catchV:28}};
// cbs (flag `cbs`): beyond the halfway line a centre-back never stands ahead of an opponent (no opponent behind the CB line): CB cap = max(half, deepest opponent x + margin)
P.cbs={half:52.5,margin:1.0};
// gk5 (flag `gk5`, with gk4): the keeper only comes out / dives / smothers when success is >= minP (.9); rush only close to the ball
P.gk5={minP:.95,diveBoost:.25,rushD:7,rushBall:3.5,safeMargin:.6,maxOut:4,smotherDelay:.1};
// drive (flag `drive`): free lane -> carry at full speed; opponent within `near` m and no free lane -> pass (success>=passMin) or shoot
P.drive={len:14,stop:6,margin:3,half:3.5,etaK:1,near:7,passMin:.65};
// snap (flag `snap`): instant movement (acceleration, braking, sideways) x k
P.snap={k:1.15};
// setp (flag `setp`): set-piece positions. holders = the kicking team's defensive cover (CB,DLP,DM; +FB at corners) stand on `hold` lines (high block: halfway, mid: midLow, low: own line) when the ball is in the attacking third; defending side: free kick in own half beyond `deep` m -> back line on the box edge line `boxLine`, ball nearer than `deep` -> everyone not in the wall marks one attacker 1:1 goal-side
P.setp={attackThird:70,highCB:36,midLine:33,half:52.5,boxLine:22,deep:30,markGap:1.2,holders:3};
// gk6 (flag `gk6`, with gk3): the keeper does not leave for a ball an opponent can reach (trap/redirect/shoot) on the path before him: opponent eta to a path point <= ball time + safe -> contested -> stay (unless the point is within `near` m or the ball is on target within the posts)
P.gk6={safe:.5,reach:.9,zMax:2.4,near:3};
// nd (flag `nd` and its sub flags ndg/ndm/ndr/ndl): new decision engine, rules agreed on 2026-12-24 (docs: claude/legend-51-new-decision-rules.md)
P.nd={view:{front:50,side:30,back:20,accF:1,accS:.7,accB:.4,posErr:5,velErr:2.4},
 press:{r:2.0,free:2.0},pass:{min:4,base:20,long:30,longMax:42,sureOpp:20,openMin:.6,safeMin:.4,gain:.04},longRoles:['DLP','Regista','BPD'],
 zone:{box:1,half:.75,side:.5,center:.45,lowX:35,sideBand:5,goodSide:1,goodMid:.5,goodCenter:.2,half52:52.5,centerHalf:15,centerPen:.4,weak:.5,depth:5,beyond:1.15},
 shot:{boxX:88.5,boxHalf:20.16,outR:25,outRoles:['CM','ST','W','AM'],minXgOut:.02,minXgBox:.03,instep:30,react:.25,blockReach:1.0},
 carry:{freeLen:9,freeHalf:3,near:7,passMin:.6},
 take:{attBehind:4.5,centralAtt:.85,restHalf:3,ownHalf:52.5,ahead:5,behind:15,side:10,weight:{W:1,AM:.3,CM:.3,ST:.4,DLP:.15,DM:.15,FB:.08,CB:.0},sideBonus:.4,min:.52},
 run:{r:12,dur:1.8,n:12},
 gk:{boot:5,hold:8,fbBand:20,speedDiff:1,half:52.5,aerialTie:5,short:25},
 cb:{cap:10,backExtra:5},zoneHard:{band:10},arrive:{near:2.5,mid:5.5,long:8},touch:{collideT:.7,dist:1.5,fwdCone:.75,fwdFree:5,oneMinSucc:.6,pressR:2.0},wait:{own:.6,mid:.45,att:.3,pressed:.15},penalty:.2,mateLane:{r0:1.0,r1:2.5,floor:.3},spaceMargin:.2,through:{margin:.2,minFwd:8,minV:3,minSuccess:.5,maxLen:40},gkSure:.95,atk:{shot:.5,outR:.3,open:.3,safe:.3,gain:.6,take:.25}};
P.rec={gap:1.5,cap:9};
P.dyn={refA:62,refD:42,pull:.0015,gap:{DLP:3,CM:6,W:12,ST:12},limitMargin:1.5};
// lift (flag): attacking team shape is raised by m metres once the ball passes `from` (full effect after `ramp` more metres; real slot profile is 5-9 m higher than the engine); role caps = real 90th percentile of touches (x, attack direction); wingers stay level with the midfielders when the ball is beyond wFrom
P.lift={lead:.6,leadMax:8,stepK:8,catchGap:2,catchSpeed:7,m:10,from:35,ramp:25,cap:{FB:80,DLP:77,DM:77,CM:88},wFrom:55,wMargin:0};
// sprint (flag): ball holder with an open corridor (width +-half, length len, nobody able to intercept) runs at top speed towards goal until stop metres from goal centre
P.sprint={scanFree:.15,len:18,half:7,margin:4,stop:14,etaK:1.2,etaPlus:1.5};
// reflex: multipliers for physical, immediate reactions only (ball-observation delay, trap/control settle time, body-turn time, team plan interval s); shot/pass/dribble deliberation (scan) is unchanged
P.reflex={obs:.7,ctrl:.75,turn:.8,plan:.9}; // 2D game: mild (obs/ctrl/turn x.8-.85, plan interval unchanged)
P.otp={xMax:72,backMax:-1.5,backP:.9,base:.2,k:.45,R:8,pm:.1,max:.85,wait:.05,sSafe:.85,sThr:.65,fwd:6,faceA:Math.PI/3,maxA:Math.PI*.75,thrBonus:.01,sig:1.25}; // otp: one-touch pass chance on reception (opponent distance R m), thresholds, accuracy penalty
P.tml={r:1.6,f:.35}; // tmlane: team-mate on the pass line intercepts: success x(f..1) by distance to the line
P.pre={thr:.45,reach:1.7,turnRate:5,open:10,fw:.08,away:4,minTa:.25}; // pre: receiver scan while the pass is in flight
P.fin={cutXg:.01,wx:60,minAy:12,pressD:1.6,dur:4,cutX:88,cutY:13,byX:95,byTo:98,byY:18,step:6,minS:.3,takeD:5,cbSucc:.4,xSucc:.25,afTake:1.8,sx:42,backD:3.5,thr:.5,lay:.6,spr:.55,holdRoles:['target','dlf','f9'],runX:80,runX2:92,runAy:12,postX:94,nearY:3.2,farY:4,cbA:[84,0],cbB:[81,9]}; // fin: final-third plays by role
P.trap={r:3.5,opp:9,fw:.25,cont:.35,edge:1,vMin:2.5,vMax:5.5}; // trap: first touch/movement away from opponents on reception
P.aimsafe={k:1};
P.dl8={drop:8};
P.dsprint={gap:1,xMax:50,range:30,n:3,lead:1.2};
P.fastT={third:.003,box:.008};
P.gk1={stop:15,minL:2.5,half:5,chase:5,pressD:24};
P.plong={from:20,to:30,cost:.015};
P.plan={xMin:70,wideY:16,dur:4,shotD:20,shotY:17,minS:.35,alt:.12,altK:.004,altMax:.6,readS:.5,readK:.9}; // plan: a take-on in the opponent final third fixes the next play (wide W: cross while opposing CBs are not all in the box, cut-back when they are; inside W/AM/ST: shot); creativity/vision/judgment raise the chance to choose otherwise
P.drib2={CB:.15,FB:.3,WB:.8,W:1.5,sprintFrom:52.5}; // drib2: per-role dribble preference (multiplier of carry value); CB/FB take no free-run sprint carry in their own half
P.nd.rzone={buf:.5,bufX:5,gap:3}; // rzone: role zones (roles.mjs) replace the 5-lane clamp; buf = extra lateral lanes, bufX = vertical buffer in m, gap = minimum lateral gap (m) between same-line players when defending
P.ppath={step:.002,off:.025}; // ppath: pass cost by preference rank of the receiver role (k*step), unlisted role/other-side W: off
P.fkwall={maxD:30,d5:25,wallD:9.2,gapW:.8,boxX:9,markGap:1.2,boxLine:22}; // fkwall: free kicks within maxD m of the goal (ball in the defending half)
P.thrtk={maxD:40}; // thrtk: the full-back of the throw-in side takes the throw if he is within maxD m of the spot (else nearest outfield player)
P.thrfm={max:25,minBack:6,minMid:12,maxX:92};
P.fin75={base:75,span:25,k:.35,k1:.18,d0:14,d1:12,dmin:1.6}; // fin75: finishing = close-range shot accuracy correction, neutral at base (75); aim/height error x(1-k*d*w), d=clamp((finishing-base)/span,-dmin,1), w=1 inside d0 m falling to 0 over d1 m
P.gkbody={legU:.3,legZ:.6,legP:1,flU0:.22,flU1:.9,flZ0:.45,flZ1:1.3,flP:.65,hdU:.5,hdZ0:1.65,hdZ1:2.35,hdP:.6,v0:10,v1:26,vMin:.5,skill:.5}; // gkbody: ball crossing the keeper's plane through a body gap (between legs / arm-leg flank / just above the face) passes with prob P; scaled by ball speed (v0..v1 -> vMin..1) and keeper level
P.gkaim={maxGd:24,eff:2.6,effChip:3.2,legH:.12,flOff:.55,flZ:.85,faceZ:1.9,chipOut:7,chipGd:32,chipH:1.8,chipZ:3.9,chipF:.8,legAcc:.45,legSp:18,legF:.7}; // gkaim: shooter also aims at the keeper's body gaps (through the legs, either flank, just above the face) and chips a keeper who is >= chipOut m off his line; keeperOffset used in the shot value (eff) makes a hole worth ~ a corner that is eff m from the keeper
P.shacc={k:1,oo:1.3,ooSpan:170}; // shacc: global shot accuracy: lateral and height aim error x k (>1 = less accurate)
P.sat={p:1.7};
P.shpc={R:5,chase:.4,err:1,spd:.2,span:50,cmin:.5,cmax:1.5,farD:15,farR:4,r100:2.4,r75:4.2,r50:9}; // shpc (non-1v1 shots): nearest non-GK opponent within R m (closing speed x chase counts as nearer) raises aim error by err*f*cf and cuts shot speed by spd*f*cf; f=1-d/R, cf=composure factor (75 -> 1, 100 -> .5, 50 -> 1.5); longShots only matters beyond farD (ramps over farR m)
P.thrmk={ahead:12,gap:2.2,gapFar:3.5,near:25,maxCost:32,deepPenalty:10}; // thrmk: throw-in defenders man-mark every attacker level with/behind the ball goal-side (gap m), nearest free defender, deep attackers first; maxCost = longest run (m); deepPenalty = extra cost for midfielders/forwards to take a deep attacker // thrfm: opponent throw-in -> the defending team shifts so that the mean of its back line and midfield line (the 1.5 line) is at the throw-in spot
P.boxdef={box:20,eta:4,gap2:5.5,range:28,gap:2.5,n:2,near:4,maxEta:3,roles:['CB','FB','DM','DLP','CM']}; // boxdef: in the box area markers stand gap m goal-side of the attacker (stand-off) instead of 1-2 m; most advanced n unmarked attackers get a defender
P.sblock={range:25,min:9,gap:2.5,maxEta:2.5,roles:['CB','DLP','DM','FB','CM']}; // sblock: shooting-lane block when the carrier is within range m of our goal
P.escape={turns:3,dur:3.5,turnAng:1,xMax:75,carryPen:.1,shotPen:.0,bonus:.12,roleBonus:.03,safeS:.85,free:4,backMin:3}; // escape: after turns direction changes (or dur s) without a release, prefer a safe backward pass to an unmarked player
P.lineup={ballX:38,margin:2,gapMax:34}; // lineup: ball in the middle third and no run/drop trigger -> the back line is not pulled down by the opposing forward (dl8/cbcap), it keeps its reference line (at most margin m goal-side of the most advanced opponent)
P.clr3={roles:['CB','FB','DM','DLP'],dist:34,wide:{L:10,R:58}}; // clr3: clearances only by CB/FB/DM/DLP, wide lanes (no central lofted kick to the keeper), dist m
P.edgepass={m:2.5}; // edgepass: ground/lofted non-cross passes are aimed at least m inside the touchline
P.fkform={minGoalD:30,back:{CB:28,FB:28,DM:16,DLP:16,CM:16},backMin:{CB:12,FB:12,DM:20,DLP:20,CM:20},backMax:{CB:36,FB:36,DM:50,DLP:50,CM:50},fwd:34,fwdMax:96,jit:1.5}; // fkform: free kick that can be played long -> defenders drop to cover 30-50 m flights (CB/FB ball.x-28 etc., kept inside min..max), kicking team's forwards advance to ball+34 (max 96), +-jit m of life
P.corner={sd0:.09,sdG:.004,sdP:.05,hsd0:.25,hsdG:.03,hsdP:.1,low:.45,high:1.85,mid:.8,mMin:.5,mK:.9,mMax:2.2,hiBonus:1.15}; // corner: shooters aim at the 4 goal corners (low .45 m / high 1.85 m, inside the post by max(mMin, mMin+mK*lateral sd)) and the centre; kick error sd (rad) = (sd0+sdG*gd+sdP*max(0,2-nearest opponent))*finishing factor, height sd = hsd0+hsdG*gd+hsdP*..
P.rtrap={vMin:3,cone:.7,look:10,minAhead:3,minD:1,maxD:3.5,vFull:7,pressD:3.5,wait:.1}; // rtrap: reception on the run: keep the speed and carry on 1-3.5 m ahead in the running direction when nobody is ahead (cone rad, look m); no decision delay (wait s) unless an opponent is within pressD m
P.run={leadD:5,chase:['press','mark','block','looseRecover','cover','penetrate','support','screen'],lead:7,boost:1.1,look:9,cone:.9}; // run: carrier with no opponent in the cone (rad) ahead within look m: dribbling speed cap x boost (max .95 vmax); carry target treated lead m further away (no braking to the near carry point)
P.mrange={val:.25,wcm:.8,err:.43}; // mrange: shots beyond 14 m: value x val at 25 m (exp decay; W/CM extra x wcm), kick error x(1+err) at 25 m (accuracy -30%)
P.fdrop={from:3.5,range:5,m:9,tight:3.5}; // fdrop: nearest defender to the carrier further than from m -> back line drops up to m m (full at from+range); the CB nearest the striker stays tight (tight m goal-side of him)
P.shoulder={vmin:3,dir:.6,behind:5,ahead:14,reach:13,n:2,gap:.9,inside:.6,lead:.35}; // shoulder: runner-at-line marking by the nearest back defender
P.grip={range:2.2,align:.5,vmin:2,floor:-1,tol:.2}; // grip: body contact in a chase (see match44.grip)
P.gksweep={faceCos:.5,free:3.5,minVz:3,lat:11,k1:1.1,k0:.15,k:.55,base:15,max:21,ballFrom:22,ballRange:20,minX:7,maxX:60,maxT:6,edge:.1,headR:1.8,footR:2.2,maxZ:2.4,clrV:14,v:9}; // gksweep: keeper stands k*(line-base) m out (max m) and rushes onto balls played in behind the line when he reaches them before the attackers
P.cover2={engage:18,reach:26,depth:7,inside:.35,maxLat:30}; // cover2: ball carrier within reach m of the back line and a defender within engage m -> the nearest other defender (lateral gap < maxLat) stands depth m behind him, inside*(toward the centre)
P.sdef={span:15,narrow:.08,narrowG:.1,dropM:0,dropK:0}; // sdef: defending shape — width x(1-narrow-narrowG*g), back line dropM*g m deeper, drop/dl8 retreat distance x(1+dropK*g); g=clamp((opponent rating - own rating)/span,0,1)
P.gkdef={hand:.02,dv:.5,rf:.5,oo:.15,pos:.35,hole:.5}; // gkdef: keeper attributes drive the save roll — handling lifts the base catch/hold prob, diving shrinks the depth penalty, reflexes shrink the shot-speed penalty, (rushing+gkPositioning)/2 lifts the 1v1 factor, gkPositioning/rushing shrink body-gap holes (all saturating, 75 neutral)
P.gkprob={p0:.99,pd:.3,ps:.1,v0:14,oo:.75}; // gkprob: a ball inside the keeper's reach is saved with probability p0 - pd*depth^2 - ps*speed factor (depth 0 = on the keeper, 1 = edge of reach), x oo in 1v1
P.cbcap={margin:5}; // cbcap: when not attacking the back line stays at least margin m behind the most advanced opposing outfield player
P.safe2={thr:.8,bonus:.012,pen:.03,mid:[10,20],midBonus:.006,l2:[20,30],l2Cost:.02,l3Cost:.06,loftCost:.03,loftMin:22,switchDy:20,thruCost:.05,thruMin:12,pmRoles:['DLP','Regista','BPD','AM','CAM','CM'],thruSure:.9}; // safe2: safe-pass preference (bonus above thr, penalty below), 10-20 m ground passes favoured, 20-30 m and >30 m ground passes costlier, through balls (behind the line) only for playmaker roles
P.ireach={k:.95};
P.psafe={k:1.25};
P.gk1v1={k:.6,maxD:18,half:4};
P.gkfix={far:3,stand:3,wide:1.5}; // gkfix: see flag
P.box3={limit:3,passMin:.5}; // box3: seconds a holder may keep the ball in the opponent box; forced passes need success >= passMin and must not go to the keeper
P.dview={a0:Math.PI/3,side:.7,back:.3,near:4,sense:8,behind:2.09,pref:.25,maxTurn:3,minPressure:.7,okSucc:.55}; // dview: view range factor front/side/back, always-known radius, opponents behind (>120deg) beyond `sense` unknown, pass preference +pref per body turn (max maxTurn turns), no look-turn under pressure < minPressure s
P.swr={dy:25,sure:.97}; // swr: cross-field switch pass (|dy|>dy, not a cross) only for playmaker roles (p.pm); everyone else only when success >= sure
P.gkup={x:46}; // gkup: while the keeper holds the ball the whole team shapes itself as if the ball were at this local x (pushes up)
P.bdir={k:7}; // bdir: ball-in-front direction of the carrier follows the running direction with a low-pass (rate k/s), no snapping
// space: free-space position search (clearance from defenders saturates at sat m, less needed when the defender faces away; 6-8 m from the holder and team-mates; threat value weight wOpt outside the final third)
P.space={sat:8,back:.35,k:.006,holderMin:6,runAhead:8,kh:.008,laneSat:3,kl:.002,mateMin:6,km:.004,thirdX:70,wOpt:.5};
export const SETTINGS={
 neutral:{passLength:.45},
 gain:{shot:.5,carry:.4,takeOn:.5,cross:.5,crossHeight:.5,crossTiming:.4,passLength:.3,forward:.3,passRisk:.5,spacePass:.4,switch:.6,side:.4,halfspace:.4,behind:.4,tackle:.2,defWidth:.25,buildWidth:.2,compactness:.6},
 q:{earlyX:92,longLen:25,shortLen:12,spaceLead:3,switchDy:25,laneHalf:6.8,laneWide:20.4,takeOnDist:4,laneK:.004,atkK:.004,holdK:.0004,defK:.6,pressK:.8},
 // roleTraits (flag `rtr`): base tendency per position (-1..+1, 0 = engine default), agreed table. attack = willingness to advance (forward candidate positions), carry = dribble keenness, shot, passLength, passRisk, defWork = share in defending (cover of threats), press = pressing readiness, hold = positional discipline (pull to the anchor).
 // roleDelta: named roles add to the position base (attack keys by attackRole, defWork/press/hold by defenseRole). WB = FB base + delta (agreed WB row minus FB row).
 roleTraits:{CB:{drop:-.5,behind:-.8,forward:-.2,attack:-.8,carry:-.6,shot:-.7,passLength:.2,passRisk:-.5,defWork:.8,press:-.2,hold:.8},FB:{drop:-.2,behind:-.2,forward:0,attack:-.2,carry:-.5,shot:-.3,passLength:0,passRisk:-.2,defWork:.5,press:0,hold:.4},DLP:{drop:.7,behind:-.3,forward:.1,attack:-.6,carry:-.4,shot:-.3,passLength:.5,passRisk:.4,defWork:.6,press:-.2,hold:.5},CM:{drop:.2,behind:.1,forward:.1,attack:.2,carry:0,shot:0,passLength:0,passRisk:.1,defWork:.2,press:.4,hold:0},W:{takeOn:.7,drop:-.3,behind:.6,forward:.3,attack:.6,carry:.6,shot:.3,passLength:-.2,passRisk:.3,defWork:-.2,press:.45,hold:-.3},ST:{takeOn:.3,drop:-.1,behind:.8,forward:.3,attack:.8,carry:.2,shot:.6,passLength:-.3,passRisk:.1,defWork:-.6,press:.4,hold:-.4}},
 roleDelta:{WB:{attack:.3,carry:.65,shot:.3,passRisk:.2,defWork:-.45,press:.1,hold:-.35}},
 // roleMul (flag `roles`): per-role multipliers of the action value, from the real/engine ratio of per-role action mix (StatsBomb 360, 850 team-matches; tools rolemix_real.py / rolemix_eng.mjs).
 // keys: shot cross (open-play crosses wide->box) fwd (pass >5 m forward) back (pass >5 m backward) long (pass >=28 m). Role key = attackRole||role (DLP = deep-lying playmaker, IF = inside forward, W = winger).
 roleMul:{
  GK:{fwd: 1.19, long: 1.23},
  FB:{cross: 4.8, fwd: 0.99, back: 1.01, shot: 0.96},
  DLP:{shot: 0.8, long: 1.12, fwd: 1.04, back: 0.96},
  CM:{shot: 1.84, cross: 2.54, fwd: 0.93, back: 1.07, long: 1.25},
  W:{shot: 2.42, cross: 3.4, fwd: 0.98, back: 1.02, long: 1.1},
  ST:{shot: 0.67, cross: 2.0, fwd: 1.0, back: 1.0},
  IF:{shot: 3.39, cross: 1.53, fwd: 0.98, back: 1.02, long: 1.1}
 },
 // presets: attack-direction bundles of sliders (TACT="0.preset=side"). side: wide lanes valued, wingers/full-backs run in behind and overlap; halfspace: half-space lanes valued, inside runs (underlap)
 // attackLane axis: s added to the sliders at attackLane=50 (mid) and =100 (high); 0 adds nothing. mid = the side preset measured on 2026-12-23 (side/overlap .7, boxRun .3, halfspace -.4, buildWidth .4)
 atk:{overlap:.8,boxRun:.8,underlap:.5,side:.2,shot:.5,passRisk:.5,forward:.5,behind:.5,takeOn:.3,carry:.2}, // 공격성향 (m.tactics[t].attack 0..100, 50 = no effect): added to these sliders; decision51 also uses P.nd.atk
 axis:{mid:{side:.7,overlap:.7,boxRun:.3,halfspace:-.4,buildWidth:.4},high:{side:1,overlap:1,boxRun:.6,halfspace:-.6,buildWidth:.8}},
 presets:{central:{attackLane:0},balanced:{attackLane:50},side:{attackLane:100},halfspace:{attackLane:0,halfspace:85,underlap:85,boxRun:65,side:30,buildWidth:35}}
};
P.settings=SETTINGS;
export const GLOBAL={
 shotTendency:1,        // 슛 선택 경향 (decision.SHOT_GAIN 배율; >1 슛 더 자주)
 crossTendency:1,       // 크로스 선택 경향 (CROSS_CAL 배율)
 loftTendency:1,        // 로빙/롱볼 선택 경향 (LOFT_CAL 배율)
 forwardPassDamping:1,  // 전진패스 가치 감쇠 K 배율 (<1 전진 억제, >1 전진 선호; 상한 1)
 kickNoise:1,           // 킥 오차 전반 (패스 sigma 배율; >1 부정확)
 shotPressureEffect:1,  // 압박 시 슛 오차·속도 손실 배율 (0 = 압박 무영향)
 pressLineBonus:1,      // 압박트리거·안전스텝에 의한 라인 상승폭 배율 (0 = 보너스 없음)
 blockSpeed:1,          // 수비 블록 이동 속도 상한 배율
 retreatSpeed:1,        // dsp 후퇴 속도 배율
 nextActionWeight:1,    // nav: 받은 뒤 할 수 있는 행동(준비도) 비중 (0 = 무시, 1 = 기본)
};
{const e=process.env.RW;if(e)for(const kv of e.split(',')){const[k,v]=kv.split('=');P.decision.recvWeight[k]=+v;}}
{const e=process.env.G;if(e)for(const kv of e.split(',')){const[k,v]=kv.split('=');if(k in GLOBAL)GLOBAL[k]=+v;}}
{const G=GLOBAL,D=P.decision,T=P.tactics,X=P.execution;
 D.SHOT_GAIN*=G.shotTendency;D.CROSS_CAL*=G.crossTendency;D.LOFT_CAL*=G.loftTendency;
 D.fwvK=Math.min(1,D.fwvK*G.forwardPassDamping);
 X.kick.sigma*=G.kickNoise;
 X.shotPressure.errorGain*=G.shotPressureEffect;X.shotPressure.speedLoss*=G.shotPressureEffect;
 T.trigBonus*=G.pressLineBonus;T.safeStepBonus*=G.pressLineBonus;
 T.speedRule.base*=G.blockSpeed;T.speedRule.perM*=G.blockSpeed;T.speedRule.min*=G.blockSpeed;T.speedRule.max*=G.blockSpeed;
 D.nav.weight*=G.nextActionWeight;T.retreat.vmax*=G.retreatSpeed;T.retreat.a*=G.retreatSpeed;T.retreat.b*=G.retreatSpeed;}

// ---- flag registry (F48 env: 'all' = defaults below, 'none' = all off, 'name' adds, '-name' removes, e.g. F48=all,-shp,dln)
export const FLAGS={
 // physics/rules
 bnd:{on:true,domain:'physics',desc:'ball leaves play only outside the real lines; interceptor aims at a reachable point'},
 offr:{on:true,domain:'rules',desc:'offside handling fixes'},
 fat:{on:true,domain:'body',desc:'fatigue separated from decision quality'},
 // tactics
 rel:{on:true,domain:'tactics',desc:'relative positioning fixes'},
 trk:{on:true,domain:'tactics',desc:'mark tracking floor'},
 run:{on:true,domain:'tactics',desc:'attackers behind support target may sprint'},
 fwd:{on:true,domain:'tactics',desc:'forward-lane placement'},
 free:{on:true,domain:'tactics',desc:'free-space bonus for support targets'},
 bkx:{on:true,domain:'tactics',desc:'attacking CB depth bounds'},
 zone:{on:true,domain:'tactics',desc:'winger own-half limit + striker floor above midfield'},
 lane2:{on:true,domain:'tactics',desc:'forward six: max 2 per lane, max 3 per height'},
 dln:{on:false,domain:'tactics',desc:'no +4/+5 m press/safe-step line bonus (lowers line; raises shots/goals)'},
 dsp:{on:false,domain:'tactics',desc:'faster retreat of block defenders'},
 // decision
 lane:{on:true,domain:'decision',desc:'decelerating-ball lane model'},
 xcon:{on:true,domain:'decision',desc:'first-touch contest on crosses'},
 xbox:{on:true,domain:'decision',desc:'first-touch contest on passes entering the box'},
 clr:{on:true,domain:'decision',desc:'clearance threshold on real completion scale'},
 fwv:{on:true,domain:'decision',desc:'forward-pass gain damped (K in config)'},
 shw:{on:true,domain:'decision',desc:'role weights on shot value'},
 norisk:{on:false,domain:'decision',desc:'disable counter-risk line drop'},
 nomove:{on:false,domain:'decision',desc:'no movement cost for back players'},
 route:{on:false,domain:'decision',desc:'absolute route-table value (rejected: shots collapse)'},
 rrel:{on:false,domain:'decision',desc:'relative route factor (rejected: shots collapse)'},
 xin:{on:false,domain:'decision',desc:'contest for in-box to in-box passes (no effect)'},
 x3:{on:false,domain:'decision',desc:'contest for final-third entries (no effect)'},
 sc:{on:false,domain:'decision',desc:'pass value scaled by receiver shot lane (more in-box shots, none outside)'},
 // execution
 combo:{on:false,domain:'decision',desc:'pass via a team-mate (wall, give-and-go, third man) planned and shared through m.combo48'},
 contact:{on:false,domain:'decision',desc:'tightly marking defenders no longer cut the pass; reception success falls with the nearest defender distance'},
 rpref:{on:false,domain:'decision',desc:'pass value scaled by receiver role weight (recvWeight)'},
 gkb:{on:false,domain:'decision',desc:'pressed defender gets a bonus for the pass back to the keeper'},
 gk2:{on:false,domain:'execution',desc:'keeper: longer dive reach, wider catch radius/speed, higher smother and dive-claim chance'},
 clr2:{on:false,domain:'decision',desc:'own box/third under pressure: no holding; safe pass else clearance; risky pass under heavy pressure in the box becomes a clearance'},
 drop:{on:false,domain:'tactics',desc:'back line drops 5-10 m at full speed when the ball runs at it or is behind it (engaging defender delays, the rest turn and sprint back)'},
 defr:{on:false,domain:'execution',desc:'defending side reacts faster than attackers (acceleration, ball observation delay, team plan interval)'},
 trans:{on:false,domain:'tactics',desc:'transition: nearest defender presses at once, others sprint back to goal-side depth after losing the ball'},
 tfoul:{on:false,domain:'rules',desc:'tactical foul to stop a counter when outnumbered'},
 gk3:{on:false,domain:'execution',desc:'keeper follows the predicted ball path into the box (claim/intercept point), catch check no longer needs the ball to move towards goal'},
 lanes:{on:true,domain:'tactics',desc:'5-lane shifting: ST mostly lane 3, CMs shift with the ball (lanes 2+3 / 2+4 / 3+4), vacated lanes filled from the second line'},
 fbret:{on:true,domain:'tactics',desc:'defending full-backs recover to the centre-back line unless the ball is within 5 m; a pressing full-back returns when a team-mate gets closer'},
 dmcap:{on:true,domain:'tactics',desc:'DM/DLP never beyond the second line (centre-midfielders), except at set pieces'},
 rdelay:{on:true,domain:'rules',desc:'realistic dead-ball waiting times (throw-in 20 s, goal kick 25 s, corner 28 s, free kick 24 s, penalty 35 s, kick-off 50 s)'},
 fin:{on:false,domain:'execution',desc:'shot conversion: finishing vs goalkeeper level (accuracy, shot speed, keeper reach)'},
 cal:{on:false,domain:'execution',desc:'calibration: pass execution/reception skill sensitivity, tempo by touch+judgment, CB/FB stability (only players with converted attributes)'},
 xcross:{on:false,domain:'execution',desc:'crossing: cross kick accuracy'},
 patn:{on:false,domain:'decision',desc:'patience: risk aversion on risky passes/carries'},
 lead:{on:false,domain:'tactics',desc:'leadership: nearby teammates get less fatigue decline and better defensive attributes'},
 dabs:{on:false,domain:'defence',desc:'defence attributes: absolute reference 75, range-type defence x P.dabs.gain, positioning x P.dabs.posGain (replaces opponent-relative)'},
 acc:{on:false,domain:'physics',desc:'acceleration time-constant range (75->x1, 100->x.4, 50->x1.6) and pace deviation x P.acc.paceK'},
 gkabs:{on:false,domain:'finishing',desc:'keeper reach absolute-level scaling (75 = unchanged)'},
 wshot:{on:false,domain:'decision',desc:'weaker shooters attempt shots at lower xG thresholds'},
 dint:{on:false,domain:'defence',desc:'interception: defender ball-touch range scaled by 1+(int-75)*P.dint.k'},
 dmark:{on:false,domain:'defence',desc:'marking: marker target lag/lead'},
 dpress:{on:false,domain:'defence',desc:'pressing: press speed cap and trigger eta'},
 dpos:{on:false,domain:'defence',desc:'positioning: defensive target error / ball-goal line pull'},
 crea:{on:false,domain:'decision',desc:'creativity: passes with estimated success < P.crea.thr get +(creativity-75)/P.crea.div on the physical reception/intercept quality only (pass choice unchanged)'},
 pat:{on:false,domain:'decision',desc:'preset pass patterns: 2:1 wall, ㄴ (forward then inside), ㄱ (side then forward), shared through m.combo48'},
 gkk:{on:true,domain:'decision',desc:'goal kick that would land on an opponent is redirected to the safest open team-mate'},
 gkpunch:{on:false,domain:'execution',desc:'keeper parry: to an open teammate, else wide, else over the end line (no forward punch into the pitch)'},
 cdef:{on:true,domain:'rules',desc:'defender touches near his own end line that he cannot turn for go over the end line (corners from tackled crosses and rushed clearances)'},
 fref:{on:true,domain:'rules',desc:'referee calibration: slightly fewer fouls, much rarer fouls (penalties) inside the box'},
 fcalm:{on:false,domain:'rules',desc:'fewer fouls whistled: tackle foul probability x k, tactical foul chance x t'},
 gk4:{on:false,domain:'execution',desc:'bolder keeper: longer lateral stretch, slide/dive claims and feet-smothers, higher success, no foul'},
 cbs:{on:false,domain:'tactics',desc:'beyond halfway a CB never stands ahead of an opponent'},
 gk5:{on:false,domain:'execution',desc:'keeper leaves the line/dives/smothers only at >=90% success'},
 drive:{on:false,domain:'decision',desc:'free lane: carry at full speed; opponent closing: pass or shoot'},
 snap:{on:false,domain:'physics',desc:'instant movement acceleration x1.5'},
 setp:{on:false,domain:'tactics',desc:'set-piece positions: cover holders on block-dependent lines, defenders mark 1:1 when kick is deep'},
 nd:{on:false,domain:'decision',desc:'new decision engine (ball holder): directional view with accuracy, pass/shot/carry rules of 2026-12-24, passer run into space'},
 ndg:{on:true,domain:'decision',desc:'new decision engine: keeper with the ball (full-back throw, long kick into space, hold up to 15 s, aerial long kick)'},
 ndm:{on:false,domain:'tactics',desc:'new decision engine: man-marking assignment, marking distance, press from the inside, far-side release and one-slot shift'},
 ndr:{on:false,domain:'tactics',desc:'new decision engine: transition (counter-press, tactical foul, retreat 30 m, box-line back line), defending runs, winger support'},
 ndl:{on:true,domain:'tactics',desc:'new decision engine: three-man back line spacing, line-to-line limits, centre-back advance cap'},
 gk6:{on:false,domain:'execution',desc:'keeper does not leave the line for a ball an opponent can trap or redirect first'},
 rec:{on:false,domain:'tactics',desc:'back line recovers at full speed whenever the ball (loose, in flight or carried) is behind the defender, not only when an owner exists'},
 dyn:{on:false,domain:'tactics',desc:'activity zones and anchor pull follow the team block (relative zones, stronger anchor pull)'},
 zones:{on:false,domain:'tactics',desc:'role activity zones from real heat maps (attack touches / defensive events, 4- and 3-back): candidates outside the role zone lose value'},
 gpf:{on:true,domain:'decision',desc:'no pass into the goal mouth, no pass to a keeper on his goal line (own goals by back pass / pass rolling in)'},
 roles:{on:false,domain:'decision',desc:'per-role action multipliers (P.settings.roleMul) calibrated on the real per-role action mix'},
 set:{on:true,domain:'decision',desc:'tactical-setting channels (sliders 0..100, neutral 50 = no effect): shot carry cross passRisk switch side halfspace behind tackle defWidth compactness ...; per-player traits/roleTraits add on top'},
 nav:{on:false,domain:'decision',desc:'pass value scaled by what the receiver can do next (pressure time vs turn time to goal)'},
 stmark:{on:false,domain:'tactics',desc:'opposing striker always marked: nearest CB within reach, DM/CM takes over when he drops'},
 compact:{on:false,domain:'tactics',desc:'back line narrows when opposing forwards stand in the central channel'},
 reflex:{on:false,domain:'execution',desc:'faster physical reactions: ball observation, trap/control settle, body turn, team plan interval (shot/pass/dribble deliberation unchanged)'},
 space:{on:false,domain:'tactics',desc:'free-space based position search for attackers (clearance from defenders, spacing from holder and team-mates)'},
 lift:{on:false,domain:'tactics',desc:'attacking team shape raised to the real depth profile, role depth caps, wingers level with midfielders'},
 sprint:{on:false,domain:'decision',desc:'ball holder with free corridor ahead dribbles at top speed towards goal'},
 plan:{on:false,domain:'decision',desc:'take-on in the final third has a decided next play (cross/cut-back/shot)'},
 drib2:{on:false,domain:'decision',desc:'role dribble preference: CB/FB much lower, wing-back slightly lower, winger higher'},
 rzone:{on:false,domain:'tactics',desc:'role activity zones (lane path x vertical range) and same-line left-right order kept when defending'},
 boxdef:{on:false,domain:'tactics',desc:'defence inside 28 m of our goal: stand-off markers (3 m goal-side) and cover for the most advanced unmarked attackers'},
 ppath:{on:false,domain:'decision',desc:'preferred pass targets by passer role in order (433): GK->CB/FB/ST, CB->FB/DM/GK/CM, FB->CB/W(same side)/CM/GK, DM->CM/CB/FB/W/GK/ST, CM->CM/DM/W/ST, W->FB/CM/ST, ST->CM/W'},
 thrtk:{on:false,domain:'rules',desc:'throw-ins are taken by the full-back of that side (within 40 m of the spot), otherwise the nearest outfield player'},
 fin75:{on:false,domain:'execution',desc:'finishing is a close-range accuracy correction: neutral at 75, better above (error x(1-.3*(f-75)/25) inside 14 m, fading out by 26 m), worse below'},
 gkbody:{on:false,domain:'physics',desc:'keeper body gaps: ball crossing at the legs gap, arm-leg flank or just above the face can pass even inside reach (more so for fast shots, weak keepers)'},
 gkaim:{on:false,domain:'decision',desc:'1v1 / close shots: extra aim candidates at the keeper legs gap, flanks, above the face and a chip over a keeper who has come out; best-valued shot is chosen'},
 shacc:{on:false,domain:'execution',desc:'global shot aim error multiplier P.shacc.k'},
 shpc:{on:false,domain:'execution',desc:'non-1v1 shots: pressure/chaser distance lowers accuracy and power scaled by composure; longShots affects accuracy only beyond 15 m'},
 lsrad:{on:false,domain:'execution',desc:'shots beyond 15 m: aim scatter radius at 25 m from longShots (100: 2 m, 75: 5 m, 50: 10 m)'},
 thrmk:{on:false,domain:'tactics',desc:'opponent throw-in: after the lines are placed, defenders man-mark attackers level with / behind the ball goal-side, deepest attacker first (covers attackers behind our back line)'},
 thrfm:{on:false,domain:'tactics',desc:'opponent throw-in: defending team shifts its lines so that the throw-in spot is at its 1.5 line (between back line and midfield)'},
 fkwall:{on:false,domain:'tactics',desc:'free kick within 30 m: wall of 3 (<=25 m: 5), others laid out like a corner (counter ST/W, FBs at posts, rest mark; attackers in the box)'},
 sblock:{on:false,domain:'tactics',desc:'defender cuts the shooting lane 2-3 m in front of a carrier inside 25 m of our goal'},
 escape:{on:false,domain:'decision',desc:'after 3 direction changes or 3.5 s on the ball outside the box, prefer a safe back pass to an unmarked teammate (GK, rear CB, DM/CB, CM/FB by role)'},
 lineup:{on:false,domain:'tactics',desc:'back line keeps its reference line while the ball is in the middle third and no drop trigger'},
 clr3:{on:false,domain:'decision',desc:'clearances only by CB/FB/DM/DLP, aimed wide not at the keeper'},
 edgepass:{on:false,domain:'decision',desc:'passes are not aimed within 2.5 m of the touchline'},
 fkform:{on:false,domain:'tactics',desc:'free-kick formation for long deliveries (defence drops, forwards advance, small movement)'},
 corner:{on:false,domain:'decision',desc:'shots aimed at the four goal corners (low/high, inside the post by the expected error) with a smaller kick error; value includes P(on target)'},
 rtrap:{on:false,domain:'execution',desc:'running first touch: speed kept, carry on in the running direction (1-3.5 m), decision delay 0.1 s when unpressed (requires trap)'},
 run:{on:false,domain:'execution',desc:'running with the ball: no braking to near carry points, faster dribbling pace when nobody is ahead'},
 mrange:{on:false,domain:'decision',desc:'mid-range shots (14-25 m) are valued less and kicked less accurately (-30% at 25 m)'},
 fdrop:{on:false,domain:'tactics',desc:'free ball carrier: back line drops, one CB stays tight on the striker'},
 shoulder:{on:false,domain:'tactics',desc:'nearest back defender runs to the goal-side shoulder of a runner attacking the line and duels for the ball'},
 grip:{on:false,domain:'physics',desc:'attacker chased by a defender alongside: acceleration x (strength diff)/strength; stronger defender only matches the attacker speed'},
 gksweep:{on:false,domain:'tactics',desc:'keeper steps up with the back line and sweeps balls played in behind'},
 cover2:{on:false,domain:'tactics',desc:'back-line cover: when one defender engages the attacker the neighbour drops behind him (no flat line)'},
 sdef:{on:false,domain:'tactics',desc:'defending: narrower shape; vs a stronger opponent the back line sits deeper and retreats further'},
 dacc:{on:false,domain:'decision',desc:'shot decision uses the realised extra error (far scatter, 1v1 composure, pressure/chase x composure) when valuing a shot'},
 gkdef:{on:false,domain:'execution',desc:'keeper attributes (handling, diving, reflexes, rushing, positioning) drive save probability and body-gap holes'},
 gkprob:{on:false,domain:'execution',desc:'keeper save is probabilistic inside the reach envelope (deep = near certain, edge = unlikely), not a wall'},
 cbcap:{on:false,domain:'tactics',desc:'back line never higher than (most advanced opposing outfield player - P.cbcap.margin)'},
 safe2:{on:false,domain:'decision',desc:'safer pass choice: success bonus/penalty, 10-20 m ground passes favoured, 20-30 m (and >30 m) ground passes costlier, through balls only for playmakers'},
 plong:{on:false,domain:'decision',desc:'extra cost P.plong.cost on ground passes between P.plong.from and P.plong.to m (fewer 20-30 m ground passes)'},
 ireach:{on:false,domain:'defence',desc:'defender ball-touch (interception) range x P.ireach.k'},
 psafe:{on:false,domain:'decision',desc:'failed-pass loss x P.psafe.k in the pass value (safer pass choice, higher completion)'},
 gk1v1:{on:false,domain:'physics',desc:'keeper reach x P.gk1v1.k on shots taken with no outfield defender between shooter and goal within maxD m (one-on-one conversion)'},
 aimsafe:{on:false,domain:'decision',desc:'shot value x probability that the kick error leaves the ball between the posts: aim away from the posts when the error is large'},
 dl8:{on:false,domain:'tactics',desc:'opposing midfielder/forward on the ball: back line drops P.dl8.drop m below the opponent most advanced outfield player (reference), presser excluded'},
 dsprint:{on:false,domain:'tactics',desc:'defenders beaten by the ball carrier turn and sprint at full speed to his goal side (P.dsprint) instead of back-pedalling at line speed'},
 fastT:{on:false,domain:'decision',desc:'extra carry/hold cost in the opponent third (P.fastT.third) and box (P.fastT.box): quicker decisions, earlier shots'},
 gk1:{on:false,domain:'decision',desc:'no field defender between holder and keeper: sprint (needs sprint) to P.gk1.stop m from goal, then shoot at once'},
 gkfix:{on:false,domain:'decision',desc:'keeper far (>P.gkfix.far m) from his goal line when a ball heads for goal: drop back to P.gkfix.stand m from the line on the ball path instead of freezing in place and sliding sideways to the goal-line crossing point'},
 box3:{on:false,domain:'decision',desc:'ball holder inside the opponent penalty box must shoot or pass within P.box3.limit seconds of getting the ball there (no longer dribbling or holding)'},
 fpl:{on:false,domain:'decision',desc:'final-third plays by role: winger cut-in to the box corner / byline cut-back / cross, hold-up striker through-ball / lay-off / spread, striker run behind after lay-off, post runs and cut-back positions when the winger reaches the byline'},
 rtr:{on:true,domain:'decision',desc:'full-back vs wing-back role traits (P.settings.roleTraits): full-back stays in the side lane, dribbles less; wing-back overlaps, dribbles and crosses more'},
 sep:{on:false,domain:'tactics',desc:'minimum 4 m separation between team-mates (magnet-like personal space) incl. the ball holder'},
 spread:{on:false,domain:'tactics',desc:'attack support targets keep a minimum distance from the ball holder (anti-crowding)'},
 psup:{on:false,domain:'tactics',desc:'designated pass options (back/central) move to playable spots'},
 otp:{on:false,domain:'decision',desc:'one-touch pass on reception: safe pass to a free team-mate or through ball to a runner; chance rises with opponent proximity'},
 tmlane:{on:false,domain:'decision',desc:'a team-mate standing on the pass line lowers pass success'},
 pre:{on:false,domain:'decision',desc:'receiver scans while the ball travels: checks to the ball under pressure and pre-turns the body towards the best option'},
 trap:{on:false,domain:'execution',desc:'directional first touch: after control the player moves towards the side with fewer opponents (keeps running direction when on the run)'},
 dview:{on:false,domain:'decision',desc:'directional view for the ball holder; body turns raise the pass preference'},
 crnd:{on:false,domain:'tactics',desc:'corner kick defending layout (counter runner, FBs on posts, rest around the box)'},
 swr:{on:false,domain:'decision',desc:'switch of play only by playmaker roles; others only when certain'},
 gkup:{on:false,domain:'tactics',desc:'keeper holds the ball: team pushes up (shape computed from a forward reference point)'},
 bdir:{on:false,domain:'execution',desc:'smooth ball position in front of the carrier (no jitter on direction changes)'},
 cinr:{on:false,domain:'decision',desc:'carry inertia: turning away from the running direction costs'},
 ndp:{on:false,domain:'decision',desc:'new decision engine: every estimated pass/take-on success is multiplied by 1-penalty (0.2)'},
 shfree:{on:true,domain:'execution',desc:'shot error x P.execution.shotFree.gain when no opponent is within 3 m (free shot)'},
 lane0:{on:true,domain:'decision',desc:'ground passes through an opponent\'s tackle range (line within P.lane0.R m) are dropped in the own half; in the attacking half kept only when success is high'},
 safe3:{on:true,domain:'decision',desc:'own third: only safe passes (success >= P.safe3.thr) or clearance; no carrying under pressure'},
 ndt:{on:false,domain:'decision',desc:'first touch: one-touch pass if an open pass exists, otherwise the touch moves the player 1-2 m (forward / away from the nearest opponent) and the pass is decided again there; replaces the receive wait'},
 ndk:{on:true,domain:'tactics',desc:'goalkeeper holds the ball: both teams are sent back to their neutral (home) positions at top speed'},
 ndz:{on:true,domain:'decision',desc:'hard activity zone: targets below role heat-map fit floor are pulled back toward home'},
 kdir:{on:true,domain:'execution',desc:'kick range/loft/accuracy by body-to-kick angle, heel pass'},
 shp:{on:true,domain:'execution',desc:'shot error/speed worse under pressure'},
};
export const FLAG_KEYS=Object.keys(FLAGS);
export function resolveFlags(spec){const v=(spec??'all').trim(),toks=v.split(',').map(x=>x.trim()).filter(Boolean),none=v==='none';const f={};
 for(const k of FLAG_KEYS)f[k]=none?false:(toks.includes('all')||toks.length===0)?FLAGS[k].on:false;
 for(const t of toks){if(t==='all'||t==='none')continue;if(t[0]==='-'){if(t.slice(1) in f)f[t.slice(1)]=false;}else if(t in f)f[t]=true;}
 return f;}

export const sat=s=>{const a=Math.min(1,Math.abs(s));return Math.sign(s)*(1-Math.pow(1-a,P.sat.p));}; // diminishing returns: ability effect s in [-1,1] (75 = 0) saturates (marginal gain shrinks as ability rises)
const _cl=(v,a,b)=>Math.max(a,Math.min(b,v));
// lsrad: beyond P.shpc.farD m the aim scatter is a radius at 25 m set by longShots (100 -> r100, 75 -> r75, 50 -> r50), scaled by distance
export const lsRatio=(p,gd,long)=>{const w=_cl((gd-P.shpc.farD)/P.shpc.farR,0,1);if(!w)return 1;const ls=_cl(p.longShots??75,25,100),R=ls>=75?P.shpc.r75-(P.shpc.r75-P.shpc.r100)*sat((ls-75)/25):P.shpc.r75+(P.shpc.r50-P.shpc.r75)*sat((75-ls)/25);return 1+w*(R/25/((P.corner.sd0+P.corner.sdG*gd)*(1+(.75-long)*1.6))-1);};
// dacc: the shot decision sees the same extra error the kick will apply (far scatter, 1v1 composure, pressure/chase x composure) so expected value matches what really happens
export const execErr=(p,gd,oo,es)=>{const long0=_cl((p.longShots??75)/100,0,1),long=.75+(long0-.75)*_cl((gd-P.shpc.farD)/P.shpc.farR,0,1);let e=lsRatio(p,gd,long);if(oo){e*=P.shacc.oo*_cl(1-sat(((p.a32?.composure??75)-75)/25)*25/P.shacc.ooSpan,.5,1.5);}else{const K=P.shpc;let nd=99,cs=0;for(const o of es){if(o.role==='GK')continue;const dx=p.x-o.x,dy=p.y-o.y,dd=Math.hypot(dx,dy);if(dd<nd){nd=dd;cs=Math.max(0,((o.vx??0)*dx+(o.vy??0)*dy)/(dd||1));}}const f=_cl(1-Math.max(0,nd-K.chase*cs)/K.R,0,1),cf=_cl(1-sat(((p.a32?.composure??75)-75)/25)*25/K.span,K.cmin,K.cmax);e*=(1+K.err*f*cf)*(1+(P.shacc.k-1)*(1-_cl((gd-K.farD)/K.farR,0,1)));}return e;};
export const finAcc=(p,gd,oo)=>{const F=P.fin75,f=p.sk?.shoot??F.base,w=1-Math.max(0,Math.min(1,(gd-F.d0)/F.d1)),d=sat(Math.max(-1,Math.min(1,(f-F.base)/F.span)));return 1-(oo?F.k1:F.k)*d*w;};
