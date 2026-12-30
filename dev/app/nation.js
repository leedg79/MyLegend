// 국가대표팀 정보 창: 세계 탭의 국제대회 팀 이름을 누르면 감독 · 포메이션 · 선발 라인업 · 교체 · 나머지 명단이 뜬다.
(() => {
  const cache = new Map();
  const STYLE = { neutral: '균형', attack: '공격적', defend: '수비적', counter: '역습', possession: '점유' };
  // 슬롯별 위치(가로 피치, 공격 방향 오른쪽): [깊이 %, 좌우 %]
  const POS = {
    GK: [7, 50], LB: [27, 13], LCB: [24, 36], RCB: [24, 64], RB: [27, 87], DM: [43, 50], LDM: [43, 34], RDM: [43, 66],
    LCM: [57, 32], RCM: [57, 68], AM: [66, 50], LW: [80, 14], ST: [86, 50], RW: [80, 86],
    LM: [60, 12], RM: [60, 88], LST: [84, 36], RST: [84, 64]
  };
  const POS442 = { LCM: [52, 36], RCM: [52, 64] };
  const posOf = (f, slot) => (String(f) === '442' && POS442[slot]) || POS[slot] || [50, 50];
  const fmtF = f => String(f || '').split('').join('-');
  const css = document.createElement('style');
  css.textContent = `.sheet:has(.nt-grid){height:90dvh;max-height:90dvh;width:min(900px,94vw)}
.sheet:has(.nt-grid) .sheet-body{overflow:hidden;display:flex;flex-direction:column;padding:6px 10px}
.nt-grid{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,2.3fr);gap:6px;flex:1;min-height:0;font-size:11px}
.nt-grid .u6-panel{display:flex;flex-direction:column;min-height:0;min-width:0;overflow:hidden;padding:7px}
.nt-grid .u6-panel h2{font-size:12px;margin:0 0 5px;flex:none}.nt-grid .u6-scroll{flex:1;min-height:0;overflow:auto;overscroll-behavior:contain}
.nt-grid .kv{display:flex;justify-content:space-between;gap:6px;margin:3px 0;line-height:1.25}.nt-grid .kv span{opacity:.75}.nt-grid .kv b{text-align:right}
.nt-grid .nt-mgr{margin-top:6px}.nt-grid .nt-mgr button{min-height:27px;padding:3px 8px;font-size:11px}
.nt-seg{display:flex;gap:4px;margin-bottom:5px;flex:none;flex-wrap:wrap}.nt-seg button{min-height:26px;padding:3px 8px;font-size:11px}.nt-seg button.active{background:#3b5a7a;border-color:#7ea6cf;color:#fff}
.nt-fwrap{height:100%;display:flex;justify-content:center;min-height:0}.nt-field{position:relative;height:100%;width:100%;border-radius:6px;border:1px solid #6fa583;background:repeating-linear-gradient(90deg,#24663f 0 12.5%,#215c39 12.5% 25%);overflow:hidden}
.nt-field::before{content:'';position:absolute;left:50%;top:0;bottom:0;border-left:1px solid rgba(255,255,255,.45)}
.nt-field::after{content:'';position:absolute;left:50%;top:50%;width:18%;aspect-ratio:1;transform:translate(-50%,-50%);border:1px solid rgba(255,255,255,.45);border-radius:50%}
.nt-box{position:absolute;top:22%;bottom:22%;width:15%;border:1px solid rgba(255,255,255,.45)}.nt-box.l{left:0;border-left:0}.nt-box.r{right:0;border-right:0}
.nt-pl{position:absolute;transform:translate(-50%,-50%);display:flex;flex-direction:column;align-items:center;width:19%;text-align:center;line-height:1.1}
.nt-dot{display:inline-flex;align-items:center;justify-content:center;min-width:22px;height:22px;padding:0 3px;border-radius:11px;background:#10202f;border:1px solid #cfe0f0;color:#eef5fc;font-size:9px;font-weight:700}
.nt-pl.hero .nt-dot{background:#ffd980;border-color:#fff3cc;color:#2a1d00}
.nt-nm{margin-top:2px;font-size:10px;font-weight:600;color:#fff;text-shadow:0 1px 2px #000,0 0 3px #000;max-width:100%;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.nt-nm a{color:inherit}
.nt-pl.hero .nt-nm{color:#ffe7a6}
.nt-nofit{overflow:hidden!important}.nt-tab .tablewrap{overflow:auto}.nt-tab th,.nt-tab td{white-space:nowrap;padding:4px 5px;font-size:11px;text-align:left}.nt-tab tr.me td{color:#ffd980;font-weight:700}`;
  document.head.appendChild(css);
  const known = id => !!(data.relationships || []).some(r => r.id === id);
  const label = p => { const t = typeof shortName === 'function' ? shortName(p.name) : p.name; return t; };
  const nm = (p, short) => p.hero ? esc(short ? label(p) : p.name) : known('PLY:' + p.id) ? `<a class="lk" onclick="openPerson('PLY:${esc(p.id)}')">${esc(short ? label(p) : p.name)}</a>` : playerLink(p.id, short ? label(p) : p.name);
  const mgr = n => known('NTM:' + n.id) ? `<a class="lk" onclick="openPerson('NTM:${esc(n.id)}')">${esc(n.manager)}</a>` : esc(n.manager);
  const mgrBtn = n => known('NTM:' + n.id) ? btn('대화·상호작용', `openPerson('NTM:${esc(n.id)}')`) : btn('감독과 인사하기', `nationMeet('${esc(n.id)}')`);
  const panel = (t, b) => `<section class="panel col u6-panel"><h2>${t}</h2><div class="u6-scroll">${b}</div></section>`;
  const kv = (k, v) => `<div class="kv"><span>${esc(k)}</span><b>${v}</b></div>`;
  let tab = 'pitch';
  const pitch = n => `<div class="nt-fwrap"><div class="nt-field"><span class="nt-box l"></span><span class="nt-box r"></span>${n.lineup.map(p => {
    const [x, y] = posOf(n.formation, p.slot);
    return `<div class="nt-pl${p.hero ? ' hero' : ''}" style="left:${x}%;top:${y}%"><span class="nt-dot">${esc(p.slot)}</span><span class="nt-nm">${nm(p, true)}${p.hero ? ' (나)' : ''}</span></div>`;
  }).join('')}</div></div>`;
  const tbl = (rows, posLabel) => `<div class="tablewrap nt-tab"><table class="compact"><thead><tr><th>포지션</th><th>이름</th><th>나이</th><th>능력</th></tr></thead><tbody>${rows.map(p => `<tr${p.hero ? ' class="me"' : ''}><td>${esc(posLabel(p))}</td><td>${p.hero ? '<b>나</b> ' : ''}${nm(p)}</td><td>${p.age}세</td><td>${p.score}</td></tr>`).join('') || '<tr><td colspan="4" class="muted">없음</td></tr>'}</tbody></table></div>`;
  function body(n) {
    if (!n) return '<p class="muted small">불러오는 중…</p>';
    const t = n.tactic || {}, avg = n.lineup.length ? (n.lineup.reduce((a, p) => a + (p.score || 0), 0) / n.lineup.length).toFixed(1) : '—';
    const total = n.lineup.length + n.bench.length + n.reserves.length;
    const tabs = [['pitch', '포메이션'], ['xi', `선발 ${n.lineup.length}`], ['bench', `교체 ${n.bench.length}`], ...(n.reserves.length ? [['rest', `나머지 ${n.reserves.length}`]] : [])];
    if (!tabs.some(x => x[0] === tab)) tab = 'pitch';
    const seg = `<div class="nt-seg">${tabs.map(([k, l]) => `<button class="${tab === k ? 'active' : ''}" onclick="ntTab('${k}')">${l}</button>`).join('')}</div>`;
    const content = tab === 'pitch' ? pitch(n) : tab === 'xi' ? tbl(n.lineup, p => p.slot) : tab === 'bench' ? tbl(n.bench, p => (p.roles || []).join('/')) : tbl(n.reserves, p => (p.roles || []).join('/'));
    const info = kv('팀', esc(n.name) + (n.olympic ? ' (올림픽)' : '')) + kv('감독', mgr(n)) + kv('포메이션', esc(fmtF(n.formation))) + kv('성향', esc(STYLE[n.style] || n.style || '균형'))
      + (t.mentality != null ? kv('공격 성향', t.mentality) : '') + (t.buildup != null ? kv('빌드업', t.buildup) : '') + (t.width != null ? kv('폭', t.width) : '')
      + (t.press != null ? kv('압박', t.press) : '') + (t.tempo != null ? kv('템포', t.tempo) : '') + kv('선발 평균 능력', avg) + kv('소집 명단', total + '명')
      + `<div class="nt-mgr">${mgrBtn(n)}</div>` + (n.hero_in_squad ? '<p class="small muted">주인공이 이 팀의 소집 명단에 포함되어 있습니다.</p>' : '');
    return `<div class="nt-grid">${panel('대표팀 정보', info)}<section class="panel col u6-panel"><h2>선수단 · ${total}명</h2>${seg}<div class="u6-scroll${tab === 'pitch' ? ' nt-nofit' : ''}">${content}</div></section></div>`;
  }
  window.ntTab = t => { tab = t; const e = sheets[sheets.length - 1]; if (e) refreshSheet(e); };
  window.openNation = async function (id) {
    tab = 'pitch';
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
