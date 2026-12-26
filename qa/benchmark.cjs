// Run: node qa/benchmark.cjs /path/to/V59/app/src/main/assets /path/to/V60/app/src/main/assets
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm'),assert=require('node:assert/strict'),os=require('node:os'),{performance}=require('node:perf_hooks');
const [baseline,updated]=process.argv.slice(2);
if(!baseline||!updated)throw Error('Supply baseline and updated asset directories');
function load(root){
 const c=vm.createContext({console,Intl,Date,performance});
 const source=fs.readFileSync(path.join(root,'js/03-exam-and-reports.js'),'utf8');
 vm.runInContext(`let data={tests:[],attempts:[]};const esc=v=>String(v??'').replace(/[&<>"']/g,ch=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[ch]));const standardMarks=()=>2,standardDeduction=()=>.66,standardPenalty=()=>.33;`+source.slice(source.indexOf('var ml30State='),source.indexOf('function drawExam()')),c);
 for(const f of ['20-pnp-calendar.js','21-revision-engine.js'])vm.runInContext(fs.readFileSync(path.join(root,'js',f),'utf8'),c);
 return c;
}
const old=load(baseline),next=load(updated);
const run=(c,s)=>vm.runInContext(s,c);
const stats=a=>{const s=[...a].sort((x,y)=>x-y);return {median_ms:+s[Math.floor(s.length/2)].toFixed(3),p95_ms:+s[Math.ceil(s.length*.95)-1].toFixed(3),worst_ms:+s.at(-1).toFixed(3),samples:a.map(x=>+x.toFixed(3))}};
function measure(expression,reps=9){
 // Alternate order to reduce systematic warm-up/scheduling effects. Setup and comparisons excluded.
 for(const c of [old,next])run(c,expression);
 const samples=[[],[]];for(let i=0;i<reps;i++)for(const j of i%2?[1,0]:[0,1])samples[j].push(run([old,next][j],`(()=>{let start=performance.now();${expression};return performance.now()-start})()`));
 return {v59:stats(samples[0]),v60:stats(samples[1])};
}
const report={condition:'Single Node process, VM contexts, synthetic data, not Android UI timing; alternating 9 measured samples after one warm-up for each build.',node:process.version,cpu:os.cpus()[0].model,logical_cpus:os.cpus().length,memory_gib:+(os.totalmem()/2**30).toFixed(2),library:[],planner:[]};
for(const n of [100,1000,5000,10000,25000,50000]){
 for(const c of [old,next])run(c,`data.tests=Array.from({length:${n}/100},(_,i)=>({id:'t'+i,name:'Practice set '+i,kind:['Daily','Weekly','FLT','PYQ'][i%4],qs:Array.from({length:100},()=>({subject:['Polity','Economy','Geography','History','Science & Technology'][i%5]}))}));data.attempts=Array.from({length:1000},(_,i)=>({test:'t'+i%data.tests.length,id:'a'+i}));ml30State.subject='All';ml30State.kind='All';ml30State.search='';`);
 assert.equal(run(old,'ml30Library()'),run(next,'ml30Library()'));
 const timings=measure('ml30Library()');
 for(const [subject,kind,search] of [['Polity','Daily',''],['All','All','practice set 1'],['All','PYQ',''],['Other','All','']]){
  for(const c of [old,next])run(c,`Object.assign(ml30State,${JSON.stringify({subject,kind,search})})`);
  assert.equal(run(old,'ml30Library()'),run(next,'ml30Library()'));
 }
 // Classification changes and latest attempt must be reflected without caching stale data.
 for(const c of [old,next])run(c,`Object.assign(ml30State,{subject:'All',kind:'All',search:''});data.tests[0].librarySubject='Environment';data.attempts.push({test:'t0',id:'new-attempt'});`);
 assert.equal(run(old,'ml30Library()'),run(next,'ml30Library()'));
 report.library.push({questions:n,tests:n/100,attempts:1000,html_equivalence:'identical all filters + mutation',...timings});
 console.error('Library',n,timings.v59.median_ms,timings.v60.median_ms);
}
for(const n of [100,1000,5000,10000]){
 for(const c of [old,next])run(c,`var plan=Study35.empty('2026-12-21'),date='2026-12-21';var tasks=Array.from({length:${n}},(_,i)=>({key:'t'+i,subject:['Polity','Economy','History'][i%3],title:'Topic '+i,date,stage:1,minutes:0,done:''}));`);
 assert.equal(run(old,'JSON.stringify(Study35.dayPlan(plan,date,tasks))'),run(next,'JSON.stringify(Study35.dayPlan(plan,date,tasks))'));
 const timings=measure('Study35.dayPlan(plan,date,tasks)');report.planner.push({focus_tasks:n,output_equivalence:'identical',...timings});
 console.error('Planner',n,timings.v59.median_ms,timings.v60.median_ms);
}
console.log(JSON.stringify(report,null,2));
