P=io.github.aijo095.fantasypro
adb install dist/FantasyPro-Android.apk | tee out/emu.txt
adb shell 'echo "chrome --disable-fre --no-default-browser-check --no-first-run" > /data/local/tmp/chrome-command-line'
adb shell am set-debug-app --persistent com.android.chrome
adb shell pm verify-app-links --re-verify $P; sleep 12
adb shell pm get-app-links $P >> out/emu.txt
adb shell monkey -p $P -c android.intent.category.LAUNCHER 1; sleep 3; adb exec-out screencap -p > out/a1.png
sleep 35; adb exec-out screencap -p > out/a2.png
adb shell dumpsys activity activities | grep -m3 -i "ResumedActivity" >> out/emu.txt
adb shell dumpsys package com.android.chrome | grep -m1 versionName >> out/emu.txt
adb logcat -d | grep -iE "AndroidRuntime|TWA|digital|$P" | tail -25 >> out/emu.txt
adb shell input keyevent HOME; sleep 2; adb shell input swipe 540 1900 540 500; sleep 3; adb exec-out screencap -p > out/a3.png
curl -s https://fantasy-pro-aijo0.vercel.app/.well-known/assetlinks.json > out/links.txt
curl -sI https://fantasy-pro-aijo0.vercel.app/download >> out/links.txt
