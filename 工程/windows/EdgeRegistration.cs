using System;
using System.IO;
using Microsoft.Win32;
using System.Reflection;
using System.Windows.Forms;

[assembly: AssemblyTitle("拾题 · Edge 连接管理")]
[assembly: AssemblyVersion("3.1.0.0")]

internal static class EdgeRegistration {
    const string Key=@"Software\Microsoft\Edge\NativeMessagingHosts\"+EdgeProtocol.Host;
    static readonly string Bridge=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"lib",EdgeProtocol.BridgeFile);
    static readonly string App=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"拾题.exe");
    static readonly string Manifest=Path.Combine(AppDomain.CurrentDomain.BaseDirectory,"lib",EdgeProtocol.Host+".json");

    static readonly string LocalLink=Path.GetFullPath(Path.Combine(AppDomain.CurrentDomain.BaseDirectory,@"..\Edge扩展\link.json"));
    [STAThread]
    static int Main(string[] args){
        bool quiet=args.Length==1&&args[0]=="/silent";
        bool success=true;
        string status;
        try{
#if DISCONNECT
            status=Remove();
#else
            status=Register();
#endif
        }catch(Exception ex){success=false;status=ex.Message;}
        if(!quiet)MessageBox.Show(status,"拾题 · Edge 扩展",MessageBoxButtons.OK,success?MessageBoxIcon.Information:MessageBoxIcon.Warning);
        return success?0:1;
    }
    static string Read(){
        using(var key=Registry.CurrentUser.OpenSubKey(Key)){
            return key==null?"":Convert.ToString(key.GetValue("",null,RegistryValueOptions.DoNotExpandEnvironmentNames));
        }
    }
    static bool Same(string left,string right){return String.Equals(left,right,StringComparison.OrdinalIgnoreCase);}
    static string Register(){
        if(!File.Exists(Bridge)||!File.Exists(App))throw new IOException("请先解压完整 Windows 文件夹，并保留 lib 文件夹。");
        string old=Read();
        if(old!=""&&!Same(old,Manifest)&&File.Exists(old))
            throw new IOException("另一份拾题已经连接 Edge，请先双击原目录的「断开Edge.exe」。");
        var descriptor=new{name=EdgeProtocol.Host,description="Shiti study importer",path=Bridge,type="stdio",allowed_origins=new[]{EdgeProtocol.Origin}};
        string text=EdgeProtocol.Encode(descriptor);
        // No shared state outside this folder except this one HKCU default value.
        if(!File.Exists(Manifest)||File.ReadAllText(Manifest)!=text) {
            string temp=Manifest+"."+Guid.NewGuid().ToString("N")+".tmp";
            try{
                File.WriteAllText(temp,text,EdgeProtocol.Utf8);
                if(File.Exists(Manifest))File.Replace(temp,Manifest,null);
                else File.Move(temp,Manifest);
            }finally{if(File.Exists(temp))File.Delete(temp);}
        }
        if(File.Exists(Path.Combine(Path.GetDirectoryName(LocalLink),"manifest.json"))&&!File.Exists(LocalLink)){
            var bytes=new byte[32];
            using(var rng=System.Security.Cryptography.RandomNumberGenerator.Create())rng.GetBytes(bytes);
            File.WriteAllText(LocalLink,EdgeProtocol.Encode(new{token=Convert.ToBase64String(bytes)}),EdgeProtocol.Utf8);
        }
        using(var key=Registry.CurrentUser.CreateSubKey(Key)){key.SetValue("",Manifest,RegistryValueKind.String);}
        if(!Same(Read(),Manifest))throw new IOException("未能保存 Edge 连接设置。");
        return "已为当前 Windows 账户连接拾题 3.1。\r\n\r\n请在 Edge 扩展管理页加载已解压的「Edge扩展」文件夹。已加载时直接点击拾题图标即可。\r\n\r\n请保留当前 Windows 文件夹。如需移动，先断开连接，再到新位置重新连接。";
    }
    static string Remove(){
        string old=Read();
        if(old=="")return "当前 Windows 账户尚未连接拾题。";
        if(!Same(old,Manifest))throw new IOException("当前连接属于另一份拾题，请从已连接的文件夹中断开。");
        bool empty=false;
        using(var key=Registry.CurrentUser.OpenSubKey(Key,true)){
            if(key!=null&&Same(Convert.ToString(key.GetValue("")),Manifest)){
                key.DeleteValue("",false);
                empty=key.SubKeyCount==0&&key.ValueCount==0;
            }
        }
        if(empty)Registry.CurrentUser.DeleteSubKey(Key,false);
        if(File.Exists(Manifest))File.Delete(Manifest);
        if(File.Exists(LocalLink))File.Delete(LocalLink);
        return "已断开这份拾题与 Edge 的本机连接。题库和学习记录不受影响。";
    }
}
