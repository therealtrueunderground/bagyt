#!/usr/bin/env bash
# Low-memory alternative for the existing Tauri Android project on Linux.
# Do not run Rust and a Gradle daemon at the same time. No emulator or adb calls.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
case ${1:-} in
  aarch64) abi=arm64-v8a; flavor=Arm64 ;;
  x86_64) abi=x86_64; flavor=X86_64 ;;
  *) echo 'Usage: bash scripts/android-build.sh aarch64 [--unsigned-release] | x86_64' >&2; exit 64 ;;
esac
profile=debug
cargo_args=()
gradle_args=()
policy_args=()
if [[ $# == 2 && $1 == aarch64 && ${2:-} == --unsigned-release ]]; then
  profile=release
  cargo_args=(--release)
  gradle_args=(-PbagytStagedArm64Release=true)
  policy_args=(--unsigned-release)
elif [[ $# != 1 ]]; then
  echo 'Only aarch64 accepts --unsigned-release.' >&2; exit 64
fi
target=$1-linux-android
host=$PWD/apps/mobile/src-tauri/gen/android
root=$PWD/.cache/android
[[ -d $root && ! -L .cache && ! -L $root && ! -L target ]] || exit 66
scope=/sys/fs/cgroup$(awk -F: '$1==0 {print $3}' /proc/self/cgroup)
if [[ $scope != */bagyt-android.scope ]]; then
  exec systemd-run --user --scope --expand-environment=no --unit=bagyt-android.scope \
    -p MemoryHigh=1792M -p MemoryMax=2048M -p MemorySwapMax=0 \
    timeout -k 8 600 nice -n 12 bash "$PWD/scripts/android-build.sh" "$@"
fi
[[ $(<"$scope/memory.high") == 1879048192 && $(<"$scope/memory.max") == 2147483648 &&
   $(<"$scope/memory.swap.max") == 0 ]] || { echo 'Unknown scope limits' >&2; exit 75; }
trap 'echo "peak=$(cat "$scope/memory.peak")"; cat "$scope/memory.events.local"' EXIT
awk '/^MemAvailable:/ {mem=$2/1024} /^full/ {psi=$2}
  END {print "start",mem,psi; if (mem < 3200 || psi != "avg10=0.00") exit 75}' /proc/meminfo /proc/pressure/memory

export ANDROID_HOME="$root/sdk" ANDROID_USER_HOME="$root/user" JAVA_HOME=/usr/lib/jvm/java-17-openjdk
unset ANDROID_SDK_ROOT
export NDK_HOME="$ANDROID_HOME/ndk/30.0.16248370" GRADLE_USER_HOME="$root/gradle"
export RUSTUP_HOME="$root/rustup" RUSTUP_AUTO_INSTALL=0 CARGO_HOME="$PWD/.cache/cargo"
export PATH="$root/rust-1.99.1/bin:$JAVA_HOME/bin:$ANDROID_HOME/platform-tools:$PATH"
export HOME="$root/home" TMPDIR="$root/tmp" XDG_CACHE_HOME="$root/home/.cache" XDG_CONFIG_HOME="$root/home/.config"
mkdir -p "$HOME" "$TMPDIR" "$GRADLE_USER_HOME" "$ANDROID_USER_HOME"
export JAVA_TOOL_OPTIONS="-Duser.home=$HOME -XX:ActiveProcessorCount=2"
export CARGO_NET_OFFLINE=true CARGO_BUILD_JOBS=1 CARGO_INCREMENTAL=0 CARGO_PROFILE_DEV_DEBUG=0 CARGO_TARGET_DIR="$PWD/target"
[[ $(rustc --print sysroot) == "$root/rust-1.99.1" ]] || exit 66
sh scripts/android-local.sh "$1"
node apps/mobile/android-privacy.mjs --check
# This staged fallback needs the Tauri-generated metadata and Kotlin bindings.
# Never package an old identity, an unrecognised wrapper, or a clean checkout
# without first running the standard native command.
[[ -s "$host/app/tauri.properties" && -s "$host/tauri.settings.gradle" &&
   -s "$host/app/tauri.build.gradle.kts" && -s "$host/app/src/main/assets/tauri.conf.json" ]] ||
  { echo 'First prepare Android metadata via @bagyt/mobile native.' >&2; exit 66; }
printf '497c8c2a7e5031f6aa847f88104aa80a93532ec32ee17bdb8d1d2f67a194a9c7  %s\n' \
  "$host/gradle/wrapper/gradle-wrapper.jar" | sha256sum -c -
node --input-type=module -e '
  import { readFileSync } from "node:fs"
  import assert from "node:assert/strict"
  const json = path => JSON.parse(readFileSync(path, "utf8"))
  const current = json("apps/mobile/src-tauri/tauri.conf.json")
  const packaged = json(process.argv[1] + "/app/src/main/assets/tauri.conf.json")
  assert.equal(packaged.identifier, current.identifier)
  assert.equal(packaged.version, current.version)
  assert.equal(packaged.app.security.csp, current.app.security.csp)
  assert.equal(packaged.app.withGlobalTauri, current.app.withGlobalTauri)
  assert.deepEqual(packaged.app.security.capabilities, current.app.security.capabilities,
    "Stale Android capabilities; regenerate metadata via @bagyt/mobile native.")
' "$host"
pnpm --filter @bagyt/mobile build

# Match target, minSdk, exported symbols and embedded assets from Tauri CLI 2.13.
llvm="$NDK_HOME/toolchains/llvm/prebuilt/linux-x86_64/bin"
export TARGET_CC="$llvm/${target}24-clang" TARGET_AR="$llvm/llvm-ar"
export "CARGO_TARGET_${1^^}_LINUX_ANDROID_LINKER=$TARGET_CC"
export "CARGO_TARGET_${1^^}_LINUX_ANDROID_RUSTFLAGS=-Clink-arg=-landroid -Clink-arg=-llog -Clink-arg=-lOpenSLES"
export TAURI_ANDROID_PROJECT_PATH="$host" WRY_ANDROID_PACKAGE=kz.bagyt.mobile WRY_ANDROID_LIBRARY=bagyt_mobile_lib
export WRY_ANDROID_KOTLIN_FILES_OUT_DIR="$host/app/src/main/java/kz/bagyt/mobile/generated"
if [[ $profile == release ]]; then
  export CARGO_PROFILE_RELEASE_OPT_LEVEL=3 CARGO_PROFILE_RELEASE_DEBUG=0 CARGO_PROFILE_RELEASE_STRIP=symbols
fi
cargo build --frozen -j1 "${cargo_args[@]}" -p bagyt-mobile --lib --target "$target" --features tauri/custom-protocol
library="$CARGO_TARGET_DIR/$target/$profile/libbagyt_mobile_lib.so"
[[ -s $library ]] || exit 66
for asset in apps/mobile/dist/index.html apps/mobile/dist/assets/*; do
  grep -Fq "/dist/${asset#apps/mobile/dist/}" "${library%.so}.d" || { echo "Not embedded: $asset" >&2; exit 1; }
done
variant="$flavor${profile^}"
if [[ $profile == release ]]; then
  for dir in build build/bagyt-jni build/bagyt-jni/arm64Release build/bagyt-jni/arm64Release/$abi; do
    [[ ! -L "$host/app/$dir" ]] || { echo 'Unexpected staged JNI directory link' >&2; exit 66; }
  done
  link="$host/app/build/bagyt-jni/arm64Release/$abi/libbagyt_mobile_lib.so"
else
  link="$host/app/src/main/jniLibs/$abi/libbagyt_mobile_lib.so"
fi
mkdir -p "$(dirname "$link")"
[[ -L $link ]] || ln -s "$library" "$link"
[[ $(readlink -f "$link") == "$library" ]] || { echo "Unexpected JNI link" >&2; exit 1; }
sha=$(sha256sum "$library" | cut -d' ' -f1)
echo "Embedded native library: $sha"
# Gradle would otherwise start another Tauri CLI and Cargo under a hot JVM.
# Only omit that duplicate compile; validate packaged bytes before accepting.
(
  cd "$host"
  ./gradlew --offline --no-daemon --max-workers=1 --no-configuration-cache --no-parallel \
    '-Dorg.gradle.jvmargs=-Xmx416m -XX:MaxMetaspaceSize=384m -XX:ReservedCodeCacheSize=80m -XX:+UseSerialGC -XX:ActiveProcessorCount=2 -Dfile.encoding=UTF-8' \
    -Pkotlin.compiler.execution.strategy=in-process -Pandroid.builder.sdkDownload=false \
    "${gradle_args[@]}" ":app:assemble$variant" -x ":app:rustBuild$variant"
)
out="$host/app/build/outputs"
if [[ $profile == release ]]; then
  apk="$out/apk/arm64/release/app-arm64-release-unsigned.apk"
  grep -q '^# compiler: R8' "$out/mapping/arm64Release/mapping.txt" ||
    { echo 'No R8 release mapping' >&2; exit 1; }
else
  apk="$out/apk/${flavor,}/debug/app-${flavor,}-debug.apk"
fi
packaged_sha=$(unzip -p "$apk" "lib/$abi/libbagyt_mobile_lib.so" | sha256sum | cut -d' ' -f1)
# Rust already strips release symbols. AGP may preserve those bytes or
# apply NDK strip again. Neither permits JNI from another Cargo build.
if [[ $profile == release && $packaged_sha != "$sha" ]]; then
  sha=$("$llvm/llvm-strip" --strip-unneeded -o - "$library" | sha256sum | cut -d' ' -f1)
fi
if [[ $packaged_sha != "$sha" ]]; then
  echo 'Packaged library differs from fresh Cargo output' >&2
  exit 1
fi
unzip -p "$apk" assets/tauri.conf.json | cmp - "$host/app/src/main/assets/tauri.conf.json" ||
  { echo 'Packaged Tauri configuration differs from checked source' >&2; exit 1; }
apk_sha=$(sha256sum "$apk" | cut -d' ' -f1)
node apps/mobile/apk-policy.mjs "$apk" "$1" "$apk_sha" "${policy_args[@]}"
echo "Checked $profile artifact: $apk"
