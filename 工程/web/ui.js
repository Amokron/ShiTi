
Object.assign(paths,{
 home:'M3 10 12 3l9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1z',
 goal:'M21 12a9 9 0 1 1-9-9M17 12a5 5 0 1 1-5-5m0 5 9-10m-4 1v4h4',
 sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
 shuffle:'M3 6h3c5 0 6 12 11 12h4m-3-3 3 3-3 3M3 18h3q2 0 4-3m4-6q2-3 4-3h3m-3-3 3 3-3 3',
 moon:'M21 14a9 9 0 1 1-11-11c-2 7 4 13 11 11z',
 arrow:'M4 12h16m-6-6 6 6-6 6',
 bolt:'M14 2 4 14h7l-1 8 10-13h-7z',
 history:'M3 11a9 9 0 1 1 2 7M3 5v6h6m3-4v5l3 2'
});
let clockStart=0;
function activeMs(){return (+round?.ms||0)+(clockStart?Math.max(0,time()-clockStart):0)}
function pauseClock(){if(clockStart){round.ms=activeMs();clockStart=0;save()}}
function playClock(){if(!clockStart&&!document.hidden&&!page&&round&&!round.end)clockStart=time()}
document.addEventListener('visibilitychange',()=>{if(document.hidden)pauseClock();else{playClock();if(page===4)render()}});
window.addEventListener('pagehide',pauseClock);
const dayKey=(d=new Date())=>[d.getFullYear(),pad(d.getMonth()+1),pad(d.getDate())].join('-');
function track(ok){
 bank.days??={};
 let r=bank.days[dayKey()]??={n:0,correct:0};counted(r,ok);r.n++;if(ok)r.correct++
}
function backupBefore(old){
 try{localStorage.setItem('shiti.previous',JSON.stringify(old))}catch{try{localStorage.removeItem('shiti.previous')}catch{}}
}
function previous(){try{return localStorage.getItem('shiti.previous')}catch{return null}}
function render(){
 let playing=page===0&&round&&(!round.end||round.review);
 document.body.classList.toggle('playing',!!playing);
 document.body.classList.toggle('large',!!db.large);
 document.body.classList.toggle('night',!!db.dark);
 const nav=[4,0,1,2,3].map(i=>btn('nav'+i,icon(['book','error','star','stack','home'][i],19)+['练习室','错题本','收藏夹','题库','首页'][i],i===page?'on':'')).join('');
 topbar.innerHTML=btn('nav4',logo+'拾题','brand')+`<nav>${nav}</nav>`+btn('subjects',icon('stack')+`<span>${esc(courseLabel())}</span>`+icon('down',15),'course',false,'title="'+esc(bank?.name||'添加科目')+'"')+btn('syncOpen',icon('devices',19)+'<span>设备同步</span><i></i>','syncLink',false,'aria-label="设备同步"')+btn('prefs',icon('set',20),'icon preferences',false,'aria-label="设置"')+
 (playing?`<div class="minihead wide row">${btn('nav4',icon('prev',21),'icon',false,'aria-label="返回首页"')}<div class="grow cut"><b>${esc(round.scope)}</b><small> · ${round.pos+1}/${round.items.length}</small></div>${round.mode===3?'<small class="mtimer">'+elapsed()+'</small>':''}${btn('sheet',icon('grid',18)+'答题卡','thin soft')}</div>`:'');
 if(!bank)emptyPage();else if(page===4)homePage();else if(!page){if(round.end&&!round.review)report();else practice()}else library();
 if(page===4)main.insertAdjacentHTML("afterbegin",subjectOffer());
 playClock();uiFinish();
}
function pct(n,t){return Math.min(100,Math.round(100*n/(t||1)))}
function emptyPage(){
 const title=['还没有练习题','还没有错题','还没有收藏','添加第一道题','建立你的题库'][page];
 const description=['添加题目后就能开始练习。','答错的题目会自动收录到这里。','练习时点击星标，稍后在这里复习。','用表格批量导入，或逐题录入。','从表格导入，或手动录入。'][page];
 main.innerHTML=`<div class="homeGrid firstRun">
 <section class="box hero">${$('#scene').innerHTML}<div class="heroText"><div class="eyebrow">${icon('book',17)}拾题</div>
 <h1>${title}</h1><p>${description}</p>
 <div class="row">${btn('import',icon('up')+'导入题目','primary')}${btn('newq','手动录题','glass')}</div></div></section>
 <section class="box units"><h3>已有题库？</h3>
 <p class="mut">用拾题的 JSON 备份恢复科目和学习记录。</p>
 ${btn('restore',icon('history')+'恢复备份','btn spaced')}</section>
 <section class="box units instructions"><h3>用表格导入题目</h3>
 <p class="mut">保留模板表头，每行填一道题。选择题用字母作答，简答题留空选项。点击「导入题目」，选择 CSV 文件或粘贴表格，预览后确认。</p>
 ${btn('template',icon('save')+'下载 CSV 模板','soft spaced')}</section>
 </div>`
}
function homePage(){
 let qs=bank.qs,t=qs.length,done=qs.filter(q=>rec(q).n).length,wrong=qs.filter(q=>rec(q).wrong).length,ready=qs.filter(due).length,short=pool('',3).length;
 let today=bank.days?.[dayKey()]||{n:0,correct:0},goal=bank.goal||20;
 let d=new Date(),dates=Array.from({length:7},(_,i)=>new Date(d.getFullYear(),d.getMonth(),d.getDate()+i-6)),week=dates.map(d=>bank.days?.[dayKey(d)]?.n||0),max=Math.max(...week,5);
 let size=round.items.length,prog=round.items.filter(x=>completed(x)||round.mode===3&&x.sel).length,started=round.pos||round.items.some(x=>x.sel||x.show||x.text||completed(x));
 let choices=[['smart','clock','智能复习',ready?ready+' 题到期':'复习与新题'],['rand','shuffle','随机练习','抽题打乱选项'],['essay','cards','简答背诵',short+' 道简答题'],['mock','note','模拟测试','交卷后评分']];
 let blocks=groups().map((g,i)=>{
  let sub=pool(g,0),k=sub.filter(q=>rec(q).n).length,w=sub.filter(q=>rec(q).wrong).length;
  return btn('unit'+i,`<span class="unitid">${sub.every(q=>!q.o.length)?icon('cards',22):pad(i+1)}</span><span class="grow"><span class="spread"><b class="cut">${esc(g)}</b><small>${k} / ${sub.length}</small></span><span class="barline"><i style="width:${pct(k,sub.length)}%"></i></span></span>${icon('next',15)}`,'unit wide')
 }).join('');
 main.innerHTML=`<div class="spread homeTitle"><h1 class="cut">${esc(bank.name)}</h1><span class="mut">${d.getMonth()+1} 月 ${d.getDate()} 日　星期${'日一二三四五六'[d.getDay()]}</span></div>
 <div class="homeGrid">
 <section class="box hero">${$('#scene').innerHTML}<div class="heroText"><div class="eyebrow">${icon('book',17)}${round.end?'最近完成':started?'上次练到':'开始学习'}<i></i>${modes[round.mode]}</div><h2 class="cut">${esc(round.scope)}</h2>
 <p>已答 ${prog} / ${size} 题${!round.end&&started?'　·　第 '+(round.pos+1)+' 题':''}</p>
 <div class="row">${btn('continueHome',(round.end?'查看成绩':started?'继续练习':'开始练习')+icon('arrow'),'primary')}${btn('setup','选择模式','glass')}</div></div></section>
 <section class="box daily"><div class="spread"><h3>今日目标</h3>${btn('prefs','调整 '+icon('next',13),'thin mut')}</div>
 <div class="goalrow"><div class="ring" style="--p:${pct(today.n,goal)}%"><div><strong>${today.n}</strong><small>/ ${goal} 题</small></div></div>
 <div class="grow"><b>${today.n>=goal?'今日目标已完成':'还差 '+(goal-today.n)+' 题'}</b><p class="mut">今日正确率　${today.n?pct(today.correct,today.n)+'%':'—'}</p></div></div></section>
 <div class="quick">${choices.map(([a,k,v,tip],i)=>btn(a,`<span class="pic">${icon(k,23)}</span><span><b>${v}</b><small>${tip}</small></span>`,'q'+i,i===2?!short:i===3?!qs.some(q=>q.o.length):false)).join('')}</div>
 <section class="box units"><div class="spread"><h3>分组练习</h3>${btn('nav3',`已练 ${done} / ${t} 题 `+icon('next',14),'mut thin')}</div><div class="unitlist">${blocks}</div></section>
 <section class="box week"><div class="spread"><h3>近 7 天</h3><small>共 ${week.reduce((a,b)=>a+b,0)} 题</small></div>
 ${week.some(Boolean)?'':'<p class="noDays">完成第一题后，这里会显示每日练习量。</p>'}<div class="chart">${week.map((n,i)=>`<div><small>${n||''}</small><i style="height:${Math.max(4,Math.round(n/max*53))}px"></i><span>${i===6?'今':'日一二三四五六'[dates[i].getDay()]}</span></div>`).join('')}</div><div class="line"></div>
 <div class="spread">${btn('fromWrong',icon('error')+'错题巩固 '+wrong,'thin red')}${btn('history',icon('history')+'近期练习','thin blue')}</div></section>
 </div>`
}
function openUnit(i){
 let name=groups()[i],qs=pool(name,0),newQs=qs.filter(q=>!rec(q).n),wrong=qs.filter(q=>rec(q).wrong);
 let curr=!round.end&&round.scope===name&&round.items.length===qs.length;
 popup(name,`<div class="stats shade">${stat(qs.length,'总题数')+stat(newQs.length,'未练')+stat(wrong.length,'待巩固','red')}</div>
 ${curr?btn('nav0','接着练 · 第 '+(round.pos+1)+' 题','primary wide spaced'):''}
 ${btn('group'+i,'从头顺序练习','wide spaced '+(curr?'btn':'primary'))}
 <div class="two spaced">${btn('untouched'+i,'只练新题','soft',!newQs.length)}${btn('weak'+i,'只练错题','soft',!wrong.length)}</div>
 ${btn('mixunit'+i,icon('shuffle')+'打乱题目与选项','wide btn spaced')}`)
}
function settings(){
 popup('学习设置',`<div id="applySettings"></div>${bank?`<label class="field">每日目标（本科目）<select id="goal">${[5,10,15,20,30,50,80,100,150,200].map(n=>opt(n,n+' 题',n===(bank.goal||20))).join('')}</select></label>` : ''}
 <div class="line"></div>${[['instant','单选即判','点击选项立即判分，模拟测试除外'],['large','大字模式','放大题目、选项与答案'],['dark','深色模式','使用深蓝灰背景'],['expand','展开逐项辨析','答对时也展开每个选项的解析'],['still','减少动态效果','关闭切题、插画与反馈动效']].map(([k,s,t])=>`<label class="spread option"><div><b>${s}</b><p class="mut small">${t}</p></div><input type="checkbox" id="${k}" ${db[k]?'checked':''}></label>`).join('')}
 <div class="line"></div><div class="spread">${btn('backup',icon('save')+'导出备份','btn')}${btn('restore',icon('up')+'迁移或恢复','btn')}</div>
 ${previous()?btn('undoBackup','查看恢复前的本机备份','wide blue thin spaced'):''}
 ${btn('applyPrefs','保存设置','wide primary spaced')}`)
}
function newQuestion(){
 popup('手动录题',`${bank?`<p class="mut">添加到「${esc(bank.name)}」</p>`:'<label class="field">科目名称<input id="firstSubject" maxlength="50" placeholder="输入科目名称"></label>'}
 <label class="field">分组<input id="where" list="groupNames" value="手录题目" maxlength="50"></label><datalist id="groupNames">${(bank?groups():[]).map(g=>opt(g,g,false)).join('')}</datalist>
 <textarea id="stemInput" rows="2" placeholder="输入题干" maxlength="3000"></textarea>
 <label class="field">题型<select id="qtype"><option>选择题</option><option>简答题</option></select></label>
 <div id="optArea"><textarea id="optsInput" rows="4" placeholder="每行一个选项，从 A 开始，不用写字母"></textarea></div>
 <textarea id="answerInput" rows="2" class="spaced" placeholder="单选填 A，多选填 AC"></textarea>
 <textarea id="hintInput" rows="2" class="spaced" placeholder="记忆点（选填）"></textarea>
 ${btn('addOne','保存题目','wide primary spaced')}`);
 $('#qtype').onchange=()=>{let essay=$('#qtype').selectedIndex===1;$('#optArea').hidden=essay;$('#answerInput').placeholder=essay?'每行一个答案要点':'单选填 A，多选填 AC'}
}
function addOne(){
 let g=$('#where').value.trim()||'未分组',q=$('#stemInput').value.trim(),o=$('#qtype').selectedIndex?[]:$('#optsInput').value.split('\n').map(s=>s.trim()).filter(Boolean),a=$('#answerInput').value.trim(),h=$('#hintInput').value.trim();
 if(!$('#qtype').selectedIndex&&(o.length<2||o.length>8))throw Error('请填写 2 到 8 个选项，每行一个');
 let fields=[g,q,...Array.from({length:8},(_,i)=>o[i]||''),a,h];
 let row=parseCSV('分组,题干,A,B,C,D,E,F,G,H,答案,记忆点\n'+fields.map(v=>'"'+v.replace(/"/g,'""')+'"').join(','))[0];
 if(!bank){
  const name=$('#firstSubject').value.trim();
  if(!name)throw Error('请填写科目名称');
  row.id='u1';row.n=1;
  db.banks.push(fresh(name,[row]));
  if(!save()){db.banks.pop();throw Error('保存失败，请检查存储空间')}
  bind();go(3);toast('已添加到 '+g);return
 }
 if(bank.qs.some(t=>t.q===q&&t.g===g&&JSON.stringify(t.o)===JSON.stringify(o)))throw Error('本组已经有这道题了');
 row.id='u'+(bank.qs.length+1);row.n=1+pool(g,0).reduce((v,t)=>Math.max(v,t.n),0);
 bank.qs.push(row);if(!save()){bank.qs.pop();throw Error('保存失败，请检查存储空间')}
 byId.set(row.id,row);go(3);group=g;library();toast('已添加到 '+g)
}


function custom(a){
 let i=Number(a.match(/\d+$/)?.[0]||0);
 if(a==='prefs')settings();
 else if(a==='applyPrefs'){
  if(bank){if(bank.goal!==Number($('#goal').value))bank.goalRev=stamp();bank.goal=Number($('#goal').value)}
  for(let k of ['large','instant','dark','expand','still'])db[k]=$('#'+k).checked;
  save();modal.close();render();toast('设置已保存')
 }
 else if(a==='rand'){setup(1);$('#mix').checked=true;$('#qty').value='10';estimate()}
 else if(a==='mock')setup(3);
 else if(a==='newq')newQuestion();
 else if(a==='addOne')addOne();
 else if(a==='history'){
  popup('近期练习',`<p class="mut">按最近切换顺序保留 6 轮未完成的练习。</p>${!round.end?btn('nav0','当前 · '+esc(round.scope)+' · 第 '+(round.pos+1)+' 题','wide soft spaced'):''}`+bank.past.map((r,i)=>btn('resume'+i,esc(r.scope)+' · '+modes[r.mode]+' · 第 '+(r.pos+1)+' 题','wide btn spaced')).join('')+(!bank.past.length?'<p class="empty">暂时没有其他未完成练习</p>':''))
 }
 else if(a==='sheet'){
  popup('答题卡',$('aside .stats').outerHTML+$('.gridbox .ids').outerHTML+$('.gridbox [data-a="finish"]').outerHTML);
  let el=$('#modal .idx.current');if(el)el.scrollIntoView({block:'nearest'})
 }
 else if(a==='undoBackup'){
  incoming=verify(JSON.parse(previous()));
  popup('恢复前的本机备份',`<p>这份快照有 ${incoming.banks.length} 个科目、${incoming.banks.reduce((s,b)=>s+b.qs.length,0)} 题。确认后将替换当前记录。</p>${btn('backup','先导出当前记录','wide btn spaced')}${btn('replace','确认恢复快照','wide primary spaced')}`)
 }
 else if(a.startsWith('unit'))openUnit(i);
 else if(a.startsWith('untouched')||a.startsWith('weak')||a.startsWith('mixunit')){
  let g=groups()[i],qs=pool(g,0),mix=a.startsWith('mixunit'),weak=a.startsWith('weak');
  start(mix?shuffle(qs):qs.filter(q=>weak?rec(q).wrong:!rec(q).n),mix?1:weak?4:6,mix,g)
 }
 else return false;
 return true
}
window.handleAppBack=()=>{
 if(modal.open){modal.close();return true}
 if(page!==4){if(!page&&round?.review)finish();else go(4);return true}
 return false
};
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&!modal.open&&page!==4){e.preventDefault();window.handleAppBack()}
});
let finger;
document.addEventListener('touchstart',e=>{
 finger=null;
 if(!e.target.closest('.paper')||e.target.closest('textarea,input,.bottom,.tools')||e.touches.length!==1||modal.open)return;
 finger=e.touches[0]
},{passive:true});
document.addEventListener('touchend',e=>{
 if(!finger||modal.open||page||e.touches.length||window.getSelection()?.toString())return;
 let dx=e.changedTouches[0].clientX-finger.clientX,dy=e.changedTouches[0].clientY-finger.clientY;finger=null;
 if(Math.abs(dx)>85&&Math.abs(dy)<40&&Math.abs(dy)*3<Math.abs(dx))jump(round.pos+(dx<0?1:-1))
},{passive:true});
document.addEventListener('touchcancel',()=>finger=null);
if(!Array.prototype.at)Array.prototype.at=function(i){return this[i<0?this.length+i:i]};
if(!String.prototype.at)String.prototype.at=function(i){return this[i<0?this.length+i:i]};
if(!modal.showModal){
 modal.showModal=()=>{modal.open=true;modal.setAttribute('open','');document.body.classList.add('modalOpen')};
 modal.close=()=>{modal.open=false;modal.removeAttribute('open');document.body.classList.remove('modalOpen')}
}



function stemHTML(q){
 return esc(q).replace(/([（(] *[）)][。，、,？?]?)/g,'<span class="whole">$1</span>')
}

