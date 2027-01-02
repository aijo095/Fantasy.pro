P=io.github.aijo095.fantasypro; A=$1; R=out/upd$A.txt; mkdir -p out; : > $R
git fetch -q origin apps-out; for f in app-debug.apk app-next.apk; do git show FETCH_HEAD:$f > /tmp/$f; done
mkdir -p /tmp/w; cp /tmp/app-next.apk /tmp/w/; echo "{\"code\":99,\"name\":\"9.9.9\",\"url\":\"http://10.0.2.2:8000/app-next.apk\",\"sha256\":\"$(sha256sum /tmp/app-next.apk | cut -d' ' -f1)\"}" > /tmp/w/android.json
echo "{\"code\":99,\"name\":\"9.9.9\",\"url\":\"http://10.0.2.2:8000/app-next.apk\",\"sha256\":\"00\"}" > /tmp/w/bad.json
nohup python3 -m http.server 8000 --directory /tmp/w >/dev/null 2>&1 </dev/null &
W=$!
v(){ echo "$1: $(adb shell dumpsys package $P | grep -m1 versionName | tr -d ' \r')" >> $R; }
L(){ adb logcat -d | grep -E "AppUpdate|FATAL|AndroidRuntime: |BAL|Background activity" | tail -${1:-15} | cut -c1-260 >> $R; }
s(){ adb exec-out screencap -p > out/u$A-$1.png; }
tx(){ adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; XY=$(adb shell cat /sdcard/u.xml | tr '>' '\n' | grep -iE "$1" | tail -1 | sed -E 's/.*bounds="\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]".*/\1 \2 \3 \4/'); echo "tap $1: $XY" >> $R; set -- $XY; [ -n "$4" ] && adb shell input tap $((($1+$3)/2)) $((($2+$4)/2)); }
adb shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'; adb shell am set-debug-app --persistent com.android.chrome
adb install -t /tmp/app-debug.apk | tail -1 >> $R; adb shell pm grant $P android.permission.POST_NOTIFICATIONS 2>/dev/null; adb shell dumpsys deviceidle whitelist +$P >/dev/null; v قبل
st(){ adb shell am start -f 0x10008000 -n $P/.Start "$@" >/dev/null; }
echo "-- ملف بصمته غلط لازم ينرفض" >> $R; adb logcat -c; st --es upd http://10.0.2.2:8000/bad.json; sleep 20; L 4; v "بعد الغلط"
echo "-- تحديث صحيح والشاشة شغالة" >> $R; adb logcat -c; st --es upd http://10.0.2.2:8000/android.json; sleep 25; L 6; v "والشاشة شغالة"; s 1
adb shell dumpsys jobscheduler $P | grep -E "JOB #" | head >> $R
if [ $A -ge 31 ]; then
  adb shell dumpsys notification --noredact | grep -A40 "pkg=$P" | grep -E "android.title=|android.text=" >> $R
  st; sleep 6; s 2; tx 'حدّث الآن'; sleep 5; s 3; tx 'class="android.widget.Switch"'; sleep 3; adb shell input keyevent BACK; sleep 5; s 4; tx 'text="(Install|Update)"'; sleep 15; s 5; v "بعد الإذن"
  adb logcat -d | grep -E "AppUpdate|FATAL" | tail -6 | cut -c1-200 >> $R; adb logcat -c; st; sleep 14; s 6; v النهاية; adb shell run-as $P ls files >> $R
  echo "-- التحديث البعده: صامت" >> $R; sleep 30; adb install -r -d -t /tmp/app-debug.apk | tail -1 >> $R; adb shell appops get $P REQUEST_INSTALL_PACKAGES >> $R; adb logcat -c; st --es upd http://10.0.2.2:8000/android.json; sleep 20
  adb shell input keyevent POWER; sleep 3; adb shell cmd jobscheduler run -f $P 42 >/dev/null 2>&1; sleep 15; v "بعد ما انطفت الشاشة"; adb logcat -d | grep -E "AppUpdate|FATAL" | tail -5 | cut -c1-200 >> $R; adb shell input keyevent WAKEUP; adb shell wm dismiss-keyguard; sleep 4; s 7
else
  adb shell dumpsys notification --noredact | grep -A40 "pkg=$P" | grep -E "android.title=|android.text=" >> $R
  st; sleep 6; s 2; tx 'حدّث الآن'; sleep 5; s 3; tx 'class="android.widget.Switch"'; sleep 2; adb shell input keyevent BACK; sleep 6; s 4; tx 'text="(Install|Update)"'; sleep 15; s 5; L; v "بعد الموافقة"
  tx 'text="Done"'; adb logcat -c; st; sleep 12; s 6; L 5; v النهاية; adb shell run-as $P ls files >> $R
fi
kill $W
true
