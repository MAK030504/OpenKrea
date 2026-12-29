# Adapted Image Editor panel and registration from wuksoy/blender-pixel-art-scaler
# 6417adba9d6c0d42d35b10de4eaa1842068d3c9a. See LICENSE-wuksoy.txt.
# Changes: replace batch resizing with two file pickers for the current image.
bl_info = {
    "name": "OpenKrea",
    "author": "OpenKrea contributors",
    "version": (1, 0, 0),
    "blender": (4, 2, 0),
    "location": "Image Editor > Sidebar > OpenKrea",
    "category": "Image",
}

import bpy
from bpy.props import StringProperty
from bpy.types import Operator, Panel
from bpy_extras.io_utils import ExportHelper, ImportHelper


class OPENKREA_OT_export(Operator, ExportHelper):
    bl_idname = "image.openkrea_export"
    bl_label = "Export selected image"
    filename_ext = ".png"
    filter_glob: StringProperty(default="*.png", options={'HIDDEN'})

    @classmethod
    def poll(cls, context):
        return bool(getattr(context.space_data, "image", None))

    def execute(self, context):
        image = context.space_data.image
        # Use a separate scene so the user's render settings and source stay intact.
        scene = bpy.data.scenes.new("OpenKrea PNG")
        try:
            scene.view_settings.view_transform = 'Standard'
            scene.render.image_settings.file_format = 'PNG'
            scene.render.image_settings.color_mode = 'RGBA'
            image.save_render(self.filepath, scene=scene)
        except RuntimeError as error:
            self.report({'ERROR'}, str(error))
            return {'CANCELLED'}
        finally:
            bpy.data.scenes.remove(scene)
        self.report({'INFO'}, "Choose this PNG in OpenKrea > Desktop apps")
        return {'FINISHED'}


class OPENKREA_OT_import(Operator, ImportHelper):
    bl_idname = "image.openkrea_import"
    bl_label = "Load edited copy"
    filename_ext = ".png"
    filter_glob: StringProperty(default="*.png", options={'HIDDEN'})

    def execute(self, context):
        try:
            image = bpy.data.images.load(self.filepath, check_existing=False)
            image.pack()
            context.space_data.image = image
        except RuntimeError as error:
            self.report({'ERROR'}, str(error))
            return {'CANCELLED'}
        return {'FINISHED'}


class OPENKREA_PT_Panel(Panel):
    bl_label = "OpenKrea"
    bl_idname = "OPENKREA_PT_panel"
    bl_space_type = 'IMAGE_EDITOR'
    bl_region_type = 'UI'
    bl_category = "OpenKrea"

    def draw(self, context):
        layout = self.layout
        layout.operator("image.openkrea_export")
        layout.operator("image.openkrea_import")


classes = (OPENKREA_OT_export, OPENKREA_OT_import, OPENKREA_PT_Panel)


def register():
    for cls in classes:
        bpy.utils.register_class(cls)


def unregister():
    for cls in reversed(classes):
        bpy.utils.unregister_class(cls)


if __name__ == "__main__":
    register()
