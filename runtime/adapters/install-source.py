"""Install only the reviewed Python files from an immutable upstream revision."""
import hashlib
import json
import sys
import tarfile
from pathlib import Path
from urllib.request import urlopen

PROJECTS = {
    "ai-toolkit": ("ostris", "0ac1c820c2c52ee21a0244e5e17569b06ad0b92d"),
    "StreamDiffusion": ("cumulo-autumn", "b623251dc055e1fd858d53509aa43e09dfc5cdc0"),
}


def install(name, destination):
    owner, revision = PROJECTS[name]
    manifest = Path(__file__).resolve().parents[2] / "vendor" / name / "sources.json"
    expected = json.loads(manifest.read_text(encoding="utf-8"))
    url = f"https://codeload.github.com/{owner}/{name}/tar.gz/{revision}"
    with urlopen(url, timeout=90) as response, tarfile.open(fileobj=response, mode="r|gz") as archive:
        for entry in archive:
            relative = entry.name.partition("/")[2]
            if relative not in expected or not entry.isfile():
                continue
            if entry.size > 8 * 1024 * 1024:
                raise ValueError("Unexpected source size")
            data = archive.extractfile(entry).read()
            if hashlib.sha256(data).hexdigest() != expected.pop(relative):
                raise ValueError("Upstream source changed")
            # Write only known files. Never extract archive links or permissions.
            target = destination / relative
            target.parent.mkdir(parents=True, exist_ok=True)
            target.write_bytes(data)
    if expected:
        raise ValueError("Incomplete runner download")


if __name__ == "__main__":
    install(sys.argv[1], Path(sys.argv[2]))
