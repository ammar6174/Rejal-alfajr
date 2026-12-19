package com.rejalalfajr.app;

import android.app.*;
import android.content.*;
import android.os.Build;

public class FajrAlarmActionReceiver extends BroadcastReceiver {
  static final String ACTION_WAKE = "com.rejalalfajr.app.ALARM_WAKE_CONFIRMED";
  static final String ACTION_TIMEOUT = "com.rejalalfajr.app.ALARM_WAKE_TIMEOUT";

  @Override public void onReceive(Context context, Intent intent) {
    int index = intent.getIntExtra("index", -1);
    if (index < 0 || index > 2) return;
    android.content.SharedPreferences prefs = context.getSharedPreferences("fajr_widget", Context.MODE_PRIVATE);
    if (!prefs.getBoolean("wake_pending_" + index, false)) return;

    boolean woke = ACTION_WAKE.equals(intent.getAction());
    prefs.edit().putBoolean("wake_pending_" + index, false)
      .putString("wake_result_" + index, woke ? "awake" : "missed").apply();

    if (woke) {
      Intent timeoutIntent = new Intent(context, FajrAlarmActionReceiver.class)
        .setAction(ACTION_TIMEOUT).putExtra("index", index);
      PendingIntent timeoutPending = PendingIntent.getBroadcast(context, 950 + index, timeoutIntent,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
      AlarmManager alarms = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
      if (alarms != null) alarms.cancel(timeoutPending);

      long base = prefs.getLong("fajr_base", 0L);
      if (base > 0L) {
        long nextFajr = index < 2 ? base + 24L * 60L * 60L * 1000L : base;
        try { AlarmScheduler.schedule(context, nextFajr); }
        catch (SecurityException denied) { prefs.edit().putBoolean("alarms_enabled", false).apply(); AlarmScheduler.updateWidget(context); }
      }
    }

    NotificationManager manager = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
    if (manager != null) {
      String message = woke ? "استيقظت على هذا المنبه" : "لم تستيقظ على هذا المنبه";
      Notification.Builder builder = Build.VERSION.SDK_INT >= 26
        ? new Notification.Builder(context, "fajr-reminders-" + index + "-" + toneHash(context, index))
        : new Notification.Builder(context);
      builder.setSmallIcon(context.getApplicationInfo().icon)
        .setContentTitle("رجال الفجر")
        .setContentText(message)
        .setAutoCancel(true).setPriority(Notification.PRIORITY_DEFAULT);
      manager.notify(900 + index, builder.build());
    }
  }

  private String toneHash(Context context, int index) {
    String tone = context.getSharedPreferences("fajr_widget", Context.MODE_PRIVATE).getString("tone" + index, "");
    return tone == null || tone.isEmpty() ? "default" : Integer.toHexString(tone.hashCode());
  }
}