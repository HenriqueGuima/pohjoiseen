package app.pohjoiseen.finnish;

import android.app.DownloadManager;
import android.content.ActivityNotFoundException;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.database.Cursor;
import android.graphics.Color;
import android.net.Uri;
import android.os.Environment;
import android.webkit.JavascriptInterface;
import android.webkit.WebView;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.IOException;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * window.Native in the page: calls to our API and app updates. The page only loads files from the APK, and it never
 * sees the login token: this class takes it out of the login reply, keeps it, and adds it to every call.
 */
final class Native {
    private static final String API = "https://henriqueguimaraes.eu/pohjoiseen-api";
    private static final String APK = "application/vnd.android.package-archive";
    private static final int MAX_REPLY = 4 * 1024 * 1024;
    private final MainActivity activity;
    private final WebView web;
    private final SharedPreferences prefs;
    private final Speech speech;
    private final ExecutorService worker = Executors.newSingleThreadExecutor();

    Native(MainActivity activity, WebView web, Speech speech) {
        this.speech = speech;
        this.activity = activity;
        this.web = web;
        prefs = activity.getSharedPreferences("account", Context.MODE_PRIVATE);
    }

    void close() {
        worker.shutdown();
    }

    @JavascriptInterface
    public String version() {
        try {
            return activity.getPackageManager().getPackageInfo(activity.getPackageName(), 0).versionName;
        } catch (PackageManager.NameNotFoundException impossible) {
            return "0.0.0";
        }
    }

    @JavascriptInterface
    public boolean signedIn() {
        return prefs.contains("token");
    }

    @JavascriptInterface
    public void signOut() {
        prefs.edit().remove("token").apply();
    }

    /** Keeps the reminder plan (see Reminder) and sets the next alarm. */
    @JavascriptInterface
    public void remind(String plan) {
        Reminder.save(activity, plan);
    }

    @JavascriptInterface
    public void askNotify() {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                activity.askNotify();
            }
        });
    }

    /** Colours of Android's own bars, as #rrggbb, so they match the screen. */
    @JavascriptInterface
    public void bars(final String top, final String bottom) {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                activity.getWindow().setStatusBarColor(Color.parseColor(top));
                activity.getWindow().setNavigationBarColor(Color.parseColor(bottom));
            }
        });
    }

    /** The phone's Finnish voice: "yes", "download" or "no". */
    @JavascriptInterface
    public String voice() {
        return speech.voice();
    }

    /** Answers with nativeSpoke(id, ok) when it has finished. */
    @JavascriptInterface
    public boolean speak(String id, String text, float rate) {
        return speech.speak(id, text, rate);
    }

    @JavascriptInterface
    public void quiet() {
        speech.quiet();
    }

    /** Android's own screen for voices and downloads. */
    @JavascriptInterface
    public void voiceSettings() {
        try {
            activity.startActivity(new Intent("com.android.settings.TTS_SETTINGS"));
        } catch (ActivityNotFoundException none) {
            // this phone has no such screen
        }
    }

    @JavascriptInterface
    public boolean canListen() {
        return speech.canListen();
    }

    /** Answers with nativeHearing(true or false) and then nativeHeard(error, [options]). */
    @JavascriptInterface
    public void listen() {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                activity.listen();
            }
        });
    }

    /** Answers with window.nativeReply(id, status, text); status 0 means no connection. */
    @JavascriptInterface
    public void request(final String id, final String method, final String path, final String body) {
        worker.execute(new Runnable() {
            @Override
            public void run() {
                int status = 0;
                String text = "";
                try {
                    HttpURLConnection c = (HttpURLConnection) new URL(API + path).openConnection();
                    try {
                        c.setConnectTimeout(15000);
                        c.setReadTimeout(30000);
                        c.setInstanceFollowRedirects(false);
                        c.setRequestMethod(method);
                        c.setRequestProperty("User-Agent", "Pohjoiseen/" + version());
                        c.setRequestProperty("Accept", "application/json");
                        String token = prefs.getString("token", null);
                        if (token != null) c.setRequestProperty("Authorization", "Bearer " + token);
                        if (!body.isEmpty()) {
                            byte[] bytes = body.getBytes("UTF-8");
                            c.setDoOutput(true);
                            c.setRequestProperty("Content-Type", "application/json");
                            c.setFixedLengthStreamingMode(bytes.length);
                            OutputStream out = c.getOutputStream();
                            out.write(bytes);
                            out.close();
                        }
                        int got = c.getResponseCode();
                        text = read(got < 400 ? c.getInputStream() : c.getErrorStream());
                        status = got;
                        if (status == 200 && (path.equals("/auth/login") || path.equals("/auth/signup"))) text = keepToken(text);
                        if (status == 401 && !path.equals("/auth/login")) signOut();
                    } finally {
                        c.disconnect();
                    }
                } catch (IOException offline) {
                    status = 0;
                }
                reply(id, status, text);
            }
        });
    }

    private static String read(InputStream in) throws IOException {
        if (in == null) return "";
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        byte[] buffer = new byte[8192];
        int n;
        while ((n = in.read(buffer)) > 0) {
            out.write(buffer, 0, n);
            if (out.size() > MAX_REPLY) throw new IOException("reply too large");
        }
        in.close();
        return out.toString("UTF-8");
    }

    private String keepToken(String text) {
        try {
            JSONObject reply = new JSONObject(text);
            prefs.edit().putString("token", reply.getString("token")).apply();
            reply.remove("token");
            return reply.toString();
        } catch (JSONException notOurApi) {
            return ""; // for example a bot-protection page
        }
    }

    private void reply(final String id, final int status, final String text) {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (activity.isDestroyed()) return;
                web.evaluateJavascript("window.nativeReply&&nativeReply(" + JSONObject.quote(id) + "," + status + "," + JSONObject.quote(text) + ")", null);
            }
        });
    }

    private DownloadManager downloads() {
        return (DownloadManager) activity.getSystemService(Context.DOWNLOAD_SERVICE);
    }

    /** Android's own download service fetches the update, so it carries on in the background. Returns its id, or "". */
    @JavascriptInterface
    public String download(String path, String version) {
        try {
            String name = "pohjoiseen-v" + version.replaceAll("[^0-9.]", "") + ".apk";
            File old = new File(activity.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS), name);
            old.delete();
            DownloadManager.Request r = new DownloadManager.Request(Uri.parse(API + path));
            r.setTitle("Pohjoiseen " + version);
            r.setMimeType(APK);
            r.setDestinationInExternalFilesDir(activity, Environment.DIRECTORY_DOWNLOADS, name);
            return String.valueOf(downloads().enqueue(r));
        } catch (RuntimeException noDownloadService) {
            return "";
        }
    }

    /** "done", "failed", "gone", or the bytes so far as a number. */
    @JavascriptInterface
    public String progress(String id) {
        Cursor c = downloads().query(new DownloadManager.Query().setFilterById(Long.parseLong(id)));
        if (c == null) return "gone";
        try {
            if (!c.moveToFirst()) return "gone";
            int status = c.getInt(c.getColumnIndexOrThrow(DownloadManager.COLUMN_STATUS));
            if (status == DownloadManager.STATUS_SUCCESSFUL) return "done";
            if (status == DownloadManager.STATUS_FAILED) return "failed";
            return String.valueOf(c.getLong(c.getColumnIndexOrThrow(DownloadManager.COLUMN_BYTES_DOWNLOADED_SO_FAR)));
        } finally {
            c.close();
        }
    }

    /** Opens Android's installer (it asks once to allow installs from this app). */
    @JavascriptInterface
    public boolean install(String id) {
        Uri uri = downloads().getUriForDownloadedFile(Long.parseLong(id));
        if (uri == null) return false;
        Intent i = new Intent(Intent.ACTION_VIEW);
        i.setDataAndType(uri, APK);
        i.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_ACTIVITY_NEW_TASK);
        try {
            activity.startActivity(i);
            return true;
        } catch (ActivityNotFoundException none) {
            return false;
        }
    }
}
