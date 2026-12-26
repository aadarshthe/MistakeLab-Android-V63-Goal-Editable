// Uses the actual sync controller in an isolated VM with in-memory mocked Supabase/IndexedDB.
// No signed-in session, production endpoints, credentials, or writes to user records.
const test=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
function fixture({dirty=true,revision=3,remoteRevision=3,networkError=false,remoteFiles=[],remoteTests=[],remotePayload=null,storageError=true,guest=null}={}){
 const nodes=new Map(),scheduled=[],writes=[],updates=[];
 const el=id=>{if(!nodes.has(id))nodes.set(id,{textContent:'',classList:{toggle(){}},hidden:false});return nodes.get(id)};
 let fail=networkError,remoteRev=remoteRevision,serverPayload=remotePayload,uploads=0;
 const db={transaction(){let tx={objectStore(){return {get(key){const r={result:key==='all'?guest:undefined};queueMicrotask(()=>r.onsuccess());return r},put(value,key){writes.push({key,value:structuredClone(value)});queueMicrotask(()=>tx.oncomplete())}}}};return tx}};
 const c=vm.createContext({console,Date,Blob,structuredClone,db,crypto:{randomUUID:()=>"qa-pdf"},alert(){},confirm:()=>true,window:{addEventListener(){}},document:{getElementById:el,querySelector:el,querySelectorAll:()=>[],documentElement:{classList:{remove(){}}}},setInterval(){},setTimeout(fn,ms){scheduled.push({fn,ms});return scheduled.length},clearTimeout(){},active:null,save:async()=>{},render(){},initExam(){},data:{mocks:[{id:'local'}],mistakes:[],files:[],tests:[],attempts:[]}});
 let src=fs.readFileSync(path.join(__dirname,'../app/src/main/assets/js/11-supabase-data-sync.js'),'utf8'),i=src.lastIndexOf('})();');
 src=src.slice(0,i)+`window.audit={sync,setup:(api,d,r)=>{user={id:'qa-account'};client=api;ready=true;dirty=d;rev=r;busy=false;switching=false;conflict=false;epoch=0;},state:()=>({dirty,rev,busy,conflict}),edit:()=>save()};`+src.slice(i);
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../app/src/main/assets/js/44-exam-goal-model.js'),'utf8'),c);vm.runInContext(src,c);
 const api={storage:{from(){return {async upload(){uploads++;return {error:storageError?{message:'Storage denied'}:null}}}}},auth:{getSession:async()=>({data:{session:{user:{id:'qa-account'}}}})},from(){let payload,conditions={};return {select(){return this},update(p){payload=p;return this},eq(k,v){conditions[k]=v;return this},async maybeSingle(){
   if(fail)return {error:{message:'Simulated network failure'}};
   if(payload){updates.push({conditions,payload});if(conditions.revision!==remoteRev)return {data:null,error:null};remoteRev=payload.revision;serverPayload=structuredClone(payload.payload);return {data:{revision:remoteRev},error:null};}
   return {data:{revision:remoteRev,payload:serverPayload||{mocks:[{id:'remote'}],mistakes:[],files:remoteFiles,tests:remoteTests,attempts:[]}},error:null};
 }}}};
 c.window.audit.setup(api,dirty,revision);
 return {run:s=>vm.runInContext(s,c),audit:c.window.audit,el,writes,updates,scheduled,online:()=>{fail=false},uploads:()=>uploads,recover:()=>c.window.mlRecoverGuestTests()};
}
test('stale compare-and-swap write is rejected; dirty local records retained',async()=>{
 const f=fixture({dirty:true,revision:3,remoteRevision:4});await f.audit.sync(true);
 assert.equal(f.audit.state().conflict,true);assert.equal(f.audit.state().dirty,true);assert.equal(f.audit.state().rev,3);
 assert.equal(f.updates.length,1);assert.equal(f.updates[0].conditions.revision,3);assert.match(f.el('cloudStatus').textContent,/newer cloud copy/);assert.equal(f.run('data.mocks[0].id'),'local');
});
test('network error retains dirty state; later manual retry uses same revision and persists',async()=>{
 const f=fixture({networkError:true});await f.audit.sync(true);
 assert.equal(f.audit.state().dirty,true);assert.equal(f.audit.state().rev,3);assert.equal(f.audit.state().busy,false);assert.match(f.el('cloudStatus').textContent,/Sync paused/);
 f.online();await f.audit.sync(true);
 assert.equal(f.audit.state().dirty,false);assert.equal(f.audit.state().rev,4);assert.equal(f.updates[0].conditions.user_id,'qa-account');assert.equal(f.writes[0].key,'cloud:qa-account');assert.equal(f.writes[0].value.workspace.mocks[0].id,'local');
});
test('newer clean cloud state deferred while active quiz; applied after completion',async()=>{
 const f=fixture({dirty:false,revision:3,remoteRevision:4});f.run('active={id:"quiz"}');await f.audit.sync(true);
 assert.equal(f.audit.state().rev,3);assert.equal(f.run('data.mocks[0].id'),'local');assert.match(f.el('cloudStatus').textContent,/after current quiz/);
 f.run('active=null');await f.audit.sync(true);assert.equal(f.audit.state().rev,4);assert.equal(f.run('data.mocks[0].id'),'remote');assert.equal(f.writes[0].value.revision,4);
});

test('clean cloud sync loads saved tests even with PDF storage unavailable; lazy refs survive subsequent writes',async()=>{
 const f=fixture({dirty:false,revision:3,remoteRevision:4,remoteFiles:[{id:'pdf1',name:'original.pdf',cloudPath:'qa-account/pdf1'}],remoteTests:[{id:'test1',name:'Polity Weekly',qs:[{n:1,text:'Question',opts:['A','B','C','D'],key:0}]}]});
 await f.audit.sync(true);
 assert.equal(f.audit.state().rev,4);
 assert.equal(f.run('data.tests[0].name'),'Polity Weekly');
 assert.equal(f.run('data.files[0].blob'),null);
 await f.audit.edit();await f.audit.sync(true);
 assert.equal(f.audit.state().dirty,false);
 assert.equal(f.updates[0].payload.payload.files[0].cloudPath,'qa-account/pdf1');
 assert.equal(f.updates[0].payload.payload.tests[0].id,'test1');
});

test('two-goal cloud pull keeps device selection and writes canonical UPSC with both saved test libraries',async()=>{
 const remotePayload={mocks:[],mistakes:[],files:[{id:'u-pdf',cloudPath:'qa-account/u'}],tests:[{id:'u'}],attempts:[],examGoal:{id:'upsc',title:'UPSC',date:'2027-05-23'},goalWorkspaces62:[{mocks:[],mistakes:[],files:[{id:'j-pdf',cloudPath:'qa-account/j'}],tests:[{id:'j'}],attempts:[],examGoal:{id:'jee',title:'JEE',date:'2027-04-01'}}]};
 const f=fixture({dirty:false,revision:3,remoteRevision:4,remotePayload});f.run('data.examGoal={id:"jee",title:"JEE",date:"2027-04-01"}');await f.audit.sync(true);
 assert.equal(f.run('data.examGoal.id'),'jee');assert.equal(f.run('data.tests[0].id'),'j');assert.equal(f.run('ExamGoal.archived(data)[0].tests[0].id'),'u');
 f.run('data.tests.push({id:"j-new"})');await f.audit.edit();await f.audit.sync(true);
 const p=f.updates[0].payload.payload;assert.equal(p.examGoal.id,'upsc');assert.equal(p.tests[0].id,'u');assert.equal(p.goalWorkspaces62[0].tests[1].id,'j-new');assert.equal(p.goalWorkspaces62[0].files[0].cloudPath,'qa-account/j');assert.equal(p.files[0].cloudPath,'qa-account/u');assert.equal(f.run('data.examGoal.id'),'jee');
});

test('missing source PDF cannot block publishing entire structured mock library',async()=>{
 const f=fixture();
 f.run('data.tests=[{id:"test1",qs:[{n:1,text:"Full question",opts:["A","B"],key:1,explanation:"Reason"}],sourceIds:["pdf1"]}];data.files=[{id:"pdf1",name:"missing.pdf",blob:null}]');
 await f.audit.sync(true);
 assert.equal(f.audit.state().dirty,false);assert.equal(f.uploads(),0);
 assert.equal(f.updates[0].payload.payload.tests[0].qs[0].explanation,'Reason');
 assert.equal(f.updates[0].payload.payload.files[0].attachmentPending,true);
 assert.match(f.el('cloudStatus').textContent,/PDF.*pending/);
});
test('failed PDF upload is independent of already committed tests; local blob retained',async()=>{
 const f=fixture();
 f.run('data.tests=[{id:"test1",qs:[{n:1,text:"Full question"}]}];data.files=[{id:"pdf1",name:"original.pdf",blob:new Blob(["pdf"])}]');
 await f.audit.sync(true);await f.audit.sync(true);
 assert.equal(f.audit.state().rev,4);assert.equal(f.audit.state().dirty,false);assert.equal(f.uploads(),1);
 assert.equal(f.run('data.files[0].blob.size'),3);assert.equal(f.updates.length,1);
});
test('successful deferred PDF upload commits its path without losing quiz content',async()=>{
 const f=fixture({storageError:false});
 f.run('data.tests=[{id:"test1",qs:[{n:1,text:"Full question"}]}];data.files=[{id:"pdf1",name:"original.pdf",blob:new Blob(["pdf"])}]');
 await f.audit.sync(true);await f.audit.sync(true);
 assert.equal(f.audit.state().rev,5);assert.equal(f.run('data.files[0].cloudPath'),'qa-account/qa-pdf');
 assert.equal(f.updates[1].payload.payload.tests[0].qs[0].text,'Full question');
});
test('remote refresh preserves locally pending source PDF while receiving new tests',async()=>{
 const f=fixture({dirty:false,revision:3,remoteRevision:4,remoteFiles:[{id:'pdf1',name:'original.pdf',attachmentPending:true}],remoteTests:[{id:'new'}]});
 f.run('data.files=[{id:"pdf1",name:"original.pdf",blob:new Blob(["pdf"])}]');
 await f.audit.sync(true);
 assert.equal(f.run('data.tests[0].id'),'new');assert.equal(f.run('data.files[0].blob.size'),3);
});
test('explicit guest recovery copies only selected goal unique tests and preserves guest records',async()=>{
 const guest={mocks:[],mistakes:[],attempts:[],tests:[{id:'existing'},{id:'new',sourceIds:['f']}],files:[{id:'f',name:'guest.pdf',blob:new Blob(['pdf'])}]};
 const f=fixture({guest,dirty:false});f.run('data.tests=[{id:"existing"}]');
 await f.recover();await f.recover();
 assert.equal(f.run('data.tests.length'),2);assert.equal(f.run('data.files[0].blob.size'),3);
 assert.equal(guest.tests.length,2);assert.equal(f.audit.state().dirty,true);
});

test('structured 25, 50 and 100-question tests round trip between two independent clients; edits and deletion propagate',async()=>{
 const web=fixture();
 web.run('data.tests=[25,50,100].map(n=>({id:"test"+n,name:"Mock "+n,kind:n===25?"Daily":n===50?"Weekly":"FLT",duration:120,marks:2,penalty:.66,qs:Array.from({length:n},(_,i)=>({n:i+1,text:"Question "+i,opts:["A","B","C","D"],key:i%4,subject:"Polity",topic:"Parliament",subtopic:"Bills",explanation:"Explanation "+i}))}))');
 await web.audit.sync(true);
 const payload=web.updates[0].payload.payload;
 const phone=fixture({dirty:false,revision:3,remoteRevision:4,remotePayload:payload});
 await phone.audit.sync(true);
 assert.deepEqual(JSON.parse(phone.run('JSON.stringify(data.tests)')),payload.tests);
 phone.run('data.tests[0].name="Renamed on phone";data.tests.splice(1,1);data.attempts.push({id:"attempt1",test:"test25",score:42,answers:[0,1],confidence:["sure","guess"],times:[14,35]})');
 await phone.audit.edit();await phone.audit.sync(true);
 const next=phone.updates[0].payload.payload;
 const refreshedWeb=fixture({dirty:false,revision:4,remoteRevision:5,remotePayload:next});
 await refreshedWeb.audit.sync(true);await refreshedWeb.audit.sync(true);
 assert.deepEqual(JSON.parse(refreshedWeb.run('JSON.stringify(data.tests)')),next.tests);
 assert.equal(refreshedWeb.run('data.tests.length'),2);
 assert.equal(refreshedWeb.run('data.attempts[0].score'),42);
});
