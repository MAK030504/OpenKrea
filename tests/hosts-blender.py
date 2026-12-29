"""Run only in a separate, disposable Blender Python process."""
import os
from pathlib import Path
import sys

root = Path(sys.argv[1]).resolve()
for key in ("SCRIPTS", "CONFIG", "DATAFILES", "EXTENSIONS"):
    folder = root / key
    folder.mkdir(exist_ok=True)
    os.environ["BLENDER_USER_" + key] = str(folder)

import bpy

package = str(root / "plugin.zip")
if not (root / "SCRIPTS/addons/openkrea_blender/__init__.py").exists():
    assert bpy.ops.preferences.addon_install(filepath=package) == {"FINISHED"}
assert bpy.ops.preferences.addon_enable(module="openkrea_blender") == {"FINISHED"}
assert bpy.types.OPENKREA_PT_panel.bl_space_type == "IMAGE_EDITOR"

area = bpy.context.screen.areas[0]
area.type = "IMAGE_EDITOR"
with bpy.context.temp_override(area=area):
    space = bpy.context.space_data
    space.image = None
    assert not bpy.ops.image.openkrea_export.poll()
    texture = bpy.data.images.new("Chosen image", width=160, height=96, alpha=True)
    texture.generated_color = (0.8, 0.3, 0.2, 1.0)
    space.image = texture
    if sys.argv[2] == "send":
        assert bpy.ops.image.openkrea_export(filepath=str(root / "selection.png")) == {"FINISHED"}
        assert texture.filepath == ""
        assert len(bpy.data.scenes) == 1
    else:
        assert bpy.ops.image.openkrea_import(filepath=str(root / "edit.png")) == {"FINISHED"}
        result = space.image
        assert result != texture and result.packed_file
        assert list(result.size) == [96, 96], list(result.size)
        assert list(texture.size) == [160, 96]
        assert result.pixels[0] > result.pixels[1] > result.pixels[2]
        assert result.pixels[3] == 1
bpy.ops.preferences.addon_disable(module="openkrea_blender")
