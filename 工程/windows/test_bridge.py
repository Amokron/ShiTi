"""Exercise isolated Windows native host without any registry writes. Build with -ImportFixture first."""
from pathlib import Path
import struct, json, subprocess, time, uuid, sys
ROOT=Path(__file__).resolve().parent/'import-bin'
HOST=ROOT/'lib/ShitiEdge.exe'
QA=ROOT/'qa'
ORIGIN='chrome-extension://ngoomfegjcgphlidofnlaafjophbgdne/'
def run(o,origin=ORIGIN):
 data=o if isinstance(o, bytes) else json.dumps(o,ensure_ascii=False).encode('utf8')
 p=subprocess.run([str(HOST),origin,'--parent-window=0'],input=struct.pack('<I',len(data))+data,capture_output=True,timeout=60,creationflags=subprocess.CREATE_NO_WINDOW)
 assert p.returncode==0,p.stderr
 assert struct.unpack('<I',p.stdout[:4])[0]==len(p.stdout)-4
 return json.loads(p.stdout[4:])
def stop():
 if not (QA/'bridge.pid').exists():return
 pid=int((QA/'bridge.pid').read_text().strip())
 (QA/'stop.flag').touch()
 for i in range(40):
  if not (QA/'stop.flag').exists(): (QA/'bridge.pid').unlink();time.sleep(.5);return
  time.sleep(.15)
 (QA/'stop.flag').unlink(missing_ok=True)
 raise RuntimeError('QA listener did not respond. Check pid '+str(pid))
def cases():
 assert HOST.exists()
 assert run({'cmd':'ping'})=={'ok':True,'version':'3.1'}
 assert not run({'cmd':'ping'},'chrome-extension://example/')['ok']
 for o in [b'{',{}, {'cmd':'bad'}, {'cmd':'import','subject':'   ','rows':[1]}, {'cmd':'import','subject':'x','rows':[]}, {'cmd':'import','subject':'x','rows':[{}]*501}, {'cmd':'import','subject':'x','rows':[{}]}, b'X'*(4194305)]:
  assert not run(o)['ok']
 print('PASS ping, origin, commands, framing, invalid input and size limit')
 q="测试');window.shitiImport=undefined;//\n</script>汉字\t\u2028\u2029😀"
 row={'q':q,'a':'A','o':['123','4'],'g':'单元测试','why':"'\" /"}
 batch={'cmd':'import','subject':'单元测试'+uuid.uuid4().hex[:12],'rows':[row]}
 reply=run(batch);print('First batch',reply)
 assert reply['ok'] and reply['added']==1
 if '--real' not in sys.argv:
  assert reply['first']==q and reply['echo']==batch['subject']
 p0=(QA/'bridge.pid').read_text()
 time.sleep(1)
 reply=run(batch); print('Same batch',reply)
 assert reply['ok'] and reply['skipped']==1
 assert p0==(QA/'bridge.pid').read_text()
 if '--real' not in sys.argv:
  large={**batch,'rows':[{**row,'q':str(i)+'数学'*1300} for i in range(500)]}
  reply=run(large);print('Large batch',reply)
  assert reply['ok'] and reply['added']==500
 stop()
 reply=run(batch)
 print('Reload',reply)
 assert reply['ok'] and reply['skipped']==1
 stop()
 print('PASS cold launch, warm launch, duplicate batch, relaunch and persistent storage')
if __name__=='__main__':
 try:cases()
 finally:
  if (QA/'bridge.pid').exists():stop()


