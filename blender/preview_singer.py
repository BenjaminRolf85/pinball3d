"""Cycles previews of the singer. usage: python3 blender/preview_singer.py [front,three,back,face,game,gust]"""
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy  # noqa: E402
import preview as P  # noqa: E402
from mathutils import Vector  # noqa: E402

sc = P.reset()
import assets_singer as Z  # noqa: E402

root = Z.make_singer("roxy")
root.location = (0, 0, Z.STAGE_Z * 0.001)
stage = Z.make_show_stage()
P.ground(1.0)
tri = {}
for o in bpy.context.scene.objects:
    if o.type == 'MESH':
        o.data.calc_loop_triangles()
        tri[o.name] = len(o.data.loop_triangles)
print({k: v for k, v in tri.items() if k not in ("ground",)}, sum(tri.values()))
P.panel((-0.35, -0.55, 0.55), 0.35, (1.0, 0.86, 0.72), 9, (0, 0, 0.1))
P.panel((0.5, -0.25, 0.35), 0.25, (0.45, 0.62, 1.0), 5, (0, 0, 0.1))
P.panel((0.1, 0.5, 0.5), 0.3, (1.0, 0.35, 0.2), 9, (0, 0, 0.1))
sc.cycles.samples = 24
cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
sc.collection.objects.link(cam)
sc.camera = cam
views = {
    "front": ((0.0, -0.62, 0.16), (0, 0, 0.086), 112, 560, 900), "three": ((-0.34, -0.5, 0.2), (0, 0, 0.086), 112, 560, 900),
    "back": ((0.25, 0.55, 0.2), (0, 0, 0.086), 112, 560, 900), "face": ((-0.05, -0.30, 0.185), (0, 0, 0.146), 170, 900, 900), "side": ((-0.26, -0.18, 0.185), (0, 0, 0.146), 170, 700, 700),
    "game": ((0.05, -0.75, 0.62), (0, 0, 0.08), 120, 520, 620), "gust": ((-0.12, -0.62, 0.2), (0, 0, 0.086), 112, 560, 900),
}
want = (sys.argv[1] if len(sys.argv) > 1 else "front,face").split(",")
for k in want:
    pos, tgt, lens, w, h = views[k]
    bpy.data.objects["roxy_skirt"].data.shape_keys.key_blocks["flare"].value = 1.0 if k == "gust" else 0.0
    cam.location = pos
    cam.rotation_euler = (Vector(tgt) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
    cam.data.lens = lens
    sc.render.resolution_x, sc.render.resolution_y = w, h
    sc.render.filepath = os.path.join(HERE, "..", "build", "previews", "singer_%s.png" % k)
    bpy.ops.render.render(write_still=True)
