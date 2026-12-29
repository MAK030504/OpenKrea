"""Compare archive contents and executable bits independently of ZIP compression.

Run python3 runtime/package-check.py release after testing the four portable
builds. Use the printed fingerprint when dispatching the portable workflow.
It verifies the source ZIP, Pages ZIP, and every file of the four applications.
"""
import hashlib
from pathlib import Path
import sys
import zipfile

manifest = hashlib.sha256()
files = sorted(Path(sys.argv[1]).glob('*.zip'))
if len(files) != 6:
    raise SystemExit('Expected the source, Pages and four platform ZIPs.')
for path in files:
    part = hashlib.sha256()
    with zipfile.ZipFile(path) as z:
        names = z.namelist()
        if len(names) != len(set(names)):
            raise ValueError('Duplicate path')
        for name in sorted(names):
            entry = z.getinfo(name)
            if '..' in Path(name).parts or name.startswith('/') or '\\' in name:
                raise ValueError('Invalid path')
            mode = (entry.external_attr >> 16) & 0o111
            part.update(name.encode('utf8') + b'\x00' + bytes([mode]) + hashlib.sha256(z.read(entry)).digest())
    print(path.name, part.hexdigest())
    manifest.update(path.name.encode('utf8') + b'\x00' + part.digest())
print(manifest.hexdigest())
if len(sys.argv) == 3 and sys.argv[2] != manifest.hexdigest():
    raise SystemExit('Package contents differ from the reviewed files.')
