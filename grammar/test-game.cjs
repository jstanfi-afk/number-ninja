const assert=require('node:assert/strict');
const fs=require('node:fs');
const path=require('node:path');
const {JSDOM}=require('jsdom');
const dir=path.join(__dirname,'app/src/main/assets');
const bank=fs.readFileSync(path.join(dir,'bank.js'),'utf8');
const pairs=fs.readFileSync(path.join(dir,'core-pairs.js'),'utf8');
const annotations=fs.readFileSync(path.join(dir,'core-annotated.js'),'utf8');
const html=fs.readFileSync(path.join(dir,'game.html'),'utf8');
const script=html.match(/<script>([\s\S]*?)<\/script>/)[1];
const model=script.slice(0,script.indexOf('let ctx,'));
const results=new Function(bank+pairs+annotations+model+`
 let rounds=0;
 for(const q of BUILTIN)if(!validate(q))throw Error('Invalid built-in '+q.id);
 for(const [m] of GAMES)for(let l=1;l<=8;l++)if(allowed(m,BUILTIN,l)){
   for(let i=0;i<25;i++){const t=makeTasks(BUILTIN,l,m);if(t.length!==5||t.some(x=>!x.q))throw Error(m+' L'+l);rounds++;}
 }
 if(CORE_PAIRS.length!==1000||coursePairs('core500').length!==500)throw Error('Core counts');
 if(CORE_ANNOTATED.length!==1000||new Set(CORE_ANNOTATED.map(q=>q.sourceId)).size!==1000)throw Error('Incomplete annotation bank');
 if(CORE_ANNOTATED.some(q=>!validate(q)))throw Error('Invalid annotation '+CORE_ANNOTATED.filter(q=>!validate(q)).map(q=>q.id));
 let byId=new Map(CORE_PAIRS.map(p=>[p.id,p]));
 for(const q of CORE_ANNOTATED){const p=byId.get(q.sourceId);if(!p||q.original!==p.english||q.ko!==p.ko||(!q.normalized&&!sourceMatch(q.parts.map(x=>x[0]).join(' '),p.english)))throw Error('Source mismatch '+q.id)}
 for(const q of CORE_ANNOTATED)for(const c of q.extraClauses||[])if(!validate({...q,...c,transform:undefined}))throw Error('Invalid extra clause '+q.id);
 if(coursePairs('core500').some(p=>!byId.has(p.id)||!CORE_ANNOTATED.some(q=>q.sourceId===p.id)))throw Error('Incomplete Core 500');
 let coreRounds=0;
 for(const c of ['core500','core1000'])for(const ch of ['all',...CHAPTERS])for(const [m] of GAMES)for(let p=0;p<=5;p++)if(coreAllowed(c,ch,m,p)){
   const t=makeCoreTasks(c,ch,m,p);
   if(t.length!==5||t.some(x=>!x.q||!coursePairs(c,ch).some(z=>z.id===x.q.sourceId)))throw Error('Invalid core round '+c+ch+m+p);
   for(const x of t){if(x.mode==='translation'&&(!x.options.includes(x.q.ko)||new Set(x.options).size!==x.options.length))throw Error('Translation options');if(['pattern','diagram','bubble','modifier','transform'].includes(x.mode)&&(!validate(x.q)||x.q.patternGraded===false))throw Error('Unannotated structural question')}
   coreRounds++;
 }
 return {rounds,coreRounds,sentences:BUILTIN.length,errors:ERRORS.length,core500:coursePairs('core500').length,core1000:CORE_PAIRS.length,annotated:CORE_ANNOTATED.length,graded:CORE_ANNOTATED.filter(q=>q.patternGraded!==false).length,reviewOnly:CORE_ANNOTATED.filter(q=>q.patternGraded===false).length,extraClauses:CORE_ANNOTATED.reduce((n,q)=>n+(q.extraClauses?.length||0),0)};
`)();
console.log('Model checks',results);
const errors=[];
const dom=new JSDOM(html.replace('<script src="bank.js"></script>','<script>'+bank+'</script>').replace('<script src="core-pairs.js"></script>','<script>'+pairs+'</script>').replace('<script src="core-annotated.js"></script>','<script>'+annotations+'</script>'),{
 url:'https://test.local/',runScripts:'dangerously',pretendToBeVisual:true,
 beforeParse(w){w.scrollTo=()=>{};w.confirm=()=>true;w.HTMLElement.prototype.scrollIntoView=()=>{};w.addEventListener('error',e=>errors.push(e.message));}
});
const w=dom.window, d=w.document, click=id=>d.getElementById(id).click(), ev=x=>w.eval(x);
assert.equal(errors.length,0,errors.join('; '));
assert.equal(d.querySelectorAll('#modes button').length,9);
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
 else if(task==='translation'){const val=ev('current.q.ko');[...d.querySelectorAll('#gameArea button')].find(b=>b.textContent===val).click()}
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
assert.equal(d.querySelectorAll('#courses button').length,3);
d.querySelectorAll('#courses button')[1].click();
assert.equal(ev('selectedCourse'),'core500');
assert(d.getElementById('coreCount').textContent.includes('500 sentence pairs'));
click('libraryBtn');assert.equal(d.querySelectorAll('#libraryItems article').length,20);
d.getElementById('librarySearch').value='GI1-0002';d.getElementById('librarySearch').dispatchEvent(new w.Event('input'));assert.equal(d.querySelectorAll('#libraryItems article').length,1);
ev("goHome();selectedCourse='core1000';selectedChapter='all';selectedPattern=0;selectedMode='builder';renderHome()");
assert(d.getElementById('coreCount').textContent.includes('1000 sentence pairs'));
for(const mode of ['builder','translation','pattern','diagram']){
 ev(`sessionMode='${mode}';sessionLevel=0;player='Core Test';mistakes=0;seconds=0;taskIndex=0;roundTasks=makeCoreTasks('core1000','all','${mode}',0,custom);screen('game');showTask()`);
 if(mode==='builder'){ev('placements=current.q.parts.map((p,i)=>i);renderBuilder(current.q,placements.slice())');[...d.querySelectorAll('#gameArea button')].find(b=>b.textContent==='CHECK SENTENCE').click()}
 if(mode==='translation'){const val=ev('current.q.ko');[...d.querySelectorAll('#gameArea button')].find(b=>b.textContent===val).click()}
 if(mode==='pattern'){const val=ev('current.q.pattern');[...d.querySelectorAll('#gameArea button')].find(b=>b.textContent.startsWith(val+'형식')).click()}
 if(mode==='diagram'){ev('placements=current.q.parts.map((p,i)=>i);renderDiagramTask(current.q,placements.slice())');[...d.querySelectorAll('#gameArea button')].find(b=>b.textContent==='CHECK DIAGRAM').click()}
 assert.equal(d.getElementById('review').hidden,false,'core '+mode);
}
ev("goHome();selectedCourse='core1000';selectedChapter='all';renderHome();showLibrary()");
d.getElementById('librarySearch').value='GI1-0056';d.getElementById('librarySearch').dispatchEvent(new w.Event('input'));
assert(d.querySelector('#libraryItems').textContent.includes('Review only'));
[...d.querySelectorAll('#libraryItems button')].find(b=>b.textContent==='SHOW DIAGRAM').click();
assert(d.querySelector('#libraryItems svg'));
ev("goHome();showLibrary()");
d.getElementById('librarySearch').value='GI1-1894';d.getElementById('librarySearch').dispatchEvent(new w.Event('input'));
[...d.querySelectorAll('#libraryItems button')].find(b=>b.textContent==='SHOW DIAGRAM').click();
assert.equal(d.querySelectorAll('#libraryItems svg').length,2,'Compound clause diagrams');
ev("goHome();showLibrary()");
d.getElementById('librarySearch').value='GI1-0002';d.getElementById('librarySearch').dispatchEvent(new w.Event('input'));
[...d.querySelectorAll('#libraryItems button')].find(b=>b.textContent==='EDIT ANNOTATION').click();
click('saveQuestion');
assert(ev("custom.some(q=>q.sourceId==='GI1-0002'&&q.normalized)"),'Save normalized annotation');
assert.equal(errors.length,0,errors.join('; '));
dom.window.close();
console.log('DOM smoke checks passed: 8 game paths, diagrams, lessons, editor, student roster.');
