package app.pohjoiseen.finnish;

import android.app.AlarmManager;
import android.app.Notification;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import java.text.SimpleDateFormat;
import java.util.Calendar;
import java.util.Locale;
import org.json.JSONException;
import org.json.JSONObject;

/**
 * The optional reminder: off until switched on in Settings, at the chosen time and days, and only when something is
 * due. The page hands over how much is due on each of the next 30 days, so after a month away it goes quiet by itself.
 * NotificationChannel and friends are newer than the API this compiles against, hence the reflection.
 */
public class Reminder extends BroadcastReceiver {
    private static final String CHANNEL = "reviews";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent.getAction() == null) show(context); // our own alarm; otherwise a restart, an update or a new clock
        schedule(context);
    }

    private static JSONObject plan(Context context) {
        try {
            return new JSONObject(context.getSharedPreferences("remind", Context.MODE_PRIVATE).getString("plan", "{}"));
        } catch (JSONException broken) {
            return new JSONObject();
        }
    }

    /** plan: {on, hour, minute, days: "1234567" with 1 for Monday, due: {"2026-12-27": 12}} */
    static void save(Context context, String plan) {
        SharedPreferences p = context.getSharedPreferences("remind", Context.MODE_PRIVATE);
        if (plan.equals(p.getString("plan", ""))) return;
        p.edit().putString("plan", plan).apply();
        schedule(context);
    }

    static void schedule(Context context) {
        AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
        PendingIntent mine = PendingIntent.getBroadcast(context, 0, new Intent(context, Reminder.class),
                PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
        alarms.cancel(mine);
        JSONObject plan = plan(context);
        String days = plan.optString("days");
        if (!plan.optBoolean("on") || days.isEmpty()) return;
        Calendar at = Calendar.getInstance();
        at.set(Calendar.HOUR_OF_DAY, plan.optInt("hour", 18));
        at.set(Calendar.MINUTE, plan.optInt("minute"));
        at.set(Calendar.SECOND, 0);
        for (int i = 0; i < 8; i++, at.add(Calendar.DATE, 1)) {
            int day = (at.get(Calendar.DAY_OF_WEEK) + 5) % 7 + 1; // Monday is 1
            if (at.getTimeInMillis() <= System.currentTimeMillis() || days.indexOf('0' + day) < 0) continue;
            alarms.setAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, at.getTimeInMillis(), mine);
            return;
        }
    }

    private static void show(Context context) {
        JSONObject plan = plan(context), due = plan.optJSONObject("due");
        int n = due == null ? 0 : due.optInt(new SimpleDateFormat("yyyy-MM-dd", Locale.US).format(Calendar.getInstance().getTime()));
        if (!plan.optBoolean("on") || n < 1) return;
        NotificationManager notes = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        try {
            Class<?> channel = Class.forName("android.app.NotificationChannel");
            Object c = channel.getConstructor(String.class, CharSequence.class, int.class).newInstance(CHANNEL, "Reviews", 2); // 2: no sound
            NotificationManager.class.getMethod("createNotificationChannel", channel).invoke(notes, c);
            Notification.Builder b = (Notification.Builder) Notification.Builder.class.getConstructor(Context.class, String.class).newInstance(context, CHANNEL);
            Intent open = new Intent(context, MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK);
            notes.notify(1, b.setSmallIcon(R.drawable.note).setColor(0xFF76D6BF).setAutoCancel(true)
                    .setContentTitle(n == 1 ? "1 thing is ready to review" : n + " things are ready to review")
                    .setContentText("Whenever it suits you.")
                    .setContentIntent(PendingIntent.getActivity(context, 1, open, PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE))
                    .build());
        } catch (ReflectiveOperationException impossible) {
            // Android 8 and later always have these
        }
    }

    static void clear(Context context) {
        ((NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE)).cancel(1);
    }

    static boolean allowed(Context context) {
        try {
            return (Boolean) NotificationManager.class.getMethod("areNotificationsEnabled").invoke(context.getSystemService(Context.NOTIFICATION_SERVICE));
        } catch (ReflectiveOperationException impossible) {
            return true;
        }
    }
}
