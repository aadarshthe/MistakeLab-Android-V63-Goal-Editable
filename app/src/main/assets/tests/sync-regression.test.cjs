// Offline, deterministic tests. No real account, credentials or production Supabase writes.
const {test}=require('node:test'),assert=require('node:assert/strict'),vm=require('node:vm'),fs=require('node:fs'),path=require('node:path');
function fixture(){
 const scheduled=[],elements=new Map();
 const el=id=>{if(!elements.has(id))elements.set(id,{textContent:'',classList:{toggle(){}},hidden:false});return elements.get(id)};
 const context=vm.createContext({console,structuredClone,Blob,Date,setInterval(){},setTimeout(fn,ms){scheduled.push({fn,ms});return scheduled.length},clearTimeout(){},
   window:{addEventListener(){}}, document:{getElementById:el,querySelector:el,querySelectorAll:()=>[],documentElement:{classList:{remove(){}}}},
   active:null,save:async()=>{},render(){},initExam(){},data:{mocks:[],mistakes:[],files:[],tests:[],attempts:[]}});
 let source=fs.readFileSync(path.join(__dirname,'../js/11-supabase-data-sync.js'),'utf8');
 // Expose closure only in test runtime. Actual bundle exposes no state control.
 const index=source.lastIndexOf('})();');
 source=source.slice(0,index)+`
   window.testSync={sync,setup:(opts)=>{user={id:'test-account'};client=opts.client;ready=true;dirty=opts.dirty;rev=opts.rev;busy=false;conflict=false;epoch=0;},
    state:()=>({dirty,revision:rev,conflict,busy,queuedManual})};
 `+source.slice(index);
 vm.runInContext(fs.readFileSync(path.join(__dirname,'../js/44-exam-goal-model.js'),'utf8'),context);vm.runInContext(source,context);
 let reads=0,row=null,readHook=null;
 const api={auth:{getSession:async()=>({data:{session:{user:{id:'test-account'}}}})},from(){
   return {select(){return this},eq(){return this},maybeSingle:async()=>{reads++;return readHook?await readHook():{data:row,error:null}}};
 }};
 const testSync=context.window.testSync;
 return {testSync,scheduled,el,reads:()=>reads,setRow:r=>{row=r},setReadHook:f=>{readHook=f},
    setup:(dirty=false,rev=3)=>testSync.setup({client:api,dirty,rev})};
}
test('missing cloud row does not claim synced or replace cached study records',async()=>{
 const f=fixture();f.setup(); await f.testSync.sync();
 assert.equal(f.testSync.state().revision,3);
 assert.equal(f.testSync.state().conflict,true);
 assert.match(f.el('cloudStatus').textContent,/Local copy preserved/);
});
test('manual sync requested during in-flight read is queued rather than silently dropped',async()=>{
 const f=fixture();f.setup();let finish;
 f.setReadHook(()=>new Promise(r=>{finish=r}));
 const first=f.testSync.sync();while(!finish)await Promise.resolve();
 await f.testSync.sync(true);
 assert.equal(f.testSync.state().queuedManual,true);
 finish({data:{revision:3},error:null});await first;
 assert.equal(f.testSync.state().busy,false);
 assert.equal(f.scheduled.length,1);
 f.setReadHook(null);f.setRow({revision:3});
 await f.scheduled[0].fn();
 assert.equal(f.reads(),2);
 assert.match(f.el('cloudStatus').textContent,/Synced/);
});
