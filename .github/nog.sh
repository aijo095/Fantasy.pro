P=io.github.aijo095.fantasypro; R=out/nog.txt
adb install -t test/app-debug.apk | tail -1 > $R; echo "gms: $(adb shell pm list packages | grep -cE 'google.android.gms|android.vending') chrome: $(adb shell pm list packages | grep -iE 'chrome|browser|webview' | tr '\n' ' ')" >> $R
adb shell dumpsys deviceidle whitelist +$P >/dev/null; K=$(node test/push.mjs key); adb logcat -c
adb shell am start -n $P/.Start --es vapid "$K" >> $R; sleep 30; adb exec-out screencap -p > out/c1.png
ep(){ adb logcat -d -s FPPush > /tmp/l; grep -o 'EP {.*' /tmp/l | tail -1 | sed 's/^EP //' > /tmp/sub.json; echo "ep: $(grep -o '"endpoint":"[^"]*' /tmp/sub.json | cut -c13-60)" >> $R; }
s1(){ echo "-- $1" >> $R; node test/push.mjs "$1" $2 2>&1 | tail -1 >> $R; sleep 7; echo "ظهر: $(adb shell dumpsys notification --noredact | grep -c "android.title=String ($1)")" >> $R; }
ep; adb logcat -d | grep -E "FPPush|FATAL|AndroidRuntime: " | grep -v "EP {" | tail -12 >> $R; adb shell dumpsys activity services $P | grep -E "ServiceRecord|isForeground" >> $R
s1 "ن1 مفتوح" n1; adb shell input keyevent HOME; adb shell 'kill -9 $(pidof io.github.aijo095.fantasypro)' ; adb root >/dev/null; sleep 4; adb shell 'kill -9 $(pidof io.github.aijo095.fantasypro)'; sleep 15; s1 "ن2 بعد القتل" n2
adb shell dumpsys battery unplug; adb shell input keyevent POWER; sleep 2; adb shell dumpsys deviceidle force-idle >/dev/null; sleep 30; s1 "ن3 نوم عميق" n3; adb shell dumpsys deviceidle unforce >/dev/null; adb shell input keyevent WAKEUP; adb shell wm dismiss-keyguard
adb shell cmd statusbar expand-notifications; sleep 3; adb exec-out screencap -p > out/c2.png
adb uninstall $P >/dev/null; adb install dist/FantasyPro-Android.apk | tail -1 >> $R; adb shell dumpsys deviceidle whitelist +$P >/dev/null; adb logcat -c; adb shell am start -n $P/.Start >/dev/null; sleep 30; adb shell cmd statusbar expand-notifications; sleep 3; adb exec-out screencap -p > out/c3.png; adb logcat -d | grep -E "FPPush|FATAL" | tail -6 >> $R
true
