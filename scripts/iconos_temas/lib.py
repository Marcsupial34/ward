"""Utilidades para modelar los iconos de los temas con Blender (bpy). x derecha, z arriba, la cámara mira hacia +y."""
import bpy, math, mathutils
from math import pi, sin, cos, radians as rad
V = mathutils.Vector
M = mathutils.Matrix

def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()

MATS = {}
def lin(h):
    h = h.lstrip('#'); c = [int(h[i:i+2], 16) / 255 for i in (0, 2, 4)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c) + (1,)

def mat(color, rough=.32, metal=0, coat=.35, emit=0, glass=0):
    k = (color, rough, metal, coat, emit, glass)
    if k in MATS: return MATS[k]
    m = bpy.data.materials.new('m'); m.use_nodes = True
    b = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = lin(color)
    b.inputs['Roughness'].default_value = rough
    b.inputs['Metallic'].default_value = metal
    b.inputs['Coat Weight'].default_value = coat
    b.inputs['Coat Roughness'].default_value = .12
    if emit:
        b.inputs['Emission Color'].default_value = lin(color); b.inputs['Emission Strength'].default_value = emit
    if glass: b.inputs['Alpha'].default_value = glass
    MATS[k] = m
    return m

GOLD = dict(color='#ffb52e', rough=.22, metal=.75, coat=.3)
SILVER = dict(color='#cfd6e2', rough=.22, metal=.8, coat=.3)
def _m(c): return mat(**c) if isinstance(c, dict) else mat(c) if isinstance(c, str) else c

def _fin(ob, c, loc, rot, smooth=True):
    ob.data.materials.clear(); ob.data.materials.append(_m(c))
    ob.location = loc; ob.rotation_euler = [rad(a) for a in rot]
    if ob.type == 'MESH':
        for p in ob.data.polygons: p.use_smooth = smooth
    return ob

def mesh(verts, faces, c, loc=(0,0,0), rot=(0,0,0), smooth=True):
    me = bpy.data.meshes.new('x'); me.from_pydata([tuple(v) for v in verts], [], faces); me.update()
    ob = bpy.data.objects.new('x', me); bpy.context.collection.objects.link(ob)
    return _fin(ob, c, loc, rot, smooth)

def bevel(ob, r, seg=5):
    if r:
        m = ob.modifiers.new('b', 'BEVEL'); m.width = r; m.segments = seg; m.limit_method = 'ANGLE'; m.angle_limit = rad(40); m.harden_normals = True
    return ob

def box(size, c, loc=(0,0,0), rot=(0,0,0), r=.06, taper=1):
    x, y, z = [s / 2 for s in size]; t = taper
    vs = [(-x*t,-y*t,-z),(x*t,-y*t,-z),(x*t,y*t,-z),(-x*t,y*t,-z),(-x,-y,z),(x,-y,z),(x,y,z),(-x,y,z)]
    f = [(3,2,1,0),(4,5,6,7),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
    return bevel(mesh(vs, f, c, loc, rot), min(r, min(size) * .49))

def sph(r, c, loc=(0,0,0), rot=(0,0,0)):
    bpy.ops.mesh.primitive_uv_sphere_add(segments=64, ring_count=32, radius=1)
    ob = bpy.context.object; ob.scale = (r,)*3 if not isinstance(r, (tuple, list)) else r
    return _fin(ob, c, loc, rot)

def lathe(profile, c, loc=(0,0,0), rot=(0,0,0), n=64, a0=0, a1=360):
    """profile: [(radio, z)] de abajo arriba"""
    full = a1 - a0 == 360; k = n if full else n + 1
    vs = [(p[0]*cos(rad(a0+(a1-a0)*i/n)), p[0]*sin(rad(a0+(a1-a0)*i/n)), p[1]) for i in range(k) for p in profile]
    L = len(profile); fs = []
    for i in range(n):
        j = (i + 1) % k
        for q in range(L - 1): fs.append((i*L+q, j*L+q, j*L+q+1, i*L+q+1))
    ob = mesh(vs, fs, c, loc, rot)
    w = ob.modifiers.new('w', 'WELD'); w.merge_threshold = 1e-4
    return ob

def cyl(r, h, c, loc=(0,0,0), rot=(0,0,0), b=.04, r2=None):
    r2 = r if r2 is None else r2; b = min(b, h * .49, max(r, r2) * .9)
    p = [(0, -h/2)]
    def arc(R, z, s):
        q = [(max(0, R - b + b*sin(t)), z + s*(-b + b*cos(t))) for t in [i*pi/12 for i in range(7)]]
        return q
    p += [(a, d) for a, d in arc(r, -h/2, -1)] + [(a, d) for a, d in reversed(arc(r2, h/2, 1))] + [(0, h/2)]
    return lathe(p, c, loc, rot)

def torus(R, r, c, loc=(0,0,0), rot=(0,0,0)):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=72, minor_segments=20)
    return _fin(bpy.context.object, c, loc, rot)

def smooth_pts(pts, n=8, closed=False):
    P = [V(p) for p in pts]; out = []; L = len(P)
    for i in range(L if closed else L - 1):
        g = (lambda k: P[k % L]) if closed else (lambda k: P[max(0, min(L-1, k))])
        a, b, c, d = g(i-1), g(i), g(i+1), g(i+2)
        for s in range(n):
            t = s / n
            out.append(.5*((2*b) + (c-a)*t + (2*a-5*b+4*c-d)*t*t + (3*b-a-3*c+d)*t**3))
    if not closed: out.append(P[-1])
    return out

def tube(pts, r, c, loc=(0,0,0), rot=(0,0,0), sm=True, closed=False, taper=None):
    p = smooth_pts([V(q) for q in pts], 10, closed) if sm else [V(q) for q in pts]
    cu = bpy.data.curves.new('t', 'CURVE'); cu.dimensions = '3D'; cu.bevel_depth = r; cu.bevel_resolution = 8; cu.use_fill_caps = True
    s = cu.splines.new('POLY'); s.points.add(len(p) - 1); s.use_cyclic_u = closed; s.use_smooth = True
    for i, q in enumerate(p):
        s.points[i].co = (*q, 1)
        s.points[i].radius = taper(i / (len(p) - 1)) if taper else 1
    ob = bpy.data.objects.new('t', cu); bpy.context.collection.objects.link(ob)
    _fin(ob, c, loc, rot)
    if not closed and not taper:
        for q in (p[0], p[-1]):
            e = sph(r, c); e.parent = ob; e.location = q
    return ob

def shape(pts, depth, c, loc=(0,0,0), rot=(0,0,0), b=.05, sm=0, holes=()):
    """Silueta (x, z) extruida en y con canto redondeado"""
    cu = bpy.data.curves.new('s', 'CURVE'); cu.dimensions = '2D'; cu.fill_mode = 'BOTH'
    cu.extrude = max(0, depth/2 - b); cu.bevel_depth = b; cu.bevel_resolution = 6; cu.offset = -b
    for ring in [pts, *holes]:
        q = [V((*p, 0)) for p in ring]
        if sm: q = smooth_pts(q, sm, True)
        s = cu.splines.new('POLY'); s.points.add(len(q) - 1); s.use_cyclic_u = True
        for i, p in enumerate(q): s.points[i].co = (p.x, p.y, 0, 1)
    ob = bpy.data.objects.new('s', cu); bpy.context.collection.objects.link(ob)
    bpy.context.view_layer.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
    bpy.data.objects.remove(ob)
    me.transform(M.Rotation(pi/2, 4, 'X'))
    o = bpy.data.objects.new('s', me); bpy.context.collection.objects.link(o)
    _fin(o, c, loc, rot)
    w = o.modifiers.new('w', 'WELD'); w.merge_threshold = 1e-4
    m = o.modifiers.new('n', 'WEIGHTED_NORMAL'); m.keep_sharp = False; m.weight = 90
    return o

def puff(ob, voxel=.025, it=12):
    """Redondea una pieza como si estuviera hinchada"""
    m = ob.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = voxel; m.use_smooth_shade = True
    s = ob.modifiers.new('s', 'SMOOTH'); s.factor = .5; s.iterations = it
    return ob

def text(t, size, depth, c, loc=(0,0,0), rot=(0,0,0), b=.015, font=None):
    cu = bpy.data.curves.new('f', 'FONT'); cu.body = t; cu.size = size; cu.extrude = depth/2; cu.bevel_depth = b; cu.bevel_resolution = 4
    cu.align_x = 'CENTER'; cu.align_y = 'CENTER'
    if font: cu.font = bpy.data.fonts.load(font)
    ob = bpy.data.objects.new('f', cu); bpy.context.collection.objects.link(ob)
    return _fin(ob, c, loc, (90 + rot[0], rot[1], rot[2]))

class group:
    """with group(loc, rot, escala): todo lo creado dentro se mueve junto"""
    def __init__(s, loc=(0,0,0), rot=(0,0,0), sc=1): s.a = (loc, rot, sc)
    def __enter__(s): s.before = set(bpy.data.objects); return s
    def __exit__(s, *_):
        e = bpy.data.objects.new('g', None); bpy.context.collection.objects.link(e)
        for o in set(bpy.data.objects) - s.before - {e}:
            if o.parent is None: o.parent = e
        e.location = s.a[0]; e.rotation_euler = [rad(x) for x in s.a[1]]
        e.scale = (s.a[2],)*3 if not isinstance(s.a[2], tuple) else s.a[2]

HEART = [(0,-.95),(-.42,-.6),(-.82,-.15),(-.98,.28),(-.86,.66),(-.5,.82),(-.18,.7),(0,.42),(.18,.7),(.5,.82),(.86,.66),(.98,.28),(.82,-.15),(.42,-.6)]
def heart(s, c, loc=(0,0,0), rot=(0,0,0), depth=.7):
    with group(loc, rot, s): puff(shape(HEART, depth, c, b=.22, sm=6), .03, 10)
def star_pts(R=1, r=.5, n=5): return [((R if i%2==0 else r)*sin(i*pi/n), (R if i%2==0 else r)*cos(i*pi/n)) for i in range(2*n)]
def star(s, c, loc=(0,0,0), rot=(0,0,0), depth=.5, r=.52, it=6):
    with group(loc, rot, s): puff(shape(star_pts(1, r), depth, c, b=.12), .03, it)
def bolt(s, c, loc=(0,0,0), rot=(0,0,0), depth=.2):
    with group(loc, rot, s): shape([(.25,1),(-.55,-.12),(-.05,-.12),(-.25,-1),(.55,.2),(.06,.2)], depth/s, c, b=.05)
def rrect(w, h, r, n=8):
    o = []
    for cx, cz, a in ((w/2-r,h/2-r,0),(-w/2+r,h/2-r,90),(-w/2+r,-h/2+r,180),(w/2-r,-h/2+r,270)):
        o += [(cx+r*cos(rad(a+90*i/n)), cz+r*sin(rad(a+90*i/n))) for i in range(n+1)]
    return o
def slab(w, h, d, c, loc=(0,0,0), rot=(0,0,0), r=.12, b=.04): return shape(rrect(w, h, r), d, c, loc, rot, b)

def light(loc, size, power, color):
    l = bpy.data.lights.new('l', 'AREA'); l.size = size; l.energy = power; l.color = lin(color)[:3]
    o = bpy.data.objects.new('l', l); bpy.context.collection.objects.link(o); o.location = loc
    o.rotation_euler = (V((0,0,0)) - V(loc)).to_track_quat('-Z', 'Y').to_euler()

def render(path, px=288, samples=48, yaw=-18, pitch=14, pad=1.06):
    sc = bpy.context.scene; bpy.context.view_layer.update()
    dg = bpy.context.evaluated_depsgraph_get()
    d = V((sin(rad(yaw))*cos(rad(pitch)), -cos(rad(yaw))*cos(rad(pitch)), sin(rad(pitch))))
    R = d.to_track_quat('Z', 'Y').to_matrix(); right, up = R.col[0], R.col[1]
    us, vs = [], []
    for o in sc.objects:
        if o.type not in ('MESH', 'CURVE', 'FONT'): continue
        ev = o.evaluated_get(dg); me = ev.to_mesh()
        for v in me.vertices:
            w = ev.matrix_world @ v.co; us.append(w.dot(right)); vs.append(w.dot(up))
        ev.to_mesh_clear()
    s = max(max(us)-min(us), max(vs)-min(vs)) * pad; c = right*(max(us)+min(us))/2 + up*(max(vs)+min(vs))/2
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = s
    co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); co.location = c + d*12
    co.rotation_euler = R.to_euler(); sc.camera = co
    k = s / 2.4
    for loc, size, p, col in (((-4,-5,6),4,620,'#fff4e2'), ((5,-4,1.5),5,170,'#dfe8ff'), ((3.5,5,4.5),3,620,'#ffffff'), ((-5,3,-1),3,130,'#b9a4ff'), ((0,-6,-3),5,70,'#ffffff')):
        light(c + V(loc)*k, size*k, p*k*k, col)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND'); bg.inputs[0].default_value = (.8,.85,1,1); bg.inputs[1].default_value = .38
    sc.render.engine = 'CYCLES'; sc.cycles.samples = samples; sc.cycles.use_denoising = True; sc.cycles.device = 'CPU'
    sc.cycles.max_bounces = 5; sc.cycles.transparent_max_bounces = 8
    sc.render.film_transparent = True; sc.render.resolution_x = sc.render.resolution_y = px
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    sc.render.filepath = path; bpy.ops.render.render(write_still=True)
