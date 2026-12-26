/* Read-only extraction of rendered results. No network, storage or page mutations. */
(() => {
  'use strict';
  const letters = 'ABCDEFGH';
  const kind = '(?:单项选择题?|单选题?|多项选择题?|多选题?|不定项选择题?|判断题?|是非题?|填空题?|简答题?|问答题?|名词解释(?:题)?|论述题?|计算题?|分析题|材料题|阅读理解|完形填空|配对题|连线题|综合题|翻译题|其它题|其他题|选择题)';
  const number = '(?:第\\s*)?(\\d{1,4})\\s*(?:[.．、:：)）]|题)?\\s*';
  const typed = new RegExp('^(?:'+number+')?[【\\[(（]\\s*('+kind+')\\s*(?:[,，、:：]?\\s*(?:共|每题|本题)?\\s*\\d+(?:\\.\\d+)?\\s*分?)?\\s*[】\\])）]\\s*[.．、:：]?\\s*(.*)$');
  const simple = new RegExp('^'+number+'('+kind+')(?:\\s*[(（]\\s*\\d+(?:\\.\\d+)?\\s*分\\s*[)）]|[：:、\\s]+|$)\\s*(.*)$');
  const section = new RegExp('^(?:[一二三四五六七八九十百]+\\s*[.．、:：]?\\s*)?('+kind+')\\s*(?:[（(]\\s*共[^）)]*[）)]|$)\\s*$');
  const numbered = /^(?:第\s*)?(\d{1,4})\s*[.．、:：)）题]\s*(.*)$/;
  const solitaryNumber = /^(?:第\s*)?\d{1,4}\s*[.．、:：)）题]?$/;
  const media = '〔图片或公式待补〕';
  const boundary = '\uE31A';
  const info = /^(?:学生姓名|姓名|考生姓名|考号|账号|学号|班级|学校|考试时间|提交时间|开始时间|结束时间|答题时间|用时|考试时长|题量|课程名称|考试成绩|作业成绩|作业时间|最终成绩|本次成绩|作答记录|IP地址|批阅人|教师评语|老师评语|教师批语|评语|批阅意见|得分|本题得分)(?=[：:\s\d]|$)/;
  const noise = /^(?:(?:AI\s*)?(?:讲解|解答|解析视频|助教|智能讲解)|返回(?:列表)?|收起(?:答案|解析)?|展开(?:答案|解析)?|智能分析|答题卡|重考|查看试卷详情|加入错题本|收藏|已收藏|上一题|下一题|查看答案|查看解析|查看原题|本题纠错|纠错|重新作答|重做|正确率|提交作业|返回顶部|[0-9]+(?:\.[0-9]+)?\s*分|共\s*\d+\s*题)$/i;
  const labels = '(?:我的答案|你的答案|您的答案|本人答案|学生答案|我的作答|考生答案|用户答案|正确答案|参考答案|标准答案|答案解析|试题解析|本题解析|题目解析|答案分析|解题思路|解析|记忆点|记忆口诀|速记)';
  const lineLabel = new RegExp('^('+labels+')(?:\\s*[:：]\\s*|\\s+|$)(.*)$');
  const splitLabel = new RegExp('([^\\n])(?=(?:正确答案|参考答案|标准答案|我的答案|您的答案|你的答案|答案解析|试题解析|记忆点)\\s*[:：])','g');
  const reference = /^(?:正确答案|参考答案|标准答案)$/;
  const personal = /^(?:我的答案|你的答案|您的答案|本人答案|学生答案|我的作答|考生答案|用户答案)$/;
  const recall = /^(?:记忆点|记忆口诀|速记)$/;
  const qnum = a => a ? +a : 0;
  const clean = s => s.replace(/[\u200b\ufeff\u00ad]/g,'').replace(/\s+/g,' ').trim();
  const safeTitle = s => {
    s=clean(s).replace(/^(?:试卷名称|考试名称|作业名称|测验名称)\s*[:：]\s*/,'');
    return !s || s.length>100 || s.includes(media) || info.test(s) || noise.test(s) ||
      /(?:^学习通$|^超星|^未命名$|^(?:考试|章节测验|作业|试卷|测验|测试|答题|练习)详情$|^(?:作业|考试|测验|练习|章节测验|试卷|测试)$|(?:姓名|学号|考号|学校|账号|班级|学生|用户|教师)[:：\s]|https?:\/\/|\d{8,}|@|[<>]|[?？]|正确答案|我的答案)/.test(s)
      ? '' : s;
  };
  function heading(s) {
    const m=typed.exec(s)||simple.exec(s);
    return m ? {n:qnum(m[1]),type:m[2],stem:m[3].replace(/^[(（]\s*\d+(?:\.\d+)?\s*分\s*[）)]\s*/,''),explicit:true} : null;
  }
  function titleOf(lines) {
    const head=lines.slice(0,40);
    for(let i=0;i<head.length;i++){
      if(heading(head[i])||section.test(head[i]))break;
      if(/^(?:第[一二三四五六七八九十百\d]+[章课节次]\s*)?(?:测试|练习|试卷|测验|作业|章节测验)\s*[-·第]?\s*[一二三四五六七八九十百\d]{1,5}(?:[次卷])?$/.test(head[i]))return safeTitle(head[i]);
      if(/^(?:试卷名称|考试名称|作业名称|测验名称)\s*[:：]/.test(head[i]))return safeTitle(head[i]);
      if(/^(?:考试|章节测验|作业|试卷|测验|测试|答题|练习)详情$/.test(head[i])&&head[i+1])
        return safeTitle(head[i+1]);
      if(i>0 && /^(?:题量|满分)[：:\s]/.test(head[i]))return safeTitle(head[i-1]);
    }
    return '';
  }
  function linesOf(text){
    return String(text||'').replace(/\r\n?|\u2028|\u2029/g,'\n').replace(splitLabel,'$1\n')
      .split('\n').map(clean).filter(Boolean).flatMap(s=>{
        const combined=/^(?:我的答案|您的答案|你的答案)\s*[:：]?\s*[A-Ha-h，,、 ]*(正确答案|标准答案|参考答案)\s*([A-Ha-h，,、 ]+)$/.exec(s);
        if(combined)return ['我的答案：',combined[1]+'：'+combined[2]];
        return s.replace(/^(正确答案|标准答案|参考答案|我的答案)([A-Ha-h]{1,8}|对|错|正确|错误|√|×)$/,'$1：$2');
      });
  }
  function parts(lines){
    let head=[],why=[],h=[],answers=[],bucket=head,finished=false;
    for(const s of lines){
      if(info.test(s)||noise.test(s)||/^[-—]{3,}$/.test(s)){
        if(bucket!==head)bucket=null;
        continue;
      }
      const label=lineLabel.exec(s);
      if(label){
        const [,k,v]=label;
        if(personal.test(k)){bucket=null;finished=true;}
        else if(reference.test(k)){
          bucket=[];answers.push(bucket);finished=true;
        }else if(recall.test(k))bucket=h;
        else bucket=why;
        if(v&&bucket)bucket.push(v);
      }else if(/^(?:答案|答题情况|作答结果|批改结果|答题记录|本题得分|正确率|我的得分|学生作答|老师点评)\s*[：:]/.test(s)){
        bucket=null;finished=true;
      }else if(bucket){
        if(finished&&/^(?:版权所有|Copyright|相关题目|其他题目|作业详情|考试详情|知识点[:：]|难易程度[:：]|难度[:：]|查看全部)/i.test(s))bucket=null;
        else bucket.push(s);
      }
    }
    return {head,why:why.join('\n'),h:h.join('\n'),answers:answers.map(a=>a.join('\n').trim()).filter(v=>v&&!/^(?:暂无(?:正确|参考|标准)?(?:答案)?|(?:答案)?未(?:公开|公布|显示|开放|给出)|暂不(?:公开|显示)|(?:老师|教师)?设置不可见|(?:答案)?略|参考教材|见课本|仅供参考|[-—]+)[。！!]*$/.test(v))};
  }
  // Match markers only at line/word boundaries. Preserve a second number in the stem.
  function choices(body){
    const stem=[],o=[],labels=[];
    let current=stem;
    const marker=/(?:^|\s)(?:[（(【]\s*([A-Za-zＡ-Ｚ])\s*[)）】]|([A-Ja-jＡ-Ｊ])[.．、:：)）]|([A-JＡ-Ｊ])$)/g;
    const spaced=body.some(s=>/^[AＡ]\s+\S/.test(s))&&body.some(s=>/^[BＢ]\s+\S/.test(s));
    for(let s of body){
      if(spaced)s=s.replace(/^([A-HＡ-Ｈ])\s+(?=\S)/,'$1. ');
      const matches=[...s.matchAll(marker)].filter(m=>m.index===0||m[1]||m[2]);
      if(!matches.length){current.push(s);continue}
      let i=0;
      for(const m of matches){
        const c=(m[1]||m[2]||m[3]).normalize('NFKC').toUpperCase();
        if(m.index>0 && !labels.length && c!=='A')continue;
        if(m.index>0 && c==='A' && !labels.length && matches.length<2)continue;
        const before=s.slice(i,m.index).trim();
        if(before)current.push(before);
        current=[];o.push(current);labels.push(c);
        i=m.index+m[0].length;
      }
      const rest=s.slice(i).trim();if(rest)current.push(rest);
    }
    return {q:clean(stem.join(' ')),o:o.map(x=>clean(x.join(' '))),labels:labels.join('')};
  }
  function judge(s){
    const key=clean(s).replace(/[。.!！]+$/,'').toLowerCase();
    return /^(对|正确|是|√|✓|✔|true|t)$/.test(key)?1:
      /^(错|错误|否|×|✕|✗|✘|false|f)$/.test(key)?-1:0;
  }
  function choiceKey(raw,o,isJudge){
    const key=clean(raw).replace(/\s*(?:本题)?得分\s*[:：]\s*[\d.]+\s*分?\s*$/,'').replace(/\s*[(（]?\d+(?:\.\d+)?\s*分[)）]?\s*$/,'').trim();
    if(isJudge&&judge(key)){
      const i=o.findIndex(v=>judge(v)===judge(key));
      return i<0?'':letters[i];
    }
    const exact=o.indexOf(key);
    if(exact>=0&&!/^[A-Ha-h]$/.test(key))return letters[exact];
    const annotated=/^([A-Ha-h])\s*[.．、:：]\s*(.+)$/.exec(key);
    if(annotated&&o[letters.indexOf(annotated[1].toUpperCase())]===annotated[2])return annotated[1].toUpperCase();
    const v=key.normalize('NFKC').toUpperCase().replace(/[\s、,;()【】\[\]，；]/g,'').replace(/[.。]$/,'');
    if(!/^[A-H]+$/.test(v)||new Set(v).size!==v.length||[...v].some(c=>letters.indexOf(c)>=o.length))return '';
    return [...v].sort().join('');
  }
  function row(entry,title){
    const {head,h,why,answers}=parts(entry.body);
    const isJudge=/判断|是非/.test(entry.type);
    const open=/填空|简答|问答|名词解释|论述|计算|分析|翻译/.test(entry.type);
    const multi=/多项|多选|不定项/.test(entry.type);
    const single=/单项|单选/.test(entry.type);
    const unsupported=/阅读理解|完形填空|配对|连线|材料题|综合|其他|其它/.test(entry.type);
    let {q,o,labels}=open?{q:clean(head.join(' ')),o:[],labels:''}:choices(head);
    const issues=[];
    if([...head,h,why,...answers].some(s=>s.includes(media)))issues.push('包含图片或公式，需核对内容');
    if(unsupported)issues.push('组合题需分题整理');
    if(!q)issues.push('题干不完整');
    if(isJudge && !o.length){o=['正确','错误'];labels='AB'}
    if(o.length||single||multi||entry.type==='选择题'){
      if(o.length<2||o.length>8||labels!==letters.slice(0,o.length)||o.some(x=>!x)||new Set(o).size!==o.length)
        issues.push('选项缺失、重复或顺序异常');
      if(isJudge&&o.length!==2)issues.push('判断题选项需核对');
    }
    const vals=[...new Set(answers.map(v=>o.length?choiceKey(v,o,isJudge):v))];
    let a=vals.length===1?vals[0]:'';
    if(!o.length&&(single||multi||entry.type==='选择题'))a='';
    if(!answers.length)issues.push('页面未显示正确答案或参考答案');
    else if(vals.length>1)issues.push('存在多个不同的参考答案');
    else if(!a)issues.push('答案与选项不匹配');
    else if((single||isJudge)&&a.length!==1)issues.push('单选或判断题答案不唯一');
    if(!entry.type&&!o.length&&!entry.explicit&&/^[A-H,，、\s]+$/.test(a))issues.push('无法确定题型或选项');
    if(q.length>6000||o.some(x=>x.length>3000)||a.length>12000||why.length>8000||h.length>3000)issues.push('内容过长，需核对题目边界');
    return {n:entry.n,g:title,q,o,a,h,why,issue:issues.join('；')};
  }
  function splitQuestions(lines,title,knownBlock=false){
    const rows=[];
    let current=null,type='',started=false;
    const explicitlyTyped=lines.some(s=>!!heading(s));
    const flush=()=>{if(current){rows.push(row(current,title));current=null}};
    const hasAnswers=lines.some(s=>lineLabel.test(s));
    for(let i=0;i<lines.length;i++){
      let s=lines[i],m=section.exec(s);
      if(m){
        flush();type=m[1];started=true;continue;
      }
      if(solitaryNumber.test(s)&&i+1<lines.length){
        const next=lines[i+1];
        if(heading(s+' '+next)){s+=' '+next;i++}
        else if(!explicitlyTyped&&type&&(!current||current.finished)&&/^\d+$/.test(s))s+='.';
      }
      let head=heading(s);
      if(!head&&!explicitlyTyped&&(started||knownBlock||hasAnswers)){
        const plain=numbered.exec(s);
        if(plain&&(!current||current.finished&&+plain[1]>current.n&&!/简答|论述|填空/.test(current.type))){
          head={n:+plain[1],type,stem:plain[2],explicit:false};
        }
      }
      if(head){
        flush();started=true;
        current={...head,n:head.n||rows.length+1,body:[],finished:false};
        if(head.stem)current.body.push(head.stem);
      }else if(current){
        current.body.push(s);
        if(lineLabel.test(s))current.finished=true;
      }
    }
    flush();
    if(!rows.length&&knownBlock&&hasAnswers)rows.push(row({type,n:1,body:lines,explicit:false},title));
    return rows;
  }
  function parse(text){
    const lines=linesOf(text);
    const title=titleOf(lines);
    return {title,rows:splitQuestions(lines,title)};
  }
  const containers='.questionLi,.question-item,.questionItem,.question_box,.question-box,.TiMu,.mark_item_li,.exam-question,.work-question,.subject-item,.question_wrap,.questionLiSection';
  // Only rendered nodes are traversed. No hidden fields, attributes containing
  // solutions, editor values, links, scripts, account data or cookie access.
  function rendered(doc){
    const root=doc.body,win=doc.defaultView;
    if(!root||!win)return {text:'',titles:[]};
    const buffer=[],titles=[];
    const skip=/^(SCRIPT|STYLE|NOSCRIPT|HEAD|TEMPLATE|META|INPUT|SELECT|OPTION|TEXTAREA|BUTTON|IFRAME|OBJECT|VIDEO|AUDIO|NAV|FOOTER)$/;
    let nodes=0;
    function walk(node,inBlock=false,pre=false){
      if(++nodes>180000)throw Error('页面过大，请分卷查看');
      if(node.nodeType===3){buffer.push(pre?node.nodeValue:node.nodeValue.replace(/[\t\n\r ]+/g,' '));return}
      if(node.nodeType!==1||skip.test(node.tagName)||node.hidden||node.getAttribute('aria-hidden')==='true')return;
      const style=win.getComputedStyle(node);
      if(style.display==='none'||style.visibility==='hidden'||style.visibility==='collapse'||style.opacity==='0'||style.contentVisibility==='hidden')return;
      if(node.tagName==='BR'){buffer.push('\n');return}
      if(node.matches('img,svg,math,canvas,mjx-container,.MathJax,.katex,.math-tex,[class*="mathquill"]')){
        if(!node.matches('[role="presentation"],.icon,.avatar,.headPic,.answerIcon,.rightIcon,.wrongIcon,.iconfont'))buffer.push(media);
        return;
      }
      const wrapper=!inBlock&&node.matches(containers);
      const block=wrapper||!/^inline|^contents/.test(style.display)||node.matches('.mark_name,.mark_answer,.answerCon,.answer_analysis,.analysisLi,.Zy_TItle,.Zy_ulTop li');
      if(wrapper)buffer.push('\n'+boundary+'\n');
      if(block)buffer.push('\n');
      const title=!inBlock&&!wrapper&&node.matches('.examName,.exam-name,.paperName,.workName,.work-title,.workTitle,.mark_title h2,.mark_title h3,.testTitle,h1');
      const start=buffer.length;
      const script=node.tagName==='SUP'?'^':node.tagName==='SUB'?'_':'';
      if(script)buffer.push(script+'{');
      const keep=/^(?:pre|break-spaces)/.test(style.whiteSpace);
      for(const child of node.childNodes)walk(child,inBlock||wrapper,keep);
      if(script)buffer.push('}');
      if(!block&&node.nextSibling&&node.matches('li span,li i,li b,li em')&&buffer.length===start+1&&/^[A-HＡ-Ｈ]$/.test(buffer[start]))buffer.push(' ');
      if(title&&titles.length<8)titles.push(safeTitle(buffer.slice(start).join('')));
      if(block)buffer.push('\n');
      if(wrapper)buffer.push('\n'+boundary+'\n');
    }
    walk(root);
    return {text:buffer.join(''),titles};
  }
  function scan(doc=document){
    const {text,titles}=rendered(doc);
    const chunks=text.split(boundary),flat=linesOf(chunks.join('\n'));
    const title=titleOf(flat)||titles.find(Boolean)||'';
    let rows=splitQuestions(flat,title);
    if(chunks.length>1){
      const wrapped=[];
      for(let i=1;i<chunks.length;i+=2){
        const lines=linesOf(chunks[i]);
        const entries=splitQuestions(lines,title,true);
        if(entries.length===1&&!lines.some(s=>heading(s)?.n||numbered.test(s)))entries[0].n=wrapped.length+1;
        wrapped.push(...entries);
      }
      if(wrapped.length>=rows.length)rows=wrapped;
    }
    return {title,rows};
  }
  globalThis.ShitiParser=Object.freeze({parse,scan});
})();
