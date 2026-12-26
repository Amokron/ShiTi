// Shared by the packaged study app and the Edge review screen.
globalThis.ShitiRows=(()=>{
 const abc="ABCDEFGH";
 const norm=s=>String(s).normalize('NFC').replace(/[\u200B\uFEFF]/g,'').replace(/[ \t\r\n\u00a0\u3000]+/g,' ').trim();
 const key=r=>JSON.stringify([norm(r.q),r.o.map(norm).sort()]);
 const correct=r=>r.o.length?[...r.a].map(c=>r.o[abc.indexOf(c)]):[r.a];
 const answer=r=>JSON.stringify(correct(r).map(norm).sort());
 function validate(r){
  if(!r||typeof r.q!=='string'||!norm(r.q)||r.q.length>6000)return '题干缺失或过长';
  if(!Array.isArray(r.o)||r.o.length===1||r.o.length>8||r.o.some(s=>typeof s!=='string'||!norm(s)||s.length>3000))return '请核对选项';
  if(new Set(r.o.map(norm)).size!==r.o.length)return '有重复的选项';
  if(typeof r.a!=='string'||!norm(r.a)||r.a.length>12000)return '缺少明确答案或答案过长';
  if(r.o.length&&([...r.a].some(c=>!abc.slice(0,r.o.length).includes(c))||new Set(r.a).size!==r.a.length))return '答案与选项不匹配';
  if(typeof r.g!=='string'||r.g.length>140)return '分组名称无效或过长';
  if((r.h!=null&&(typeof r.h!=='string'||r.h.length>3000))||(r.why!=null&&(typeof r.why!=='string'||r.why.length>8000)))return '解析过长或格式错误';
  return r.issue?'页面内容待核对':''
 }
 function classify(rows){
  let groups=new Map(),out=rows.map((r,i)=>{
   let issue=validate(r);if(!issue){let id=key(r);if(!groups.has(id))groups.set(id,[]);groups.get(id).push(i)}
   return {state:issue?'issue':'ok',reason:r?.issue||issue}
  });
  for(const list of groups.values()){
   if(list.length<2)continue;
   if(new Set(list.map(i=>answer(rows[i]))).size>1){
    for(let i of list)out[i]={state:'conflict',reason:'同题答案冲突，请仅勾选正确版本'}
   }else{
    let keep=list.find(i=>rows[i].why)||list[0];
    for(let i of list)if(i!==keep)out[i]={state:'duplicate',reason:'重复题，已保留第 '+(keep+1)+' 条'}
   }
  }
  return out
 }
 return {norm,key,correct,answer,validate,classify}
})();