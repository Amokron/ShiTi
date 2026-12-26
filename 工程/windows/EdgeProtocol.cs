using System;
using System.IO;
using System.IO.Pipes;
using System.Text;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Security.Principal;
using System.Collections.Generic;
using System.Web.Script.Serialization;
using Microsoft.Win32.SafeHandles;

internal static class EdgeProtocol {
    public const string Origin="chrome-extension://ngoomfegjcgphlidofnlaafjophbgdne/";
    public const string Host="cn.shiti.study.importer";
    public const int MaxInput=4*1024*1024, MaxOutput=1024*1024-1;
    public const string BridgeFile="ShitiEdge.exe";
#if TEST_IMPORT
    public const string Gate=@"Local\Shiti.Offline.ImportQA";
#else
    public const string Gate=@"Local\Shiti.Offline";
#endif
    public static readonly UTF8Encoding Utf8=new UTF8Encoding(false,true);
    public static string PipeName {
        get {
            return "Shiti.Study.Import31."+WindowsIdentity.GetCurrent().User.Value+"."+Process.GetCurrentProcess().SessionId
#if TEST_IMPORT
                  +".QA"
#endif
                  ;
        }
    }
    static JavaScriptSerializer Json(){
        return new JavaScriptSerializer{MaxJsonLength=MaxInput,RecursionLimit=18};
    }
    public static string Encode(object obj){ return Json().Serialize(obj); }
    public static string Error(string message){ return Encode(new {ok=false,error=message}); }
    public static string Read(Stream stream,int max){
        byte[] header=ReadBytes(stream,4);
        int n=BitConverter.ToInt32(header,0);
        if(n<=0||n>max) throw new FormatException("消息大小超限。每批最多 4 MiB，请分批导入。");
        return Utf8.GetString(ReadBytes(stream,n));
    }
    static byte[] ReadBytes(Stream stream,int count){
        var data=new byte[count];
        for(int offset=0;offset<count;){
            int n=stream.Read(data,offset,count-offset);
            if(n==0)throw new EndOfStreamException();
            offset+=n;
        }
        return data;
    }
    public static void Write(Stream stream,string text,int max){
        byte[] body=Utf8.GetBytes(text);
        if(body.Length>max)throw new FormatException("内容过大，请减少单次导入题数。");
        stream.Write(BitConverter.GetBytes(body.Length),0,4);
        stream.Write(body,0,body.Length);
        stream.Flush();
    }
    public static Dictionary<string,object> Parse(string json){
        Dictionary<string,object> data;
        try{ data=Json().DeserializeObject(json) as Dictionary<string,object>; }
        catch(Exception){throw new FormatException("数据格式异常，请刷新扩展后重试。");}
        if(data==null)throw new FormatException("消息格式不正确。");
        return data;
    }
    public static string Check(string json,out bool enrich){
        enrich=false;
        var data=Parse(json);
        object value;
        if(!data.TryGetValue("cmd",out value)||!(value is string))throw new FormatException("缺少命令。");
        string cmd=(string)value;
        if(cmd=="ping"||cmd=="startAI")return cmd;
        if(cmd!="import")throw new FormatException("不支持这种命令，请更新扩展。");
        if(data.TryGetValue("enrichOnly",out value)){
            if(!(value is bool))throw new FormatException("补充解析参数无效。");
            enrich=(bool)value;
        }
        if(!data.TryGetValue("subject",out value)||!(value is string)||string.IsNullOrWhiteSpace((string)value)||((string)value).Length>50)
            throw new FormatException("科目名称应为 1 至 50 个字符。");
        if(!data.TryGetValue("rows",out value)||!(value is object[]))
            throw new FormatException("未收到题目列表。");
        object[] rows=(object[])value;
        if(rows.Length<1||rows.Length>500)throw new FormatException("每批请导入 1 至 500 道题目。");
        foreach(var item in rows){
            var row=item as Dictionary<string,object>;
            if(row==null||!row.TryGetValue("q",out value)||!(value is string)
                ||!row.TryGetValue("a",out value)||!(value is string)
                ||!row.TryGetValue("o",out value)||!(value is object[]))
                throw new FormatException("题目结构无效，请重新采集。");
            foreach(var o in (object[])value)if(!(o is string))throw new FormatException("选项内容无效。");
        }
        return cmd;
    }
    [DllImport("kernel32.dll")] static extern bool GetNamedPipeClientProcessId(SafePipeHandle pipe,out int pid);
    [DllImport("kernel32.dll")] static extern bool GetNamedPipeServerProcessId(SafePipeHandle pipe,out int pid);
    // Both ends must be the sibling binaries from this installation.
    public static bool IsPeer(PipeStream pipe,bool client,string expected){
        try{
            int pid;
            if(!(client?GetNamedPipeClientProcessId(pipe.SafePipeHandle,out pid):GetNamedPipeServerProcessId(pipe.SafePipeHandle,out pid)))return false;
            using(var self=Process.GetCurrentProcess())
            using(var p=Process.GetProcessById(pid)){
                return p.SessionId==self.SessionId&&string.Equals(p.MainModule.FileName,Path.GetFullPath(expected),StringComparison.OrdinalIgnoreCase);
            }
        }catch(Exception){return false;}
    }
}
