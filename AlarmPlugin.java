package com.rejalalfajr.app;

import android.app.Activity;
import androidx.activity.result.ActivityResult;
import android.content.Context;
import android.content.Intent;
import android.media.MediaPlayer;
import android.net.Uri;
import android.provider.OpenableColumns;
import android.database.Cursor;
import android.content.SharedPreferences;
import android.os.Build;
import android.provider.Settings;
import com.getcapacitor.*;
import com.getcapacitor.annotation.*;

@CapacitorPlugin(name="Alarm")
public class AlarmPlugin extends Plugin {
  private static final String PREFS = "fajr_widget";
  private static MediaPlayer previewPlayer;

  @PluginMethod public void schedule(PluginCall call) {
    String iso = call.getString("fajr");
    if (iso == null) { call.reject("Missing fajr time"); return; }
    try {
      if (Build.VERSION.SDK_INT >= 24) {
        android.app.NotificationManager notifications = (android.app.NotificationManager) getContext().getSystemService(Context.NOTIFICATION_SERVICE);
        if (notifications != null && !notifications.areNotificationsEnabled()) {
          requestNotificationAccess();
          call.reject("فعّل إشعارات رجال الفجر من إعدادات Android، ثم ارجع واضغط تفعيل المنبّهات مرة أخرى.");
          return;
        }
      }
      long base = java.time.Instant.parse(iso).toEpochMilli();
      AlarmScheduler.schedule(getContext(), base);
      AlarmScheduler.updateWidget(getContext());
      JSObject ret = new JSObject(); ret.put("scheduled", true); call.resolve(ret);
    } catch (SecurityException denied) {
      requestExactAlarmAccess();
      call.reject("اسمح لرجال الفجر بالمنبّهات الدقيقة من إعدادات Android، ثم ارجع واضغط تفعيل منبهات الفجر مرة أخرى.");
    } catch (Exception e) { call.reject(e.getMessage()); }
  }

  private void requestNotificationAccess() {
    try {
      Intent intent;
      if (Build.VERSION.SDK_INT >= 26) {
        intent = new Intent(Settings.ACTION_APP_NOTIFICATION_SETTINGS);
        intent.putExtra(Settings.EXTRA_APP_PACKAGE, getContext().getPackageName());
      } else {
        intent = new Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS);
        intent.setData(Uri.parse("package:" + getContext().getPackageName()));
      }
      getActivity().startActivity(intent);
    } catch (Exception ignored) {}
  }

  private void requestExactAlarmAccess() {
    if (Build.VERSION.SDK_INT >= 31) {
      try {
        Intent intent = new Intent(Settings.ACTION_REQUEST_SCHEDULE_EXACT_ALARM);
        intent.setData(Uri.parse("package:" + getContext().getPackageName()));
        getActivity().startActivity(intent);
      } catch (Exception ignored) {}
    }
  }

  @PluginMethod public void cancelToday(PluginCall call) {
    SharedPreferences prefs = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    long base = prefs.getLong("fajr_base", 0L);
    AlarmScheduler.cancel(getContext());
    if (base > 0L && prefs.getBoolean("alarms_enabled", false)) {
      try { AlarmScheduler.schedule(getContext(), base + 24L * 60L * 60L * 1000L); }
      catch (SecurityException denied) { prefs.edit().putBoolean("alarms_enabled", false).apply(); }
    } else {
      prefs.edit().putBoolean("alarms_enabled", false).apply();
    }
    AlarmScheduler.updateWidget(getContext());
    call.resolve();
  }

  @PluginMethod public void setWidgetData(PluginCall call) {
    String days = call.getString("daysJson", "[]");
    String streak = call.getString("streak", "0");
    getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit()
      .putString("days_json", days).putString("streak", streak).apply();
    FajrWidgetProvider.refreshAll(getContext());
    call.resolve();
  }

  @PluginMethod public void setAlarmsEnabled(PluginCall call) {
    boolean enabled = call.getBoolean("enabled", false);
    SharedPreferences prefs = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    if (enabled) {
      long base = prefs.getLong("fajr_base", 0L);
      if (base == 0L) { call.reject("فعّل المنبّهات من التطبيق أولًا لتحديد موعد الفجر."); return; }
      try { AlarmScheduler.schedule(getContext(), base); }
      catch (SecurityException denied) { requestExactAlarmAccess(); call.reject("اسمح بالمنبّهات الدقيقة من إعدادات Android ثم أعد المحاولة."); return; }
    } else {
      prefs.edit().putBoolean("alarms_enabled", false).apply();
      AlarmScheduler.cancel(getContext());
    }
    AlarmScheduler.updateWidget(getContext());
    JSObject result = new JSObject(); result.put("enabled", enabled); call.resolve(result);
  }

  @PluginMethod public void getAlarmTones(PluginCall call) {
    SharedPreferences prefs = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE);
    JSObject result = new JSObject();
    for (int i=0;i<3;i++) {
      String tone = prefs.getString("tone"+i, "");
      result.put("tone"+i, tone);
      result.put("toneName"+i, tone == null || tone.isEmpty() ? "" : displayName(Uri.parse(tone)));
    }
    result.put("enabled", prefs.getBoolean("alarms_enabled", false));
    call.resolve(result);
  }

  @PluginMethod public void pickAlarmTone(PluginCall call) {
    int index = call.getInt("index", 0);
    if (index < 0 || index > 2) { call.reject("Invalid alarm index"); return; }
    Intent intent = new Intent(Intent.ACTION_OPEN_DOCUMENT);
    intent.addCategory(Intent.CATEGORY_OPENABLE);
    intent.setType("audio/*");
    intent.addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION | Intent.FLAG_GRANT_PERSISTABLE_URI_PERMISSION);
    startActivityForResult(call, intent, "handleTonePickerResult");
  }

  @ActivityCallback private void handleTonePickerResult(PluginCall call, ActivityResult result) {
    if (call == null) return;
    if (result.getResultCode() != Activity.RESULT_OK || result.getData() == null || result.getData().getData() == null) {
      call.reject("لم يتم اختيار ملف صوتي."); return;
    }
    Uri uri = result.getData().getData();
    int index = call.getInt("index", 0);
    try { getContext().getContentResolver().takePersistableUriPermission(uri, Intent.FLAG_GRANT_READ_URI_PERMISSION); }
    catch (Exception ignored) {}
    getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString("tone"+index, uri.toString()).apply();
    JSObject ret = new JSObject(); ret.put("uri", uri.toString()); ret.put("index", index);
    ret.put("name", displayName(uri)); call.resolve(ret);
  }

  private String displayName(Uri uri) {
    Cursor cursor = getContext().getContentResolver().query(uri, null, null, null, null);
    if (cursor != null) {
      try { int column = cursor.getColumnIndex(OpenableColumns.DISPLAY_NAME); if (cursor.moveToFirst() && column >= 0) return cursor.getString(column); }
      finally { cursor.close(); }
    }
    return "نغمة من الهاتف";
  }

  @PluginMethod public void previewAlarmTone(PluginCall call) {
    int index = call.getInt("index", 0);
    if (index < 0 || index > 2) { call.reject("Invalid alarm index"); return; }
    String raw = getContext().getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString("tone"+index, "");
    if (raw == null || raw.isEmpty()) { call.reject("اختر نغمة لهذا المنبّه أولًا."); return; }
    try {
      if (previewPlayer != null) { previewPlayer.release(); previewPlayer = null; }
      previewPlayer = MediaPlayer.create(getContext(), Uri.parse(raw));
      if (previewPlayer == null) { call.reject("تعذر تشغيل الملف الصوتي."); return; }
      previewPlayer.setOnCompletionListener(p -> { p.release(); if (previewPlayer == p) previewPlayer = null; });
      previewPlayer.setOnErrorListener((p, what, extra) -> { p.release(); if (previewPlayer == p) previewPlayer = null; return true; });
      previewPlayer.start();
      call.resolve();
    } catch (Exception e) { call.reject(e.getMessage()); }
  }
}
