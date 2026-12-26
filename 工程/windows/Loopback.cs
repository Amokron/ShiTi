using System;
using System.Net;
using System.Net.Sockets;
using System.Threading;
using System.Text;
using System.IO;
using System.Diagnostics;
using System.Collections.Generic;
using Microsoft.Win32;

internal sealed partial class StudyWindow {

    const string Caller="chrome-extension://ngoomfegjcgphlidofnlaafjophbgdne";
    const int LocalPort=19639;
    static string ReadLink(){
        string dir=AppDomain.CurrentDomain.BaseDirectory;
        string host=Path.Combine(dir,@"lib\cn.shiti.study.importer.json");
        string stored=Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Edge\NativeMessagingHosts\"+EdgeProtocol.Host,"","") as string;
        if(!string.Equals(host,stored,StringComparison.OrdinalIgnoreCase))return null;
        string file=Path.GetFullPath(Path.Combine(dir,@"..\Edge扩展\link.json"));
        if(!File.Exists(file))return null;
        string key=EdgeProtocol.Parse(File.ReadAllText(file))["token"] as string;
        return key!=null&&key.Length==44?key:null;
    }
    void StartFallback(){
        if(qa)return;
        try{
            if(ReadLink()==null)return;
            var local=new TcpListener(IPAddress.Loopback,LocalPort);
            local.ExclusiveAddressUse=true;
            local.Start(3);
            FormClosed+=delegate{local.Stop();};
            new Thread((ThreadStart)delegate{
                while(!edgeClosed){
                    try{using(var client=local.AcceptTcpClient()){
                        client.ReceiveTimeout=3000;client.SendTimeout=3500;
                        using(var ns=client.GetStream())HandleBrowser(ns);
                    }}catch(Exception){if(edgeClosed)break;}
                }
            }){IsBackground=true,Name="EdgeLocalImport"}.Start();
        }catch(Exception){}
    }
    static void Respond(Stream ns,string json){
        var content=EdgeProtocol.Utf8.GetBytes(json);
        string head="HTTP/1.1 200 OK\r\nContent-Type: application/json; charset=utf-8\r\nAccess-Control-Allow-Origin: "+Caller+
           "\r\nAccess-Control-Allow-Headers: content-type,x-shiti-link\r\nAccess-Control-Allow-Methods: POST, OPTIONS\r\nCache-Control: no-store\r\nConnection: close\r\nContent-Length: "+content.Length+"\r\n\r\n";
        var bytes=Encoding.ASCII.GetBytes(head);ns.Write(bytes,0,bytes.Length);ns.Write(content,0,content.Length);
    }
    void HandleBrowser(NetworkStream ns){
        var start=DateTime.UtcNow;int last=0;
        var sb=new StringBuilder();
        while(sb.Length<16384){
            int b=ns.ReadByte();if(b<0||(DateTime.UtcNow-start).TotalSeconds>4)return;
            sb.Append((char)b);last=(last<<8)|b;
            if(last==0x0d0a0d0a)break;
        }
        if(last!=0x0d0a0d0a)return;
        string[] lines=sb.ToString().Split(new[]{"\r\n"},StringSplitOptions.RemoveEmptyEntries);
        var headers=new Dictionary<string,string>(StringComparer.OrdinalIgnoreCase);
        for(int i=1;i<lines.Length;i++){
            int colon=lines[i].IndexOf(':');if(colon<=0)return;
            headers.Add(lines[i].Substring(0,colon),lines[i].Substring(colon+1).Trim());
        }
        if(headers["Host"]!="127.0.0.1:"+LocalPort||headers["Origin"]!=Caller||headers.ContainsKey("Transfer-Encoding"))return;
        if(lines[0]=="OPTIONS /study HTTP/1.1"){Respond(ns,"{}");return;}
        if(lines[0]!="POST /study HTTP/1.1"||headers["Content-Type"]!="application/json")return;
        var key=ReadLink();if(key==null||headers["X-Shiti-Link"]!=key)return;
        int size;if(!int.TryParse(headers["Content-Length"],out size)||size<2||size>EdgeProtocol.MaxInput)return;
        var bytes=new byte[size];
        for(int i=0;i<size;){int n=ns.Read(bytes,i,size-i);if(n==0||(DateTime.UtcNow-start).TotalSeconds>10)return;i+=n;}
        bool enrich;
        string data=EdgeProtocol.Utf8.GetString(bytes);
        string cmd=EdgeProtocol.Check(data,out enrich);
        switch(cmd){
            case "ping": Respond(ns,EdgeProtocol.Encode(new{ok=true,version="3.1"}));break;
            case "import": Respond(ns,DispatchImport(data,enrich));break;
            case "startAI":
                string path=Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,@"..\本地解析\启动解析.exe"));
                if(!File.Exists(path)){Respond(ns,EdgeProtocol.Error("未找到本机解析组件"));break;}
                Process.Start(new ProcessStartInfo(path){WorkingDirectory=Path.GetDirectoryName(path),UseShellExecute=false,CreateNoWindow=true}).Dispose();
                Respond(ns,EdgeProtocol.Encode(new{ok=true}));break;
        }
    }
}