package com.rijalalfajr.app;

import android.app.PendingIntent;
import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.widget.RemoteViews;
import org.json.JSONArray;
import org.json.JSONObject;

public class FajrWidgetProvider extends AppWidgetProvider {
  static final String ACTION_TOGGLE = "com.rijalalfajr.app.WIDGET_TOGGLE_ALARMS";
  static final String ACTION_SETTINGS = "com.rijalalfajr.app.WIDGET_OPEN_SETTINGS";
  private static final String PREFS = "fajr_widget";

  @Override public void onUpdate(Context context, AppWidgetManager manager, int[] ids) {
    for (int id : ids) updateOne(context, manager, id);
  }

  static void updateOne(Context context, AppWidgetManager manager, int id) {
    SharedPreferences prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.fajr_widget);
    boolean enabled = prefs.getBoolean("alarms_enabled", false);
    views.setTextViewText(R.id.widget_alarm_toggle, enabled ? "إيقاف المنبّهات" : "تشغيل المنبّهات");
    views.setTextViewText(R.id.widget_alarm_state, enabled ? "المنبّهات مفعّلة" : "المنبّهات متوقفة");
    views.setTextColor(R.id.widget_alarm_state, enabled ? Color.rgb(45, 104, 67) : Color.DKGRAY);
    views.setTextViewText(R.id.widget_streak, "سلسلة الالتزام: " + prefs.getString("streak", "0") + " أيام");

    String raw = prefs.getString("days_json", "[]");
    try {
      JSONArray days = new JSONArray(raw);
      int[] labels = {R.id.widget_day0_label,R.id.widget_day1_label,R.id.widget_day2_label,R.id.widget_day3_label,R.id.widget_day4_label,R.id.widget_day5_label,R.id.widget_day6_label};
      int[] marks = {R.id.widget_day0_mark,R.id.widget_day1_mark,R.id.widget_day2_mark,R.id.widget_day3_mark,R.id.widget_day4_mark,R.id.widget_day5_mark,R.id.widget_day6_mark};
      for (int i=0;i<7;i++) {
        JSONObject day = i < days.length() ? days.optJSONObject(i) : null;
        String label = day == null ? "—" : day.optString("label", "—");
        boolean done = day != null && day.optBoolean("done", false);
        views.setTextViewText(labels[i], label);
        views.setTextViewText(marks[i], done ? "✓" : "·");
        views.setTextColor(marks[i], done ? Color.rgb(39, 105, 65) : Color.GRAY);
      }
    } catch (Exception ignored) {}

    Intent toggle = new Intent(context, FajrWidgetActionReceiver.class).setAction(ACTION_TOGGLE);
    PendingIntent togglePending = PendingIntent.getBroadcast(context, 8101, toggle,
      PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
    views.setOnClickPendingIntent(R.id.widget_alarm_toggle, togglePending);

    Intent settings = context.getPackageManager().getLaunchIntentForPackage(context.getPackageName());
    if (settings != null) {
      settings.setAction(ACTION_SETTINGS);
      settings.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
      PendingIntent settingsPending = PendingIntent.getActivity(context, 8102, settings,
        PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE);
      views.setOnClickPendingIntent(R.id.widget_settings, settingsPending);
    }
    manager.updateAppWidget(id, views);
  }

  static void refreshAll(Context context) {
    AppWidgetManager manager = AppWidgetManager.getInstance(context);
    int[] ids = manager.getAppWidgetIds(new ComponentName(context, FajrWidgetProvider.class));
    for (int id : ids) updateOne(context, manager, id);
  }
}
