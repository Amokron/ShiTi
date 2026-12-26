using System;
using System.IO;
using System.Diagnostics;
using System.Net;
using System.Net.Sockets;
using System.Threading;
using System.Text;
using System.Security.Cryptography;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;
using System.Collections.Generic;
[assembly:System.Reflection.AssemblyTitle("拾题 · 本地解析")]
[assembly:System.Reflection.AssemblyVersion("3.1.0.0")]
internal static class LocalModel {
    static readonly string Root=AppDomain.CurrentDomain.BaseDirectory;
    static readonly string Models=Path.Combine(Root,"models");
    static readonly string Ollama=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","Ollama","ollama.exe");
    static readonly string Status=Path.Combine(Root,"服务状态.txt");
    const string Host="127.0.0.1:19638";
    static readonly string Prefix=Tag();
    static string Tag(){
       using(var s=SHA256.Create())return @"Local\ShitiOllama."+BitConverter.ToString(s.ComputeHash(Encoding.UTF8.GetBytes(Root.ToLowerInvariant()))).Replace("-","").Substring(0,20);
    }
    static int Report(int code,string info){
       try{File.WriteAllText(Status,DateTime.Now.ToString("yyyy-MM-dd HH:mm:ss")+"  "+info+"\r\n",Encoding.UTF8);}catch{}
       return code;
    }
    [DllImport("kernel32.dll",CharSet=CharSet.Unicode)] static extern IntPtr CreateJobObject(IntPtr attr,string name);
    [DllImport("kernel32.dll")] static extern bool SetInformationJobObject(IntPtr job,int type,IntPtr data,uint size);
    [DllImport("kernel32.dll")] static extern bool AssignProcessToJobObject(IntPtr job,IntPtr proc);
    [DllImport("kernel32.dll")] static extern bool CloseHandle(IntPtr handle);
    static IntPtr ChildGroup(Process p){
       // Keep only this launcher's model server and child runners together for cleanup.
       IntPtr job=CreateJobObject(IntPtr.Zero,null);
       if(job==IntPtr.Zero)return job;
       const int size=144;
       var info=Marshal.AllocHGlobal(size);
       try {
          Marshal.Copy(new byte[size],0,info,size);
          Marshal.WriteInt32(info,16,0x2000);
          if(SetInformationJobObject(job,9,info,size)&&AssignProcessToJobObject(job,p.Handle))return job;
          CloseHandle(job);return IntPtr.Zero;
       }finally{Marshal.FreeHGlobal(info);}
    }
    static bool IsIdle(){
       try{
          var req=(HttpWebRequest)WebRequest.Create("http://"+Host+"/api/ps");
          req.AllowAutoRedirect=false;req.Proxy=null;req.Timeout=3000;req.ReadWriteTimeout=3000;
          using(var resp=req.GetResponse())using(var reader=new StreamReader(resp.GetResponseStream())){
             var o=new JavaScriptSerializer().Deserialize<Dictionary<string,object[]>>(reader.ReadToEnd());
             return o["models"].Length==0;
          }
       }catch{return false;}
    }
    static int Main(){
       try{
#if STOP
          EventWaitHandle e;
          if(EventWaitHandle.TryOpenExisting(Prefix+".stop",out e)){using(e)e.Set();}
          return 0;
#else
          bool own;
          using(var m=new Mutex(false,Prefix+".launch",out own)){
             if(!own)return 0;
             using(var stop=new EventWaitHandle(false,EventResetMode.ManualReset,Prefix+".stop")){
                if(!File.Exists(Ollama))return Report(2,"未找到本机 Ollama。请先安装 Ollama。");
                if(!File.Exists(Path.Combine(Models,@"manifests\registry.ollama.ai\library\shiti-qwen3\4b")))return Report(3,"未找到拾题专用模型。请保留本地解析文件夹。");
                using(var s=new Socket(AddressFamily.InterNetwork,SocketType.Stream,ProtocolType.Tcp)){
                   try{s.ExclusiveAddressUse=true;s.Bind(new IPEndPoint(IPAddress.Loopback,19638));}
                   catch(SocketException){return Report(4,"本机 19638 端口被占用。未启动其他实例。");}
                }
                var psi=new ProcessStartInfo(Ollama,"serve"){WorkingDirectory=Root,UseShellExecute=false,RedirectStandardError=true,RedirectStandardOutput=true,CreateNoWindow=true,WindowStyle=ProcessWindowStyle.Hidden};
                var env=psi.EnvironmentVariables;
                env["OLLAMA_HOST"]=Host;env["OLLAMA_MODELS"]=Models;
                env["OLLAMA_NO_CLOUD"]="1";env["OLLAMA_NOHISTORY"]="1";
                env["OLLAMA_CONTEXT_LENGTH"]="4096";env["OLLAMA_NUM_PARALLEL"]="1";env["OLLAMA_KEEP_ALIVE"]="3m";
                env["OLLAMA_DEBUG"]="false";env["OLLAMA_DEBUG_LOG_REQUESTS"]="false";
                env["OLLAMA_ORIGINS"]="chrome-extension://ngoomfegjcgphlidofnlaafjophbgdne";
                using(var p=Process.Start(psi)){
                   p.BeginOutputReadLine();p.BeginErrorReadLine();var job=ChildGroup(p);
                   try{
                      Report(0,"正在启动拾题解析服务。仅监听 "+Host+"。");
                      int empty=0;
                      while(!stop.WaitOne(1000)){
                         if(p.HasExited)return Report(5,"解析服务已退出。请检查 Ollama 或端口。");
                         if(++empty%30!=0)continue;
                         bool idle=IsIdle();
                         if(!idle)empty=0;
                         if(empty>=1200)return Report(0,"解析服务空闲，已自动退出。");
                         Report(0,"拾题解析服务正在运行。仅监听 "+Host+"。");
                      }
                      return Report(0,"拾题解析服务已停止。");
                   }finally{
                      if(job!=IntPtr.Zero)CloseHandle(job);
                      if(!p.HasExited&&!p.WaitForExit(600)){try{p.Kill();}catch{}}
                   }
                }
             }
          }
#endif
       }catch(Exception e){return Report(6,"服务未启动，请检查本机环境。"+e.GetType().Name);}
    }
}
