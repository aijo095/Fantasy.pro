package io.github.aijo095.fantasypro;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.NotificationManager;
import android.content.Context;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import com.google.androidbrowserhelper.trusted.LauncherActivity;
import org.json.JSONObject;

/** شاشة البداية: تجهز عنوان الإشعارات، وتفتح التطبيق وتسلّمه إياه حتى يرتبط بحساب المستخدم. */
public class Start extends LauncherActivity {
  private boolean gone;

  @Override protected boolean shouldLaunchImmediately() { return false; }
  @Override protected void onCreate(Bundle b) {
    super.onCreate(b); if (isFinishing()) return;
    Push.channel(this);
    if (BuildConfig.DEBUG && getIntent().getStringExtra("upd") != null) { Update.prefs(this).edit().putString("src", getIntent().getStringExtra("upd")).commit(); Update.tick(this, true); }
    Update.schedule(this);
    if (b == null && Update.remind(this)) { startActivityForResult(new Intent(this, Update.Ask.class), 3); return; }
    first();
  }
  private void first() {
    if (Build.VERSION.SDK_INT >= 33 && checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS) != PackageManager.PERMISSION_GRANTED && !Push.prefs(this).getBoolean("asked", false)) {
      Push.prefs(this).edit().putBoolean("asked", true).apply(); requestPermissions(new String[] { Manifest.permission.POST_NOTIFICATIONS }, 1);
    } else battery();
  }
  @Override public void onRequestPermissionsResult(int q, String[] p, int[] r) { super.onRequestPermissionsResult(q, p, r); if (q == 1) battery(); }

  /** مرة وحدة: نطلب من النظام ما يمنع الإشعارات لتوفير البطارية */
  @SuppressLint("BatteryLife") private void battery() {
    PowerManager m = (PowerManager) getSystemService(Context.POWER_SERVICE);
    if (enabled() && !Push.prefs(this).getBoolean("bat", false) && !m.isIgnoringBatteryOptimizations(getPackageName())) {
      Push.prefs(this).edit().putBoolean("bat", true).apply();
      try { startActivityForResult(new Intent(Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS, Uri.parse("package:" + getPackageName())), 2); return; } catch (Exception e) { /* التلفون ما يدعمها */ }
    }
    prepare();
  }
  @Override protected void onActivityResult(int q, int r, Intent d) { super.onActivityResult(q, r, d); if (q == 3) first(); else if (q == 2) prepare(); }
  private boolean enabled() { return ((NotificationManager) getSystemService(NOTIFICATION_SERVICE)).areNotificationsEnabled(); }

  private void prepare() {
    final Context c = getApplicationContext(); final boolean ready = !Push.prefs(c).getString("ep", "").isEmpty();
    final String test = BuildConfig.DEBUG ? getIntent().getStringExtra("vapid") : null;
    // بدون خدمات Google (أو هي ما تشتغل بهذا الجهاز): اتصال مباشر
    final boolean noG = !Push.hasGms(c) || Push.prefs(c).getBoolean("forced", false) || (test != null && getIntent().getBooleanExtra("ws", false));
    if (noG != Link.use(c)) { Push.prefs(c).edit().putBoolean("ws", noG).commit(); if (!noG) c.stopService(new android.content.Intent(c, Link.class)); }
    new Thread(new Runnable() { public void run() {
      try {
        String k = test != null ? test : new JSONObject(Push.http("GET", null)).optString("key", "");
        if (!k.isEmpty()) {
          if (!k.equals(Push.prefs(c).getString("vapid", k)) && !none(c)) { Push.prefs(c).edit().putString("vapid", k).commit(); Push.reset(c); }
          Push.register(c, k); wait4(c, noG ? 60 : 30);
          show1();
          // السيرفر شاف هذا العنوان ميت؟ نبدله، وإذا تكررت نترك Google ونتصل مباشرة
          if (!none(c) && dead(c, test)) { if (!noG && Push.prefs(c).getInt("n", 0) >= 4) { force(c); } else Push.reset(c); }
          // خدمة Google مرات تكون بعدها ما جاهزة (تلفون توّه مشتغل): نعيد بهدوء، وإذا ما نفعت خلال دقيقة نتصل مباشرة
          for (int n = 0; n < 12 && none(c); n++) { Thread.sleep(3000 + n * 500); if (none(c)) Push.register(c, k); }
          if (none(c) && !noG) force(c);
        }
      } catch (Exception e) { android.util.Log.w(Push.TAG, e.toString()); }
      show1();
    } }).start();
    if (ready) open();
  }
  private boolean dead(Context c, String test) {
    if (test != null) return getIntent().getBooleanExtra("dead", false);
    try { return Push.pair(c); } catch (Exception e) { return false; }
  }
  private static void force(Context c) throws Exception { Push.prefs(c).edit().putBoolean("forced", true).putBoolean("ws", true).remove("ep").commit(); Push.register(c, Push.prefs(c).getString("vapid", "")); }
  private static boolean none(Context c) { return Push.prefs(c).getString("ep", "").isEmpty(); }
  private static void wait4(Context c, int n) throws InterruptedException { for (int i = 0; i < n && none(c); i++) Thread.sleep(150); }
  private void show1() { runOnUiThread(new Runnable() { public void run() { open(); } }); }
  private void open() { if (gone || isFinishing()) return; gone = true; launchTwa(); }

  @Override protected Uri getLaunchingUrl() {
    Uri u = super.getLaunchingUrl();
    try {
      JSONObject s = Push.sub(this), o = new JSONObject().put("ok", enabled()).put("pid", Push.pid(this)).put("v", BuildConfig.VERSION_NAME).put("m", Link.use(this) ? "ws" : "fcm").put("st", Push.prefs(this).getString("st", "")); if (!s.getString("endpoint").isEmpty()) o.put("sub", s);
      String k = getIntent().getStringExtra("click"); if (k != null) o.put("click", new JSONObject(k).put("at", System.currentTimeMillis()));
      String f = u.getEncodedFragment(); return u.buildUpon().encodedFragment("np=" + Push.b64(o.toString().getBytes("UTF-8")) + (f == null ? "" : "&go=" + f)).build();
    } catch (Exception e) { return u; }
  }
}
