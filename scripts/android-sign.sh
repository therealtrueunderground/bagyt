#!/usr/bin/env bash
# Signs the phone package, so that it can be installed and later updated.
#
#   bash scripts/android-build.sh aarch64 --unsigned-release
#   bash scripts/android-sign.sh [output folder]
#
# The key is made once and never enters the repository. Android accepts an update only when it is signed
# with the same key: lose the folder and everybody has to remove the old application first. Keep a copy.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
keys=${BAGYT_KEYS:-$HOME/.config/bagyt}
out=${1:-.cache/release}
export ANDROID_HOME=$PWD/.cache/android/sdk
export NDK_HOME=$ANDROID_HOME/ndk/30.0.16248370
tools=$ANDROID_HOME/build-tools/36.0.0
unsigned=apps/mobile/src-tauri/gen/android/app/build/outputs/apk/arm64/release/app-arm64-release-unsigned.apk
[[ -s $unsigned ]] || { echo 'First: bash scripts/android-build.sh aarch64 --unsigned-release' >&2; exit 66; }

mkdir -p "$keys" "$out"
if [[ ! -e $keys/android.p12 ]]; then
  [[ ! -e $keys/android.pass ]] || { echo "A password without its key in $keys" >&2; exit 66; }
  od -An -N24 -tx1 /dev/urandom | tr -d ' \n' > "$keys/android.pass"
  keytool -genkeypair -storetype PKCS12 -keystore "$keys/android.p12" -storepass:file "$keys/android.pass" \
    -alias bagyt -keyalg RSA -keysize 4096 -validity 11000 -dname 'CN=BAGYT, C=KZ' 2>/dev/null
  echo "New key: $keys. Make a copy of this folder."
fi

version=$(node -p "require('./package.json').version")
apk=$out/bagyt-$version-android.apk
work=$(mktemp -d); trap 'rm -rf "$work"' EXIT
"$tools/zipalign" -P 16 -f 4 "$unsigned" "$work/aligned.apk"
"$tools/apksigner" sign --ks "$keys/android.p12" --ks-type PKCS12 --ks-key-alias bagyt --ks-pass "file:$keys/android.pass" \
  --alignment-preserved true --v4-signing-enabled false --out "$work/signed.apk" "$work/aligned.apk" 2> >(grep -v '^WARNING' >&2)
node apps/mobile/apk-policy.mjs "$work/signed.apk" aarch64 "$(sha256sum "$work/signed.apk" | cut -d' ' -f1)" --signed-release
named=$("$tools/aapt2" dump badging "$work/signed.apk" | sed -n "s/^package:.* versionName='\([^']*\)'.*/\1/p")
[[ $named == "$version" ]] || { echo "The package calls itself $named instead of $version" >&2; exit 1; }
install -m 644 "$work/signed.apk" "$apk"
"$tools/apksigner" verify --print-certs "$apk" 2>/dev/null | grep 'certificate SHA-256'
echo "Ready: $apk"
