'use strict';
const el=id=>document.getElementById(id),abc='ABCDEFGH';
const escapeHTML=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
let data=[],flags=[],chosen=new Set(),page=0,mode='all',busy=false,job,editing,scanned=0,faults=new Map();
const batchSize=20;
const labels={all:'全部',ok:'可导入',issue:'待核对',conflict:'答案冲突',duplicate:'重复'};
function message(msg){el('notice').textContent=msg;el('notice').hidden=!msg}
function lock(state){
 busy=state;
 for(const k of ['group','subject','ai','refresh','all'])el(k).disabled=state;
 update()
}
function selected(){
 let search=el('find').value.toLowerCase().trim(),group=el('scope').value;
 return data.map((r,i)=>i).filter(i=>(mode==='all'||mode===flags[i].state)&&(!group||data[i].g===group)&&(!search||[data[i].q,...data[i].o].join(' ').toLowerCase().includes(search)))
}
function update(){
 const ids=selected().filter(i=>flags[i].state==='ok'),n=ids.filter(i=>chosen.has(i)).length;
 el('only').disabled=busy||!ids.length;
 el('all').checked=n>0&&n===ids.length;el('all').indeterminate=n>0&&n<ids.length;el('all').disabled=busy||!ids.length;
 el('count').textContent='共选中 '+chosen.size+' 题'+(chosen.size>n?'（含其他筛选下的 '+(chosen.size-n)+' 题）':'');
 el('send').textContent=busy?(job?'正在导入与补充…':'正在读取…'):'导入拾题  ·  '+chosen.size+' 题';
 el('send').disabled=busy||!chosen.size||!el('subject').value.trim();
 for(const node of document.querySelectorAll('[data-pick]'))node.disabled=busy||flags[node.dataset.pick].state!=='ok';
 for(const node of document.querySelectorAll('[data-edit],[data-use]'))node.disabled=busy
}
function listing(){
 const ids=selected(),pages=Math.ceil(ids.length/batchSize);
 page=Math.min(Math.max(0,pages-1),page);
 el('filters').innerHTML=Object.entries(labels).map(([k,v])=>'<button data-tab="'+k+'" class="'+(mode===k?'on':'')+'" aria-pressed="'+(mode===k)+'">'+v+' <span>'+(k==='all'?data.length:flags.filter(f=>f.state===k).length)+'</span></button>').join('');
 el('list').innerHTML=ids.slice(page*batchSize,(page+1)*batchSize).map(i=>{
  let r=data[i],f=flags[i],s=escapeHTML;
  let a=r.o.length?r.a:r.a.slice(0,45)+(r.a.length>45?'…':'');
  let details=r.o.map((v,j)=>'<div class="'+(r.a.includes(abc[j])?'yes':'')+'">'+abc[j]+'　'+s(v)+'</div>').join('')||'<div>'+s(r.a)+'</div>';
  return '<article class="entry '+f.state+'"><input type="checkbox" data-pick="'+i+'" aria-label="选择第 '+(i+1)+' 条" '+(chosen.has(i)?'checked':'')+'><div class="info"><div class="itemMeta">'+s(r.g)+'　·　第 '+s(r.n)+' 题　'+(!r.o.length?'简答题':r.a.length>1?'多选题':r.a?'单选题':'选择题')+'</div><h3>'+s(r.q||'未识别完整题干')+'</h3><div class="actions">'+(a?'<span class="ans">答案　'+s(a)+'</span>':'')+'<button data-edit="'+i+'">核对 / 编辑</button>'+(f.state==='conflict'&&!faults.has(i)?'<button data-use="'+i+'">采用此版本</button>':'')+'<span class="warn">'+s(f.reason)+'</span></div><details><summary>'+(r.o.length?'查看选项':'查看答案')+(r.why?'与原解析':'')+'</summary>'+details+(r.why?'<div>原解析　'+s(r.why)+'</div>':'')+(r.h?'<div>记忆点　'+s(r.h)+'</div>':'')+'</details></div></article>'
 }).join('')||'<div class="empty"><h2>'+(data.length?'没有符合条件的题目':'打开已完成的试卷详情')+'</h2><p>'+(data.length?'可以试试其他关键词或试卷。':'请在学习通打开显示正确答案的试卷或作业。可以同时打开多份，再点右上角「重新读取」。')+'</p></div>';
 el('pager').innerHTML=pages>1?'<button id="prev" '+(page?'':'disabled')+'>上一页</button> '+(page+1)+' / '+pages+' <button id="next" '+(page+1<pages?'':'disabled')+'>下一页</button>':'';
 update()
}
function classify(reset=false){
 flags=ShitiRows.classify(data);
 for(let [i,reason] of faults)flags[i]={state:'conflict',reason};
 if(reset)chosen=new Set(data.map((_,i)=>i).filter(i=>flags[i].state==='ok'));
 else for(let i of chosen)if(flags[i].state!=='ok')chosen.delete(i)
}
async function health(){
 try{await native({cmd:'ping'});el('health').textContent='已连接拾题';el('health').className='ready'}
 catch(e){el('health').textContent='尚未连接';el('health').className='';message(e.message)}
}
async function scan(){
 if(busy||el('edit').open)return;
 lock(true);chosen.clear();faults.clear();data=[];flags=[];mode='all';page=0;scanned=0;message('');
 el('job').hidden=true;el('meta').textContent='正在读取已打开的学习通页面…';el('find').value='';el('list').textContent='';
 let errors=0;
 try{
  const tabs=await chrome.tabs.query({url:['https://*.chaoxing.com/*']});
  let pages=await Promise.all(tabs.map(async t=>{
   try{
    const results=await chrome.scripting.executeScript({target:{tabId:t.id,allFrames:true},files:['parser.js','scan.js']});
    return results.map(item=>item.result).filter(x=>x?.rows?.length)
   }catch{errors++;return []}
  }));
  for(let frame of pages.flat()){
   scanned++;
   for(let r of frame.rows){
    if(data.length>=3000)throw Error('已读取 3000 条，已停止。请按科目分批打开试卷。');
    data.push({q:r.q||'',o:r.o||[],a:r.a||'',n:r.n||data.length+1,g:(r.g||frame.title||('学习通试卷 '+scanned)).slice(0,130),why:r.why||'',h:r.h||'',issue:r.issue||''})
   }
  }
  if(errors)message('有 '+errors+' 个页面暂时无法读取。请先让试卷完整加载，再重新读取。')
 }catch(e){message(e.message)}
 finally{
  classify(true);
  el('meta').textContent='已读取 '+scanned+' 份试卷，共 '+data.length+' 条记录。仅导入勾选的题目。';
  el('scope').replaceChildren(new Option('全部试卷',''),...[...new Set(data.map(r=>r.g))].map(g=>new Option(g,g)));
  await health();lock(false);listing()
 }
}
function openEditor(i){
 let r=data[i];editing=i;
 el('reason').textContent=flags[i].reason||'请对照原卷核对题干、选项顺序与正确答案。';
 el('stem').value=r.q;el('options').value=r.o.join('\n');el('answer').value=r.a;el('editError').textContent='';
 el('edit').showModal()
}
el('editor').onsubmit=e=>{
 e.preventDefault();
 let o=el('options').value.split('\n').map(t=>t.trim()).filter(Boolean),a=el('answer').value.trim();
 if(o.length)a=[...a.toUpperCase().replace(/[\s,，、]/g,'')].sort().join('');
 let i=editing,r={...data[i],o,q:el('stem').value.trim(),a,issue:''};
 const reason=ShitiRows.validate(r);
 if(reason){el('editError').textContent=reason;return}
 if(data[i].a!==a||data[i].q!==r.q||JSON.stringify(data[i].o)!==JSON.stringify(o)){r.h='';r.why=''}
 data[i]=r;faults.delete(i);classify();
 if(flags[i].state==='ok')chosen.add(i);
 el('edit').close();mode='all';listing()
};
el('cancel').onclick=()=>el('edit').close();
el('scope').onchange=el('find').oninput=()=>{page=0;listing()};
el('subject').oninput=update;
el('only').onclick=()=>{chosen=new Set(selected().filter(i=>flags[i].state==='ok'));listing()};
el('all').onchange=()=>{
 for(let i of selected())if(flags[i].state==='ok'){if(el('all').checked)chosen.add(i);else chosen.delete(i)}
 listing()
};
document.addEventListener('click',e=>{
 const t=e.target.closest('button,input');if(!t)return;
 if(t.hasAttribute('data-tab')){mode=t.dataset.tab;page=0;listing()}
 if(t.id==='prev'||t.id==='next'){page+=t.id==='next'?1:-1;listing();window.scrollTo(0,0)}
 if(busy)return;
 if(t.hasAttribute('data-pick')){let i=+t.dataset.pick;if(t.checked)chosen.add(i);else chosen.delete(i);update()}
 if(t.hasAttribute('data-edit'))openEditor(+t.dataset.edit);
 if(t.hasAttribute('data-use')){
  let i=+t.dataset.use;
  for(let j=0;j<data.length;j++)if(i!==j&&flags[j].state==='conflict'&&ShitiRows.key(data[j])===ShitiRows.key(data[i]))data[j].issue='已采用同题其他版本';
  classify();if(flags[i].state==='ok')chosen.add(i);mode='all';listing()
 }
});
el('refresh').onclick=scan;
chrome.runtime.onMessage.addListener(m=>{if(m.action==='rescan'&&!busy&&!el('edit').open)message('已回到上次整理的试卷。如需读取新打开的页面，请点「重新读取」。')});
el('stop').onclick=()=>job?.abort();
el('send').onclick=async()=>{
 let subject=el('subject').value.trim(),group=el('group').value.trim(),ai=el('ai').checked;
 const map=[...chosen].sort((a,b)=>a-b);
 if(!map.length||busy||!subject)return;
 if(map.length>500){message('一次最多导入 500 题，请取消勾选部分题目后再导入。');return}
 const rows=map.map(i=>({...data[i],g:group||data[i].g}));
 let payload={cmd:'import',subject,rows};
 if(new TextEncoder().encode(JSON.stringify(payload)).length>4050000){message('所选内容过大，请分批导入。');return}
 job=new AbortController();lock(true);message('');el('job').hidden=false;el('status').textContent='正在写入「'+subject+'」…';
 const bar=document.querySelector('progress'),note=el('progress');bar.value=0;note.textContent='';
 let success=0,total=0,saved=false;
 try{
  await chrome.storage.local.set({subject,ai});
  let result=await native(payload);saved=true;
  el('health').textContent='已连接拾题';el('health').className='ready';
  el('status').textContent='已存入「'+subject+'」\n新增 '+result.added+' · 重复 '+result.skipped+' · 补充 '+result.updated+' · 冲突 '+result.conflicts;
  if(result.rejected?.length){
   for(let item of result.rejected)faults.set(map[item.index],item.reason);
   classify();listing();message('有题目与原题库冲突，已跳过。可在「答案冲突」中查看。')
  }
  const waiting=result.pending||[];total=waiting.length;
  if(!total||!ai){
   bar.value=100;note.textContent=total?'已保留原卷内容与复习提示。启用自动补充后可再次导入同批题目。':'处理完成，可在拾题中查看详解。';return
  }
  el('stop').hidden=false;note.textContent='正在准备本机解析服务，请保留此页面。';
  const signal=job.signal,model=await startModel(signal);
  let failed=0;
  for(let j=0;j<total;j++){
   signal.throwIfAborted();
   const r=rows[waiting[j]];
   note.textContent='正在补充 '+(j+1)+' / '+total+'　请保留此页\n'+r.q.slice(0,54);
   let guide;
   try{guide=await generate(r,model,signal)}
   catch(err){signal.throwIfAborted();if(err instanceof TypeError&&!failed){failed++;await startModel(signal);j--;continue}if(++failed>=3)throw Error('本机解析连续失败，请重试。');bar.value=(j+1)/total*100;continue}
   const res=await native({cmd:'import',subject,enrichOnly:true,rows:[{...r,ai:guide}]});
   if(res.updated||(!res.conflicts&&!res.pending?.length))success++;
   failed=0;bar.value=(j+1)/total*100
  }
  note.textContent='已自动补充 '+success+' / '+total+' 题。'+(success<total?'可再次导入，继续补充剩余题目。':'请对照教材核实 AI 解析。')
 }catch(e){
  note.textContent=saved?'原题已保存，已补充 '+success+' / '+total+' 题。再次导入相同题目即可续补。':'未收到写入确认，重试时会自动去重。';
  if(!job.signal.aborted)message(e.message)
 }finally{el('stop').hidden=true;job=null;lock(false)}
};
chrome.storage.local.get(['subject','ai']).then(v=>{el('subject').value=v.subject||'学习通题库';el('ai').checked=v.ai===true;scan()});