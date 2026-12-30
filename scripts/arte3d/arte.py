"""Arte 3D de Aword: logo, portadas de los juegos, bomba por capas, máscara, trofeo e icono.

Uso (Python 3.13):
  pip install bpy shapely pillow numpy
  FUENTE=/ruta/Archivo-Black.ttf python arte.py              # todo
  FUENTE=/ruta/Archivo-Black.ttf python arte.py bomba,trofeo # solo esas piezas
  BORRADOR=1 ...                                             # rápido, para probar formas
Escribe img/arte/*.webp. La mecha guarda además la posición de su punta en img/arte/mecha.json.
"""
import json, os, random, sys, tempfile
AQUI = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(AQUI, '..', 'iconos_temas'))
from lib import *
import lib
import numpy as np
from PIL import Image

FONT = os.environ.get('FUENTE')
OUT = os.environ.get('SALIDA') or os.path.join(AQUI, '..', '..', 'img', 'arte')
DRAFT = bool(os.environ.get('BORRADOR'))
MARFIL = dict(color='#f4e8cf', rough=.34, coat=.55)
TINTA = dict(color='#141c3d', rough=.4, coat=.2)
ORO = dict(color='#ffc03a', rough=.24, metal=.72, coat=.4)
LACRE = dict(color='#e23a24', rough=.28, coat=.6)

def shoot(name, px, center=(0, 0, 0), scale=2.4, yaw=0, pitch=6, size=None, warm=1.0, q=88, mundo=.4):
    """Encuadre fijo (para que las capas casen). Devuelve la función que proyecta un punto a 0..1."""
    sc = bpy.context.scene
    d = V((sin(rad(yaw))*cos(rad(pitch)), -cos(rad(yaw))*cos(rad(pitch)), sin(rad(pitch))))
    R = d.to_track_quat('Z', 'Y').to_matrix(); c = V(center)
    cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; cam.ortho_scale = scale
    co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co)
    co.location = c + d*14; co.rotation_euler = R.to_euler(); sc.camera = co
    k = scale / 2.4
    # luz de estudio: caja grande cálida, contra fría muy marcada y relleno
    for loc, s, p, col in (((-3.6,-4.6,5.6),3.2,560*warm,'#fff1d8'), ((4.6,-3,1.2),1.6,90,'#cfe0ff'),
                           ((4.2,4.2,3.6),2.6,900,'#a9c4ff'), ((-4.6,3.4,1),2.4,520,'#ffd9a0'), ((0,-6,-3),5,60,'#ffffff')):
        light(c + V(loc)*k, s*k, p*k*k, col)
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True
    bg = next(n for n in w.node_tree.nodes if n.type == 'BACKGROUND')
    bg.inputs[0].default_value = (.8, .82, 1, 1); bg.inputs[1].default_value = mundo
    sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 12 if DRAFT else 44
    sc.cycles.use_denoising = True; sc.cycles.max_bounces = 6
    sc.render.film_transparent = True
    r = px // 3 if DRAFT else px
    sc.render.resolution_x = sc.render.resolution_y = r
    sc.view_settings.view_transform = 'Standard'; sc.view_settings.look = 'None'
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    with tempfile.TemporaryDirectory() as tmp:
        sc.render.filepath = os.path.join(tmp, 'x.png'); bpy.ops.render.render(write_still=True)
        im = Image.open(sc.render.filepath).convert('RGBA')
        if size and not DRAFT: im = im.resize((size, size), Image.LANCZOS)
        os.makedirs(OUT, exist_ok=True)
        im.save(os.path.join(OUT, name + '.webp'), quality=q, method=6)
    print('OK', name, flush=True)
    right, up = R.col[0], R.col[1]
    return lambda p: (.5 + (V(p) - c).dot(right)/scale, .5 - (V(p) - c).dot(up)/scale)

# ---------- fichas de letras ----------
def ficha(l, c=MARFIL, ink=TINTA, size=1.12, dz=0):
    box((1, .44, 1), c, r=.13)
    text(l, size, .05, ink, (0, -.225, dz), b=.008, font=FONT)

LOGO = [('a', 7, -9, .12), ('w', -5, 6, .1), ('o', 4, -5, .12), ('r', -7, 8, .1), ('d', 5, -7, -.0)]
def logo():
    for i, (l, roll, yaw, dz) in enumerate(LOGO):
        reset()
        with group((0, 0, 0), (0, 0, yaw)): ficha(l, dz=dz, size=1 if l == 'w' else 1.12)
        shoot(f'logo-{l}', 480, scale=1.36, yaw=-8, pitch=13, size=300)
    reset(); box((.42, .42, .42), ORO, r=.07, rot=(0, 0, 24))
    shoot('logo-punto', 480, scale=1.36, yaw=-8, pitch=13, size=300)

def icono():
    reset()
    with group((0, 0, 0), (0, -7, -13)): ficha('a', dz=.12, size=1.2)
    shoot('icono', 1024, scale=1.62, yaw=-6, pitch=12, q=95)

# ---------- bomba ----------
TILT = 24
def cuerpo(body):
    sph(1, body)
    with group((0, 0, 0), (0, TILT, 0)):
        lathe([(0,.9),(.36,.9),(.4,.94),(.4,1.0),(.36,1.05),(.3,1.06),(.3,1.2),(.27,1.24),(.16,1.24),(.13,1.18),(0,1.18)], ORO)
        for a in range(0, 360, 30): sph(.028, ORO, (.4*cos(rad(a)), .4*sin(rad(a)), .97))
    # placa de esmalte donde va la sílaba
    lathe([(0,1.06),(.3,1.035),(.55,.95),(.64,.88),(.64,.6),(0,.6)], mat('#f8eed8', .3, 0, .7), rot=(90, 0, 0))
    torus(.655, .052, ORO, (0, -.83, 0), (90, 0, 0))
    for a in range(0, 360, 45): sph(.022, '#8c5a10', (.655*cos(rad(a)), -.882, .655*sin(rad(a))))

def caliente():
    m = bpy.data.materials.new('hot'); m.use_nodes = True; n = m.node_tree.nodes; L = m.node_tree.links
    b = next(x for x in n if x.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = lin('#3a0805'); b.inputs['Roughness'].default_value = .3; b.inputs['Coat Weight'].default_value = .5
    lw = n.new('ShaderNodeLayerWeight'); lw.inputs[0].default_value = .5
    ramp = n.new('ShaderNodeValToRGB'); e = ramp.color_ramp.elements
    e[0].position = .15; e[0].color = lin('#1a0203'); e[1].position = 1; e[1].color = lin('#ff9a2e')
    x = ramp.color_ramp.elements.new(.72); x.color = lin('#d81c08')
    L.new(lw.outputs['Facing'], ramp.inputs[0]); L.new(ramp.outputs[0], b.inputs['Emission Color']); b.inputs['Emission Strength'].default_value = .85
    return m

BC, BS = (.12, 0, .32), 3.2
def bomba():
    reset(); cuerpo(mat('#0b0d18', .3, 0, .45)); shoot('bomba', 960, BC, BS, size=720, mundo=.1)
    reset(); cuerpo(caliente()); shoot('bomba-roja', 960, BC, BS, size=720, mundo=.1)

def mecha(n=14):
    a = rad(TILT); base = V((sin(a)*1.12, 0, cos(a)*1.12))
    ctrl = [base, base + V((.13,0,.24)), base + V((.38,-.05,.42)), base + V((.68,-.05,.36)), base + V((.86,0,.1)), base + V((1.02,.0,-.02)), base + V((1.16,0,.08))]
    P = smooth_pts(ctrl, 16); reset()
    for s in range(3):
        H = []
        for i, p in enumerate(P):
            t = (P[min(i+1, len(P)-1)] - P[max(i-1, 0)]).normalized(); u = V((0, 1, 0)); v = t.cross(u)
            w = i*.6 + s*2*pi/3; H.append(p + (u*cos(w) + v*sin(w))*.036)
        tube(H, .038, dict(color='#d9b27c', rough=.8, coat=0), sm=False)
    f = shoot('mecha-entera', 960, BC, BS, size=480, q=95)
    # la mecha se renderiza una vez; cada fotograma la recorta un poco más abajo y tuesta el borde
    src = os.path.join(OUT, 'mecha-entera.webp'); S = 480
    im = np.asarray(Image.open(src).convert('RGBA').resize((S, S))).astype(np.float32)
    path = np.array([f(q) for q in P]) * S
    yy, xx = np.mgrid[0:S, 0:S]; near = np.zeros((S, S)); best = np.full((S, S), 1e9)
    for i, (x, y) in enumerate(path):
        d = (xx - x)**2 + (yy - y)**2; m = d < best; best[m] = d[m]; near[m] = i
    strip = Image.new('RGBA', (S*n, S)); tips = []
    for k in range(n):
        end = (len(P) - 1) * (1 - .84*k/(n-1)); o = im.copy()
        o[..., 3] *= np.clip(end - near + .5, 0, 1)
        o[..., :3] *= np.clip((end - near)/7, .12, 1)[..., None]
        strip.paste(Image.fromarray(o.astype(np.uint8)), (S*k, 0)); q = path[int(end)]/S; tips.append([round(float(q[0]), 4), round(float(q[1]), 4)])
    strip.save(os.path.join(OUT, 'mecha.webp'), quality=84, method=6); os.remove(src)
    json.dump(tips, open(os.path.join(OUT, 'mecha.json'), 'w'))

# ---------- máscara ----------
def careta(c, trim):
    sil = [(0,1.12),(.5,1.06),(.86,.78),(.95,.3),(.84,-.25),(.55,-.78),(.2,-1.1),(0,-1.16),(-.2,-1.1),(-.55,-.78),(-.84,-.25),(-.95,.3),(-.86,.78),(-.5,1.06)]
    eye = [(.17,.13),(.34,.32),(.6,.44),(.74,.4),(.68,.2),(.46,.06),(.28,.05)]
    grin = [(-.5,-.3),(-.3,-.5),(0,-.58),(.3,-.5),(.5,-.3),(.56,-.18),(.5,-.2),(.28,-.36),(0,-.42),(-.28,-.36),(-.5,-.2),(-.56,-.18)]
    def bend(x, z):
        nose = .3*math.exp(-(x/.13)**2)*math.exp(-((z+.02)/.27)**2) + .1*math.exp(-(x/.16)**2 - ((z+.12)/.12)**2)
        brow = .1*math.exp(-((z-.5-.18*abs(x))/.12)**2)*math.exp(-((abs(x)-.42)/.32)**2)
        cheek = .09*math.exp(-((abs(x)-.55)/.2)**2 - ((z+.12)/.2)**2)
        return .62*x*x + .2*z*z - nose - brow - cheek
    def pieza(ob, vox, dy=0):
        m = ob.modifiers.new('r', 'REMESH'); m.mode = 'VOXEL'; m.voxel_size = vox
        s = ob.modifiers.new('s', 'SMOOTH'); s.factor = .5; s.iterations = 5
        bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(ob.evaluated_get(bpy.context.evaluated_depsgraph_get()))
        for v in me.vertices: v.co.y += bend(v.co.x, v.co.z) + dy
        for p in me.polygons: p.use_smooth = True
        ob.modifiers.clear(); ob.data = me; return ob
    pieza(shape(sil, .13, c, b=.05, sm=8, holes=[]), .022)
    # huecos: láminas oscuras con reborde metálico
    for ring in (smooth(eye), smooth([(-x, z) for x, z in eye]), smooth(grin)):
        pieza(shape(ring, .05, dict(color='#07080f', rough=.7, coat=0), b=.012), .014, -.055)
        P = [V((x, bend(x, z) - .085, z)) for x, z in ring]; tube(P, .022, trim, sm=False, closed=True)
    ring = smooth(sil); tube([V((x*.985, bend(x, z) - .02, z*.985)) for x, z in ring], .038, trim, sm=False, closed=True)
    # rombo en la frente
    with group((0, bend(0, .78) - .09, .78), (12, 0, 0), .15): shape([(0,1.2),(.7,0),(0,-1.2),(-.7,0)], .5, LACRE if c is not LACRE else trim, b=.12)

def smooth(p): return [(q.x, q.y) for q in smooth_pts([(*a, 0) for a in p], 10, True)]

def mascara():
    for name, c, t in (('mascara', MARFIL, ORO), ('mascara-negra', dict(color='#14141f', rough=.2, coat=1), ORO), ('mascara-oro', ORO, dict(color='#a86a08', rough=.3, metal=.9))):
        reset()
        with group((0, 0, 0), (0, -5, -14)): careta(c, t)
        shoot(name, 840, scale=2.6, yaw=0, pitch=2, size=640)

def mascarafutbol():
    """Portada de Impostor Fútbol: un balón con la careta negra puesta"""
    from iconos import soccer
    reset()
    with group((-.22, .55, .2), (28, 8, 24)): soccer(1.12)
    with group((.3, -1.35, -.22), (0, 10, 6), .8): careta(dict(color='#14141f', rough=.2, coat=1), ORO)
    shoot('mascara-futbol', 840, center=(-.12, 0, .04), scale=3.0, yaw=0, pitch=4, size=640)

# ---------- portadas ----------
def rareza():
    reset(); rnd = random.Random(3)
    C = ['#1f6bff', '#4d95ff', '#8fc4ff', '#1746d1', '#cfe8ff', '#2f7dff']
    n = 8; T, G, B = .58, 1.08, -1.12
    ring = lambda r, z, o: [V((r*cos(2*pi*(i+o)/n), r*sin(2*pi*(i+o)/n), z)) for i in range(n)]
    a, m, g, g2, p = ring(T, .62, .5), ring(.86, .42, 0), ring(G, .16, .5), ring(G, .08, .5), ring(.56, -.5, 0)
    tri = [a]
    for i in range(n):
        j = (i+1) % n
        tri += [[a[i], m[j], a[j]], [a[i], m[i], m[j]] if False else [a[i], g[i], m[j]], [m[j], g[i], g[j]], [a[j], m[j], g[j]], [g[i], g2[i], g2[j], g[j]],
                [g2[i], p[j], g2[j]], [g2[j], p[j], V((0,0,B))], [g2[j], V((0,0,B)), p[(j+1) % n]]]
    with group((0, 0, 0), (0, -14, 9)):
        for t in tri: 
            c = '#dff0ff' if t is a else rnd.choice(C)
            mesh(t, [tuple(range(len(t)))], mat(c, .08, .15, 1, .12), smooth=False)
    shoot('rareza', 840, scale=2.7, yaw=-10, pitch=20, size=640)

def eslabon(c, loc, rot):
    P = [(.42*cos(rad(a)) , 0, .42*sin(rad(a)) + .36) for a in range(0, 181, 12)] + [(.42*cos(rad(a)), 0, .42*sin(rad(a)) - .36) for a in range(180, 361, 12)]
    tube(P, .17, c, loc, rot, sm=False, closed=True)
def cadena():
    reset()
    with group((0, 0, 0), (0, 42, 0)):
        eslabon(ORO, (0, 0, 1.12), (0, 0, 35)); eslabon(LACRE, (0, 0, 0), (0, 0, -50)); eslabon(ORO, (0, 0, -1.12), (0, 0, 35))
    shoot('cadena', 840, scale=3.5, yaw=-10, pitch=12, size=640)

def regla():
    reset()
    with group((.1, .45, .1), (0, -38, 0)):
        box((3, .16, .62), dict(color='#ffc233', rough=.35, coat=.5), r=.05)
        for i in range(23): box((.03, .03, .3 if i % 5 == 1 else .17), TINTA, (-1.32 + i*.12, -.085, .31 - (.15 if i % 5 == 1 else .085)), r=.005)
    with group((-.52, -.1, -.38), (0, -10, -12), 1.05): ficha('ñ', size=1.0, dz=-.02)
    with group((.62, -.25, .3), (0, 13, 14), .84): ficha('?', LACRE, MARFIL, 1.05)
    shoot('regla', 840, scale=3.0, yaw=-6, pitch=12, size=640)

def manos():
    """Tres cartas de letras en abanico, la de en medio soltándose"""
    reset()
    AZUL = dict(color='#22388f', rough=.3, coat=.6)
    for l, x, z, y, giro, c, ink in (('r', -.74, -.2, .2, -24, AZUL, MARFIL), ('h', .74, -.2, .1, 24, AZUL, MARFIL), ('a', 0, .3, -.3, -5, MARFIL, TINTA)):
        with group((x, y, z), (0, giro, -8)):
            box((1.12, .16, 1.62), c, r=.075)
            box((.98, .02, 1.48), ORO, (0, -.075, 0), r=.009); box((.93, .03, 1.43), c, (0, -.078, 0), r=.009)
            text(l.upper(), 1.02, .05, ink, (0, -.1, .1), b=.008, font=FONT)
            n = {'a': 1, 'r': 2, 'h': 3}[l]  # los mismos rayos que en el juego
            for i in range(n):
                with group(((i - (n-1)/2)*.2, -.1, -.52), (0, 0, 0), .085): shape([(.25,1),(-.8,-.2),(-.1,-.2),(-.3,-1),(.8,.25),(.1,.25)], .35, ORO if c is AZUL else LACRE, b=.08)
    shoot('manos', 840, scale=3.25, yaw=-8, pitch=10, size=640)

def trofeo():
    reset()
    lathe([(0,-1.2),(.62,-1.2),(.66,-1.16),(.66,-.84),(.6,-.78),(0,-.78)], dict(color='#18224d', rough=.25, coat=.8))
    lathe([(0,-.78),(.44,-.78),(.46,-.72),(.3,-.62),(.13,-.48),(.1,-.3),(.17,-.22),(.17,-.16),(.12,-.1),(.3,.02),(.56,.3),(.7,.72),(.74,1.1),(.8,1.14),(.78,1.2),(.7,1.2),(.62,.75),(.4,.25),(0,.12)], ORO)
    for s in (-1, 1): tube([(s*.7,0,.98),(s*1.02,0,1.02),(s*1.14,0,.72),(s*.94,0,.38),(s*.5,0,.2)], .062, ORO)
    star(.32, MARFIL, (0,-.68,.66), (-12,0,0), depth=.35)
    box((.62,.05,.17), ORO, (0,-.64,-1.0), r=.02)
    shoot('trofeo', 840, center=(0,0,0), scale=2.7, yaw=-14, pitch=12, size=640)

def derivados():
    """Portada de la Bomba (capas juntas), iconos de la app e imagen para compartir el enlace"""
    ab = lambda n: Image.open(os.path.join(OUT, n + '.webp')).convert('RGBA')
    m = ab('mecha').crop((480, 0, 960, 480)).resize((720, 720), Image.LANCZOS); m.alpha_composite(ab('bomba'))
    if FONT:
        from PIL import ImageDraw, ImageFont
        ImageDraw.Draw(m).text((333, 450), 'BOM', font=ImageFont.truetype(FONT, 88), fill='#141c3d', anchor='mm')
    m.crop((60, 60, 720, 720)).resize((640, 640), Image.LANCZOS).save(os.path.join(OUT, 'bomba-portada.webp'), quality=88, method=6)
    IMG = os.path.join(OUT, '..')
    yy, xx = np.mgrid[0:1024, 0:1024]
    k = np.clip(np.hypot(xx - 512, yy - 330) / 820, 0, 1)[..., None]
    bg = Image.fromarray((np.array([52, 78, 176])*(1-k) + np.array([13, 21, 51])*k).astype(np.uint8)).convert('RGBA')
    tile = ab('icono')
    def comp(z):
        o = bg.copy(); t = tile.resize((int(1024*z),)*2, Image.LANCZOS); o.alpha_composite(t, ((1024 - t.width)//2,)*2); return o.convert('RGB')
    for n, px, z in (('icono-192', 192, 1.12), ('icono-512', 512, 1.12), ('icono-180', 180, 1.12), ('icono-maskable-512', 512, .9)):
        im = comp(min(z, 1)) if z <= 1 else comp(1); im.resize((px, px), Image.LANCZOS).save(os.path.join(IMG, n + '.png'))
    s = bg.resize((1200, 1200)).crop((0, 200, 1200, 830)); x = 128
    for l in ['a', 'w', 'o', 'r', 'd', 'punto']:
        t = ab('logo-' + l).resize((230, 230), Image.LANCZOS); s.alpha_composite(t, (x - (28 if l == 'punto' else 0), 200)); x += 170
    s.convert('RGB').save(os.path.join(IMG, 'compartir.png'))

ALL = 'logo icono bomba mecha mascara mascarafutbol rareza cadena regla manos trofeo derivados'.split()
if __name__ == '__main__':
    for nm in sys.argv[1].split(',') if len(sys.argv) > 1 else ALL: globals()[nm]()
