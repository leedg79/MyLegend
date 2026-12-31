import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {FACE_ATLASES,EXPRESSIONS,faceRect,reactionExpression,displayedExpression} from './face-expression.mjs';
for(const [id,a] of Object.entries(FACE_ATLASES)){
 for(const e of EXPRESSIONS){
  const f=faceRect(id,a.phase?.[0],e);assert(f);assert(f.rect[0]+400<=1200&&f.rect[1]+550<=1100);
  const b=await readFile(new URL(f.file,import.meta.url));assert.equal(b.toString('ascii',0,4),'RIFF');assert.equal(b.toString('ascii',8,12),'WEBP');
 }
 assert.deepEqual(faceRect(id,a.phase?.[0],'not-existing').rect,faceRect(id,a.phase?.[0]).rect);
}
assert.equal(faceRect('cc','model','angry'),null);assert.equal(faceRect('ines','reporter','sad'),null);
assert.equal(faceRect('unknown','school','angry'),null);
assert.equal(reactionExpression({pattern:'confront'}),'angry');assert.equal(reactionExpression({pattern:'clarify'}),'surprised');
assert.equal(reactionExpression({pattern:'withdraw'}),'disappointed');assert.equal(reactionExpression({expression:{tone:'shy'}}),'shy');
assert.equal(displayedExpression([{who:'npc',text:'hello',expression:'sad'},{who:'me',text:'hi'},{who:'npc',text:'later',expression:'smile'}],2),'sad');
assert.equal(displayedExpression([{who:'npc',text:'old save'}],1),'neutral');
console.log('PASS: five character atlases, expression and age fallback, valid image headers, prior line expression preservation');
