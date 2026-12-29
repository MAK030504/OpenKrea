"""Join the upstream standalone filters as one ES module."""
import sys
from pathlib import Path
files = Path(sys.argv[1]) / 'script/separate filters'
names = 'filterutils blur contrast edge emboss oil pixelation rgbadjust saturation sharpen solarize'.split()
source = '\n'.join((files / (name + '.js')).read_text() for name in names)
# Expose the levels and kernel parameters used by the editor's controls.
source = source.replace('var levels = 256;', 'var levels = values.levels || 256;')
for channel in 'rgb':
    source = source.replace(channel + '*levels/256;', 'Math.floor(' + channel + '*levels/256);')
source = source.replace('-0.2', '-values.weight').replace('1.8,', '1 + 4 * values.weight,')
source = source.replace('for (var y = 0; y < height; y++) {\n\t\t\t\tvar index = y * width4',
                        'if (!values.vertical) for (var y = 0; y < height; y++) {\n\t\t\t\tvar index = y * width4')
source = source.replace('for (var x = 0; x < width; x++) {\n\t\t\t\tvar index = (x << 2)',
                        'if (!values.horizontal) for (var x = 0; x < width; x++) {\n\t\t\t\tvar index = (x << 2)')
source += '\nexport { BlurFilter, ContrastFilter, EdgeFilter, EmbossFilter, OilFilter, PixelationFilter, RGBAdjustFilter, SaturationFilter, SharpenFilter, SolarizeFilter }\n'
Path(__file__).with_name('filters.js').write_text('\n'.join(line.rstrip() for line in source.splitlines()) + '\n')
