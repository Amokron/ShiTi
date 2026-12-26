// Incoming rows are plain study data. Validate and merge into a copy before saving.
const edgeCatalog=new Map(bundledQuestions.filter(q=>rationale[q.id]).map(q=>[ShitiRows.key(q)+'|'+ShitiRows.answer(q),q]));
function matchedLesson(q){return edgeCatalog.get(ShitiRows.key(q)+'|'+ShitiRows.answer(q))}
function edgeGuide(q){
 let d=q.guide;
 if(!d||typeof d!=='object'||!['ai','basic','source','reference'].includes(d.kind)||typeof d.why!=='string'||!d.why)return null;
 if(!Array.isArray(d.options)||d.options.length!==q.o.length||!d.options.every(s=>typeof s==='string'&&s))return null;
 if(typeof d.outline!=='string'||typeof d.pitfall!=='string')return null;
 if(d.kind==='reference'){
  let match=matchedLesson(q);
  return match?{...d,sources:rationale[match.id].sources||[],origin:match.id}:null
 }
 return {kind:d.kind,why:d.why,options:d.options,outline:d.outline,pitfall:d.pitfall,source:typeof d.source==='string'?d.source:''}
}
function guideRank(q){return ({ai:3,reference:4,source:2,basic:1})[edgeGuide(q)?.kind]||0}
function remapReasons(row,q,reasons){
 return q.o.map(t=>reasons[row.o.findIndex(k=>ShitiRows.norm(k)===ShitiRows.norm(t))])
}
function addStudyGuide(q,row){
 const src=matchedLesson(q),initial=guideRank(q);
 if(src&&q.id===src.id&&chosenSource(q))return false;
 let tip='',guide;
 const original=String(row.why||q.guide?.source||'').trim();
 if(src){
  let r=rationale[src.id];
  guide={kind:'reference',why:r.why,options:remapReasons(src,q,r.options||[]),outline:r.outline||'',pitfall:r.pitfall||''};
  tip=src.h;
 }else if(row.ai){
  const d=row.ai;
  const check=(v,limit)=>typeof v==='string'&&v.trim()&&v.length<=limit;
  if(!check(d.why,2400)||!check(d.h,300)||!Array.isArray(d.options)||d.options.length!==row.o.length||
    !d.options.every(x=>check(x,800))||(!row.o.length&&(!check(d.outline,800)||!check(d.pitfall,800))))return false;
  guide={kind:'ai',why:d.why,options:remapReasons(row,q,d.options),source:original,outline:q.o.length?'':d.outline,pitfall:q.o.length?'':d.pitfall};
  tip=d.h
 }else{
  const clip=(s,n=68)=>s.length>n?s.slice(0,n)+'…':s;
  let fact=ShitiRows.correct(q).map(t=>clip(t)).join('、'),multi=q.a.length>1;
  let negative=/(不属于|错误的|不正确|不包含|不符合|不能|不是|不包括|除外|不应)/.exec(q.q)?.[0];
  const lines=q.a.split('\n').filter(Boolean),outline=lines.map(s=>clip(s,25)).join(' → ');
  tip=row.h||(q.o.length?(negative?'注意逆向设问“'+negative+'”。':'')+'记答案内容：'+fact:clip(outline,150));
  const why=q.o.length?((negative?'本题有“'+negative+'”这一限定，先辨别题目要求的方向。':'')+
    (multi?'原卷共选 '+q.a.length+' 项，按文字逐一核对，避免漏选。':'按原卷答案，题干对应的是')+'「'+fact+'」。'):
    '参考答案分为 '+lines.length+' 条。先复述各条开头的关键词，再补上完整条件和结论。';
  guide={kind:original?'source':'basic',source:original,why:original||why,outline,pitfall:'对照原文复核限定条件，特别是范围、顺序与数量。',
   options:q.o.map((s,i)=>q.a.includes(letters[i])?'原卷选中此项。'+(multi?'请连同其余正确项一起记忆。':'请按选项内容识别，乱序时字母可能改变。'):'原卷未选此项。请与「'+clip(fact,60)+'」区分。')}
 }
 const rank=({reference:4,ai:3,source:2,basic:1})[guide.kind];
 if(rank<=initial)return false;
 let keepTip=q.guide?.manualTip||(!initial&&q.h)||row.h||'';
 if(keepTip)guide.manualTip=keepTip;
 q.guide=guide;q.h=keepTip||tip;
 return true
}
function mergeEdgeGuide(q,row){
 if(guideRank(row)>guideRank(q)){
  let keep=q.guide?.manualTip||(!q.guide&&q.h);
  q.guide=copyData(row.guide);
  if(keep)q.guide.manualTip=keep;
  q.h=keep||row.h
 }
}
window.shitiImport=function(payload){
 try{
  let {subject,rows,cmd,enrichOnly}=payload, enrich=enrichOnly===true;
  if(cmd!=='import'||!Array.isArray(rows)||!rows.length||rows.length>500||typeof subject!=='string'||!subject.trim()||subject.length>50||/[\x00-\x1f]/.test(subject))throw Error('请核对科目和题目数量。');
  if(blocked)throw Error('请先在拾题检查本地存储或关闭重复窗口。');
  if(!bank&&modal.open)throw Error('请先关闭拾题中的对话框，再导入题目。');
  subject=subject.trim();
  let slot=db.banks.findIndex(b=>b.name===subject),freshBank=slot<0;
  if(freshBank&&enrich)throw Error('原科目已移除，未写入解析。');
  let b=freshBank?fresh(subject,[]):copyData(db.banks[slot]),map=new Map(),num=new Map(),ids=new Set();
  function remember(q){
   let key=ShitiRows.key(q);if(!map.has(key))map.set(key,[]);map.get(key).push(q);
   num.set(q.g,Math.max(num.get(q.g)||0,q.n));ids.add(q.id)
  }
  b.qs.forEach(remember);
  let added=0,skipped=0,updated=0,conflicts=0,rejected=[],pending=[],seq=b.qs.length;
  const states=ShitiRows.classify(rows);
  rows.forEach((r,index)=>{
   function reject(reason){conflicts++;rejected.push({index,reason})}
   if(states[index].state==='duplicate'){skipped++;return}
   if(states[index].state!=='ok')return reject(String(states[index].reason).slice(0,120));
   let hit=map.get(ShitiRows.key(r)),q=hit?.find(t=>ShitiRows.answer(t)===ShitiRows.answer(r));
   if(!q&&hit)return reject('与题库已有答案冲突，未改动原题。已有答案为 '+ShitiRows.correct(hit[0]).join('、').slice(0,140));
   if(!q&&enrich)return reject('找不到原题，未写入解析。');
   if(!q){
    let g=r.g.trim()||'学习通导入',id;
    do{id='u'+(++seq)}while(ids.has(id));
    q={id,n:(num.get(g)||0)+1,g,q:r.q.trim(),a:r.a.trim(),o:r.o.slice(),h:'',via:'chaoxing'};
    addStudyGuide(q,r);b.qs.push(q);remember(q);added++
   }else{
    if(addStudyGuide(q,r))updated++;else skipped++
   }
   if(!chosenSource(q)||['source','basic'].includes(q.guide?.kind))pending.push(index)
  });
  if(added||updated){
   let before=db;
   const next={...db,banks:db.banks.slice()};
   if(freshBank){slot=next.banks.length;next.banks.push(b)}else next.banks[slot]=b;
   let focus=!enrich&&(!bank||page===4&&!modal.open&&!document.activeElement?.matches('textarea,input,select'));
   if(focus){next.current=slot;next.focus=subject;next.focusRev=stamp()}
   db=verify(next);
   if(!save()){db=before;throw Error('本机未保存，可能空间不足。请先备份再重试。')}
   if(focus){bind(true);go(3)}
   else if(slot===db.current){
    bank=b;byId=new Map(bank.qs.map(q=>[q.id,q]));round=bank.active;
    if(page===3&&!modal.open&&!document.activeElement?.matches('textarea,input,select')){
     if(added){
      let notes=!!$('.noteFilter.selected'),random=$('#randomList')?.checked;
      library();if(notes)studyExtras('notesOnly');if(random)$('#randomList').checked=true
     }else drawList()
    }
    if(page===4&&!modal.open)render()
   }
   if(!enrich&&!modal.open)toast('「'+subject+'」新增 '+added+' 题，补充 '+updated+' 份解析')
  }
  return {ok:true,added,skipped,updated,conflicts,rejected,pending}
 }catch(err){return {ok:false,error:String(err.message||'导入失败').slice(0,200)}}
};