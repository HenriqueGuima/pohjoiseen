package app.pohjoiseen.finnish;

import android.Manifest;
import android.app.Activity;
import android.content.ActivityNotFoundException;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.webkit.PermissionRequest;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import java.io.ByteArrayInputStream;
import java.io.IOException;
import java.io.InputStream;

/** Shows the bundled web app. The page itself never goes online: only Native does. */
public class MainActivity extends Activity {
    private static final String HOST = "appassets.androidplatform.net";
    private static final String HOME = "https://" + HOST + "/index.html";
    private static final int MIC = 1;
    private static final int LISTEN = 2;
    private static final int NOTIFY = 3;
    private WebView web;
    private PermissionRequest waiting;
    private Native bridge;
    private Speech speech;

    @Override
    protected void onCreate(Bundle state) {
        super.onCreate(state);
        web = new WebView(this);
        web.setBackgroundColor(getResources().getColor(R.color.ground, getTheme()));
        WebSettings s = web.getSettings();
        s.setJavaScriptEnabled(true);
        s.setDomStorageEnabled(true);
        s.setMediaPlaybackRequiresUserGesture(false);
        s.setAllowFileAccess(false);
        s.setAllowContentAccess(false);
        web.setWebViewClient(new Client());
        web.setWebChromeClient(new Chrome());
        speech = new Speech(this, web);
        bridge = new Native(this, web, speech);
        web.addJavascriptInterface(bridge, "Native");
        setContentView(web);
        web.loadUrl(HOME);
    }

    private static String type(String path) {
        if (path.endsWith(".html")) return "text/html";
        if (path.endsWith(".json")) return "application/json";
        if (path.endsWith(".js")) return "text/javascript";
        if (path.endsWith(".woff2")) return "font/woff2";
        return "application/octet-stream";
    }

    private class Client extends WebViewClient {
        @Override
        public WebResourceResponse shouldInterceptRequest(WebView view, WebResourceRequest request) {
            Uri uri = request.getUrl();
            String scheme = uri.getScheme();
            if (!"https".equals(scheme) && !"http".equals(scheme)) return null; // data: and blob:
            if (HOST.equals(uri.getHost()) && uri.getPath() != null && uri.getPath().length() > 1) {
                try {
                    String path = uri.getPath().substring(1);
                    InputStream in = getAssets().open("www/" + path);
                    return new WebResourceResponse(type(path), "utf-8", in);
                } catch (IOException missing) {
                    // answered below
                }
            }
            return new WebResourceResponse("text/plain", "utf-8", 404, "Not Found", null, new ByteArrayInputStream(new byte[0]));
        }

        @Override
        public boolean shouldOverrideUrlLoading(WebView view, String url) {
            Uri uri = Uri.parse(url);
            if (HOST.equals(uri.getHost())) return false;
            if ("https".equals(uri.getScheme())) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, uri));
                } catch (ActivityNotFoundException none) {
                    // no browser installed
                }
            }
            return true;
        }
    }

    private class Chrome extends WebChromeClient {
        @Override
        public void onPermissionRequest(PermissionRequest request) {
            boolean mic = false;
            for (String r : request.getResources()) mic |= PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(r);
            if (!mic || !HOST.equals(request.getOrigin().getHost())) {
                request.deny();
            } else if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) {
                allow(request);
            } else {
                waiting = request;
                requestPermissions(new String[] {Manifest.permission.RECORD_AUDIO}, MIC);
            }
        }

        @Override
        public void onPermissionRequestCanceled(PermissionRequest request) {
            waiting = null;
        }
    }

    private static void allow(PermissionRequest request) {
        request.grant(new String[] {PermissionRequest.RESOURCE_AUDIO_CAPTURE});
    }

    /** Asks for the microphone if needed, then checks what is said. */
    void listen() {
        if (checkSelfPermission(Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED) speech.listen();
        else requestPermissions(new String[] {Manifest.permission.RECORD_AUDIO}, LISTEN);
    }

    /** Asks to show notifications (Android 13 and later need it), then tells the page the answer. */
    void askNotify() {
        if (android.os.Build.VERSION.SDK_INT >= 33 && !Reminder.allowed(this)) requestPermissions(new String[] {"android.permission.POST_NOTIFICATIONS"}, NOTIFY);
        else notifyAnswer();
    }

    private void notifyAnswer() {
        web.evaluateJavascript("window.nativeNotify&&nativeNotify(" + Reminder.allowed(this) + ")", null);
    }

    @Override
    public void onRequestPermissionsResult(int code, String[] names, int[] results) {
        if (code == NOTIFY) {
            notifyAnswer();
            return;
        }
        if (code == LISTEN) {
            if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) speech.listen();
            else speech.heard("denied", new org.json.JSONArray());
            return;
        }
        if (code != MIC || waiting == null) return;
        PermissionRequest request = waiting;
        waiting = null;
        if (results.length > 0 && results[0] == PackageManager.PERMISSION_GRANTED) allow(request);
        else request.deny();
    }

    @Override
    public void onBackPressed() {
        web.evaluateJavascript("!!(window.goBack && goBack())", new ValueCallback<String>() {
            @Override
            public void onReceiveValue(String handled) {
                if (!"true".equals(handled)) finish();
            }
        });
    }

    @Override
    protected void onPause() {
        speech.quiet();
        web.onPause();
        super.onPause();
    }

    @Override
    protected void onResume() {
        super.onResume();
        web.onResume();
        Reminder.clear(this);
    }

    @Override
    protected void onDestroy() {
        speech.close();
        bridge.close();
        web.destroy();
        super.onDestroy();
    }
}
