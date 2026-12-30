"""Ilustraciones 3D de los temas de El Impostor (una función por icono).

Uso (Python 3.13):
  pip install bpy shapely pillow
  FUENTE=/ruta/a/Inter-Bold.otf python iconos.py            # todos
  FUENTE=/ruta/a/Inter-Bold.otf python iconos.py futbol,copa # solo esos
Escribe img/temas/<icono>.webp. Para un tema nuevo: añade aquí su función y su nombre a ALL,
y ese mismo nombre a js/topic-icons.js y a la cabecera del tema en data/impostor.txt.
tierra.json: contornos de Natural Earth 110m (dominio público).
"""
from lib import *
import lib
import os
import numpy as np

AQUI = os.path.dirname(os.path.abspath(__file__))
FONT = os.environ.get('FUENTE')

def suave(p): return [(max(0,q.x),q.y) for q in smooth_pts([(*a,0) for a in p], 6)]

def eyes(dx, z, y, r=.09, c='#1d1b26', shine=True):
    for s in (-1, 1):
        sph((r, r*.6, r*1.25), c, (s*dx, y, z))
        if shine: sph(r*.32, '#ffffff', (s*dx + r*.3, y - r*.55, z + r*.55))

def misterio():
    P, G = '#7c4dff', GOLD
    box((1.5,1.5,1.15), P, (0,0,-.35), r=.08)
    box((1.68,1.68,.36), '#9470ff', (0,0,.38), r=.08)
    box((.3,1.54,1.17), G, (0,0,-.35), r=.03); box((.3,1.72,.4), G, (0,0,.38), r=.04)
    box((1.54,.3,1.17), G, (0,0,-.35), r=.03); box((1.72,.3,.4), G, (0,0,.38), r=.04)
    for s in (-1, 1): tube([(0,0,.58),(s*.3,0,.95),(s*.68,0,1.08),(s*.72,0,.78),(s*.35,0,.62),(0,0,.58)], .1, G)
    sph(.15, G, (0,0,.62))
    text('?', .95, .1, '#ffffff', (-.42,-.8,-.36), b=.03, font=FONT)

def navidad():
    lathe([(0,-.5),(.98,-.52),(1.02,-.45),(.95,-.36),(.42,.12),(0,.2)], '#1fa35c')
    lathe([(0,0),(.78,-.04),(.82,.03),(.75,.11),(.32,.55),(0,.62)], '#27b568')
    lathe([(0,.44),(.56,.42),(.6,.48),(.54,.56),(.08,1.12),(0,1.16)], '#34c777')
    cyl(.2,.4,'#8a5230',(0,0,-.68))
    star(.27, GOLD, (0,0,1.3), depth=.6)
    B = ['#ff4d5e', '#ffc23d', '#4aa8ff', '#ff4d5e', '#ffffff', '#ffc23d', '#ff4d5e', '#4aa8ff', '#ffc23d']
    for i, (a, z, r) in enumerate([(-125,-.3,.93),(-88,-.33,.95),(-50,-.3,.93),(-105,.13,.75),(-62,.13,.75),(-140,.15,.74),(-90,.58,.53),(-45,.57,.53),(-20,-.3,.93)]):
        sph(.105, B[i], (r*cos(rad(a)), r*sin(rad(a)), z))
    with group((.92,-.75,-.62), (0,0,20), .42):
        box((1,1,.9), '#ff4d5e', r=.08); box((.24,1.04,.94), '#fff3dc', r=.03); box((1.04,.24,.94), '#fff3dc', r=.03)
        for s in (-1, 1): tube([(0,0,.5),(s*.25,0,.8),(s*.45,0,.65),(0,0,.5)], .07, '#fff3dc')

def huella():
    W, K = '#fbfbff', '#262433'
    for s in (-1, 1): sph((.32,.22,.32), K, (s*.66,.05,.72))
    sph((1,.86,.88), W)
    for s in (-1, 1):
        sph((.27,.12,.33), K, (s*.38,-.75,.1), (0,s*28,s*18)); sph((.105,.07,.12), '#ffffff', (s*.34,-.86,.12)); sph((.075,.06,.09), '#0e0d14', (s*.33,-.905,.12)); sph(.026, '#ffffff', (s*.33+.03,-.96,.16))
    sph((.3,.18,.21), '#ffffff', (0,-.79,-.26)); sph((.12,.08,.085), K, (0,-.97,-.17))
    tube([(-.13,-.93,-.35),(-.06,-.955,-.39),(0,-.96,-.34),(.06,-.955,-.39),(.13,-.93,-.35)], .018, K)
    for s in (-1, 1): sph((.13,.05,.08), '#ff9db0', (s*.62,-.68,-.25), (0,0,s*35))
    with group((.98,-.55,-.62), (0,20,0), .8):
        for a, l in ((-38,.85),(12,1),(58,.8)):
            with group((0,0,0), (0,a,0), l):
                puff(shape([(0,-.05),(-.2,.3),(-.17,.7),(0,1.05),(.17,.7),(.2,.3)], .16, '#3ecf6b', b=.05, sm=5), .025, 6)
                tube([(0,-.09,0),(0,-.09,.85)], .018, '#239a49', sm=False)

def despertador():
    T = '#21b8c7'
    with group((-.2,0,0)):
        cyl(.95,.5,T,rot=(90,0,0),b=.14); cyl(.78,.06,'#fffaf0',(0,-.25,0),(90,0,0),b=.02); torus(.8,.055,'#128a97',(0,-.26,0),(90,0,0))
        for a in range(0,360,30):
            L = .14 if a%90==0 else .07
            box((.045,.03,L), '#30364a', (.64*sin(rad(a)),-.3,.64*cos(rad(a))), (0,a,0), .01)
        with group((0,-.32,0), (0,-52,0)): box((.085,.04,.46), '#30364a', (0,0,.19), r=.02)
        with group((0,-.34,0), (0,48,0)): box((.06,.04,.62), '#ff5a4f', (0,0,.26), r=.02)
        sph((.085,.05,.085), '#30364a', (0,-.36,0))
        for s in (-1, 1):
            with group((s*.62,0,.88), (0,s*35,0)): lathe(suave([(0,.3),(.16,.27),(.28,.17),(.34,.04),(.35,-.02)]), GOLD); cyl(.33,.03,GOLD,(0,0,-.02),b=.01); sph(.06, GOLD, (0,0,.32))
            with group((s*.55,0,-.88), (0,-s*30,0)): cyl(.1,.38,'#128a97',b=.09)
        tube([(-.3,0,.98),(-.2,0,1.25),(.2,0,1.25),(.3,0,.98)], .05, GOLD)
    with group((.88,-.6,-.6), (0,0,-12), .78):
        lathe([(0,-.5),(.42,-.5),(.5,-.42),(.52,.5),(.49,.54),(.45,.5),(.44,.32),(0,.32)], '#ff6b4a'); cyl(.44,.03,'#5b2f1c',(0,0,.34),b=.01)
        torus(.27,.085,'#ff6b4a',(.55,0,0),(90,0,0))

def cocina():
    with group((0,0,0), (22,0,0)):
        lathe([(0,-.16),(.82,-.16),(.95,-.05),(1.05,.17),(1.02,.2),(.97,.17),(.86,0),(.8,-.05),(0,-.05)], mat('#363b4d', .3, .2))
        with group((.98,-.32,.1), (0,-6,-20)): box((.95,.2,.13), '#e5533d', (.5,0,.02), r=.06); torus(.05,.02,SILVER,(.86,0,.08))
        ob = shape([(-.6,.1),(-.45,.5),(-.05,.45),(.3,.62),(.62,.3),(.5,-.1),(.6,-.45),(.15,-.5),(-.2,-.62),(-.55,-.4)], .12, '#ffffff', (-.03,0,.02), (-90,0,0), b=.05, sm=6)
        sph((.27,.27,.19), mat('#ffb21a', .15), (.02,.02,.1))
    with group((-.9,-.95,-.05), (0,0,0), .42):
        sph((.95,.95,.8), mat('#f0412f', .18))
        for a in range(0,360,72):
            with group((0,0,.7), (0,0,a)): puff(shape([(0,-.1),(.3,-.14),(.62,0),(.3,.14),(0,.1)], .1, '#2ea84f', rot=(-90,12,0), b=.03, sm=4), .03, 4)
        cyl(.07,.3,'#2ea84f',(0,0,.85))
    with group((.05,.95,.75), (-8,8,0), .78):
        cyl(.5,.55,'#fff8ee',(0,0,-.25),b=.05,r2=.55)
        for x, y, z, r in ((-.42,0,.25,.42),(.42,0,.25,.42),(0,-.2,.4,.48),(0,.25,.35,.45)): sph(r, '#ffffff', (x,y,z))
        cyl(.515,.14,'#e5533d',(0,0,-.42),b=.03)

def anime():
    H, S = '#3d6bff', '#ffd7b8'
    sph((.78,.72,.74), S, (0,0,0))
    for s in (-1, 1): sph((.14,.1,.18), S, (s*.76,.02,-.08))
    sph((.86,.8,.72), H, (0,.12,.2))
    def spike(a, b, r, l, loc): 
        with group(loc, (a,b,0)): lathe([(r,-.05),(r*.94,l*.25),(r*.6,l*.62),(r*.2,l*.92),(0,l)], H)
    for a, b, r, l, loc in ((0,0,.42,.95,(0,.1,.65)),(0,-38,.42,1,(-.35,.1,.52)),(0,38,.42,1,(.35,.1,.52)),(0,-72,.38,.95,(-.55,.15,.22)),(0,72,.38,.95,(.55,.15,.22)),(0,-104,.3,.7,(-.6,.2,-.12)),(0,104,.3,.7,(.6,.2,-.12)),(0,18,.4,1.02,(.12,.4,.6)),(0,-20,.4,1,(-.14,.4,.6))): spike(a,b,r,l,loc)
    for x, a, l in ((-.5,200,.42),(-.22,186,.52),(.08,172,.48),(.36,160,.5),(.56,150,.4)):
        with group((x,-.56 + abs(x)*.25,.52), (-10,a,0)): lathe([(.17,-.1),(.16,.1),(.09,l*.75),(0,l)], H)
    for s in (-1, 1):
        sph((.155,.07,.21), '#ffffff', (s*.3,-.665,-.07), (0,0,s*14)); sph((.115,.06,.17), '#15a06a', (s*.285,-.71,-.08), (0,0,s*14)); sph((.06,.04,.1), '#10131f', (s*.28,-.76,-.08)); sph(.04, '#ffffff', (s*.28+.045,-.79,-.01))
        tube([(s*.14,-.76,.13),(s*.3,-.73,.2),(s*.46,-.66,.2)], .028, '#24459e')
    tube([(-.13,-.725,-.37),(0,-.74,-.42),(.16,-.72,-.35)], .022, '#a4432f')
    with group((.98,-.35,-.35), (0,24,0), .95):
        shape([(-.075,.05),(-.09,1.15),(.02,1.45),(.09,1.1),(.075,.05)], .07, SILVER, b=.02); cyl(.2,.07,GOLD,(0,0,.03),b=.03); cyl(.075,.55,'#d9324a',(0,0,-.27),b=.05)
        for z in (-.14,-.27,-.4): torus(.074,.018,GOLD,(0,0,z))

def claqueta():
    K = '#2b2f42'
    with group((-.2,0,0), (0,-6,0)):
        slab(1.75,1.12,.24,K,(0,0,-.25),r=.12)
        for z, w in ((-.05,1.3),(-.3,1.3),(-.55,.8)): box((w,.03,.05), '#ffffff', ((w-1.3)/2,-.13,z), r=.01)
        def arm(z, rot):
            with group((-.86,0,z), (0,rot,0)):
                slab(1.75,.27,.24,'#ffffff',(.875,0,.13),r=.06)
                for i in range(4): shape([(.12+i*.45,.005),(.3+i*.45,.005),(.42+i*.45,.255),(.24+i*.45,.255)], .27, K, b=.012)
        arm(.32,0); arm(.62,-19); cyl(.07,.3,GOLD,(-.74,0,.48),(90,0,0),b=.02)
    with group((.72,-.5,-.45), (0,0,-8), .72):
        ring = [(.78*cos(i*pi/36),.78*sin(i*pi/36)) for i in range(72)]
        holes = [[(.44*cos(a)+.19*cos(i*pi/16),.44*sin(a)+.19*sin(i*pi/16)) for i in range(32)] for a in [k*2*pi/5+.3 for k in range(5)]]
        for y in (-.16,.16): shape(ring, .1, '#ff5a4f' if y<0 else '#d43f36', (0,y,0), b=.03, holes=holes)
        cyl(.66,.2,'#20222f',rot=(90,0,0)); cyl(.12,.46,GOLD,rot=(90,0,0),b=.03)

def chili(c='#f0332b'):
    pts = [(-.55,0,.62),(-.62,0,.2),(-.42,0,-.3),(0,0,-.62),(.5,0,-.72),(.95,0,-.6)]
    tube(pts, .36, mat(c,.16), taper=lambda t: (.72+.28*min(1,t*5)) * (1-t**2.2)**.8 + .02)
    sph((.27,.27,.12), '#38b24a', (-.54,0,.66), (0,-8,0)); tube([(-.54,0,.7),(-.5,0,.92),(-.3,0,1.08)], .07, '#38b24a')

def guindilla():
    heart(.82, mat('#ff4f8b',.2), (.35,.35,.3), (0,10,0))
    with group((-.12,-.35,-.12)): chili()
    heart(.24, '#ff9dbf', (1.08,-.2,1.02), (0,18,0))

def carta():
    with group((0,0,-.1), (0,-7,0)):
        slab(1.9,1.3,.26,'#fff1e6',r=.13,b=.06)
        for s in (-1, 1): tube([(s*.85,-.14,-.54),(s*.2,-.14,-.02)], .022, '#eac7ae', sm=False)
        shape([(-.88,.6),(0,-.2),(.88,.6)], .1, '#ffddc8', (0,-.13,0), b=.045)
        heart(.3, mat('#ff3d77',.15), (0,-.24,-.03))
    heart(.4, mat('#ff5c94',.18), (.72,-.1,.95), (0,16,0)); heart(.27, mat('#ff8fb6',.18), (-.62,-.05,1.0), (0,-18,0)); heart(.17, mat('#ffb3cd',.18), (.12,0,1.12), (0,-6,0))

def pulso():
    heart(1, mat('#ff3b4e',.16), (-.12,.1,.1), (0,-8,0), depth=.8)
    with group((-.08,-.42,.16), (0,-8,0)):
        s = .17; q = .46
        shape([(-s,q),(-s,s),(-q,s),(-q,-s),(-s,-s),(-s,-q),(s,-q),(s,-s),(q,-s),(q,s),(s,s),(s,q)], .24, '#ffffff', b=.06)
    with group((.68,-.6,-.62), (0,58,0), .9):
        P = lambda sgn, c: lathe([(0,0),(.27,0),(.27,.34)] + [(.27*cos(t),.34+.27*sin(t)) for t in [i*pi/20 for i in range(1,11)]], mat(c,.14), rot=(0,0 if sgn>0 else 180,0))
        P(1,'#27b7ff'); P(-1,'#ffffff')

def ball_mesh(r, colfn, dispfn=None, sub=7):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub, radius=1); ob = bpy.context.object; me = ob.data
    co = np.empty(len(me.vertices)*3); me.vertices.foreach_get('co', co); co = co.reshape(-1,3); co /= np.linalg.norm(co,axis=1,keepdims=True)
    col = colfn(co); at = me.color_attributes.new('Col','FLOAT_COLOR','POINT'); at.data.foreach_set('color', np.c_[col, np.ones(len(col))].ravel())
    d = r * (1 + (dispfn(co) if dispfn else 0)); me.vertices.foreach_set('co', (co * (d[:,None] if np.ndim(d) else d)).ravel()); me.update()
    m = bpy.data.materials.new('v'); m.use_nodes = True; nt = m.node_tree; b = next(n for n in nt.nodes if n.type=='BSDF_PRINCIPLED'); a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'
    nt.links.new(a.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .3; b.inputs['Coat Weight'].default_value = .35
    return lib._fin(ob, m, (0,0,0), (0,0,0))
def C(h): return np.array(lin(h)[:3])
def sstep(x, a, b): t = np.clip((x-a)/(b-a),0,1); return t*t*(3-2*t)

def basket(r):
    def seam(p): return np.minimum.reduce([abs(p[:,0]), abs(p[:,2]), abs(np.sqrt((p[:,0]-1.25)**2+p[:,2]**2)-.82)*.9, abs(np.sqrt((p[:,0]+1.25)**2+p[:,2]**2)-.82)*.9])
    return ball_mesh(r, lambda p: C('#2a1a18') + (C('#ff8126')-C('#2a1a18'))*sstep(seam(p),.018,.03)[:,None], lambda p: -.03*(1-sstep(seam(p),.012,.045)))

def cup(c=GOLD, base='#5a3324'):
    lathe([(0,-.12),(.1,-.1),(.3,.05),(.47,.35),(.54,.8),(.58,.84),(.54,.88),(.49,.84),(.42,.4),(0,.2)], c)
    cyl(.09,.3,c,(0,0,-.22)); sph((.17,.17,.08), c, (0,0,-.2)); lathe([(0,-.42),(.32,-.42),(.3,-.36),(.1,-.28),(0,-.28)], c); cyl(.36,.24,base,(0,0,-.54),b=.04)
    for s in (-1, 1): tube([(s*.5,0,.7),(s*.82,0,.72),(s*.8,0,.38),(s*.42,0,.22)], .055, c)

def baloncesto():
    with group((-.35,.1,.12), (12,-20,24)): basket(.85)
    with group((.72,-.55,-.28), (0,6,0)):
        for s in (-1, 1): shape([(-.13,0),(.13,0),(.13,.95),(-.13,.95)], .06, '#3a7bff' if s<0 else '#ff4d5e', (0,.04*s,.3), (0,s*20,0), b=.015)
        cyl(.42,.14,GOLD,rot=(90,0,0),b=.05); torus(.35,.03,GOLD,(0,-.07,0),(90,0,0)); star(.24, mat('#fff0b8',.2,.5), (0,-.09,0), depth=.5)

def persona(x, y, h, c, skin, hair, fem=False, sc=1):
    with group((x,y,0), (0,0,0), sc):
        lathe(suave([(0,-1),(.44,-1),(.5,-.9),(.47,-.5),(.3,-.1),(.12,.02),(0,.03)]), c)
        sph((.4,.38,.42), skin, (0,0,.36)); sph((.43,.4,.36), hair, (0,.09,.5))
        eyes(.15,.34,-.355,.05); tube([(-.1,-.37,.2),(0,-.385,.155),(.1,-.37,.2)], .018, '#b3452f')
        for s in (-1, 1): sph((.065,.03,.04), '#ff9f92', (s*.25,-.31,.22))
        if fem:
            for s in (-1, 1): sph((.15,.2,.4), hair, (s*.38,.1,.2))
            sph((.3,.1,.12), hair, (-.1,-.28,.66), (0,-14,0))
        else: sph((.33,.12,.12), hair, (.05,-.27,.68), (0,10,0))
def familia():
    persona(-.52,.2,0,'#ff6f61','#ffd3b0','#7a3f22',True); persona(.55,.22,0,'#3a7bff','#f2b98c','#2d2530')
    persona(0,-.55,0,'#ffc233','#ffd3b0','#a3592b',sc=.66)
    heart(.24, mat('#ff3b6b',.15), (0,0,1.12), (0,8,0))

def mochila():
    def book(z, c, rot, w=1.7):
        with group((0,0,z), (0,0,rot)):
            box((w,1.15,.34), '#fff6e3', (0,.02,0), r=.03)
            for q in (-1, 1): box((w+.08,1.25,.07), c, (0,0,q*.18), r=.03)
            box((.09,1.25,.42), c, (-w/2-.02,0,0), r=.04); box((.16,1.27,.43), GOLD, (-w/2+.4,0,0), r=.02) if w > 1.6 else None
    book(-.75,'#3a7bff',-8); book(-.32,'#ff5a4f',10,1.55); book(.1,'#23b07a',-4,1.45)
    with group((-.12,0,.68), (0,-8,0), .42):
        r = mat('#f3342f',.14); lathe(suave([(0,-.72),(.25,-.88),(.6,-.75),(.88,-.25),(.93,.22),(.7,.64),(.34,.74),(0,.55)]), r)
        tube([(0,0,.55),(.05,0,.85),(.16,0,1.1)], .07, '#6b3d22'); puff(shape([(0,0),(.25,.25),(.7,.3),(.5,-.05)], .12, '#3ecf5e', (.1,0,.85), b=.04, sm=5), .03, 4)
    with group((.98,-.72,-.12), (0,14,0), .92):
        cyl(.13,1.15,'#ffb52e',b=.01); cyl(.135,.12,SILVER,(0,0,.62),b=.02); cyl(.135,.2,'#ff7fa0',(0,0,.77),b=.07)
        lathe([(.045,-.86),(.13,-.57)], '#ffe0b5'); lathe([(0,-.99),(.048,-.855)], '#2a2a35')

def sombrero():
    H = '#5a3df0'
    with group((-.22,.1,-.05), (0,0,0)):
        lathe([(0,-.72),(1.08,-.7),(1.14,-.64),(1.06,-.58),(.62,-.52)], H)
        P = [(.62,0,-.56),(.5,0,-.1),(.34,.05,.35),(.2,.1,.72),(.1,.15,.95)]
        tube([(0,0,-.6),(0,0,-.15),(-.03,0,.3),(.05,0,.7),(.3,0,.98),(.55,0,.92)], .64, H, taper=lambda t: (1-t)**.92+.03)
        lathe([(.66,-.56),(.69,-.5),(.65,-.32),(.6,-.3)], GOLD)
        for x, z, s, a in ((-.2,.06,.17,-10),(.22,-.08,.12,14),(.05,.42,.1,0)): star(s, GOLD, (x,-.52+z*.33+abs(x)*.2,z), (-12,a,0), depth=.4)
    with group((.85,-.7,-.42), (0,8,0), .72):
        g = mat('#d8fff0',.08,0,.5,0,.42)
        sph(.52, g); sph(.46, mat('#ff4fc3',.2,emit=.25), (0,0,-.03)); cyl(.17,.42,g,(0,0,.58),b=.03); torus(.18,.05,GOLD,(0,0,.42)); cyl(.16,.22,'#b9763e',(0,0,.86),b=.04)
        for x, z, r in ((-.15,.12,.07),(.1,-.05,.1),(.2,.2,.05)): sph(r, '#ffc4ec', (x,-.45,z))

def flag(w=1.5, h=1, nx=6, nz=4):
    def P(u, v): return (u*w, .13*sin(u*5.2)*(.3+u), v*h - .1*u + .06*sin(u*5))
    K = 6
    for i in range(nx):
        for j in range(nz):
            vs = [P((i+a/K)/nx, (j+b/K)/nz) for a in range(K+1) for b in range(K+1)]
            fs = [(a*(K+1)+b,(a+1)*(K+1)+b,(a+1)*(K+1)+b+1,a*(K+1)+b+1) for a in range(K) for b in range(K)]
            o = mesh(vs, fs, '#23242f' if (i+j)%2 else '#ffffff'); m = o.modifiers.new('s','SOLIDIFY'); m.thickness = .05
def bandera():
    with group((-.75,.45,-.2), (0,-10,0)):
        cyl(.05,2.1,SILVER,(0,0,.25),b=.03); sph(.09, GOLD, (0,0,1.33))
        with group((.04,0,.28)): flag()
    with group((.18,-.35,-.35), (0,0,30), .8):
        R = mat('#f2322e',.14)
        o = sph((.82,.98,.85), R); 
        with group((0,-.42,-.42)): puff(box((1.0,.75,.55), R, r=.2), .04, 8)
        # visera: banda de esfera
        N = 48; vs = []; 
        for i in range(N+1):
            a = rad(-168 + 156*i/N)
            for e in range(9):
                t = rad(-12 + 32*e/8); vs.append((.86*cos(a)*cos(t), 1.03*sin(a)*cos(t), .89*sin(t)+.04))
        fs = [(i*9+e,(i+1)*9+e,(i+1)*9+e+1,i*9+e+1) for i in range(N) for e in range(8)]
        v = mesh(vs, fs, mat('#1b2140',.06,.35,1)); m = v.modifiers.new('s','SOLIDIFY'); m.thickness = .05; m.offset = 1
        for x in (-.16,.16):
            tube([(x*1.0,.98*sin(rad(a))*(1-x*x)**.5*1.0,.855*cos(rad(a))) for a in range(-62,80,6)], .055, '#ffffff')
        for s in (-1, 1): cyl(.13,.1,GOLD,(s*.83,-.05,.08),(0,90,0),b=.03)

def soccer(r):
    g = (1+5**.5)/2; I = np.array([(0,a,b*g) for a in (-1,1) for b in (-1,1)]+[(a,b*g,0) for a in (-1,1) for b in (-1,1)]+[(b*g,0,a) for a in (-1,1) for b in (-1,1)]); I = I/np.linalg.norm(I,axis=1,keepdims=True)
    F = []
    for i in range(12):
        for j in range(i):
            for k in range(j):
                if min(I[i]@I[j],I[j]@I[k],I[i]@I[k])>.4: c=I[i]+I[j]+I[k]; F.append(c/np.linalg.norm(c))
    F = np.array(F)  # .9393 y .9149: distancia a pentágonos y hexágonos del icosaedro truncado
    def cells(p):
        a = np.c_[p@I.T/.9393, p@F.T/.9149]; o = np.sort(a,axis=1); return a.argmax(1), o[:,-1]-o[:,-2]
    def col(p):
        k, d = cells(p); base = np.where((k<12)[:,None], C('#20222e'), C('#ffffff')); return C('#4b4f60') + (base-C('#4b4f60'))*sstep(d,.008,.02)[:,None]
    return ball_mesh(r, col, lambda p: -.03*(1-sstep(cells(p)[1],0,.05)))
def futbol():
    with group((-.42,-.1,-.12), (20,10,15)): soccer(.82)
    with group((.62,.35,.12), (0,5,0), 1.12): cup(); star(.17, '#fff3c4', (0,-.52,.5), (-8,0,0))

def camiseta():
    T = [(-.3,.92),(-.62,.84),(-1.2,.36),(-.92,-.02),(-.66,.16),(-.66,-1),(.66,-1),(.66,.16),(.92,-.02),(1.2,.36),(.62,.84),(.3,.92),(.17,.74),(0,.68),(-.17,.74)]
    with group((0,0,0), (0,-7,8)):
        puff(shape(T, .34, '#e8333f', b=.09), .025, 6)
        tube([(-.31,-.1,.93),(-.18,-.18,.74),(0,-.2,.67),(.18,-.18,.74),(.31,-.1,.93)], .055, '#ffffff')
        for s in (-1, 1): tube([(s*1.17,-.14,.34),(s*1.04,-.2,.16),(s*.92,-.14,.01)], .055, '#ffffff')
        text('10', .92, .06, '#ffffff', (0,-.2,-.2), b=.02, font=FONT)

def club():
    S = [(0,1.08),(.5,.94),(.92,.9),(.9,.1),(.62,-.6),(0,-1.12),(-.62,-.6),(-.9,.1),(-.92,.9),(-.5,.94)]
    with group((0,0,0), (0,-6,0)):
        shape(S, .3, GOLD, b=.08, sm=5)
        shape([(x*.84,z*.84) for x,z in S], .3, mat('#1f56d8',.22), (0,-.07,0), b=.05, sm=5)
        with group((0,-.34,-.08)): soccer(.5)
        for x in (-.26, 0, .26): star(.12, GOLD, (x,-.3,.68 if x else .72), depth=.5)

def shades(c='#16151f', w=1):
    for s in (-1, 1): puff(shape([(s*.06,.17),(s*.62,.2),(s*.6,-.08),(s*.42,-.26),(s*.2,-.22),(s*.08,-.02)][::s], .13, mat(c,.06,.2,1), b=.04, sm=5), .02, 3); box((.2,.02,.035), '#ffffff', (s*.35-.08,-.075,.08), (0,35,0), .01)
    box((.2,.08,.07), c, (0,0,.13), r=.03)
def famosa():
    star(1.12, mat('#ffbe2e',.18,.35), (0,0,0), (0,-6,0), depth=.62, r=.56, it=10)
    with group((-.01,-.42,.14), (0,-6,0), .98): shades()
    tube([(-.2,-.4,-.24),(-.02,-.43,-.36),(.2,-.4,-.26)], .04, '#a34a12')
    for x, z, s in ((1.02,.78,.17),(-1.08,-.62,.13),(1.0,-.85,.1)):
        with group((x,-.1,z), (0,0,0), s): puff(shape(star_pts(1.2,.36,4), .5, '#fff3c4', b=.1), .04, 3)

def escudo():
    S = [(0,1),(.45,.86),(.88,.78),(.86,.1),(.6,-.52),(0,-1),(-.6,-.52),(-.86,.1),(-.88,.78),(-.45,.86)]
    with group((-.55,-.4,-.12), (0,-6,0), .84):
        shape(S, .28, GOLD, b=.08, sm=5); shape([(x*.83,z*.83) for x,z in S], .28, mat('#2f6bff',.2), (0,-.07,0), b=.06, sm=5); bolt(.55, mat('#ffd23d',.2,.3), (0,-.25,0), depth=.16)
    with group((.62,.15,.05), (0,6,-24), .84):
        V_ = '#5b2a9e'; sph((.82,.8,.95), V_, (0,0,0)); lathe([(0,-1.15),(1.05,-1.2),(1.1,-1.05),(.7,-.62),(0,-.6)], '#37176b')
        for s in (-1, 1):
            tube([(s*.45,0,.65),(s*.85,0,.95),(s*.95,-.05,1.35),(s*.72,-.1,1.62)], .2, '#ff4058', taper=lambda t: 1-t*.93)
            shape([(s*.1,-.02),(s*.62,.3),(s*.56,-.06),(s*.26,-.18)][::s], .12, mat('#ffe14a',.3,emit=1.2), (0,-.78,.05), (0,0,s*18), b=.025)
        tube([(-.25,-.74,-.42),(0,-.8,-.35),(.25,-.74,-.42)], .035, '#1f0d40')

def dado(s, c='#ffffff', p='#ff4058'):
    box((s,s,s), c, r=s*.17); h = s/2
    def pip(q, n): 
        o = [h*.99 if a else 0 for a in n]; ax = [i for i in range(3) if not n[i]]
        sg = [i for i in range(3) if n[i]][0]; L = [0,0,0]; L[sg] = n[sg]*h*.97; L[ax[0]] = q[0]*s; L[ax[1]] = q[1]*s
        R = [s*.095]*3; R[sg] = s*.04; sph(tuple(R), p, tuple(L))
    for q in ((-.24,-.24),(.24,.24),(0,0)): pip(q,(0,-1,0))
    for q in ((-.24,-.24),(.24,.24),(-.24,.24),(.24,-.24),(0,0)): pip(q,(0,0,1))
    for q in ((-.22,.22),(.22,-.22)): pip(q,(1,0,0)); pip(q,(-1,0,0))
def mando():
    with group((-.1,.1,.2), (24,-8,0)):
        puff(shape([(-.55,.52),(.55,.52),(.95,.36),(1.12,-.15),(1.12,-.62),(.88,-.78),(.62,-.55),(.42,-.25),(-.42,-.25),(-.62,-.55),(-.88,-.78),(-1.12,-.62),(-1.12,-.15),(-.95,.36)], .5, mat('#4a4fe0',.25), b=.16, sm=6), .03, 8)
        with group((0,-.27,0)):
            for w, h in ((.36,.12),(.12,.36)): box((w,.1,h), '#ffffff', (-.58,0,.16), r=.03)
            for x, z, c in ((0,.13,'#ffcf3d'),(0,-.13,'#38d07f'),(.13,0,'#ff5266'),(-.13,0,'#42b7ff')): sph((.082,.06,.082), c, (.58+x,0,.16+z))
            for s in (-1, 1): cyl(.17,.1,'#25275e',(s*.27,.02,-.1),(90,0,0)); sph((.13,.08,.13), '#3a3d8c', (s*.27,-.05,-.1))
            for s in (-1, 1): box((.11,.06,.045), '#c9ccff', (s*.13,.0,.26), r=.02)
    with group((.82,-.75,-.55), (0,0,28), 1): dado(.62)

def bolsa():
    with group((-.18,.1,0)):
        box((1.35,.7,1.4), mat('#14b8a6',.28), (0,0,-.2), r=.06, taper=.94); 
        for y in (-.2,.2): tube([(-.32,y,.42),(-.3,y,.9),(0,y,1.1),(.3,y,.9),(.32,y,.42)], .05, '#0c7f74')
        box((1.2,.56,.02), '#0a5f57', (0,0,.5), r=.005)
        star(.32, '#ffffff', (0,-.36,-.2), depth=.3)
    with group((.72,-.62,-.4), (0,28,0), .85):
        hole = [(.09*cos(i*pi/12),.52+.09*sin(i*pi/12)) for i in range(24)]
        shape([(-.42,-.7),(.42,-.7),(.42,.4),(.16,.78),(-.16,.78),(-.42,.4)], .16, GOLD, b=.05, holes=[hole])
        text('%', .72, .05, '#7a3d00', (0,-.1,-.16), b=.012, font=FONT)
        tube([(0,-.05,.52),(-.15,-.12,.85),(-.45,0,1.05),(-.62,.2,.95)], .025, '#ffffff')

def percha():
    with group((-.18,.1,0), (0,-5,0)):
        puff(shape([(-.3,.82),(-.62,.72),(-1.12,.3),(-.86,-.06),(-.62,.12),(-.62,-.92),(.62,-.92),(.62,.12),(.86,-.06),(1.12,.3),(.62,.72),(.3,.82),(.16,.66),(0,.6),(-.16,.66)], .42, mat('#ff5fa8',.42,coat=.1), b=.13, sm=0), .03, 7)
        tube([(-.3,-.14,.8),(-.16,-.2,.64),(0,-.22,.58),(.16,-.2,.64),(.3,-.14,.8)], .045, '#d93d85'); 
        for i, c in enumerate(('#ffffff','#ffd23d')): box((1.22,.05,.1), c, (0,-.2,-.12-i*.17), r=.02)
    with group((.72,-.62,-.5), (-12,0,28), .72):
        lathe([(.75*cos(t),.72*sin(t)) for t in [i*pi/40 for i in range(21)]], mat('#2f6bff',.35)); sph(.075, '#ffffff', (0,0,.73))
        torus(.74,.05,'#1f4fd0',(0,0,.02))
        with group((0,-.62,.02), (12,0,0)): puff(shape([(-.68,.15),(-.6,-.3),(-.3,-.62),(0,-.7),(.3,-.62),(.6,-.3),(.68,.15),(.4,-.02),(0,-.1),(-.4,-.02)], .12, '#ffffff', rot=(-90,0,0), b=.04, sm=5), .025, 3)

def globo():
    import json; from shapely.geometry import Polygon; from shapely import contains_xy, prepare
    L = [Polygon(p) for p in json.load(open(os.path.join(AQUI, 'tierra.json')))]
    from shapely.ops import unary_union; land = unary_union([g.buffer(0) for g in L]).buffer(1.6).buffer(-1); prepare(land)
    def on(p):  # hay contornos que pasan de 180°
        lon, lat = np.degrees(np.arctan2(p[:,1],p[:,0])), np.degrees(np.arcsin(np.clip(p[:,2],-1,1)))
        return contains_xy(land, lon, lat) | contains_xy(land, lon + 360, lat)
    with group((-.12,0,-.05), (0,0,0)):
        with group((0,0,0), (14,0,-92)): ball_mesh(.98, lambda p: np.where(on(p)[:,None], C('#3fcf62'), C('#2b8fff')), lambda p: .035*on(p))
    with group((.55,-.75,.62), (0,10,0), .62):
        R = mat('#ff3b4e',.15); lathe(suave([(0,-1.2),(.1,-1.02),(.42,-.38),(.56,0),(.52,.26),(.36,.47),(.15,.56),(0,.57)]), R); sph((.25,.1,.25), '#ffffff', (0,-.5,.06))

def nota(c):
    for x in (-.34,.42): sph((.25,.17,.19), c, (x,0,-.6 + (x>0)*.12), (0,-22,0))
    cyl(.055,1.15,c,(-.13,0,-.02)); cyl(.055,1.15,c,(.63,0,.1)); shape([(-.18,.42),(.68,.54),(.68,.82),(-.18,.7)], .16, c, b=.05)
def cascos():
    with group((-.12,.1,.05), (0,-6,18)):
        P = '#8a4dff'
        tube([(cos(rad(a))*.92,0,sin(rad(a))*1.0) for a in range(0,181,10)], .1, mat(P,.25)); tube([(cos(rad(a))*.8,0,sin(rad(a))*.88) for a in range(35,146,10)], .09, '#2b2446')
        for s in (-1, 1): 
            with group((s*.86,0,-.25), (0,s*6,0)): cyl(.42,.3,P,(s*.1,0,0),(0,90,0),b=.12); cyl(.4,.24,'#2b2446',(-s*.12,0,0),(0,90,0),b=.11); cyl(.2,.05,GOLD,(s*.26,0,0),(0,90,0),b=.02)
    with group((.28,-.7,-.3), (0,8,0), .82): nota(mat('#ffb52e',.16,.4))

def copa():
    with group((-.25,0,.05), (0,-6,0)):
        g = mat('#d9ecff',.05,0,1,0,.3)
        lathe([(.03,-.05),(.92,.78),(.95,.8),(.9,.8),(.02,.0)], g); lathe([(0,.04),(.72,.66),(.72,.68),(0,.68)], mat('#ff4a7d',.1,emit=.15))
        cyl(.045,.85,g,(0,0,-.45)); lathe([(0,-.95),(.5,-.95),(.52,-.92),(.1,-.86),(0,-.84)], g); torus(.925,.022,'#ffffff',(0,0,.8))
        tube([(-.3,-.1,.45),(.75,-.15,1.3)], .025, GOLD, sm=False); 
        for t, r in ((.38,.15),(.62,.15)): sph(r, mat('#8fcf3c',.2), (-.3+1.05*t,-.12,.45+.85*t)); 
        with group((-.72,-.1,.82), (0,-25,20)): cyl(.32,.09,'#ffd23d',rot=(90,0,0),b=.03); cyl(.26,.1,'#fff3b0',rot=(90,0,0),b=.02)
    def chip(z, x, c):
        with group((x,-.65,z)):
            cyl(.44,.16,c,b=.04)
            for a in range(0,360,45): box((.12,.13,.165), '#ffffff', (.39*cos(rad(a)),.39*sin(rad(a)),0), (0,0,a), .02)
            cyl(.27,.18,'#ffffff',b=.02)
    chip(-.85,.62,'#e2324a'); chip(-.68,.68,'#2b2f42'); chip(-.51,.6,'#e2324a')

def robot():
    with group((-.42,.1,0), (0,0,-6), .92):
        B = mat('#5cc8ff',.25); box((1.2,.95,.95), B, (0,0,.42), r=.24); box((.95,.08,.6), '#17233f', (0,-.47,.42), r=.03)
        for s in (-1, 1): sph((.13,.05,.16), mat('#7dffcf',.3,emit=1.5), (s*.22,-.52,.48)); cyl(.17,.16,'#ff8a3d',(s*.66,0,.42),(0,90,0)); tube([(s*.45,0,-.35),(s*.75,-.05,-.5),(s*.72,-.2,-.8)], .1, B)
        tube([(-.14,-.52,.26),(0,-.525,.21),(.14,-.52,.26)], .025, mat('#7dffcf',.3,emit=1.5)); cyl(.04,.3,SILVER,(0,0,1.0)); sph(.12, '#ff8a3d', (0,0,1.18))
        box((.85,.7,.68), B, (0,0,-.48), r=.2); heart(.17, '#ff5a7a', (0,-.36,-.45)); 
        for s in (-1, 1): cyl(.16,.25,'#2a6fae',(s*.24,0,-.9),b=.06)
    with group((.68,-.42,-.35), (0,4,10), .68):
        G = mat('#7ed957',.3); lathe(suave([(0,-1),(.52,-1),(.73,-.8),(.79,-.2),(.72,.32),(.52,.64),(.27,.8),(0,.85)]), G)
        sph((.36,.2,.36), '#ffffff', (0,-.66,.2)); sph((.19,.1,.19), '#6a35d9', (.02,-.83,.2)); sph((.1,.06,.1), '#0f0d18', (.02,-.92,.2)); sph(.045, '#ffffff', (.08,-.97,.28))
        shape([(-.32,-.3),(.32,-.3),(.2,-.5),(-.2,-.5)], .08, '#5a1238', (0,-.75,0), b=.03, sm=4); 
        for x in (-.13,.13): lathe([(.07,0),(0,-.13)], '#ffffff', (x,-.81,-.29))
        for s in (-1, 1): tube([(s*.35,0,.6),(s*.5,0,.95)], .05, G); sph(.12, '#ffb52e', (s*.52,0,1.0))

def casete():
    with group((-.12,.25,.22), (0,-10,0)):
        slab(1.95,1.25,.26,mat('#ff7a3d',.3),r=.13); slab(1.65,.72,.06,'#fff1d6',(0,-.13,.12),r=.08,b=.02)
        for i, c in enumerate(('#ff4d5e','#ffb52e','#1fb8a8')): box((1.65,.03,.055), c, (0,-.165,.33-i*.07), r=.005)
        slab(1.05,.34,.06,'#2b2f42',(0,-.15,-.03),r=.16,b=.02)
        for s in (-1, 1): 
            torus(.11,.035,'#ffffff',(s*.32,-.19,-.03),(90,0,0))
            for a in (0,60,120): box((.2,.03,.03), '#ffffff', (s*.32,-.19,-.03), (0,a,0), .005)
        shape([(-.55,-.62),(.55,-.62),(.45,-.34),(-.45,-.34)], .1, '#d95a22', (0,-.12,0), b=.03)
    with group((.68,-.55,-.38), (0,12,0), .82):
        slab(.95,1.5,.28,'#e9e6f5',r=.13,b=.05); slab(.75,.6,.05,'#4a4766',(0,-.15,.34),r=.06,b=.015); slab(.58,.46,.05,mat('#a9d94c',.25,emit=.2),(0,-.165,.34),r=.03,b=.01)
        for x, z in ((0,0),(-1,0),(1,0),(0,1),(0,2),(-1,2),(1,2),(-2,1),(2,1)): box((.06,.02,.06), '#3c5a16', (x*.07,-.2,.27+z*.07), r=.004)
        for w, h in ((.3,.1),(.1,.3)): box((w,.08,h), '#4a4766', (-.22,-.15,-.22), r=.02)
        for x, z in ((.16,-.3),(.32,-.16)): sph((.085,.05,.085), '#ff4070', (x,-.15,z))
        for i in range(3): box((.035,.03,.18), '#a7a3c4', (.18+i*.08,-.14,-.58), (0,20,0), .01)

def phone(c, scr):
    slab(1.05,1.95,.2,c,r=.2,b=.06); slab(.9,1.78,.05,scr,(0,-.09,0),r=.14,b=.015); slab(.3,.07,.03,'#10131f',(0,-.125,.78),r=.03,b=.008)
def burbuja(c, w=1, h=.75, side=1):
    o = rrect(w,h,.24); slab(w,h,.26,c,r=.24,b=.08); shape([(side*-.05,-h/2+.1),(side*.28,-h/2+.1),(side*.32,-h/2-.22)][::side], .2, c, b=.03)
def bocadillo():
    with group((0,.15,0), (0,-8,0)):
        phone(mat('#6a3df5',.22), mat('#2a1a6b',.2))
        for i, (x, w, c) in enumerate(((-.12,.55,'#ffffff'),(.12,.5,'#4fc3ff'),(-.08,.62,'#ffffff'))): slab(w,.17,.05,c,(x,-.12,.12-i*.28),r=.08,b=.015)
    with group((.62,-.35,.62), (0,8,0), .92): burbuja(mat('#ff3d6e',.16),.95,.72,-1); heart(.24, '#ffffff', (0,-.16,0))
    with group((-.68,-.45,-.48), (0,-6,0), .92):
        burbuja(mat('#ffc233',.2),1.0,.68,-1)
        for x in (-.24,0,.24): sph((.075,.05,.075), '#5b3a00', (x,-.14,0))

def chip():
    with group((-.08,0,0), (0,0,12)):
        with group((0,.35,.28), (-14,0,0)):
            slab(1.95,1.3,.1,SILVER,r=.1,b=.03); slab(1.8,1.15,.03,mat('#1b2a6b',.12,emit=.12),(0,-.05,0),r=.06,b=.008)
            for r in (.2,.38,.56): tube([(r*cos(rad(a)),-.08,r*sin(rad(a))-.22) for a in range(48,133,7)], .045, mat('#5fe0ff',.3,emit=.8))
            sph((.07,.04,.07), mat('#5fe0ff',.3,emit=.8), (0,-.08,-.2))
        box((1.98,1.25,.11), SILVER, (0,-.45,-.42), r=.05); 
        for j in range(3):
            for i in range(9): box((.155,.14,.03), '#3a4058', (-.72+i*.18,-.18-j*.19,-.355), r=.015)
        box((.6,.28,.02), '#aab3c4', (0,-.86,-.36), r=.008)
    with group((.86,-1.05,-.08), (0,10,0), .82):
        slab(.46,1.55,.1,'#ff5a4f',r=.12,b=.045); slab(.78,.86,.24,'#2b2f42',(0,-.05,0),r=.22,b=.07); slab(.64,.72,.04,mat('#10142b',.08,emit=.1),(0,-.17,0),r=.16,b=.01)
        tube([(.21*sin(rad(a)),-.2,.21*cos(rad(a))) for a in range(0,281,14)], .04, mat('#5cf2a0',.3,emit=.7)); heart(.1, mat('#ff5c94',.2,emit=.4), (0,-.2,-.01)); cyl(.07,.1,SILVER,(.4,-.05,.12),(0,90,0),b=.02)

def maletin():
    with group((-.1,.1,-.1), (0,-3,0)):
        box((1.9,.62,1.25), mat('#a8622e',.4,coat=.15), (0,0,-.15), r=.14); box((1.94,.66,.55), mat('#8a4c20',.4,coat=.15), (0,0,.2), r=.14)
        tube([(-.35,0,.45),(-.33,0,.74),(.33,0,.74),(.35,0,.45)], .065, '#5e3214')
        for s in (-1, 1): box((.2,.1,.3), GOLD, (s*.55,-.33,-.04), r=.03)
    with group((.55,-.75,.62), (12,14,20), .72):
        Y = mat('#ffc21f',.2); lathe([(.74*cos(t),.68*sin(t)) for t in [i*pi/40 for i in range(21)]], Y); lathe([(0,-.02),(.95,-.05),(.98,0),(.94,.05),(.7,.1)], Y)
        for x in (-.26,0,.26): tube([(x,sin(rad(a))*(.76*.76-x*x)**.5,.7*cos(rad(a))*(1-x*x*.9)**.5) for a in range(-75,76,10)], .05, Y)

def autobus():
    with group((-.05,-.2,-.42), (0,0,-28), 1):
        R = mat('#ff4d3d',.14)
        box((1.9,.95,.42), R, (0,0,0), r=.17); puff(box((1.15,.85,.5), R, (.08,0,.36), r=.18, taper=1.18), .035, 6)
        for y in (-.455,.455): box((.42,.04,.26), mat('#bfe9ff',.08), (-.14,y,.37), r=.06); box((.42,.04,.26), mat('#bfe9ff',.08), (.34,y,.37), r=.06)
        box((.04,.66,.26), mat('#bfe9ff',.08), (-.535,0,.36), (0,14,0), .05)
        for s in (-1, 1): sph((.06,.12,.12), mat('#fff3b0',.2,emit=.6), (-.94,s*.3,.04)); 
        box((.08,.9,.12), SILVER, (-.94,0,-.15), r=.04); box((.04,.3,.1), '#2b2f42', (-.955,0,.03), r=.03)
        for x in (-.55,.55):
            for s in (-1, 1): cyl(.25,.18,'#23242f',(x,s*.44,-.2),(90,0,0),b=.06); cyl(.13,.2,SILVER,(x,s*.44,-.2),(90,0,0),b=.03)
    with group((.1,.3,.8), (38,-14,-16), .92):
        W = '#ffffff'; sph((1.0,.25,.26), W); shape([(-.25,0),(.1,0),(.55,1.05),(.32,1.05)], .08, '#3a7bff', (0,0,-.03), (-90,0,0), b=.03); shape([(-.25,0),(.32,-1.05),(.55,-1.05),(.1,0)], .08, '#3a7bff', (0,0,-.03), (-90,0,0), b=.03)
        shape([(.62,0),(.92,.55),(1.1,.55),(.98,0)], .08, '#ffb52e', (0,0,.08), b=.03); 
        for s in (-1, 1): shape([(.68,0),(.92,s*.4),(1.06,s*.4),(.95,0)][::s], .06, '#ffb52e', (0,0,.05), (-90,0,0), b=.02)
        for i in range(4): sph((.05,.03,.05), '#2b8fff', (-.45+i*.2,-.235,.07))
        sph((.16,.17,.09), '#24304f', (-.76,0,.1), (0,-22,0))

def sombrilla():
    sph((1.25,.95,.3), mat('#ffd98a',.7,coat=0), (0,0,-.95))
    with group((-.12,.15,-.9), (0,-13,0)):
        cyl(.045,1.9,'#ffffff',(0,0,.85)); 
        for i in range(10): lathe([(.98*cos(t),.62*sin(t)) for t in [k*pi/30 for k in range(16)]], '#ff5a4f' if i%2 else '#ffffff', (0,0,1.35), n=8, a0=i*36, a1=i*36+36).modifiers.new('s','SOLIDIFY').thickness = .04
        sph(.08, GOLD, (0,0,2.0))
    with group((.68,-.6,-.52), (15,20,0)):
        cs = [C(h) for h in ('#ff5a4f','#ffffff','#2b8fff','#ffffff','#ffc233','#ffffff')]
        ball_mesh(.4, lambda p: np.where((abs(p[:,2])>.94)[:,None], C('#ffffff'), np.array(cs)[((np.degrees(np.arctan2(p[:,1],p[:,0]))%360)//60).astype(int)]))
    with group((-.72,-.62,-.72), (0,0,0), .24): puff(shape(star_pts(1.05,.5), .5, '#ff8a3d', rot=(-60,0,0), b=.12), .04, 6)

def globos():
    def g(x, y, z, c, a):
        with group((x,y,z), (0,a,0)):
            lathe(suave([(.02,-.74),(.1,-.68),(.36,-.38),(.54,0),(.56,.25),(.43,.52),(.2,.65),(0,.68)]), mat(c,.1)); lathe([(.11,-.84),(.03,-.72),(.08,-.66)], c)
            sph((.09,.03,.16), '#ffffff', (-.22,-.45,.28), (0,25,0))
    g(-.5,.1,.45,'#ff4f8b',-14); g(.48,.15,.5,'#3a9bff',14); g(0,-.3,.72,'#ffc233',0)
    for x, y, z in ((-.297,.1,-.365),(.277,.15,-.315),(0,-.3,-.12)): tube([(x,y,z),(x*.45+.05,0,-.68),(.02,0,-1.05)], .016, '#ffffff')
    with group((.62,-.75,-.72), (0,18,0), .62):
        lathe([(0,-.6),(.55,-.6),(.56,-.56),(.03,.72),(0,.74)], '#8a4dff'); torus(.55,.05,GOLD,(0,0,-.57)); sph(.15, '#ffc233', (0,0,.76))
        for a, z in ((-120,-.35),(-70,-.3),(-95,.05),(-40,-.05),(-140,.0),(-90,-.45),(-75,.33)): r = .55*(1-(z+.58)/1.32); sph(.055, '#ffffff', (r*cos(rad(a)),r*sin(rad(a)),z))

def palomitas():
    with group((.18,.15,-.05)):
        n = 14; H = 1.35
        for i in range(n): lathe([(0,-1),(.55,-1),(.8,.35)], '#ff4053' if i%2 else '#ffffff', n=4, a0=i*360/n, a1=(i+1)*360/n)
        torus(.8,.05,'#ffffff',(0,0,.35))
        import random; q = random.Random(4)
        for i in range(46):
            a = q.random()*6.28; r = .72*q.random()**.5; z = .42+.42*(1-(r/.72)**2)+q.random()*.08
            for k in range(4): sph(.13+q.random()*.05, '#fff0bd' if k else '#ffd25e', (r*cos(a)+q.uniform(-.1,.1), r*sin(a)+q.uniform(-.1,.1), z+q.uniform(-.08,.1)))
    with group((-.35,-.95,-.5), (0,-10,12), 1.0):
        for s, c in ((-1,'#ff3347'),(1,'#1fa8ff')):
            slab(.72,.52,.12,'#ffffff',(s*.38,0,0),r=.13,b=.04); slab(.54,.35,.14,mat(c,.06,0,1,.1),(s*.38,-.01,0),r=.09,b=.03)
            box((.07,.75,.09), '#ffffff', (s*.72,.36,.12), r=.03)
        box((.16,.12,.14), '#ffffff', (0,0,.1), r=.03)

ALL = 'misterio navidad huella despertador cocina anime claqueta guindilla carta pulso baloncesto familia mochila sombrero bandera futbol famosa escudo mando bolsa percha globo cascos copa robot casete bocadillo chip maletin autobus sombrilla globos palomitas camiseta club'.split()
if __name__ == '__main__':
    import sys, tempfile
    from PIL import Image
    out = os.path.join(AQUI, '..', '..', 'img', 'temas'); os.makedirs(out, exist_ok=True)
    with tempfile.TemporaryDirectory() as tmp:
        for nm in sys.argv[1].split(',') if len(sys.argv) > 1 else ALL:
            reset(); globals()[nm](); png = os.path.join(tmp, nm + '.png'); render(png, 480, 40)
            Image.open(png).resize((320, 320), Image.LANCZOS).save(os.path.join(out, nm + '.webp'), quality=88, method=6)
            print('OK', nm, flush=True)
