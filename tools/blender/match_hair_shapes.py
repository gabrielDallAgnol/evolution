# Size and place one generated shape onto an already fitted hair (same drawing): scale and move only,
# scored both ways (each to the other) so that no size is favoured.
import bpy, sys, numpy as np, mathutils
from mathutils.kdtree import KDTree
ref_path, gen_path = sys.argv[sys.argv.index('--')+1:]
bpy.ops.wm.read_factory_settings(use_empty=True)
def pts(path):
    before = set(bpy.context.scene.objects); bpy.ops.import_scene.gltf(filepath=path)
    o = [x for x in bpy.context.scene.objects if x not in before and x.type == 'MESH'][0]
    P = np.empty(len(o.data.vertices) * 3); o.data.vertices.foreach_get('co', P); P = P.reshape(-1, 3)
    M = np.array(o.matrix_world); return P @ M[:3, :3].T + M[:3, 3]
A = pts(ref_path); G = pts(gen_path)
rng = np.random.default_rng(2)
A = A[rng.choice(len(A), min(5000, len(A)), replace=False)]
zcut = A[:, 2].min() + 0.45 * (A[:, 2].max() - A[:, 2].min())    # the upper hair: its top and sides
Au = A[A[:, 2] > zcut]
kA = KDTree(len(Au)); [kA.insert(p, i) for i, p in enumerate(Au)]; kA.balance()
Gs = G[rng.choice(len(G), 20000, replace=False)]
best = None
for s in np.arange(0.17, 0.36, 0.005):
    t = Au.mean(0) - s * Gs[s * Gs[:, 2] > 0].mean(0) * 0  # start: tops together
    t = np.array([Au[:, 0].mean() - s * Gs[:, 0].mean(), Au[:, 1].mean() - s * np.median(Gs[:, 1]), Au[:, 2].max() - s * Gs[:, 2].max()])
    for it in range(12):
        P = s * Gs + t; up = P[:, 2] > zcut; Pu = P[up]
        if len(Pu) < 100: break
        nn = np.array([kA.find(p)[0] for p in Pu[::4]])
        kP = KDTree(len(Pu)); [kP.insert(p, i) for i, p in enumerate(Pu)]; kP.balance()
        back = np.array([kP.find(a)[0] for a in Au])
        t = t + 0.5 * ((nn - Pu[::4]).mean(0) + (Au - back).mean(0))
    d1 = np.linalg.norm(nn - Pu[::4], axis=1); d2 = np.linalg.norm(Au - back, axis=1)
    score = float(np.median(d1) + np.median(d2))
    if best is None or score < best[0]: best = (score, s, t)
score, s, t = best
print('MATCH', f'{s:.4f},{t[0]:.5f},{t[1]:.5f},{t[2]:.5f}', 'score mm', round(score * 1000, 2))
