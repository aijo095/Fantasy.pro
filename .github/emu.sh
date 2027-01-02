P=io.github.aijo095.fantasypro; R=out/emu.txt
cr(){ adb shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'; adb shell am set-debug-app --persistent com.android.chrome; }
n(){ adb shell dumpsys notification --noredact | grep -A60 "pkg=$P" | grep -E "android.title=|android.bigText=|tag=" | head -${1:-8} >> $R; }
cr; adb install -t test/app-debug.apk | tee $R
adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb shell dumpsys deviceidle whitelist +$P >/dev/null
K=$(node test/push.mjs key); adb logcat -c
adb shell am start -n $P/.Start --es vapid "$K"; sleep 30
for i in $(seq 1 24); do adb logcat -d -s FPPush | grep -q "EP {" && break; [ $((i%4)) = 0 ] && adb shell am force-stop $P && adb shell am start -n $P/.Start --es vapid "$K" >/dev/null; sleep 10; done; echo "token tries: $i" >> $R
adb logcat -d -s FPPush > /tmp/l; grep -o 'EP {.*' /tmp/l | tail -1 | sed 's/^EP //' > /tmp/sub.json; echo "sub bytes: $(wc -c < /tmp/sub.json)" >> $R; grep -v "EP {" /tmp/l | tail -5 >> $R
adb exec-out screencap -p > out/b1.png
echo "--- 1 مفتوح" >> $R; node test/push.mjs "تجربة 1" t1 >> $R 2>&1; sleep 6; n
adb shell input keyevent HOME; sleep 1; adb shell am kill $P; adb shell am force-stop com.android.chrome; sleep 3
echo "--- 2 العملية مسكّرة و Chrome متوقف: pid=[$(adb shell pidof $P)] chrome=[$(adb shell pidof com.android.chrome)]" >> $R; node test/push.mjs "تجربة 2" t2 >> $R 2>&1; sleep 6; n 12
adb shell dumpsys battery unplug; adb shell input keyevent POWER; sleep 2; adb shell am kill $P; adb shell dumpsys deviceidle force-idle >> $R
echo "--- 3 الشاشة طافية ووضع النوم العميق" >> $R; node test/push.mjs "تجربة 3" t3 >> $R 2>&1; sleep 8; n 16; adb shell dumpsys deviceidle unforce >/dev/null; adb shell dumpsys battery reset
adb shell input keyevent WAKEUP; adb shell wm dismiss-keyguard; sleep 2; adb shell cmd statusbar expand-notifications; sleep 3; adb exec-out screencap -p > out/b2.png; adb shell cmd statusbar collapse
adb logcat -d | grep -E "FPPush|AndroidRuntime" | grep -v "EP {" | tail -15 >> $R
adb uninstall $P >/dev/null
if [ -f dist/FantasyPro-Android.apk ]; then echo "--- نسخة النشر" >> $R; adb install dist/FantasyPro-Android.apk >> $R; adb shell monkey -p $P -c android.intent.category.LAUNCHER 1 >/dev/null; sleep 5; adb exec-out screencap -p > out/a1.png
adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb shell am force-stop $P; adb shell monkey -p $P -c android.intent.category.LAUNCHER 1 >/dev/null; sleep 5; adb exec-out screencap -p > out/a2.png
adb shell dumpsys deviceidle whitelist +$P >/dev/null; adb shell am force-stop $P; adb shell monkey -p $P -c android.intent.category.LAUNCHER 1 >/dev/null; sleep 30; adb exec-out screencap -p > out/a3.png
adb logcat -d | grep -E "FPPush|AndroidRuntime.*(FATAL|Exception)" | tail -8 >> $R; fi
true
