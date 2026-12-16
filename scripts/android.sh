#!/bin/bash
set -eu
cd "$(dirname "$0")/.."
sdk="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
export JAVA_HOME="${JAVA_HOME:-/Applications/Android Studio.app/Contents/jbr/Contents/Home}"
export PATH="$JAVA_HOME/bin:$sdk/build-tools/36.0.0:$PATH"
jarfile="$sdk/platforms/android-35/android.jar"
sign="${SCI_SIGN_DIR:-$HOME/Library/Application Support/SciAtlas Signing}"
version=$(node -p "require('./package.json').version")
code=$(node -p "require('./package.json').version.split('.').reduce((n,k)=>n*1000+Number(k),0)")
out="release/SciAtlas-$version-android.apk"
npm run build
mkdir -p release/android
aar=release/android/llama-android-0.1.1.aar
if [ ! -f "$aar" ]; then
 curl -fsSL --retry 2 https://repo.maven.apache.org/maven2/dev/ffmpegkit-maintained/llama-android/0.1.1/llama-android-0.1.1.aar -o "$aar.part"
 mv "$aar.part" "$aar"
fi
echo "fdccf04c77de470004d7e54679bb918074ee9dbf31ea75af8c014d19c31e7501  $aar" | shasum -a 256 -c -
dir=$(mktemp -d "$PWD/release/android/build.XXXXXXXX")
mkdir -p "$dir/res/drawable-nodpi" "$dir/classes" "$dir/dex"
node scripts/mobile.mjs "$dir/assets"
unzip -q "$aar" 'jni/arm64-v8a/*' -d "$dir"
mv "$dir/jni" "$dir/lib"
cp public/mark.png "$dir/res/drawable-nodpi/icon.png"
aapt2 compile --dir "$dir/res" -o "$dir/res.zip"
aapt2 link -I "$jarfile" --manifest android/AndroidManifest.xml --version-name "$version" --version-code "$code" -A "$dir/assets" "$dir/res.zip" -o "$dir/unsigned.apk"
javac -encoding UTF-8 --release 11 -classpath "$jarfile" -d "$dir/classes" android/*.java
d8 --min-api 28 --lib "$jarfile" --output "$dir/dex" "$dir"/classes/app/sciatlas/mobile/*.class "$dir"/classes/dev/ffmpegkit/llama/*.class
zip -jq "$dir/unsigned.apk" "$dir/dex/classes.dex"
(cd "$dir" && zip -q unsigned.apk lib/arm64-v8a/*.so)
zipalign -f 4 "$dir/unsigned.apk" "$dir/aligned.apk"
umask 077
if [ ! -e "$sign" ];then
 mkdir -p "$sign"
 openssl rand -hex 32 > "$sign/password"
 keytool -genkeypair -alias sciatlas -keystore "$sign/android.p12" -storetype PKCS12 -keyalg RSA -keysize 3072 -validity 10000 -storepass:file "$sign/password" -dname "CN=SciAtlas"
fi
apksigner sign --ks "$sign/android.p12" --ks-pass "file:$sign/password" --ks-key-alias sciatlas --out "$out" "$dir/aligned.apk"
apksigner verify --verbose "$out"
aapt2 dump badging "$out" | head -2
