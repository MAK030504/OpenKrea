"""Import-time patches for the copied miniPaint tree (run after copying src)."""
from pathlib import Path
import re

src = Path(__file__).parent / 'src'
js = src / 'js'

def patch(name, *edits):
    file = js / name
    text = file.read_text()
    for before, after in edits:
        text = re.sub(before, lambda m: after, text, flags=re.M | re.S)
    file.write_text(text)

for file in ['libs/imagefilters.js', 'tools/media.js', 'modules/image/remove_background.js', 'modules/image/upscale.js',
             'modules/help/about.js', 'languages/empty.json']:
    (js / file).unlink()
for file in (js / 'libs/ai').glob('*.js'):
    file.unlink()

# Offline tool set. Keep miniPaint's own local PatchMatch eraser.
patch('config.js',
      (r'^config\.(pixabay_key|google_webfonts_key) = .*?;\n', ''),
      (r'^config\.safe_search_can_be_disabled = .*?;', 'config.safe_search_can_be_disabled = false;'),
      (r'\t"Amatic SC".*?\n\];', '];'),
      (r"\t\{\n\t\tname: 'media',.*?\n\t\},\n", ''),
      (r"'\[Add Font\.\.\.\]', ", ''),
      (r"\t\t\tmethod: \{\n\t\t\t\tvalue: 'AI'.*?\n\t\t\t\},\n", ''))
patch('tools/remove.js',
      (r'^import [^\n]+/libs/ai/[^\n]+\n', ''),
      (r'var use_ai = .*?on_progress, guess\)\);',
       'return this.with_progress((on_progress) => inpaint_canvas(source, mask_canvas, on_progress));'))
patch('tools/text.js',
      (r"^import WebFont [^\n]+\n", ''),
      (r'\t\tfontLoadMap.set\(family, false\);.*?fontLoadPromiseMap.set\(family, loadPromise\);',
       '\t\tfontLoadMap.set(family, document.fonts.check(get_css_font(family, 16)));'),
      (r'class Google_fonts_search_class .*?(?=class Text_class extends)', ''),
      (r"if \(value.includes\('\.\.\.'\)\).*?else if \(value\) meta.family", 'if (value) meta.family'))
patch('config-menu.js',
      (r"^\t+\{\n\t+name: '(Open URL|Search Images|Subject|AI Upscale|Remove Background|Open Sample Image|Report Issues|About)',.*?\n\t+\},?\n", ''),
      (r"\t\t\t\{\n\t\t\t\tname: 'External',.*?\n\t\t\t\},\n", ''),
      (r"\t\t\t\{\n\t\t\t\tdivider: true\n\t\t\t\}\n\t\t\]", '\t\t]'))
patch('modules/image/information.js', (r'html: .<a href="https://www.google.com/maps.*?</a>.,', 'value: coordinates,'))
patch('modules/file/open.js',
      (r'\t\tthis.maybe_file_open_url_handler\(\);\n', ''),
      (r'this.file_open_url_handler\(\{ url: url \}\);', "alertify.error('Drop a local file or paste image pixels.');"),
      (r'\topen_url\(\) \{.*?\n\t\}\n', ''),
      (r'\t/\*\*\n\t \* opens sample document.*?(?=\t/\*\*\n\t \* @param \{string\|object\} data)', ''),
      (r"\tsearch\(\)\{\n\t\tthis.GUI_tools.activate_tool\('media'\);\n\t\}", ''))
patch('core/base-document-file.js', (" - miniPaint'", " - OpenKrea'"))
patch('modules/file/save.js',
      (r"about: 'Image data with multi-layers.*?miniPaint',", "about: 'OpenKrea layered picture',"),
      (r'\bVERSION\b', "'5.0.1'"))
patch('modules/tools/translate.js', (r'import Translate_class from ', 'import '))
patch('core/base-search.js', (r"const fuzzysort = require\('fuzzysort'\);", "import fuzzysort from 'fuzzysort';"))
patch('main.js', (r"import '[^']*alertify[^']*';", "import '../../globals.js';"),
      (r'// API for pages', "import './catalog.js';\n\n// API for pages"))
for path, registry in [('core/base-gui.js', 'modules'), ('core/gui/gui-tools.js', 'tools'),
                       ('modules/tools/translate.js', 'languages')]:
    patch(path, (r'require\.context\([^\n]+;', 'app.catalog.' + registry + ';'))

# Resolve the pinned packages from the host. ES module workers are also used in dev.
for file in js.rglob('*.js'):
    if 'gifjs' in file.parts:
        continue
    text = file.read_text()
    text = text.replace('libs/imagefilters.js', 'libs/pixels.js').replace('../imagefilters.js', '../pixels.js')
    text = re.sub(r"""['"][./]+node_modules/alertifyjs/build/alertify.min.js['"]""",
                  "'" + '../' * len(file.parent.relative_to(js).parts) + "./notice.js'", text)
    text = text.replace("'./imagefilters.js'", "'./pixels.js'")
    text = re.sub(r"'[./]+node_modules/([^/']+)[^']*'", r"'\1'", text)
    text = re.sub(r"new Worker\((new URL\('[^']+', import.meta.url\))\)", r"new Worker(\1, { type: 'module' })", text)
    file.write_text(text)
patch('../css/layout.css', (r"background: url\('images/logo.svg.*?;", 'background: none;'))
for file in (src / 'css').glob('*.css'):
    file.write_text(file.read_text().replace("url('images/icons/", "url('/minipaint/images/icons/"))
for file in (src / 'css').glob('*.css'):
    file.write_text(file.read_text().replace("url(images/icons/", "url(/minipaint/images/icons/"))
# The host passes decoded media or local Blobs. Network sources are never accepted.
patch('core/base-embed.js',
      (r"var response = await window.fetch\(source\);.*?this.get_address_name\(source\) \};",
       "throw this.create_error('Choose a local file.');"),
      (r'return /\^\(data\|blob\):/i.test\(url\) .*?;', "return null;"))
