using System;
using System.IO;
using System.IO.Pipes;
using System.Threading;
using System.Threading.Tasks;
using System.Security.Principal;
using System.Runtime.InteropServices;
using System.Reflection;

[assembly: AssemblyTitle("拾题 · Edge 导入桥")]
[assembly: AssemblyVersion("3.1.0.0")]

internal static class EdgeHost {
    static readonly string Root=Directory.GetParent(AppDomain.CurrentDomain.BaseDirectory.TrimEnd(Path.DirectorySeparatorChar)).FullName;
    static readonly string App=Path.Combine(Root,"拾题.exe");
    static string AI { get { return Path.GetFullPath(Path.Combine(Root,@"..\本地解析\启动解析.exe")); } }

    [STAThread]
    static int Main(string[] args){
        string reply;
        try {
            if(args.Length==0||(args[0]!=EdgeProtocol.Origin&&args[0]!=EdgeProtocol.Origin.TrimEnd('/'))) 
                reply=EdgeProtocol.Error("未授权的扩展来源。");
            else{
                string json=EdgeProtocol.Read(Console.OpenStandardInput(),EdgeProtocol.MaxInput);
                bool enrich;
                string cmd=EdgeProtocol.Check(json,out enrich);
                if(cmd=="ping"){
                    reply=File.Exists(App)?EdgeProtocol.Encode(new{ok=true,version="3.1"}):EdgeProtocol.Error("没有找到拾题.exe，请解压整个 Windows 文件夹。");
                }else if(cmd=="startAI"){
                    if(!File.Exists(AI))reply=EdgeProtocol.Error("未找到本地解析组件，请检查 Windows 同级的「本地解析」文件夹。");
                    else{ Launch(AI,0); reply=EdgeProtocol.Encode(new{ok=true}); }
                }else reply=Import(json,enrich);
            }
        }catch(FormatException ex){reply=EdgeProtocol.Error(ex.Message);}
         catch(COMException){reply=EdgeProtocol.Error("无法唤起应用，请先从拾题 3.1 目录手动启动对应程序。");}
         catch(Exception){reply=EdgeProtocol.Error("与拾题的连接中断，请确认应用已启动并重新尝试。");}
        try{EdgeProtocol.Write(Console.OpenStandardOutput(),reply,EdgeProtocol.MaxOutput);return 0;}
        catch{ return 1; }
    }
    // Dispatch through the desktop's shell, which owns the app independently of
    // the browser's short-lived one-request native messaging process.
    static void Launch(string exe,int show){
        dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("Shell.Application"));
        dynamic windows=shell.Windows();
        object loc=null,root=null;
        int handle;
        dynamic desktop=windows.FindWindowSW(ref loc,ref root,8,out handle,1); // SWC_DESKTOP, SWFO_NEEDDISPATCH
        if(desktop==null)throw new COMException();
        dynamic explorer=desktop.Document.Application;
        explorer.ShellExecute(exe,"",Path.GetDirectoryName(exe),"open",show);
    }
    static string Import(string json,bool enrich){
        if(!File.Exists(App))return EdgeProtocol.Error("没有找到拾题.exe，请解压整个 Windows 文件夹。");
        bool opened;
        EventWaitHandle existing;
        opened=EventWaitHandle.TryOpenExisting(EdgeProtocol.Gate,out existing);
        if(opened)existing.Dispose();
        else Launch(App,enrich?4:1);
        using(var pipe=new NamedPipeClientStream(".",EdgeProtocol.PipeName,PipeDirection.InOut,PipeOptions.Asynchronous,TokenImpersonationLevel.Identification)){
            try{pipe.Connect(opened?6200:22000);}
            catch(TimeoutException){return EdgeProtocol.Error(opened?"未能连接拾题 3.1。若旧版正在运行，请先关闭旧版，再打开 3.1 重试。":"拾题启动超时，请先双击 Windows 文件夹内的拾题.exe 再重试。");}
            if(!EdgeProtocol.IsPeer(pipe,false,App))return EdgeProtocol.Error("正在运行的拾题与扩展连接目录不同，请关闭其他版本后重试。");
            var exchange=Task.Run(delegate{
                EdgeProtocol.Write(pipe,json,EdgeProtocol.MaxInput);
                return EdgeProtocol.Read(pipe,EdgeProtocol.MaxOutput);
            });
            if(!exchange.Wait(30000))return EdgeProtocol.Error("等待结果超时，请先在拾题中检查本批次是否已入库。");
            return exchange.Result;
        }
    }
}
