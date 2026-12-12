"""Pull the stylized hand out of Blender Studio's Human Base Meshes bundle into a small JSON.

The bundle is CC0 (https://www.blender.org/download/demo-files/, "Human Base Meshes"). Its
stylized hand is a right hand, fingers along -Z, palm toward +Y, thumb toward +X, already
divided into one sculpt face set per finger segment; hands.py uses those to place the finger
joints and to skin the hand. Only this script needs the bundle: the result is committed as
tools/blender/assets/hand_stylized.json.

    blender -b --factory-startup --disable-autoexec --python tools/blender/extract_hand_base.py -- /path/to/human_base_meshes_bundle.blend
"""
import json
import os
import sys

import bpy

OBJECT = "Hand - Stylized "  # the trailing space is in the bundle


def main():
    path = sys.argv[sys.argv.index("--") + 1]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    with bpy.data.libraries.load(path, link=False) as (_, dst):
        dst.objects = [OBJECT]
    obj = dst.objects[0]
    mesh = obj.data
    face_sets = mesh.attributes[".sculpt_face_set"].data
    data = {
        "source": "Blender Studio Human Base Meshes bundle v1.4.1, 'Hand - Stylized', CC0",
        "vertices": [[round(c, 5) for c in obj.matrix_world @ v.co] for v in mesh.vertices],
        "faces": [list(p.vertices) for p in mesh.polygons],
        "face_sets": [face_sets[p.index].value for p in mesh.polygons],
    }
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), "assets", "hand_stylized.json")
    with open(out, "w") as f:
        json.dump(data, f, separators=(",", ":"))
    print(f"[evolution] wrote {out}: {len(data['vertices'])} vertices, {len(data['faces'])} faces")


if __name__ == "__main__":
    main()
