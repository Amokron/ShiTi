// Local test harness; built only by transport_test.py.
using System;
using System.Threading;
using System.Web.Script.Serialization;
using System.Collections.Generic;

internal static class Harness {
    static readonly ManualResetEvent ok=new ManualResetEvent(false);
    static readonly JavaScriptSerializer json=new JavaScriptSerializer{MaxJsonLength=3000000};
    static int deliveries=0;
    static bool valid=true;
    static void Callback(string s){
        var m=json.Deserialize<Dictionary<string,object>>(s);
        if(m["type"].ToString()=="data"){
            deliveries++;
            valid=valid && (m["body"].ToString()==new String('测',80000)+deliveries.ToString());
            ok.Set();
        }
        else Console.WriteLine(m["message"]);
    }
    static void Main(string[] args){
        string code=Console.ReadLine();
        string body=new String('题',90000);
        using(var c=new StudyClient(args[0],Callback)){
            c.Request(json.Serialize(new{type="sync",cmd="publish",body=body}));
            c.Request(json.Serialize(new{type="sync",cmd="pair",code=code}));
            if(!ok.WaitOne(9000))throw new Exception("First transfer failed");
            ok.Reset();
            c.Request(json.Serialize(new{type="sync",cmd="publish",body=body+"2"}));
            Thread.Sleep(500);
            c.Request(json.Serialize(new{type="sync",cmd="now"}));
            if(!ok.WaitOne(9000))throw new Exception("Second transfer failed");
        }
        ok.Reset();
        using(var c=new StudyClient(args[0],Callback)){
            c.Request(json.Serialize(new{type="sync",cmd="publish",body=body+"3"}));
            if(!ok.WaitOne(9000))throw new Exception("Persistent pairing failed");
            c.Request(json.Serialize(new{type="sync",cmd="reset"}));
        }
        if(deliveries!=3||!valid)throw new Exception("Payload mismatch");
        Console.WriteLine("PASS 3 snapshots, no duplicates, persisted pairing, reset");
    }
}
