# Studio pictures of the finished model. Run from build.py.
sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'; sc.view_settings.view_transform = 'Standard'; sc.render.film_transparent = False
MATS = {}
def mat(kind):
    if kind in MATS: return MATS[kind]
    m = bpy.data.materials.new(str(kind)); m.use_nodes = True; nt = m.node_tree; bs = nt.nodes['Principled BSDF']; at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'c'; nt.links.new(at.outputs['Color'], bs.inputs['Base Color'])
    bs.inputs['Roughness'].default_value = [.48, .62, .7, .5, .45, .9, .06, .1][kind]; bs.inputs['Specular IOR Level'].default_value = [.4, .35, .3, .4, .4, .15, .8, .8][kind]
    if kind == SKIN: bs.inputs['Subsurface Weight'].default_value = .12; bs.inputs['Subsurface Radius'].default_value = (.012, .005, .003)
    m.use_backface_culling = False; MATS[kind] = m; return m
for p in parts:
    me = bpy.data.meshes.new('p'); me.from_pydata([tuple(v) for v in p['P'] * S], [], p['F']); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); ca = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); c = np.ones((len(p['P']), 4)); c[:, :3] = p['C']
    if p['K'] == VEST: c[:, :3] = (1, .124, .058)
    ca.data.foreach_set('color', c.ravel()); ob = bpy.data.objects.new('p', me); me.materials.append(mat(p['K'])); sc.collection.objects.link(ob)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.30, .42, .52, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
for loc, e, sz in (((-1.6, -2.4, 3.0), 88, 1.4), ((2.4, -1.4, 1.8), 20, 2.0), ((.8, 2.4, 2.6), 70, 1.2)):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = sz; lo = bpy.data.objects.new('l', l); lo.location = loc; lo.rotation_euler = (Vector((0, 0, 1.2)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(lo)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 85
def shot(name, at, yaw, dist, rx, ry, up=0.):
    a = math.radians(yaw); cam.location = Vector(at) + Vector((math.sin(a) * dist, -math.cos(a) * dist, up)); cam.rotation_euler = (Vector(at) - cam.location).to_track_quat('-Z', 'Y').to_euler(); sc.render.resolution_x, sc.render.resolution_y = rx, ry; sc.render.filepath = os.path.join(OUT, ID + '-' + name + '.png'); bpy.ops.render.render(write_still=True)
hz_ = (0, -.03 * S, (lm['eye'][2] - .005) * S)
shot('face', hz_, 0, 1.25, 600, 720); shot('three', hz_, 38, 1.25, 600, 720); shot('side', hz_, 90, 1.25, 600, 720); shot('back', hz_, 160, 1.35, 600, 720); shot('body', (0, 0, .92), 24, 5.0, 600, 960)
