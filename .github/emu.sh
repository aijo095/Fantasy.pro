P=io.github.aijo095.fantasypro; R=out/emu.txt
cr(){ adb shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'; adb shell am set-debug-app --persistent com.android.chrome; }
n(){ adb shell dumpsys notification --noredact | grep -A60 "pkg=$P" | grep -E "android.title=|android.bigText=|tag=" | head -${1:-8} >> $R; }
cr; adb install -t test/app-debug.apk | tee $R
adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb shell dumpsys deviceidle whitelist +$P >/dev/null
K=$(node test/push.mjs key); adb logcat -c
adb shell am start -n $P/.Start --es vapid "$K"; sleep 30
# ---- بدون Google ----
W="-f 0x10008000 -n $P/.Start --es vapid $K --ez ws true"
adb shell am force-stop $P; adb logcat -c; adb shell am start $W >/dev/null; sleep 30
ep(){ adb logcat -d -s FPPush > /tmp/l; grep -o 'EP {.*' /tmp/l | tail -1 | sed 's/^EP //' > /tmp/sub.json; echo "tokens: $(grep -o '"endpoint":"[^"]*' /tmp/l | cut -c13-50 | sort | uniq -c | tr '\n' ' ')" >> $R; }
s1(){ echo "-- $1" >> $R; node test/push.mjs "$1" $2 >> $R 2>&1; sleep 7; adb shell dumpsys notification --noredact | grep -c "android.title=String ($1)" >> $R; }
echo "=== Mozilla بدون Google" >> $R; node test/ws.mjs $K >> $R 2>&1; node test/ws.mjs $K empty >> $R 2>&1; adb logcat -d | grep -E "FPPush|FATAL|AndroidRuntime: |ForegroundService" | grep -v "EP {" | tail -25 >> $R; adb shell dumpsys activity services $P | grep -E "ServiceRecord|isForeground" >> $R; ep; [ -s /tmp/sub.json ] && [ $(wc -c < /tmp/sub.json) -gt 50 ] || exit 0; adb exec-out screencap -p > out/b1.png
s1 "م1 مفتوح" w1
adb shell input keyevent HOME; adb shell am force-stop com.android.chrome; adb shell am stack list >/dev/null 2>&1; T=$(adb shell dumpsys activity recents | grep -oE "taskId=[0-9]+" | head -1 | cut -d= -f2); adb shell am task remove $T 2>/dev/null; sleep 3
s1 "م2 انسحب من القائمة" w2
echo "kill -9 pid=$(adb shell pidof $P)" >> $R; adb root >/dev/null 2>&1; sleep 4; adb shell 'kill -9 $(pidof io.github.aijo095.fantasypro)'; sleep 12; echo "رجع pid=$(adb shell pidof $P)" >> $R
s1 "م3 بعد قتل العملية" w3
adb shell dumpsys battery unplug; adb shell input keyevent POWER; sleep 2; adb shell dumpsys deviceidle force-idle >> $R; sleep 45
s1 "م4 نوم عميق" w4
adb shell dumpsys deviceidle unforce >/dev/null; adb shell dumpsys battery reset; adb shell input keyevent WAKEUP; adb shell wm dismiss-keyguard
adb shell svc wifi disable; adb shell svc data disable; sleep 8; node test/push.mjs "م5 النت مقطوع" w5 >> $R 2>&1; sleep 4; adb shell svc wifi enable; adb shell svc data enable; sleep 25; echo "-- م5 بعد رجوع النت: $(adb shell dumpsys notification --noredact | grep -c 'android.title=String (م5')" >> $R
adb reboot; adb wait-for-device; while [ "$(adb shell getprop sys.boot_completed | tr -d '\r')" != 1 ]; do sleep 3; done; sleep 40
echo "بعد إعادة تشغيل الجهاز بدون فتح التطبيق pid=$(adb shell pidof $P)" >> $R; s1 "م6 بعد إعادة التشغيل" w6
adb shell cmd statusbar expand-notifications; sleep 3; adb exec-out screencap -p > out/b2.png; adb shell cmd statusbar collapse
adb logcat -d | grep -E "FPPush|FATAL|ForegroundService.*(Denied|NotAllowed)" | grep -v "EP {" | tail -12 >> $R
adb shell pm clear $P >/dev/null; adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb shell dumpsys deviceidle whitelist +$P >/dev/null; cr; adb logcat -c
echo "=== مسار Google (ما انكسر)" >> $R; adb shell am start -n $P/.Start --es vapid "$K" >/dev/null; sleep 20
for i in $(seq 1 24); do adb logcat -d -s FPPush | grep -q "EP {" && break; sleep 10; done; echo "token tries: $i" >> $R
ep(){ adb logcat -d -s FPPush > /tmp/l; grep -o 'EP {.*' /tmp/l | tail -1 | sed 's/^EP //' > /tmp/sub.json; echo "tokens: $(grep -o 'send.\{1,3\}/[^"]*' /tmp/l | cut -c6-28 | uniq -c | tr '\n' ' ')" >> $R; }
sleep 15; ep; grep -v "EP {" /tmp/l | tail -5 >> $R
adb exec-out screencap -p > out/b1.png
send(){ for a in 1 2 3; do O=$(node test/push.mjs "$1" $2 2>&1); echo "$O" >> $R; echo "$O" | grep -q '"gone":true' || break; echo "عنوان ميت → إصلاح ذاتي" >> $R; adb shell am start -f 0x10008000 -n $P/.Start --es vapid "$K" --ez dead true >/dev/null; sleep 25; ep; adb logcat -d -s FPPush | grep -c "reset" >> $R; done; }
echo "--- 1 مفتوح" >> $R; send "تجربة 1" t1; sleep 6; n
echo "--- إعادة فتح: لازم نفس العنوان" >> $R; adb shell am start -f 0x10008000 -n $P/.Start --es vapid "$K" >/dev/null; sleep 12; ep
adb shell input keyevent HOME; sleep 1; adb shell am kill $P; adb shell am force-stop com.android.chrome; sleep 3
echo "--- 2 العملية مسكّرة و Chrome متوقف: pid=[$(adb shell pidof $P)] chrome=[$(adb shell pidof com.android.chrome)]" >> $R; send "تجربة 2" t2; sleep 6; n 12
adb shell dumpsys battery unplug; adb shell input keyevent POWER; sleep 2; adb shell am kill $P; adb shell dumpsys deviceidle force-idle >> $R
echo "--- 3 الشاشة طافية ووضع النوم العميق" >> $R; send "تجربة 3" t3; sleep 8; n 16; adb shell dumpsys deviceidle unforce >/dev/null; adb shell dumpsys battery reset
adb shell input keyevent WAKEUP; adb shell wm dismiss-keyguard; sleep 2; adb shell cmd statusbar expand-notifications; sleep 1; adb shell cmd statusbar collapse
adb logcat -d | grep -E "FPPush|AndroidRuntime" | grep -v "EP {" | tail -4 >> $R
adb uninstall $P >/dev/null
tapx(){ adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; XY=$(adb shell cat /sdcard/u.xml | tr '>' '\n' | grep -iE "text=\"(Allow|ALLOW)\"" | head -1 | sed -E 's/.*bounds="\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]".*/\1 \2 \3 \4/'); set -- $XY; [ -n "$4" ] && adb shell input tap $((($1+$3)/2)) $((($2+$4)/2)); echo "tap Allow: $XY" >> $R; }
echo "--- نسخة النشر" >> $R; adb install dist/FantasyPro-Android.apk >> $R; adb shell pm verify-app-links --re-verify $P; sleep 12; adb shell pm get-app-links $P | grep vercel >> $R; adb logcat -c
adb shell monkey -p $P -c android.intent.category.LAUNCHER 1 >/dev/null; sleep 6; adb exec-out screencap -p > out/a1.png; tapx; sleep 4; adb exec-out screencap -p > out/a2.png; tapx; sleep 35; adb exec-out screencap -p > out/a3.png
adb shell dumpsys deviceidle whitelist | grep $P >> $R
adb logcat -d | grep -E "FPPush|FATAL" | tail -8 >> $R
true
