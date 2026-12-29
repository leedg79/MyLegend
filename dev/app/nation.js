// 국가대표팀 정보 창: 세계 탭의 국제대회 팀 이름을 누르면 감독 · 포메이션 · 선발 라인업 · 교체 · 나머지 명단이 뜬다.
(() => {
  const cache = new Map();
  const LINES = [['공격', ['ST', 'W']], ['미드필드', ['AM', 'CM', 'DM']], ['수비', ['FB', 'CB']], ['골키퍼', ['GK']]];
  const STYLE = { neutral: '균형', attack: '공격적', defend: '수비적', counter: '역습', possession: '점유' };
  const css = document.createElement('style');
  css.textContent = `.nt-pitch{background:linear-gradient(#1f5a37,#174a2d);border:1px solid #3f7a58;border-radius:10px;padding:10px 6px;display:grid;gap:10px;margin:8px 0}
.nt-line{display:flex;justify-content:space-around;gap:4px;flex-wrap:wrap}.nt-pl{min-width:76px;text-align:center;font-size:12px;line-height:1.25}
.nt-pl b{display:block;font-size:11px;opacity:.75;font-weight:600}.nt-pl.hero{color:#ffd980;font-weight:700}
.nt-list{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:4px 10px;font-size:12px}.nt-list span small{opacity:.7}`;
  document.head.appendChild(css);
  const known = id => !!(data.relationships || []).some(r => r.id === id);
  const nm = p => p.hero ? esc(p.name) : known('PLY:' + p.id) ? `<a class="lk" onclick="openPerson('PLY:${esc(p.id)}')">${esc(p.name)}</a>` : playerLink(p.id, p.name);
  const mgr = n => known('NTM:' + n.id) ? `<a class="lk" onclick="openPerson('NTM:${esc(n.id)}')">${esc(n.manager)}</a> ${btn('대화·상호작용', `openPerson('NTM:${esc(n.id)}')`)}` : `${esc(n.manager)} ${btn('감독과 인사하기', `nationMeet('${esc(n.id)}')`)}`;
  const pl = p => p.hero ? `<span class="nt-pl hero"><b>${esc(p.slot || p.roles?.[0] || '')}</b>${esc(p.name)} (나)</span>` : `<span class="nt-pl"><b>${esc(p.slot || p.roles?.[0] || '')}</b>${nm(p)}</span>`;
  function body(n) {
    if (!n) return '<p class="muted small">불러오는 중…</p>';
    const rows = LINES.map(([label, roles]) => {
      const ps = n.lineup.filter(p => roles.includes(p.role));
      return ps.length ? `<div class="nt-line">${ps.map(pl).join('')}</div>` : '';
    }).join('');
    const li = p => `<span>${p.hero ? '<b>나</b> ' : ''}${nm(p)} <small>${esc((p.roles || []).join('/'))} · ${p.age}세 · ${p.score}</small></span>`;
    const t = n.tactic || {};
    return `<div class="u6-stack">
      <section class="panel col"><h2>${esc(n.name)}${n.olympic ? ' (올림픽 대표)' : ''}</h2>
        <p class="small"><b>감독</b> ${mgr(n)} · <b>포메이션</b> ${esc(n.formation)} · <b>성향</b> ${esc(STYLE[n.style] || n.style || '균형')}${t.press != null ? ` · 압박 ${t.press}` : ''}${t.tempo != null ? ` · 템포 ${t.tempo}` : ''}</p>
        ${n.hero_in_squad ? '<p class="small muted">주인공이 이 팀의 소집 명단에 포함되어 있습니다.</p>' : ''}</section>
      <section class="panel col"><h2>선발 라인업</h2><div class="nt-pitch">${rows}</div></section>
      <section class="panel col"><h2>교체 멤버</h2><div class="nt-list">${n.bench.map(li).join('') || '<span class="muted">없음</span>'}</div></section>
      ${n.reserves.length ? `<section class="panel col"><h2>나머지 명단</h2><div class="nt-list">${n.reserves.map(li).join('')}</div></section>` : ''}</div>`;
  }
  window.openNation = async function (id) {
    const e = openSheet(() => ({ title: esc(cache.get(id)?.name || '국가대표팀'), body: body(cache.get(id)) }), 'wide');
    if (!cache.has(id)) {
      try { cache.set(id, await api('nation/' + id)); if (sheets.includes(e)) refreshSheet(e); }
      catch (err) { if (sheets.includes(e)) e.wrap.querySelector('.sheet-body').textContent = err.message; }
    }
  };
  const base = clubLink;
  clubLink = function (name, id) {
    const cid = id || clubIndex?.get(name);
    if (/^(NT|U23)-/.test(cid || '')) return `<a class="lk club" onclick="openNation('${esc(cid)}')">${clubLogo(cid.replace(/^U23-/, 'NT-'), 'logo-xs', name)}${esc(name)}</a>`;
    return base(name, id);
  };
  window.nationMeet = async id => { if (await action('nation_meet', { team: id })) { const e = sheets[sheets.length - 1]; if (e) refreshSheet(e); } };
  window.addEventListener('legend:newstate', () => cache.clear());
})();
