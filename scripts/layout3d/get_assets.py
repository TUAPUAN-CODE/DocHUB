"""Downloads what the scene uses, into assets/ (not in git, ~400 MB): Poly Haven pictures and props (CC0) and the MakeHuman body (CC0, from the PyPI package anny)."""
import json,os,urllib.request,zipfile,glob,subprocess,sys
from concurrent.futures import ThreadPoolExecutor
os.chdir(os.path.dirname(os.path.abspath(__file__))); A='assets/ph'
TEX='asphalt_04 blue_metal_plate brushed_concrete brushed_concrete_2 clean_asphalt fabric_pattern_05 oak_veneer_01 plywood raw_plank_wall'.split()
MOD='''Barrel_02 WetFloorSign_01 adjustable_wrench all_purpose_cleaner binder_notebook bleach_bottle cardboard_box_01 clipboard drain_cleaner dustpan garden_gloves_01
garden_hose_wall_mounted_01 hand_truck lubricant_spray metal_stool_01 metal_stool_02 metal_tool_chest metal_toolbox multi_cleaner_5_litre multi_cleaner_bottle office_notepads
pipe_wrench plastic_bottle_gallon plastic_broom plastic_container plastic_crate_01 plastic_crate_02 plastic_crate_03 plastic_jerrycan plastic_monobloc_chair_01 plastic_thermos
rubber_boots security_camera_01 stationery_supplies tool_cart trashbag wall_clock wooden_ladder'''.split()
def get(u,o):
    if os.path.exists(o): return
    os.makedirs(os.path.dirname(o),exist_ok=True); q=urllib.request.Request(u,headers={'User-Agent':'blender-scene-build'})
    with urllib.request.urlopen(q,timeout=90) as r: d=r.read()
    with open(o+'.part','wb') as f: f.write(d)
    os.replace(o+'.part',o)
def info(n): get(f'https://api.polyhaven.com/files/{n}',f'{A}/j/{n}.json'); return json.load(open(f'{A}/j/{n}.json'))
def tex(n):
    j=info(n)
    for k,s in(('Diffuse','d'),('Rough','r'),('Displacement','h')):
        if k in j: get(j[k]['2k']['jpg']['url'],f'{A}/t/{n}_{s}.jpg')
def mod(n):
    j=info(n)['gltf']['1k']['gltf']; get(j['url'],f'{A}/m/{n}/{n}.gltf')
    for p,v in j['include'].items(): get(v['url'],f'{A}/m/{n}/{p}')
def hdr(n): get(info(n)['hdri']['2k']['hdr']['url'],f'{A}/h/{n}.hdr')
with ThreadPoolExecutor(6) as e: [f.result() for f in [e.submit(tex,n) for n in TEX]+[e.submit(mod,n) for n in MOD]+[e.submit(hdr,'studio_small_09')]]
if not os.path.exists('assets/people/anny'):
    subprocess.run([sys.executable,'-m','pip','download','anny==0.6.2','--no-deps','-d','assets'],check=True); zipfile.ZipFile(glob.glob('assets/anny-*.whl')[0]).extractall('assets/people')
print('assets ready')
