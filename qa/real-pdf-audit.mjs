// Read-only real text-layer PDF inventory; no extracted question text is retained.
// node qa/real-pdf-audit.mjs app/src/main/assets 50 "/path/paper.pdf" 50 "/path/solutions.pdf"
import fs from 'node:fs';import vm from 'node:vm';import os from 'node:os';import path from 'node:path';import {pathToFileURL} from 'node:url';import {performance} from 'node:perf_hooks';
const [root,...args]=process.argv.slice(2);if(args.length%2)throw Error('Specify count and file pairs');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'mlpdf-audit-'));
try{
 for(const [src,dest] of [['pdf.min.js','pdf.mjs'],['pdf.worker.min.js','pdf.worker.mjs']])fs.copyFileSync(path.join(root,'vendor',src),path.join(temp,dest));
 const lib=await import(pathToFileURL(path.join(temp,'pdf.mjs')).href);lib.GlobalWorkerOptions.workerSrc=pathToFileURL(path.join(temp,'pdf.worker.mjs')).href;
 const c=vm.createContext({console});const lines=f=>fs.readFileSync(path.join(root,'js',f),'utf8').split('\n');
 vm.runInContext([...lines('03-exam-and-reports.js').filter(l=>/^function pdf(Clean|Lines)\(/.test(l)),...lines('13-pdf-extraction-parsers.js').filter(l=>/^function u(Clean|Heads|Options|Questions|Solutions)\(/.test(l))].join('\n'),c);
 vm.runInContext(fs.readFileSync(path.join(root,'js/41-first-question-recovery.js'),'utf8'),c);
 function lay(items){c.items=items;return vm.runInContext('pdfLines(items)',c)}
 const results=[];
 for(let k=0;k<args.length;k+=2){
  const [expected,file]=args.slice(k,k+2),n=Number(expected);if(!Number.isInteger(n)||n<1||n>300)throw Error('Invalid count');
  const start=performance.now(),doc=await lib.getDocument({data:new Uint8Array(fs.readFileSync(file)),useSystemFonts:true}).promise;
  const variants=[[],[],[]];let sparse=0,cover='';
  try{
   for(let i=1;i<=doc.numPages;i++){
    const pg=await doc.getPage(i),v=pg.getViewport({scale:1}),{items}=await pg.getTextContent(),body=items.filter(x=>x.transform[5]>v.height*.085&&x.transform[5]<v.height*.94),full=lay(items);
    if(full.replace(/\s/g,'').length<45)sparse++;
    let col=lay(body.filter(x=>x.transform[4]<v.width/2))+'\n'+lay(body.filter(x=>x.transform[4]>=v.width/2));
    if(i===1)cover=full;
    if(i===2){
     c.cover=cover;c.page=lay(items.filter(x=>x.transform[4]<v.width/2))+'\n'+lay(items.filter(x=>x.transform[4]>=v.width/2));
     const marked=vm.runInContext("typeof mlBookletBoundary==='function'?mlBookletBoundary(cover,page):null",c);if(marked){variants[2][0]=cover;col=marked;}
    }
    variants[0].push(full);variants[1].push(lay(body));variants[2].push(col);pg.cleanup();
   }
   c.variants=variants.map(x=>x.join('\n'));c.n=n;
   const parsed=vm.runInContext('({questionCandidates:variants.map(x=>uQuestions(x,n).size),keyCandidates:variants.map(x=>uSolutions(x,n).out.size)})',c);
   results.push({file:path.basename(file),expected_count:n,pages:doc.numPages,below_ocr_text_threshold:sparse,...parsed,one_run_ms:+(performance.now()-start).toFixed(2)});
  }finally{await doc.destroy();}
 }
 console.log(JSON.stringify(results,null,2));
}finally{fs.rmSync(temp,{recursive:true,force:true});}
