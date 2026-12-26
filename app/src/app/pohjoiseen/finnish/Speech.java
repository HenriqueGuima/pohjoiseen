package app.pohjoiseen.finnish;

import android.content.Intent;
import android.os.Bundle;
import android.speech.RecognitionListener;
import android.speech.RecognizerIntent;
import android.speech.SpeechRecognizer;
import android.speech.tts.TextToSpeech;
import android.speech.tts.UtteranceProgressListener;
import android.webkit.WebView;
import java.util.ArrayList;
import java.util.Locale;
import org.json.JSONArray;
import org.json.JSONObject;

/** The phone's own Finnish: its text-to-speech voice, and speech recognition to check what was said. */
final class Speech {
    private static final Locale FINNISH = new Locale("fi", "FI");
    private final MainActivity activity;
    private final WebView web;
    private TextToSpeech tts;
    private volatile String voice = "no";
    private SpeechRecognizer recognizer;

    Speech(MainActivity activity, WebView web) {
        this.activity = activity;
        this.web = web;
        tts = new TextToSpeech(activity.getApplicationContext(), new TextToSpeech.OnInitListener() {
            @Override
            public void onInit(int status) {
                if (status == TextToSpeech.SUCCESS && tts != null) findVoice();
            }
        });
    }

    private void findVoice() {
        int found = tts.isLanguageAvailable(FINNISH);
        if (found >= TextToSpeech.LANG_AVAILABLE) {
            tts.setLanguage(FINNISH);
            tts.setOnUtteranceProgressListener(new UtteranceProgressListener() {
                @Override
                public void onStart(String id) {
                }

                @Override
                public void onDone(String id) {
                    call("nativeSpoke", JSONObject.quote(id) + ",true");
                }

                @Override
                public void onError(String id) {
                    call("nativeSpoke", JSONObject.quote(id) + ",false");
                }
            });
            voice = "yes";
        } else if (found == TextToSpeech.LANG_MISSING_DATA) {
            voice = "download";
        }
    }

    /** "yes", "download" (known but not installed) or "no". */
    String voice() {
        return voice;
    }

    boolean speak(String id, String text, float rate) {
        if (!"yes".equals(voice)) return false;
        tts.setSpeechRate(rate);
        return tts.speak(text, TextToSpeech.QUEUE_FLUSH, null, id) == TextToSpeech.SUCCESS;
    }

    void quiet() {
        if (tts != null) tts.stop();
    }

    boolean canListen() {
        return SpeechRecognizer.isRecognitionAvailable(activity);
    }

    /** Call on the main thread, with the microphone allowed. Answers with nativeHeard(error or "", [what it may have been]). */
    void listen() {
        cancel();
        quiet();
        recognizer = SpeechRecognizer.createSpeechRecognizer(activity);
        recognizer.setRecognitionListener(new RecognitionListener() {
            @Override
            public void onResults(Bundle results) {
                ArrayList<String> all = results.getStringArrayList(SpeechRecognizer.RESULTS_RECOGNITION);
                heard("", all == null ? new JSONArray() : new JSONArray(all));
            }

            @Override
            public void onError(int error) {
                String why = "failed";
                if (error == SpeechRecognizer.ERROR_NO_MATCH || error == SpeechRecognizer.ERROR_SPEECH_TIMEOUT) why = "nothing";
                if (error == SpeechRecognizer.ERROR_NETWORK || error == SpeechRecognizer.ERROR_NETWORK_TIMEOUT || error == SpeechRecognizer.ERROR_SERVER) why = "offline";
                if (error == SpeechRecognizer.ERROR_INSUFFICIENT_PERMISSIONS) why = "denied";
                if (error >= 12) why = "language"; // language not supported or not downloaded (newer Android)
                heard(why, new JSONArray());
            }

            @Override
            public void onEndOfSpeech() {
                call("nativeHearing", "false");
            }

            @Override
            public void onReadyForSpeech(Bundle params) {
                call("nativeHearing", "true");
            }

            @Override
            public void onBeginningOfSpeech() {
            }

            @Override
            public void onRmsChanged(float db) {
            }

            @Override
            public void onBufferReceived(byte[] buffer) {
            }

            @Override
            public void onPartialResults(Bundle partial) {
            }

            @Override
            public void onEvent(int type, Bundle params) {
            }
        });
        Intent i = new Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM);
        i.putExtra(RecognizerIntent.EXTRA_LANGUAGE, "fi-FI");
        i.putExtra(RecognizerIntent.EXTRA_CALLING_PACKAGE, activity.getPackageName());
        i.putExtra(RecognizerIntent.EXTRA_MAX_RESULTS, 5);
        recognizer.startListening(i);
    }

    void heard(String error, JSONArray options) {
        call("nativeHeard", JSONObject.quote(error) + "," + options);
        cancel();
    }

    void cancel() {
        if (recognizer != null) recognizer.destroy();
        recognizer = null;
    }

    private void call(final String name, final String args) {
        activity.runOnUiThread(new Runnable() {
            @Override
            public void run() {
                if (!activity.isDestroyed()) web.evaluateJavascript("window." + name + "&&" + name + "(" + args + ")", null);
            }
        });
    }

    void close() {
        cancel();
        if (tts != null) tts.shutdown();
        tts = null;
    }
}
