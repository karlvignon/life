"""Construit arbre.blend : un arbre low poly qui pousse selon une seule valeur.

Lancer :
    /Applications/Blender.app/Contents/MacOS/Blender -b --factory-startup --python build_tree.py

La seule entrée est la propriété « growth » (0 à 100) de l'objet « Arbre ».
Tout le reste (forme, couleur de l'écorce, caméra) en découle.

Principe : la forme de l'arbre est calculée ici, en Python, pour 41 stades de
croissance. Chaque stade devient une clé de forme. Dans Blender, des pilotes
(drivers) mélangent les deux stades voisins de la valeur « growth ».
"""

import math
import os
import random

import bmesh
import bpy
from mathutils import Vector

OUT_DIR = os.path.dirname(os.path.abspath(__file__))
OUT_FILE = os.path.join(OUT_DIR, "arbre.blend")

STAGES = 40  # nombre de stades après le stade 0 (un tous les 2,5 %)
FRAME_END = 240
FRAME_GROWN = 216

TRUNK_RINGS = 13
TRUNK_SIDES = 6
BRANCH_RINGS = 6
BRANCH_SIDES = 5

MAT_BARK, MAT_LEAF_LIGHT, MAT_LEAF_MID, MAT_LEAF_DARK, MAT_SPROUT, MAT_MOTE = range(6)


# ---------------------------------------------------------------- maths

def lerp(a, b, x):
    return a + (b - a) * x


def clamp01(x):
    return max(0.0, min(1.0, x))


def smooth(a, b, x):
    t = clamp01((x - a) / (b - a))
    return t * t * (3 - 2 * t)


def hex_rgba(h):
    h = h.lstrip("#")
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return (*out, 1.0)


# ---------------------------------------------------------------- formes de base

def unit_icosphere(subdivisions):
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=subdivisions, radius=1.0)
    bm.verts.ensure_lookup_table()
    verts = [v.co.copy() for v in bm.verts]
    faces = [[v.index for v in f.verts] for f in bm.faces]
    bm.free()
    return verts, faces


ICO_VERTS, ICO_FACES = unit_icosphere(2)  # 42 sommets

OCTA_VERTS = [Vector(v) for v in ((1, 0, 0), (-1, 0, 0), (0, 1, 0), (0, -1, 0), (0, 0, 1.5), (0, 0, -1.5))]
OCTA_FACES = [(0, 2, 4), (2, 1, 4), (1, 3, 4), (3, 0, 4), (2, 0, 5), (1, 2, 5), (3, 1, 5), (0, 3, 5)]

LEAF_VERTS = [Vector(v) for v in ((0, 0, 0), (0.45, 0.3, 0.07), (0.45, -0.3, 0.07), (1, 0, 0.02), (0.5, 0, -0.05))]
LEAF_FACES = [(0, 4, 1), (4, 3, 1), (0, 2, 4), (4, 2, 3)]


class Builder:
    """Empile sommets et faces. Appelé pareil à chaque stade : même topologie."""

    def __init__(self):
        self.verts = []
        self.faces = []
        self.mats = []

    def tube(self, points, radii, sides, twists, mat):
        base = len(self.verts)
        n = len(points)
        normal = Vector((1, 0, 0))
        tangent = Vector((0, 0, 1))
        for i, p in enumerate(points):
            a = points[max(i - 1, 0)]
            b = points[min(i + 1, n - 1)]
            d = b - a
            if d.length > 1e-9:
                tangent = d.normalized()
            normal = normal - tangent * normal.dot(tangent)
            if normal.length < 1e-6:
                normal = tangent.orthogonal()
            normal.normalize()
            binormal = tangent.cross(normal)
            for k in range(sides):
                ang = 2 * math.pi * k / sides + twists[i]
                self.verts.append(p + radii[i] * (math.cos(ang) * normal + math.sin(ang) * binormal))
        tip = len(self.verts)
        self.verts.append(points[-1] + tangent * radii[-1] * 1.2)
        for i in range(n - 1):
            for k in range(sides):
                k2 = (k + 1) % sides
                r0, r1 = base + i * sides, base + (i + 1) * sides
                self.faces.append((r0 + k, r0 + k2, r1 + k2, r1 + k))
                self.mats.append(mat)
        last = base + (n - 1) * sides
        for k in range(sides):
            self.faces.append((last + k, last + (k + 1) % sides, tip))
            self.mats.append(mat)

    def shape(self, verts, faces, mat):
        base = len(self.verts)
        self.verts.extend(verts)
        for f in faces:
            self.faces.append(tuple(base + i for i in f))
            self.mats.append(mat)


# ---------------------------------------------------------------- l'arbre à un stade g (0 à 1)

def trunk_height(g):
    return lerp(0.16, 3.0, g ** 1.1)


def trunk_radius(t, g):
    base = lerp(0.011, 0.27, g ** 1.45)
    taper = 1 - lerp(0.35, 0.72, g) * t
    flare = 1 + 0.75 * math.exp(-t * 10) * smooth(0.25, 1, g)
    return base * taper * flare


def trunk_turn(g):
    """Angle total de l'hélice du tronc : il se tord en poussant."""
    return (0.5 + 1.7 * g) * math.pi


def trunk_point(t, g):
    h = trunk_height(g)
    amp = lerp(0.14, 0.085, smooth(0, 0.5, g)) * h
    rho = amp * (math.sin(math.pi * t) + 0.45 * t)
    theta = 0.6 + trunk_turn(g) * t + 1.4 * g
    return Vector((rho * math.cos(theta), rho * math.sin(theta), -0.03 + h * t))


BRANCHES = [
    # (position sur le tronc, azimut, début de pousse, longueur finale)
    (0.52, 0.5, 0.28, 1.30),
    (0.66, 0.5 + 2.4, 0.36, 1.12),
    (0.80, 0.5 + 4.8, 0.45, 0.92),
]


def branch_points(index, g):
    t_a, az0, start, length = BRANCHES[index]
    s = smooth(start, 1.0, g)
    az = az0 + trunk_turn(g) * t_a * 0.6
    out = Vector((math.cos(az), math.sin(az), 0))
    side = Vector((-math.sin(az), math.cos(az), 0))
    origin = trunk_point(t_a, g)
    pts = []
    for i in range(BRANCH_RINGS):
        u = i / (BRANCH_RINGS - 1)
        local = out * (u - 0.25 * u * u) * 0.95 + Vector((0, 0, 1)) * (0.30 * u + 0.5 * u * u)
        local += side * 0.14 * math.sin(math.pi * u) * (1 if index % 2 else -1)
        pts.append(origin + local * length * s)
    base_r = 0.55 * trunk_radius(t_a, g) * smooth(0, 0.3, s)
    radii = [base_r * (1 - 0.62 * i / (BRANCH_RINGS - 1)) for i in range(BRANCH_RINGS)]
    return pts, radii, s


FOLIAGE = [
    # (ancre, décalage, rayon, début, matériau)
    ("top", (0.0, 0.0, 0.50), 1.08, 0.30, MAT_LEAF_MID),
    ("top", (0.78, 0.30, 0.05), 0.64, 0.46, MAT_LEAF_LIGHT),
    ("top", (-0.62, -0.52, 0.18), 0.60, 0.52, MAT_LEAF_DARK),
    ("top", (-0.18, 0.62, 0.82), 0.52, 0.58, MAT_LEAF_LIGHT),
    (0, (0.0, 0.0, 0.18), 0.74, 0.42, MAT_LEAF_DARK),
    (0, (0.36, -0.30, 0.44), 0.44, 0.60, MAT_LEAF_MID),
    (1, (0.0, 0.0, 0.18), 0.68, 0.50, MAT_LEAF_MID),
    (1, (-0.30, 0.32, 0.40), 0.42, 0.64, MAT_LEAF_LIGHT),
    (2, (0.0, 0.0, 0.16), 0.58, 0.58, MAT_LEAF_LIGHT),
]

_rng = random.Random(7)
FOLIAGE_JITTER = [[_rng.uniform(0.80, 1.18) for _ in ICO_VERTS] for _ in FOLIAGE]
FOLIAGE_SPIN = [_rng.uniform(0, math.tau) for _ in FOLIAGE]

MOTES = []
for _ in range(9):
    ang = _rng.uniform(0, math.tau)
    rad = _rng.uniform(1.7, 2.4)
    MOTES.append((Vector((rad * math.cos(ang), rad * math.sin(ang), _rng.uniform(1.0, 4.6))), _rng.uniform(0.72, 0.86)))

STEM_LEAVES = [
    # (position sur le tronc, azimut, taille)
    (0.42, 1.0, 0.24),
    (0.62, 1.0 + 2.4, 0.28),
    (0.82, 1.0 + 4.8, 0.22),
]


def leaf_verts(origin, az, elevation, size):
    x = Vector((math.cos(elevation) * math.cos(az), math.cos(elevation) * math.sin(az), math.sin(elevation)))
    y = Vector((-math.sin(az), math.cos(az), 0))
    z = x.cross(y)
    return [origin + size * (v.x * x + v.y * y + v.z * z) for v in LEAF_VERTS]


def rot_z(v, a):
    c, s = math.cos(a), math.sin(a)
    return Vector((c * v.x - s * v.y, s * v.x + c * v.y, v.z))


def build(g):
    b = Builder()

    # Tronc
    ts = [i / (TRUNK_RINGS - 1) for i in range(TRUNK_RINGS)]
    b.tube(
        [trunk_point(t, g) for t in ts],
        [trunk_radius(t, g) for t in ts],
        TRUNK_SIDES,
        [1.15 * math.pi * g * t for t in ts],
        MAT_BARK,
    )
    top = trunk_point(1, g)

    # Branches
    anchors = {"top": (top, smooth(0.0, 0.3, g))}
    for i in range(len(BRANCHES)):
        pts, radii, s = branch_points(i, g)
        b.tube(pts, radii, BRANCH_SIDES, [0.5 * s * k for k in range(BRANCH_RINGS)], MAT_BARK)
        anchors[i] = (pts[-1], s)

    # Feuillage
    for n, (anchor, offset, radius, start, mat) in enumerate(FOLIAGE):
        origin, _ = anchors[anchor]
        s = smooth(start, min(1.0, start + 0.42), g)
        center = origin + Vector(offset) * s
        spin = FOLIAGE_SPIN[n] + 1.2 * (1 - s)
        verts = []
        for v, j in zip(ICO_VERTS, FOLIAGE_JITTER[n]):
            p = rot_z(v * j, spin)
            p.z *= 0.82
            verts.append(center + p * radius * s)
        b.shape(verts, ICO_FACES, mat)

    # Les deux premières feuilles de la pousse (cotylédons)
    coty = 0.085 * lerp(1.0, 1.7, smooth(0, 0.16, g)) * (1 - smooth(0.22, 0.42, g))
    for k in range(2):
        az = 0.9 + math.pi * k + 2.0 * g
        b.shape(leaf_verts(top, az, 0.45, coty), LEAF_FACES, MAT_SPROUT)

    # Petites feuilles de jeunesse le long de la tige
    for t_a, az0, size in STEM_LEAVES:
        s = smooth(0.06, 0.24, g) * (1 - smooth(0.34, 0.56, g))
        az = az0 + trunk_turn(g) * t_a
        origin = trunk_point(t_a, g) + Vector((math.cos(az), math.sin(az), 0)) * trunk_radius(t_a, g) * 0.6
        b.shape(leaf_verts(origin, az, 0.5, size * s), LEAF_FACES, MAT_SPROUT)

    # Lucioles
    for target, start in MOTES:
        s = smooth(start, 1.0, g)
        center = top.lerp(target, s ** 0.6)
        b.shape([center + v * 0.045 * s for v in OCTA_VERTS], OCTA_FACES, MAT_MOTE)

    return b


# ---------------------------------------------------------------- scène Blender

def make_material(name, color, roughness=0.9, emission=0.0):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    bsdf = mat.node_tree.nodes["Principled BSDF"]
    bsdf.inputs["Base Color"].default_value = hex_rgba(color)
    bsdf.inputs["Roughness"].default_value = roughness
    if emission:
        bsdf.inputs["Emission Color"].default_value = hex_rgba(color)
        bsdf.inputs["Emission Strength"].default_value = emission
    return mat


def make_bark_material():
    """Écorce : vert tendre quand la pousse est jeune, prune une fois adulte."""
    mat = make_material("Ecorce", "#6a4a63")
    nt = mat.node_tree
    bsdf = nt.nodes["Principled BSDF"]
    attr = nt.nodes.new("ShaderNodeAttribute")
    attr.attribute_type = "OBJECT"
    attr.attribute_name = "growth"
    rng = nt.nodes.new("ShaderNodeMapRange")
    rng.inputs["From Min"].default_value = 12
    rng.inputs["From Max"].default_value = 50
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = hex_rgba("#8fd46f")
    mix.inputs["B"].default_value = hex_rgba("#6a4a63")
    nt.links.new(attr.outputs["Fac"], rng.inputs["Value"])
    nt.links.new(rng.outputs["Result"], mix.inputs["Factor"])
    nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
    return mat


def add_growth_driver(owner, path, expression, tree, index=-1):
    fcurve = owner.driver_add(path, index) if index >= 0 else owner.driver_add(path)
    driver = fcurve.driver
    driver.type = "SCRIPTED"
    var = driver.variables.new()
    var.name = "g"
    var.type = "SINGLE_PROP"
    var.targets[0].id = tree
    var.targets[0].data_path = '["growth"]'
    driver.expression = expression


def make_tree():
    base = build(0.0)
    mesh = bpy.data.meshes.new("Arbre")
    mesh.from_pydata([tuple(v) for v in base.verts], [], base.faces)
    mesh.polygons.foreach_set("material_index", base.mats)
    mesh.update()

    tree = bpy.data.objects.new("Arbre", mesh)
    bpy.context.scene.collection.objects.link(tree)

    mesh.materials.append(make_bark_material())
    mesh.materials.append(make_material("Feuillage clair", "#b4efcf"))
    mesh.materials.append(make_material("Feuillage", "#45c9a5"))
    mesh.materials.append(make_material("Feuillage sombre", "#2b8a99"))
    mesh.materials.append(make_material("Jeune feuille", "#8fd46f"))
    mesh.materials.append(make_material("Luciole", "#ffe08a", emission=5.0))

    # La seule entrée du projet
    tree["growth"] = 0.0
    ui = tree.id_properties_ui("growth")
    ui.update(min=0.0, max=100.0, soft_min=0.0, soft_max=100.0, subtype="PERCENTAGE",
              description="Croissance de l'arbre, de 0 (jeune pousse) à 100 (arbre adulte)")

    # Un stade = une clé de forme
    tree.shape_key_add(name="Stade 0", from_mix=False)
    for i in range(1, STAGES + 1):
        key = tree.shape_key_add(name=f"Stade {i}", from_mix=False)
        coords = []
        for v in build(i / STAGES).verts:
            coords.extend(v)
        key.data.foreach_set("co", coords)
        add_growth_driver(key, "value", f"max(0, 1 - abs(g * {STAGES / 100} - {i}))", tree)

    # L'animation : la valeur passe de 0 à 100
    tree["growth"] = 0.0
    tree.keyframe_insert('["growth"]', frame=1)
    tree["growth"] = 100.0
    tree.keyframe_insert('["growth"]', frame=FRAME_GROWN)
    tree["growth"] = 0.0
    return tree


def make_island():
    rng = random.Random(3)
    sides = 11
    rings = [(0.0, 0.03, None), (2.0, 0.0, 0.10), (2.12, -0.16, 0.10), (1.35, -0.85, 0.22), (0.55, -1.55, 0.20)]
    verts = [(0, 0, 0.03)]
    for radius, z, jitter in rings[1:]:
        for k in range(sides):
            a = math.tau * k / sides
            r = radius * (1 + rng.uniform(-jitter, jitter))
            verts.append((r * math.cos(a), r * math.sin(a), z + rng.uniform(-jitter, jitter) * 0.4))
    verts.append((0.1, -0.05, -2.2))
    faces, mats = [], []
    for k in range(sides):
        faces.append((0, 1 + k, 1 + (k + 1) % sides))
        mats.append(0)
    for ring in range(3):
        a0, a1 = 1 + ring * sides, 1 + (ring + 1) * sides
        for k in range(sides):
            k2 = (k + 1) % sides
            faces.append((a0 + k, a1 + k, a1 + k2, a0 + k2))
            mats.append(0 if ring == 0 else 1)
    last, tip = 1 + 3 * sides, len(verts) - 1
    for k in range(sides):
        faces.append((last + k, tip, last + (k + 1) % sides))
        mats.append(1)

    mesh = bpy.data.meshes.new("Ile")
    mesh.from_pydata(verts, [], faces)
    mesh.polygons.foreach_set("material_index", mats)
    mesh.materials.append(make_material("Herbe", "#8fd08a"))
    mesh.materials.append(make_material("Roche", "#8d83a6"))
    mesh.update()
    island = bpy.data.objects.new("Ile", mesh)
    bpy.context.scene.collection.objects.link(island)
    return island


def make_world():
    world = bpy.data.worlds.new("Ciel")
    world.use_nodes = True
    nt = world.node_tree
    nt.nodes.clear()
    coord = nt.nodes.new("ShaderNodeTexCoord")
    sep = nt.nodes.new("ShaderNodeSeparateXYZ")
    ramp = nt.nodes.new("ShaderNodeValToRGB")
    ramp.color_ramp.elements[0].color = hex_rgba("#ffd9c7")
    ramp.color_ramp.elements[1].color = hex_rgba("#b9b4ee")
    path = nt.nodes.new("ShaderNodeLightPath")
    mix = nt.nodes.new("ShaderNodeMix")
    mix.data_type = "RGBA"
    mix.inputs["A"].default_value = hex_rgba("#d9d2f2")
    bg = nt.nodes.new("ShaderNodeBackground")
    out = nt.nodes.new("ShaderNodeOutputWorld")
    nt.links.new(coord.outputs["Window"], sep.inputs["Vector"])
    nt.links.new(sep.outputs["Y"], ramp.inputs["Fac"])
    nt.links.new(path.outputs["Is Camera Ray"], mix.inputs["Factor"])
    nt.links.new(ramp.outputs["Color"], mix.inputs["B"])
    nt.links.new(mix.outputs["Result"], bg.inputs["Color"])
    nt.links.new(bg.outputs["Background"], out.inputs["Surface"])
    bpy.context.scene.world = world


def make_lights():
    sun_data = bpy.data.lights.new("Soleil", "SUN")
    sun_data.energy = 2.8
    sun_data.color = (1.0, 0.93, 0.84)
    sun_data.angle = math.radians(12)
    sun = bpy.data.objects.new("Soleil", sun_data)
    sun.rotation_euler = (math.radians(52), 0, math.radians(-38))
    bpy.context.scene.collection.objects.link(sun)


def make_camera(tree):
    scene = bpy.context.scene
    aim = bpy.data.objects.new("Cible camera", None)
    aim.empty_display_size = 0.2
    scene.collection.objects.link(aim)

    cam_data = bpy.data.cameras.new("Camera")
    cam_data.lens = 50
    cam = bpy.data.objects.new("Camera", cam_data)
    scene.collection.objects.link(cam)
    scene.camera = cam
    track = cam.constraints.new("TRACK_TO")
    track.target = aim
    track.track_axis = "TRACK_NEGATIVE_Z"
    track.up_axis = "UP_Y"

    # La caméra recule à mesure que l'arbre grandit.
    e = "pow(g / 100, 0.85)"
    add_growth_driver(aim, "location", f"0.09 + 1.50 * {e}", tree, index=2)
    add_growth_driver(cam, "location", f"-(1.3 + 8.4 * {e})", tree, index=1)
    add_growth_driver(cam, "location", f"0.09 + 1.50 * {e} + 0.16 * (1.3 + 8.4 * {e})", tree, index=2)
    cam.location.x = 0.0


def setup_scene():
    scene = bpy.context.scene
    scene.frame_start = 1
    scene.frame_end = FRAME_END
    scene.render.fps = 24
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 1080
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 48
    scene.eevee.use_shadows = True
    for transform in ("Standard",):
        try:
            scene.view_settings.view_transform = transform
        except TypeError:
            pass
    scene.frame_set(1)

    # Ouvre le fichier sur la vue caméra, en rendu.
    for screen in bpy.data.screens:
        for area in screen.areas:
            if area.type == "VIEW_3D":
                space = area.spaces.active
                space.shading.type = "RENDERED"
                space.region_3d.view_perspective = "CAMERA"


def main():
    for obj in list(bpy.data.objects):
        bpy.data.objects.remove(obj, do_unlink=True)
    tree = make_tree()
    make_island()
    make_world()
    make_lights()
    make_camera(tree)
    setup_scene()
    bpy.ops.wm.save_as_mainfile(filepath=OUT_FILE)
    print(f"OK {OUT_FILE} : {len(tree.data.vertices)} sommets, {len(tree.data.polygons)} faces")


main()
