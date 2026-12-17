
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
  function show(id, html) {
    const active = log.at(-1)?.who;
    $('modal').innerHTML = `<h2>${esc(talkTitle)} · ${esc(nameOf(id))}</h2>${talkCast(id, active, log, html)}`;
    if (!$('modal').open) $('modal').showModal();
    const transcript = $('modal').querySelector('.talk-transcript');
    transcript.scrollTop = transcript.scrollHeight;
  }

  // 1) opening + first answer (engine decides the relationship change)
  window.branchDialog = function (id, callback, title = '통화') {
    if ($('modal').open) $('modal').close();
    talkTitle = title;
    const p = data.social_world.people[id].dialogue;
    const rich = p.rich;
    log = (rich ? rich.lines : [p.line]).map(text => ({ who: 'npc', text }));
    const choices = rich ? rich.choices : p.choices;
    window.talkFirst = (cid) => {
      window._talkBefore = data.social_world.last?.id;
      log.push({ who: 'me', text: choices.find(c => c.id === cid)?.label || '' });
      show(id, '<p class="muted small">…</p>');
      window[callback](p.scene, cid);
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
    window.talkFollow = async (tone) => {
      log.push({ who: 'me', text: t.choices.find(c => c.id === tone)?.label || '' });
      show(id, '<p class="muted small">…</p>');
      await action('talk_followup', { tone });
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
    const keep = path === 'social_call';
    if (!keep) $('modal').close();
    await action(path, { id, ...extra });
    if (keep) return continueTalk(id);
    const last = data.social_world.last;
    if (last?.person === id) dialog(`<h2>${esc(nameOf(id))}</h2>${talkCast(id, "npc", [{who:"npc",text:last.text}])}`);
  };
  window.callDialog = function (id) {
    window.branchCall = (scene, choice) => window.contact(id, 'social_call', { scene, choice });
    window.branchDialog(id, 'branchCall');
  };
  window.respondIncoming = async function (eid, scene, choice) {
    const person = data.social_world.inbox.find(e => e.id === eid)?.person;
    if (!scene && $('modal').open) $('modal').close();
    await action('social_inbox', { id: eid, decision: 'accept', scene, choice });
    if (scene) return continueTalk(person);
    const e = data.social_world.last;
    if (e) dialog(`<p>${esc(e.text)}</p>`);
  };
  window.finishMeeting = async function (aid, scene, choice) {
    const person = data.social_world.appointments.find(a => a.id === aid)?.person;
    await action('social_complete', { id: aid, scene, choice });
    continueTalk(person);
  };

  // role menus for people outside the club
  window.peopleAction = function (id, kind) {
    const before = JSON.stringify(data.people_world?.last ?? null);
    action('people', { id, kind }).then(() => {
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

// 앱 새로고침: 홈 화면 앱(주소창 없음)에서도 새 버전을 받도록. 진행은 행동마다 저장되므로 그대로 다시 열린다
window.legendReload = function () {
  if (document.body.classList.contains('working')) return alert('처리 중입니다. 잠시 후 다시 눌러 주세요.');
  if (!confirm('앱을 새로고침할까요? 진행 상황은 저장되어 있습니다.')) return;
  const u = new URL(location.href); u.searchParams.set('r', Date.now().toString(36));
  location.replace(u.toString());
};

