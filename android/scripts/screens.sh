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
    <string name="updVersion">0.9.8</string>
    <string name="updApk">https://exemplo.invalid/neurotab-connect.apk</string>
    <string name="updSha">https://exemplo.invalid/neurotab-connect.apk.sha256</string>
    <string name="updNotes">• 📱 Enviar para o celular
• 🔄 Atualização no app</string>
    <long name="updChecked" value="9999999999999" />
    <boolean name="ponteAlerts" value="true" />
    <boolean name="notifOn" value="true" />
    <boolean name="notifDisclosureOk" value="true" />
</map>
XML
NOW=$(( $(date +%s) * 1000 ))
cat > /tmp/inbox.json <<JSON
[{"id":"p1","at":$NOW,"text":"Receita de bolo de cenoura\nhttps://exemplo.com/bolo","title":"Receita de bolo de cenoura","url":"https://exemplo.com/bolo","from":"Notebook do Marcos","image":false},
 {"id":"p2","at":$((NOW-3600000)),"text":"Rua das Flores, 120 - apto 31","title":"Rua das Flores, 120 - apto 31","url":"","from":"Notebook do Marcos","image":false}]
JSON
cat > /tmp/pcclip.json <<JSON
[{"id":"c1","at":$NOW,"text":"senha do wi-fi da clínica: harmonize2026","title":"","url":"","from":"Notebook do Marcos","image":false},
 {"id":"c2","at":$((NOW-600000)),"text":"","title":"","url":"","from":"Notebook do Marcos","image":true},
 {"id":"c3","at":$((NOW-900000)),"text":"https://github.com/mpjbiologo/NeuroTab","title":"","url":"","from":"Notebook do Marcos","image":false}]
JSON
cat > /tmp/alerts.json <<JSON
[{"id":"rem-1","at":$((NOW+3600000)),"title":"⏰ Pagar a luz","text":"boleto no app","kind":"remind"},{"id":"cal-1","at":$((NOW+7200000)),"title":"📅 Dentista","text":"15:00 · Centro","kind":"event"}]
JSON
files() {
  for f in inbox.json:inbox pcclip.json:pc-clip alerts.json:alerts; do
    adb shell "run-as $PKG sh -c 'cat > files/${f#*:}.json'" < "/tmp/${f%%:*}"
  done
}
adb shell cmd uimode night no
adb shell am start -n $PKG/.MainActivity; shot 1-inicio 6
prefs /tmp/paired.xml
adb shell "run-as $PKG mkdir -p files"
files
adb shell pm grant $PKG android.permission.POST_NOTIFICATIONS 2>/dev/null
adb shell logcat -c
adb shell am start -n $PKG/.MainActivity; shot 2-ligado
shot 2b-ligado-depois 8
echo "---- logcat 2-ligado ----"; adb logcat -d -v brief | grep -iE "neurotab|AndroidRuntime|ANR|Choreographer|Skipped|StrictMode|FATAL" | tail -60; echo "---- fim ----"
adb shell input swipe 540 1800 540 500 300; shot 3-ligado-rolado 2
adb shell input swipe 540 1800 540 500 300; shot 3b-ligado-rolado 2
adb shell input swipe 540 1800 540 500 300; shot 3c-ligado-rolado 2
adb shell input swipe 540 1800 540 500 300; shot 3d-ligado-rolado 2
adb shell am start -n $PKG/.BanksActivity; shot 4-bancos 6
adb shell input keyevent KEYCODE_BACK
adb shell am start -n $PKG/.BanksActivity --es mode notif; shot 4b-apps-notif 6
adb shell input keyevent KEYCODE_BACK
adb shell am start -a android.intent.action.SEND -t text/plain --es android.intent.extra.TEXT "https://exemplo.com/artigo-interessante" -n $PKG/.ShareActivity; shot 5-compartilhar
adb shell input keyevent KEYCODE_BACK
adb shell am start -n $PKG/.CaptureActivity --es mode menu; shot 6-captura
adb shell input keyevent KEYCODE_BACK
adb shell am start -n $PKG/.CaptureActivity --es mode note; shot 7-nota
adb shell input text "Comprar%sfermento%se%scenoura"; shot 7b-nota-escrita 2
adb shell input keyevent KEYCODE_BACK; adb shell input keyevent KEYCODE_BACK
adb shell am start -n $PKG/.WidgetPreviewActivity; shot 8-widget
adb shell input keyevent KEYCODE_BACK
adb shell cmd uimode night yes
adb shell am force-stop $PKG
adb shell am start -n $PKG/.MainActivity; shot 9-escuro 6
adb shell am start -n $PKG/.WidgetPreviewActivity; shot 9b-widget-escuro
for f in screens/*.png; do
  echo "::group::png $(basename "$f")"
  echo "BEGIN64 $(basename "$f")"; base64 -w 0 "$f"; echo; echo "END64"
  echo "::endgroup::"
done
