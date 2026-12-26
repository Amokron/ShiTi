package cn.shiti.study.offline;

import android.annotation.SuppressLint;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.graphics.Color;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.WindowInsets;
import android.webkit.JavascriptInterface;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.FrameLayout;
import android.widget.Toast;

import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.nio.charset.StandardCharsets;
import java.util.HashMap;
import java.util.Locale;
import java.util.Map;

public final class StudyActivity extends Activity {
    private static final String HOME = "https://appassets.androidplatform.net/index.html";
    private static final int PICK = 20;
    private static final int SAVE = 21;
    private WebView web;
    private volatile StudyServer sync;
    private ValueCallback<Uri[]> pendingFile;
    private byte[] pendingSave;

    private boolean trusted(Uri uri) {
        String host=uri.getHost();
        if(host==null||uri.getUserInfo()!=null||uri.getPort()!=-1)return false;
        host=host.toLowerCase(Locale.ROOT);
        if(!host.matches("[a-z0-9.-]+"))return false;
        for (String domain:new String[]{"gov.cn","edu.cn","people.com.cn","xinhuanet.com","12371.cn","qstheory.cn","news.cn"})
            if(host.equals(domain)||host.endsWith("."+domain))return true;
        return false;
    }

    private void toast(String message) {
        if (!isFinishing() && !isDestroyed())
            Toast.makeText(this, message, Toast.LENGTH_SHORT).show();
    }

    @Override
    @SuppressLint("SetJavaScriptEnabled")
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().setStatusBarColor(Color.WHITE);
        getWindow().setNavigationBarColor(Color.WHITE);
        getWindow().getDecorView().setSystemUiVisibility(
            View.SYSTEM_UI_FLAG_LIGHT_STATUS_BAR | View.SYSTEM_UI_FLAG_LIGHT_NAVIGATION_BAR);
        FrameLayout root = new FrameLayout(this);
        root.setBackgroundColor(Color.WHITE);
        if (Build.VERSION.SDK_INT >= 30) {
            getWindow().setDecorFitsSystemWindows(false);
            root.setOnApplyWindowInsetsListener((v, insets) -> {
                android.graphics.Insets padding = insets.getInsets(WindowInsets.Type.systemBars()
                    | WindowInsets.Type.displayCutout() | WindowInsets.Type.ime());
                v.setPadding(padding.left, padding.top, padding.right, padding.bottom);
                return WindowInsets.CONSUMED;
            });
        }
        web = new WebView(this);
        root.addView(web, new FrameLayout.LayoutParams(-1, -1));
        setContentView(root);
        web.setBackgroundColor(Color.WHITE);
        WebSettings prefs = web.getSettings();
        prefs.setDomStorageEnabled(true);
        prefs.setJavaScriptEnabled(true);
        prefs.setAllowFileAccess(false);
        prefs.setAllowContentAccess(false);
        prefs.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);
        prefs.setCacheMode(WebSettings.LOAD_NO_CACHE);
        prefs.setSupportMultipleWindows(false);
        prefs.setJavaScriptCanOpenWindowsAutomatically(false);
        web.setWebViewClient(new WebViewClient() {
            @Override
            public void onPageFinished(WebView view, String url) {
                if (!HOME.equals(url)) return;
                view.evaluateJavascript(
                    "(function(){var m=document.getElementById('main');"
                    + "if(m&&!m.firstElementChild){m.textContent='拾题未能启动。请更新 Android 系统 WebView 或手机系统后重试。';}})()",
                    null);
            }

            @Override
            public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
                if (request.isForMainFrame() && "GET".equals(request.getMethod())
                        && HOME.equals(request.getUrl().toString())) {
                    try {
                        Map<String,String> headers = new HashMap<>();
                        headers.put("Cache-Control","no-store");
                        headers.put("Content-Security-Policy","default-src 'none'; img-src data:; style-src 'unsafe-inline'; script-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-src 'none'");
                        InputStream html = getAssets().open("index.html");
                        return new WebResourceResponse("text/html", "UTF-8", 200, "OK", headers, html);
                    } catch (IOException ignored) {}
                }
                return new WebResourceResponse("text/plain", "UTF-8", 403, "Forbidden", null,
                    new ByteArrayInputStream(new byte[0]));
            }
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri uri = request.getUrl();
                if (request.isForMainFrame() && HOME.equals(uri.toString())) return false;
                if (request.isForMainFrame() && request.hasGesture() && "https".equals(uri.getScheme())
                    && trusted(uri)) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, uri).addCategory(Intent.CATEGORY_BROWSABLE));
                    } catch (ActivityNotFoundException e) {
                        toast("没有可用的浏览器");
                    }
                }
                return true;
            }
        });
        web.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (!HOME.equals(view.getUrl())) return false;
                if (pendingFile != null) pendingFile.onReceiveValue(null);
                pendingFile = callback;
                // CSV and JSON are often reported as text/plain or octet-stream.
                Intent pick = new Intent(Intent.ACTION_OPEN_DOCUMENT).addCategory(Intent.CATEGORY_OPENABLE)
                    .setType("*/*").putExtra(Intent.EXTRA_ALLOW_MULTIPLE, false);
                try {
                    startActivityForResult(pick, PICK);
                } catch (ActivityNotFoundException e) {
                    pendingFile = null;
                    callback.onReceiveValue(null);
                    toast("未找到系统文件选择器");
                }
                return true;
            }
        });
        sync = new StudyServer(this, json -> runOnUiThread(() -> {
            if (web != null && HOME.equals(web.getUrl())) {
                web.evaluateJavascript("if(window.syncReceive)window.syncReceive(" + json + ")", null);
            }
        }));
        web.addJavascriptInterface(new ExportBridge(), "AndroidBridge");
        web.loadUrl(HOME);
    }

    public final class ExportBridge {
        @JavascriptInterface
        public void syncRequest(String json) {
            StudyServer s = sync;
            if (s != null) s.request(json);
        }

        @JavascriptInterface
        public void saveFile(String name, String data, String mime) {
            if (name == null || data == null || mime == null || data.length() > 10000000) return;
            final String type = mime.split(";",2)[0].trim().toLowerCase(Locale.ROOT);
            if (!("text/csv".equals(type) && name.endsWith(".csv"))
                    && !("application/json".equals(type) && name.endsWith(".json"))) return;
            final String basename = name.replaceAll("[\\\\/:*?\"<>|\\p{Cntrl}]", "_");
            final byte[] bytes = data.getBytes(StandardCharsets.UTF_8);
            runOnUiThread(() -> {
                if (web == null || !HOME.equals(web.getUrl()) || pendingSave != null) return;
                Intent save = new Intent(Intent.ACTION_CREATE_DOCUMENT)
                    .addCategory(Intent.CATEGORY_OPENABLE).setType(type)
                    .putExtra(Intent.EXTRA_TITLE, basename);
                pendingSave = bytes;
                try {
                    startActivityForResult(save, SAVE);
                } catch (ActivityNotFoundException e) {
                    pendingSave = null;
                    toast("未找到系统文件选择器");
                }
            });
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode,resultCode,data);
        Uri uri = (resultCode == RESULT_OK && data != null) ? data.getData() : null;
        boolean valid = uri != null && "content".equals(uri.getScheme());
        if (requestCode == PICK && pendingFile != null) {
            ValueCallback<Uri[]> callback = pendingFile;
            pendingFile = null;
            callback.onReceiveValue(valid ? new Uri[]{uri} : null);
        } else if (requestCode == SAVE) {
            byte[] bytes = pendingSave;
            pendingSave = null;
            if (valid && bytes != null) {
                new Thread(() -> {
                    try (OutputStream out = getContentResolver().openOutputStream(uri, "wt")) {
                        if (out == null) throw new IOException();
                        out.write(bytes);
                        out.flush();
                    } catch (Exception e) {
                        runOnUiThread(() -> toast("写入失败，请重新选择保存位置"));
                        return;
                    }
                    runOnUiThread(() -> toast("已保存文件"));
                }, "StudyExport").start();
            } else if (valid) {
                toast("应用已重启，请重新导出");
            }
        }
    }

    @Override
    public void onBackPressed() {
        if (web == null) { super.onBackPressed(); return; }
        web.evaluateJavascript("typeof window.handleAppBack==='function' && !!window.handleAppBack()",
            result -> { if (!"true".equals(result)) moveTaskToBack(true); });
    }

    @Override
    protected void onDestroy() {
        StudyServer s = sync;
        sync = null;
        if (s != null) s.shutdown();
        if (pendingFile != null) pendingFile.onReceiveValue(null);
        if (web != null) {
            web.removeJavascriptInterface("AndroidBridge");
            web.destroy();
            web = null;
        }
        super.onDestroy();
    }
}
