#!/bin/bash
# Rebuilds server/assets/layout3d from the scripts of this folder. See docs/layout.md → "สร้างโมเดลใหม่".
#   ./build.sh setup    once: python packages (bpy 5.x = Blender as a module, numpy, pillow) + assets
#   ./build.sh scene    after a change in scene/*.py or signs.py : walls, rooms, machines, people  (~2 min, 5 GB of memory)
#   ./build.sh floor    the floor picture (~25 min on 4 cores, 10 GB)  needed when something on or near the floor changed
#   ./build.sh light    the light on walls and machines (~10 min)
#   ./build.sh pack     writes the files for the web (~1 min)
#   ./build.sh all      scene + floor + light + pack
# Run one heavy step at a time.
set -eo pipefail; cd "$(dirname "$0")"; PY=env/bin/python; run(){ $PY -W ignore run.py "$@" 2>&1 | grep -vE 'CUEW|^Fra:|Sample [0-9]' ; }
setup(){ python3 -m venv env; env/bin/pip install -q bpy numpy pillow; $PY get_assets.py; }
scene(){ run signs.py; [ -f w/people.pkl ] || run people.py; [ -f w/vat.pkl ] || run vat.py; run scene/main.py w=100; run pack1.py; }
floor(){ run scene/main.py w=100 fw=6144 fs=20; }
light(){ run bake.py 40; }
pack(){ run pack2.py; cp w/out/layout.bin.gz w/out/signs.webp w/out/steam.webp w/out/floor.webp w/out/floor-m.webp ../../server/assets/layout3d/; echo "copied. Raise FILES_VERSION in client/src/components/dashboard/layout3d/LayoutBody.tsx, then build the client."; }
case "$1" in setup|scene|floor|light|pack) "$1";; all) scene; floor; light; pack;; *) sed -n 2,11p "$0";; esac
