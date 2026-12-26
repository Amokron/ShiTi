using System;
using System.IO;
using System.Threading.Tasks;
using Microsoft.Web.WebView2.Core;

internal sealed partial class StudyWindow {
    async Task SelfTest(CoreWebView2 web) {
        await Task.Delay(450);
        string info=await web.ExecuteScriptAsync(@"({
            title:document.title, buttons:document.querySelectorAll('button').length,
            length:document.body.innerText.length, origin:location.origin,
            bank:JSON.parse(document.getElementById('seed')?.textContent||'[]').length
        })");
        string log=web.Environment.BrowserVersionString+"\r\n"+info;
        if (await web.ExecuteScriptAsync("document.body.innerText.length>40 && document.querySelectorAll('button').length>1")!="true")
            throw new IOException("Web content missing: "+info);
        if (Program.Read) {
            if (await web.ExecuteScriptAsync("localStorage.getItem('shiti.qa.test')==='saved'")!="true")
                throw new IOException("Persistent storage unavailable");
            await web.ExecuteScriptAsync("localStorage.removeItem('shiti.qa.test')");
            log+="\r\nPASS independent process read";
        } else {
            if(await web.ExecuteScriptAsync(@"(()=>{
                const clean=verify(init());
                return clean.banks.length===seed.length && clean.banks.every((b,i)=>
                   b.qs.length===seed[i].qs.length && !b.active && !Object.keys(b.records).length
                );
            })()")!="true") throw new IOException("V1 import validation failed");
            await web.ExecuteScriptAsync("localStorage.setItem('shiti.qa.test','saved');backup()");
            if (await Task.WhenAny(downloaded.Task,Task.Delay(7000))!=downloaded.Task) throw new TimeoutException("Download event");
            await downloaded.Task;
            string json=Convert.ToBase64String(File.ReadAllBytes(Path.Combine(Program.TestDir,"backup-test.json")));
            if (json!=(await web.ExecuteScriptAsync("btoa(unescape(encodeURIComponent(JSON.stringify(db))))")).Trim('"'))
                throw new IOException("Backup does not match live state");
            using(var file=File.Create(Path.Combine(Program.TestDir,"windows.png")))
                await web.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,file);
            log+="\r\nPASS V1 validator + localStorage write + exact UTF8 Blob download";
        }
        File.WriteAllText(Path.Combine(Program.TestDir,Program.Read?"read.log":"write.log"),log);
    }

#if TEST_SYNC
    async Task TestSync(CoreWebView2 web){
        string root=Program.TestDir;
        string input=Path.Combine(root,"sync-code.txt"),program=Path.Combine(root,"sync-script.js");
        string log=Path.Combine(root,"sync.log");
        bool reconnect=File.Exists(Path.Combine(root,"reconnect.flag"));
        bool keep=File.Exists(Path.Combine(root,"keep-pair.flag"));
        string code=reconnect?"S3@127.0.0.1:":File.ReadAllText(input).Trim();
        if(!code.StartsWith("S3@127.0.0.1:",StringComparison.Ordinal))
            throw new IOException("QA only allows the local test bridge.");
        File.Delete(input);
        File.WriteAllText(log,"Starting self-test\r\n");
        try{
            string run=File.Exists(program)?File.ReadAllText(program):"";
            string state=await web.ExecuteScriptAsync("(()=>{try{"+run+"\nif(typeof flushSync!=='function')return 'missing sync';flushSync(true);return 'ready'}catch(e){return String(e)}})()");
            if(state!="\"ready\"")throw new IOException(state);
            await Task.Delay(500);
            if(!reconnect)sync.Request(new System.Web.Script.Serialization.JavaScriptSerializer().Serialize(new{type="sync",cmd="pair",code=code}));
            for(int i=0;i<48&&!syncConnected;i++)await Task.Delay(400);
            if(!syncConnected)throw new IOException("Peer offline. "+latestStatus);
            await Task.Delay(9000);
            var report=await web.ExecuteScriptAsync("({v:db.v,bank:db.banks[0]?.qs.length||0,connected:link.connected,error:linkError})");
            File.WriteAllText(Path.Combine(root,"sync-result.json"),await web.ExecuteScriptAsync("db"));
            File.AppendAllText(log,report+"\r\nInbound snapshots: "+receivedCount+"\r\n");
            if(!syncConnected||receivedCount<1||!report.Contains("\"error\":\"\""))throw new IOException("Pairing or merge check failed");
            File.AppendAllText(log,"PASS\r\n");
        }finally{
            if(!keep)sync.Request("{\"type\":\"sync\",\"cmd\":\"reset\"}");
        }
    }
#endif
}
