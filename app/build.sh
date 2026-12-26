#!/bin/sh
# Builds pohjoiseen.apk. Ubuntu packages: aapt apksigner zipalign dalvik-exchange android-sdk-platform-23 and a JDK.
# VERSION and VERSION_CODE come from the build workflow; the code must grow with every release.
# Signs with ../signing/key.p12 (password in password.txt). Never replace that key: updates would stop installing.
set -e
cd "$(dirname "$0")"
WWW=../www; KEY=../signing; V=${VERSION:-0.0.1}; C=${VERSION_CODE:-2}
[ -f $KEY/key.p12 ] || { echo "signing/key.p12 is missing"; exit 1; }
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar
rm -rf build; mkdir -p build/gen build/classes build/assets/www/fonts
cp "$WWW"/index.html "$WWW"/*.js "$WWW"/*.json build/assets/www/
cp fonts/figtree* build/assets/www/fonts/
python3 - <<'P'
p='build/assets/www/index.html';t=open(p,encoding='utf8').read()
import re
f=''.join("@font-face{font-family:'%s';font-weight:%s;font-display:block;src:url(fonts/%s-%s-wght-normal.woff2) format('woff2');unicode-range:%s}\n"%(n,w,k,s,u)
 for n,k,w in(('Figtree','figtree','300 900'),)
 for s,u in(('latin-ext','U+0100-02AF,U+1E00-1EFF'),('latin','U+0000-00FF,U+0131,U+0152-0153,U+02DA,U+02DC,U+2000-206F,U+20AC,U+2190-2193,U+2212')))
t,n=re.subn(r'<link rel="stylesheet" href="https://fonts.googleapis[^>]*>','<style>'+f+'</style>',t);assert n==1
a='Open this page in Chrome and allow the microphone, or just say it aloud and compare by ear.';assert a in t
t=t.replace(a,'Allow the microphone for Pohjoiseen in your phone’s settings and reopen the app, or just say it aloud and compare by ear.')
open(p,'w',encoding='utf8').write(t)
P
aapt package -f -m -M AndroidManifest.xml -S res -I "$JAR" -J build/gen
javac -nowarn -source 8 -target 8 -bootclasspath "$JAR" -d build/classes $(find src build/gen -name '*.java')
dalvik-exchange --dex --min-sdk-version=26 --output=build/classes.dex build/classes
aapt package -f -0 arsc -0 woff2 --version-code "$C" --version-name "$V" -M AndroidManifest.xml -S res -A build/assets -I "$JAR" -F build/raw.apk
(cd build && aapt add raw.apk classes.dex >/dev/null)
zipalign -f -p 4 build/raw.apk build/aligned.apk
apksigner sign --ks $KEY/key.p12 --ks-pass file:$KEY/password.txt --ks-key-alias app --min-sdk-version 26 --out build/pohjoiseen.apk build/aligned.apk
apksigner verify --min-sdk-version 26 -v build/pohjoiseen.apk | head -5
