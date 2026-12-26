/* Recover a missing first question from an explicitly validated cover + page boundary,
   or the original repeated cover notice. */
const ML_BOOKLET_BODY='[[ML_BOOKLET_BODY]]';
function mlBookletBoundary(cover,body){
 const text=uClean(cover),start=uClean(body);
 return /DO\s+NOT\s+OPEN\s+THIS\s+TEST\s+BOOKLET\s+UNTIL\s+YOU\s+ARE\s+TOLD\s+TO\s+DO\s+SO/i.test(text)
  &&/This\s+Test\s+Booklet\s+contains\s+\d{1,3}\s+(?:items|questions)/i.test(text)
  &&/^\s*(?:Q(?:uestion)?\s*\.?\s*)?1\s*[.):\-]\s+/i.test(start)
  ?ML_BOOKLET_BODY+'\n'+body:null;
}
(() => {
'use strict';
const old=uQuestions;
uQuestions=function(raw,count){
 const marker=String(raw).indexOf(ML_BOOKLET_BODY);
 if(marker>=0){
  const cover=String(raw).slice(0,marker),body=uClean(String(raw).slice(marker+ML_BOOKLET_BODY.length));
  const declared=Number(uClean(cover).match(/This\s+Test\s+Booklet\s+contains\s+(\d{1,3})\s+(?:items|questions)/i)?.[1]);
  if(declared===count&&mlBookletBoundary(cover,body)){
   const head=body.match(/^\s*(?:Q(?:uestion)?\s*\.?\s*)?1\s*[.):\-]\s*/i);
   const first=body.slice(head[0].length),d=first.match(/(?:^|\n)\s*(?:\(\s*d\s*\)|d\s*[).:]|\[\s*d\s*\])\s*/i);
   if(d&&d.index<20000){
    const afterD=d.index+d[0].length,next=first.slice(afterD).match(/^\s*(?:Q(?:uestion)?\s*\.?\s*)?2\s*[.):\-]\s*/im);
    if(next&&next.index<10000){
      const boundary=afterD+next.index,q=uOptions(first.slice(0,boundary));
      if(q&&q.text.length>=40&&q.opts.every(x=>x.length>0)){
       const rest=old(first.slice(boundary),count);rest.set(1,{n:1,...q});return rest;
      }
    }
   }
  }
 }
 const out=old(raw,count);if(out.has(1))return out;
 const s=uClean(raw),cover=/DO\s+NOT\s+OPEN\s+THIS\s+TEST\s+BOOKLET\s+UNTIL\s+YOU\s+ARE\s+TOLD\s+TO\s+DO\s+SO/gi;
 const notices=[...s.matchAll(cover)];if(notices.length<2)return out;
 const start=notices.at(-1).index+notices.at(-1)[0].length,after=s.slice(start);
 const head=after.match(/^\s*(?:Q(?:uestion)?\s*\.?\s*)?1\s*[.):\-]\s*/im);
 if(!head)return out;
 const body=after.slice(head.index+head[0].length),d=body.match(/(?:^|\n)\s*(?:\(\s*d\s*\)|d\s*[).:]|\[\s*d\s*\])\s*/i);
 if(!d||d.index>20000)return out;
 const tail=body.slice(d.index+d[0].length),next=tail.match(/^\s*(?:Q(?:uestion)?\s*\.?\s*)?2\s*[.):\-]\s*/im);
 if(!next||next.index>10000)return out;
 const piece=body.slice(0,d.index+d[0].length+next.index),q=uOptions(piece);
 if(q&&q.text.length>=40&&q.opts.every(x=>x.length>0))out.set(1,{n:1,...q});
 return out;
};
})();
