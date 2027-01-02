P=io.github.aijo095.fantasypro; R=out/emu.txt
cr(){ adb shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'; adb shell am set-debug-app --persistent com.android.chrome; }
n(){ adb shell dumpsys notification --noredact | grep -A60 "pkg=$P" | grep -E "android.title=|android.bigText=|tag=" | head -${1:-8} >> $R; }
cr; adb install -t test/app-debug.apk | tee $R
adb shell pm grant $P android.permission.POST_NOTIFICATIONS; adb shell dumpsys deviceidle whitelist +$P >/dev/null
K=$(node test/push.mjs key); adb logcat -c
adb shell am start -n $P/.Start --es vapid "$K"; sleep 30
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
adb shell input keyevent WAKEUP; adb shell wm dismiss-keyguard; sleep 2; adb shell cmd statusbar expand-notifications; sleep 3; adb exec-out screencap -p > out/b2.png; adb shell cmd statusbar collapse
adb logcat -d | grep -E "FPPush|AndroidRuntime" | grep -v "EP {" | tail -4 >> $R
adb uninstall $P >/dev/null
tapx(){ adb shell uiautomator dump /sdcard/u.xml >/dev/null 2>&1; XY=$(adb shell cat /sdcard/u.xml | tr '>' '\n' | grep -iE "text=\"(Allow|ALLOW)\"" | head -1 | sed -E 's/.*bounds="\[([0-9]+),([0-9]+)\]\[([0-9]+),([0-9]+)\]".*/\1 \2 \3 \4/'); set -- $XY; [ -n "$4" ] && adb shell input tap $((($1+$3)/2)) $((($2+$4)/2)); echo "tap Allow: $XY" >> $R; }
echo "--- نسخة النشر" >> $R; adb install dist/FantasyPro-Android.apk >> $R; adb shell pm verify-app-links --re-verify $P; sleep 12; adb shell pm get-app-links $P | grep vercel >> $R; adb logcat -c
adb shell monkey -p $P -c android.intent.category.LAUNCHER 1 >/dev/null; sleep 6; adb exec-out screencap -p > out/a1.png; tapx; sleep 4; adb exec-out screencap -p > out/a2.png; tapx; sleep 35; adb exec-out screencap -p > out/a3.png
adb shell dumpsys deviceidle whitelist | grep $P >> $R
adb logcat -d | grep -E "FPPush|FATAL" | tail -8 >> $R
true
