package io.github.aijo095.fantasypro;

import android.app.Activity;
import android.app.AlertDialog;
import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.job.JobInfo;
import android.app.job.JobParameters;
import android.app.job.JobScheduler;
import android.app.job.JobService;
import android.content.BroadcastReceiver;
import android.content.ComponentName;
import android.content.Context;
import android.content.DialogInterface;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageInfo;
import android.content.pm.PackageInstaller;
import android.media.AudioManager;
import android.net.Uri;
import android.os.Build;
import android.os.Bundle;
import android.os.PowerManager;
import android.provider.Settings;
import android.util.Log;
import android.widget.Toast;
import java.io.ByteArrayOutputStream;
import java.io.File;
import java.io.FileInputStream;
import java.io.FileOutputStream;
import java.io.InputStream;
import java.io.OutputStream;
import java.net.HttpURLConnection;
import java.net.URL;
import java.security.MessageDigest;
import java.util.concurrent.atomic.AtomicBoolean;
import org.json.JSONObject;

/**
 * التطبيق يحدّث نفسه: يشوف آخر إصدار منشور على GitHub، ينزّله ويتأكد من بصمته، ويثبته.
 * أندرويد 12 وفوق: بأول تحديث ينطلب إذن «السماح من هذا المصدر» مرة وحدة، وبعدها بصمت والشاشة مطفية.
 * الأقدم (أو إذا الجهاز رفض): ضغطة «تثبيت» وحدة.
 * نظام أندرويد نفسه يرفض أي ملف مو موقّع بنفس مفتاح التطبيق.
 */
public class Update extends JobService {
  static final String SRC = "https://github.com/aijo095/Fantasy.pro/releases/latest/download/android.json", TAG = "AppUpdate", CH = "app_update";
  private static final int DAILY = 41, SOON = 42; private static final long EVERY = 6 * 3600000L;
  private static final AtomicBoolean busy = new AtomicBoolean();
  private static Activity screen;

  static SharedPreferences prefs(Context c) { return c.getSharedPreferences("update", MODE_PRIVATE); }
  static File apk(Context c) { return new File(c.getFilesDir(), "update.apk"); }
  static long mine(Context c) { try { PackageInfo p = c.getPackageManager().getPackageInfo(c.getPackageName(), 0); return code(p); } catch (Exception e) { return Long.MAX_VALUE; } }
  @SuppressWarnings("deprecation") private static long code(PackageInfo p) { return Build.VERSION.SDK_INT >= 28 ? p.getLongVersionCode() : p.versionCode; }
  /** نسخة جديدة نازلة وجاهزة للتثبيت؟ */
  static boolean ready(Context c) { return prefs(c).getLong("code", 0) > mine(c) && apk(c).exists(); }
  /** لازم المستخدم يوافق بنفسه؟ */
  static boolean manual(Context c) { return Build.VERSION.SDK_INT < 31 || !c.getPackageManager().canRequestPackageInstalls() || prefs(c).getLong("ask", 0) == prefs(c).getLong("code", 0); }

  /* ---------- المواعيد ---------- */
  static void schedule(Context c) { job(c, DAILY, 12 * 3600000L, true); tick(c, false); }
  private static void job(Context c, int id, long every, boolean net) {
    try {
      JobScheduler s = (JobScheduler) c.getSystemService(JOB_SCHEDULER_SERVICE); if (s.getPendingJob(id) != null) return;
      JobInfo.Builder b = new JobInfo.Builder(id, new ComponentName(c, Update.class)).setPeriodic(every).setPersisted(true);
      if (net) b.setRequiredNetworkType(JobInfo.NETWORK_TYPE_ANY); s.schedule(b.build());
    } catch (Exception e) { Log.w(TAG, "job " + e); }
  }
  @Override public boolean onStartJob(final JobParameters p) { new Thread(new Runnable() { public void run() { work(getApplicationContext(), false); jobFinished(p, false); } }).start(); return true; }
  @Override public boolean onStopJob(JobParameters p) { return true; }
  /** فحص خفيف: ما يطلع للنت إلا كل 6 ساعات */
  static void tick(final Context c, final boolean now) { final Context a = c.getApplicationContext(); new Thread(new Runnable() { public void run() { work(a, now); } }).start(); }

  private static void work(Context c, boolean now) {
    if (!busy.compareAndSet(false, true)) return;
    try {
      SharedPreferences s = prefs(c); long t = System.currentTimeMillis(), last = s.getLong("last", 0);
      if (s.getLong("code", 0) != 0 && s.getLong("code", 0) <= mine(c)) done(c);
      if (now || t - last > EVERY || t < last) { fetch(c); s.edit().putLong("last", t).commit(); }
      if (ready(c)) apply(c);
    } catch (Exception e) { Log.w(TAG, e.toString()); } finally { busy.set(false); }
  }
  /** صرنا على النسخة الجديدة: ننظف */
  private static void done(Context c) {
    Log.i(TAG, "updated to " + mine(c)); apk(c).delete(); prefs(c).edit().remove("code").remove("name").remove("ask").remove("seen").remove("told").remove("fail").commit();
    ((JobScheduler) c.getSystemService(JOB_SCHEDULER_SERVICE)).cancel(SOON); ((NotificationManager) c.getSystemService(NOTIFICATION_SERVICE)).cancel(CH, 1);
  }

  /* ---------- التنزيل ---------- */
  private static InputStream open(String u) throws Exception {
    HttpURLConnection h = (HttpURLConnection) new URL(u).openConnection(); h.setConnectTimeout(15000); h.setReadTimeout(30000); h.setUseCaches(false);
    if (h.getResponseCode() != 200) throw new Exception("http " + h.getResponseCode()); return h.getInputStream();
  }
  private static void fetch(Context c) throws Exception {
    SharedPreferences s = prefs(c); ByteArrayOutputStream b = new ByteArrayOutputStream(); byte[] x = new byte[16384]; int n;
    InputStream in = open(BuildConfig.DEBUG ? s.getString("src", SRC) : SRC); while ((n = in.read(x)) > 0 && b.size() < 65536) b.write(x, 0, n); in.close();
    JSONObject o = new JSONObject(b.toString("UTF-8")); long v = o.getLong("code"); String url = o.getString("url"), sha = o.getString("sha256");
    if (v <= mine(c) || (v == s.getLong("code", 0) && apk(c).exists()) || v == s.getLong("bad", 0)) return;
    if (!BuildConfig.DEBUG && !url.startsWith("https://github.com/")) return;
    File f = new File(c.getFilesDir(), "update.part"); MessageDigest d = MessageDigest.getInstance("SHA-256"); long size = 0;
    in = open(url); OutputStream w = new FileOutputStream(f);
    try { while ((n = in.read(x)) > 0) { w.write(x, 0, n); d.update(x, 0, n); if ((size += n) > 80000000L) throw new Exception("too big"); } } finally { w.close(); in.close(); }
    StringBuilder h = new StringBuilder(); for (byte q : d.digest()) h.append(String.format(java.util.Locale.ROOT, "%02x", q));
    PackageInfo p = c.getPackageManager().getPackageArchiveInfo(f.getPath(), 0);
    if (!h.toString().equalsIgnoreCase(sha) || p == null || !c.getPackageName().equals(p.packageName) || code(p) != v) { f.delete(); throw new Exception("bad file"); }
    apk(c).delete(); if (!f.renameTo(apk(c))) throw new Exception("rename");
    s.edit().putLong("code", v).putString("name", o.optString("name")).remove("fail").commit(); Log.i(TAG, "ready " + v);
  }

  /* ---------- التثبيت ---------- */
  private static void apply(Context c) throws Exception {
    if (manual(c)) { tell(c); return; }
    PowerManager p = (PowerManager) c.getSystemService(POWER_SERVICE); AudioManager a = (AudioManager) c.getSystemService(AUDIO_SERVICE);
    // ما نقاطع أحد: ننتظر الشاشة تنطفي وما يكون صوت شغال
    if (p.isInteractive() || a.isMusicActive()) { job(c, SOON, 15 * 60000L, false); return; }
    install(c);
  }
  static void install(Context c) throws Exception {
    PackageInstaller pi = c.getPackageManager().getPackageInstaller();
    for (PackageInstaller.SessionInfo o : pi.getMySessions()) try { pi.abandonSession(o.getSessionId()); } catch (Exception e) { /* منتهية */ }
    PackageInstaller.SessionParams q = new PackageInstaller.SessionParams(PackageInstaller.SessionParams.MODE_FULL_INSTALL); q.setAppPackageName(c.getPackageName()); q.setSize(apk(c).length());
    if (Build.VERSION.SDK_INT >= 31) q.setRequireUserAction(PackageInstaller.SessionParams.USER_ACTION_NOT_REQUIRED);
    int id = pi.createSession(q); PackageInstaller.Session s = pi.openSession(id);
    try {
      OutputStream w = s.openWrite("app", 0, apk(c).length()); InputStream in = new FileInputStream(apk(c)); byte[] x = new byte[65536]; int n;
      try { while ((n = in.read(x)) > 0) w.write(x, 0, n); s.fsync(w); } finally { in.close(); w.close(); }
      s.commit(PendingIntent.getBroadcast(c, id, new Intent(c, Done.class), PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 31 ? PendingIntent.FLAG_MUTABLE : 0)).getIntentSender());
    } finally { s.close(); }
  }
  /** نتيجة التثبيت من النظام */
  public static class Done extends BroadcastReceiver {
    @SuppressWarnings("deprecation") @Override public void onReceive(Context c, Intent i) {
      int st = i.getIntExtra(PackageInstaller.EXTRA_STATUS, -99); SharedPreferences s = prefs(c); Log.i(TAG, "status " + st + " " + i.getStringExtra(PackageInstaller.EXTRA_STATUS_MESSAGE));
      if (st == PackageInstaller.STATUS_SUCCESS) return;
      if (st == PackageInstaller.STATUS_PENDING_USER_ACTION) {
        Intent x = i.getParcelableExtra(Intent.EXTRA_INTENT);
        if (screen != null && x != null) { try { screen.startActivityForResult(x, 5); return; } catch (Exception e) { Log.w(TAG, e.toString()); } }
        s.edit().putLong("ask", s.getLong("code", 0)).commit(); tell(c); return;
      }
      boolean cancel = st == PackageInstaller.STATUS_FAILURE_ABORTED; int f = s.getInt("fail", 0) + (cancel ? 0 : 1); SharedPreferences.Editor e = s.edit().putInt("fail", f).putLong("ask", s.getLong("code", 0));
      // ملف ما يركب على هذا الجهاز: نتركه وننتظر الإصدار البعده
      if (f >= 3) { e.putLong("bad", s.getLong("code", 0)).remove("code"); apk(c).delete(); } e.commit();
      if (screen != null) { if (!cancel) Toast.makeText(c, "ما كمل التحديث. تأكد من المساحة وجرّب مرة ثانية", Toast.LENGTH_LONG).show(); screen.finish(); }
    }
  }
  /** بعد ما يتحدث التطبيق: ننظف ونرجع الموعد */
  public static class Fresh extends BroadcastReceiver { @Override public void onReceive(Context c, Intent i) { if (Intent.ACTION_MY_PACKAGE_REPLACED.equals(i.getAction())) schedule(c); } }

  /** إشعار واحد لكل إصدار */
  private static void tell(Context c) {
    SharedPreferences s = prefs(c); long v = s.getLong("code", 0); if (s.getLong("told", 0) == v) return;
    NotificationManager m = (NotificationManager) c.getSystemService(NOTIFICATION_SERVICE); if (!m.areNotificationsEnabled()) return;
    if (Build.VERSION.SDK_INT >= 26) m.createNotificationChannel(new NotificationChannel(CH, "تحديث التطبيق", NotificationManager.IMPORTANCE_DEFAULT));
    Notification.Builder b = Build.VERSION.SDK_INT >= 26 ? new Notification.Builder(c, CH) : new Notification.Builder(c);
    m.notify(CH, 1, b.setSmallIcon(R.drawable.ic_stat).setContentTitle("نسخة جديدة من " + c.getString(R.string.app_name)).setContentText("نزلت وجاهزة، اضغط حتى تتثبت").setAutoCancel(true)
      .setContentIntent(PendingIntent.getActivity(c, 41, new Intent(c, Ask.class).setAction("go").addFlags(Intent.FLAG_ACTIVITY_NEW_TASK), PendingIntent.FLAG_UPDATE_CURRENT | PendingIntent.FLAG_IMMUTABLE)).build());
    s.edit().putLong("told", v).commit();
  }
  /** نذكّره عند فتح التطبيق مرة باليوم، وبس إذا الجهاز يحتاج موافقته */
  static boolean remind(Context c) { return ready(c) && manual(c) && Math.abs(System.currentTimeMillis() - prefs(c).getLong("seen", 0)) > 24 * 3600000L; }

  /** نافذة التحديث: تنفتح من الإشعار أو عند فتح التطبيق */
  public static class Ask extends Activity {
    private boolean out; // طالعين لشاشة النظام (مرات النظام يسكّر التطبيق من ينطي الإذن، ويرجعه بعدها)
    @Override protected void onSaveInstanceState(Bundle b) { super.onSaveInstanceState(b); b.putBoolean("out", out); }
    @Override protected void onCreate(Bundle b) {
      super.onCreate(b); screen = this; if (!ready(this)) { finish(); return; } if (b != null && b.getBoolean("out")) { out = true; return; }
      if ("go".equals(getIntent().getAction())) { go(); return; }
      prefs(this).edit().putLong("seen", System.currentTimeMillis()).apply();
      new AlertDialog.Builder(this, android.R.style.Theme_DeviceDefault_Light_Dialog_Alert).setTitle("نسخة جديدة من " + getString(R.string.app_name))
        .setMessage("نزلت وجاهزة للتثبيت. حسابك وإعداداتك تبقى مثل ما هي.")
        .setPositiveButton("حدّث الآن", new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int w) { go(); } })
        .setNegativeButton("بعدين", new DialogInterface.OnClickListener() { public void onClick(DialogInterface d, int w) { finish(); } })
        .setOnCancelListener(new DialogInterface.OnCancelListener() { public void onCancel(DialogInterface d) { finish(); } }).show();
    }
    private void go() {
      if (Build.VERSION.SDK_INT >= 26 && !getPackageManager().canRequestPackageInstalls()) {
        Toast.makeText(this, "فعّل «السماح من هذا المصدر» وارجع. تنطلب مرة وحدة بس", Toast.LENGTH_LONG).show();
        try { out = true; startActivityForResult(new Intent(Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, Uri.parse("package:" + getPackageName())), 4); return; } catch (Exception e) { /* الجهاز ما عنده هذي الشاشة */ }
      }
      put();
    }
    private void put() { Toast.makeText(this, "جاي يتثبت…", Toast.LENGTH_SHORT).show(); final Context c = getApplicationContext(); new Thread(new Runnable() { public void run() { try { install(c); } catch (final Exception e) { Log.w(TAG, e.toString()); runOnUiThread(new Runnable() { public void run() { finish(); } }); } } }).start(); }
    @Override protected void onActivityResult(int q, int r, Intent d) {
      super.onActivityResult(q, r, d); out = false;
      if (q == 4) { if (Build.VERSION.SDK_INT >= 26 && getPackageManager().canRequestPackageInstalls()) put(); else finish(); } else if (q == 5) finish();
    }
    @Override protected void onDestroy() { if (screen == this) screen = null; super.onDestroy(); }
  }
}
