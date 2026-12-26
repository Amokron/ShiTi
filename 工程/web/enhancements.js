
const rationale=JSON.parse($('#rationales').textContent),matchSeed=new Map(bundledQuestions.map(q=>[q.id,q]));
Object.assign(paths,{
 devices:'M4 17H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h13a1 1 0 0 1 1 1v1M4 17h7M8 17v3m-3 0h6m4-11h6a1 1 0 0 1 1 1v10a1 1 0 0 1-1 1h-6a1 1 0 0 1-1-1V10a1 1 0 0 1 1-1m2 9h2',
 bulb:'M8 17h8m-7 4h6M8 17c0-3-3-3-3-8a7 7 0 1 1 14 0c0 5-3 5-3 8M9 9l3 3 3-3m-3 3v5',
 expand:'M9 5H4v5m11-5h5v5m-16 4v5h5m6 0h5v-5',
 flight:'M2 9 22 3l-7 18-4-8-9-4Zm9 4 11-10'
});
function chosenSource(q){
 let src=matchSeed.get(q.id);
 return src&&src.q===q.q&&src.a===q.a&&JSON.stringify(src.o)===JSON.stringify(q.o)&&rationale[q.id]?rationale[q.id]:edgeGuide(q)
}
function sourcesFor(r){
 let links=(r?.sources||[]).filter(s=>/^https:\/\/([a-zA-Z0-9-]+\.)*(gov\.cn|edu\.cn|people\.com\.cn|xinhuanet\.com|12371\.cn|qstheory\.cn|news\.cn)\//.test(s.url));
 return links.length?`<div class="sources"><small>延伸阅读</small>${links.map(s=>`<a target="_blank" rel="noopener noreferrer" href="${esc(s.url)}">${esc(s.title)} ↗</a>`).join('')}</div>`:''
}
function detailed(q,x,peek=false){
 let r=chosenSource(q);
 if(!r)return '';
 let top='';
 if(r.kind){
  let label={ai:'本机 AI 辅助解析 · 请对照教材核实',source:'学习通原文 · 选项标记按原卷生成',basic:'答案梳理 · 暂无知识点解析',reference:'拾题内置详解'}[r.kind];
  top+='<p class="small mut">'+esc(label)+'</p>';
  if(r.kind==='ai'&&r.source)top+='<details><summary>学习通原解析</summary><p class="pre">'+esc(r.source)+'</p></details>';
  if(r.kind==='basic'||r.kind==='source')return '<section class="deep">'+top+'<h3>'+icon('bulb',19)+(r.kind==='basic'?'复习提示':'原题解析')+'</h3><p class="pre">'+esc(r.why)+'</p></section>'
 }
 if(!q.o.length)return `<section class="deep essayAnalysis">${top}<h3>${icon('bulb')}答题思路</h3><p>${esc(r.why)}</p><div class="method"><b>速记提纲</b><p>${esc(r.outline)}</p></div><p class="mistake"><b>易漏点</b>　${esc(r.pitfall)}</p>${sourcesFor(r)}</section>`;
 return `<section class="deep">${top}<h3>${icon('bulb',19)}解题思路</h3><p>${esc(r.why)}</p>
 <details class="optionGuide" ${peek||!x.ok||db.expand?'open':''}><summary>逐项辨析 <small>按当前选项顺序</small></summary>
 ${[...x.order].map((c,i)=>{
  let k=letters.indexOf(c),yes=q.a.includes(c),picked=x.sel.includes(letters[i]);
  return `<div class="reason"><div class="reasonLabel ${yes?'yes':picked?'no':''}">${letters[i]}</div><div class="grow"><b>${esc(q.o[k])}</b>${picked&&!yes?'<em>误选</em>':yes?'<em class="green">原卷答案</em>':''}<p>${esc(r.options[k])}</p></div></div>`
 }).join('')}</details>${sourcesFor(r)}</section>`
}
function quickRead(q){
 let x={order:letters.slice(0,q.o.length),sel:'',show:true};
 let details=q.o.length?`<div class="quickAnswer">${q.a.split('').map(c=>`<p><b>${c}</b>　${esc(q.o[letters.indexOf(c)])}</p>`).join('')}</div>`:explain(q,x);
 popup('题目详解',`<div class="readMode"><div class="row">${tag(q)}<small>${esc(q.g)} · 第 ${q.n} 题</small></div><h2 class="stem">${stemHTML(q.q)}</h2>${details}${q.o.length?detailed(q,x,true):''}
 ${q.o.length&&q.h?`<p class="spaced pre"><b>记忆点　</b>${esc(q.h)}</p>`:''}${rec(q).note?`<div class="spaced pre shade"><b>我的笔记</b><p>${esc(rec(q).note)}</p></div>`:''}</div>`);
}
function studyExtras(a){
 if(a.startsWith('sync'))return syncActions(a);
 if(a.startsWith('recoverNote')){
  let row=noteList(rec(cur())).slice(1).filter(v=>v.value)[Number(a.slice(11))];
  if(row){$('#note').value=row.value;$('#note').focus()}return true
 }
 if(a==='note'){editNote();return true}
 if(a.startsWith('readQ')){quickRead(list[Number(a.slice(5))]);return true}
 if(a==='notesOnly'){
  let b=$('[data-a="notesOnly"]');b.classList.toggle('selected');b.setAttribute('aria-pressed',String(b.classList.contains('selected')));drawList();return true
 }
 if(a==='fromWrong'){
  let wrong=bank.qs.filter(q=>rec(q).wrong);if(wrong.length)start(wrong,4,true,'错题巩固');else go(1);return true
 }
 if(a==='continueHome'){let x=item();if(!round.end&&completed(x)){let i=round.items.findIndex((v,i)=>i>round.pos&&!completed(v));if(i<0)i=round.items.findIndex(v=>!completed(v));if(i>=0){round.pos=i;changed();save()}}go(0);return true}
 return false
}
function uiFinish(){
 syncBadges();document.body.classList.toggle('still',!!db.still);
 let screen=page+':'+(page===0&&round?rid(round)+'-'+round.pos+'-'+!!round.end+'-'+!!round.review:'');
 if(main.dataset.screen!==screen){
  main.classList.remove('arrive');void main.offsetWidth;main.dataset.screen=screen;main.classList.add('arrive');
 }else main.classList.remove('arrive');
}

