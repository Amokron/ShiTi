from pathlib import Path
"""Disposable local TLS peer for the Windows transport."""
from fixtures_lan import ssl,socket,subprocess,threading,tempfile,base64,struct,hashlib,serialization,root,priv,cert,token,pin,read
def run():
    prev=bytes(32)
    for i in [1,2]:
        sock,_=srv.accept()
        with ctx.wrap_socket(sock,server_side=True) as c:
            for j in ([1,1,2] if i==1 else [3]):
                assert read(c,4)==b'ST31'
                assert read(c,16)==token
                wanted=read(c,32);known=read(c,32)
                body=('测'*80000+str(j)).encode('utf8')
                sig=hashlib.sha256(body).digest()
                c.sendall(bytes([int(prev!=wanted)])+sig+(struct.pack('>i',len(body))+body if sig!=known else b''))
                if prev!=wanted:
                    new=read(c,struct.unpack('>i',read(c,4))[0])
                    assert hashlib.sha256(new).digest()==wanted
                    assert new.decode('utf8')=='题'*90000+['','2','3'][[1,2,3].index(run.counter)]
                    run.counter+=1
                    prev=wanted
                assert read(c,4)==b'ST31'
                c.sendall(b'ST31')
    run.passed=True
run.counter=1;run.passed=False
with tempfile.TemporaryDirectory(dir=root) as td:
    d=Path(td)
    exe=d/'harness.exe'
    subprocess.run([r'C:\Windows\Microsoft.NET\Framework64\v4.0.30319\csc.exe','/nologo','/codepage:65001','/reference:System.Web.Extensions.dll','/reference:System.Security.dll','/out:'+str(exe),str(root/'StudyClient.cs'),str(root/'TransportHarness.cs')],check=True)
    (d/'bundle.pem').write_bytes(cert.public_bytes(serialization.Encoding.PEM)+priv.private_bytes(serialization.Encoding.PEM,serialization.PrivateFormat.PKCS8,serialization.NoEncryption()))
    ctx=ssl.SSLContext(ssl.PROTOCOL_TLS_SERVER)
    ctx.load_cert_chain(str(d/'bundle.pem'))
    ctx.minimum_version=ssl.TLSVersion.TLSv1_2
    ctx.set_ciphers('ECDHE-RSA-AES128-GCM-SHA256:ECDHE-RSA-AES256-GCM-SHA384')
    with socket.socket(socket.AF_INET,socket.SOCK_STREAM) as srv:
        srv.bind(('127.0.0.1',45837));srv.listen()
        t=threading.Thread(target=run,daemon=True);t.start()
        r=subprocess.run([str(exe),str(d)],input='S3@127.0.0.1:'+base64.urlsafe_b64encode(pin+token).decode('ascii')+'\n',text=True,timeout=32)
        t.join(2);assert run.passed and r.returncode==0 and not (d/'lan3.bin').exists()
print('PASS authenticated loopback TLS 1.2 / UTF-8 / dedupe / persistent opt-in')
