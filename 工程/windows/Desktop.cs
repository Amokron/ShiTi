using System;
using System.IO;
using System.Diagnostics;
using System.Drawing;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
[assembly: AssemblyTitle("拾题")]
[assembly: AssemblyProduct("拾题")]
[assembly: AssemblyDescription("拾题 · 离线练习室")]
[assembly: AssemblyVersion("3.1.0.0")]

internal static class Program {
    static readonly string Lib = Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"lib");
    public static string TestDir;
    public static bool Read, SyncQA;

    [STAThread]
    static int Main(string[] args) {
#if TEST_SYNC
        SyncQA = args.Length==1 && args[0]=="--qa-sync";
#else
        SyncQA = false;
#endif
        bool testing = SyncQA || args.Length==1 && (args[0]=="--qa-read" || args[0]=="--qa-write");
        if (testing) {
            TestDir=Path.GetFullPath("qa"); Directory.CreateDirectory(TestDir);
            Read=args[0]=="--qa-read";
        }
#if TEST_IMPORT
        TestDir=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"qa");
        Directory.CreateDirectory(TestDir);
#endif
        AppDomain.CurrentDomain.AssemblyResolve += delegate(object sender, ResolveEventArgs e) {
            string n=new AssemblyName(e.Name).Name;
            if (n!="Microsoft.Web.WebView2.WinForms" && n!="Microsoft.Web.WebView2.Core") return null;
            return Assembly.LoadFrom(Path.Combine(Lib,n+".dll"));
        };
        try {
            Application.EnableVisualStyles();
            Application.SetCompatibleTextRenderingDefault(false);
            bool own;
            using (var gate = new EventWaitHandle(false, EventResetMode.AutoReset, EdgeProtocol.Gate + (testing?".QA":""),out own)) {
                if (!own) {
                    if (!testing) gate.Set();
                    return testing ? 2 : 0;
                }
                Run(gate);
            }
        } catch (Exception ex) { Fail(ex); }
        return Environment.ExitCode;
    }
    static void Run(EventWaitHandle gate) {
        CoreWebView2Environment.SetLoaderDllFolderPath(Lib);
        using (var form=new StudyWindow()) {
            var waiter=ThreadPool.RegisterWaitForSingleObject(gate,delegate {
                try {
                    form.BeginInvoke((Action)delegate {
                        if (form.WindowState==FormWindowState.Minimized) form.WindowState=FormWindowState.Normal;
                        form.Activate();
                    });
                } catch (InvalidOperationException) { }
            },null,Timeout.Infinite,false);
            try { Application.Run(form); } finally { waiter.Unregister(null); }
        }
    }
    public static void Fail(Exception ex) {
        Environment.ExitCode=1;
        if (TestDir!=null) File.WriteAllText(Path.Combine(TestDir,"error.txt"),ex.ToString());
        else MessageBox.Show("无法加载练习室，请检查同目录的 lib 文件夹和 Microsoft Edge WebView2 运行时。\r\n\r\n"+ex.Message,
                             "拾题",MessageBoxButtons.OK,MessageBoxIcon.Error);
    }
}

internal sealed partial class StudyWindow : Form {
    const string Origin="https://study.shiti.invalid/";
    const string AppUri=Origin+"index.html";
    readonly bool qa=Program.TestDir!=null;
    readonly WebView2 browser=new WebView2();
    readonly TaskCompletionSource<bool> downloaded=new TaskCompletionSource<bool>();
    readonly byte[] page;
    int pending;
    StudyClient sync;
    bool syncConnected;
    int receivedCount;
    string latestStatus;
    void Relay(string json){
        if(IsDisposed||!IsHandleCreated)return;
        try{
            BeginInvoke((Action)delegate{
                if(IsDisposed||browser.CoreWebView2==null||browser.CoreWebView2.Source!=AppUri)return;
                if(Program.SyncQA){
                    if(json.StartsWith("{\"type\":\"data\"",StringComparison.Ordinal))receivedCount++;
                    else {latestStatus=json;syncConnected=json.Contains("\"connected\":true");}
                }
                browser.CoreWebView2.PostWebMessageAsJson(json);
            });
        }catch(InvalidOperationException){}
    }
    bool fullScreen;
    Rectangle windowedBounds;
    FormWindowState windowedState;
    void ToggleFullScreen() {
        if (IsDisposed) return;
        if (!fullScreen) {
            windowedState=WindowState;
            windowedBounds=WindowState==FormWindowState.Normal ? Bounds : RestoreBounds;
            var screen=Screen.FromControl(this).Bounds;
            WindowState=FormWindowState.Normal;
            FormBorderStyle=FormBorderStyle.None;
            Bounds=screen;
        } else {
            FormBorderStyle=FormBorderStyle.Sizable;
            Bounds=windowedBounds;
            WindowState=windowedState;
        }
        fullScreen=!fullScreen;
    }
    public StudyWindow() {
        Text="拾题";
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor=Color.FromArgb(245,247,252);
        StartPosition=FormStartPosition.CenterScreen;
        AutoScaleMode=AutoScaleMode.None;
        var area=Screen.PrimaryScreen.WorkingArea;
        float scale;
        using (var gfx=Graphics.FromHwnd(IntPtr.Zero)) scale = gfx.DpiX/96F;
        MinimumSize=new Size(Math.Min(area.Width,(int)(670*scale)),Math.Min(area.Height,(int)(500*scale)));
        Size=new Size(Math.Min(area.Width-30,(int)(1300*scale)),Math.Min(area.Height-28,(int)(890*scale)));
        if (qa) { ShowInTaskbar=false; Opacity=0; }
        using (var s=Assembly.GetExecutingAssembly().GetManifestResourceStream("index.html")) {
            using (var target=new MemoryStream()) { s.CopyTo(target); page=target.ToArray(); }
        }
        browser.Dock=DockStyle.Fill;
        browser.KeyDown+=delegate(object s,KeyEventArgs e) {
            if(e.KeyCode==Keys.F11) {
                e.Handled=true;
                BeginInvoke((Action)ToggleFullScreen);
            }
        };
        Controls.Add(browser);
        Shown+=OnShown;
        FormClosed+=delegate{if(sync!=null)sync.Dispose();};
        FormClosing+=delegate(object sender,FormClosingEventArgs e) {
            if (!qa && pending>0 && e.CloseReason==CloseReason.UserClosing) {
                e.Cancel=true; MessageBox.Show(this,"文件正在保存，请稍后再关闭。","拾题");
            }
        };
    }
    async void OnShown(object sender,EventArgs args) {
        try {
            string data=qa?Path.Combine(Program.TestDir,Program.SyncQA?"sync-profile":"profile"):
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Shiti","WebView2");
            var env=await CoreWebView2Environment.CreateAsync(null,data);
            if (IsDisposed) return;
            await browser.EnsureCoreWebView2Async(env);
            if (IsDisposed) return;
            var web=browser.CoreWebView2;
            browser.AllowExternalDrop=false;
            web.Settings.IsStatusBarEnabled=false;
            web.Settings.IsGeneralAutofillEnabled=false;
            web.Settings.IsPasswordAutosaveEnabled=false;
            web.Settings.AreDevToolsEnabled=false;
            web.Settings.IsSwipeNavigationEnabled=false;
            web.Settings.AreHostObjectsAllowed=false;
            sync=new StudyClient(data,Relay);
            web.WebMessageReceived+=delegate(object s,CoreWebView2WebMessageReceivedEventArgs e) {
                if(e.Source!=AppUri)return;
                if(e.WebMessageAsJson.StartsWith("{",StringComparison.Ordinal))sync.Request(e.WebMessageAsJson);
                if (fullScreen && e.Source==AppUri && e.WebMessageAsJson=="\"leave-fullscreen\"")
                    BeginInvoke((Action)ToggleFullScreen);
            };
            await web.AddScriptToExecuteOnDocumentCreatedAsync(
                "document.addEventListener('keydown',e=>{if(e.isTrusted&&e.key==='Escape'&&!document.querySelector('dialog[open]'))window.chrome.webview.postMessage('leave-fullscreen')},true)");
            web.Settings.IsBuiltInErrorPageEnabled=false;
            web.AddWebResourceRequestedFilter("*",CoreWebView2WebResourceContext.All);
            web.WebResourceRequested+=delegate(object s,CoreWebView2WebResourceRequestedEventArgs e) {
                if (e.Request.Uri==AppUri) {
                    const string headers="Content-Type: text/html; charset=utf-8\r\nCache-Control: no-store\r\nReferrer-Policy: no-referrer\r\n"+
                        "Content-Security-Policy: default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; "+
                        "img-src 'self' blob: data:; font-src data:; media-src blob: data:; form-action 'none'; base-uri 'none'\r\n";
                    e.Response=env.CreateWebResourceResponse(new MemoryStream(page,false),200,"OK",headers);
                } else if (!e.Request.Uri.StartsWith("blob:"+Origin,StringComparison.Ordinal)) {
                    e.Response=env.CreateWebResourceResponse(null,404,"Not found","Content-Type: text/plain");
                }
            };
            web.NewWindowRequested+=delegate(object s,CoreWebView2NewWindowRequestedEventArgs e) {
                e.Handled=true; if (e.IsUserInitiated) OpenLink(e.Uri);
            };
            web.NavigationStarting+=delegate(object s,CoreWebView2NavigationStartingEventArgs e) {
                if (e.Uri==AppUri || e.Uri.StartsWith(AppUri+"#",StringComparison.Ordinal)) return;
                e.Cancel=true; if (e.IsUserInitiated) OpenLink(e.Uri);
            };
            web.DownloadStarting+=SaveDownload;
            web.NavigationCompleted+=Loaded;
            web.Navigate(AppUri);
        } catch (Exception ex) { if (!IsDisposed) { Program.Fail(ex); Close(); } }
    }
    void OpenLink(string url) {
        Uri uri;
        if (qa || !Uri.TryCreate(url,UriKind.Absolute,out uri) || uri.Scheme!=Uri.UriSchemeHttps || uri.Host=="study.shiti.invalid") return;
        if(!uri.IsDefaultPort||uri.UserInfo.Length>0)return;
        bool ok=false;
        foreach(string d in new[]{"gov.cn","edu.cn","people.com.cn","xinhuanet.com","12371.cn","qstheory.cn","news.cn"})
            if(uri.IdnHost==d||uri.IdnHost.EndsWith("."+d,StringComparison.OrdinalIgnoreCase)){ok=true;break;}
        if(!ok)return;
        BeginInvoke((Action)delegate {
            try { Process.Start(new ProcessStartInfo(uri.AbsoluteUri) {UseShellExecute=true}); }
            catch (Exception ex) { MessageBox.Show(this,"无法打开外部链接。\r\n"+ex.Message,"拾题"); }
        });
    }
    void SaveDownload(object sender,CoreWebView2DownloadStartingEventArgs e) {
        e.Handled=true;
        var op=e.DownloadOperation;
        string ext=Path.GetExtension(e.ResultFilePath).ToLowerInvariant();
        if (!op.Uri.StartsWith("blob:"+Origin,StringComparison.Ordinal) || (ext!=".json" && ext!=".csv" && ext!=".txt")) {
            if (qa) downloaded.TrySetException(new Exception("Unexpected download: "+op.Uri+" "+ext));
            e.Cancel=true;
            return;
        }
        var deferral=e.GetDeferral();
        BeginInvoke((Action)delegate {
            try {
                if (!qa) {
                    using (var picker=new SaveFileDialog()) {
                        picker.Title="保存到本机";
                        picker.FileName=Path.GetFileName(e.ResultFilePath);
                        picker.DefaultExt=ext.TrimStart('.');
                        picker.Filter="拾题文件 (*"+ext+")|*"+ext;
                        picker.OverwritePrompt=true;
                        picker.RestoreDirectory=true;
                        if (picker.ShowDialog(this)!=DialogResult.OK) { e.Cancel=true; return; }
                        if (!String.Equals(Path.GetExtension(picker.FileName),ext,StringComparison.OrdinalIgnoreCase)) {
                            e.Cancel=true;
                            MessageBox.Show(this,"文件名应以 "+ext+" 结尾。请重新导出。","拾题");
                            return;
                        }
                        e.ResultFilePath=picker.FileName;
                    }
                } else e.ResultFilePath=Path.Combine(Program.TestDir,"backup-test.json");
                pending++;
                bool final=false;
                op.StateChanged+=delegate {
                    if (final || op.State==CoreWebView2DownloadState.InProgress) return;
                    final=true; pending--;
                    if (op.State==CoreWebView2DownloadState.Completed) downloaded.TrySetResult(true);
                    else if (qa) downloaded.TrySetException(new Exception(op.InterruptReason.ToString()));
                    else if (!IsDisposed) BeginInvoke((Action)delegate{ MessageBox.Show(this,"导出未完成，请重试。","拾题"); });
                };
            } catch(Exception ex) {
                e.Cancel=true;
                if (qa) downloaded.TrySetException(ex);
                else MessageBox.Show(this,ex.Message,"保存出错");
            } finally { deferral.Complete(); }
        });
    }
    async void Loaded(object sender,CoreWebView2NavigationCompletedEventArgs e) {
        try {
            if (!e.IsSuccess) {
                if(e.WebErrorStatus==CoreWebView2WebErrorStatus.OperationCanceled) return;
                throw new IOException(e.WebErrorStatus.ToString());
            }
            if (!qa) { StartInbox(); browser.Focus(); return; }
#if TEST_IMPORT
            await Task.Yield(); StartTestInbox(); return;
#else
#if TEST_SYNC
            if(Program.SyncQA)await TestSync(browser.CoreWebView2);
            else
#endif
                await SelfTest(browser.CoreWebView2);
#endif
        } catch (Exception ex) { Program.Fail(ex); }
        if (!IsDisposed) BeginInvoke((Action)Close);
    }
}



