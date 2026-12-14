"""
Eyes that sit in the head: a ball sunk in the socket, with an upper and a lower lid over it that take
their colour from the skin round them. For animals whose shape has a brow and a socket (build_boar.py).

Everything is one mesh coloured by vertex. Shape keys: blink, wide, happy, angry move the lids, and
look_side (above 0 is to the animal's left) and look_up turn the balls.
"""
import math

import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from _common import log, tri_count

INK = (0.016, 0.009, 0.007)
# How far up or down each lid's edge is at rest, in degrees round the ball: in the middle of the eye,
# and how much lower the upper one is at the nose than at the outer corner.
LIDS = {
    '': (20, -30, 34), 'wide': (44, -44, 18), 'angry': (6, -20, 44), 'happy': (26, -2, 4), 'blink': (-16, -18, 6),
}


def linear(c):
    c = np.asarray(c, float)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def skin_colours(body):
    """A function giving the painted colour of the body at the place nearest a point, linear."""
    me = body.data
    me.calc_loop_triangles()
    tris = [tuple(t.vertices) for t in me.loop_triangles]
    uv = me.uv_layers.active.data
    corners = [[np.array(uv[l].uv[:]) for l in t.loops] for t in me.loop_triangles]
    tree = BVHTree.FromPolygons([v.co[:] for v in me.vertices], tris)
    image = next(n.image for n in me.materials[0].node_tree.nodes if n.type == 'TEX_IMAGE')
    w, h = image.size
    px = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)[..., :3]

    def at(p):
        on, _, t, _ = tree.find_nearest(p)
        a, b, c = (np.array(me.vertices[i].co[:]) for i in tris[t])
        m = np.linalg.lstsq(np.stack([a, b, c], 1), np.array(on[:]), rcond=None)[0]
        m = np.clip(m, 0, 1)
        m /= m.sum()
        u = sum(k * q for k, q in zip(m, corners[t]))
        x, y = int(np.clip(u[0] * w, 2, w - 3)), int(np.clip(u[1] * h, 2, h - 3))
        return linear(px[y - 2:y + 3, x - 2:x + 3].reshape(-1, 3).mean(0))
    return at


def build(body, a, look):
    """`a.eye`: y, z where the socket is; radius; out, how much of the ball stands out (0..1).
    `look`: how the eye is drawn. white, iris, rim: colours, linear. iris_size, pupil: degrees. slit: how
    much narrower than tall the pupil is. glow: light from below in the iris.
    `a.eye['aim']`: how far the balls are turned in toward the nose at rest, in degrees. A socket at the side of
    a head faces outward, and an eye that only looks out of it looks past whoever stands in front."""
    tree = BVHTree.FromObject(body, bpy.context.evaluated_depsgraph_get())
    colour_at = skin_colours(body)
    e = a.eye
    verts, faces, paints, moves = [], [], [], {k: [] for k in ('blink', 'wide', 'happy', 'angry', 'look_side', 'look_up')}
    for side in (1, -1):
        hit, _, _, _ = tree.ray_cast(Vector((side * 2, e['y'], e['z'])), Vector((-side, 0, 0)))
        out = Vector((side * e['faces'][0], -e['faces'][1], e['faces'][2])).normalized()
        up = (Vector((0, 0, 1)) - out * out.z).normalized()
        nose = up.cross(out)
        if nose.y > 0 if abs(nose.y) > 0.2 else nose.x * side > 0:
            nose = -nose
        R = e['radius']
        # (`left_deeper`: a generated head is never quite the same on both sides.)
        middle = hit - out * (R * (1 - e['out']) + (e.get('left_deeper', 0) if side > 0 else 0)) - up * (e.get('left_deeper', 0) if side > 0 else 0)

        def place(across, rise, far, turn=(0, 0)):
            """A point of a ball: degrees toward the nose and up from straight out."""
            x, y = math.radians(across + turn[0]), math.radians(rise + turn[1])
            return middle + (out * (math.cos(x) * math.cos(y)) + nose * (math.sin(x) * math.cos(y)) + up * math.sin(y)) * (R * far)

        def add(points, quads, colours):
            """`points`: functions of an expression, giving where the point is in it."""
            first = len(verts)
            for f in points:
                verts.append(f(''))
                for k in moves:
                    moves[k].append(f(k))
            for quad, c in zip(quads, colours):
                ids = [first + i for i in quad]
                n = (verts[ids[1]] - verts[ids[0]]).cross(verts[ids[2]] - verts[ids[0]])
                faces.append(ids if n.dot(out) > 0 else ids[::-1])
                paints.append([c] * len(ids) if not isinstance(c, list) else (c if n.dot(out) > 0 else c[::-1]))

        # ----- The ball: rings round the pupil, out to its edge -----
        I, P = look['iris_size'], look['pupil']
        aim = e.get('aim', 0)
        rings = [0, P * 0.6, P, P + 1.5, (P + I) / 2, I - 3.5, I, I + 2, 52, 68, 88, 88 + aim]
        around = 32
        white, iris, rim = (np.array(look[k]) for k in ('white', 'iris', 'rim'))

        def ball(deg, t):
            c, s = math.cos(t), math.sin(t)
            narrow = 1 - (1 - look.get('slit', 1)) * max(0, 1 - max(0, deg - P) / max(I - P, 1))
            x, y = deg * c * narrow, deg * s

            def where(k):
                turn = {'look_side': (-side * 20, 0), 'look_up': (0, 15)}.get(k, (0, 0))
                return place(x + aim, y, 1, turn)
            return where

        def tone(deg, t):
            """Its colour there. The lid throws a shadow over the top, and the light gathers low in the iris."""
            low = -math.sin(t) * min(1, deg / max(I, 1))
            shade = 0.62 + 0.38 * np.clip(0.5 + 0.9 * low, 0, 1)
            if deg < P + 0.1:
                return np.array((0.006, 0.004, 0.004))
            if deg <= I - 1:
                k = (deg - P) / (I - P)
                c = iris * (0.55 + 0.45 * k) * (1 - 0.5 * look['glow']) + iris * look['glow'] * max(0, low) * 1.5
                return np.minimum(c * shade + iris * 0.1, 1)
            if deg <= I + 2.1:
                return rim
            return white * (0.55 + 0.45 * np.clip(0.5 + low, 0, 1))
        points = [ball(0, 0)] + [ball(d, math.tau * i / around) for d in rings[1:] for i in range(around)]
        quads, colours = [], []
        for n in range(len(rings) - 1):
            d = (rings[n] + rings[n + 1]) / 2
            for i in range(around):
                j = (i + 1) % around
                t = math.tau * (i + 0.5) / around
                if n == 0:
                    quads.append((0, 1 + i, 1 + j))
                else:
                    p, q = 1 + (n - 1) * around, 1 + n * around
                    quads.append((p + i, q + i, q + j, p + j))
                colours.append(tuple(tone(d, t)))
        add(points, quads, colours)

        # ----- The glint: it stays where the light is, whichever way the eye turns -----
        gx, gy, gr = look.get('glint', (8, 11, 6))
        gx += aim * 0.8
        n = 12
        spots = [(gx, gy)] + [(gx + gr * math.cos(math.tau * i / n), gy + gr * math.sin(math.tau * i / n)) for i in range(n)]
        add([(lambda k, x=x, y=y: place(x, y, 1.025 if k != 'blink' else 0.9)) for x, y in spots], [(0, 1 + i, 1 + (i + 1) % n) for i in range(n)], [(1, 1, 1)] * n)

        # ----- The lids: shells over the ball, hinged at its sides -----
        across, down = 18, 7
        for top in (True, False):
            far = 1.075 if top else 1.065

            def lid(i, j, top=top, far=far):
                x = -82 + 164 * i / across

                def where(k):
                    mid_up, mid_low, slope = LIDS.get(k, LIDS[''])
                    close = math.cos(math.radians(x))          # both come together at the corners
                    corner = -4 - slope * 0.30 * math.sin(math.radians(x))
                    edge = corner + ((mid_up if top else mid_low) - corner) * close ** 0.8 - (slope * 0.5 * math.sin(math.radians(x)) * close if top else 0)
                    hinge = 92 if top else -92
                    t = j / down
                    # A rim along the edge, that thins out to nothing at the corners, or it pokes through the brow.
                    thick = far + (0.035 * min(1, 2 * close) if j >= down - 1 else 0)
                    return place(x * math.cos(math.radians(hinge + (edge - hinge) * t)) ** 0.0, hinge + (edge - hinge) * t, thick)
                return where
            points = [lid(i, j) for j in range(down + 1) for i in range(across + 1)]
            # A last row turned in to the ball, so the rim has an underside.
            points += [(lambda k, f=lid(i, down): middle + (f(k) - middle) * (0.985 / (far + 0.035))) for i in range(across + 1)]
            w = across + 1
            tones = [colour_at(f('')) for f in points]
            quads, colours = [], []
            for j in range(down + 1):
                for i in range(across):
                    q = (j * w + i, j * w + i + 1, (j + 1) * w + i + 1, (j + 1) * w + i)
                    quads.append(q)
                    if j >= down - (1 if top else 0):
                        colours.append(INK)                               # the lash line
                    else:
                        fold = 0.82 if top and j == down - 2 else 1.0     # a crease above it
                        colours.append([tuple(tones[v] * fold) for v in q])
            add(points, quads, colours)

    me = bpy.data.meshes.new(a.part + '_eyes')
    me.from_pydata(verts, [], faces)
    layer = me.color_attributes.new('Color', 'FLOAT_COLOR', 'CORNER')
    for p, cs in zip(me.polygons, paints):
        for l, c in zip(p.loop_indices, cs):
            layer.data[l].color = (*[float(v) for v in c], 1)
    me.shade_smooth()
    m = bpy.data.materials.new(a.part + '_eyes')
    m.use_nodes = True
    node = m.node_tree.nodes.new('ShaderNodeVertexColor')
    node.layer_name = 'Color'
    bsdf = m.node_tree.nodes['Principled BSDF']
    bsdf.inputs['Roughness'].default_value = 1
    m.node_tree.links.new(node.outputs['Color'], bsdf.inputs['Base Color'])
    me.materials.append(m)
    o = bpy.data.objects.new(a.part + '_eyes', me)
    bpy.context.scene.collection.objects.link(o)
    o.shape_key_add(name='Basis')
    for k, points in moves.items():
        key = o.shape_key_add(name=k)
        key.value = 0
        for i, p in enumerate(points):
            key.data[i].co = p
    log(f'eyes: balls with lids, {tri_count(o)} triangles, {len(moves)} expressions')
    return o
