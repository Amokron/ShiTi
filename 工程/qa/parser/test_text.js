'use strict';
require('../../../Edge扩展/parser.js');
const assert=require('node:assert/strict');
const parse=t=>ShitiParser.parse(t).rows;
const check=(name,t,ex)=>{
 const rows=parse(t);
 try{
  assert.equal(rows.length,ex.length);
  rows.forEach((r,i)=>{
   for(const [k,v] of Object.entries(ex[i]))assert.deepEqual(k==='issue'?!!r.issue:r[k],v);
  })
 } catch(e){console.log(name,rows);throw e}
};
check('category + untyped','一、单选题（共2题）\n1. 甲？\nA. 甲\nB. 乙\n正确答案 B\n2. 2+2=?\nA. 4\nB. 5\n我的答案：B 正确答案：A 5分',[{a:'B',issue:false},{a:'A',issue:false}]);
check('compact','1. (单选题, 5.0 分) 东西方向？ A. 东西 B. 南北 我的答案：A 正确答案：A',[{q:'东西方向？',a:'A',o:['东西','南北'],issue:false}]);
check('blank','1. (填空题, 2分)\n地球有几个卫星？\n我的答案:3\n正确答案：\n1\n本题得分：0分\n老师评语：答错了',[{a:'1',issue:false}]);
check('multi','14. 【多项选择题】以下是？\nＡ、甲 Ｂ、乙 Ｃ、丙 Ｄ、丁\n正确答案：Ｄ，Ａ\n我的答案：B\n答案解析：示例\n第二行\n记忆点：提示',[{a:'AD',o:['甲','乙','丙','丁'],why:'示例\n第二行',h:'提示',issue:false}]);
check('reversed judge','2 【判断题】地球为球形。\nA、错误\nB、正确\n我的答案：A\n正确答案：√',[{a:'B',issue:false}]);
check('malformed','1 (多选题) 第一题\nA. 甲\nC.丙\n正确答案:A\n2. (单选题) 第二题\nA.甲 B.乙\n标准答案:A\n正确答案:B',[{issue:true},{issue:true}]);
check('unsupported','1.【连线题】请连线\n参考答案：略',[{issue:true}]);
check('privacy','1.【简答题】题干？\n我的答案：错\n标准答案：对\n学号：00000\n姓名：某同学\n教师评语：好\n作答时间：12:30',[{a:'对',issue:false}]);
check('no answer','1. 【判断题】测试\n我的答案：对\n答案解析：解释',[{a:'',issue:true}]);
check('option table','1\n【单选题】\n 5+2?\nA\n7\nB\n6\n正确答案：A',[{a:'A',o:['7','6'],issue:false}]);
check('placeholder','1.【简答题】简述原因。\n正确答案：暂无参考答案',[{a:'',issue:true}]);
check('no labels','1.【多选题】以下是？\nA 甲\nB 乙\nC 丙\n我的答案 A\n正确答案 AC',[{a:'AC',o:['甲','乙','丙'],issue:false}]);
check('compact answer','1.【单选题】测试？\nA.正确\nB.错误\n我的答案B正确答案A',[{a:'A',issue:false}]);
check('missing options','1.【单选题】测试？\n正确答案：A',[{a:'',issue:true}]);
check('preamble','1. [单选题]（2分）题干\nA、1\nB、2\n正确答案：A',[{q:'题干',a:'A',issue:false}]);
check('essay list','1. (简答题) 说明。\n参考答案：\n1. 甲\n2. 乙\n我的答案：...\n2. (简答题) 再说明。\n参考答案：丙',[{a:'1. 甲\n2. 乙',issue:false},{a:'丙',issue:false}]);
console.log('PASS synthetic text cases')
check('fractions','1. (单选题) 选取分数\nA.\n3/4\nB.\n1/2\n正确答案：A得分：5分',[{a:'A',o:['3/4','1/2'],issue:false}]);
assert.equal(ShitiParser.parse('测试1\n1. (判断题) 题干\n正确答案：对').title,'测试1');
