"""Check the notebook's real parser and graph construction without an internet connection or GPU."""
import ast
import base64
import copy
import json
from pathlib import Path
import secrets
import time
import unittest


book = json.loads((Path(__file__).resolve().parents[1] / "runtime/Studio-Colab.ipynb").read_text())
for cell in book["cells"]:
    if cell["cell_type"] == "code":
        compile("".join(cell["source"]), "studio", "exec")
tasks = json.loads(ast.literal_eval(next(line for line in book["cells"][1]["source"] if line.startswith("tasks = "))[19:-2]))
model = "SDXL Base 1.0"
source = ast.parse("".join(book["cells"][2]["source"]))
code = [node for node in source.body if getattr(node, "name", "") in ("openkrea_job", "Render")]
jobs = []
photos = []


def comfy(path, body):
    assert path == "/prompt"
    jobs.append(body["prompt"])
    return {"prompt_id": "test"}


def save_picture(data, path):
    photos.append((data, path))


exec(compile(ast.Module(body=code, type_ignores=[]), "notebook", "exec"))


class NotebookTests(unittest.TestCase):
    def setUp(self):
        self.data = {"format": "openkrea-image/1", "prompt": "Garden", "width": 1024, "height": 576,
                     "seed": 74, "redraw": 50}

    def generate(self):
        render = Render(Path("stub"), tasks[model])
        render.start(*openkrea_job(json.dumps(self.data).encode(), model))
        return jobs[-1]

    def test_text(self):
        graph = self.generate()
        self.assertEqual(graph["10"]["inputs"]["text"], "Garden")
        self.assertEqual(graph["12"]["inputs"]["seed"], 74)
        self.assertEqual(graph["13"]["inputs"]["height"], 576)

    def test_reference(self):
        self.data["reference"] = base64.b64encode(b"png").decode()
        self.data["graph"] = {"1": {"class_type": "untrusted"}}
        graph = self.generate()
        self.assertEqual(graph["13"]["class_type"], "VAEEncode")
        self.assertEqual(graph["12"]["inputs"]["denoise"], 0.5)
        self.assertEqual(graph["17"]["inputs"]["height"], 576)
        self.assertEqual(photos[-1][0], b"png")
        self.assertNotIn("1", graph)

    def test_z_image(self):
        for use_image in (True, False):
            job = dict(self.data)
            if use_image:
                job["reference"] = base64.b64encode(b"png").decode()
            name = "Z-Image Turbo"
            run = Render(Path("stub"), tasks[name])
            run.start(*openkrea_job(json.dumps(job).encode(), name))
            graph = jobs[-1]
            self.assertEqual(graph["57:27"]["inputs"]["text"], "Garden")
            self.assertEqual(graph["57:3"]["inputs"]["seed"], 74)
            latent = graph["57:13"]
            if use_image:
                self.assertEqual(latent["class_type"], "VAEEncode")
                self.assertEqual(latent["inputs"]["vae"], ["57:29", 0])
                self.assertEqual(graph["57:3"]["inputs"]["denoise"], 0.5)
                self.assertEqual(graph["17"]["inputs"]["height"], 576)
                self.assertEqual(graph["16"]["inputs"]["image"], run.prefix + ".png")
            else:
                self.assertEqual(latent["class_type"], "EmptySD3LatentImage")
                self.assertEqual(latent["inputs"]["height"], 576)
                self.assertEqual(graph["57:3"]["inputs"]["denoise"], 1)

    def test_invalid(self):
        for key, value in [("format","other"), ("width", 1025), ("height", 329), ("seed", -1),
                           ("seed", True), ("redraw", 101), ("reference", "***"), ("prompt", "")]:
            with self.subTest(key=key), self.assertRaises(ValueError):
                openkrea_job(json.dumps({**self.data, key:value}).encode(), model)
        with self.assertRaises(ValueError):
            openkrea_job(json.dumps(self.data).encode(), "Other model")


if __name__ == "__main__":
    unittest.main()
