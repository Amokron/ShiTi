
'use strict';
const $=s=>document.querySelector(s),main=$('#main'),modal=$('#modal'),topbar=$('#top');
const seed=JSON.parse($('#seed').textContent),key='shiti.offline.v1',letters='ABCDEFGH',modes=['顺序练习','随机练习','智能复习','模拟测试','错题重练','收藏练习','专项练习','简答背诵','单题练习'];
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const paths={
 book:'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
 grid:'M3 3h7v7H3zM14 3h7v7h-7zM3 14h7v7H3zM14 14h7v7h-7z',
 error:'M5 3h13a2 2 0 0 1 2 2v16H6a3 3 0 0 1-3-3V5a2 2 0 0 1 2-2zm-2 15q0-3 3-3h14M9 7l5 5m0-5-5 5',
 star:'m12 2 3.1 6.5 7 1-5.1 5 1.2 7-6.2-3.3-6.2 3.3 1.2-7-5.1-5 7-1z',
 stack:'m12 2 10 5-10 5L2 7zM2 12l10 5 10-5M2 17l10 5 10-5',
 note:'M19 13v6a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V7a2 2 0 0 1 2-2h7m-2 7 9-10 3 3-9 10-4 1z',
 set:'M3 6h5m4 0h9M3 17h10m4 0h4M8 3v6m8 5v6',
 down:'m6 9 6 6 6-6',next:'m9 5 7 7-7 7',prev:'m15 5-7 7 7 7',
 check:'m4 12 5 5L20 6',close:'M6 6l12 12M6 18 18 6',plus:'M5 12h14M12 5v14',
 up:'M12 16V3m-5 5 5-5 5 5M3 15v6h18v-6',save:'M12 3v13m-5-5 5 5 5-5M3 15v6h18v-6',
 cards:'M2 8h16v13H2zM6 4h16v13M6 13h8M6 17h4',
 clock:'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M12 6v6l4 2',refresh:'M20 10a8 8 0 1 0 0 5M20 4v6h-6'
};
const icon=(k,w=18,fill=false)=>`<svg aria-hidden="true" width="${w}" height="${w}" viewBox="0 0 24 24" fill="${fill?'currentColor':'none'}" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
const logo=`<svg width="39" height="39" viewBox="0 0 40 40"><rect x="1" y="1" width="38" height="38" rx="12" fill="#315de6"/><path fill="#adcaff" d="M8 11l11 4v16L8 27z"/><path fill="#fff" d="M20 15l12-5v16l-12 5z"/><path fill="none" stroke="#315de6" stroke-width="2.3" stroke-linecap="round" stroke-linejoin="round" d="M15 21l4 4 9-9"/><circle cx="13" cy="9" r="3" fill="#ffcd69"/></svg>`;
const btn=(act,html,cl='',disabled=false,attrs='')=>`<button type="button" data-a="${act}" class="${cl}" ${disabled?'disabled':''} ${attrs}>${html}</button>`;
const opt=(x,t,sel)=>`<option value="${esc(x)}" ${sel?'selected':''}>${esc(t)}</option>`;
const types=['全部题型','单选题','多选题','简答题'],kind=q=>!q.o.length?3:q.a.length===1?1:2;
const tag=q=>`<span class="tag ${['','','multi','essay'][kind(q)]}">${types[kind(q)]}</span>`;
const pad=n=>String(n).padStart(2,'0'),time=()=>Date.now(),day=86400000;
function shuffle(x){let a=x.slice();for(let i=a.length-1;i>0;i--){let j=Math.floor(Math.random()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a}
const fresh=(name,qs)=>({name,qs,records:{},active:null,past:[],runs:0});
// Each bundled subject contributes questions only. Existing progress takes precedence.
const bundledQuestions=seed.flatMap(b=>b.qs);
function init(){
 return {v:1,current:0,large:false,banks:seed.map(b=>fresh(b.name,JSON.parse(JSON.stringify(b.qs))))};
}
let db=init(),revision='',blocked=false;
try{revision=localStorage.getItem(key)||'';if(revision)db=JSON.parse(revision)}catch{blocked=true;$('#warning').hidden=false}
function save(){
 if(blocked)return false;
 try{
  if((localStorage.getItem(key)||'')!==revision){$('#warning').hidden=false;$('#warning').textContent='其他窗口已更新进度。请导出本页备份，刷新后再继续。';blocked=true;return false}
  let next=JSON.stringify(db);localStorage.setItem(key,next);revision=next;$('#warning').hidden=true;syncAfterSave();return true
 }catch{$('#warning').hidden=false;return false}
}
let bank,byId,round,page=0,filter='',group='',type=0,list=[],toaster;
const rec=q=>bank.records[q.id]||{},touch=q=>bank.records[q.id]??={},cur=()=>byId.get(round.items[round.pos].id),item=()=>round.items[round.pos];
const groups=()=>[...new Set(bank.qs.map(q=>q.g))];
const completed=x=>typeof x.ok==='boolean';
function bind(home=false){
 for(let b of db.banks)for(let r of [b.active,...b.past])if(r&&!r.sid)r.sid=rid(r);
 bank=db.banks[db.current];byId=new Map((bank?.qs||[]).map(q=>[q.id,q]));round=bank?.active||null;
 if(!bank)return go(4);
 if(!round)start(bank.qs.filter(q=>q.g===bank.qs[0].g),0,false,bank.qs[0].g);
 else go(0);
 if(home)go(4)
}
function start(qs,mode=0,mix=false,scope='全部题目',keep=true){
 if(!qs.length)return toast('当前范围没有可练习的题目');
 pauseClock();
 if(keep&&round&&!round.end&&round.items.some(x=>completed(x)||x.text||x.sel||x.show))bank.past.unshift(round);
 bank.past=bank.past.slice(0,6);
 let first=!round;round=bank.active={sid:first?'initial:'+scope:randomKey(),mode,mix,scope,pos:0,at:time(),items:qs.map(q=>{
  let o=[...letters.slice(0,q.o.length)];
  return {id:q.id,order:(mix?shuffle(o):o).join(''),sel:''}
 })};
 if(!first)changed();save();go(0)
}
function go(p){pauseClock();page=p;filter='';group='';type=0;modal.close();render();window.scrollTo(0,0)}
function toast(s){let el=$('#toast');(modal.open?modal:document.body).append(el);el.textContent=s;el.className='show';clearTimeout(toaster);toaster=setTimeout(()=>el.className='',3000)}
function popup(title,html){
 if(modal.contains($('#toast')))document.body.append($('#toast'));modal.innerHTML=`<div class="spread"><h2>${esc(title)}</h2>${btn('close',icon('close',21),'icon',false,'aria-label="关闭"')}</div>${html}<div class="error spaced" id="err" role="alert"></div>`;
 if(!modal.open)modal.showModal();modal.scrollTop=0;
}
function lettersFor(x,origin){return [...x.order].map((c,i)=>origin.includes(c)?letters[i]:'').join('')}
function correct(q,x){return lettersFor(x,q.a)}
function explain(q,x){
 if(!q.o.length){
  let lines=q.a.split('\n').map((s,i)=>{
   let k=q.c?.[i],v=esc(s);return `<li>${k?v.replace(esc(k),()=>'<mark>'+esc(k)+'</mark>'):v}</li>`
  }).join('');
  return `<div class="result"><div class="spread"><b>参考答案 · ${q.a.split('\n').length} 个要点</b><small>${completed(x)?(x.ok?'自评已记住':'需再复习'):'对照后自评'}</small></div><ol class="lines">${lines}</ol>${q.h?`<p>${esc(q.h)}</p>`:''}</div>${detailed(q,x)}`
 }
 let a=correct(q,x);
 return `<div class="result gradeCard ${x.ok?'isRight':'isWrong'}"><div class="wraprow"><b class="${x.ok?'green':'red'}">${!completed(x)?'未提交':x.ok?'回答正确':!x.sel?'未作答':'回答错误'}</b><span>正确答案 <b class="green">${a}</b></span>${x.ok?'':`<span>你的选择 <b class="red">${x.sel||'—'}</b></span>`}${round.mix?`<small>原序答案 ${q.a}</small>`:''}</div>
 ${q.h?'<p class="spaced pre"><b class="blue">记忆点　</b>'+esc(q.h)+'</p>':''}</div>${detailed(q,x)}`
}
function choices(q,x){
 let done=completed(x)||!!round.end,a=correct(q,x);
 return `<div class="answers">${[...x.order].map((c,i)=>{
  let letter=letters[i],picked=x.sel.includes(letter),yes=done&&a.includes(letter),no=done&&picked&&!yes;
  return btn('pick'+letter,`<span class="key ${kind(q)===2?'square':''}">${letter}</span><span class="grow">${esc(q.o[letters.indexOf(c)])}</span>${yes&&!picked&&kind(q)===2?'<small class="green" style="white-space:nowrap">漏选</small>':yes||no?icon(yes?'check':'close',21):''}`,'answer '+(done?'done ':'')+(yes?'good':no?'bad':picked?'picked':''),done,`aria-pressed="${picked}"`)
 }).join('')}</div>${done?explain(q,x):''}`
}
function cloze(q,x){
 return '<div class="result"><b>回忆横线处的词语</b><p class="small mut">点击横线单独查看，再点一次可遮住。</p><ol class="lines">'+q.a.split('\n').map((s,i)=>{
  let k=q.c[i],open=x.opened?.includes(i);
  let reveal=btn('blank'+i,open?esc(k):'　'+(i+1)+'　','blank',false,'aria-label="切换第 '+(i+1)+' 个提示"');
  return '<li>'+esc(s).replace(esc(k),()=>reveal)+'</li>'
 }).join('')+'</ol></div>'
}
function essay(q,x){
 return `<textarea id="draft" rows="4" maxlength="10000" placeholder="试着写出要点，也可以先在心里背一遍…" ${x.show||round.end?'readonly':''}>${esc(x.text)}</textarea>
 ${x.show||round.end?explain(q,x):`<div class="spread spaced"><small>${q.a.split('\n').length} 个答题要点</small>${q.c?.length?'<div class="row">'+btn('cloze',x.cloze?'收起挖空':'挖空背诵','thin soft')+btn('cue',x.cue?'收起提示':'关键词提示','thin soft')+'</div>':''}</div>${x.cloze?cloze(q,x):x.cue?`<div class="wraprow spaced">${q.c.map(c=>`<span class="tag essay">${esc(c)}</span>`).join('')}</div>`:''}`}`
}
function practice(){
 let q=cur(),x=item(),r=rec(q),items=round.items,len=items.length,exam=round.mode===3&&!round.end,done=completed(x),last=round.pos===len-1;
 let count=items.filter(v=>exam?v.sel:completed(v)).length,yes=items.filter(v=>v.ok).length,no=count-yes,all=count===len;
 let next=btn('next',(last?(all||round.end?(round.end?'查看结果':'结束练习'):'定位未答'):'下一题')+icon('next',16),'primary');
 let action=exam?(last?btn('finish','交卷评分','primary'):next):done||round.end?next:!q.o.length?(x.show?btn('again','没记住','bad')+btn('hard','有点模糊','soft')+btn('got','记住了','primary'):btn('reveal','查看答案','primary')):btn('submit','提交答案','primary',!x.sel);
 let title=modes[round.mode],scope=round.scope;
 main.innerHTML=`<div class="spread bar practicebar"><div class="row"><h1>${round.review?'本轮回顾':title}</h1>${btn('scope',`<span class="cut">${esc(scope)}</span>`+icon('down',15),'btn section')}${round.mix?'<span class="small mut hidePhone">选项乱序</span>':''}</div>
 <div class="row">${btn('essay',icon('cards')+'简答背诵','blue thin hidePhone',!bank.qs.some(t=>!t.o.length))}${btn('setup',icon('set')+'切换练习','btn thin')}</div></div>
 <div class="mProgress"><div><i style="width:${count/len*100}%"></i></div><small>${count} / ${len} 已答</small></div>
 <div class="layout"><div><section class="box paper">
 <div class="spread"><div class="row">${tag(q)}<span class="mut">${esc(q.g)} · 第 ${q.n} 题</span></div><div class="row tools">${btn('note',icon('note')+`<span class="hidePhone">${r.note?'已记笔记':'笔记'}</span>`,(r.note?'blue ':'')+'thin',false,'aria-label="笔记"')}${btn('star',icon('star',19,!!r.star)+`<span class="hidePhone">${r.star?'已收藏':'收藏'}</span>`,(r.star?'gold ':'')+'thin',false,'aria-label="收藏"')}</div></div>
 <h2 class="stem">${stemHTML(q.q)}</h2>${q.o.length?choices(q,x):essay(q,x)}
 ${r.note&&!exam?`<details class="spaced"><summary>我的笔记</summary><p class="pre">${esc(r.note)}</p></details>`:''}
 ${done&&!round.review?`<div class="mut small spaced">${x.ok?'已答对':'待巩固'} · ${dueLabel(r.due)}复习</div>`:''}
 <div class="bottom"><div class="spread">${btn('prev',icon('prev',16)+'上一题','btn',!round.pos)}
 ${!done&&!exam&&!x.show&&!round.end&&len>1?btn('skip','跳过','mut thin'):''}${action}</div></div>
 </section><div class="keyboard row">${q.o.length?`<span><kbd>A</kbd>– <kbd>${letters[q.o.length-1]}</kbd>选择</span>`:''}<span><kbd>←</kbd><kbd>→</kbd>切题</span><span><kbd>Enter</kbd>${exam?(last?'交卷评分':'下一题'):done||round.end?'继续':q.o.length?'提交答案':x.show?'记住了':'查看答案'}</span><span><kbd>S</kbd>收藏</span></div></div>
 <aside><section class="box"><div class="sky">${$('#scene').innerHTML}<b>本轮进度</b><div class="num"><strong>${pad(count)}</strong><span>/ ${len}</span></div></div>
 <div class="stats">${exam?stat(count,'已选','blue')+stat(len-count,'未答')+stat('<span id="timer">'+elapsed()+'</span>','用时'):stat(yes,'答对','green')+stat(no,'答错','red')+stat(len-count,'未答')}</div></section>
 <section class="box gridbox"><div class="spread"><h3>答题卡</h3><small>第 ${round.pos+1} / ${len} 题</small></div>
 <div class="ids">${items.map((v,i)=>btn('jump'+i,pad(i+1)+(rec(byId.get(v.id)).star?'<i></i>':''),`idx ${round.pos===i?'current ':''}${completed(v)?v.ok?'good':'bad':v.sel?'soft blue':''}`)).join('')}</div>
 ${btn('finish',round.end?'返回成绩单':exam?'交卷评分':'结束练习','wide '+(exam?'primary':'soft'))}</section></aside></div>`;
 let box=$('.ids'),el=$('.current');box.scrollTop=el.getBoundingClientRect().top-box.getBoundingClientRect().top-box.clientHeight/2+20;
}
function stat(v,t,c=''){return `<div><b class="num ${c}">${v}</b><small>${t}</small></div>`}
function elapsed(){let s=Math.floor(activeMs()/1000);return Math.floor(s/60)+':'+pad(s%60)}
setInterval(()=>{for(let el of document.querySelectorAll('#timer,.mtimer'))el.textContent=elapsed();if(clockStart&&time()-clockStart>=15000){pauseClock();playClock()}},1000);
function dueLabel(d){return !d||d<=time()?'现在':d-time()<86400000*.1?'约 '+Math.ceil((d-time())/60000)+' 分钟后':Math.ceil((d-time())/day)+' 天后'}


function grade(x,ok,hard=false){
 if(completed(x))return;
 let q=byId.get(x.id),r=touch(q);
 changed(x);r.answerRev=x.rev;counted(r,ok);track(ok);x.ok=ok;r.n=(r.n||0)+1;r.right=(r.right||0)+Number(ok);r.streak=ok?(r.streak||0)+1:0;
 r.wrong=!ok;r.last=time();r.due=time()+(ok?[1,3,7,14,30][Math.min(4,r.streak-1)]*day:hard?3600000:600000)
}
function jump(n){modal.close();if(n<0||n>=round.items.length)return;round.pos=n;if(!round.end)changed();save();render();window.scrollTo(0,0)}
function next(){
 if(round.pos+1<round.items.length)return jump(round.pos+1);
 if(round.end)return finish();
 let i=round.items.findIndex(x=>round.mode===3?!x.sel:!completed(x));if(i===round.pos){let other=round.items.findIndex((x,j)=>j!==i&&!completed(x));if(other>=0)return jump(other);return toast('只剩这一题，作答后即可结束练习')}if(i>=0)return jump(i);finish()
}
function finish(){
 let exam=round.mode===3,pending=round.items.filter(x=>exam?!x.sel:!completed(x)).length;
 if(round.end){round.review=false;save();return go(0)}
 if(exam||pending)return popup(exam?'确认交卷？':'结束本轮练习？',`<p>${pending?'还有 '+pending+' 题未作答。':''}${exam?'交卷后统一评分，未答题计为错误。':'仅统计已提交和已自评的题目。'}</p><div class="spread spaced">${btn('close','继续作答','btn')}${btn('end',exam?'交卷评分':'结束练习','primary')}</div>`);
 end()
}
function end(){
 if(round.end)return;
 if(round.mode===3)round.items.forEach(x=>grade(x,x.sel===correct(byId.get(x.id),x)));
 pauseClock();round.end=time();changed();bank.runs++;save();go(0)
}
function report(){
 let done=round.items.filter(completed),wrong=done.filter(x=>!x.ok),right=done.length-wrong.length,total=round.items.length;
 let percent=done.length?Math.round(right/done.length*100)+'%':'—';
 main.innerHTML=`<section class="box pad report"><div class="spread"><h1>本轮成绩单</h1><span class="mut">${esc(round.scope)} · ${modes[round.mode]}</span></div>
 <div class="stats shade">${stat(percent,'正确率','blue')+stat(right,'答对','green')+stat(wrong.length,'答错','red')+stat(total-done.length,'未答')}</div>
 <p class="mut">${round.mode===3?`模拟得分 ${percent}，用时 ${elapsed()}`:`按 ${done.length} 道已答题统计，简答题采用自评。`}</p>
 <div class="wraprow spaced">${wrong.length?btn('redo',`重练错题 · ${wrong.length}`,'primary'):''}${btn('repeat',icon('refresh')+'再练一次','btn')}${btn('setup','切换练习','soft')}</div><div class="line"></div>
 <h3>逐题回顾</h3>${round.items.map((x,i)=>`<div class="listitem"><b class="${x.ok?'green':completed(x)?'red':'mut'}">${x.ok?'正确':completed(x)?'错误':'未答'}</b><div class="grow">${esc(byId.get(x.id).q)}</div>${btn('look'+i,'查看','thin blue')}</div>`).join('')}</section>`
}
const due=q=>rec(q).due&&rec(q).due<=time(),pool=(g,t)=>bank.qs.filter(q=>(!g||q.g===g)&&(!t||kind(q)===t));
function smart(qs){
 let ready=qs.filter(due).sort((a,b)=>rec(a).due-rec(b).due),other=qs.filter(q=>!rec(q).due);
 return ready.concat(shuffle(other))
}
function groupOptions(g){return opt('','全部分组',!g)+groups().map(s=>opt(s,s,s===g)).join('')}
function typeOptions(t){return types.map((s,i)=>opt(i,s,t===i)).join('')}
function scopeMenu(){
 popup('选择分组',groups().map((s,i)=>{
  let qs=pool(s,0),n=qs.filter(q=>rec(q).n).length;
  return btn('group'+i,`<span class="grow" style="text-align:left">${esc(s)}</span><small>已练 ${n} / ${qs.length}</small>`+icon('next',15),'wide')
 }).join('')+'<div class="line"></div>'+btn('setup','全部分组与专项练习','wide soft'))
}
let selected=0;
function setup(mode=0){
 selected=mode;
 popup('切换练习',`<div class="modes">${['按题库顺序作答','随机抽题练手','到期题优先，再学新题','仅选择题，交卷后评分'].map((s,i)=>btn('mode'+i,`<b>${modes[i]}</b><small>${s}</small>`,'btn '+(mode===i?'active':''))).join('')}</div>
 <label class="field">练习范围<select id="grp">${groupOptions(mode===0&&groups().includes(round.scope)?round.scope:'')}</select></label>
 <div class="two"><label class="field">题型<select id="typ">${typeOptions(0)}</select></label><label class="field">题量<select id="qty"><option value="0">全部</option>${[5,10,20,30,50,100].map(n=>opt(n,n+' 题',false)).join('')}</select></label></div>
 <div class="wraprow spaced"><label class="row"><input id="mix" type="checkbox" ${round.mix?'checked':''}>打乱选项</label><label class="row"><input id="large" type="checkbox" ${db.large?'checked':''}>大字模式</label></div>
 <p id="estimate" class="mut spaced"></p>${btn('begin','开始练习','primary spaced wide')}
 ${bank.past.length?`<div class="line"></div><details><summary>继续未完成练习（最近 6 轮）</summary>${bank.past.map((r,i)=>btn('resume'+i,esc(r.scope)+' · '+modes[r.mode]+' · 第 '+(r.pos+1)+' 题','wide thin')).join('')}</details>`:''}
 <p class="small mut spaced">错题 10 分钟后复习，模糊题 1 小时后复习。连续答对后间隔 1、3、7、14、30 天。错题本可随时重练。</p>`);
 if(mode===2){$('#grp').value='';$('#qty').value='10'}if(mode===3)$('#qty').value='20';estimate()
}
function candidates(){
 let g=$('#grp').value,t=+$('#typ').value,qty=+$('#qty').value,qs=pool(g,t);
 if(selected===3)qs=qs.filter(q=>q.o.length);
 if(selected===2)qs=smart(qs);
 if(selected===1||selected===3)qs=shuffle(qs);
 return qs.slice(0,qty||qs.length)
}
function estimate(){
 let n=candidates().length;
 $('#estimate').textContent=(selected===2?`本科目到期 ${bank.qs.filter(due).length} 题。`:'')+(n?`本轮 ${n} 题，切换后保留未完成的练习。`:'此范围暂无可练题目，请调整题型或分组。');
 $('#modal [data-a="begin"]').disabled=!n;
}
// Offer missing subjects only on an explicit click. Preserve existing work and identically named subjects.
function missingSubjects(){
 return seed.filter(s=>!db.banks.some(b=>b.name===s.name))
}
function subjectOffer(){
 const missing=missingSubjects();
 if(!missing.length)return '';
 const names=missing.map(s=>esc(s.name)+' · '+s.qs.length+' 题').join('<br>');
 return '<div class="box subjectOffer"><div><b>随包科目</b><p class="mut">'+names+'</p></div>'+btn('addBundled','添加到我的题库','primary')+'</div>'
}
function courseLabel(){
 if(!bank)return '添加科目';
 const m=/^(.+?)（([^（）]{1,8})）$/.exec(bank.name);
 if(!m||bank.name.length<10||!seed.some(b=>b.name===bank.name))return bank.name;
 return db.banks.some(b=>b!==bank&&b.name.startsWith(m[1]+'（'))?m[2]:bank.name
}
function addBundled(){
 const missing=missingSubjects();
 if(!missing.length)return;
 if(blocked)throw Error('请检查本机存储后再试');
 pauseClock();
 const before=db;
 const additions=missing.map(s=>fresh(s.name,copyData(s.qs)));
 const next={...before,current:before.banks.length,banks:[...before.banks,...additions],focus:additions[0].name,focusRev:stamp()};
 db=verify(next);
 if(!save()){db=before;throw Error('保存失败，请先备份并检查本机存储空间')}
 bind(true);toast('已添加 '+additions.length+' 个科目，原有科目已保留')
}


function subjects(){
 popup('切换科目',db.banks.map((b,i)=>btn('subject'+i,`<span class="grow" style="text-align:left">${esc(b.name)}</span><small>${b.qs.length} 题</small>${i===db.current?icon('check'):''}`,'wide '+(i===db.current?'soft':''))).join('')+'<div class="line"></div>'+btn('import',icon('plus')+'添加科目或导入新题','wide primary'))
}
function library(){
 let total=bank.qs.reduce((a,q)=>a+(rec(q).n||0),0),right=bank.qs.reduce((a,q)=>a+(rec(q).right||0),0);
 main.innerHTML=`<div class="spread bar"><h1>${['','错题本','收藏夹','题库管理'][page]}</h1><div class="wraprow">${page===3?btn('backup',icon('save')+'备份','btn thin')+btn('restore','恢复','btn thin')+btn('newq',icon('note')+'录题','btn thin')+btn('import',icon('plus')+'导入题目','primary thin'):btn('smart',icon('clock')+'智能复习','btn blue')}</div></div>
 <section class="box pad">
 ${page===3?`<div class="spread"><h2>${esc(bank.name)}</h2>${btn('subjects','切换科目 '+icon('down',15),'soft thin')}</div><div class="stats spaced shade">${stat(bank.qs.length,'总题数')+stat(bank.qs.filter(q=>rec(q).n).length,'已练','blue')+stat(bank.qs.filter(due).length,'到期','red')+stat(total?Math.round(right/total*100)+'%':'—','练习正确率')}</div>
 <p class="mut small spaced">题库保存在本机。通过顶部的「设备同步」配对后，手机和电脑可自动合并学习记录。</p>
 <details class="spaced small"><summary>练习说明</summary><p class="mut spaced">在练习室点击分组名称即可切换分组。模拟测试按题数等权计分，只累计在答题页的时间。</p><p class="mut">简答题自评“记住了”计为答对，其余计入待巩固题目。切换练习时可继续最近 6 轮未完成的练习。</p></details>`:
 `<p class="mut">${page===1?'答错或自评未掌握的题目会收录到这里，答对后自动移出。':'点击星标添加或取消收藏，可集中练习标记的题目。'}</p>`}
 <div class="filters"><input id="search" class="grow" placeholder="搜索题干、选项、笔记" value="${esc(filter)}"><select aria-label="分组" id="groups">${groupOptions(group)}</select><select aria-label="题型" id="types">${typeOptions(type)}</select></div>
 <div class="spread spaced toolsList"><div class="row"><b id="matches"></b>${btn('notesOnly',icon('note',15)+'有笔记','thin noteFilter',false,'aria-pressed="false"')}</div><div class="row"><label class="row small"><input type="checkbox" id="randomList">乱序</label>${btn('batch','练习筛选结果','soft thin')}</div></div><div id="list"></div></section>`;
 drawList()
}
function drawList(){
 list=pool(group,type).filter(q=>(!$('.noteFilter.selected')||rec(q).note)&&(page===1?rec(q).wrong:page===2?rec(q).star:true)&&[q.q,...q.o,rec(q).note].join(' ').toLowerCase().includes(filter.trim().toLowerCase()));
 $('#matches').textContent=`共 ${list.length} 题`;$('[data-a="batch"]').disabled=!list.length;
 $('#list').innerHTML=list.map((q,i)=>{
  let r=rec(q);
  return `<div class="listitem"><div class="grow"><div class="wraprow">${tag(q)}<small>${esc(q.g)} · ${q.n}</small>${r.origin?'<small>学习通错题</small>':''}${r.n?`<small>答对 ${r.right}/${r.n} 次 · ${dueLabel(r.due)}复习</small>`:''}</div>
  <p>${esc(q.q)}</p>${r.note?`<small>${esc(r.note)}</small>`:''}</div><div class="actions">${btn('fav'+i,icon('star',19,r.star),'icon '+(r.star?'gold':'mut'),false,'aria-label="切换收藏"')}${btn('readQ'+i,'详解','thin blue')}${btn('one'+i,'练习','thin btn')}</div></div>`
 }).join('')||`<div class="empty">${filter||type||group?'没有匹配的题目':page===1?'暂无错题，继续保持。':'还没有收藏题目。'}</div>`
}


const template='分组,题干,A,B,C,D,E,F,G,H,答案,记忆点\n';
function download(name,data,type){
 if(window.AndroidBridge?.saveFile){window.AndroidBridge.saveFile(name,data,type.split(';')[0]);return}
 let a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data],{type}));a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
}
function importer(){
 popup('导入题目',`<label class="field">导入到<select id="target"><option value="-1">新建科目</option>${db.banks.map((b,i)=>opt(i,'追加到 '+b.name)).join('')}</select></label>
 <label class="field" id="nameBox">科目名称<input id="newName" maxlength="50" placeholder="输入科目名称"></label>
 <div class="spread"><b>CSV / Excel 复制粘贴</b>${btn('template',icon('save',16)+'下载模板','thin blue')}</div>
 <p class="mut small">保留表头，答案填 A 或 AC。简答题留空选项，答案可用 | 分条。支持 A 至 H 列。</p>
 <input type="file" id="file" class="wide spaced" accept=".csv,.tsv,.txt">
 <textarea class="spaced" id="paste" rows="5" placeholder="${esc(template)}"></textarea>
 <div id="preview" class="mut small spaced">本地解析，导入前请核对预览。</div>${btn('parse','预览题目','wide btn spaced')}${btn('commit','确认导入','wide primary spaced',true)}`)
}
function parseCSV(s){
 s=s.replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trimEnd();
 let sep=s.split('\n')[0].includes('\t')?'\t':',',rows=[],row=[],field='',quoted=false;
 for(let i=0;i<=s.length;i++){
  let ch=s[i]??'\n';
  if(ch==='"'&&quoted&&s[i+1]==='"'){field+='"';i++}
  else if(ch==='"'&&(quoted||!field))quoted=!quoted;
  else if(!quoted&&(ch===sep||ch==='\n')){
   row.push(field.trim());field='';
   if(ch==='\n'){if(row.some(Boolean))rows.push(row);row=[]}
  }else field+=ch
 }
 if(quoted)throw Error('有双引号未闭合');
 let head=rows.shift()||[];
 if(!head.includes('题干')||!head.includes('答案')||!rows.length||new Set(head).size!==head.length)throw Error('请按模板填写表头和至少一行题目');
 return rows.map((row,i)=>{
  function fail(s){throw Error('第 '+(i+2)+' 行，'+s)}
  if(row.length>head.length)fail('列数过多，请检查英文逗号');
  const cell=k=>row[head.indexOf(k)]||'';
  let q=cell('题干'),a=cell('答案'),g=cell('分组')||'未分组',h=cell('记忆点')||cell('解析');
  if(!q||!a)fail('题干和答案不能为空');
  let o=[...letters].map(cell);
  while(o.length&&!o.at(-1))o.pop();
  if(o.length){
   a=a.toUpperCase().replace(/[\s,，、]/g,'');
   if(o.length<2||o.includes('')||new Set(o).size!==o.length)fail('请连续填写至少两个不同的选项');
   if(!a||[...a].some(c=>!letters.slice(0,o.length).includes(c))||new Set(a).size!==a.length)fail('答案字母重复或超出选项范围');
   a=[...a].sort().join('')
  }else{a=a.split(/\||\n/).map(t=>t.trim()).filter(Boolean).join('\n');if(!a)fail('答案为空')}
  return {q,o,a,g,h}
 })
}
function preview(commit=false){
 if(commit)pauseClock();
 let target=+$('#target').value,name=$('#newName').value.trim(),b=target===-1?fresh(name,[]):db.banks[target];
 let qs=parseCSV($('#paste').value),seen=new Map(),counts=new Map();
 for(let q of b.qs){counts.set(q.g,Math.max(counts.get(q.g)||0,q.n));seen.set(JSON.stringify([q.g,q.q,q.o]),q.a)}
 let batch=[];
 for(let q of qs){
  let k=JSON.stringify([q.g,q.q,q.o]);
  if(seen.has(k)){if(seen.get(k)!==q.a)throw Error('同组题目答案冲突，请核对「'+q.q.slice(0,22)+'」');continue}
  seen.set(k,q.a);q.n=(counts.get(q.g)||0)+1;counts.set(q.g,q.n);q.id='u'+(b.qs.length+batch.length+1);batch.push(q)
 }
 if(!batch.length)throw Error('题目全部重复，未导入');
 if(!commit){
  $('#preview').innerHTML=`新增 ${batch.length} 题，跳过 ${qs.length-batch.length} 道重复题。<div style="max-height:145px;overflow:auto">${batch.map(q=>`<p>${types[kind(q)]} · ${esc(q.q)} → ${esc(q.a)}</p>`).join('')}</div>`;$('[data-a="commit"]').disabled=false;return
 }
 if(target<0&&(!name||db.banks.some(t=>t.name===name)))throw Error('请填写未使用的科目名称，或在上方选择追加到已有科目');
 b.qs=b.qs.concat(batch);if(target===-1)db.banks.push(b);
 let old=db.current;db.current=db.banks.indexOf(b);db.focus=b.name;db.focusRev=stamp();
 if(!save()){if(target===-1)db.banks.pop();else b.qs=b.qs.slice(0,-batch.length);db.current=old;throw Error('未能保存，可能已超过本机存储容量。请先备份，再尝试减少导入题量。')}
 bind();go(3);toast('成功导入 '+batch.length+' 题')
}
function backup(){pauseClock();playClock();download('拾题备份-'+dayKey()+'-'+pad(new Date().getHours())+pad(new Date().getMinutes())+pad(new Date().getSeconds())+'.json',JSON.stringify(db),'application/json')}
function verify(d){
 let ok=x=>{if(!x)throw Error('备份格式有误，原有数据未修改')};
 let str=x=>typeof x==='string',num=x=>Number.isSafeInteger(x)&&x>=0,object=x=>x&&typeof x==='object'&&!Array.isArray(x);
 ok(d?.v===1&&Array.isArray(d.banks)&&num(d.current)&&(d.banks.length?d.banks[d.current]:d.current===0)&&typeof d.large==='boolean');
 for(let b of d.banks){
  ok(str(b.name)&&Array.isArray(b.qs)&&b.qs.length&&object(b.records)&&Array.isArray(b.past)&&num(b.runs));
  ok(b.goal===undefined||(num(b.goal)&&b.goal>0&&b.goal<=10000));
  ok(!b.days||object(b.days)&&Object.entries(b.days).every(([k,v])=>/^\d{4}-\d{2}-\d{2}$/.test(k)&&object(v)&&num(v.n)&&num(v.correct)&&v.correct<=v.n));
  let ids=new Map();
  for(let q of b.qs){
   ok(str(q.id)&&/^(\d+-\d+|u\d+)$/.test(q.id)&&!ids.has(q.id)&&str(q.q)&&str(q.g)&&num(q.n)&&str(q.h)&&str(q.a)&&q.a&&Array.isArray(q.o)&&q.o.length<=8&&q.o.every(str)&&(!q.c||Array.isArray(q.c)&&q.c.every(str)&&q.c.length===q.a.split('\n').length));
   if(q.o.length)ok([...q.a].every(c=>letters.slice(0,q.o.length).includes(c)));
   ids.set(q.id,q);let r=b.records[q.id];
   if(r)ok(object(r)&&[r.n,r.right,r.streak,r.due].every(t=>t===undefined||num(t))&&(!r.note||str(r.note)))
  }
  for(let a of [b.active,...b.past]){
   if(a===null){ok(a===b.active&&!b.past.includes(null));continue}
   ok(a.ms===undefined||num(a.ms));
   ok(Array.isArray(a.items)&&num(a.pos)&&a.items[a.pos]&&num(a.mode)&&modes[a.mode]&&str(a.scope)&&num(a.at)&&(!a.end||num(a.end)));
   for(let x of a.items)ok(ids.has(x.id)&&str(x.order)&&[...x.order].sort().join('')===letters.slice(0,ids.get(x.id).o.length)&&str(x.sel)&&/^[A-H]*$/.test(x.sel)&&(!x.text||str(x.text))&&(!x.opened||Array.isArray(x.opened)))
  }
 }
 return d
}
let incoming;
function toggle(q){let r=touch(q);r.starRev=stamp();r.star=!r.star;save();if(page)drawList();else render();toast(r.star?'已加入收藏夹':'已取消收藏')}
function activate(a){
 if(a==='addBundled')return addBundled();
 if(studyExtras(a)||custom(a))return;
 const n=Number(a.match(/\d+$/)?.[0]||0);
 if(a==='close')return modal.close();
 if(a.startsWith('nav'))return go(n);
 if(a==='subjects')return bank?subjects():importer();
 if(a.startsWith('subject')){pauseClock();db.current=n;db.focus=db.banks[n].name;db.focusRev=stamp();save();return bind(true)}
 if(a==='backup')return backup();
 if(a==='restore')return popup('恢复全部数据','<p>选择拾题导出的 JSON 备份。恢复将替换当前所有科目和学习记录，不会合并。请先备份，避免覆盖新进度。</p>'+btn('backup','先备份当前数据','blue spaced')+'<input id="restoreFile" class="wide spaced" type="file" accept=".json"><p id="restoreInfo" class="mut spaced"></p>'+btn('replace','确认替换','primary wide spaced',true));
 if(a==='replace'){if(link.enabled)throw Error('请在设备同步中先暂停连接，再恢复整份备份。');received='';pauseClock();let old=db;db=verify(incoming);if(!save()){db=old;throw Error('保存失败，原数据未替换')}backupBefore(old);bind(true);toast('备份已恢复');return}
 if(a==='import')return importer();
 if(a==='template')return download('拾题导入模板.csv','\ufeff'+template,'text/csv;charset=utf-8');
 if(a==='parse'||a==='commit')return preview(a==='commit');
 if(a==='batch'){let mix=$('#randomList').checked;return start(mix?shuffle(list):list,page+3,mix,group||['','错题本','收藏夹','筛选题目'][page])}
 if(a.startsWith('one'))return start([list[n]],8,false,list[n].g);
 if(a.startsWith('fav'))return toggle(list[n]);
 if(a==='scope')return scopeMenu();
 if(a.startsWith('group')){let g=groups()[n];return start(pool(g,0),0,false,g)}
 if(a==='essay'){if(round.mode===7&&!round.end)return go(0);return start(pool('',3),7,false,'全部简答')}
 if(a==='smart')return setup(2);
 if(a==='setup')return setup();
 if(a.startsWith('mode')){
  selected=n;
  modal.querySelectorAll('.modes button').forEach((b,i)=>b.classList.toggle('active',i===n));
  if(n===3&&$('#typ').value==='3')$('#typ').value=0;
  if(n===2){$('#grp').value='';$('#qty').value=10}
  if(n===3)$('#qty').value=20;
  return estimate()
 }
 if(a==='begin')return start(candidates(),selected,$('#mix').checked,[$('#grp').value,+$('#typ').value?types[+$('#typ').value]:''].filter(Boolean).join(' · ')||'全部分组');
 if(a.startsWith('resume')){
  pauseClock();let old=round;round=bank.active=bank.past.splice(n,1)[0];if(!old.end&&old.items.some(x=>x.sel||x.text||x.show||completed(x)))bank.past.unshift(old);
  changed();save();return go(0)
 }
 if(a==='finish'){modal.close();return finish()}
 if(a==='end')return end();
 if(a==='redo')return start(round.items.filter(x=>x.ok===false).map(x=>byId.get(x.id)),4,round.mix,'本轮错题');
 if(a==='repeat')return start(round.items.map(x=>byId.get(x.id)),round.mode,round.mix,round.scope);
 if(a.startsWith('look')){round.review=true;let x=round.items[n];if(!x.order)x.show=true;jump(n);return}
 let q=cur(),x=item(),exam=round.mode===3&&!round.end;
 if(a==='star')return toggle(q);
 if(a==='note')return popup('我的笔记',`<textarea id="note" maxlength="4000" rows="6" placeholder="记录易混概念或你的记忆方法…">${esc(rec(q).note)}</textarea>`+btn('noted','保存笔记','primary wide spaced'));
 if(a==='noted'){setNote(q,$('#note').value.trim());modal.close();toast('笔记已保存')}
 else if(a==='prev')return jump(round.pos-1);
 else if(a==='next'||a==='skip')return next();
 else if(a.startsWith('jump'))return jump(n);
 else if(completed(x)||round.end)return;
 else if(a.startsWith('pick')){
  let c=a.at(-1);if(!letters.slice(0,q.o.length).includes(c))return;
  x.sel=kind(q)===1?c:x.sel.includes(c)?x.sel.replace(c,''):[...x.sel,c].sort().join('');if(kind(q)===1&&db.instant&&!exam)grade(x,x.sel===correct(q,x))
 }
 else if(a==='submit'&&x.sel&&!exam)grade(x,x.sel===correct(q,x));
 else if(a==='cue'){x.cue=!x.cue;x.cloze=false}
 else if(a==='cloze'){x.cloze=!x.cloze;x.cue=false;x.opened=[]}
 else if(a.startsWith('blank')){x.opened=x.opened.includes(n)?x.opened.filter(i=>i!==n):x.opened.concat(n)}
 else if(a==='reveal')x.show=true;
 else if(['again','hard','got'].includes(a)&&x.show)grade(x,a==='got',a==='hard');
 else return;
 if(!completed(x)&&a!=='noted')changed(x);save();render();
 if(a==='submit'||a==='reveal'||a.startsWith('pick')&&x.ok!==undefined)$('.result')?.scrollIntoView({block:'nearest'})
}
document.addEventListener('click',e=>{
 let b=e.target.closest('[data-a]');if(!b||b.disabled)return;
 try{if($('#err'))$('#err').textContent='';activate(b.dataset.a)}catch(err){if(modal.open)$('#err').textContent=err.message;else{toast(err.message);console.error(err)}}
});
function invalidate(){
 $('[data-a="commit"]').disabled=true;$('#preview').textContent='请重新预览后确认导入。';$('#err').textContent=''
}
document.addEventListener('input',e=>{
 let t=e.target;
 if(t.id==='draft'){item().text=t.value;changed(item());save()}
 if(t.id==='paste')invalidate();
 if(t.id==='search'){filter=t.value;drawList()}
});
document.addEventListener('change',async e=>{
 let t=e.target;
 if(['grp','typ','qty'].includes(t.id))estimate();
 if(t.id==='large'&&!$('#applySettings')){db.large=t.checked;save();document.body.classList.toggle('large',db.large)}
 if(t.id==='groups'||t.id==='types'){group=$('#groups').value;type=+$('#types').value;drawList()}
 if(t.id==='target'){$('#nameBox').hidden=t.value!=='-1';invalidate()}
 if(!t.files?.length)return;
 try{
  if(t.id==='file'){invalidate();$('#paste').value=await t.files[0].text();preview()}
  if(t.id==='restoreFile'){
   $('[data-a="replace"]').disabled=true;$('#restoreInfo').textContent='';$('#err').textContent='';
   incoming=verify(JSON.parse(await t.files[0].text()));
   $('#restoreInfo').textContent='将恢复 '+incoming.banks.length+' 个科目，共 '+incoming.banks.reduce((a,b)=>a+b.qs.length,0)+' 题。';
   $('[data-a="replace"]').disabled=false
  }
 }catch(err){$('#err').textContent=err.message}
});
document.addEventListener('keydown',e=>{
 if(modal.open||page||!round||round.end&&!round.review||e.ctrlKey||e.metaKey||e.altKey||e.repeat||e.isComposing||e.target.matches('input,textarea,select'))return;
 let k=e.key.toUpperCase(),a;
 if(k==='ENTER'&&e.target.matches('button'))return;
 if(k==='ARROWLEFT')a='prev';else if(k==='ARROWRIGHT')a='next';else if(k==='S')a='star';
 else if(k==='ENTER')a=round.mode===3&&!round.end&&round.pos===round.items.length-1?'finish':completed(item())||round.end||round.mode===3?'next':cur().o.length?'submit':item().show?'got':'reveal';
 else if(/^[A-H1-8]$/.test(k))a='pick'+(Number(k)?letters[+k-1]:k);
 if(a){e.preventDefault();$(`[data-a="${a}"]`)?.click()}
});
