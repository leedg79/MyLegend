/* LEGEND LIFE dialogue lab — experimental, read-only relative to career/IndexedDB.
   v13.1 graph, provisional selection weights; not a production personality or memory engine. */
(function(root,factory){
  if(typeof module==='object'&&module.exports) module.exports=factory(require('./dialogue-lab-pack.js'));
  else root.LegendDialogueLab=factory(root.LegendDialoguePack);
})(globalThis,function(pack){
  'use strict';
  if(!pack) throw new Error('대화팩 로드 실패');
  const clamp=(n,a=0,b=100)=>Math.min(b,Math.max(a,Number.isFinite(+n)?+n:a));
  const stages=['초면','면식','우호','관심','친밀','매우 친밀'];
  const stageOf=x=>x<10?0:x<25?1:x<45?2:x<65?3:x<85?4:5;
  const profiles={balanced:'균형형',empathetic:'공감형',playful:'유희형',analytical:'논리형',reticent:'과묵형',impulsive:'즉흥형',direct:'직설형'};
  const intentions={casual:'편하게 얘기하기',brief:'가볍게 인사하고 헤어지기',discover:'좀 더 알아가기',bond:'친해지기',serious:'진지하게 이야기하기'};
  const proposalGroups=new Set(['G13R-01','G13R-03','G13R-05','G13R-07','G13R-08']);
  const gmap=new Map(pack.groups.map(g=>[g.id,g]));
  // Only recall details actually supported by the simulated OPEN exchange.
  const memoryLines={
    'G13R-01':['그때 영화 보다가 팝콘 먹는 것도 잊었다고 했잖아요. 그 얘기가 또 생각났어요.','하하, 맞아요. 조용해서 소리 낼까 봐 눈치 봤죠.','그렇게 같이 보고 얘기하니 더 오래 기억나는 것 같아요.','그러게요. 그때의 느낌이 아직도 남아 있네요.'],
    'G13R-02':['전에 안내가 생각보다 어렵다고 얘기했잖아요. 생각나더라고요.','아, 맞아요. 직접 써 보니까 다르다는 얘기였죠.','그때처럼 써 본 사람들 이야기도 들어 보면 좋겠어요.','네. 사람마다 느낀 게 다를 수 있으니까요.'],
    'G13R-03':['지난번 라이벌전 보고 제가 목이 아프다고 했던 거 기억나요?','하하, 저도 덩달아 소리 질렀죠.','경기 내용만이 아니라 그날 분위기가 기억나요.','그러게요. 같이 보니까 더 신나던데요.'],
    'G13R-04':['전에 다들 예상했던 거랑 발표가 달라서 웃었던 얘기 있잖아요.','하하, 맞아요. 저도 진짜인 줄 알았어요.','그때 생각하면 좀 더 기다려 봐야겠다는 생각이 들어요.','네, 모르는 건 모른다고 하는 게 마음 편하죠.'],
    'G13R-05':['전에 지도 보고도 반대로 간다는 얘기했었죠? 그게 생각나더라고요.','하하, 맞아요. 저는 가끔 그렇게 돼요.','그렇게 돌아다니다가 좋은 곳 발견하면 다행이죠.','그러게요. 언제나 나쁜 일만 있는 건 아니니까요.'],
    'G13R-06':['전에 새들은 길을 어떻게 찾는지 궁금하다고 얘기한 거 생각나요?','아, 맞아요. 길 표시도 없는데 신기하다고 했죠.','아직도 궁금해요. 사람은 지도 없이 다니기도 어려운데요.','하하, 저도 지도 없으면 헤매잖아요.'],
    'G13R-07':['전에 큰 그림 앞에서 느낌이 완전히 다르다고 얘기했잖아요.','맞아요. 화면으로 봤을 때랑 꽤 달랐죠.','그런 그림은 사진만으로는 기억하기 어려울 것 같아요.','그러게요. 실제로 마주했을 때가 기억에 남아요.'],
    'G13R-08':['전에 음악 듣다가 둘 다 박자 타고 있었던 거 기억나요?','하하, 맞아요. 저도 발 움직이고 있었죠.','그날은 그냥 음악 듣는 것만으로도 좋았어요.','네. 그럴 때가 있죠.'],
    'G13R-09':['전에 행사 음식 보면서 무슨 의미인지 궁금하다고 했잖아요.','아, 맞아요. 정확한 건 둘 다 잘 몰랐죠.','비슷한 행사나 음식 얘기 나오면 그때 생각이 나요.','그러게요. 실제로 어떤 전통인지 알면 재미있겠네요.'],
    'G13R-10':['전에는 오랫동안 기다렸던 성과라고 말씀하셨죠. 그 뒤로 어떤 기분인지 궁금했어요.','그때 얘기를 기억하시네요.','네. 그날 축하할 수 있어서 좋았거든요.','고마워요. 기억해 주셔서요.'],
    'G13R-11':['전에 할인 표시 붙으면 갑자기 필요해진다고 얘기했었죠?','하하, 맞아요. 안 사면 손해 보는 것 같다고요.','그런 표시 볼 때마다 그 얘기가 생각나요.','하하, 그럼 필요부터 확인해야겠네요.']
  };
  // Two explicitly authored variants of each first utterance, never noun/ending substitution across the corpus.
  const openVariants={
    'G13R-01':{direct:'이 감독, 관객을 엄청 긴장시키네요.',reticent:'저 감독 영화는 긴장이 되네요. 생각보다요.'},
    'G13R-02':{direct:'안내문하고 실제 이용하는 느낌이 꽤 다르네요.',reticent:'써 보니까 좀 다르더라고요. 안내문에서 기대했던 거랑요.'},
    'G13R-03':{direct:'오늘 경기 정말 열심히 봤네요. 목이 아파요.',reticent:'아, 목이 좀 아프네요. 오늘 저도 많이 소리 질렀나 봐요.'},
    'G13R-04':{direct:'결국 다들 예상이 빗나갔네요.',reticent:'아, 발표가 예상하고 좀 달랐네요. 거의 다요.'},
    'G13R-05':{direct:'여행할 때마다 저는 길을 한 번씩 잃어요.',reticent:'저는 여행 가면 좀 헤매요. 꼭 한 번씩요.'},
    'G13R-06':{direct:'저 새들은 멀리 가는데 어떻게 방향을 알까요?',reticent:'저렇게 먼 데까지 가는 새들 있잖아요. 길은 어떻게 찾는 걸까요?'},
    'G13R-07':{direct:'실제로 보니까 사진보다 훨씬 큰데요.',reticent:'사진으로는 몰랐어요. 이게 이렇게 클 줄은요.'},
    'G13R-08':{direct:'이 곡 들으면 자꾸 어깨가 움직이네요.',reticent:'저도 모르게 박자를 타게 되네요. 이 곡요.'},
    'G13R-09':{direct:'여기 같은 음식이 계속 보이네요. 행사용인가 봐요.',reticent:'저 음식이 여기저기 보이네요. 오늘 행사랑 관련이 있을까요?'},
    'G13R-10':{direct:'이번 일 잘됐네요. 지금 기분은 어떠세요?',reticent:'정말 축하해요. 오래 기다리신 것 같은데, 기분은 좀 어떠세요?'},
    'G13R-11':{direct:'할인 표시만 붙으면 관심 없던 것도 보게 되죠.',reticent:'저는 할인이라고 써 있으면요. 원래 안 보던 것도 보게 되더라고요.'}
  };
  function snapshot(r={},pi={},player={},week=null){
    const p=r.personality??pi.personality??r.temperament??pi.temperament;
    const known=Object.keys(profiles).find(k=>p===k||p===profiles[k]);
    const heroAge=Number(player.age),npcAge=Number(pi.age);
    let standing='미확인';
    if(Number.isFinite(heroAge)&&heroAge>0&&Number.isFinite(npcAge)&&npcAge>0) standing=npcAge>heroAge?'연상':npcAge<heroAge?'연하':'동년배';
    if(pi.category==='구단'&&/감독|코치|단장|구단주/.test(pi.title??'')) standing='구단 상위 직위'+(standing==='미확인'?'':' · '+standing);
    return Object.freeze({id:String(r.id??'sample'),name:String(r.name??'실험 NPC'),hero:String(player.name??'주인공'),heroKey:String(player.name??'sample')+'|'+String(player.age??''),week,category:String(pi.category??'지인'),title:String(pi.title??''),standing,intimacy:clamp(r.intimacy??35),trust:clamp(r.trust??40),respect:clamp(r.respect??40),conflict:clamp(r.conflict??0),profile:known??'balanced',profileKnown:!!known});
  }
  const available=s=>pack.groups.filter(g=>stageOf(s.intimacy)>=g.min);
  const kind=id=>id.split('-').slice(2,-1).join('-');
  const num=id=>Number(id.split('-').at(-1));
  const recordKey=(s,g)=>s.heroKey+'|'+s.id+'|'+g.id;
  const storeKey='legend-dialogue-lab-v13.1-only';
  let volatile={};
  const getMem=()=>{try{return JSON.parse(sessionStorage.getItem(storeKey)||'{}')}catch{return volatile}};
  function putMem(key,value){const m=getMem();m[key]=value;volatile=m;try{sessionStorage.setItem(storeKey,JSON.stringify(m))}catch{/* session only */}}
  function forgetMem(){volatile={};try{sessionStorage.removeItem(storeKey)}catch{}}
  const getRecord=(s,g)=>getMem()[recordKey(s,g)]||null;
  function pick(w,rng){const sum=w.reduce((a,x)=>a+Math.max(0,x[1]),0);if(sum<=0)return null;let q=rng()*sum;for(const [v,n] of w){q-=Math.max(0,n);if(q<0)return v;}return w.at(-1)?.[0]??null;}
  function seeded(seed){let a=(+seed||1)>>>0;return()=>{a+=0x6D2B79F5;let t=a;t=Math.imul(t^(t>>>15),t|1);t^=t+Math.imul(t^(t>>>7),t|61);return((t^(t>>>14))>>>0)/4294967296;};}
  class Session {
    constructor(config){
      this.s=config.snapshot;this.g=gmap.get(config.group);this.intent=config.intent??'casual';this.profile=config.profile??this.s.profile;
      this.mood=config.mood??'normal';this.heroProfile=config.heroProfile??'reticent';this.rng=config.rng??Math.random;this.log=[];this.trace=[];this.visited=new Set();this.phase='running';this.proposal='';this.openDone=false;this.emitted=0;this.points=0;this.impact={intimacy:0,trust:0,conflict:0,satisfaction:0};
      if(!this.g || stageOf(this.s.intimacy)<this.g.min){this.g=null;this.next='GREETING-01';this.aRole=config.role==='npc'?'npc':'hero';return;}
      const prior=config.useMemory?getRecord(this.s,this.g):null;
      this.aRole=prior?.aRole??(config.role==='npc'?'npc':config.role==='hero'?'hero':this.mood==='tired'?'hero':this.rng()<.5?'npc':'hero');
      this.memory=!!prior;this.next=this.g.id+(prior?'-MEM-01':'-OPEN-01');
      const energy=this.mood==='tired'?30:this.mood==='enthusiastic'?86:64;
      this.interest=clamp(42+this.s.intimacy*.18+this.s.trust*.22-this.s.conflict*.36+(this.mood==='enthusiastic'?24:this.mood==='tired'?-30:0)+(this.profile==='reticent'?-12:this.profile==='playful'?8:0));
      this.energy=energy;
      this.trace.push({event:'start',context:this.g.context,reason:'실험용 가상 상황 확정; 실제 커리어에서 수행한 사건 아님',initialInterest:Math.round(this.interest),memory:this.memory});
    }
    roleOf(w){return w==='A'?this.aRole:this.aRole==='hero'?'npc':'hero';}
    eligibleProposal(){return this.s.intimacy>=25&&this.s.trust>=20;}
    priorityBranches(){
      const st=stageOf(this.s.intimacy), interest=this.interest;
      const goal=this.intent;
      let p1=25+interest*.5,p2=18,p3=8+interest*.15;
      if(this.profile==='playful'||this.profile==='empathetic')p1+=22;
      if(this.profile==='analytical'||this.profile==='direct')p2+=38;
      if(this.profile==='reticent')p3-=10;
      if(goal==='serious'){p2+=16;p3+=17;}if(goal==='discover'){p2+=12;p3+=12;}if(goal==='bond')p3+=32;if(goal==='brief'){p1+=12;p3=0;}
      if(st<2)p3=0;
      if(proposalGroups.has(this.g.id)&&!this.eligibleProposal())p3=0;
      if(this.g.id==='G13R-09'&&st<3)p3=0; // personal dietary boundaries are voluntary
      if(this.g.id==='G13R-10'&&st<4)p3=0; // deeper emotional issues
      if(this.g.id==='G13R-11'&&st<3)p3=0; // private regret
      if(this.mood==='tired')p3=0;
      return [['P1',p1],['P2',p2],['P3',p3]];
    }
    shouldRefuse(){if(this.aRole!=='hero')return false; if(this.mood==='tired')return this.rng()<.8;return this.rng()<Math.max(.02,Math.min(.7,(45-this.interest)/80+this.s.conflict/180));}
    selectAfter(id){
      if(!this.g)return id==='GREETING-01'?'GREETING-02':id==='GREETING-02'?'GREETING-03':null;
      const choices=(pack.edges[id]??[]).filter(x=>!this.visited.has(x[0]));
      const k=kind(id),j=num(id);
      const usable=x=>choices.find(y=>y[0]===this.g.id+'-'+x+'-01');
      if(k==='OPEN'&&j===1){const r=usable('REF');if(r&&this.shouldRefuse()){this.trace.push({event:'boundary',reason:'현재 관심·에너지·대화 방침에 따라 보류'});return r[0];}}
      if((k==='OPEN'||k==='MEM')&&j===4){
        if(k==='OPEN')this.openDone=true;
        if(this.intent==='brief'){this.neutral=[{who:'hero',text:'저는 슬슬 가 볼게요. 잠깐 얘기해서 좋았어요.'},{who:'npc',text:'네, 다음에 봐요.'}];return null;} if(this.interest<15||this.energy<15)return null;
        const selected=pick(this.priorityBranches().filter(([p])=>usable(p)),this.rng);
        if(selected){this.trace.push({event:'목적 선택',target:selected,reason:pack.segments[this.g.id+'-'+selected].condition,simulated:true});return usable(selected)[0];}
        return null;
      }
      const straight=choices.find(x=>kind(x[0])===k);
      if(straight)return straight[0];
      if(k==='REF')return null;
      if(this.emitted>=38||this.energy<22||this.intent==='brief')return null;
      if(/^B[12]$/.test(k)){
        const target=choices.find(x=>this.priorityBranches().some(([p,w])=>w>0&&kind(x[0])===p));
        if(target){this.trace.push({event:'목적 전환 완료',target:kind(target[0]),reason:'브리지 발화 수용 및 목적 후보 적합'});return target[0];}
        return null;
      }
      const alternatives=choices.filter(x=>['EXT','B1','B2'].includes(kind(x[0])));
      // Do not repeat an already visited purpose; avoid bridges to barred goals.
      const safe=alternatives.filter(x=>{
        const targetKind=kind(x[0]);
        if(targetKind==='EXT')return this.interest>=45&&this.mood!=='tired';
        const last=this.g.id+'-'+targetKind+'-02';
        const to=(pack.edges[last]??[]).find(y=>/^P[123]$/.test(kind(y[0])));
        return to&&!this.visited.has(to[0])&&this.priorityBranches().some(([p,w])=>w>0&&kind(to[0])===p);
      });
      if(safe.length&&this.interest>=40){
        const stay=clamp(this.interest+this.energy*.24+(this.intent==='bond'?10:0),0,88)/100;
        if(this.rng()<stay){
          const next=pick(safe.map(x=>[x[0],kind(x[0])==='EXT'?(this.intent==='casual'||this.profile==='playful'?65:35):50]),this.rng);
          this.trace.push({event:kind(next)==='EXT'?'즐거운 대화 연장':'목적 전환',target:kind(next),reason:pack.segments[this.g.id+'-'+kind(next)].condition,simulated:true});return next;
        }
      }
      return null;
    }
    choiceNeeded(id){
      if(!this.g||this.proposal||!proposalGroups.has(this.g.id)||kind(id)!=='P3')return false;
      return num(id)===(this.aRole==='hero'?5:6);
    }
    decide(yes){
      if(this.phase!=='choice')return;
      this.proposal=yes?'관심 표현':'보류';
      this.trace.push({event:'사용자 개입',reason:this.proposal+' — 실제 약속 생성 없음'});
      if(!yes){this.phase='running';this.neutral=[{who:'hero',text:'오늘은 그냥 얘기만 나눠요. 다음에 생각해 봐요.'},{who:'npc',text:'네, 괜찮아요. 편하게 얘기하는 것도 좋죠.'}];this.next=null;}
      else this.phase='running';
    }
    finish(reason='대화 마무리'){
      if(this.phase==='ended')return;this.phase='ended';this.next=null;
      const refused=this.log.some(x=>x.segment==='REF');
      const engaged=this.log.some(x=>/^P[123]$/.test(x.segment));
      const joyful=this.log.some(x=>x.segment==='EXT');
      this.impact={intimacy:engaged?(joyful?2:1):0,trust:engaged||refused?1:0,conflict:0,satisfaction:engaged?(joyful?3:2):0};
      // No game state mutation; only record the fictional conversation in this tab on exact completed opening.
      if(this.g&&this.openDone){putMem(recordKey(this.s,this.g),{aRole:this.aRole,week:this.s.week,context:this.g.context});}
      this.trace.push({event:'종료',reason,impact:this.impact,simulated:true});
    }
    step(){
      if(this.phase==='ended')return {type:'end'};
      if(this.phase==='choice')return {type:'choice'};
      if(this.neutral?.length){const line={...this.neutral.shift(),segment:'보류',id:'neutral-'+this.emitted++};this.log.push(line);return {type:'line',line};}
      if(!this.next){this.finish();return {type:'end'};}
      const id=this.next;
      if(this.choiceNeeded(id)){this.phase='choice';return{type:'choice'};}
      let n=pack.nodes[id],k=kind(id),j=num(id);
      if(!this.g){k='인사';n=id==='GREETING-01'?['A','안녕하세요.','인사']:id==='GREETING-02'?['B','안녕하세요.','인사']:['A','그럼 좋은 하루 보내세요.','종료'];}
      if(!n||this.visited.has(id)){this.finish('연결 보류');return{type:'end'};}
      this.visited.add(id);
      let text=n[1],who=this.roleOf(n[0]);
      if(k==='MEM')text=memoryLines[this.g.id]?.[j-1]??text;
      if(k==='OPEN'&&j===1){const profile=who==='hero'?this.heroProfile:this.profile;text=openVariants[this.g.id]?.[profile]??text;}
      const line={id,who,text,reaction:n[2],segment:k};
      this.log.push(line);this.emitted++;
      if(k==='OPEN'&&j===4)this.openDone=true;
      if(/^P[123]$/.test(k)||k==='EXT'){this.energy=Math.max(0,this.energy-2);this.interest=clamp(this.interest+(k==='P2'?0:.5));}
      this.next=this.selectAfter(id);
      return{type:'line',line};
    }
  }
  const api={Session,snapshot,stageOf,available,seeded,getRecord,forgetMem,pack,profiles,intentions,stages};
  if(typeof document==='undefined')return api;
  const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const samples=[
    {id:'s-peer',name:'친구 NPC',intimacy:63,trust:62,respect:50,conflict:5,pi:{category:'친구',age:19}},
    {id:'s-club',name:'코치 NPC',intimacy:38,trust:55,respect:75,conflict:2,pi:{category:'구단',title:'코치',age:43}},
    {id:'s-neighbor',name:'이웃 NPC',intimacy:17,trust:30,respect:40,conflict:0,pi:{category:'지역',age:58}},
    {id:'s-close',name:'가까운 친구 NPC',intimacy:90,trust:85,respect:72,conflict:2,pi:{category:'친구',age:19}}
  ];
  let ui=null,timer=null,session=null,paused=false,localPeople=[],selected='',localMode=false;
  function currentGame(){
    try{if(typeof data!=='undefined'&&data?.player&&Array.isArray(data.relationships))return data;}catch{}return null;
  }
  function people(){
    const d=currentGame();
    if(d){localMode=false;return d.relationships.map(r=>snapshot(r,d.people_info?.[r.id]??{},d.player,d.week)).filter(r=>r.id);}
    localMode=true;return samples.map(r=>snapshot(r,r.pi,{name:'주인공',age:19},0));
  }
  function stopTimer(){if(timer!==null)clearTimeout(timer);timer=null;}
  function close(){stopTimer();if(ui?.open)ui.close();session=null;}
  function ensureUI(){
    if(ui)return ui;
    const style=document.createElement('style');
    style.textContent=`
    #ldlab{color:#e7edf5;background:#111c2b;border:1px solid #34455d;border-radius:18px;padding:0;width:min(720px,94vw);max-height:90vh;max-height:90dvh;overscroll-behavior:contain;font:14px/1.55 system-ui,-apple-system,sans-serif;box-shadow:0 22px 70px #0008;overflow:auto;z-index:9999}
    #ldlab::backdrop{background:#050b13c4}
    #ldlab *{box-sizing:border-box} #ldlab h2{margin:0;font-size:19px;color:#fff} #ldlab h3{margin:0 0 8px}
    #ldlab header{display:flex;justify-content:space-between;gap:8px;align-items:center;padding:15px 17px;border-bottom:1px solid #314257;position:static;background:#142238}
    #ldlab .labbody{padding:16px} #ldlab .labsub{color:#a9b8ce;font-size:12px;margin:6px 0 12px}
    #ldlab label{display:block;color:#bdcce0;font-size:12px;margin:10px 0 4px}
    #ldlab select,#ldlab button{font:inherit;border:1px solid #38516a;background:#1b2d43;color:#edf4ff;border-radius:9px;padding:9px 12px;min-height:40px;width:auto}
    #ldlab select{width:100%;max-width:100%;min-width:0} #ldlab button{cursor:pointer} #ldlab button:disabled{opacity:.5}
    #ldlab button.labprimary{background:#4b88de;border-color:#70a5ec;color:#07162b;font-weight:700}
    #ldlab .labgrid{display:grid;grid-template-columns:1fr 1fr;gap:8px 14px}
    #ldlab .labinfo{background:#0b1522;border:1px solid #314257;border-radius:12px;padding:12px;margin:10px 0;color:#c8d3e4}
    #ldlab .labactions{display:flex;align-items:center;flex-wrap:wrap;gap:8px;margin-top:12px}
    #ldlab .labactions button{flex:1;min-width:110px}
    #ldlab .lablog{max-height:43vh;min-height:150px;overflow:auto;display:flex;flex-direction:column;gap:9px;padding:10px 0;scrollbar-width:thin}
    #ldlab .labmsg{max-width:86%;padding:10px 13px;border-radius:13px;background:#243b53;border:1px solid #39546e;align-self:flex-start;white-space:pre-wrap;overflow-wrap:anywhere}
    #ldlab .labmsg.hero{background:#244d76;border-color:#3f6b94;align-self:flex-end}
    #ldlab .labmsg small{display:block;color:#adbed3;font-size:11px;margin-bottom:4px}
    #ldlab .labtrace{font-size:12px;color:#a9b8ce;white-space:pre-wrap;overflow-wrap:anywhere;max-height:180px;overflow:auto}
    #ldlab .labflag{color:#f4cb79} #ldlab .labrow{display:flex;align-items:center;gap:6px;margin:10px 0} #ldlab .labrow input{width:18px;height:18px}
    @media(max-width:480px){#ldlab .labgrid{grid-template-columns:1fr} #ldlab .labbody{padding:12px}#ldlab .lablog{max-height:38vh}}
    `;
    document.head.appendChild(style);
    ui=document.createElement('dialog');ui.id='ldlab';ui.setAttribute('aria-label','LEGEND 대화 실험');document.body.appendChild(ui);
    ui.addEventListener('close',()=>{stopTimer();session=null;});
    ui.addEventListener('cancel',()=>{stopTimer();session=null;});
    ui.addEventListener('click',ev=>{const b=ev.target.closest('button[data-lab]');if(!b)return;const cmd=b.dataset.lab;if(cmd==='close')close();else if(cmd==='start')start();else if(cmd==='pause'){paused=!paused;renderSession();if(!paused)schedule();else stopTimer();}else if(cmd==='step'){stopTimer();paused=true;tick();}else if(cmd==='exit'){stopTimer();session.finish('사용자 대화 종료');renderSession();}else if(cmd==='yes'||cmd==='no'){session.decide(cmd==='yes');paused=false;renderSession();schedule();}else if(cmd==='again')showSetup(selected);else if(cmd==='forget'){forgetMem();showSetup(selected);}});
    ui.addEventListener('change',ev=>{if(ev.target.id==='lab-npc'){selected=ev.target.value;showSetup(selected);}else if(ev.target.id==='lab-group')updateContext();});
    return ui;
  }
  const header=title=>`<header><div><h2>${esc(title)}</h2><div class="labsub" style="margin:0">LIFE · v13.1 실험 / 커리어 저장 미변경</div></div><button data-lab="close" aria-label="닫기">닫기</button></header>`;
  const options=(obj,sel)=>Object.entries(obj).map(([v,n])=>`<option value="${esc(v)}" ${sel===v?'selected':''}>${esc(n)}</option>`).join('');
  function showSetup(id){
    stopTimer();session=null;localPeople=people();
    selected=localPeople.some(p=>p.id===id)?id:localPeople[0]?.id??'';
    const p=localPeople.find(p=>p.id===selected);
    if(!p){ui.innerHTML=header('대화 실험')+'<div class="labbody">연락처가 아직 없습니다.</div>';return;}
    const groups=available(p);
    ui.innerHTML=header('대화 실험')+`<div class="labbody">
      <p class="labsub">${localMode?'샘플 NPC로 진행하는 독립 검증입니다. 실제 게임 저장과 연결되지 않습니다.':'현재 LIFE 연락처의 관계 수치를 읽습니다. 대화·관계 결과는 실험값이며 실제 커리어에 반영하지 않습니다.'}</p>
      <label for="lab-npc">대화 상대</label><select id="lab-npc">${localPeople.map(x=>`<option value="${esc(x.id)}" ${x.id===p.id?'selected':''}>${esc(x.name)} · ${esc(x.category)}</option>`).join('')}</select>
      <div class="labinfo">친밀 ${Math.round(p.intimacy)} (${stages[stageOf(p.intimacy)]}) · 신뢰 ${Math.round(p.trust)} · 갈등 ${Math.round(p.conflict)}　<br>위상: ${esc(p.standing)} / 실제 화법: ${p.profileKnown?esc(profiles[p.profile]):'확인되지 않음(실험용 설정)'}</div>
      <label for="lab-group">실험 상황 (실제 경험으로 간주하지 않음)</label><select id="lab-group">${groups.length?groups.map(g=>`<option value="${esc(g.id)}">${esc(g.category+' · '+g.topic)}</option>`).join(''):'<option value="">가벼운 인사 (현재 친밀도)</option>'}</select>
      <div id="lab-context" class="labinfo"></div>
      <div class="labgrid">
        <div><label for="lab-intent">주인공의 시작 방침</label><select id="lab-intent">${options(intentions,'casual')}</select></div>
        <div><label for="lab-profile">NPC 화법 / 실험용</label><select id="lab-profile">${options(profiles,p.profile)}</select></div>
        <div><label for="lab-mood">NPC 현재 기분 / 실험용</label><select id="lab-mood">${options({normal:'평상시',enthusiastic:'신남·적극적',tired:'피곤·관심 낮음'},'normal')}</select></div>
        <div><label for="lab-role">대화를 시작하는 쪽</label><select id="lab-role">${options({auto:'자동',hero:'주인공',npc:'NPC'},'auto')}</select></div>
      </div>
      <div class="labrow" id="lab-memory-row" hidden><input type="checkbox" id="lab-memory" checked><label for="lab-memory" style="margin:0">직전 실험 대화 기억으로 재진입</label></div>
      <div class="labactions"><button class="labprimary" data-lab="start">자동 대화 시작</button><button data-lab="forget">실험 기억 초기화</button></div>
      </div>`;
    updateContext();
  }
  function updateContext(){
    const g=gmap.get(ui.querySelector('#lab-group')?.value),p=localPeople.find(x=>x.id===selected);
    ui.querySelector('#lab-context').textContent=g?g.context:'초면·면식 단계에서는 상황을 가정하지 않고 짧은 인사만 가능합니다.';
    const row=ui.querySelector('#lab-memory-row');row.hidden=!(g&&p&&getRecord(p,g));row.style.display=row.hidden?'none':'flex';
  }
  function start(){
    const val=id=>ui.querySelector('#'+id)?.value;
    const p=localPeople.find(x=>x.id===selected);if(!p)return;
    session=new Session({snapshot:p,group:val('lab-group'),intent:val('lab-intent'),profile:val('lab-profile'),mood:val('lab-mood'),role:val('lab-role'),useMemory:!ui.querySelector('#lab-memory-row').hidden&&ui.querySelector('#lab-memory').checked});
    paused=false;renderSession();schedule(150);
  }
  function renderSession(){
    const s=session;if(!s)return;
    const last=s.trace.at(-1),done=s.phase==='ended',waiting=s.phase==='choice';
    const hist=s.log.map(x=>`<div class="labmsg ${x.who}"><small>${esc(x.who==='hero'?s.s.hero:s.s.name)}</small>${esc(x.text)}</div>`).join('');
    const impact=done?`<div class="labinfo">가상 결과: 친밀 +${s.impact.intimacy} · 신뢰 +${s.impact.trust} · 만족 +${s.impact.satisfaction}<br><span class="labflag">실제 저장에는 적용하지 않았습니다.</span></div>`:'';
    ui.innerHTML=header(s.s.hero+' · '+s.s.name)+`<div class="labbody">
      <div class="labsub">${esc(s.g?.topic??'가벼운 인사')} · ${esc(intentions[s.intent])} · ${s.log.length} 발화</div>
      <div class="lablog" aria-live="polite">${hist||'<p class="labsub">대화 시작 중…</p>'}</div>
      ${waiting?'<div class="labinfo">공동 활동에 대한 의향을 표현할까요? 실제 약속은 생성하지 않습니다.<div class="labactions"><button data-lab="yes" class="labprimary">관심 표현</button><button data-lab="no">지금은 보류</button></div></div>':''}
      ${impact}
      <div class="labactions">${done?'<button data-lab="again" class="labprimary">다시 만남</button><button data-lab="close">닫기</button>':waiting?'<button data-lab="exit">대화 종료</button>':`<button data-lab="pause">${paused?'자동 진행':'일시 정지'}</button><button data-lab="step">한 마디씩 확인</button><button data-lab="exit">대화 종료</button>`}</div>
      <details><summary>실험 판단 기록</summary><div class="labtrace">${esc(s.trace.map(t=>t.event+' · '+(t.target??'')+' '+(t.reason??'')).join('\n'))}</div></details>
      </div>`;
    const log=ui.querySelector('.lablog');log.scrollTop=log.scrollHeight;
  }
  function tick(){if(!session||!ui?.open)return;const step=session.step();renderSession();if(step.type==='line'&&!paused)schedule(Math.min(2600,Math.max(750,step.line.text.length*32)));}
  function schedule(ms=550){stopTimer();if(!paused&&session?.phase==='running'&&ui?.open)timer=setTimeout(tick,ms);}
  function openPicker(id){ensureUI();if(ui.open){stopTimer();}else ui.showModal();showSetup(id);}
  api.openPicker=openPicker;
  // Hook existing LIFE view functions; no calls to action(), legendApi(), or write to data.
  api.install=function(){
    if(api.installed)return;api.installed=true;
    const attach=(name,withId=false)=>{
      const orig=globalThis[name];if(typeof orig!=='function')return;
      globalThis[name]=function(...args){
        const html=orig.apply(this,args);
        if(typeof html!=='string')return html;
        const id=withId?String(args[0]??''):'';
        const button=`<section class="panel" style="margin:8px 0"><h2>일반 NPC 대화 실험</h2><p class="muted small">v13.1 · 자동 대화 / 커리어 저장 미반영</p><button class="primary" data-npc="${esc(id)}" onclick="LegendDialogueLab.openPicker(this.dataset.npc)">대화 실험</button></section>`;
        return button+html;
      };
    };
    attach('personScreen',true);attach('relations');attach('lifePanel');
  };
  if(typeof window!=='undefined')api.install();
  return api;
});
