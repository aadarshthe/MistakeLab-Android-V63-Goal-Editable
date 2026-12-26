// Node-only test of bundled PDF.js text extraction and production parser functions. Not WebView/OCR.
import fs from 'node:fs';import path from 'node:path';import {pathToFileURL} from 'node:url';import vm from 'node:vm';import {performance} from 'node:perf_hooks';import assert from 'node:assert/strict';import os from 'node:os';
const [assets,fixtures]=process.argv.slice(2);const temp=fs.mkdtempSync(path.join(os.tmpdir(),'mlpdf-'));
for(const [src,dest] of [['pdf.min.js','pdf.mjs'],['pdf.worker.min.js','pdf.worker.mjs']])fs.copyFileSync(path.join(assets,'vendor',src),path.join(temp,dest));
try{
 const lib=await import(pathToFileURL(path.join(temp,'pdf.mjs')).href);
 lib.GlobalWorkerOptions.workerSrc=pathToFileURL(path.join(temp,'pdf.worker.mjs')).href;
 const c=vm.createContext({console});
 const read=f=>fs.readFileSync(path.join(assets,'js',f),'utf8').split('\n');
 vm.runInContext([...read('03-exam-and-reports.js').filter(l=>/^function pdf(Clean|Lines)\(/.test(l)),...read('13-pdf-extraction-parsers.js').filter(l=>/^function u(Clean|Heads|Options|Questions|Solutions)\(/.test(l))].join('\n'),c);
 const pdfLines=items=>{c.items=items;return vm.runInContext('pdfLines(items)',c)};
 async function extract(name,double=false){
  const doc=await lib.getDocument({data:new Uint8Array(fs.readFileSync(path.join(fixtures,name))),useSystemFonts:true}).promise;
  try{
   const pages=[];for(let i=1;i<=doc.numPages;i++){
    const p=await doc.getPage(i),v=p.getViewport({scale:1}),{items}=await p.getTextContent();
    pages.push(double?pdfLines(items.filter(x=>x.transform[4]<v.width/2))+'\n'+pdfLines(items.filter(x=>x.transform[4]>=v.width/2)):pdfLines(items));p.cleanup();
   }return pages.join('\n');
  }finally{await doc.destroy();}
 }
 const output=[];
 for(const n of [25,50,100])for(const double of [false,true]){
  const samples=[];for(let i=0;i<6;i++){
   const start=performance.now();
   c.n=n;c.paper=await extract('questions-'+n+(double?'-double':'')+'.pdf',double);c.sol=await extract('solutions-'+n+'.pdf');
   const parsed=vm.runInContext('({q:uQuestions(paper,n),a:uSolutions(sol,n)})',c);
   assert.equal(parsed.q.size,n);assert.equal(parsed.a.out.size,n);assert.equal(parsed.a.conflicts.size,0);
   for(let i=1;i<=n;i++){assert.equal(parsed.q.get(i).text,'Which option is number '+((i-1)%4+1)+'?');assert.equal(parsed.q.get(i).opts[3],'Four');assert.equal(parsed.a.out.get(i).key,(i-1)%4);}
   if(i>0)samples.push(performance.now()-start);
  }
  samples.sort((a,b)=>a-b);output.push({questions:n,layout:double?'two-column':'single-column',exact_questions:n,exact_keys:n,median_ms:+samples[2].toFixed(2),p95_ms:+samples.at(-1).toFixed(2),worst_ms:+samples.at(-1).toFixed(2)});
 }
 c.sol=await extract('solutions-25-bad.pdf');c.n=25;const incomplete=vm.runInContext('uSolutions(sol,n).out.size',c);assert.equal(incomplete,24);
 console.log(JSON.stringify({pdfjs:lib.version,method:'5 measured samples after one warm-up, synthetic text PDFs, actual bundled PDF.js, production text parser, no rendering/OCR',cases:output,missing_key:'24/25 detected; no invented key'},null,2));
}finally{fs.rmSync(temp,{recursive:true,force:true});}
