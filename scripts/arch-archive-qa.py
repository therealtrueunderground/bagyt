#!/usr/bin/env python3
"""Private Arch QA only. No pacman install, signing, Site registration or real profile.

python scripts/arch-archive-qa.py --baseline
python scripts/arch-archive-qa.py --upgrade <full SHA-256 of the new custom-protocol ELF>

R10b is a pinned control. Both packages are dev builds of app 0.1.0, not two
public app versions. Keep them local: makepkg .BUILDINFO includes host packages.
"""
from pathlib import Path
from tempfile import TemporaryDirectory, mkdtemp
import argparse
import hashlib
import json
import os
import re
import shutil
import sqlite3
import subprocess as sp

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / ".cache"
QA = CACHE / "arch-qa"
OLD = "15b928c8b013b50a57bc572d6598b0fa58c3baa5c926fbd11b7de81045cf5eed"
NAME = "bagyt-desktop-qa"
MEMBER = "usr/bin/" + NAME


def require(ok, message):
    if not ok:
        raise SystemExit(message)


def sha(path):
    with path.open("rb") as stream:
        return hashlib.file_digest(stream, "sha256").hexdigest()


def package(folder, source, pin, revision):
    require(source.is_file() and not source.is_symlink() and sha(source) == pin, "Wrong input ELF")
    archive = folder / f"{NAME}-0.1.0-{revision}-x86_64.pkg.tar.zst"
    with TemporaryDirectory(dir=folder) as tmp:
        home = Path(tmp)
        shutil.copyfile(source, home / "desktop.elf")
        (home / ".makepkg.conf").write_text("COMPRESSZST=(zstd -c -T1 -1 -)\n")
        (home / "PKGBUILD").write_text(f"""pkgname={NAME}
pkgver=0.1.0
pkgrel={revision}
pkgdesc='BAĞYT Desktop local QA only, unsigned debug build'
arch=('x86_64')
depends=('gtk3' 'webkit2gtk-4.1' 'dbus' 'libsoup3' 'glib2' 'gdk-pixbuf2' 'cairo' 'gcc-libs' 'glibc')
options=('!strip' '!debug')
source=('desktop.elf')
noextract=('desktop.elf')
sha256sums=('{pin}')
package() {{
  install -Dm755 "$srcdir/desktop.elf" "$pkgdir/{MEMBER}"
}}
""")
        # No inherited makepkg/GPG overrides, dependency installation or signing.
        sp.run(["makepkg", "--nosign", "--nocolor"], check=True, cwd=home, timeout=60,
               env={"HOME": tmp, "PATH": "/usr/bin", "LC_ALL": "C.UTF-8", "PKGDEST": str(folder)})
    require(archive.is_file() and not archive.is_symlink() and archive.stat().st_nlink == 1, "Not a private archive")
    archive.chmod(0o600)
    identity = sp.check_output(["pacman", "-Qp", archive], text=True).strip()
    require(identity == f"{NAME} 0.1.0-{revision}", "Wrong package identity")
    contents = sp.check_output(["bsdtar", "-tf", archive], text=True).splitlines()
    allowed = [".BUILDINFO", ".MTREE", ".PKGINFO", "usr/", "usr/bin/", MEMBER]
    require(sorted(contents) == sorted(allowed), "Unexpected package contents")
    digest = sha(archive)
    with (folder / "SHA256SUMS").open("a", encoding="ascii") as sums:
        sums.write(f"{digest}  {archive.name}\n")
    print("Unsigned QA archive:", archive, archive.stat().st_size, digest, flush=True)
    return archive, digest, pin


def install(exe, package):
    archive, digest, pin = package
    require(sha(archive) == digest, "Package changed")
    # Never extract arbitrary archive paths, permissions, links or install hooks.
    stage = exe.with_suffix(".new")
    with stage.open("xb") as out:
        sp.run(["bsdtar", "-xOf", archive, MEMBER], check=True, stdout=out, timeout=30)
    require(sha(stage) == pin, "Wrong staged executable")
    stage.chmod(0o700)
    stage.replace(exe)


def revisions(profile):
    path = profile / "data/kz.bagyt.desktop/guest/guest.sqlite"
    db = sqlite3.connect(path.as_uri() + "?mode=ro", uri=True)
    try:
        require(db.execute("pragma integrity_check").fetchall() == [("ok",)], "SQLite damaged")
        rows = db.execute("select slot,stamp,generation,document from shelf order by generation").fetchall()
        require(len(rows) >= 2 and len({row[0] for row in rows}) == 1, "Expected a saved project")
        parts = json.loads(rows[-1][3])["extensions"]["space-lab-v1"]["design"]["parts"]
        require([p["kind"] for p in parts] == ["command", "engine"], "Unexpected saved design")
        return [(slot, stamp, rev, hashlib.sha256(doc.encode()).hexdigest()) for slot, stamp, rev, doc in rows]
    finally:
        db.close()


def upgrade(exe, candidate):
    # Reuse the guarded, memory-limited Xvfb session, never a user's session.
    env = dict(os.environ, BAGYT_DESKTOP=str(exe), PATH=str(QA / "x11/usr/bin") + ":" + os.environ["PATH"])
    prior = set(CACHE.glob("desktop.*"))
    with sp.Popen(["bash", "apps/native/arch-smoke.sh"], cwd=ROOT, env=env,
                  stdin=sp.PIPE, stdout=sp.PIPE, text=True) as process:
        def step(command=None):
            if command:
                process.stdin.write(command + "\n")
                process.stdin.flush()
            output = ""
            while not output.endswith("quit > "):
                char = process.stdout.read(1)
                require(char and len(output) < 8192, "Native smoke did not reach a prompt: " + output)
                output += char
            if not command or command == "restart":
                pid = re.search(r"(?m)^PID (\d+) ", output)
                require(pid and Path("/proc", pid[1], "exe").samefile(exe), "Wrong installed process")
                print("Launched ELF:", sha(exe), flush=True)
            png = Path(re.search(r"(?m)^PNG: (.+)$", output)[1])
            print(command or "start", png, flush=True)
            return png.parent

        profile = step()
        require(profile.parent == CACHE and profile not in prior and profile.resolve() == profile and
                re.fullmatch(r"desktop\.[a-zA-Z0-9]{6}", profile.name), "Not a fresh QA profile")
        for coordinates in ("86 204", "1126 280", "114 543", "112 644", "1151 220"):
            step("click " + coordinates)
        original = revisions(profile)
        install(exe, candidate)
        require(step("restart") == profile, "Profile changed on update")
        step("click 1150 208")  # Continue from Home. Inspect this final PNG as well.
        process.stdin.write("quit\n")
        process.stdin.flush()
        require(process.wait(timeout=20) == 0, "Native smoke failed")
    require(revisions(profile) == original, "Project changed after update")
    exe.unlink()
    require(not exe.exists() and revisions(profile) == original, "Uninstall did not preserve the project")
    print("Update + prefix removal: unchanged SQLite revisions", [(r[2], r[3]) for r in original])


def main():
    cli = argparse.ArgumentParser(description=__doc__)
    mode = cli.add_mutually_exclusive_group(required=True)
    mode.add_argument("--baseline", action="store_true")
    mode.add_argument("--upgrade", metavar="NEW_ELF_SHA256")
    args = cli.parse_args()
    require(os.geteuid() != 0 and QA.resolve() == QA and QA.is_dir(), "Need unprivileged Arch QA cache")
    if args.upgrade is not None:
        require(re.fullmatch("[a-f0-9]{64}", args.upgrade) and args.upgrade != OLD, "Need a distinct ELF SHA-256")
        require(sha(ROOT / "target/debug/bagyt-desktop") == args.upgrade, "Unexpected new build")
    os.umask(0o077)
    folder = Path(mkdtemp(dir=QA, prefix="private-packages."))
    old = package(folder, QA / "r10b-15b928c8.elf", OLD, 10)
    with TemporaryDirectory(dir=folder) as prefix:
        exe = Path(prefix) / MEMBER
        exe.parent.mkdir(parents=True)
        install(exe, old)
        if args.upgrade:
            upgrade(exe, package(folder, ROOT / "target/debug/bagyt-desktop", args.upgrade, 11))
        else:
            print("Baseline isolated extraction only:", sha(exe))


if __name__ == "__main__":
    main()
