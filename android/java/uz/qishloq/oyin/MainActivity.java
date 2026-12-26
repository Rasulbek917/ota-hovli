// Telefon ilovasi: o'yin fayllari APK ichida, AI va ovoz esa Wi-Fi orqali kompyuterdan keladi.
package uz.qishloq.oyin;

import android.Manifest;
import android.app.Activity;
import android.app.AlertDialog;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.os.Bundle;
import android.text.InputType;
import android.util.Base64;
import android.view.View;
import android.view.WindowManager;
import android.webkit.JavascriptInterface;
import android.webkit.PermissionRequest;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.Toast;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;
import java.util.HashMap;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

public class MainActivity extends Activity {
    private static final String HOST = "oyin.local"; // APK ichidagi fayllar shu manzildan ko'rinadi
    private static final int MIC = 1;

    private WebView web;
    private Link link;
    private SharedPreferences prefs;
    private PermissionRequest waiting;
    private final ExecutorService pool = Executors.newFixedThreadPool(4);

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
        prefs = getSharedPreferences("ulanish", MODE_PRIVATE);
        try (InputStream pem = getAssets().open("pin.pem")) {
            link = new Link(pem);
        } catch (Exception e) {
            link = null; // sertifikatsiz yig'ilgan: o'yin AI'siz ishlaydi
        }

        web = new WebView(this);
        setContentView(web);
        WebSettings settings = web.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true); // o'yin saqlanadi
        settings.setMediaPlaybackRequiresUserGesture(false); // odamlar ovoz bilan gapiradi
        settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);
        web.addJavascriptInterface(new Bridge(), "OyinNative");
        web.setWebViewClient(new Files());
        web.setWebChromeClient(new Permissions());
        web.loadUrl("https://" + HOST + "/index.html");
    }

    /** O'yinchi o'z kalitini kiritsa, so'rov shu to'rt xizmatning o'ziga ketadi. */
    private static final java.util.Set<String> AI = new java.util.HashSet<>(java.util.Arrays.asList(
        "api.openai.com", "openrouter.ai", "generativelanguage.googleapis.com", "api.elevenlabs.io",
        "broker.emqx.io", "broker.hivemq.com")); // do'st bilan o'ynash uzatgichlari

    /** Faqat APK ichidagi fayllar va AI xizmatlari beriladi: sahifa boshqa joyga chiqolmaydi. */
    private class Files extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            String path = request.getUrl().getPath();
            if (("https".equals(request.getUrl().getScheme()) || "wss".equals(request.getUrl().getScheme())) && AI.contains(request.getUrl().getHost())) return null; // oddiy internet so'rovi
            if (!HOST.equals(request.getUrl().getHost()) || path == null || path.contains("..")) return missing();
            path = path.equals("/") ? "index.html" : path.substring(1);
            try {
                return new WebResourceResponse(mime(path), "utf-8", getAssets().open("web/" + path));
            } catch (IOException e) {
                return missing();
            }
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
            return !HOST.equals(request.getUrl().getHost());
        }
    }

    private static WebResourceResponse missing() {
        return new WebResourceResponse("text/plain", "utf-8", 404, "Topilmadi", new HashMap<>(), new ByteArrayInputStream(new byte[0]));
    }

    private static String mime(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".js")) return "text/javascript";
        if (path.endsWith(".css")) return "text/css";
        if (path.endsWith(".glb")) return "model/gltf-binary";
        if (path.endsWith(".jpg")) return "image/jpeg";
        if (path.endsWith(".ogg")) return "audio/ogg";
        if (path.endsWith(".mp3")) return "audio/mpeg";
        if (path.endsWith(".json")) return "application/json";
        return "application/octet-stream";
    }

    private class Permissions extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest request) {
            runOnUiThread(() -> {
                boolean audio = HOST.equals(request.getOrigin().getHost());
                for (String r : request.getResources()) audio &= PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r);
                if (!audio) request.deny();
                else if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) request.grant(request.getResources());
                else {
                    waiting = request;
                    requestPermissions(new String[] { Manifest.permission.RECORD_AUDIO }, MIC);
                }
            });
        }
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (code != MIC || waiting == null) return;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) waiting.grant(waiting.getResources());
        else waiting.deny();
        waiting = null;
    }

    private class Bridge {
        /** Sahifadagi /api/... so'rovlari kompyuterga shu yerdan boradi (android.js). */
        @JavascriptInterface
        public void api(int id, String path, String method, String body) {
            pool.execute(() -> {
                Link.Reply reply = null;
                // yig'ishda yozib qo'yilgan manzil va kalit: kod so'ramasdan ulanadi
                String address = prefs.getString("address", getString(R.string.computer));
                String cookie = prefs.getString("cookie", getString(R.string.pair));
                if (link != null && !address.isEmpty() && !cookie.isEmpty() && path.startsWith("/api/")) {
                    try {
                        reply = link.request(address, cookie, "POST".equals(method) ? "POST" : "GET", path, body);
                        if (reply.status == 403) reply = null;
                    } catch (IOException e) {
                        reply = null;
                    }
                }
                answer(id, reply);
            });
        }

        @JavascriptInterface
        public void settings() {
            runOnUiThread(MainActivity.this::connectDialog);
        }
    }

    private void answer(int id, Link.Reply reply) {
        String type = reply == null || reply.type == null ? "application/json" : reply.type.replaceAll("[^A-Za-z0-9/+.;= -]", "");
        String data = reply == null ? "" : Base64.encodeToString(reply.body, Base64.NO_WRAP);
        int status = reply == null ? 0 : reply.status; // 0: kompyuterga ulanilmagan
        runOnUiThread(() -> web.evaluateJavascript("window.__oyinReply(" + id + "," + status + ",'" + type + "','" + data + "')", null));
    }

    private void connectDialog() {
        LinearLayout box = new LinearLayout(this);
        box.setOrientation(LinearLayout.VERTICAL);
        int pad = (int) (20 * getResources().getDisplayMetrics().density);
        box.setPadding(pad, 0, pad, 0);
        EditText address = field(box, "Manzil, masalan 192.168.1.5:5443", InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        address.setText(prefs.getString("address", getString(R.string.computer)));
        EditText code = field(box, "6 xonali kirish kodi", InputType.TYPE_CLASS_NUMBER);
        new AlertDialog.Builder(this)
            .setTitle("Kompyuterga ulash (AI va ovoz)")
            .setMessage("Kompyuterda TELEFON.bat ni ishga tushiring. Manzil va kod o‘sha oynada yoziladi. Telefon shu Wi-Fi’da bo‘lsin.")
            .setView(box)
            .setPositiveButton("Ulash", (d, w) -> connect(address.getText().toString(), code.getText().toString()))
            .setNegativeButton("Keyinroq", null)
            .setOnDismissListener(d -> immersive())
            .show();
    }

    private EditText field(LinearLayout box, String hint, int type) {
        EditText input = new EditText(this);
        input.setHint(hint);
        input.setInputType(type);
        input.setSingleLine(true);
        box.addView(input);
        return input;
    }

    private void connect(String typed, String code) {
        String address = typed.trim().replaceFirst("^https?://", "").replaceFirst("/.*$", "");
        if (!address.matches("[A-Za-z0-9.-]+:\\d{2,5}") || !code.trim().matches("\\d{6}")) {
            say("Manzil (masalan 192.168.1.5:5443) va 6 xonali kodni to‘liq yozing.");
            return;
        }
        say("Ulanmoqda…");
        pool.execute(() -> {
            String cookie = null;
            try {
                cookie = link.login(address, code.trim());
            } catch (IOException e) {
                runOnUiThread(() -> say("Kompyuter topilmadi. TELEFON.bat ochiqmi, bir Wi-Fi’damisiz?"));
                return;
            }
            if (cookie == null) {
                runOnUiThread(() -> say("Kod noto‘g‘ri."));
                return;
            }
            prefs.edit().putString("address", address).putString("cookie", cookie).apply();
            runOnUiThread(() -> say("Ulandi! Endi odamlar AI bilan gaplashadi."));
        });
    }

    private void say(String text) {
        Toast.makeText(this, text, Toast.LENGTH_LONG).show();
    }

    private void immersive() {
        getWindow().getDecorView().setSystemUiVisibility(View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY | View.SYSTEM_UI_FLAG_FULLSCREEN
            | View.SYSTEM_UI_FLAG_HIDE_NAVIGATION | View.SYSTEM_UI_FLAG_LAYOUT_STABLE
            | View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN | View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION);
    }

    @Override
    public void onWindowFocusChanged(boolean focused) {
        super.onWindowFocusChanged(focused);
        if (focused) immersive();
    }

    /** "Orqaga": o'yin ichida Escape bo'ladi, bosh sahifada ilovadan chiqadi. */
    @Override
    public void onBackPressed() {
        web.evaluateJavascript("window.__oyinBack()", used -> {
            if (!"true".equals(used)) finish();
        });
    }

    @Override
    protected void onPause() {
        web.evaluateJavascript("window.__oyinPause(true)", null);
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        web.evaluateJavascript("window.__oyinPause && window.__oyinPause(false)", null);
    }

    @Override
    protected void onDestroy() {
        pool.shutdownNow();
        web.destroy();
        super.onDestroy();
    }
}
