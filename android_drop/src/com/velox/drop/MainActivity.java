package com.velox.drop;

import android.app.Activity;
import android.app.DownloadManager;
import android.content.ClipData;
import android.content.ContentResolver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.database.Cursor;
import android.graphics.Color;
import android.graphics.Typeface;
import android.net.Uri;
import android.net.wifi.WifiManager;
import android.os.Build;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.OpenableColumns;
import android.view.Gravity;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.DownloadListener;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import org.json.JSONObject;

import java.io.ByteArrayOutputStream;
import java.io.DataOutputStream;
import java.io.InputStream;
import java.net.DatagramPacket;
import java.net.DatagramSocket;
import java.net.HttpURLConnection;
import java.net.InetAddress;
import java.net.URL;
import java.net.URLEncoder;
import java.nio.charset.StandardCharsets;
import java.util.ArrayList;
import java.util.List;
import java.util.UUID;

public class MainActivity extends Activity {
    private static final int UDP_PORT = 47778;
    private static final int FILE_CHOOSER_REQ = 1001;
    private static final String PREFS = "velox_drop_prefs";
    private static final String KEY_LAST_URL = "last_url";

    private WebView webView;
    private LinearLayout scanView;
    private TextView statusText;
    private EditText manualInput;
    private Button retryBtn;
    private Button manualBtn;
    private ProgressBar progressBar;

    private ValueCallback<Uri[]> filePathCallback;
    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private String activeBaseUrl = null;
    private volatile boolean scanning = false;

    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.LOLLIPOP) {
            getWindow().setStatusBarColor(Color.parseColor("#0B0F1A"));
            getWindow().setNavigationBarColor(Color.parseColor("#0B0F1A"));
        }

        LinearLayout root = new LinearLayout(this);
        root.setOrientation(LinearLayout.VERTICAL);
        root.setBackgroundColor(Color.parseColor("#0B0F1A"));

        // Scan & Fallback View
        scanView = new LinearLayout(this);
        scanView.setOrientation(LinearLayout.VERTICAL);
        scanView.setGravity(Gravity.CENTER);
        scanView.setPadding(64, 64, 64, 64);

        TextView title = new TextView(this);
        title.setText("Velox Drop");
        title.setTextColor(Color.parseColor("#F8FAFC"));
        title.setTextSize(28);
        title.setTypeface(null, Typeface.BOLD);
        title.setGravity(Gravity.CENTER);
        scanView.addView(title);

        statusText = new TextView(this);
        statusText.setText("Aynı Wi-Fi ağındaki Velox Drop bilgisayarı aranıyor...");
        statusText.setTextColor(Color.parseColor("#94A3B8"));
        statusText.setTextSize(14);
        statusText.setGravity(Gravity.CENTER);
        statusText.setPadding(0, 24, 0, 32);
        scanView.addView(statusText);

        progressBar = new ProgressBar(this);
        scanView.addView(progressBar);

        retryBtn = new Button(this);
        retryBtn.setText("Yeniden Tara");
        retryBtn.setVisibility(View.GONE);
        retryBtn.setOnClickListener(v -> startDiscoveryAndConnect(null));
        scanView.addView(retryBtn);

        manualInput = new EditText(this);
        manualInput.setHint("Örn: http://192.168.1.35:47777");
        manualInput.setTextColor(Color.parseColor("#F8FAFC"));
        manualInput.setHintTextColor(Color.parseColor("#64748B"));
        manualInput.setVisibility(View.GONE);
        scanView.addView(manualInput);

        manualBtn = new Button(this);
        manualBtn.setText("Manuel Bağlan");
        manualBtn.setVisibility(View.GONE);
        manualBtn.setOnClickListener(v -> {
            String raw = manualInput.getText().toString().trim();
            if (!raw.isEmpty()) {
                if (!raw.startsWith("http")) raw = "http://" + raw;
                if (!raw.contains(":47") && raw.indexOf(':', 7) == -1) raw = raw + ":47777";
                connectToBaseUrl(raw);
            }
        });
        scanView.addView(manualBtn);

        // WebView
        webView = new WebView(this);
        webView.setVisibility(View.GONE);
        webView.setBackgroundColor(Color.parseColor("#0B0F1A"));
        WebSettings ws = webView.getSettings();
        ws.setJavaScriptEnabled(true);
        ws.setDomStorageEnabled(true);
        ws.setAllowFileAccess(true);
        ws.setAllowContentAccess(true);
        ws.setMediaPlaybackRequiresUserGesture(false);
        ws.setMixedContentMode(WebSettings.MIXED_CONTENT_ALWAYS_ALLOW);
        CookieManager.getInstance().setAcceptCookie(true);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                return false;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                filePathCallback = callback;
                Intent intent = new Intent(Intent.ACTION_GET_CONTENT);
                intent.addCategory(Intent.CATEGORY_OPENABLE);
                intent.setType("*/*");
                intent.putExtra(Intent.EXTRA_ALLOW_MULTIPLE, true);
                startActivityForResult(Intent.createChooser(intent, "Velox Drop Dosya Seç"), FILE_CHOOSER_REQ);
                return true;
            }
        });

        webView.setDownloadListener(new DownloadListener() {
            @Override
            public void onDownloadStart(String url, String userAgent, String contentDisposition, String mimeType, long contentLength) {
                try {
                    DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
                    String filename = URLUtil.guessFileName(url, contentDisposition, mimeType);
                    req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                    req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, filename);
                    DownloadManager dm = (DownloadManager) getSystemService(Context.DOWNLOAD_SERVICE);
                    if (dm != null) {
                        dm.enqueue(req);
                        Toast.makeText(MainActivity.this, "İndiriliyor: " + filename, Toast.LENGTH_SHORT).show();
                    }
                } catch (Exception e) {
                    Toast.makeText(MainActivity.this, "İndirme hatası: " + e.getMessage(), Toast.LENGTH_SHORT).show();
                }
            }
        });

        root.addView(scanView, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.MATCH_PARENT));
        root.addView(webView, new LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.MATCH_PARENT));
        setContentView(root);

        startDiscoveryAndConnect(getIntent());
    }

    @Override
    protected void onNewIntent(Intent intent) {
        super.onNewIntent(intent);
        setIntent(intent);
        if (activeBaseUrl != null) {
            handleShareIntentIfAny(intent, activeBaseUrl);
        } else {
            startDiscoveryAndConnect(intent);
        }
    }

    @Override
    public void onBackPressed() {
        if (webView != null && webView.getVisibility() == View.VISIBLE && webView.canGoBack()) {
            webView.goBack();
        } else {
            super.onBackPressed();
        }
    }

    @Override
    protected void onActivityResult(int requestCode, int resultCode, Intent data) {
        super.onActivityResult(requestCode, resultCode, data);
        if (requestCode == FILE_CHOOSER_REQ && filePathCallback != null) {
            Uri[] results = null;
            if (resultCode == Activity.RESULT_OK && data != null) {
                if (data.getClipData() != null) {
                    ClipData clip = data.getClipData();
                    results = new Uri[clip.getItemCount()];
                    for (int i = 0; i < clip.getItemCount(); i++) {
                        results[i] = clip.getItemAt(i).getUri();
                    }
                } else if (data.getData() != null) {
                    results = new Uri[]{data.getData()};
                }
            }
            filePathCallback.onReceiveValue(results);
            filePathCallback = null;
        }
    }

    private void startDiscoveryAndConnect(final Intent pendingShareIntent) {
        if (scanning) return;
        scanning = true;
        mainHandler.post(() -> {
            scanView.setVisibility(View.VISIBLE);
            webView.setVisibility(View.GONE);
            progressBar.setVisibility(View.VISIBLE);
            retryBtn.setVisibility(View.GONE);
            manualInput.setVisibility(View.GONE);
            manualBtn.setVisibility(View.GONE);
            statusText.setText("Aynı Wi-Fi ağındaki Velox Drop bilgisayarı aranıyor...");
        });

        new Thread(() -> {
            String foundUrl = discoverViaUdp(3000);
            if (foundUrl == null) {
                SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
                String saved = sp.getString(KEY_LAST_URL, null);
                if (saved != null && testApiInfo(saved)) {
                    foundUrl = saved;
                }
            }
            final String finalUrl = foundUrl;
            scanning = false;
            mainHandler.post(() -> {
                if (finalUrl != null) {
                    connectToBaseUrl(finalUrl);
                    if (pendingShareIntent != null) {
                        handleShareIntentIfAny(pendingShareIntent, finalUrl);
                    }
                } else {
                    progressBar.setVisibility(View.GONE);
                    retryBtn.setVisibility(View.VISIBLE);
                    manualInput.setVisibility(View.VISIBLE);
                    manualBtn.setVisibility(View.VISIBLE);
                    SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
                    String last = sp.getString(KEY_LAST_URL, "");
                    if (!last.isEmpty()) manualInput.setText(last);
                    statusText.setText("PC bulunamadı. Aynı Wi-Fi'da Velox Suite açık olduğundan emin ol veya IP adresini yaz:");
                }
            });
        }).start();
    }

    private String discoverViaUdp(int timeoutMs) {
        WifiManager.MulticastLock lock = null;
        DatagramSocket socket = null;
        try {
            WifiManager wm = (WifiManager) getApplicationContext().getSystemService(Context.WIFI_SERVICE);
            if (wm != null) {
                lock = wm.createMulticastLock("VeloxDropLock");
                lock.setReferenceCounted(true);
                lock.acquire();
            }
            socket = new DatagramSocket(null);
            socket.setReuseAddress(true);
            socket.setBroadcast(true);
            socket.setSoTimeout(700);
            socket.bind(new java.net.InetSocketAddress(UDP_PORT));

            byte[] reqBytes = "VELOX_DROP_DISCOVER".getBytes(StandardCharsets.UTF_8);
            long deadline = System.currentTimeMillis() + timeoutMs;
            while (System.currentTimeMillis() < deadline) {
                try {
                    DatagramPacket out = new DatagramPacket(reqBytes, reqBytes.length, InetAddress.getByName("255.255.255.255"), UDP_PORT);
                    socket.send(out);
                } catch (Exception ignored) {}
                byte[] buf = new byte[2048];
                DatagramPacket pkt = new DatagramPacket(buf, buf.length);
                try {
                    socket.receive(pkt);
                    String msg = new String(pkt.getData(), 0, pkt.getLength(), StandardCharsets.UTF_8).trim();
                    if (msg.startsWith("{")) {
                        JSONObject obj = new JSONObject(msg);
                        if ("VeloxDrop".equals(obj.optString("app"))) {
                            String url = obj.optString("url", "");
                            if (!url.isEmpty()) return url;
                            String ip = obj.optString("ip", "");
                            int port = obj.optInt("port", 47777);
                            if (!ip.isEmpty()) return "http://" + ip + ":" + port;
                        }
                    }
                } catch (Exception ignored) {}
            }
        } catch (Exception ignored) {
        } finally {
            if (socket != null) try { socket.close(); } catch (Exception ignored) {}
            if (lock != null && lock.isHeld()) try { lock.release(); } catch (Exception ignored) {}
        }
        return null;
    }

    private boolean testApiInfo(String baseUrl) {
        HttpURLConnection conn = null;
        try {
            conn = (HttpURLConnection) new URL(baseUrl + "/api/info").openConnection();
            conn.setConnectTimeout(1500);
            conn.setReadTimeout(1500);
            return conn.getResponseCode() == 200;
        } catch (Exception e) {
            return false;
        } finally {
            if (conn != null) conn.disconnect();
        }
    }

    private void connectToBaseUrl(String baseUrl) {
        activeBaseUrl = baseUrl.replaceAll("/+$", "");
        getSharedPreferences(PREFS, MODE_PRIVATE).edit().putString(KEY_LAST_URL, activeBaseUrl).apply();
        scanView.setVisibility(View.GONE);
        webView.setVisibility(View.VISIBLE);
        try {
            String dev = URLEncoder.encode(Build.MODEL != null ? Build.MODEL : "Android", "UTF-8");
            webView.loadUrl(activeBaseUrl + "/?client=android&device=" + dev);
        } catch (Exception e) {
            webView.loadUrl(activeBaseUrl + "/");
        }
    }

    private void handleShareIntentIfAny(final Intent intent, final String baseUrl) {
        if (intent == null) return;
        String action = intent.getAction();
        if (!Intent.ACTION_SEND.equals(action) && !Intent.ACTION_SEND_MULTIPLE.equals(action)) return;

        new Thread(() -> {
            try {
                String sharedText = intent.getStringExtra(Intent.EXTRA_TEXT);
                if (sharedText != null && !sharedText.trim().isEmpty()) {
                    uploadText(baseUrl, sharedText.trim());
                }
                List<Uri> uris = new ArrayList<>();
                if (Intent.ACTION_SEND.equals(action)) {
                    Uri u = intent.getParcelableExtra(Intent.EXTRA_STREAM);
                    if (u != null) uris.add(u);
                } else {
                    ArrayList<Uri> list = intent.getParcelableArrayListExtra(Intent.EXTRA_STREAM);
                    if (list != null) uris.addAll(list);
                }
                if (!uris.isEmpty()) {
                    uploadUris(baseUrl, uris);
                }
                mainHandler.post(() -> {
                    Toast.makeText(MainActivity.this, "Velox Drop ile gönderildi!", Toast.LENGTH_SHORT).show();
                    if (webView != null) webView.reload();
                });
            } catch (Exception e) {
                mainHandler.post(() -> Toast.makeText(MainActivity.this, "Gönderim hatası: " + e.getMessage(), Toast.LENGTH_SHORT).show());
            }
        }).start();
    }

    private void uploadText(String baseUrl, String text) throws Exception {
        HttpURLConnection conn = (HttpURLConnection) new URL(baseUrl + "/api/yukle").openConnection();
        conn.setRequestMethod("POST");
        conn.setDoOutput(true);
        conn.setRequestProperty("Content-Type", "application/json; charset=utf-8");
        conn.setRequestProperty("X-Velox-Device", Build.MODEL != null ? Build.MODEL : "Android");
        JSONObject body = new JSONObject();
        body.put("metin", text);
        body.put("cihaz", Build.MODEL != null ? Build.MODEL : "Android");
        byte[] bytes = body.toString().getBytes(StandardCharsets.UTF_8);
        try (DataOutputStream dos = new DataOutputStream(conn.getOutputStream())) {
            dos.write(bytes);
        }
        conn.getResponseCode();
        conn.disconnect();
    }

    private void uploadUris(String baseUrl, List<Uri> uris) throws Exception {
        String boundary = "----VeloxDrop" + UUID.randomUUID().toString().replace("-", "");
        HttpURLConnection conn = (HttpURLConnection) new URL(baseUrl + "/api/yukle").openConnection();
        conn.setRequestMethod("POST");
        conn.setDoOutput(true);
        conn.setRequestProperty("Content-Type", "multipart/form-data; boundary=" + boundary);
        conn.setRequestProperty("X-Velox-Device", Build.MODEL != null ? Build.MODEL : "Android");
        ContentResolver cr = getContentResolver();

        try (DataOutputStream dos = new DataOutputStream(conn.getOutputStream())) {
            for (Uri uri : uris) {
                String name = queryFileName(cr, uri);
                String mime = cr.getType(uri);
                if (mime == null) mime = "application/octet-stream";
                dos.writeBytes("--" + boundary + "\r\n");
                dos.writeBytes("Content-Disposition: form-data; name=\"dosya\"; filename=\"" + name + "\"\r\n");
                dos.writeBytes("Content-Type: " + mime + "\r\n\r\n");
                try (InputStream is = cr.openInputStream(uri)) {
                    if (is != null) {
                        byte[] buf = new byte[16384];
                        int n;
                        while ((n = is.read(buf)) != -1) {
                            dos.write(buf, 0, n);
                        }
                    }
                }
                dos.writeBytes("\r\n");
            }
            dos.writeBytes("--" + boundary + "--\r\n");
        }
        conn.getResponseCode();
        conn.disconnect();
    }

    private String queryFileName(ContentResolver cr, Uri uri) {
        String result = "dosya";
        try (Cursor c = cr.query(uri, null, null, null, null)) {
            if (c != null && c.moveToFirst()) {
                int idx = c.getColumnIndex(OpenableColumns.DISPLAY_NAME);
                if (idx >= 0) result = c.getString(idx);
            }
        } catch (Exception ignored) {}
        return result != null ? result : "dosya";
    }
}
