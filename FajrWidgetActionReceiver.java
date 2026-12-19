package com.rejalalfajr.app;

import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;

public class FajrWidgetActionReceiver extends BroadcastReceiver {
  @Override public void onReceive(Context context, Intent intent) {
    if (!FajrWidgetProvider.ACTION_TOGGLE.equals(intent.getAction())) return;
    SharedPreferences prefs = context.getSharedPreferences("fajr_widget", Context.MODE_PRIVATE);
    boolean enabled = !prefs.getBoolean("alarms_enabled", false);
    if (enabled) {
      long base = prefs.getLong("fajr_base", 0L);
      if (base <= 0L) {
        Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (launch != null) { launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP); context.startActivity(launch); }
        return;
      }
      try { AlarmScheduler.schedule(context, base); }
      catch (SecurityException denied) {
        prefs.edit().putBoolean("alarms_enabled", false).apply();
        Intent launch = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
        if (launch != null) { launch.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP); context.startActivity(launch); }
      }
    } else {
      prefs.edit().putBoolean("alarms_enabled", false).apply();
      AlarmScheduler.cancel(context);
    }
    FajrWidgetProvider.refreshAll(context);
  }
}
