#!/usr/bin/env bash
# Prepare Android Rust std for a phone or AVD. Does not invoke rustup or
# install anything into the source sysroot. Run from the checkout on Linux.
set -euo pipefail
umask 077
cd "$(dirname "$0")/.."
base=$PWD/.cache/android
host=x86_64-unknown-linux-gnu
prepare=0
if [[ ${1:-} == --prepare ]]; then prepare=1; shift; fi
case ${1:-x86_64} in
  x86_64) size=30216248; sha=48132cd1f40a8112345ead45e8483495ab48285f152100f3ae1b1190bed4d8d4 ;;
  aarch64) size=30404588; sha=7463b06bb5f734c02d3bac967538b4de4da910fb90668398bc21b10b5620e35d ;;
  *) echo 'usage: bash scripts/android-rust.sh [--prepare] [aarch64|x86_64]' >&2; exit 64 ;;
esac
(( $# <= 1 )) || exit 64
target=${1:-x86_64}-linux-android
src=${BAGYT_RUST_SYSROOT:-"$HOME/.rustup/toolchains/stable-$host"}
dest=$base/rust-1.99.1
archive=rust-std-1.99.1-$target
url=https://static.rust-lang.org/dist/2026-10-15/$archive.tar.xz
probe() {
  [[ $("$1/bin/rustc" --print sysroot) == "$1" ]] || return 1
  printf '%s\n' 'use std::os::android::fs::MetadataExt; pub fn uid(m: &std::fs::Metadata) -> u32 { m.st_uid() }' |
    (cd "$base" && "$1/bin/rustc" --target "$target" --crate-type lib --emit=metadata -o - - >/dev/null)
}
[[ ! -L .cache && ! -L $base && ! -L $dest ]] || { echo "Refusing linked cache." >&2; exit 1; }
[[ ! -L "$dest/lib" && ! -L "$dest/lib/rustlib" && ! -L "$dest/lib/rustlib/$target" ]] || exit 1
if [[ -d $dest/lib/rustlib/$target ]]; then
  probe "$dest"
  echo "Ready: $target metadata (not linked) in $dest"
  exit 0
fi
if (( ! prepare )); then
  echo "Not prepared. --prepare downloads $size bytes from $url and requires local Rust 1.99.1." >&2
  exit 66
fi
[[ $("$src/bin/rustc" --version) == 'rustc 1.99.1 (58cf8f9c3 2026-10-13)' ]]
grep -Fxq "xz_hash = \"$sha\"" "$src/lib/rustlib/multirust-channel-manifest.toml"
[[ $(df -Pk . | awk 'END {print $4}') -ge 1048576 ]] || { echo "Need 1 GiB free." >&2; exit 75; }
mkdir -p "$base"
tmp=$(mktemp -d "$base/.rust-prep.XXXXXXXX")
trap 'rm -rf -- "$tmp"' EXIT
# Only this run's private staging directory is writable; no install.sh,
# hardlinks, SDK-manager, shell profile, ~/.cargo or ~/.rustup writes.
cd "$tmp"
curl -q --proto '=https' --max-time 270 --speed-limit 16384 --speed-time 45 \
  --max-filesize "$size" -fsS "$url" -o std.tar.xz
[[ $(stat -c %s std.tar.xz) -eq $size ]]
printf '%s  std.tar.xz\n' "$sha" | sha256sum -c -
mkdir -p tool/bin tool/lib/rustlib tool/share/doc/rust
cp --reflink=auto "$src"/bin/{rustc,rustdoc,cargo} tool/bin/
cp --reflink=auto "$src"/lib/{libLLVM*,librustc_driver*} tool/lib/
cp --reflink=auto -R "$src/lib/rustlib/$host" tool/lib/rustlib/
cp --reflink=auto -R "$src"/share/doc/rust/{COPYRIGHT*,licenses} tool/share/doc/rust/
cp --reflink=auto -R "$src/share/doc/cargo" tool/share/doc/
tar -xJf std.tar.xz --no-same-owner --strip-components=2 -C tool "$archive/rust-std-$target/lib/rustlib/$target"
if find tool -type l -print -quit | grep -q .; then echo "Unexpected toolchain symlink." >&2; exit 1; fi
probe "$tmp/tool"
if [[ -d $dest ]]; then
  [[ $("$dest/bin/rustc" --version) == "$("$src/bin/rustc" --version)" ]]
  mv --no-clobber -T "tool/lib/rustlib/$target" "$dest/lib/rustlib/$target"
else
  mv --no-clobber -T tool "$dest"
fi
probe "$dest"
echo "Ready: $target metadata (not linked) in $dest"
