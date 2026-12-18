
// LEGEND V27 — multi-turn conversations and role menus for people outside the club.
// Overrides the single-line call/meeting dialogs from integration.js.
(function () {
  let log = [];          // transcript of the current conversation: {who:'npc'|'me', text}
  let talkTitle = '통화';

  function nameOf(id) {
    return data.relationships.find(r => r.id === id)?.name || data.talk?.name || '';
  }
  function talkCast(id, active = 'npc', entries = log, footer = '') {
    const side = (who, pid, name) => `<figure class="${active === who ? 'speaking' : ''}">${portrait(pid, 'talk-portrait no-face-edit', name)}<figcaption>${esc(name)}</figcaption></figure>`;
    const messages = entries.map(e => `<div class="talk-message ${e.who === 'me' ? 'me' : 'npc'}"><span>${esc(e.text)}</span></div>`).join('');
    return `<div class="talk-cast talk-three">${side('me', heroId(), data.player.name)}<section class="talk-middle"><div class="talk-transcript" role="log">${messages}</div><div class="talk-footer">${footer}</div></section>${side('npc', id, nameOf(id))}</div>`;
  }
  let generation = 0;
  function show(id, html) {
    const active = log.at(-1)?.who;
    const modal = $('modal');
    const cast = modal.querySelector('.talk-cast');
    if (modal.open && cast && cast.dataset.person === id) {
      const transcript = cast.querySelector('.talk-transcript');
      transcript.replaceChildren();
      for (const e of log) {
        const row = document.createElement('div');
        row.className = 'talk-message ' + (e.who === 'me' ? 'me' : 'npc');
        const text = document.createElement('span');
        text.textContent = e.text;
        row.append(text);
        transcript.append(row);
      }
      cast.querySelector('.talk-footer').innerHTML = html;
      cast.firstElementChild.classList.toggle('speaking',active === 'me');
      cast.lastElementChild.classList.toggle('speaking',active === 'npc');
    } else {
      modal.innerHTML = `<h2>${esc(talkTitle)} · ${esc(nameOf(id))}</h2>${talkCast(id, active, log, html)}`;
      modal.querySelector('.talk-cast').dataset.person = id;
      if (!modal.open) modal.showModal();
    }
    const transcript = modal.querySelector('.talk-transcript');
    transcript.scrollTop = transcript.scrollHeight;
  }
  function closeTalk() {
    generation++;
    if ($('modal').open) $('modal').close();
  }
  window.branchDialog = async function (id, callback, title = '통화') {
    if (busy) return;
    const run = ++generation, send = window[callback];
    talkTitle = title;
    log = [];
    show(id, '<p class="muted small">대화 준비 중…</p>');
    let p;
    try { p = await api('dialogue/' + id); }
    catch (e) {
      if (generation === run) { closeTalk(); alert(e.message); }
      return;
    }
    if (generation !== run || !$('modal').open) return;
    const rich = p.rich;
    log = (rich ? rich.lines : [p.line]).map(text => ({ who: 'npc', text }));
    const choices = rich ? rich.choices : p.choices;
    let sent = false;
    window.talkFirst = async cid => {
      if (sent || busy || run !== generation || !$('modal').open) return;
      const choice = choices.find(c => c.id === cid);
      if (!choice) return;
      sent = true;
      window._talkBefore = data.social_world.last?.id;
      log.push({ who:'me', text:choice.label });
      show(id, '<p class="muted small">…</p>');
      await send(p.scene, cid);
    };
    show(id, `<div class="talk-choices">${choices.map(c => btn(esc(c.label), `talkFirst('${c.id}')`)).join('')}</div>`
      + btn('나중에', "$('modal').close()", 'ghost'));
  };

  // 2) reaction + follow-up question; 3) closing line
  function continueTalk(id) {
    const t = data.talk;
    if (!t || t.person !== id) {
      const last = data.social_world.last;
      if (last?.person === id && last.id !== window._talkBefore) { log.push({ who: 'npc', text: last.text }); show(id, btn('닫기', "$('modal').close()")); }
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
        const d = end.delta || {}, parts = [];
        if (d.intimacy) parts.push(`친밀도 ${d.intimacy > 0 ? '+' : ''}${d.intimacy}`);
        if (d.trust) parts.push(`신뢰도 ${d.trust > 0 ? '+' : ''}${d.trust}`);
        if (d.conflict) parts.push(`갈등도 ${d.conflict > 0 ? '+' : ''}${d.conflict}`);
        show(id, (parts.length ? `<p class="muted small">${parts.join(' · ')}</p>` : '') + btn('대화 끝내기', "$('modal').close()"));
      }
    };
    show(id, `<div class="talk-choices">${t.choices.map(c => btn(esc(c.label), `talkFollow('${c.id}')`)).join('')}</div>`);
  }
  window.continueTalk = (id) => { log = []; talkTitle = '대화'; continueTalk(id); };

  window.contact = async function (id, path, extra = {}) {
    if (busy) return;
    const keep = path === 'social_call';
    if (!keep) $('modal').close();
    const previous = data.social_world.last?.id;
    if (!await action(path, { id, ...extra })) return closeTalk();
    if (keep) return $('modal').open && continueTalk(id);
    const last = data.social_world.last;
    if (last?.person === id && last.id !== previous) dialog(`<h2>${esc(nameOf(id))}</h2>${talkCast(id, "npc", [{who:"npc",text:last.text}])}`);
  };
  window.callDialog = function (id) {
    window.branchCall = (scene, choice) => window.contact(id, 'social_call', { scene, choice });
    window.branchDialog(id, 'branchCall');
  };
  window.respondIncoming = async function (eid, scene, choice) {
    if (busy) return;
    const previous = data.social_world.last?.id;
    const person = data.social_world.inbox.find(e => e.id === eid)?.person;
    if (!scene && $('modal').open) $('modal').close();
    if (!person || !await action('social_inbox', { id:eid, decision:'accept', scene, choice })) return closeTalk();
    if (scene) return $('modal').open && continueTalk(person);
    const e = data.social_world.last;
    if (e && e.id !== previous && e.person === person) dialog(`<p>${esc(e.text)}</p>`);
  };
  window.finishMeeting = async function (aid, scene, choice) {
    if (busy) return;
    const person = data.social_world.appointments.find(a => a.id === aid)?.person;
    if (!person || !await action('social_complete', { id:aid, scene, choice })) return closeTalk();
    if ($('modal').open) continueTalk(person);
  };

  // role menus for people outside the club
  window.peopleAction = function (id, kind) {
    const before = JSON.stringify(data.people_world?.last ?? null);
    action('people', { id, kind }).then(ok => {
      if (!ok) return;
      const last = data.people_world?.last;
      if (!last || JSON.stringify(last) === before || last.person !== id) return;
      const title = last.label.split(' (')[0];
      popupResult(title, last);
    });
  };
  function popupResult(title, last) {
    dialog(`<h2>${esc(title)}${last.outcome !== title ? ' · ' + esc(last.outcome) : ''}</h2>
      ${talkCast(last.person, "npc", [{who:"npc",text:last.text}])}`);
  }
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

