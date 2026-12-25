"""Bakes the contact shadows (ambient occlusion) that the finished table throws on its playfield.

Run: python3 blender/bake_ao.py --table riff|rotor|alien   ->  assets/<table>/playfield_ao.jpg
Input: assets/<table>/table.glb (run build_table.py first). The renderer multiplies the map into the
playfield artwork, so toys, posts and walls sit on the playfield without any cost at runtime.
"""
import os
import re
import sys

import bpy
import numpy as np

TABLE = sys.argv[sys.argv.index("--table") + 1] if "--table" in sys.argv else "riff"
RES_X = int(sys.argv[sys.argv.index("--res") + 1]) if "--res" in sys.argv else 768
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
W, L = 0.52, 1.08
RES_Y = int(round(RES_X * L / W))

bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=os.path.join(ROOT, "assets", TABLE, "table.glb"))

# things that move away from the playfield or let light through do not leave a baked shadow
SKIP = re.compile(r"^(playfield|glass|flipper_\w+|droptarget_\d|gate_\w+|plunger|spinner\w*|mothership\w*|heli\w*|saucer\w*|truss\w*|backpanel\w*|apron\w*|deck\w*|flipper_[DE]|standup_2\d\w*)")
for o in list(bpy.context.scene.objects):
    if o.type == "MESH" and SKIP.match(o.name):
        o.hide_render = True

me = bpy.data.meshes.new("ao_plane")
me.from_pydata([(0, 0, 0.0002), (W, 0, 0.0002), (W, L, 0.0002), (0, L, 0.0002)], [], [(0, 1, 2, 3)])
uv = me.uv_layers.new(name="UVMap")
for loop, co in zip(uv.data, ((0, 0), (1, 0), (1, 1), (0, 1))):
    loop.uv = co
ob = bpy.data.objects.new("ao_plane", me)
bpy.context.scene.collection.objects.link(ob)
mat = bpy.data.materials.new("ao")
mat.use_nodes = True
img = bpy.data.images.new("ao", RES_X, RES_Y, float_buffer=True)
node = mat.node_tree.nodes.new("ShaderNodeTexImage")
node.image = img
mat.node_tree.nodes.active = node
me.materials.append(mat)

scene = bpy.context.scene
scene.render.engine = "CYCLES"
scene.cycles.device = "CPU"
scene.cycles.samples = 96
world = bpy.data.worlds.new("w")
world.light_settings.distance = 0.07  # contact shadows only, no global darkening
scene.world = world
bpy.ops.object.select_all(action="DESELECT")
ob.select_set(True)
bpy.context.view_layer.objects.active = ob
bpy.ops.object.bake(type="AO", margin=0)

px = np.empty(RES_X * RES_Y * 4, np.float32)
img.pixels.foreach_get(px)
ao = np.clip(px.reshape(RES_Y, RES_X, 4)[::-1, :, 0], 0, 1)
# light 5-tap blur against sampling noise
for _ in range(2):
    p = np.pad(ao, 1, mode="edge")
    ao = (p[1:-1, 1:-1] * 4 + p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:]) / 8
from PIL import Image  # noqa: E402

out = os.path.join(ROOT, "assets", TABLE, "playfield_ao.jpg")
Image.fromarray((ao * 255 + 0.5).astype(np.uint8), "L").save(out, quality=82, optimize=True)
print("baked", out, os.path.getsize(out) // 1024, "kB", "mean %.2f min %.2f" % (ao.mean(), ao.min()))
