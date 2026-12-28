# Studio pictures of the finished model. Run from build.py.
sc = bpy.context.scene; sc.render.engine = 'BLENDER_EEVEE'; sc.view_settings.view_transform = 'Standard'; sc.render.film_transparent = False
MATS = {}
def mat(kind):
    if kind in MATS: return MATS[kind]
    m = bpy.data.materials.new(str(kind)); m.use_nodes = True; nt = m.node_tree; bs = nt.nodes['Principled BSDF']; at = nt.nodes.new('ShaderNodeVertexColor'); at.layer_name = 'c'; nt.links.new(at.outputs['Color'], bs.inputs['Base Color'])
    bs.inputs['Roughness'].default_value = [.48, .62, .7, .5, .45, .9, .06, .1, .85, .38, .42, .3][kind]; bs.inputs['Specular IOR Level'].default_value = [.4, .35, .3, .4, .4, .15, .8, .8, .15, .5, .5, .5][kind]
    if kind == SKIN: bs.inputs['Subsurface Weight'].default_value = .12; bs.inputs['Subsurface Radius'].default_value = (.012, .005, .003)
    if kind == HAIR:                                                 # the same cut-out strands the game draws
        def op(o, a, b_=0., c_=0.):
            q = nt.nodes.new('ShaderNodeMath'); q.operation = o
            for k_, v_ in enumerate((a, b_, c_)):
                if isinstance(v_, (int, float)): q.inputs[k_].default_value = v_
                else: nt.links.new(v_, q.inputs[k_])
            return q.outputs[0]
        am = nt.nodes.new('ShaderNodeVertexColor'); am.layer_name = 'm'; sp = nt.nodes.new('ShaderNodeSeparateColor'); nt.links.new(am.outputs['Color'], sp.inputs[0]); sd_, u_, v_ = sp.outputs
        def nz(f, g): q = nt.nodes.new('ShaderNodeTexNoise'); q.noise_dimensions = '1D'; q.inputs['Scale'].default_value = 1; q.inputs['Detail'].default_value = 0; nt.links.new(op('ADD', op('MULTIPLY', u_, f), op('MULTIPLY', sd_, g)), q.inputs['W']); return op('ADD', op('MULTIPLY', op('SUBTRACT', q.outputs[0], .5), 1.7), .5)
        fine = nz(34, 310); keep_ = op('ADD', op('MULTIPLY', nz(12, 970), .55), op('MULTIPLY', fine, .45)); cut_ = op('ADD', op('MULTIPLY', op('POWER', v_, 2.6), .95), op('MULTIPLY', op('POWER', op('ABSOLUTE', op('SUBTRACT', op('MULTIPLY', u_, 2.), 1.)), 4.), .55)); nt.links.new(op('GREATER_THAN', keep_, op('ADD', cut_, .02)), bs.inputs['Alpha'])
        mx = nt.nodes.new('ShaderNodeVectorMath'); mx.operation = 'SCALE'; nt.links.new(at.outputs['Color'], mx.inputs[0]); nt.links.new(op('ADD', op('MULTIPLY', fine, .8), .55), mx.inputs['Scale']); nt.links.new(mx.outputs[0], bs.inputs['Base Color'])
    m.use_backface_culling = False; MATS[kind] = m; return m
BYG = {}
for p in parts:
    me = bpy.data.meshes.new('p'); me.from_pydata([tuple(v) for v in p['P'] * S], [], p['F']); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); ca = me.color_attributes.new('c', 'FLOAT_COLOR', 'POINT'); c = np.ones((len(p['P']), 4)); c[:, :3] = p['C']
    if p['K'] in (VEST, PAINT): c[:, :3] *= A([1, .124, .058]) if p['K'] == PAINT else 0; c[:, :3] += A([1, .124, .058]) if p['K'] == VEST else 0
    ca.data.foreach_set('color', c.ravel()); cm = me.color_attributes.new('m', 'FLOAT_COLOR', 'POINT'); c[:, :3] = p['M']; cm.data.foreach_set('color', c.ravel()); me.normals_split_custom_set_from_vertices([tuple(q) for q in p['N']]) if p['K'] in (HAIR, SKIN) else None; ob = bpy.data.objects.new('p', me); me.materials.append(mat(p['K'])); sc.collection.objects.link(ob); BYG.setdefault(p['G'], []).append(ob)
def wear(fit):
    for g_, os_ in BYG.items():
        for ob in os_: ob.hide_render = g_ not in OUTFITS[fit]
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.30, .42, .52, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .55
for loc, e, sz in (((-1.6, -2.4, 3.0), 88, 1.4), ((2.4, -1.4, 1.8), 20, 2.0), ((.8, 2.4, 2.6), 70, 1.2)):
    l = bpy.data.lights.new('l', 'AREA'); l.energy = e; l.size = sz; lo = bpy.data.objects.new('l', l); lo.location = loc; lo.rotation_euler = (Vector((0, 0, 1.2)) - Vector(loc)).to_track_quat('-Z', 'Y').to_euler(); sc.collection.objects.link(lo)
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam); sc.camera = cam; cam.data.lens = 85
def shot(name, at, yaw, dist, rx, ry, up=0.):
    a = math.radians(yaw); cam.location = Vector(at) + Vector((math.sin(a) * dist, -math.cos(a) * dist, up)); cam.rotation_euler = (Vector(at) - cam.location).to_track_quat('-Z', 'Y').to_euler(); sc.render.resolution_x, sc.render.resolution_y = rx, ry; sc.render.filepath = os.path.join(OUT, ID + '-' + name + '.png'); bpy.ops.render.render(write_still=True)
hz_ = (0, -.03 * S, (lm['eye'][2] - .005) * S)
wear('classic'); shot('face', hz_, 0, 1.25, 900, 1080); shot('three', hz_, 38, 1.25, 600, 720); shot('side', hz_, 90, 1.25, 600, 720); shot('back', hz_, 160, 1.35, 600, 720)
for fit in (OUTFITS if os.environ.get('FITS', '1') == '1' else []): wear(fit); shot('fit-' + fit, (0, 0, .92), 24, 5.0, 600, 960); shot('back-' + fit, (0, 0, .92), 205, 5.0, 600, 960)
