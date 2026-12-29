const assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const root=path.resolve(__dirname,'..'),ctx=vm.createContext({console,document:{},setTimeout,clearTimeout});
vm.runInContext(`globalThis.window=globalThis;let data={player:{name:'김도현',age:19},week:4,relationships:[{id:'r1',name:'동료',intimacy:78,trust:65,conflict:3,respect:70}],people_info:{r1:{category:'구단',title:'선수',age:19}}};const before=JSON.stringify(data);function lifePanel(){return '<div>생활 원본</div>'}function relations(){return '<div>인간관계 원본</div>'}function personScreen(id){return '<div>인물 원본</div>'}function action(){throw new Error('game mutation')}function legendApi(){throw new Error('game mutation')}`,ctx);
for(const f of ['dialogue-lab-pack.js','dialogue-lab.js'])vm.runInContext(fs.readFileSync(path.join(root,'app',f),'utf8'),ctx,{filename:f});
assert(vm.runInContext(`[personScreen('r1'),relations(),lifePanel()].every(h=>h.includes('대화 실험')&&h.includes('원본'))`,ctx));
assert(vm.runInContext(`personScreen('r1').includes('data-npc="r1"')`,ctx));
assert(vm.runInContext(`JSON.stringify(data)===before`,ctx));
console.log('PASS: LIFE entrypoint hooks preserve original output and game data');
