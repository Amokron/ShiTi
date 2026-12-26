
// Local data always remains usable without a paired device.
const copyData=o=>JSON.parse(JSON.stringify(o));
const randomKey=()=>Array.from(crypto.getRandomValues(new Uint8Array(8)),n=>n.toString(16).padStart(2,'0')).join('');
const device=(()=>{try{let k=localStorage.getItem('shiti.device');if(!k){k=randomKey();localStorage.setItem('shiti.device',k)}return k}catch{return randomKey()}})();
const androidLink=!!window.AndroidBridge?.syncRequest,winLink=!!window.chrome?.webview?.postMessage;
let link={platform:androidLink?'android':winLink?'windows':'browser',enabled:false,connected:false},linkError='',received='',pending='',sent='',pushing=0,sequence=0,joining=false,oneTime='',syncDirty=false;
function stamp(){sequence=Math.max(sequence+1,Date.now());return String(sequence).padStart(14,'0')+'-'+device}
const newest=(a,b)=>String(a||'')>String(b||'')?a:b;
function changed(x){if(!round)return;let v=stamp();if(x)x.rev=v;round.rev=v;db.focus=bank.name;db.focusRev=v}
function counted(o,right){
 if(!o.parts)o.parts={base:[o.n||0,o.right??o.correct??0]};
 let v=o.parts[device]??=[0,0];v[0]++;if(right)v[1]++
}
function sumParts(a,b){
 let agg={};
 for(let r of [a,b]){
  if(!r)continue;
  let parts=r.parts||{base:[r.n||0,r.right??r.correct??0]};
  for(let [k,v] of Object.entries(parts)){
   if(!/^(base|[a-f0-9]{16})$/.test(k)||!Array.isArray(v)||!v.every(Number.isSafeInteger)||v.length!==2||v[0]<v[1]||v[1]<0)throw Error('练习次数格式错误');
   let x=agg[k]||[0,0];agg[k]=[Math.max(x[0],v[0]),Math.max(x[1],v[1])]
  }
 }
 let keys=Object.keys(agg).sort(),parts={},n=0,right=0;
 for(let k of keys){parts[k]=agg[k];n+=agg[k][0];right+=agg[k][1]}
 return {n,right,parts}
}
function noteList(r){
 let entries=r.notes||[];
 if(!Array.isArray(entries)||!entries.every(x=>typeof x?.value==='string'&&typeof x?.stamp==='string'))throw Error('笔记格式异常');
 return entries.length?entries:r.note?[{stamp:'0',value:r.note}]:[]
}
function combineNotes(...sets){
 let rows=[].concat(...sets).sort((a,b)=>a.stamp===b.stamp?(a.value>b.value?-1:1):a.stamp>b.stamp?-1:1);
 return rows.filter((v,i)=>rows.findIndex(t=>t.value===v.value)===i).slice(0,6)
}
function setNote(q,str){let r=touch(q);r.notes=combineNotes([{value:str,stamp:stamp()}],noteList(r));r.note=str}
function editNote(){
 let q=cur(),r=rec(q),history=noteList(r).slice(1).filter(v=>v.value);
 popup('我的笔记',`<p class="mut small">${esc(q.g)} · 第 ${q.n} 题</p><textarea id="note" maxlength="4000" class="spaced" rows="6" placeholder="用自己的话写下易错点…">${esc(r.note)}</textarea>`+btn('noted','保存笔记','primary wide spaced')+
 (history.length?`<details class="spaced"><summary>历史笔记 · ${history.length} 个版本</summary>${history.map((v,i)=>`<div class="historyLine"><p class="pre">${esc(v.value)}</p>${btn('recoverNote'+i,'填入编辑框','thin soft')}</div>`).join('')}</details>`:''))
}
function recordUnion(a={},b={}){
 let score=((a.answerRev||a.last||0).toString().padStart(14,'0')>=(b.answerRev||b.last||0).toString().padStart(14,'0'))?a:b;
 if(!a.n&&b.n)score=b;else if(a.n&&!b.n)score=a;
 let star=a.starRev||b.starRev?((a.starRev||'')>(b.starRev||'')?a:b):{star:a.star||b.star};
 let notes=combineNotes(noteList(a),noteList(b)),out={};
 if(a.origin||b.origin)out.origin=true;
 if(a.n||b.n)Object.assign(out,sumParts(a,b));
 for(let k of ['last','due','answerRev','wrong','streak'])if(score[k]!==undefined)out[k]=score[k];
 if(!out.n&&out.origin){out.wrong=true;out.due=1}
 if(star.starRev||star.star){out.star=!!star.star;if(star.starRev)out.starRev=star.starRev}
 if(notes.length){out.notes=notes;out.note=notes[0].value}
 return out
}
const hasWork=r=>r&&(r.rev||r.end||r.pos||r.items.some(x=>x.sel||x.show||x.text||completed(x)));
function rid(r){
 if(r.sid)return r.sid;
 if(!hasWork(r)&&r.mode===0)return 'initial:'+r.scope;
 return 'old:'+r.at
}
function roundStamp(r){return r.rev||String(hasWork(r)?r.end||r.at:0).padStart(14,'0')}
function joinRound(a,b){
 if(!a)return b;
 let left=roundStamp(a)>=roundStamp(b)?a:b,right=left===a?b:a;
 if(left.items.length!==right.items.length||left.items.some((q,i)=>q.id!==right.items[i].id||q.order!==right.items[i].order))return left;
 let out={...left,ms:Math.max(a.ms||0,b.ms||0),items:left.items.map((x,i)=>{
  let y=right.items[i];
  if(completed(x)!==completed(y))return completed(x)?x:y;
  return (x.rev||'')>=(y.rev||'')?x:y
 })};
 if(a.end||b.end)out.end=Math.max(a.end||0,b.end||0);
 return out
}
const qIdentity=q=>JSON.stringify([q.g,q.q,q.o,q.a]);
function joinBank(a,b){
 let out=copyData(a),ids=new Set(out.qs.map(q=>q.id)),matches=new Map(out.qs.map(q=>[qIdentity(q),q])),remap=new Map();
 let seq=out.qs.length;
 for(let row of b.qs){
  let q=matches.get(qIdentity(row));
  if(!q){
   q={...row};if(ids.has(q.id)||q.id.startsWith('u')){do{q.id='u'+(++seq)}while(ids.has(q.id))}
   if(out.qs.some(v=>v.g===q.g&&v.n===q.n))q.n=Math.max(0,...out.qs.filter(v=>v.g===q.g).map(v=>v.n))+1;
   ids.add(q.id);matches.set(qIdentity(q),q);out.qs.push(q)
  }
  mergeEdgeGuide(q,row);
  remap.set(row.id,q.id);
  if(b.records[row.id]||a.records[q.id])out.records[q.id]=recordUnion(out.records[q.id],b.records[row.id]);
 }
 out.days={};for(let k of new Set([...Object.keys(a.days||{}),...Object.keys(b.days||{})])){
  let {n,right,parts}=sumParts(a.days?.[k],b.days?.[k]);out.days[k]={n,correct:right,parts}
 }
 if((b.goalRev||'')>(a.goalRev||'')||(!a.goal&&b.goal)){out.goal=b.goal;out.goalRev=b.goalRev}
 out.runs=Math.max(a.runs,b.runs);
 let rounds=new Map();
 for(let [r,remote] of [...[a.active,...a.past].map(r=>[r,false]),...[b.active,...b.past].map(r=>[r,true])]){
  if(!r)continue;
  let t=copyData(r);if(remote)t.items.forEach(x=>x.id=remap.get(x.id));
  let id=rid(t);rounds.set(id,joinRound(rounds.get(id),t))
 }
 let snapshots=[...rounds.values()].sort((a,b)=>roundStamp(b).localeCompare(roundStamp(a)));
 let active=snapshots[0]||null;
 if(a.active&&active&&roundStamp(a.active)===roundStamp(active))active=rounds.get(rid(a.active));
 out.active=active;
 out.past=snapshots.filter(r=>r!==active&&!r.end&&hasWork(r)).slice(0,6);
 return out
}
function unionDatabase(local,peer){
 let out=copyData(local);
 for(let b of peer.banks){
  let i=out.banks.findIndex(v=>v.name===b.name);
  if(i<0)out.banks.push(copyData(b));else out.banks[i]=joinBank(out.banks[i],b)
 }
 if(typeof peer.focusRev==='string'&&peer.focusRev>(out.focusRev||'')){
  out.focusRev=peer.focusRev;out.focus=peer.focus;
  let idx=out.banks.findIndex(b=>b.name===peer.focus);
  if(idx>=0&&page===4)out.current=idx
 }
 return out
}
function nativeCmd(cmd,extra={}){
 let m={type:'sync',cmd,...extra};
 try{
  if(androidLink)window.AndroidBridge.syncRequest(JSON.stringify(m));
  else if(winLink)window.chrome.webview.postMessage(m)
 }catch{linkError='连接组件暂不可用，请重新打开应用。'}
}
function flushSync(force=false){
 clearTimeout(pushing);pushing=0;
 if(!(androidLink||winLink)||blocked||!db)return;
 const body=JSON.stringify({v:1,current:0,large:false,focus:db.focus,focusRev:db.focusRev,banks:db.banks});
 if(!force&&body===sent)return;
 sent=body;nativeCmd('publish',{body})
}
function syncAfterSave(){
 if(!(androidLink||winLink))return;
 if(joining)return;
 clearTimeout(pushing);pushing=setTimeout(flushSync,240)
}
function holdIncoming(){
 return !!(modal.open&&!$('#syncPanel'))||!!document.activeElement?.matches('input,textarea,select')&&!$('#syncPanel')
}
function applyPeer(){
 if(!pending||holdIncoming()||blocked||joining)return;
 let body=pending;pending='';
 if(body===received&&!linkError)return;
 joining=true;
 try{
  let peer=verify(JSON.parse(body)),before=db,localName=bank?.name;
  const next=verify(unionDatabase(db,peer));
  if(!page&&round&&next.banks[next.current]?.active&&rid(next.banks[next.current].active)!==rid(round)){
   let other=next.banks[next.current],current=other.past.find(r=>rid(r)===rid(round))||round;
   other.past=[other.active,...other.past.filter(t=>rid(t)!==rid(current))].slice(0,6);
   other.active=current
  }
  if(JSON.stringify(next)!==JSON.stringify(before)){
   if(!localStorage.getItem('shiti.preSync'))try{localStorage.setItem('shiti.preSync',JSON.stringify(before))}catch{}
   db=next;
   if(!save()){db=before;throw Error('本机存储空间不足')}
   bank=db.banks[db.current];byId=new Map((bank?.qs||[]).map(q=>[q.id,q]));round=bank?.active||null;
   if(!round){bind(true)}else{
    let y=window.scrollY,notes=!!$('.noteFilter.selected'),random=$('#randomList')?.checked;let open=[...document.querySelectorAll('#main details')].map(t=>t.open);
    if(clockStart&&round.end)clockStart=0;
    render();if(notes&&$('.noteFilter'))studyExtras('notesOnly');
    if(random&&$('#randomList'))$('#randomList').checked=true;
    document.querySelectorAll('#main details').forEach((t,i)=>t.open=!!open[i]);window.scrollTo(0,localName===bank.name?y:0)
   }
  }
  received=body;linkError='';flushSync()
 }catch(e){pending=body;linkError='未能合并本次数据，已保留本机记录。'+(e.message||'请检查两端版本。').slice(0,70)}
 finally{joining=false;syncBadges()}
}
window.syncReceive=m=>{
 if(!m)return;
 if(m.type==='data'&&typeof m.body==='string'){pending=m.body;applyPeer()}
 if(m.type==='status'){
  let was=link;link={...link,...m};delete link.code;
  if(was.address!==link.address)oneTime='';if(m.code&&modal.open&&$('#syncPanel'))oneTime=m.code;
  if(was.enabled&&!link.enabled){oneTime='';sent='';pending='';received=''}
  if(link.enabled&&!was.enabled)flushSync(true);
  syncBadges();
  if(modal.open&&$('#syncPanel')&&(m.code||was.paired!==link.paired||was.enabled!==link.enabled||was.address!==link.address))syncPanel()
 }
};
function beginSync(){
 if(winLink&&!androidLink)window.chrome.webview.addEventListener('message',e=>window.syncReceive(e.data));
 nativeCmd('status');flushSync(true);
 document.addEventListener('visibilitychange',()=>{flushSync(true);if(!document.hidden){nativeCmd('status');nativeCmd('now')}});
 window.addEventListener('pagehide',()=>flushSync(true));
 document.addEventListener('focusout',()=>setTimeout(applyPeer,80));
 modal.addEventListener('close',()=>{oneTime='';if(!modal.open&&$('#pairCode'))$('#pairCode').value='';setTimeout(applyPeer,40)});
 setInterval(applyPeer,1500)
}


function syncLabel(){
 return linkError?'同步异常':link.connected?'已连接':!link.enabled?(link.paired?'已暂停':'设备同步'):'等待连接'
}
function syncBadges(){
 for(let el of document.querySelectorAll('.syncLink')){
  el.classList.toggle('online',!!link.connected&&!linkError);
  el.classList.toggle('seeking',!!link.enabled&&!link.connected);
  el.setAttribute('aria-label','设备同步 · '+syncLabel());
  el.querySelector('span').textContent=syncLabel()
 }
 if($('#syncMessage'))$('#syncMessage').textContent=linkError||link.message||'本机离线可用';
 if($('#syncLatest'))$('#syncLatest').textContent=link.last?'最近连接 '+new Date(+link.last).toLocaleString('zh-CN',{hour12:false}):'尚未完成首次连接';
 if($('#linkState'))$('#linkState').textContent=syncLabel()
}
function syncPanel(){
 let phone=link.platform==='android',host=link.platform==='windows',ready=link.enabled,paired=link.paired;
 let info=phone?'手机与电脑接入同一个局域网。首次开启后，在电脑的「设备同步」中粘贴手机配对码。':'先在手机上打开「设备同步」，开启后复制配对码。只需配对一次，两端开启时会自动合并。';
 let html=`<div id="syncPanel"><div class="connection"><div class="row"><span class="syncMark">${icon('devices',27)}</span><div class="grow"><b id="linkState"></b><p class="small mut" id="syncMessage"></p></div></div><small id="syncLatest"></small></div>`;
 if(!phone&&!host)html+='<p class="spaced">请在拾题 Windows 应用或安卓应用中使用自动同步。浏览器预览仅支持离线练习。</p>';
 else{
  html+=`<p class="mut spaced">${paired?'电脑和手机同时打开拾题、局域网互通时自动同步。离线也能练习，重新连接后会合并。':info}</p>`;
  if(phone&&ready){
   html+=`<div class="pairCard"><div class="spread"><b>本机地址</b><span>${esc(link.address||'等待网络')}</span></div>
   ${oneTime?`<textarea id="pairCode" spellcheck="false" readonly rows="3">${esc(oneTime)}</textarea><p class="small mut">配对码包含连接密钥。仅传到你自己的电脑，请勿公开。</p>`:''}
   <div class="spread spaced">${btn('syncShow',oneTime?'隐藏配对码':'查看配对码','btn',!link.address)}${btn('syncCopy','复制配对码','primary',!link.address)}</div></div>`
  }
  if(host){
   if(paired)html+=`<details class="spaced"><summary>更新手机地址 · ${esc(link.address)}</summary><p class="small mut">手机换网后如未能重连，只需更新地址，无需重新配对。</p><div class="row spaced"><input class="grow" id="ipInput" value="${esc(link.address)}" autocomplete="off">${btn('syncAddress','更新','btn')}</div></details>`;
   html+=`${paired?'<details class="spaced"><summary>重新配对</summary>':''}<textarea id="codeInput" rows="3" class="spaced" spellcheck="false" autocomplete="off" placeholder="粘贴手机显示的 S3@… 配对码"></textarea>${btn('syncPair','连接手机','primary wide spaced')}${paired?'</details>':''}`
  }
  if(!ready&&(phone||paired))html+=btn('syncEnable',paired?'恢复自动同步':'开启局域网同步','primary wide spaced');
  if(ready)html+=`<div class="spread spaced">${btn('syncPause','暂停同步','btn')}${btn('syncNow',icon('refresh',16)+'立即同步','soft')}</div>`;
  if(paired||ready)html+=btn('syncReset',phone?'使旧配对码失效':'移除此电脑的配对','red thin spaced');
 }
 html+=`<div class="line"></div><details><summary>同步范围与数据保护</summary><p class="mut spaced">同步所有科目、题目、答题记录、复习进度、错题、收藏、每日目标和笔记。显示设置各自保存。新旧记录按题合并，同题按最近一次作答决定是否进入错题本。</p><p class="mut">同时修改笔记时，编辑框下可查看最近的历史版本。作答中不会强行切换到另一组题，首页的“近期练习”可接着练。设备时间请保持准确。</p><p class="mut">同名科目自动合并，题干、分组、选项或答案不同的题会分别保留。可在换设备前备份，恢复旧备份前建议先暂停同步。</p>${btn('backup','导出本机备份','blue thin spaced')}${syncBackup()?btn('syncUndo','查看首次合并前快照','thin blue spaced'):''}</details></div>`;
 popup('设备同步',html);syncBadges()
}
function syncBackup(){try{return localStorage.getItem('shiti.preSync')}catch{return null}}
function syncActions(a){
 if(a==='syncOpen'){oneTime='';syncPanel();nativeCmd('status')}
 else if(a==='syncShow'){if(oneTime){oneTime='';syncPanel()}else nativeCmd('show')}
 else if(a==='syncCopy')nativeCmd('copy');
 else if(a==='syncReset')popup('确认解除配对？',`<p>两端已保存的内容都会保留。再次连接时需要重新配对。</p><div class="spread spaced">${btn('syncOpen','取消','btn')}${btn('syncConfirm','解除配对','primary')}</div>`);
 else if(a==='syncConfirm'){oneTime='';nativeCmd('reset');modal.close();toast('已请求解除配对')}
 else if(a==='syncPair'){
  let code=$('#codeInput').value.replace(/\s/g,'');if(!/^S3@[\d.]+:[\w-]{64}$/.test(code))throw Error('配对码不完整，请从手机复制完整的一行');
  flushSync(true);nativeCmd('pair',{code});$('#codeInput').value=''
 }
 else if(a==='syncAddress')nativeCmd('address',{code:$('#ipInput').value.trim()});
 else if(a==='syncPause'){oneTime='';nativeCmd('disable')}
 else if(a==='syncEnable'){flushSync(true);nativeCmd('enable')}
 else if(a==='syncNow'){flushSync(true);nativeCmd('now');toast('已请求同步')}
 else if(a==='syncUndo'){
  if(link.enabled)throw Error('请先暂停同步再恢复');
  incoming=verify(JSON.parse(syncBackup()));
  popup('首次合并前快照',`<p>包含 ${incoming.banks.length} 个科目。确认后，将替换本机所有科目与进度。</p>${btn('backup','先备份','wide btn spaced')}${btn('replace','确认恢复快照','wide primary spaced')}`)
 }
 else return false;
 return true
}


