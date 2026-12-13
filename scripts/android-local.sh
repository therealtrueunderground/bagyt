#!/bin/sh
# Read-only Linux preflight. Does not start adb, install SDKs or build anything.
set -eu
[ "$#" -le 1 ] || { echo "Usage: sh scripts/android-local.sh [x86_64|aarch64]" >&2; exit 2; }
case ${1:-x86_64} in
  aarch64|x86_64) arch=${1:-x86_64} ;;
  *) echo "Usage: sh scripts/android-local.sh [x86_64|aarch64]" >&2; exit 2 ;;
esac
cd "$(dirname "$0")/.."
root=$PWD/.cache/android
target=$arch-linux-android
sdk=${ANDROID_HOME:-${ANDROID_SDK_ROOT:-"$HOME/Android/Sdk"}}
if [ -z "${ANDROID_HOME:-}${ANDROID_SDK_ROOT:-}" ] && [ -d "$root/sdk" ]; then sdk=$root/sdk; fi
jdk=${JAVA_HOME:-/usr/lib/jvm/java-17-openjdk}
ndk=${NDK_HOME:-${ANDROID_NDK_HOME:-}}
if [ -z "$ndk" ]; then
  set -- "$sdk"/ndk/*/source.properties
  if [ "$#" -eq 1 ] && [ -f "$1" ]; then ndk=${1%/source.properties}; fi
fi
if [ -z "${RUSTUP_HOME:-}" ] && [ -d "$root/rustup" ]; then export RUSTUP_HOME="$root/rustup"; fi
export RUSTUP_AUTO_INSTALL=0
if [ -x "$root/rust-1.99.1/bin/rustc" ]; then
  export PATH="$root/rust-1.99.1/bin:$PATH"
fi

errors=0
need() { echo "MISSING: $*" >&2; errors=1; }
printf 'SDK=%s\nJDK=%s\nNDK=%s\nTARGET=%s\n' "$sdk" "$jdk" "${ndk:-unset}" "$target"
[ -x "$jdk/bin/java" ] && [ -x "$jdk/bin/javac" ] || need "JDK (set JAVA_HOME)"
[ -r "$sdk/platforms/android-36/android.jar" ] || need "platforms;android-36"
# Tauri CLI 2.13.0's generated app uses 37, the library and policy test use 36.
[ -r "$sdk/platforms/android-37.0/android.jar" ] ||
  [ -r "$sdk/platforms/android-37/android.jar" ] || need "Android SDK platform API 37 (Tauri app)"
for tool in aapt2 apksigner zipalign; do
  [ -x "$sdk/build-tools/36.0.0/$tool" ] || need "build-tools;36.0.0 ($tool)"
done
[ -x "$sdk/platform-tools/adb" ] || need "platform-tools"
llvm="$ndk/toolchains/llvm/prebuilt/linux-x86_64"
if [ -z "$ndk" ] || [ ! -r "$ndk/source.properties" ]; then
  need "NDK for $target (set NDK_HOME to one specific NDK)"
else
  grep -Eq '^Pkg\.Revision *= *30\.0\.16248370$' "$ndk/source.properties" ||
    need "NDK r30, revision 30.0.16248370 pinned in app/build.gradle.kts"
  for tool in clang "${target}24-clang" llvm-ar llvm-readelf; do
    [ -x "$llvm/bin/$tool" ] || need "NDK tool: $tool"
  done
  [ -d "$llvm/sysroot/usr/lib/$target/24" ] || need "NDK API 24 sysroot for $target"
fi
lib=$(rustc --print target-libdir --target "$target" 2>/dev/null || :)
printf 'RUST_TARGET_LIB=%s\n' "${lib:-unset}"
if [ -z "$lib" ] || [ ! -d "$lib" ] || ! [ -n "$(find "$lib" -name 'libstd-*.rlib' -print -quit)" ]; then
  need "Rust standard library for $target"
fi
command -v cargo >/dev/null || need cargo
command -v node >/dev/null || need node
command -v unzip >/dev/null || need "unzip (APK verification)"
command -v pnpm >/dev/null || need "pnpm (try npm exec --offline --package=pnpm@10.30.3 -- sh scripts/android-local.sh $arch)"
[ -x apps/mobile/node_modules/.bin/tauri ] || need "local Tauri CLI"
manager=$(command -v sdkmanager || :)
for candidate in "$sdk"/cmdline-tools/*/bin/sdkmanager; do
  if [ -x "$candidate" ]; then manager=$candidate; break; fi
done
if [ -z "$manager" ]; then echo "NOTE: sdkmanager not found on PATH or under cmdline-tools"; fi
# A sandbox may hide the host's device. KVM is not needed to build an APK,
# nor to run it on a physical phone. A version query never creates a VM.
if [ "$arch" = x86_64 ]; then
  if [ ! -c /dev/kvm ] || [ ! -r /dev/kvm ] || [ ! -w /dev/kvm ]; then
    echo "NOTE: /dev/kvm unavailable to this process; recheck on host before ruling out acceleration"
  elif command -v python3 >/dev/null; then
    if version=$(python3 -I -B -c 'import os,fcntl; print(fcntl.ioctl(os.open("/dev/kvm",os.O_RDONLY), 0xae00))' 2>/dev/null); then
      echo "NOTE: KVM_GET_API_VERSION=$version; emulator launch unverified"
    else
      echo "NOTE: /dev/kvm visible, API query failed; acceleration unverified"
    fi
  else
    echo "NOTE: /dev/kvm visible; acceleration unverified"
  fi
fi
[ -f apps/mobile/src-tauri/gen/android/gradlew ] || echo "NOTE: Android host not generated; run android:init after prerequisites"
if [ "$errors" -eq 0 ]; then echo "Prerequisites detected. Not a build or launch test."; fi
exit "$errors"
