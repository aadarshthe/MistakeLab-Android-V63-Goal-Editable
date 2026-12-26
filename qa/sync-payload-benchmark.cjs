// Measures local JSON encoding/decoding only, not network or WebView rendering.
const {performance}=require('node:perf_hooks');
const G=require('../app/src/main/assets/js/44-exam-goal-model.js');
for(const size of [10,50,100,250,500]){
 const data=G.empty(G.legacy);
 data.tests=Array.from({length:size},(_,i)=>({id:'test-'+i,name:'Synthetic test '+i,qs:Array.from({length:100},(_,j)=>({n:j+1,text:'Synthetic question '+j+' about a topic of study',opts:['First option','Second option','Third option','Fourth option'],key:j%4,subject:'Polity',topic:'Synthetic topic',subtopic:'Synthetic subtopic',explanation:'Synthetic explanation for testing serialization only'}))}));
 const times=[];let bytes=0;
 for(let r=0;r<12;r++){const start=performance.now();const payload=G.pick(G.mapFiles(structuredClone(data),({blob,...f})=>f),'upsc');const json=JSON.stringify(payload);const decoded=JSON.parse(json);if(decoded.tests.length!==size||decoded.tests.at(-1).qs.length!==100)throw Error('Data loss');const ms=performance.now()-start;bytes=Buffer.byteLength(json);if(r>=2)times.push(ms);}
 times.sort((a,b)=>a-b);console.log(JSON.stringify({tests:size,questions:size*100,bytes,medianMs:+((times[4]+times[5])/2).toFixed(2),p95Ms:+times[9].toFixed(2),worstMs:+times.at(-1).toFixed(2)}));
}
