const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const dir=path.join(__dirname,'app/src/main/assets');
const bank=fs.readFileSync(path.join(dir,'bank.js'),'utf8');
const html=fs.readFileSync(path.join(dir,'game.html'),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const model=script.slice(0,script.indexOf('let ctx,'));
const results=new Function(bank+model+`
 let rounds=0;
 for(const q of BUILTIN)if(!validate(q))throw Error('Invalid built-in '+q.id);
 for(const [m] of GAMES)for(let l=1;l<=8;l++)if(allowed(m,BUILTIN,l)){
   for(let i=0;i<25;i++){const t=makeTasks(BUILTIN,l,m);if(t.length!==5||t.some(x=>!x.q))throw Error(m+' L'+l);rounds++;}
 }
 return {rounds,sentences:BUILTIN.length,errors:ERRORS.length};
`)();
console.log('Model checks',results);
const errors=[];
const dom=new JSDOM(html.replace('<script src="bank.js"></script>','<script>'+bank+'</script>'),{
 url:'https://test.local/',runScripts:'dangerously',pretendToBeVisual:true,
 beforeParse(w){w.scrollTo=()=>{};w.confirm=()=>true;w.HTMLElement.prototype.scrollIntoView=()=>{};w.addEventListener('error',e=>errors.push(e.message));}
});
const w=dom.window, d=w.document, click=id=>d.getElementById(id).click(), ev=x=>w.eval(x);
assert.equal(errors.length,0,errors.join('; '));
assert.equal(d.querySelectorAll('#modes button').length,8);
assert.equal(d.querySelectorAll('#levels button').length,8);
click('learnBtn');
assert.equal(d.querySelectorAll('#learnPatterns section').length,5);
click('learnNext');
assert(d.querySelector('#learnExample svg'));
ev('goHome()');
for(const [mode,level] of [['pattern',1],['bubble',2],['builder',3],['diagram',4],['modifier',6],['error',3],['transform',4],['boss',8]]){
 ev(`sessionMode='${mode}';sessionLevel=${level};player='Test';mistakes=0;seconds=0;taskIndex=0;roundTasks=makeTasks(allBank(),sessionLevel,sessionMode);screen('game');showTask()`);
 const task=ev('current.mode');
 assert(d.querySelector('#gameArea button'),mode);
 if(task==='pattern'){const val=ev('current.q.pattern');[...d.querySelectorAll('#gameArea button')].find(b=>b.textContent.startsWith(val+'형식')).click()}
 else if(task==='bubble'){const val=ev('roleLabel(current.q.parts[current.part][1])');[...d.querySelectorAll('#gameArea button')].find(b=>b.textContent.startsWith(val+' ·')).click()}
 else if(task==='builder'){ev('placements=current.q.parts.map((p,i)=>i);renderBuilder(current.q,placements.slice())');[...d.querySelectorAll('#gameArea button')].find(b=>b.textContent==='CHECK SENTENCE').click()}
 else if(task==='diagram'){ev('placements=current.q.parts.map((p,i)=>i);renderDiagramTask(current.q,placements.slice())');[...d.querySelectorAll('#gameArea button')].find(b=>b.textContent==='CHECK DIAGRAM').click()}
 else if(task==='modifier'){const val=ev('current.q.parts[current.q.parts[current.part][2]][0]');[...d.querySelectorAll('#gameArea button')].find(b=>b.textContent===val).click()}
 else if(task==='error'||task==='transform'){const val=ev(task==='error'?'current.q.good':'current.q.transform');[...d.querySelectorAll('#gameArea button')].find(b=>b.textContent===val).click()}
 assert.equal(d.getElementById('review').hidden,false,mode+' correct answer');
 assert.equal(ev('mistakes'),0,mode);
 ev('goHome()');
}
click('teacherBtn');
ev("editParts=[['Birds','S'],['sing','V']];renderParts()");
d.getElementById('editKo').value='새들은 노래한다.';
d.getElementById('editEn').value='Sing is intransitive.';
d.getElementById('editExKo').value='sing은 자동사이다.';
click('saveQuestion');
assert.equal(ev('custom.length'),1);
click('exportBank');
assert.equal(JSON.parse(d.getElementById('backup').value).length,1);
ev('goHome()');
d.getElementById('studentName').value='Test Student';click('addStudent');
assert.equal(ev('roster.length'),1);
assert.equal(errors.length,0,errors.join('; '));
dom.window.close();
console.log('DOM smoke checks passed: 8 game paths, diagrams, lessons, editor, student roster.');
