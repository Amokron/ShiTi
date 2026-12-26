package cn.shiti.study.offline;

import android.app.Activity;
import android.content.ClipboardManager;
import android.content.ClipData;
import android.content.Context;
import android.content.SharedPreferences;
import android.os.Build;
import android.os.PersistableBundle;
import android.security.keystore.KeyGenParameterSpec;
import android.security.keystore.KeyProperties;
import android.util.Base64;
import org.json.JSONObject;

import java.io.*;
import java.net.*;
import java.security.*;
import java.security.cert.X509Certificate;
import java.util.*;
import java.util.concurrent.*;
import java.nio.charset.StandardCharsets;
import javax.net.ssl.*;
import javax.security.auth.x500.X500Principal;

/** Only the WebView controls this listener. No foreground service, cloud or background jobs. */
final class StudyServer {
    interface Sink { void send(String json); }
    private static final int PORT=45837, MAGIC=0x53543331, MAX=12*1024*1024;
    private static final String ALIAS="ShitiSyncServer3EC";
    private static final int B64=Base64.NO_WRAP|Base64.NO_PADDING|Base64.URL_SAFE;
    private final Activity activity;
    private final SharedPreferences prefs;
    private final Sink sink;
    private final ScheduledExecutorService commands=Executors.newSingleThreadScheduledExecutor();
    private final ExecutorService workers=Executors.newFixedThreadPool(3);
    private final Set<Socket> peers=Collections.synchronizedSet(new HashSet<>());
    private volatile boolean enabled,dead;
    private volatile long last;
    private volatile SSLServerSocket listener;
    private volatile DatagramSocket discovery;
    private volatile Snapshot local;
    private volatile byte[] seen=new byte[32], token, pin;
    private String address="";
    private boolean reportedOnline;
    private long retryAt;
    private static final class Snapshot {
        final byte[] body, hash;
        Snapshot(String text) throws Exception {
            body=text.getBytes(StandardCharsets.UTF_8);
            if (body.length==0 || body.length>MAX)throw new IOException();
            hash=digest(body);
        }
    }
    static byte[] digest(byte[] data) throws NoSuchAlgorithmException {
        return MessageDigest.getInstance("SHA-256").digest(data);
    }
    private static boolean eligible(InetAddress a) {
        return a instanceof Inet4Address && (a.isSiteLocalAddress()||a.isLoopbackAddress());
    }
    private static String lan() {
        String fallback="";
        try {
            Enumeration<NetworkInterface> all=NetworkInterface.getNetworkInterfaces();
            while(all.hasMoreElements()) {
                NetworkInterface nic=all.nextElement();
                if(!nic.isUp() || nic.isLoopback())continue;
                String name=nic.getName().toLowerCase(Locale.US);
                if(name.startsWith("rmnet")||name.startsWith("tun")||name.startsWith("ppp")||name.startsWith("ccmni")) continue;
                Enumeration<InetAddress> ips=nic.getInetAddresses();
                while(ips.hasMoreElements()){
                    InetAddress a=ips.nextElement();
                    if (!eligible(a))continue;
                    if(name.startsWith("wlan")||name.startsWith("wifi"))return a.getHostAddress();
                    fallback=a.getHostAddress();
                }
            }
        } catch(Exception ignored){}
        return fallback;
    }
    StudyServer(Activity a,Sink s) {
        activity=a;sink=s;
        prefs=a.getSharedPreferences("StudyPair3",Context.MODE_PRIVATE);
        enabled=prefs.getBoolean("enabled",false);
        last=prefs.getLong("last",0);
        commands.scheduleWithFixedDelay(()->{
            if (dead||!enabled||local==null)return;
            if(listener==null&&System.currentTimeMillis()>=retryAt)start();
            boolean now=online();
            String ip=lan();
            if (reportedOnline!=now||!address.equals(ip))status(false,null);
        },2,5,TimeUnit.SECONDS);
    }
    void request(String text) {
        if(dead||text==null||text.length()>24*1024*1024)return;
        try {
            commands.execute(()->{
                if(dead)return;
                try{
                    JSONObject obj=new JSONObject(text);
                    if(!"sync".equals(obj.optString("type")))return;
                    String cmd=obj.optString("cmd");
                    switch(cmd){
                    case "publish":
                        boolean first=local==null;
                        local=new Snapshot(obj.getString("body"));
                        if (first&&enabled){start();status(false,null);}
                        return;
                    case "enable":case "pair":
                        enabled=true;
                        prefs.edit().putBoolean("enabled",true).apply();
                        start();status(true,null);return;
                    case "show":
                        if (enabled)start();
                        status(true,null);return;
                    case "copy":
                        address=lan();
                        final String code=code();
                        if(code.length()==0){status(false,"请先开启同步并连接局域网");return;}
                        activity.runOnUiThread(()->{
                            try {
                                ClipboardManager cm=(ClipboardManager)activity.getSystemService(Context.CLIPBOARD_SERVICE);
                                ClipData clip=ClipData.newPlainText("拾题配对码",code);
                                if(Build.VERSION.SDK_INT>=24){
                                    PersistableBundle flags=new PersistableBundle();
                                    flags.putBoolean("android.content.extra.IS_SENSITIVE",true);
                                    clip.getDescription().setExtras(flags);
                                }
                                cm.setPrimaryClip(clip);
                                android.widget.Toast.makeText(activity,"配对码已复制，请妥善保管",android.widget.Toast.LENGTH_SHORT).show();
                            }catch(Exception ignored){}
                        });
                        return;
                    case "disable":case "reset":
                        enabled=false;
                        stop();
                        seen=new byte[32];
                        if("reset".equals(cmd)){
                            token=null;seen=new byte[32];last=0;pin=null;
                            prefs.edit().clear().commit();
                        }else prefs.edit().putBoolean("enabled",false).apply();
                        status(false,null);return;
                    case "now":
                        if(enabled)start();
                        status(false,online()?"等待电脑下一轮连接":null);return;
                    case "status":status(false,null);return;
                    }
                }catch(Exception ex){status(false,"同步数据异常或过大，请检查后重试");}
            });
        }catch(RejectedExecutionException ignored){}
    }
    private boolean online(){long age=System.currentTimeMillis()-last;return enabled&&listener!=null&&last>0&&age>=0&&age<13000&&live;}
    private volatile boolean live;
    private String code(){
        if(!enabled||pin==null||token==null||address.length()==0||listener==null)return "";
        byte[] pair=new byte[48];
        System.arraycopy(pin,0,pair,0,32);
        System.arraycopy(token,0,pair,32,16);
        return "S3@"+address+":"+Base64.encodeToString(pair,B64);
    }
    private void status(boolean reveal,String detail) {
        if(dead)return;
        address=lan();
        boolean ok=reportedOnline=online();
        try{
            String msg=!enabled?"已关闭同步":listener==null?"正在准备安全连接":local==null?"等待本机题库准备":ok?"手机与电脑已连接":address.length()==0?"请连接同一局域网":"等待电脑连接";
            if (detail!=null)msg=detail;
            JSONObject st=new JSONObject().put("type","status").put("platform","android").put("enabled",enabled)
                .put("connected",ok).put("paired",last>0).put("last",last).put("address",enabled?address:"")
                .put("message",msg);
            if(reveal)st.put("code",code());
            sink.send(st.toString());
        }catch(Exception ignored){}
    }
    private SSLContext context() throws Exception {
        KeyStore store=KeyStore.getInstance("AndroidKeyStore");
        store.load(null);
        if(!store.containsAlias(ALIAS)){
            KeyPairGenerator gen=KeyPairGenerator.getInstance(KeyProperties.KEY_ALGORITHM_EC,"AndroidKeyStore");
            Calendar end=Calendar.getInstance();end.add(Calendar.YEAR,25);
            gen.initialize(new KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_SIGN|KeyProperties.PURPOSE_VERIFY)
                .setAlgorithmParameterSpec(new java.security.spec.ECGenParameterSpec("secp256r1"))
                // Conscrypt may pass the TLS transcript digest directly to AndroidKeyStore.
                .setDigests(KeyProperties.DIGEST_NONE,KeyProperties.DIGEST_SHA256,KeyProperties.DIGEST_SHA384,KeyProperties.DIGEST_SHA512)
                
                .setCertificateSubject(new X500Principal("CN=study.shiti.invalid"))
                .setCertificateNotBefore(new Date(946684800000L))
                .setCertificateNotAfter(end.getTime())
                .build());
            gen.generateKeyPair();
        }
        final PrivateKey key=(PrivateKey)store.getKey(ALIAS,null);
        final X509Certificate cert=(X509Certificate)store.getCertificate(ALIAS);
        pin=digest(cert.getEncoded());
        X509KeyManager km=new X509ExtendedKeyManager(){
            public String chooseServerAlias(String t,Principal[] i,Socket s){return "EC".equals(t)?ALIAS:null;}
            public String chooseEngineServerAlias(String t,Principal[] i,SSLEngine s){return "EC".equals(t)?ALIAS:null;}
            public String[] getServerAliases(String t,Principal[] i){return "EC".equals(t)?new String[]{ALIAS}:null;}
            public String chooseClientAlias(String[] t,Principal[] i,Socket s){return null;}
            public String[] getClientAliases(String t,Principal[] i){return null;}
            public PrivateKey getPrivateKey(String a){return ALIAS.equals(a)?key:null;}
            public X509Certificate[] getCertificateChain(String a){return ALIAS.equals(a)?new X509Certificate[]{cert}:null;}
        };
        SSLContext tls=SSLContext.getInstance("TLS");
        tls.init(new KeyManager[]{km},null,null);
        return tls;
    }
    private void start(){
        if(dead||!enabled||listener!=null)return;
        SSLServerSocket srv=null;
        try {
            String secret=prefs.getString("secret",null);
            if(secret==null){
                byte[] key=new byte[16];
                new SecureRandom().nextBytes(key);
                if(!prefs.edit().putString("secret",Base64.encodeToString(key,B64)).commit())throw new IOException();
                token=key;
            }else token=Base64.decode(secret,B64);
            srv=(SSLServerSocket)context().getServerSocketFactory().createServerSocket();
            srv.setEnabledProtocols(new String[]{"TLSv1.2"});
            srv.setEnabledCipherSuites(new String[]{"TLS_ECDHE_ECDSA_WITH_AES_128_GCM_SHA256","TLS_ECDHE_ECDSA_WITH_AES_256_GCM_SHA384"});
            srv.setReuseAddress(true);
            srv.bind(new InetSocketAddress(InetAddress.getByName("0.0.0.0"),PORT),4);
            final SSLServerSocket open=srv;
            synchronized(this){
                if(dead||!enabled){close(srv);return;}
                listener=srv;
            }
            Thread thread=new Thread(()->serve(open),"StudyLan");
            thread.setDaemon(true);thread.start();
            Thread lookup=new Thread(()->announce(open),"StudyDiscovery");
            lookup.setDaemon(true);lookup.start();
        }catch(Exception ex){
            retryAt=System.currentTimeMillis()+12000;
            close(srv);status(false,"同步服务启动失败，请检查本机端口或重新开启");
        }
    }
    // Private IPv4 only, limited to a directly attached subnet. The discovery reply
    // contains just a protocol marker and a request nonce, no address or identifier.
    private boolean sameLan(InetAddress address){
        if(!(address instanceof Inet4Address)||!address.isSiteLocalAddress())return false;
        try{
            byte[] remote=address.getAddress();
            Enumeration<NetworkInterface> all=NetworkInterface.getNetworkInterfaces();
            while(all.hasMoreElements()){
                NetworkInterface nic=all.nextElement();
                String n=nic.getName().toLowerCase(Locale.US);
                if(!nic.isUp()||nic.isLoopback()||n.startsWith("tun")||n.startsWith("ppp")||n.startsWith("rmnet")||n.startsWith("ccmni"))continue;
                for(InterfaceAddress item:nic.getInterfaceAddresses()){
                    if(!(item.getAddress() instanceof Inet4Address))continue;
                    int bits=item.getNetworkPrefixLength();
                    if(bits<16||bits>30)continue;
                    byte[] localIp=item.getAddress().getAddress();
                    boolean match=true;
                    for(int i=0;i<bits;i++)if(((remote[i/8]^localIp[i/8])&(1<<(7-i%8)))!=0){match=false;break;}
                    if(match)return true;
                }
            }
        }catch(Exception ignored){}
        return false;
    }
    private void announce(SSLServerSocket server){
        DatagramSocket udp=null;
        try {
            udp=new DatagramSocket(null);
            udp.bind(new InetSocketAddress(InetAddress.getByName("0.0.0.0"),PORT));
            synchronized(this){
                if(dead||server!=listener)return;
                discovery=udp;
            }
            byte[] buf=new byte[128];
            long next=0;
            while(!dead&&server==listener){
                DatagramPacket packet=new DatagramPacket(buf,buf.length);
                udp.receive(packet);
                if(!enabled||server!=listener||last==0||local==null||android.os.SystemClock.elapsedRealtime()<next)continue;
                String msg=new String(buf,0,packet.getLength(),StandardCharsets.US_ASCII);
                if(!msg.matches("SHITI3-DISCOVER [0-9a-f]{32}")||!sameLan(packet.getAddress()))continue;
                next=android.os.SystemClock.elapsedRealtime()+500;
                byte[] reply=msg.replace("SHITI3-DISCOVER ","SHITI3-HERE ").getBytes(StandardCharsets.US_ASCII);
                udp.send(new DatagramPacket(reply,reply.length,packet.getAddress(),packet.getPort()));
            }
        }catch(Exception ignored){}finally{
            if(udp!=null)udp.close();
            synchronized(this){if(discovery==udp)discovery=null;}
        }
    }
    private void serve(SSLServerSocket server){
        try{
            while(listener==server&&!dead&&enabled){
                SSLSocket client=(SSLSocket)server.accept();
                if(!eligible(client.getInetAddress())||peers.size()>=3||server!=listener){close(client);continue;}
                peers.add(client);
                try{workers.execute(()->transfer(server,client));}catch(RejectedExecutionException e){close(client);peers.remove(client);}
            }
        }catch(IOException ignored){}
        finally{
            close(server);
            synchronized(this){if(listener==server){listener=null;if(discovery!=null)discovery.close();}}
        }
    }
    private static byte[] read(DataInputStream input,int n)throws IOException {
        if(n<=0||n>MAX)throw new IOException();
        byte[] r=new byte[n];input.readFully(r);return r;
    }
    private void transfer(SSLServerSocket server,SSLSocket c){
        try{
            c.setSoTimeout(7000);c.setTcpNoDelay(true);
            c.startHandshake();
            DataInputStream input=new DataInputStream(new BufferedInputStream(c.getInputStream()));
            DataOutputStream out=new DataOutputStream(new BufferedOutputStream(c.getOutputStream()));
            while(server==listener&&enabled&&!dead){
                if(input.readInt()!=MAGIC||!MessageDigest.isEqual(read(input,16),token))return;
                Snapshot own=local;
                if(own==null||server!=listener)return;
                byte[] remote=read(input,32),known=read(input,32);
                boolean request=!MessageDigest.isEqual(remote,seen);
                out.writeByte(request?1:0);out.write(own.hash);
                if(!MessageDigest.isEqual(own.hash,known)){out.writeInt(own.body.length);out.write(own.body);}
                out.flush();
                String text=null;
                if(request){
                    byte[] body=read(input,input.readInt());
                    if(!MessageDigest.isEqual(remote,digest(body)))return;
                    text=new String(body,StandardCharsets.UTF_8);
                }
                if(input.readInt()!=MAGIC||server!=listener||!enabled||dead)return;
                final String payload=text;
                commands.execute(()->{
                    if(server!=listener||!enabled||dead)return;
                    try {
                        if(payload!=null&&!MessageDigest.isEqual(remote,seen)){
                            String data=new JSONObject().put("type","data").put("body",payload).toString();
                            sink.send(data.replace("\u2028","\\u2028").replace("\u2029","\\u2029"));
                            seen=remote;
                        }
                        boolean was=online();
                        last=System.currentTimeMillis();live=true;
                        if(!was||last-prefs.getLong("last",0)>60000)prefs.edit().putLong("last",last).apply();
                        if(!was||request||!MessageDigest.isEqual(own.hash,known))status(false,null);
                    }catch(Exception ignored){}
                });
                out.writeInt(MAGIC);out.flush();
                c.setSoTimeout(15000);
            }
        }catch(Exception ignored){}
        finally{peers.remove(c);close(c);}
    }
    private static void close(Closeable c){if(c!=null)try{c.close();}catch(Exception ignored){}}
    private synchronized void stop(){
        live=false;
        SSLServerSocket old=listener;listener=null;close(old);
        if(discovery!=null)discovery.close();
        synchronized(peers){for(Socket p:peers)close(p);peers.clear();}
    }
    void shutdown(){dead=true;stop();commands.shutdownNow();workers.shutdownNow();}
}

