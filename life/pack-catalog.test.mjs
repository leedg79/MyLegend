import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {gunzipSync} from 'node:zlib';
import {createHash} from 'node:crypto';
import {CONTENT,validateContent} from './dialogue.mjs?v=30';
const read=f=>readFile(new URL(f,import.meta.url));
const catalog=JSON.parse(await read('./pack-catalog.json'));
assert(validateContent(CONTENT));const runtime=new Set(CONTENT.topics.map(t=>t.id));
const keys=new Set();
for(const row of catalog.scenes){const key=row.pack+':'+row.id;assert(!keys.has(key));keys.add(key);assert(row.runtime.every(id=>runtime.has(id)));assert.equal(row.runtime.length>0,row.gate==='mapped');}
for(const [name,meta] of Object.entries(catalog.sources)){
 const bytes=Buffer.concat(await Promise.all(meta.chunks.map(f=>read('./packs/'+f))));assert.equal(bytes.length,meta.compressedBytes);
 const raw=gunzipSync(bytes);assert.equal(createHash('sha256').update(raw).digest('hex'),meta.sha256);
 const p=JSON.parse(raw);const entries=p.topics||p.cases;assert.equal(entries.length,meta.count);
 for(const t of entries)assert(keys.has(name+':'+t.id));
 for(const t of p.transitions||[])assert(keys.has(name+':'+t.id));
}
console.log('PASS: full source archives, '+keys.size+' catalog entries, '+runtime.size+' runtime graphs; unmapped scenes cannot activate');
