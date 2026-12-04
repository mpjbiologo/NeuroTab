#!/usr/bin/env bash
# Fotografa as telas do NeuroTab Connect no emulador (usado pelo workflow "Android (telas)").
set -u
cd "$(dirname "$0")/.."
mkdir -p screens
PKG=com.neurotab.connect
adb install -r app/build/outputs/apk/debug/app-debug.apk
shot() { sleep "${2:-4}"; adb exec-out screencap -p > "screens/$1.png"; echo "foto: $1"; }
prefs() {
  adb shell am force-stop $PKG
  adb shell "run-as $PKG sh -c 'mkdir -p shared_prefs && cat > shared_prefs/connect.xml'" < "$1"
}
cat > /tmp/paired.xml <<'XML'
<?xml version='1.0' encoding='utf-8' standalone='yes' ?>
<map>
    <string name="base">http://192.168.0.10:41414</string>
    <string name="token">abcdef0123456789abcdef</string>
    <string name="pcName">Notebook do Marcos</string>
    <boolean name="finOn" value="true" />
    <boolean name="disclosureOk" value="true" />
    <set name="banks"><string>com.android.chrome</string><string>com.google.android.gm</string></set>
    <string name="lastStatus">✓ Tudo entregue (3).</string>
    <long name="lastAt" value="1764800000000" />
</map>
XML
adb shell cmd uimode night no
adb shell am start -n $PKG/.MainActivity; shot 1-inicio 6
prefs /tmp/paired.xml
adb shell am start -n $PKG/.MainActivity; shot 2-ligado
adb shell input swipe 540 1800 540 500 300; shot 3-ligado-rolado 2
adb shell am force-stop $PKG
adb shell am start -n $PKG/.MainActivity; sleep 5
adb shell input tap 540 1775; shot 4-bancos 6
adb shell input keyevent KEYCODE_BACK
adb shell am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT "https://exemplo.com/artigo-interessante" -n $PKG/.ShareActivity; shot 5-compartilhar
adb shell input keyevent KEYCODE_BACK
adb shell cmd uimode night yes
adb shell am force-stop $PKG
adb shell am start -n $PKG/.MainActivity; shot 6-escuro 6
for f in screens/*.png; do
  echo "::group::png $(basename "$f")"
  echo "BEGIN64 $(basename "$f")"; base64 -w 0 "$f"; echo; echo "END64"
  echo "::endgroup::"
done
