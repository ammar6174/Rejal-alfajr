package com.rijalalfajr.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

public class FajrWidgetActionReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context context, Intent intent) {
    if (!FajrWidgetProvider.ACTION_TOGGLE.equals(intent.getAction())) return;
    SharedPreferences prefs = context.getSharedPreferences("fajr_widget", Context.MODE_PRIVATE);
    boolean enabled = !prefs.getBoolean("alarms_enabled", false);
    prefs.edit().putBoolean("alarms_enabled", enabled).apply();
    if (enabled) {
      long base = prefs.getLong("fajr_base", 0L);
      if (base > 0L) AlarmScheduler.schedule(context, base);
      else prefs.edit().putBoolean("alarms_enabled", false).apply();
    } else {
      AlarmScheduler.cancel(context);
    }
    FajrWidgetProvider.refreshAll(context);
  }
}
