package com.rijalalfajr.app;
import android.app.*;import android.content.*;import android.os.*;import com.getcapacitor.*;import com.getcapacitor.annotation.*;
@CapacitorPlugin(name="Alarm")
public class AlarmPlugin extends Plugin {
 @PluginMethod public void schedule(PluginCall call){
  String iso=call.getString("fajr");if(iso==null){call.reject("Missing fajr time");return;}
  try{long base=java.time.Instant.parse(iso).toEpochMilli();int[] mins={0,15,20,40};
   for(int i=0;i<4;i++){Intent in=new Intent(getContext(),FajrAlarmReceiver.class);in.putExtra("index",i);PendingIntent pi=PendingIntent.getBroadcast(getContext(),700+i,in,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);AlarmManager am=(AlarmManager)getContext().getSystemService(Context.ALARM_SERVICE);am.setExactAndAllowWhileIdle(AlarmManager.RTC_WAKEUP,base+mins[i]*60000L,pi);}
   JSObject ret=new JSObject();ret.put("scheduled",true);call.resolve(ret);
  }catch(Exception e){call.reject(e.getMessage());}
 }
 @PluginMethod public void cancelToday(PluginCall call){AlarmManager am=(AlarmManager)getContext().getSystemService(Context.ALARM_SERVICE);for(int i=0;i<4;i++){Intent in=new Intent(getContext(),FajrAlarmReceiver.class);PendingIntent pi=PendingIntent.getBroadcast(getContext(),700+i,in,PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE);am.cancel(pi);}call.resolve();}
}
