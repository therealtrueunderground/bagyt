#!/usr/bin/env python3
"""Capture current user-authorized BAĞYT source, excluding release and local QA/store data."""
import argparse
import gzip
import hashlib
import io
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import tarfile
import tempfile

root=Path(__file__).resolve().parents[2]
cli=argparse.ArgumentParser(description=__doc__)
cli.add_argument('--baseline',type=Path,required=True,help='Existing checked source manifest, for the source archive and required ignored icons only')
cli.add_argument('--out',type=Path,required=True,help='New directory under .cache to contain the reproducible snapshot')
a=cli.parse_args()
out=a.out.resolve()
assert out!=root/'.cache' and out.is_relative_to(root/'.cache'),'Snapshot output must be under the local cache'
os.umask(0o077)

def git(*args):
    return subprocess.check_output(['git','--no-optional-locks','-C',str(root),*args])
def listed(*args):
    return {os.fsdecode(x) for x in git(*args).split(b'\0') if x}
def sha(data):
    return hashlib.sha256(data).hexdigest()
def dump(p,data):
    p.write_text(json.dumps(data,ensure_ascii=False,indent=2)+'\n',encoding='utf-8')
def state():
    return (git('rev-parse','HEAD'),git('branch','--show-current'),
            git('status','--porcelain=v1','-z','--untracked-files=all'),git('ls-files','--stage','-z'))
old=state()
paths={p:'tracked' for p in listed('ls-files','-c','-z')}
paths.update({p:'untracked' for p in listed('ls-files','-o','--exclude-standard','-z')})
previous=json.loads(a.baseline.read_bytes())
for entry in previous:
    p=Path(entry['path'])
    if p.parts[0]=='archive' or (p.name in {'icon.png','icon.ico'} and '/src-tauri/icons/' in '/'+p.as_posix()):
        paths.setdefault(p.as_posix(),entry['origin'])
danger=re.compile(rb'-----BEGIN (?:OPENSSH|RSA|EC|DSA|PGP) PRIVATE KEY-----|(?:ghp_|github_pat_|sk-proj-|xoxb-)[A-Za-z0-9_-]{24,}')
unwanted={'node_modules','target','dist','.cache','.git','.venv','__pycache__','private','secrets','credentials','sqlite','key-store'}
suffixes={'.sqlite','.sqlite3','.sqlite-wal','.sqlite-shm','.db','.pem','.p12','.pfx','.key','.ovpn','.keystore','.apk','.msi','.dmg'}
assert len(paths)>=len(previous)
out.mkdir(mode=0o700,parents=True,exist_ok=False)
entries=[]
with (out/'source.tar.gz').open('xb') as raw, gzip.GzipFile(filename='',mode='wb',fileobj=raw,compresslevel=6,mtime=0) as stream,tarfile.open(fileobj=stream,mode='w|',format=tarfile.PAX_FORMAT) as pack:
    for f in sorted(paths):
        p=Path(f)
        assert not p.is_absolute() and not (set(p.parts)&unwanted) and '..' not in p.parts and '\\' not in f, f'Unexpected path: {f}'
        assert p.suffix.lower() not in suffixes and (not p.name.startswith('.env') or p.name.endswith(('.example','.sample'))),f'Unexpected sensitive filename: {f}'
        file=root/p
        assert file.is_file() and not file.is_symlink() and all(not q.is_symlink() for q in file.parents if q.is_relative_to(root)),f'Not a regular file: {f}'
        mode=stat.S_IMODE(file.stat().st_mode)
        data=file.read_bytes()
        assert len(data)<=30_000_000 and not danger.search(data),f'Unexpected size/private-key marker: {f}'
        entries.append(dict(path=f,size=len(data),sha256=sha(data),mode=oct(mode),origin=paths[f]))
        h=tarfile.TarInfo(f);h.size=len(data);h.mode=mode;h.mtime=0;h.uid=0;h.gid=0
        pack.addfile(h,io.BytesIO(data))
assert state()==old,'The working tree or git index changed while capturing'
restore=Path(tempfile.mkdtemp(prefix='restore.',dir=out.parent))
with tarfile.open(out/'source.tar.gz','r:gz') as tar:
    members=tar.getmembers()
    assert [m.name for m in members]==[r['path'] for r in entries]
    assert all(m.isreg() and not Path(m.name).is_absolute() and '..' not in Path(m.name).parts for m in members)
    tar.extractall(restore,filter='data')
assert sorted(str(p.relative_to(restore)) for p in restore.rglob('*') if p.is_file())==[r['path'] for r in entries]
for record in entries:
    f=restore/record['path']
    b=f.read_bytes()
    assert sha(b)==record['sha256'] and len(b)==record['size'] and oct(stat.S_IMODE(f.stat().st_mode))==record['mode'],record['path']
    assert sha((root/record['path']).read_bytes())==record['sha256'],'A source file changed after capture'
tool_results={}
for name,command in {'launcher':['node','--check','scripts/launch.mjs'],
                     'graph':['python3','scripts/qa/requirements-graph.py','check']}.items():
    tool_results[name]=subprocess.check_output(command,cwd=restore,text=True).strip() or 'pass'
dump(out/'manifest.json',entries)
dump(out/'restore-result.json',{'archiveSha256':sha((out/'source.tar.gz').read_bytes()),'files':len(entries),
    'bytes':sum(r['size'] for r in entries),'matchedHashSizeMode':len(entries),'restoredDirectory':restore.name,
    'originalUnchanged':state()==old,'head':old[0].decode().strip(),'branch':old[1].decode().strip(),
    'stagedChanges':bool(git('diff','--cached','--name-only')),'toolResults':tool_results})
dep=['pnpm-lock.yaml','pnpm-workspace.yaml','package.json','Cargo.lock','Cargo.toml']
(out/'dependency-pins.sha256').write_text(''.join(f"{sha((restore/i).read_bytes())}  {i}\n" for i in dep),encoding='utf8')
checks=['source.tar.gz','manifest.json','restore-result.json','dependency-pins.sha256']
(out/'SHA256SUMS').write_text(''.join(f"{sha((out/i).read_bytes())}  {i}\n" for i in checks),encoding='utf8')
print('Restored',len(entries),'files in',restore.name,'; unchanged HEAD',old[0].decode().strip())
print((out/'SHA256SUMS').read_text(),end='')
