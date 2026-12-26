using System;
using System.IO;
using System.Threading;
using System.Collections.Generic;
using System.Net;
using System.Net.Sockets;
using System.Net.NetworkInformation;
using System.Diagnostics;
using System.Net.Security;
using System.Security.Cryptography;
using System.Security.Authentication;
using System.Text;
using System.Web.Script.Serialization;

internal sealed class StudyClient : IDisposable {
    const int Port=45837, Max=12*1024*1024;
    const int Magic=0x53543331;
    static readonly byte[] EmptyHash=new byte[32];
    static readonly UTF8Encoding Utf8=new UTF8Encoding(false,true);
    readonly string path;
    readonly Action<string> callback;
    readonly object gate=new object();
    readonly AutoResetEvent wake=new AutoResetEvent(false);
    readonly Thread runner;
    bool enabled,connected,disposed;
    long last, nextDiscovery;
    Pair peer;
    Snapshot local;
    byte[] received=EmptyHash;
    TcpClient socket;
    SslStream stream;
    int current;
    string message="未连接手机";
    string previous="";
    static JavaScriptSerializer Json(){return new JavaScriptSerializer {MaxJsonLength=30*1024*1024,RecursionLimit=8};}
    static long Now(){return DateTimeOffset.UtcNow.ToUnixTimeMilliseconds();}
    static byte[] Hash(byte[] data){using(var h=SHA256.Create())return h.ComputeHash(data);}
    static bool Same(byte[] a,byte[] b){
        if(a==null || b==null || a.Length!=b.Length)return false;
        int d=0;
        for(int i=0;i<a.Length;i++)d|=a[i]^b[i];
        return d==0;
    }
    static IPAddress PrivateIp(string address){
        IPAddress ip;
        if(!IPAddress.TryParse(address,out ip)||ip.AddressFamily!=AddressFamily.InterNetwork||ip.ToString()!=address)
            throw new FormatException();
        byte[] b=ip.GetAddressBytes();
        if(address=="127.0.0.1"||b[0]==10||b[0]==172&&b[1]>=16&&b[1]<=31||b[0]==192&&b[1]==168)return ip;
        throw new FormatException();
    }
    sealed class Snapshot {
        public readonly byte[] body,hash;
        public Snapshot(string s) {
            body=Utf8.GetBytes(s);
            if(body.Length<1||body.Length>Max)throw new FormatException();
            hash=Hash(body);
        }
    }
    sealed class Pair {
        public readonly IPAddress ip;
        public readonly byte[] pin,secret;
        public readonly string code;
        public Pair(string value) {
            var parts=value.Trim().Split(':');
            if(parts.Length!=2 || !parts[0].StartsWith("S3@",StringComparison.Ordinal)||parts[1].Length!=64)throw new FormatException();
            ip=PrivateIp(parts[0].Substring(3));
            byte[] bytes=Convert.FromBase64String(parts[1].Replace('-','+').Replace('_','/'));
            if(bytes.Length!=48)throw new FormatException();
            pin=new byte[32];secret=new byte[16];
            Array.Copy(bytes,0,pin,0,32);Array.Copy(bytes,32,secret,0,16);
            code=value.Trim();
        }
        public Pair Move(string address){return new Pair("S3@"+address.Trim()+":"+code.Split(':')[1]);}
    }
    public StudyClient(string dir,Action<string> cb){
        path=Path.Combine(dir,"lan3.bin");
        callback=cb;
        try{
            if(File.Exists(path)){
                var lines=Utf8.GetString(ProtectedData.Unprotect(File.ReadAllBytes(path),null,DataProtectionScope.CurrentUser)).Split('\n');
                var p=new Pair(lines[0]);
                bool on=lines[1]=="1";long t=long.Parse(lines[2]);
                peer=p;enabled=on;last=t;
                message=enabled?"正在连接手机":"同步已暂停";
            }
        }catch(Exception){message="无法读取配对信息，请重新配对";}
        runner=new Thread(Run){Name="StudyLan",IsBackground=true};
        runner.Start();
    }
    void Store(Pair p,bool on,long timestamp){
        if(p==null){File.Delete(path);return;}
        Directory.CreateDirectory(Path.GetDirectoryName(path));
        string tmp=path+".new";
        byte[] raw=Utf8.GetBytes(p.code+"\n"+(on?"1":"0")+"\n"+timestamp);
        File.WriteAllBytes(tmp,ProtectedData.Protect(raw,null,DataProtectionScope.CurrentUser));
        if(File.Exists(path))File.Replace(tmp,path,null);else File.Move(tmp,path);
    }
    void Status(bool force){
        string state=(enabled?"1":"0")+(connected?"1":"0")+message;
        if(!force&&previous==state)return;
        previous=state;
        callback(Json().Serialize(new {
            type="status",platform="windows",enabled=enabled,connected=connected,
            paired=peer!=null,address=peer==null?"":peer.ip.ToString(),last=last,message=message
        }));
    }
    static string Field(Dictionary<string,object> d,string key){
        object o;
        return d.TryGetValue(key,out o)&&o is string?(string)o:"";
    }
    public void Request(string json){
        Dictionary<string,object> m;
        try{m=Json().Deserialize<Dictionary<string,object>>(json);}catch{return;}
        if(m==null||Field(m,"type")!="sync")return;
        string cmd=Field(m,"cmd"),code=Field(m,"code");
        lock(gate){
            if(disposed)return;
            try{
                switch(cmd){
                case "status":Status(true);return;
                case "publish":
                    var snap=new Snapshot(Field(m,"body"));
                    if(local!=null&&Same(snap.hash,local.hash))return;
                    local=snap;
                    if(!enabled)return;
                    break;
                case "pair":
                    var p=new Pair(code);
                    Store(p,true,0);peer=p;enabled=true;last=0;nextDiscovery=0;received=EmptyHash;
                    ResetConnection();message="正在验证手机配对";Status(true);break;
                case "address":
                    if(peer==null){message="请先输入手机配对码";Status(true);return;}
                    var moved=peer.Move(code);
                    Store(moved,true,last);peer=moved;enabled=true;
                    ResetConnection();message="正在连接新地址";Status(true);break;
                case "enable":
                    if(peer==null){message="请先输入手机配对码";Status(true);return;}
                    Store(peer,true,last);enabled=true;message="正在连接手机";Status(true);break;
                case "disable":
                    Store(peer,false,last);enabled=false;ResetConnection();received=EmptyHash;
                    message="同步已暂停";Status(true);return;
                case "reset":
                    Store(null,false,0);peer=null;enabled=false;last=0;received=EmptyHash;
                    ResetConnection();message="已移除本机配对";Status(true);return;
                case "now":
                    if(!enabled){Status(true);return;}
                    previous="";break;
                default:return;
                }
                wake.Set();
            }catch(FormatException){
                message=cmd=="publish"?"同步数据过大，请检查题库容量":cmd=="address"?"请输入手机的局域网 IPv4 地址":"配对码格式有误，请完整复制手机上的配对码";
                Status(true);
            }catch(Exception){
                message="无法保存配对信息，请检查本机存储";Status(true);
            }
        }
    }
    void ResetConnection(){
        current++;connected=false;
        var old=socket;socket=null;stream=null;
        if(old!=null)try{old.Close();}catch{}
    }
    public void Dispose(){
        lock(gate){
            disposed=true;
            ResetConnection();wake.Set();
        }
    }
    static byte[] Read(Stream s,int count){
        if(count<=0||count>Max)throw new InvalidDataException();
        var data=new byte[count];
        int n=0;
        while(n<count){int r=s.Read(data,n,count-n);if(r==0)throw new EndOfStreamException();n+=r;}
        return data;
    }
    static void Write(Stream s,byte[] buf){
        for(int pos=0;pos<buf.Length;pos+=32768)s.Write(buf,pos,Math.Min(32768,buf.Length-pos));
    }
    static byte[] IntBytes(int v){return BitConverter.GetBytes(IPAddress.HostToNetworkOrder(v));}
    static int ReadInt(Stream s){return IPAddress.NetworkToHostOrder(BitConverter.ToInt32(Read(s,4),0));}
    SslStream Open(Pair p,int epoch){
        var c=new TcpClient(AddressFamily.InterNetwork){NoDelay=true,ReceiveTimeout=7500,SendTimeout=7500};
        lock(gate){
            if(epoch!=current){c.Close();throw new OperationCanceledException();}
            socket=c;
        }
        var ar=c.BeginConnect(p.ip,Port,null,null);
        using(var wait=ar.AsyncWaitHandle) {
            if(!wait.WaitOne(2600))throw new TimeoutException();
            c.EndConnect(ar);
        }
        // The pairing data pins this particular app's self-signed leaf certificate.
        // Other certificates, including publicly trusted ones, are never accepted.
        var ssl=new SslStream(c.GetStream(),false,delegate(object sender,System.Security.Cryptography.X509Certificates.X509Certificate cert,
            System.Security.Cryptography.X509Certificates.X509Chain chain,SslPolicyErrors errors){
            return cert!=null&&Same(Hash(cert.GetRawCertData()),p.pin);
        });
        ssl.ReadTimeout=7500;ssl.WriteTimeout=7500;
        ssl.AuthenticateAsClient("study.shiti.invalid",null,SslProtocols.Tls12,false);
        if(!ssl.IsAuthenticated||!ssl.IsEncrypted||ssl.RemoteCertificate==null||
            !Same(Hash(ssl.RemoteCertificate.GetRawCertData()),p.pin))throw new AuthenticationException();
        lock(gate){if(epoch!=current)throw new OperationCanceledException();stream=ssl;}
        return ssl;
    }
    void Exchange(int epoch,Pair p,Snapshot snap,byte[] known,SslStream ssl){
        if(ssl==null)ssl=Open(p,epoch);
        using(var header=new MemoryStream()){
            Write(header,IntBytes(Magic));Write(header,p.secret);Write(header,snap.hash);Write(header,known);
            Write(ssl,header.ToArray());ssl.Flush();
        }
        int request=ssl.ReadByte();
        if(request!=0&&request!=1)throw new InvalidDataException();
        byte[] remote=Read(ssl,32);
        string body=null;
        if(!Same(remote,known)){
            byte[] bytes=Read(ssl,ReadInt(ssl));
            if(!Same(remote,Hash(bytes)))throw new InvalidDataException();
            body=Utf8.GetString(bytes);
        }
        if(request==1){Write(ssl,IntBytes(snap.body.Length));Write(ssl,snap.body);}
        Write(ssl,IntBytes(Magic));ssl.Flush();
        if(ReadInt(ssl)!=Magic)throw new InvalidDataException();
        lock(gate){
            if(current!=epoch||disposed)return;
            if(body!=null){
                callback(Json().Serialize(new{type="data",body=body}));
                received=remote;
            }
            bool moved=!p.ip.Equals(peer.ip);
            if(moved)peer=p;
            if(moved||!connected||Now()-last>60000)try{Store(peer,true,Now());}catch{}
            last=Now();connected=true;message="与手机同步中";
            Status(moved||body!=null||request==1);
        }
    }
    // A single subnet-local Shiti discovery datagram per eligible interface, only
    // after an established association goes offline. Never scan hosts or ports.
    List<IPAddress> Discover(Pair p,int epoch){
        var found=new List<IPAddress>();
        try{
            foreach(var nic in NetworkInterface.GetAllNetworkInterfaces()){
                lock(gate){if(current!=epoch||disposed)return found;}
                if(nic.OperationalStatus!=OperationalStatus.Up||
                    (nic.NetworkInterfaceType!=NetworkInterfaceType.Ethernet&&nic.NetworkInterfaceType!=NetworkInterfaceType.Wireless80211))continue;
                string name=(nic.Name+" "+nic.Description).ToLowerInvariant();
                if(name.Contains("virtual")||name.Contains("vpn")||name.Contains("tunnel")||name.Contains("wintun")||name.Contains("vethernet")||name.Contains("tap-windows"))continue;
                var props=nic.GetIPProperties();
                if(props.GatewayAddresses.Count==0)continue;
                foreach(var a in props.UnicastAddresses){
                    if(a.Address.AddressFamily!=AddressFamily.InterNetwork||a.IPv4Mask==null||IPAddress.IsLoopback(a.Address))continue;
                    try{
                        PrivateIp(a.Address.ToString());
                        byte[] src=a.Address.GetAddressBytes(),mask=a.IPv4Mask.GetAddressBytes(),bcast=new byte[4];
                        if(mask[0]!=255||mask[1]!=255||mask[3]>=254)continue;
                        for(int k=0;k<4;k++)bcast[k]=(byte)(src[k]|~mask[k]);
                        using(var sender=new UdpClient(new IPEndPoint(a.Address,0))){
                            sender.EnableBroadcast=true;
                            sender.Ttl=1;
                            string nonce=Guid.NewGuid().ToString("N");
                            byte[] msg=Encoding.ASCII.GetBytes("SHITI3-DISCOVER "+nonce);
                            sender.Send(msg,msg.Length,new IPEndPoint(new IPAddress(bcast),Port));
                            var watch=Stopwatch.StartNew();
                            while(watch.ElapsedMilliseconds<750&&found.Count<3){
                                int ms=Math.Max(10,750-(int)watch.ElapsedMilliseconds);
                                if(!sender.Client.Poll(ms*1000,SelectMode.SelectRead))break;
                                var from=new IPEndPoint(IPAddress.Any,0);
                                byte[] bytes=sender.Receive(ref from);
                                if(bytes.Length>80||from.Port!=Port||from.Address.Equals(p.ip)||found.Contains(from.Address)
                                    ||Encoding.ASCII.GetString(bytes)!="SHITI3-HERE "+nonce)continue;
                                byte[] remote=from.Address.GetAddressBytes();
                                bool match=true;
                                for(int i=0;i<4;i++)if((remote[i]&mask[i])!=(src[i]&mask[i]))match=false;
                                if(match)found.Add(PrivateIp(from.Address.ToString()));
                            }
                        }
                    }catch(Exception){}
                    if(found.Count>=3)return found;
                }
            }
        }catch(Exception){}
        return found;
    }
    bool TryDiscover(int epoch,Pair p,Snapshot snap,byte[] known){
        lock(gate){
            if(current!=epoch||disposed||!enabled||last==0||IPAddress.IsLoopback(p.ip)||Now()<nextDiscovery)return false;
            nextDiscovery=Now()+60000;
            if(socket!=null)try{socket.Close();}catch{}
            stream=null;
        }
        foreach(var candidate in Discover(p,epoch)){
            try{
                Exchange(epoch,p.Move(candidate.ToString()),snap,known,null);
                return true;
            }catch{
                lock(gate){
                    if(current!=epoch||disposed)return false;
                    if(socket!=null)try{socket.Close();}catch{}
                    stream=null;
                }
            }
        }
        return false;
    }
    void Run(){
        int delay=0;
        while(true){
            wake.WaitOne(delay);
            int epoch;Pair p;Snapshot snap;byte[] known;SslStream ssl;
            lock(gate){
                if(disposed)return;
                if(!enabled||peer==null||local==null){delay=Timeout.Infinite;continue;}
                epoch=current;p=peer;snap=local;known=received;ssl=stream;
            }
            try{
                Exchange(epoch,p,snap,known,ssl);delay=3000;
            }catch(Exception ex){
                if(TryDiscover(epoch,p,snap,known)){delay=3000;continue;}
                lock(gate){
                    if(epoch!=current){delay=0;continue;}
                    ResetConnection();
                    message=(ex is AuthenticationException||ex is InvalidDataException)?
                        "配对校验未通过，请核对手机地址与配对码":"等待手机上线，请确认同一局域网及手机地址";
                    Status(false);delay=5000;
                }
            }
        }
    }
}
