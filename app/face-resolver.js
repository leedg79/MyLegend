/* Pure face-pack policy, shared by profile and dialogue rendering. */
(function(root){
  'use strict';
  const aliases = { 'story-david':'ST_DAVID', 'story-david-miku':'ST_DAVID', AGT01:'ST_MORGAN', CIV01:'ST_HAEUN', ST_LAWYER:'ST_RUIZ', 'story-new-st':'ST_RECRUIT_ST','story-new-mf':'ST_RECRUIT_MF','story-new-df':'ST_RECRUIT_DF','story-recruit_st':'ST_RECRUIT_ST','story-recruit_mf':'ST_RECRUIT_MF','story-recruit_df':'ST_RECRUIT_DF' };
  const key = id => String(id ?? '').replace(/^PLY:/i,'').replace(/:/g,'_');
  const storyPath = path => /(?:^|\/)(?:story|storydata|assets|data|cg)(?:\/|$)/i.test(String(path).replace(/\\/g,'/'));
  function candidates(id, age, originals, canonical) {
    id = key(id); const base = aliases[canonical] || canonical || aliases[id] || id;
    const upper = 'ST_' + base.toUpperCase();
    const resolved = (originals.has(upper) || [...originals].some(k=>k.startsWith(upper+'_'))) ? upper : base;
    const variants = [...originals].filter(k=>k.startsWith(resolved+'_') && /^\d+$/.test(k.slice(resolved.length+1))).map(k=>[k,Number(k.slice(resolved.length+1))]).sort((a,b)=>a[1]-b[1]);
    const chosen = Number.isFinite(age) && variants.length ? (variants.filter(x=>x[1]<=age).at(-1)||variants[0])[0] : null;
    return [...new Set([chosen,resolved,base,id].filter(Boolean))];
  }
  root.legendFacePolicy = {key,storyPath,candidates};
})(globalThis);
