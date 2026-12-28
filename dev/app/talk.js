
// LEGEND V27 — multi-turn conversations and role menus for people outside the club.
// Overrides the single-line call/meeting dialogs from integration.js.
(function () {
  let log = [];          // transcript of the current conversation: {who:'npc'|'me', text}
  let talkTitle = '통화';
  let baseline = null;
  let talkMode='call', talkBackground='';
  const backgrounds={
    cafe:'BG001_cafe',terrace:'BG002_terrace_cafe',lunch:'BG003_restaurant',dinner:'BG003_restaurant',date:'BG004_fine_dining',park:'BG005_park',beach:'BG006_beach',cinema:'BG007_cinema',shopping:'BG008_shopping_mall',clothing:'BG009_clothing_store',bar:'BG010_bar_lounge',travel:'BG011_resort',hotel:'BG012_hotel_room',airport:'BG013_airport',hobby:'BG014_city_street',street:'BG014_city_street',training:'BG015_football_training_ground',coach:'BG016_gym',indoor:'BG017_indoor_football',therapy:'BG018_rehabilitation',injury:'BG018_rehabilitation',massage:'BG019_massage_room',manager:'BG022_manager_office',director:'BG023_director_office',agent:'BG027_agent_office',finance:'BG028_financial_advisor',interview:'BG029_interview_room',press:'BG030_press_room',legal:'BG031_general_office',language:'BG032_meeting_room',nutrition:'BG032_meeting_room',advice:'BG032_meeting_room',contract:'BG032_meeting_room',family:'BG003_restaurant',spectator:'BG020_stadium_stands',club_event:'BG032_meeting_room'
  };
  function backgroundFor(id,topic){
    if(backgrounds[topic]&&!['training','advice','contract','therapy'].includes(topic))return backgrounds[topic];
    const r=data.relationships.find(r=>r.id===id)||{}, job=String(r.job||data.people_info?.[id]?.title||'');
    const group=r.group, role=data.staff_world?.menus?.[id]?.role;
    if(role==='manager'||job.includes('감독'))return backgrounds.manager;
    if(role==='director'||job.includes('단장'))return backgrounds.director;
    if(group==='AGT')return backgrounds.agent;
    if(/자산|재무|투자/.test(job))return backgrounds.finance;
    if(/의료|의사|재활|물리치료/.test(job))return backgrounds.injury;
    if(/트레이너|체력|피지컬/.test(job))return backgrounds.coach;
    if(/코치|훈련/.test(job)||group==='PLY')return backgrounds.training;
    if(group==='MED'||job.includes('기자'))return backgrounds.interview;
    if(group==='LAW')return backgrounds.legal;
    return backgrounds[topic]||backgrounds.advice;
  }
  window.meetingBackground=(id,topic)=>backgroundFor(id,topic);
  function capture(id){baseline=window.interactionSnapshot(id);}
  function resultFooter(id,last){
    const original=baseline, title=talkTitle;
    const run=generation;
    window.showTalkResult=()=>{if(run!==generation||!$('modal').open)return;window.interactionReport(id,original,last,title);};
    return btn('결과 확인','showTalkResult()','primary');
  }

  function nameOf(id) {
    return data.relationships.find(r => r.id === id)?.name || data.talk?.name || '';
  }
  function talkCast(id, active = 'npc', entries = log, footer = '') {
    const side = (who, pid, name) => `<figure class="${active === who ? 'speaking' : ''}">${portrait(pid, 'talk-portrait no-face-edit', name)}<figcaption>${esc(name)}</figcaption></figure>`;
    const messages = entries.map(e => `<div class="talk-message ${e.who === 'me' ? 'me' : 'npc'}"><span><small class="talk-speaker">${esc(e.who==='me'?data.player.name:nameOf(id))}</small>${esc(e.text)}</span></div>`).join('');
    if (talkTitle.includes('문자')) return `<div class="talk-cast sms-cast"><header>${portrait(id,'sms-avatar no-face-edit',nameOf(id))}<b>${esc(nameOf(id))}</b><small>${esc(data.date || '')} · 문자</small></header><div class="talk-transcript" role="log">${messages}</div><div class="talk-footer">${footer}</div></div>`;
    const meeting=talkMode==='meeting';
    const bg=meeting&&talkBackground?` style="background-image:linear-gradient(#0b15202b,#0b152078),url('app/background_asset/${talkBackground}.webp')"`:'';
    return `<div class="talk-cast talk-unified ${meeting?'talk-meeting':'talk-call'}"${bg}>${side('npc',id,nameOf(id))}<div class="talk-transcript" role="log">${messages}</div><div class="talk-footer">${footer}</div></div>`;
  }
  let generation = 0;
  function show(id, html) {
    const active = log.at(-1)?.who;
    const modal = $('modal');
    const cast = modal.querySelector('.talk-cast');
    if (modal.open && cast && cast.dataset.person === id && cast.dataset.mode === talkMode && cast.dataset.bg === talkBackground) {
      modal.querySelector('h2').textContent=talkTitle+' · '+nameOf(id);
      const transcript = cast.querySelector('.talk-transcript');
      transcript.replaceChildren();
      for (const e of log) {
        const row = document.createElement('div');
        row.className = 'talk-message ' + (e.who === 'me' ? 'me' : 'npc');
        const text = document.createElement('span');
        const speaker=document.createElement("small");speaker.className="talk-speaker";speaker.textContent=e.who==="me"?data.player.name:nameOf(id);text.append(speaker,document.createTextNode(e.text));
        row.append(text);
        transcript.append(row);
      }
      cast.querySelector('.talk-footer').innerHTML = html;
      cast.querySelector('.talk-footer').scrollTop=0;
      cast.firstElementChild.classList.toggle('speaking',active === 'npc');
    } else {
      modal.innerHTML = `<h2>${esc(talkTitle)} · ${esc(nameOf(id))}</h2>${talkCast(id, active, log, html)}`;
      Object.assign(modal.querySelector('.talk-cast').dataset,{person:id,mode:talkMode,bg:talkBackground});
      if (!modal.open) modal.showModal();
    }
    const transcript = modal.querySelector('.talk-transcript');
    transcript.scrollTop = transcript.scrollHeight;
  }
  function closeTalk() {
    generation++;
    if ($('modal').open) $('modal').close();
  }
  window.branchDialog = async function (id, callback, title = '통화', appointment = null) {
    if (busy) return;
    const run = ++generation, send = window[callback];
    talkTitle = title;
    talkMode=title.includes('문자')?'sms':title.includes('만남')?'meeting':'call';
    const encounter=data.life_world?.encounter;
    const placeTopic=encounter&&appointment===encounter.id?encounter.activity:data.social_world?.appointments?.find(a=>a.id===appointment)?.topic;
    talkBackground=talkMode==='meeting'?backgroundFor(id,placeTopic):'';
    log = [];baseline=null;window._packClosing=null;
    show(id, '<p class="muted small">대화 준비 중…</p>');
    let p;
    try { p = await api('dialogue/' + id + '?channel=' + (title.includes('만남') ? 'meeting' : title.includes('문자') ? 'sms' : 'call')+(appointment?'&appointment='+encodeURIComponent(appointment):'')); }
    catch (e) {
      if (generation === run) { closeTalk(); alert(e.message); }
      return;
    }
    if (generation !== run || !$('modal').open) return;
    if(title.includes('문자') && p.scene!=='pack'){
      log=[{who:'npc',text:p.line || '안부를 전합니다.'}];
      window.smsReply=async()=>{if(busy||run!==generation)return;log.push({who:'me',text:'안부를 전했어요.'});show(id,'');await send(null,null,null,null);};
      show(id,btn('안부 답장','smsReply()')+btn('나중에',"$('modal').close()"));return;
    }
    const rich = p.rich;
    if(p.scene==='pack'&&rich?.editorial)return startEditorial(id,run,send,p);
    if(p.scene==='pack'&&rich?.flow&&rich.conversation_revision===2)return startChat2(id,run,send,p);
    if(p.scene==='pack'&&rich?.flow)return startFlow(id,run,send,p);
    const choices = rich ? rich.choices : p.choices;
    const opening=rich?.greetings?.opening;
    window._packClosing=rich?.greetings?.closing||null;
    let sent=false;
    const sendFinal=async(cid,follow)=>{
      if(sent||busy||run!==generation||!$('modal').open)return;
      sent=true;window._talkBefore=data.social_world.last?.id;show(id,'<p class="muted small">…</p>');
      await send(p.scene,cid,p.pack_token,follow);
    };
    const topic=()=>{
      log.push(...(rich?rich.lines:[p.line]).map(text=>({who:'npc',text})));
      window.talkFirst=async cid=>{
        if(sent||busy||run!==generation||!$('modal').open)return;
        const c=choices.find(x=>x.id===cid);if(!c)return;
        log.push({who:'me',text:c.label});
        if(p.scene==='pack'&&rich.followup){
          log.push({who:'npc',text:c.reaction},{who:'npc',text:rich.followup.question});
          window.packFollow=fid=>{
            const f=rich.followup.choices.find(x=>x.id===fid);if(!f||sent||busy||run!==generation||!$('modal').open)return;
            log.push({who:'me',text:f.label});return sendFinal(cid,fid);
          };
          show(id,'<div class="talk-choices">'+rich.followup.choices.map(f=>btn(esc(f.label),`packFollow('${f.id}')`)).join('')+'</div>'+btn('나중에',"$('modal').close()",'ghost'));
        }else await sendFinal(cid,null);
      };
      show(id,'<div class="talk-choices">'+choices.map(c=>btn(esc(c.label),`talkFirst('${c.id}')`)).join('')+'</div>'+btn('나중에',"$('modal').close()",'ghost'));
    };
    if(opening){
      log=[{who:'npc',text:opening.line}];
      window.packGreeting=gid=>{const g=opening.choices.find(x=>x.id===gid);if(!g||run!==generation)return;log.push({who:'me',text:g.label},{who:'npc',text:g.reaction});topic();};
      show(id,'<div class="talk-choices">'+opening.choices.map(g=>btn(esc(g.label),`packGreeting('${g.id}')`)).join('')+'</div>'+btn('나중에',"$('modal').close()",'ghost'));
    }else topic();
  };

  // Reviewed graph dialogue: click per NPC beat, never auto-speak as player.
  function startEditorial(id,run,send,p){
    const v=p.rich, paths=[], used=new Set();let nonce=0,sent=false,current=null;
    const valid=n=>!sent&&!busy&&run===generation&&$('modal').open&&n===nonce;
    const append=(who,text)=>{if(text)log.push({who,text});};
    function controls(items,kind=''){
      const n=++nonce;
      window.edPick=(i,t)=>{if(!valid(t)||!items[i])return;nonce++;items[i][1]();};
      show(id,'<div class="talk-choices '+kind+'">'+items.map((a,i)=>btn(esc(a[0]),'edPick('+i+','+n+')')).join('')+'</div>');
    }
    function beats(lines,next){
      if(!lines.length)return next();
      append('npc',lines[0]);
      if(lines.length===1)return next();
      controls([['계속',()=>beats(lines.slice(1),next)],['오늘은 여기까지',end]]);
    }
    function finish(){
      controls([['대화 마치기',async()=>{if(sent)return;sent=true;window._talkBefore=data.social_world.last?.id;show(id,'<p>대화 마무리 중…</p>');await send('pack',null,v.pack_token,null,{editorial_paths:paths});}]]);
    }
    function end(){
      if(sent)return;append('me',v.closing.player);
      controls([['계속',()=>{append('npc',v.closing.npc);finish();}]]);
    }
    function menu(){
      current=null;
      if(paths.length>=v.max_topics)return controls([['대화 마무리',end]]);
      const items=v.topics.filter(t=>!used.has(t.id)).map(t=>[t.topic,()=>{used.add(t.id);current={id:t.id,choices:[]};paths.push(current);node(t,t.entry);}]);
      controls([...items,['오늘은 여기까지',end]],'editorial-topics');
    }
    function transition(){
      controls([...(paths.length<v.max_topics?[['다른 이야기',menu]]:[]),['오늘은 여기까지',end]]);
    }
    function node(t,key){
      const n=t.nodes.find(x=>x.id===key);
      if(!n)return key==='close'?finish():transition();
      beats(n.lines,()=>controls([
        ...n.choices.map(c=>[c.label,()=>{
          current.choices.push(c.id);
          if(!c.silent)append('me',c.label);
          beats(c.response,()=>node(t,c.next));
        }]),
        ...(paths.length<v.max_topics?[['다른 이야기',menu]]:[]),
        ['오늘은 여기까지',end]
      ]));
    }
    const incoming=talkTitle.includes('받은 전화')?v.incoming:null;
    append('npc',incoming?.greeting||v.greeting);
    controls([...(incoming?.openings||v.openings).map((line,i)=>[line,()=>{append('me',line);beats([incoming?.reply||v.opening_replies[i]],menu);}]),['오늘은 여기까지',end]]);
  }

  // Conversation revision 2: automatic alternating dialogue; pause only for a meaningful decision.
  // A sequence token guards delayed rendering, dismissals and double clicks. Never save per message.
  async function startChat2(id,run,send,p){
    const rich=p.rich,topics=rich.topics,answers=[],STOP=new Set(['rude','decline','boundary']);
    let n=0,nonce=0,sent=false,instant=false,pending=false;
    const valid=step=>!sent&&!busy&&run===generation&&$('modal').open&&step===nonce;
    const append=(who,text)=>{if(text)log.push({who,text});};
    const options=(rows,fn,step)=>'<div class="talk-choices">'+rows.map(c=>btn(esc(c.label),`${fn}('${c.id}',${step})`)).join('')+'</div>';
    async function commit(reason){
      if(sent||busy||run!==generation||!$('modal').open||!answers.length)return;
      sent=true;nonce++;window._talkBefore=data.social_world.last?.id;
      show(id,'<p class="muted small">대화 마무리 중…</p>');
      await send(p.scene,null,p.pack_token,null,{pack_answers:answers,pack_end:reason||null});
    }
    function stopControl(step){
      window.chat2Stop=token=>{if(!valid(token))return;if(answers.length&&!pending)return commit('player_stop');closeTalk();};
      return btn(answers.length&&!pending?'오늘은 여기까지':'대화 취소',`chat2Stop(${step})`,'ghost');
    }
    async function play(rows){
      const step=++nonce;
      window.chat2Instant=token=>{if(valid(token))instant=true;};
      for(const t of rows||[]){
        if(!valid(step))return false;
        append(t.who,t.text);
        show(id,'<p class="muted small" aria-live="polite">대화 중…</p><div class="talk-choices">'+(!instant?btn('대사 바로 보기',`chat2Instant(${step})`,'ghost'):'')+stopControl(step)+'</div>');
        // Short, length-aware pacing; fast mode keeps the whole transcript without extra clicks.
        if(!instant)await new Promise(resolve=>setTimeout(resolve,Math.max(280,Math.min(820,220+String(t.text||'').length*8))));
      }
      return valid(step);
    }
    async function complete(t,c,f){
      answers.push({id:t.id,choice:c.id,follow:f?.id||null});pending=false;
      if(STOP.has(f?.attitude||c.attitude))return commit();
      if(!await play(c.chat_after))return;
      if(n+1>=topics.length)return commit();
      n++;
      return showTopic();
    }
    async function showTopic(){
      const t=topics[n];
      // Thematic scene is dialogue, not a question. Keep the actual decision at the end.
      if(!await play([...(t.chat_before||[]),{who:'npc',text:t.lines.join(' ')}]))return;
      const step=++nonce;
      window.chat2First=async(cid,token)=>{
        if(!valid(token))return;
        const c=t.choices.find(v=>v.id===cid);if(!c)return;
        nonce++;pending=true;
        append('me',c.label);
        if(!await play([{who:'npc',text:c.reaction}]))return;
        if(t.followup&&t.follow_for?.includes(c.id)&&!STOP.has(c.attitude)){
          const f=t.followup;
          if(!await play([{who:'npc',text:f.question}]))return;
          const fstep=++nonce;
          window.chat2Follow=async(fid,ftoken)=>{
            if(!valid(ftoken))return;const a=f.choices.find(v=>v.id===fid);if(!a)return;
            nonce++;append('me',a.label);
            if(!await play([{who:'npc',text:a.reaction}]))return;
            return complete(t,c,a);
          };
          show(id,options(f.choices,'chat2Follow',fstep)+stopControl(fstep));
        }else return complete(t,c,null);
      };
      show(id,options(t.choices,'chat2First',step)+stopControl(step));
    }
    if(await play(rich.prelude||[]))return showTopic();
  }

  // Flow sessions are previewed locally, then committed as one action. No per-turn saves.
  function startFlow(id,run,send,p){
    const rich=p.rich, topics=rich.topics, answers=[], STOP=new Set(['rude','decline','boundary']);
    let n=0, nonce=0, sent=false;
    const valid=step=>!sent&&!busy&&run===generation&&$('modal').open&&step===nonce;
    const npc=text=>{if(text)log.push({who:'npc',text});};
    const me=text=>{if(text)log.push({who:'me',text});};
    const buttons=(choices,fn,step)=>'<div class="talk-choices">'+choices.map(c=>btn(esc(c.label),`${fn}('${c.id}',${step})`)).join('')+'</div>';
    const commit=async reason=>{
      if(sent||busy||run!==generation||!$('modal').open||!answers.length)return;
      sent=true;nonce++;window._talkBefore=data.social_world.last?.id;
      show(id,'<p class="muted small">대화 마무리 중…</p>');
      await send(p.scene,null,p.pack_token,null,{pack_answers:answers,pack_end:reason||null});
    };
    const complete=(t,c,f)=>{
      answers.push({id:t.id,choice:c.id,follow:f?.id||null});
      const attitude=f?.attitude||c.attitude;
      if(STOP.has(attitude)||n+1>=topics.length)return commit();
      const step=++nonce;
      // Keep the response visible, then let the player continue or end naturally.
      window.flowContinue=token=>{if(!valid(token))return;nonce++;n++;showTopic();};
      window.flowEnd=token=>{if(!valid(token))return;return commit('player_stop');};
      show(id,'<div class="talk-choices">'+btn('이야기 계속하기',`flowContinue(${step})`)+btn('오늘은 여기까지',`flowEnd(${step})`,'ghost')+'</div>');
    };
    function showTopic(){
      const t=topics[n];
      if(t.lead?.player){npc(t.lead.npc);me(t.lead.player);npc(t.lines.join(' '));}
      else npc([t.lead?.npc,...t.lines].filter(Boolean).join(' '));
      const step=++nonce;
      window.flowFirst=(cid,token)=>{
        if(!valid(token))return;const c=t.choices.find(v=>v.id===cid);if(!c)return;nonce++;
        me(c.label);
        if(t.followup&&!STOP.has(c.attitude)){
          const f=t.followup, mode=c.matched===true?'same':c.matched===false?'different':'any';
          npc([c.reaction,f.questions?.[mode]||f.question].filter(Boolean).join(' '));
          const fstep=++nonce;
          window.flowFollow=(fid,ftoken)=>{
            if(!valid(ftoken))return;const a=f.choices.find(v=>v.id===fid);if(!a)return;nonce++;
            me(a.label);npc(a.reaction);return complete(t,c,a);
          };
          show(id,buttons(f.choices,'flowFollow',fstep)+btn('취소',"$('modal').close()",'ghost'));
        }else{npc(c.reaction);return complete(t,c,null);}
      };
      show(id,buttons(t.choices,'flowFirst',step)+btn('취소',"$('modal').close()",'ghost'));
    }
    const opening=rich.greetings?.opening;
    if(opening){
      npc(opening.line);const step=++nonce;
      window.flowGreeting=(gid,token)=>{if(!valid(token))return;const g=opening.choices.find(v=>v.id===gid);if(!g)return;nonce++;me(g.label);npc(g.reaction);showTopic();};
      show(id,buttons(opening.choices,'flowGreeting',step)+btn('나중에',"$('modal').close()",'ghost'));
    }else showTopic();
  }

  // 2) reaction + follow-up question; 3) closing line
  function continueTalk(id) {
    const t = data.talk;
    if (!t || t.person !== id) {
      const last = data.social_world.last;
      if (last?.person === id && last.id !== window._talkBefore) { if(!last.editorial_result)log.push({ who: 'npc', text: last.text });
        const footer=resultFooter(id,last);
        const closing=window._packClosing;window._packClosing=null;
        if(last.flow_outcome){
          if(last.flow_closing_reply)log.push({who:'me',text:last.flow_closing_reply});
          if(last.flow_farewell?.npc)log.push({who:'npc',text:last.flow_farewell.npc});
          if(last.flow_farewell?.player)log.push({who:'me',text:last.flow_farewell.player});
          show(id,footer);
        }else if(closing){log.push({who:'npc',text:closing.line});window.packClosing=gid=>{const g=closing.choices.find(x=>x.id===gid);if(!g)return;log.push({who:'me',text:g.label},{who:'npc',text:g.reaction});show(id,footer);};show(id,'<div class="talk-choices">'+closing.choices.map(g=>btn(esc(g.label),`packClosing('${g.id}')`)).join('')+'</div>');}
        else show(id, footer); }
      else if ($('modal').open) $('modal').close();
      return;
    }
    if (!log.length) log = [{ who: 'me', text: t.user }];
    log.push({ who: 'npc', text: t.react }, { who: 'npc', text: t.question });
    const run = ++generation;
    let sent = false;
    window.talkFollow = async (tone) => {
      if (busy || sent || run !== generation || !$('modal').open) return;
      sent = true;
      log.push({ who: 'me', text: t.choices.find(c => c.id === tone)?.label || '' });
      show(id, '<p class="muted small">…</p>');
      if (!await action('talk_followup', { tone, event:t.event })) return closeTalk();
      if (!$('modal').open || generation !== run) return;
      const end = data.talk_last;
      if (end?.person === id) {
        log.push({ who: 'npc', text: end.text });
        show(id,resultFooter(id,end));
      }
    };
    show(id, `<div class="talk-choices">${t.choices.map(c => btn(esc(c.label), `talkFollow('${c.id}')`)).join('')}</div>`);
  }
  window.continueTalk = (id) => { log = []; baseline=null; talkTitle = '대화'; continueTalk(id); };

  window.contact = async function (id, path, extra = {}) {
    if (busy) return;
    const keep = path === 'social_call';
    if (!keep) $('modal').close();
    const previous = data.social_world.last?.id;
    capture(id);window._talkBefore=previous;
    if (!await action(path, { id, ...extra })) return closeTalk();
    if (keep) return $('modal').open && continueTalk(id);
    const last = data.social_world.last;
    if (last?.person === id && last.id !== previous) {generation++;talkTitle=path==='social_text'?'문자':'상호작용';log=[{who:'npc',text:last.text}];show(id,resultFooter(id,last));}
  };
  window.callDialog = function (id) {
    window.branchCall = (scene, choice, pack_token, pack_follow, flow) => window.contact(id, 'social_call', { scene, choice, pack_token, pack_follow, ...flow });
    window.branchDialog(id, 'branchCall');
  };
  window.respondIncoming = async function (eid, scene, choice, pack_token, pack_follow, flow) {
    if (busy) return;
    const previous = data.social_world.last?.id;
    const person = data.social_world.inbox.find(e => e.id === eid)?.person;
    const sms = talkTitle.includes('문자') && $('modal').open;
    if (!scene && !sms && $('modal').open) $('modal').close();
    if(person)capture(person);
    if (!person || !await action('social_inbox', { id:eid, decision:'accept', scene, choice, pack_token, pack_follow, ...flow })) return closeTalk();
    if (scene || sms) {window._talkBefore=previous;return $('modal').open && continueTalk(person);}
    const e = data.social_world.last;
    if (e && e.id !== previous && e.person === person) {generation++;talkTitle='연락';log=[{who:'npc',text:e.text}];show(person,resultFooter(person,e));}
  };
  window.chanceCapture=(id)=>{capture(id);window._talkBefore=data.social_world.last?.id;};
  window.chanceTalkFinished=(id)=>continueTalk(id);
  window.finishMeeting = async function (aid, scene, choice, pack_token, pack_follow, flow) {
    if (busy) return;
    const person = data.social_world.appointments.find(a => a.id === aid)?.person;
    if(person)capture(person);window._talkBefore=data.social_world.last?.id;
    if (!person || !await action('social_complete', { id:aid, scene, choice, pack_token, pack_follow, ...flow })) return closeTalk();
    if ($('modal').open) continueTalk(person);
  };

  // role menus for people outside the club
  // Read-only work preview followed by a single confirmed engine action.
  window.workDialog = async function(id,kind,source) {
    if (busy) return;
    const run=++generation;talkTitle='업무 상담';talkMode='meeting';talkBackground=backgroundFor(id);log=[];baseline=null;
    show(id,'<p class="muted small">상담 준비 중…</p>');
    let p;
    try {p=await api(`work/${source}/${id}/${kind}`);} catch(e){if(run===generation){closeTalk();alert(e.message);}return;}
    if(run!==generation||!$('modal').open)return;
    talkTitle=p.label;log=[];
    let sent=false;
    window.confirmWork=async decision=>{
      if(sent||busy||run!==generation||!$('modal').open)return;
      if(decision==='cancel')return closeTalk();
      const selected=p.choices.find(x=>x.id===decision);if(!selected)return;
      sent=true;if(kind!=='invite')log.push({who:'me',text:selected.label});show(id,'<p class="muted small">처리 중…</p>');
      capture(id);
      if(!await action('work',{id,kind,source,token:p.token,decision}))return closeTalk();
      if(run!==generation||!$('modal').open)return;
      const last=data[source+'_world']?.last;
      if(last?.person!==id)return closeTalk();
      log.push({who:'npc',text:last.text});
      const footer=resultFooter(id,last);
      show(id,footer);
    };
    const workLines=p.beats?.length?p.beats:[p.text];let wi=0,step=0;
    function workBeat(){
      if(run!==generation||!$('modal').open||sent)return;
      log.push({who:kind==='invite'?'me':'npc',text:workLines[wi++]});
      if(wi<workLines.length){const n=++step;window.nextWorkBeat=t=>{if(t===step){step++;workBeat();}};show(id,btn('계속','nextWorkBeat('+n+')')+btn('나중에','confirmWork(\'cancel\')','ghost'));}
      else show(id,'<div class="talk-choices">'+p.choices.map(x=>btn(esc(x.label),"confirmWork('"+x.id+"')")).join('')+'</div>');
    }
    workBeat();
  };
  window.peopleAction=(id,kind)=>window.workDialog(id,kind,'people');
  window.staffAction=(id,kind)=>window.workDialog(id,kind,'staff');
  window.peopleMenu = function (id) {
    const m = data.people_world?.menus?.[id];
    if (!m || !m.length) return '';
    return `<h3>요청</h3><div class="actions col-actions">${m.map(x =>
      `<button ${x.wait ? 'disabled' : ''} onclick="peopleAction('${esc(id)}','${x.kind}')">${esc(x.label)}${x.wait ? ` · ${x.wait}주 후` : ''}</button>`).join('')}</div>
      ${data.people_world.probe ? '<p class="muted small">에이전트가 이적 시장을 타진하는 중</p>' : ''}`;
  };
})();

// 앱 새로고침: 홈 화면 앱(주소창 없음)에서도 새 버전을 받도록.
window.legendReload = async function () {
  if (document.body.classList.contains('working')) return alert('처리 중입니다. 잠시 후 다시 눌러 주세요.');
  if (legendSave.dirty() ? !await legendSave.leave() : !confirm('앱을 새로고침할까요?')) return;
  const u = new URL(location.href); u.searchParams.set('r', Date.now().toString(36));
  location.replace(u.toString());
};

