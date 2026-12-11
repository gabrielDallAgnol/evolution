"""Hand-authored 2D cut-out clips, named and timed like the Mixamo set.

Angles are degrees, counter-clockwise as the viewer sees the character (front view).
The hero is drawn turned towards viewer-right, so "forward" = towards viewer-right:
  - a hanging leg or arm swings forward with a positive angle
  - a knee bends (foot goes back) with a negative angle on *Leg
  - the near (Right*) arm hangs down-left: -90 points it back/left, -180 straight up
Locations are metres (right, up) in world space.
"""
import math

R, L = "mixamorig:Right", "mixamorig:Left"
HIPS, SPINE, HEAD, ROOT = "mixamorig:Hips", "mixamorig:Spine2", "mixamorig:Head", "root"


def _cycle(k, length, step, fn):
    for f in range(0, length + 1, step):
        fn(f, 2 * math.pi * f / length)


def idle(k):
    n = 48
    def at(f, p):
        k.loc(HIPS, f, 0, 0.008 * math.sin(p))
        k.rot(SPINE, f, 1.2 * math.sin(p))
        k.rot(HEAD, f, -1.5 * math.sin(p - 0.6))
        k.rot(R + "Arm", f, -2 * math.sin(p - 0.4))
        k.rot(L + "Arm", f, 2 * math.sin(p - 0.4))
        k.rot(R + "ForeArm", f, 3 + 2 * math.sin(p - 0.8))
        k.rot(L + "ForeArm", f, 3 + 2 * math.sin(p - 0.8))
    _cycle(k, n, 4, at)
    return n


def _gait(k, n, leg, knee, arm, elbow, bob, lean):
    def at(f, p):
        s = math.sin(p)
        for side, sign in ((R, 1), (L, -1)):
            ph = p if sign > 0 else p + math.pi
            swing = math.sin(ph)
            k.rot(side + "UpLeg", f, leg * swing)
            # knee folds while the leg travels forward (passing pose), straightens at contact
            k.rot(side + "Leg", f, -knee * max(0.0, math.sin(ph + math.pi / 2)) - 4)
            k.rot(side + "Foot", f, -0.5 * leg * swing)
            k.rot(side + "Arm", f, -arm * swing)
            k.rot(side + "ForeArm", f, elbow + 0.3 * elbow * -swing)
        k.loc(HIPS, f, 0, bob * math.cos(2 * p))
        k.rot(SPINE, f, -lean + 1.5 * math.sin(2 * p))
        k.rot(HEAD, f, lean * 0.4)
    _cycle(k, n, 2, at)
    return n


def walk(k):
    return _gait(k, 32, leg=22, knee=28, arm=16, elbow=10, bob=0.012, lean=2)


def run(k):
    return _gait(k, 20, leg=38, knee=75, arm=38, elbow=70, bob=0.03, lean=9)


def attack1(k):  # overhand slash with the right (near) hand
    for f, a, fa, sp, hz in [(0, 0, 0, 0, 0), (7, -150, -35, 6, 0.01), (10, -160, -40, 7, 0.01),
                             (14, 45, 15, -12, -0.03), (18, 35, 10, -9, -0.02), (26, 0, 0, 0, 0)]:
        k.rot(R + "Arm", f, a)
        k.rot(R + "ForeArm", f, fa)
        k.rot(SPINE, f, sp)
        k.loc(HIPS, f, 0, hz)
    for f, a in [(0, 0), (10, 25), (14, -20), (26, 0)]:
        k.rot(L + "Arm", f, a)
    return 26


def attack2(k):  # backhand: low-forward to high-back sweep
    for f, a, fa, sp in [(0, 0, 0, 0), (5, 55, 40, -6), (8, 70, 45, -7),
                         (13, -115, -20, 9), (17, -105, -15, 7), (24, 0, 0, 0)]:
        k.rot(R + "Arm", f, a)
        k.rot(R + "ForeArm", f, fa)
        k.rot(SPINE, f, sp)
    return 24


def attack3(k):  # two-handed overhead slam
    for f, ra, la, sp, hz, leg, knee in [(0, 0, 0, 0, 0, 0, 0), (10, -170, 160, 8, 0.03, 0, 0),
                                         (14, -175, 165, 9, 0.03, 0, 0),
                                         (20, 25, -25, -20, -0.09, 28, -55),
                                         (26, 20, -20, -16, -0.08, 26, -50), (34, 0, 0, 0, 0, 0, 0)]:
        k.rot(R + "Arm", f, ra)
        k.rot(L + "Arm", f, la)
        k.rot(R + "ForeArm", f, -abs(ra) * 0.1)
        k.rot(L + "ForeArm", f, abs(la) * 0.1)
        k.rot(SPINE, f, sp)
        k.loc(HIPS, f, 0, hz)
        for side in (R, L):
            k.rot(side + "UpLeg", f, leg)
            k.rot(side + "Leg", f, knee)
            k.rot(side + "Foot", f, -leg - knee)
    return 34


def block(k):  # shield (left forearm) raised in front, loops
    n = 24
    def at(f, p):
        k.rot(L + "Arm", f, 75 + 2 * math.sin(p))
        k.rot(L + "ForeArm", f, 85)
        k.rot(R + "Arm", f, -15 + 2 * math.sin(p))
        k.rot(R + "ForeArm", f, 20)
        k.rot(SPINE, f, -6)
        k.rot(HEAD, f, 3)
        k.loc(HIPS, f, 0, -0.03 + 0.005 * math.sin(p))
        for side in (R, L):
            k.rot(side + "UpLeg", f, 12)
            k.rot(side + "Leg", f, -22)
            k.rot(side + "Foot", f, 10)
    _cycle(k, n, 4, at)
    return n


def roll(k):  # forward roll in place: tuck, spin once around the tucked body's centre, stand
    n = 24
    waist_h = 0.80  # rest waist height (m), roughly
    arm_len = 0.30  # spin pivot sits this far above the waist
    for f in range(0, n + 1, 2):
        t = min(max((f - 3) / 18, 0.0), 1.0)
        tuck = math.sin(math.pi * t)
        theta = -2 * math.pi * (t * t * (3 - 2 * t))
        pivot_h = waist_h + arm_len - 0.68 * tuck
        # keep the pivot (not the waist) on a fixed vertical line while the body spins round it
        px, pz = -arm_len * math.sin(theta), arm_len * math.cos(theta)
        k.rot(HIPS, f, math.degrees(theta))
        k.loc(HIPS, f, -px, pivot_h - pz - waist_h)
        for side in (R, L):
            k.rot(side + "UpLeg", f, 125 * tuck)   # knees to chest
            k.rot(side + "Leg", f, -140 * tuck)
            k.rot(side + "Foot", f, 20 * tuck)
        k.rot(R + "Arm", f, 70 * tuck)            # hug the shins
        k.rot(L + "Arm", f, 70 * tuck)
        k.rot(R + "ForeArm", f, 90 * tuck)
        k.rot(L + "ForeArm", f, 90 * tuck)
        k.rot(HEAD, f, -20 * tuck)
        k.rot(SPINE, f, -25 * tuck)
    return n


def jump(k):
    for f, hz, leg, knee, arm in [(0, 0, 0, 0, 0), (6, -0.09, 32, -60, -35), (10, 0.12, -5, 0, 150),
                                  (16, 0.38, 40, -65, 120), (22, 0.2, 10, -15, 60),
                                  (26, -0.08, 30, -55, -20), (32, 0, 0, 0, 0)]:
        k.loc(HIPS, f, 0, hz)
        for side in (R, L):
            k.rot(side + "UpLeg", f, leg)
            k.rot(side + "Leg", f, knee)
            k.rot(side + "Foot", f, -(leg + knee) * 0.8)
        k.rot(R + "Arm", f, arm)
        k.rot(L + "Arm", f, arm * 0.9)
        k.rot(SPINE, f, -leg * 0.25)
    return 32


def hit(k):  # knocked back from the front
    for f, sp, hd, hx, ra, la in [(0, 0, 0, 0, 0, 0), (3, 14, 12, -0.04, -30, 30),
                                  (8, 9, 6, -0.03, -15, 18), (18, 0, 0, 0, 0, 0)]:
        k.rot(SPINE, f, sp)
        k.rot(HEAD, f, hd)
        k.loc(HIPS, f, hx, 0)
        k.rot(R + "Arm", f, ra)
        k.rot(L + "Arm", f, la)
    return 18


CLIPS = {"idle": idle, "walk": walk, "run": run, "attack1": attack1, "attack2": attack2,
         "attack3": attack3, "block": block, "roll": roll, "jump": jump, "hit": hit}
LOOPING = {"idle", "walk", "run", "block"}
