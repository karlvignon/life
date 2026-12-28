"""Rend l'arbre à une ou plusieurs valeurs de croissance.

    Blender -b arbre.blend --python render_stills.py -- <dossier> <taille> <valeur> [<valeur> ...]

Exemple : ... -- ./apercu 540 0 25 50 75 100
"""

import os
import sys

import bpy

args = sys.argv[sys.argv.index("--") + 1:]
out_dir, size, values = args[0], int(args[1]), [float(v) for v in args[2:]]

scene = bpy.context.scene
tree = bpy.data.objects["Arbre"]
tree.animation_data_clear()  # on pilote la valeur à la main (rien n'est enregistré)
scene.render.resolution_x = size
scene.render.resolution_y = size
scene.render.image_settings.file_format = "PNG"

for value in values:
    tree["growth"] = value
    tree.update_tag()
    scene.frame_set(scene.frame_current)
    scene.render.filepath = os.path.join(out_dir, f"arbre_{int(value):03d}.png")
    bpy.ops.render.render(write_still=True)
    print("RENDU", scene.render.filepath)
