"""Exercise the Colab notebook offline, including its real GPU check and render graph."""
import ast
import contextlib
import io
import json
from pathlib import Path
import subprocess
import unittest
from unittest.mock import patch

runtime = Path(__file__).resolve().parents[1]
notebook = json.loads((runtime / 'Studio-Colab.ipynb').read_text())
steps = [''.join(c['source']) for c in notebook['cells'] if c['cell_type'] == 'code']
manifest = json.loads((runtime / 'workflows/z-image.files.json').read_text())


def selection(mib):
    scope = {}
    answer = ['Example GPU, %d MiB, 16384 MiB' % mib, str(mib)]
    with patch.object(subprocess, 'check_output', side_effect=answer), \
            patch('shutil.disk_usage', return_value=type('Disk', (), {'free': 50*10**9})), \
            patch('builtins.open', return_value=io.StringIO("MemAvailable: 10000000 kB")), \
            contextlib.redirect_stdout(io.StringIO()):
        exec(steps[0], scope)
    return scope


class ColabNotebook(unittest.TestCase):
    def test_interactive_only(self):
        for step in steps:
            compile(step, 'notebook', 'exec')
        for cell in notebook['cells']:
            self.assertFalse(cell.get('outputs'))
        self.assertIn('127.0.0.1', steps[1])
        self.assertIn('cache_on_drive = False', steps[1])
        self.assertIn('files.download', steps[2])
        self.assertIn('render.task is not task', steps[2])

    def test_preflight(self):
        with self.assertRaisesRegex(RuntimeError, "too little free memory"):
            selection(4000)
        opts = selection(16384)
        task = opts['task']
        self.assertEqual(task['name'], 'Z-Image Turbo')
        self.assertEqual(next(iter(opts['tasks'])), task['name'])
        self.assertEqual(task['licence'], 'Apache-2.0')
        self.assertIn('restrictions', opts['tasks']['SDXL Base 1.0']['licence'])
        self.assertEqual(opts['total'], sum(f['size'] for f in manifest['files']))
        for f in manifest['files']:
            self.assertEqual(task['files'][f["folder"]+'/'+f["name"]], {
                'url': f"https://huggingface.co/{manifest['repo']}/resolve/{manifest['revision']}/{f['path']}",
                'sizeBytes': f['size'], 'sha256': f['sha']
            })

    def test_render_request(self):
        opts = selection(16000)
        # Only definitions are loaded. No server, installation or network is needed.
        body = [n for n in ast.parse(steps[1]).body
                if isinstance(n, (ast.ClassDef, ast.FunctionDef, ast.Import, ast.ImportFrom))]
        exec(compile(ast.Module(body=body, type_ignores=[]), 'notebook', 'exec'), opts)
        requests = []

        def send(path, body):
            self.assertEqual(path, '/prompt')
            requests.append(body['prompt'])
            return {'prompt_id': 'offline'}

        opts['comfy'] = send
        render = opts['Render'](runtime, opts['task'])
        render.start('A\n"blue" kite')
        graph = requests[0]
        self.assertEqual(graph['57:27']['inputs']['text'], 'A\n"blue" kite')
        self.assertEqual(graph['57:13']['inputs'], {'width': 768, 'height': 768, 'batch_size': 1})
        self.assertEqual(graph['9']['inputs']['filename_prefix'], render.prefix)
        self.assertEqual(opts['task']['graph']['57:27']['inputs']['text'], '')
        for node in graph.values():
            for arg in node['inputs'].values():
                if isinstance(arg, list):
                    self.assertIn(arg[0], graph)


if __name__ == '__main__':
    unittest.main()
