/* Read-only presentation adapter. IndexedDB and the existing workspace remain the only data authority. */
(function () {
  'use strict';
  const actions = Object.freeze({
    plan:'dailyPlanner', tests:'exam', stats:'insights', more:'all',
    account:'account', search:'search', add:'custom', revision:'spaced',
    backlog:'backlogTracker', mistakes:'mistakes', practice:'smart',
    workload:'execution', reports:'reports', queue:'revision',
    mocks:'mocks', subject:'subjectperf', strategy:'strategy',
    tools:'preparationTools', backup:'files'
  });
  function model() {
    const S=Study35,M=Dashboard47, now=S.now(), all=M.tasks(data);
    const goal=M.goal(data),weekStart=S.plus(now,-((S.weekday(now)+6)%7));
    const byDay=new Map(), overdue=[];
    for(const t of all){
      if(!byDay.has(t.date))byDay.set(t.date,[]);
      byDay.get(t.date).push(t);
      if(t.date<now&&!t.done)overdue.push(t);
    }
    const taskOrder=(a,b)=>Number(!!a.done)-Number(!!b.done)||M.priority(a)-M.priority(b)||a.date.localeCompare(b.date);
    const toTask=t=>({key:String(t.key),title:String(t.title),subject:String(t.subject),
      stage:t.stage,done:Boolean(t.done),date:t.date});
    const periods=[(byDay.get(S.plus(now,-1))||[]).filter(t=>!t.done),
      byDay.get(now)||[],byDay.get(S.plus(now,1))||[]];
    const tasks=periods.map(ts=>ts.slice().sort(taskOrder).slice(0,100).map(toTask));
    const backlog=overdue.slice().sort(taskOrder).slice(0,100).map(toTask);
    const quote=document.querySelector('.ml28-quote-text');
    return {
      date:now, daysLeft:Math.max(0,Math.round((Date.parse(S.exam)-Date.parse(now))/86400000)), examTitle:currentExamGoal().title,examDate:ExamGoal.dateLabel(data),
      dark:document.body.classList.contains('dark'),
      minutes:Math.floor(M.studyMinutes(data,now)),goal:goal,
      newCount:all.filter(t=>t.date===now&&t.stage===1&&!t.done).length,
      revisions:all.filter(t=>t.date===now&&t.stage>1&&!t.done).length,
      overdue:overdue.length,backlog,taskTotals:periods.map(ts=>ts.length),
      week:Array.from({length:7},(_,i)=>{const day=S.plus(weekStart,i);return {date:day,minutes:Math.floor(M.studyMinutes(data,day))};}),
      tasks,
      workload:Array.from({length:14},(_,i)=>{const day=S.plus(now,i),w=M.work(data,day,byDay.get(day)||[]);return {date:day,minutes:w.total,band:w.band};}),
      quote:quote?.textContent?.trim()||'',quoteSource:document.querySelector('.ml28-quote-source')?.textContent?.trim()||''
    };
  }
  function eligible() {
    return Boolean(window.__mlLocalReady && tab==='dashboard' &&
      document.getElementById('cloudGate')?.classList.contains('cloud-hidden') &&
      !ExamGoal.needsSetup(data) && !document.querySelector('dialog[open]') &&
      !document.getElementById('dashboard')?.classList.contains('m-full') && !active);
  }
  function snapshot() {
    try { return JSON.stringify(eligible()?model():null); } catch (_) { return 'null'; }
  }
  function click(selector) {
    const item=document.querySelector(selector);
    if(!item||item.disabled) return false;
    item.click();return true;
  }
  function checkpointAction(action,key) {
    const task=Dashboard47.tasks(data).find(t=>String(t.key)===key);
    if(!task)return false;
    if(action==='tick'&&typeof window.ml47ToggleCheckpoint==='function'){
      if(window.ml47CheckpointSaving?.())return false;
      window.ml47ToggleCheckpoint(key).catch(e=>alert('Could not update the plan. '+e.message)).finally(invalidate);
      return true;
    }
    const button=document.createElement('button');
    button.dataset.d47=action;
    button.dataset.key=key;
    document.body.append(button);
    button.click();
    button.remove();
    return true;
  }
  // Only fixed, existing UI actions or IDs selected from the existing task model.
  function dispatch(action,key='') {
    try {
      if(!eligible()) return false;
      if(action==='examGoal'){window.mlEditExamGoal();return true;}
      if(action==='log'||action==='goal'||action==='history')
        return click('#m-home [data-hours="'+action+'"]');
      if(action==='day') {
        if(!/^\d{4}-\d{2}-\d{2}$/.test(key))return false;
        const now=Study35.now(),weekStart=Study35.plus(now,-((Study35.weekday(now)+6)%7));
        const allowed=Array.from({length:7},(_,i)=>Study35.plus(weekStart,i)).includes(key)||Array.from({length:14},(_,i)=>Study35.plus(now,i)).includes(key);
        if(!allowed)return false;
        show('execution');
        const button=document.createElement('button');
        button.dataset.d47='date';button.dataset.key=key;
        document.body.append(button);button.click();button.remove();
        return true;
      }
      if(action==='task') {show('dailyPlanner');return true;}
      if(action==='toggle'||action==='study')return checkpointAction(action==='toggle'?'tick':'study',key);
      if(!Object.prototype.hasOwnProperty.call(actions,action))return false;
      const route=actions[action];
      if(['all','account','search','custom','reports'].includes(route)){
        const selector=route==='account'?'#m-head':route==='all'?'#m-dock':'#m-home';
        return click(selector+' [data-m="'+route+'"]');
      }
      show(route);
      if(route==='exam'){window.mlOpenTests?.();}
      return tab===route;
    } catch (e) {console.error('MistakeLab navigation:',e);if(action==='tests')window.mlRouteError?.(action,e);return false;}
  }
  // A single coalesced native invalidation after real state or visibility changes.
  let scheduled=false;
  function invalidate(){
    if(scheduled||!window.MistakeLabUpdates)return;
    scheduled=true;
    setTimeout(()=>{scheduled=false;try{window.MistakeLabUpdates.changed()}catch(_){}},0);
  }
  if(typeof render==='function'){
    const oldRender=render;
    render=function(...args){try{return oldRender.apply(this,args)}finally{invalidate()}};
  }
  if(typeof show==='function'){
    const oldShow=show;
    show=function(...args){try{return oldShow.apply(this,args)}finally{invalidate()}};
  }
  if(typeof MutationObserver==='function'){
    const observer=new MutationObserver(invalidate);
    // Only observe view eligibility changes, not every timer/progress text update.
    for(const el of [document.getElementById('cloudGate'),document.getElementById('dashboard'),document.body])
      if(el)observer.observe(el,{attributes:true,attributeFilter:['class']});
    if(document.body){
      const dialogs=new MutationObserver(records=>{
        if(records.some(r=>r.target.tagName==='DIALOG'||
          Array.from(r.addedNodes||[]).some(n=>n.nodeType===1&&(n.matches?.('dialog[open]')||n.querySelector?.('dialog[open]')))))invalidate();
      });
      dialogs.observe(document.body,{subtree:true,attributes:true,attributeFilter:['open'],childList:true});
    }
  }
  document.addEventListener?.('visibilitychange',invalidate);
  window.MistakeLabNative=Object.freeze({snapshot,dispatch});
  invalidate();
})();
