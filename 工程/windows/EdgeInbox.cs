using System;
using System.IO;
using System.IO.Pipes;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Threading;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;
using System.Windows.Forms;

internal sealed partial class StudyWindow {
    bool edgeStarted;
    volatile bool edgeClosed;
    NamedPipeServerStream inbox;
    void StartInbox(){
        if(edgeStarted)return;
        edgeStarted=true;
        StartFallback();
        FormClosed+=delegate{
            edgeClosed=true;
            var current=Interlocked.Exchange(ref inbox,null);
            if(current!=null)current.Dispose();
        };
        new Thread(InboxLoop){Name="ShitiEdge",IsBackground=true}.Start();
    }
    static PipeSecurity Access(){
        var security=new PipeSecurity();
        security.SetAccessRuleProtection(true,false);
        security.AddAccessRule(new PipeAccessRule(new SecurityIdentifier(WellKnownSidType.NetworkSid,null),PipeAccessRights.FullControl,AccessControlType.Deny));
        security.AddAccessRule(new PipeAccessRule(WindowsIdentity.GetCurrent().User,PipeAccessRights.FullControl,AccessControlType.Allow));
        return security;
    }
    void InboxLoop(){
        string trusted=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"lib",EdgeProtocol.BridgeFile);
        while(!edgeClosed){
            try{
                using(var pipe=new NamedPipeServerStream(EdgeProtocol.PipeName,PipeDirection.InOut,1,PipeTransmissionMode.Byte,PipeOptions.Asynchronous,65536,65536,Access())){
                    Interlocked.Exchange(ref inbox,pipe);
                    if(edgeClosed)return;
                    pipe.WaitForConnection();
                    if(edgeClosed)return;
                    using(var stop=new System.Threading.Timer(delegate(object _) {try{pipe.Dispose();}catch{}},null,35000,Timeout.Infinite)){
                        if(!EdgeProtocol.IsPeer(pipe,true,trusted))continue;
                        string response;
                        try{
                            string input=EdgeProtocol.Read(pipe,EdgeProtocol.MaxInput);
                            bool enrich;
                            if(EdgeProtocol.Check(input,out enrich)!="import")response=EdgeProtocol.Error("此处仅接受导入请求。");
                            else response=DispatchImport(input,enrich);
                        }catch(FormatException ex){ response=EdgeProtocol.Error(ex.Message); }
                        catch(Exception){ response=EdgeProtocol.Error("拾题未能读取本批次，请重新尝试。"); }
                        EdgeProtocol.Write(pipe,response,EdgeProtocol.MaxOutput);
                        pipe.WaitForPipeDrain();
                    }
                }
            }catch(Exception){ if(!edgeClosed)Thread.Sleep(180); }
            finally{Interlocked.Exchange(ref inbox,null);}
        }
    }
    string DispatchImport(string json,bool enrich){
        var completed=new TaskCompletionSource<string>();
        BeginInvoke((Action)(async delegate {
            try{
                var web=browser.CoreWebView2;
                if(edgeClosed||web==null||web.Source!=AppUri)throw new InvalidOperationException();
                // Only an encoded byte string enters the fixed script. Import data
                // remains JSON (including property names such as "__proto__").
                string arg=Convert.ToBase64String(EdgeProtocol.Utf8.GetBytes(json));
                string script="window.shitiImport(JSON.parse(new TextDecoder().decode(Uint8Array.from(atob('"+arg+"'),c=>c.charCodeAt(0)))))";
                string value=await web.ExecuteScriptAsync(script);
                object ok;
                if(value==null||EdgeProtocol.Utf8.GetByteCount(value)>EdgeProtocol.MaxOutput||!EdgeProtocol.Parse(value).TryGetValue("ok",out ok)||!(ok is bool))
                    throw new InvalidDataException();
                completed.TrySetResult(value);
                if(!enrich&&!qa&& !IsDisposed){
                    if(WindowState==FormWindowState.Minimized)WindowState=FormWindowState.Normal;
                    Activate();
                }
            }catch(Exception){completed.TrySetResult(EdgeProtocol.Error("拾题没有返回导入结果，请检查 3.1 版本和本机存储。"));}
        }));
        return completed.Task.Wait(27200)?completed.Task.Result:EdgeProtocol.Error("应用正忙，请先检查题库，再重试。");
    }
#if TEST_IMPORT
    void StartTestInbox(){
        // This code is excluded from the user build. No personal profile is
        // accessed even when an import-bin build is run without arguments.
        StartInbox();
        File.WriteAllText(Path.Combine(Program.TestDir,"bridge.pid"),System.Diagnostics.Process.GetCurrentProcess().Id.ToString());
        var timer=new System.Windows.Forms.Timer{Interval=400};
        var until=DateTime.UtcNow.AddMinutes(5);
        string stop=Path.Combine(Program.TestDir,"stop.flag");
        timer.Tick+=delegate{
            if(DateTime.UtcNow>until||File.Exists(stop)){
                timer.Stop();timer.Dispose();
                if(File.Exists(stop))File.Delete(stop);
                Close();
            }
        };
        timer.Start();
    }
#endif
}
