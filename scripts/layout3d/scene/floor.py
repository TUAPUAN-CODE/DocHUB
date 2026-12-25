# top-down picture of every floor: only flat things are seen, everything else still throws its shadow
V=Vector; X0,X1,Y0,Y1=-24.,217.,-50.,117.; n=0
bpy.context.view_layer.update()
for o in list(sc.objects):
    if o.type!='MESH': continue
    d=o.data.name
    if o.name[:2]=='hh' or d[:3] in('hum','fog'): bpy.data.objects.remove(o); continue
    zz=[(o.matrix_world@V(b)).z for b in o.bound_box]
    if max(zz)>.03: o.visible_camera=False
    else: n+=1; print('LINE flat',d) if d[0]!='q' else 0
cam=bpy.data.cameras.new('c'); co=bpy.data.objects.new('c',cam); sc.collection.objects.link(co); sc.camera=co; cam.type='ORTHO'; cam.ortho_scale=X1-X0; cam.clip_end=500; co.location=((X0+X1)/2,(Y0+Y1)/2,120)
W=int(A.get('fw',6144)); r=sc.render; r.resolution_x=W; r.resolution_y=round(W*(Y1-Y0)/(X1-X0)); r.resolution_percentage=100; r.use_persistent_data=True; r.engine='CYCLES'
cy=sc.cycles; cy.device='CPU'; cy.samples=int(A.get('fs',48)); cy.use_adaptive_sampling=True; cy.adaptive_threshold=.04; cy.use_denoising=True; cy.denoiser='OPENIMAGEDENOISE'; cy.max_bounces=5; cy.diffuse_bounces=3; cy.glossy_bounces=2; cy.transparent_max_bounces=24; cy.sample_clamp_indirect=6; cy.caustics_reflective=cy.caustics_refractive=False; cy.use_auto_tile=False
sc.view_settings.view_transform='Khronos PBR Neutral'; sc.view_settings.exposure=-.3; r.image_settings.file_format='PNG'; r.image_settings.color_depth='8'; r.use_border=True; r.use_crop_to_border=True
K=int(A.get('fk',4))
for i in range(int(A.get('fi',0)),K):
    r.border_min_x,r.border_max_x,r.border_min_y,r.border_max_y=max(0,i/K-.004),min(1,(i+1)/K+.004),0,1; r.filepath=f'{ROOT}/w/fl{i}.png'; bpy.ops.render.render(write_still=True); print('LINE done',i,flush=True)
