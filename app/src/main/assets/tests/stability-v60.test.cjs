const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
const read=f=>fs.readFileSync(path.join(__dirname,'../js',f),'utf8');
function fixture(){
 const c=vm.createContext({console,Date,Intl});
 const source=read('03-exam-and-reports.js');
 vm.runInContext(`let data={tests:[],attempts:[]};const esc=v=>String(v??'');const standardMarks=()=>2,standardDeduction=()=>.66,standardPenalty=()=>.33;`+source.slice(source.indexOf('var ml30State='),source.indexOf('function drawExam()')),c);
 return s=>vm.runInContext(s,c);
}
test('library indexes question subjects, kinds and attempts without mutating records',()=>{
 const run=fixture();
 run(`data.tests=[{id:'p',name:'Mock 1',kind:'Daily',qs:[{subject:'Polity'}]},{id:'e',name:'Mock 2',kind:'Full length test',qs:[{subject:'Economy'}]},{id:'m',name:'Mixed',kind:'Weekly',qs:[{subject:'Polity'},{subject:'Economy'}]}];data.attempts=[{test:'p',id:'old'},{test:'m',id:'m1'},{test:'p',id:'latest'}]`);
 const before=run('JSON.stringify(data)'),html=run('ml30Library()');
 assert.match(html,/Polity \(1\)/);assert.match(html,/Economy \(1\)/);assert.match(html,/Mixed subjects \(1\)/);assert.match(html,/FLT \(1\)/);
 assert.match(html,/2 completed attempts/);assert.match(html,/data-id="latest"/);assert.doesNotMatch(html,/data-id="old"/);
 assert.equal(run('JSON.stringify(data)'),before);
 run("ml30State.subject='Economy'");assert.match(run('ml30Library()'),/1 of 3 tests/);
 run("ml30State.subject='All';ml30State.search='mock 1'");assert.match(run('ml30Library()'),/1 of 3 tests/);
 run("ml30State.search='';ml30State.kind='PYQ'");assert.match(run('ml30Library()'),/No tests match/);
});
test('reclassification, deletion and latest attempt immediately reflected on next render',()=>{
 const run=fixture();run("data.tests=[{id:'a',name:'Mock',qs:[{subject:'Economy'}]}];data.attempts=[{test:'a',id:'a1'}]");
 assert.match(run('ml30Library()'),/Economy \(1\)/);
 run("data.tests[0].librarySubject='Polity';data.attempts.push({test:'a',id:'a2'})");
 const html=run('ml30Library()');assert.match(html,/Polity \(1\)/);assert.match(html,/Automatic · Economy/);assert.match(html,/data-id="a2"/);
 run('data.tests=[]');assert.match(run('ml30Library()'),/No tests imported yet/);
});
test('50,000-question synthetic classification and 1,000 attempts preserve totals',()=>{
 const run=fixture();run(`data.tests=Array.from({length:500},(_,i)=>({id:'t'+i,name:'Test '+i,qs:Array.from({length:100},()=>({subject:i%2?'History':'Polity'}))}));data.attempts=Array.from({length:1000},(_,i)=>({test:'t'+i%500,id:'a'+i}));`);
 const html=run('ml30Library()');assert.match(html,/500 of 500 tests/);assert.match(html,/Polity \(250\)/);assert.match(html,/History \(250\)/);assert.equal((html.match(/2 completed attempts/g)||[]).length,500);
});
test('linear planner preserves original subject order and minute rounding across uneven groups',()=>{
 const c=vm.createContext({console,Intl,Date});for(const f of ['20-pnp-calendar.js','21-revision-engine.js'])vm.runInContext(read(f),c);
 const result=vm.runInContext(`(()=>{const date='2026-12-21',p=Study35.empty(date),tasks=['Polity','Economy','Polity','History','Polity','Economy'].map((subject,i)=>({subject,stage:1,key:'test'+i,date,minutes:0})); const r=Study35.dayPlan(p,date,tasks);return JSON.stringify(r.items.map(t=>t.minutes))})()`,c);
 // 570 minutes / 3 subjects; 190 minutes across 3, 2 and 1 topics.
 assert.deepEqual(JSON.parse(result),[64,95,63,190,63,95,30]);
});

function quizFixture(){
 const host={inert:false},store=new Map(),calls={save:0,alerts:[],view:[]};
 const c=vm.createContext({Date,console,structuredClone,host,calls,window:{},localStorage:{removeItem:k=>store.delete(k),setItem:(k,v)=>store.set(k,v),getItem:k=>store.get(k)||null},alert:s=>calls.alerts.push(s),confirm:()=>true,$:()=>host});
 const src=read('03-exam-and-reports.js');
 vm.runInContext(`const letters='ABCD',subs=['Polity'];let active={id:'attempt',test:'test',name:'Test',qs:[{n:1,text:'Q1',subject:'Polity',opts:['a','b','c','d'],key:0},{n:2,text:'Q2',subject:'Polity',opts:['a','b','c','d'],key:0},{n:3,text:'Q3',subject:'Economy',opts:['a','b','c','d'],key:0}],answers:{0:0,1:1},times:{},confidence:{0:'Low',1:'High'},flags:{},marks:2,penalty:.33,limit:600,start:Date.now()},idx=0,examSubmitting=false,examRetryRequired=false,data={mocks:[],attempts:[],mistakes:[],tests:[]};let sequence=0;const localDate=()=> '2026-12-26',tickTime=()=>{},uid=()=> 'm'+(++sequence),viewAttempt=id=>calls.view.push(id);let resolveSave,rejectSave;const save=()=>{calls.save++;return new Promise((res,rej)=>{resolveSave=res;rejectSave=rej})};function persistLive(){if(active&&!examSubmitting)localStorage.setItem('ml-live',JSON.stringify({active,idx}))}`+src.slice(src.indexOf('async function finishExam(auto)'),src.indexOf('function viewAttempt(id)')),c);
 return {run:s=>vm.runInContext(s,c),store,host,calls};
}
test('parallel submission retains live draft until committed, with one attempt and correct marking',async()=>{
 const {run,store,host,calls}=quizFixture();
 const first=run('finishExam(false)');await run('finishExam(true)');assert.equal(calls.save,1);assert.equal(host.inert,true);assert.ok(store.has('ml-live'));assert.equal(run('!!active'),true);
 run('resolveSave()');await first;
 assert.equal(run('data.attempts.length'),1);assert.equal(run('data.mocks.length'),1);assert.equal(run('data.mistakes.length'),3);
 assert.equal(run('data.attempts[0].correct'),1);assert.equal(run('data.attempts[0].wrong'),1);assert.equal(run('data.attempts[0].correct*2-data.attempts[0].wrong*.66'),1.3399999999999999);
 assert.equal(store.has('ml-live'),false);assert.equal(run('!!active'),false);assert.equal(host.inert,false);assert.deepEqual(calls.view,['attempt']);
});
test('failed storage rolls back this attempt, retains answers, prevents auto retry storm and allows manual retry',async()=>{
 const {run,store,host,calls}=quizFixture();run("data.mocks.push({id:'unrelated'})");
 const first=run('finishExam(true)');await run('finishExam(true)');run("rejectSave(Error('storage unavailable'))");await first;
 assert.equal(run('data.mocks.length'),1);assert.equal(run('data.attempts.length'),0);assert.equal(run('data.mistakes.length'),0);assert.equal(run('active.answers[1]'),1);assert.ok(store.has('ml-live'));assert.equal(host.inert,false);assert.equal(calls.alerts.length,1);
 await run('finishExam(true)');assert.equal(calls.save,1);
 const retry=run('finishExam(false)');run('resolveSave()');await retry;assert.equal(run('data.attempts.length'),1);assert.equal(run('data.mocks.length'),2);assert.equal(store.has('ml-live'),false);
});
test('already committed attempt does not create duplicate on re-submission',async()=>{
 const {run,calls}=quizFixture();run("data.attempts.push({id:'attempt'})");await run('finishExam(false)');assert.equal(calls.save,0);assert.equal(run('data.attempts.length'),1);assert.deepEqual(calls.view,['attempt']);
});
