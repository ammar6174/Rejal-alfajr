package com.rejalalfajr.app;

import android.app.AlarmManager;
import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;

public final class AlarmScheduler {
  private static final String PREFS = "fajr_widget";
  private static final int[] OFFSETS = {0, 15, 20, 40};
  private AlarmScheduler() {}

  public static void schedule(Context context, long fajrMillis) {
    SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    prefs.edit().putLong("fajr_base", fajrMillis).putBoolean("alarms_enabled", true).apply();
    long now = System.currentTimeMillis();
    while (fajrMillis <= now) fajrMillis += 24L * 60L * 60L * 1000L;
    AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
    for (int i = 0; i < OFFSETS.length; i++) {
      Intent intent = new Intent(context, FajrAlarmReceiver.class).putExtra("index", i);
      PendingIntent pending = PendingIntent.getBroadcast(context, 700 + i, intent,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
      long trigger = fajrMillis + OFFSETS[i] * 60_000L;
      if (manager != null) {
        if (Build.VERSION.SDK_INT >= 23) manager.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP, trigger, pending);
        else manager.setExact(AlarmManager.RTC_WAKEUP, trigger, pending);
      }
    }
  }

  public static void cancel(Context context) {
    AlarmManager manager = (AlarmManager) context.getSystemService(Context.ALARM_SERVICE);
    for (int i = 0; i < OFFSETS.length; i++) {
      Intent intent = new Intent(context, FajrAlarmReceiver.class);
      PendingIntent pending = PendingIntent.getBroadcast(context, 700 + i, intent,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
      if (manager != null) manager.cancel(pending);
    }
  }

  public static void updateWidget(Context context) {
    android.appwidget.AppWidgetManager manager = android.appwidget.AppWidgetManager.getInstance(context);
    android.content.ComponentName component = new android.content.ComponentName(context, FajrWidgetProvider.class);
    int[] ids = manager.getAppWidgetIds(component);
    new FajrWidgetProvider().onUpdate(context, manager, ids);
  }
}
