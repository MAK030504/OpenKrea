"""Build portable studio ZIPs from the checked source and Pages archives."""
import argparse
from hashlib import sha256
import io
from pathlib import Path
import subprocess
import tarfile
from tempfile import TemporaryDirectory
from urllib.request import urlopen
from zipfile import ZipFile, ZipInfo, ZIP_DEFLATED

NAME = 'OpenKrea'
VERSION = '22.24.0'
PLATFORMS = {
    'mac-arm64': ('darwin-arm64', 'tar.gz', '3c50870c74752340f1413be9b5005f1b1d71dbbe8e1a890a9425568614a75b5b'),
    'mac-x64': ('darwin-x64', 'tar.gz', 'c31d8e8e0312aa534472f9bbc08745cc00df11ec32038a29a52c34a486478741'),
    'windows-x64': ('win-x64', 'zip', '4263b6f719b291ceec663d4416100e745429f3981e76eb97d362409e635e3366'),
    'linux-x64': ('linux-x64', 'tar.xz', 'd97f6cf3dcda8aac8401ffc168b0e6b6debb387a10816752e40e4bc88de33fa2')
}


def engine(platform, cache):
    target, extension, digest = PLATFORMS[platform]
    prefix = f'node-v{VERSION}-{target}/'
    path = cache / (prefix[:-1] + '.' + extension)
    if not path.exists():
        with urlopen(f'https://nodejs.org/dist/v{VERSION}/' + path.name, timeout=180) as response:
            path.write_bytes(response.read())
    raw = path.read_bytes()
    if sha256(raw).hexdigest() != digest:
        raise ValueError('Invalid Node distribution for ' + platform)
    if extension == 'zip':
        with ZipFile(io.BytesIO(raw)) as archive:
            return archive.read(prefix+'node.exe'), archive.read(prefix+'LICENSE')
    with tarfile.open(fileobj=io.BytesIO(raw), mode='r:*') as archive:
        return archive.extractfile(prefix+'bin/node').read(), archive.extractfile(prefix+'LICENSE').read()


def create(directory, platform, cache):
    engine_bytes, license_text = engine(platform, cache)
    windows = platform.startswith('windows')
    target, cpu = PLATFORMS[platform][0].split('-')
    system = 'win32' if windows else target
    filename = directory / f'{NAME}-{platform}.zip'
    with TemporaryDirectory() as temp, ZipFile(filename, 'w') as out, \
            ZipFile(directory / f'{NAME}-source.zip') as source, ZipFile(directory / f'{NAME}-pages.zip') as site:
        def add(name, data, executable=False):
            if '..' in Path(name).parts or name.startswith('/') or '\\' in name:
                raise ValueError(name)
            item = ZipInfo(NAME+'/'+name)
            item.create_system = 3
            item.external_attr = (0o100755 if executable else 0o100644) << 16
            out.writestr(item, data, compress_type=ZIP_DEFLATED, compresslevel=4)

        add('node.exe' if windows else 'node', engine_bytes, True)
        add('NODE-LICENSE.txt', license_text)
        if windows:
            add(f'Start {NAME}.cmd', b'@echo off\r\ncd /d "%~dp0"\r\n"%~dp0node.exe" runtime\\launch.mjs\r\nif errorlevel 1 pause\r\n')
            add('Start with provider.cmd', b'@echo off\r\ncd /d "%~dp0"\r\n"%~dp0node.exe" runtime\\launch.mjs --with-provider\r\nif errorlevel 1 pause\r\n')
        else:
            suffix = 'sh' if target == 'linux' else 'command'
            add(f'Start {NAME}.'+suffix, b'#!/bin/sh\ncd "$(dirname "$0")" || exit 1\nexec ./node runtime/launch.mjs\n', True)
            add('Start with provider.'+suffix, b'#!/bin/sh\ncd "$(dirname "$0")" || exit 1\nexec ./node runtime/launch.mjs --with-provider\n', True)
        for name in sorted(site.namelist()):
            if not name.endswith('/'):
                add('site/'+name, site.read(name))
        for name in sorted(source.namelist()):
            local = name[len(NAME)+1:]
            if not name.startswith(NAME+'/') or name.endswith('/'):
                continue
            if local.startswith('runtime/') or local in ['LICENSE','README.md','web/src/landscape.js','package.json']:
                add(local, source.read(name))
        for name in ['package-lock.json','package.json']:
            (Path(temp)/name).write_bytes(source.read(NAME+'/runtime/'+name))
        subprocess.run(['npm','ci','--omit=dev','--prefer-offline','--ignore-scripts','--no-audit','--no-fund',
                        '--os='+system,'--cpu='+cpu,'--libc=glibc'], cwd=temp, check=True)
        deps = Path(temp)/'node_modules'
        native = system+'-'+cpu+{'linux':'-gnu','win32':'-msvc'}.get(system,'')
        if NAME == 'OpenFal' and not list((deps/'@napi-rs'/('canvas-'+native)).glob('*.node')):
            raise ValueError('Missing canvas library for '+platform)
        for item in sorted(deps.rglob('*')):
            if not item.is_file() or item.is_symlink():
                continue
            relative = item.relative_to(deps)
            if '.bin' in relative.parts or item.name in ('.package-lock.json','.DS_Store'):
                continue
            if relative.parts[:2] == ('@napi-rs','canvas-linux-x64-musl'):
                continue
            # The server and web landscape renderer share simplex-noise.
            duplicate = relative.parts[0] == 'simplex-noise'
            add(('' if duplicate else 'runtime/')+'node_modules/'+relative.as_posix(),item.read_bytes(),item.name=='xdg-open')
    with ZipFile(filename) as result:
        if result.testzip() or not all(NAME+'/'+f in result.namelist() for f in ['site/index.html','runtime/launch.mjs']):
            raise ValueError('Invalid release archive')
    print(sha256(filename.read_bytes()).hexdigest(), filename.name, flush=True)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('directory', type=Path)
    parser.add_argument('--cache', type=Path, required=True)
    parser.add_argument('--platform', choices=PLATFORMS)
    args = parser.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    for key in ([args.platform] if args.platform else PLATFORMS):
        create(args.directory, key, args.cache)
