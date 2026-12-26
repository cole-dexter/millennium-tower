import * as T from 'three'
import { Batch, Strokes, randomSequence } from './geometry'
import { HEIGHT, MAT, PILES, PLAN } from './math'
import type { Vec3 } from './math'

const facadeVertex = /* glsl */ `
attribute vec3 faceDirection;
varying vec2 tile;
varying vec3 world;
varying vec3 wall;
varying vec3 base;
void main(){
  world=position;
  tile=uv;
  wall=faceDirection;
  base=color;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.0);
}
`
const common = /* glsl */ `
varying vec2 tile;
varying vec3 world;
varying vec3 wall;
varying vec3 base;
float hash(vec2 p) {
  vec3 p3=fract(vec3(p.xyx)*vec3(.1031,.1030,.0973));
  p3+=dot(p3,p3.yzx+33.33);
  return fract((p3.x+p3.y)*p3.z);
}
float grid(float v, float thickness) {
  float width=max(fwidth(v),.0001);
  float d=abs(fract(v-.5)-.5);
  return (1.-smoothstep(thickness-width*.38,thickness+width*.38,d))*min(1.,.45/width);
}
`

// Curtain wall with seeded apartment bays, slab edges, glancing reflections
// and vertical fins. The light pattern is purely decorative.
function glass() {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    vertexShader: facadeVertex,
    fragmentShader:
      common +
      /* glsl */ `
    void main(){
      float level=world.y/10.0;
      vec2 p=vec2(tile.x/5.15,level);
      vec2 cell=floor(p);
      vec2 f=fract(p);
      float bay=hash(floor(cell/vec2(3.,1.))+wall.xz*123.);
      float pane=hash(cell+wall.xz*42.);
      float height=clamp((world.y-15.)/590.,0.,1.);
      vec3 ray=normalize(cameraPosition - world);
      float bright=clamp(dot(wall,normalize(vec3(-.16,.0,-1.)))*.52+.54,0.,1.);
      float stripe=sin(world.x*.029+world.z*.021+world.y*.004+wall.x*1.7);
      float v=pow(abs(stripe),8.);
      float fresnel=pow(1.-abs(dot(wall,ray)),2.);
      float light=.26+bright*.60+v*.32+fresnel*.39;
      float reflection=pow(max(0.,cos((world.x+world.z*.62)*.106+wall.z*1.4+world.y*.002)),6.);
      vec3 c=mix(vec3(.064,.157,.23),vec3(.36,.647,.817),height)*light;
      c+=vec3(.075,.12,.14)*(reflection+.6*sin(height*7.+wall.z*7.)+.65);
      c*=.79+.26*bay+.1*pane;
      float skyline=145.+85.*sin(tile.x*.04)+60.*hash(vec2(floor(tile.x/24.),wall.x));
      if(world.y<skyline)c*=.66;
      if(bay>.885 && pane>.15 && world.y<561. && world.y>25.){
        float shade=step(hash(cell+39.)*.62,f.y);
        vec3 window=mix(vec3(.77,.63,.48),vec3(1.,.875,.66),pane);
        if(hash(cell+64.)<.26) window=vec3(.57,.80,.90);
        c=mix(c,window,.32+.42*shade);
      }
      float vertical=grid(p.x,.037);
      float slab=grid(level,.087);
      float fin=grid(p.x/3.,.022);
      float spandrel=grid(level-.14,.03);
      c=mix(c,vec3(.034,.098,.151),slab*.89);
      c=mix(c,vec3(.74,.87,.91),spandrel*.43);
      c=mix(c,vec3(.048,.12,.18),vertical*.68);
      c=mix(c,vec3(.71,.90,.98),fin*(.35+.33*bright));
      if(world.y<24.)c=mix(c,vec3(.115,.22,.254)+vec3(.75,.54,.31)*step(.41,bay),.55);
      if(level>56.){
        c=mix(c,vec3(.49,.71,.80),.37);
        c*=1.-grid(p.x/5.,.027)*.61;
      }
      gl_FragColor=vec4(c,1.);
    }`,
  })
}

export function makeTower() {
  const group = new T.Group()
  const skin = new Batch(group),
    trim = new Batch(group),
    edges = new Strokes(group)
  const roof = new Strokes(group)
  for (let i = 0; i < PLAN.length; i++) {
    const [x, z] = PLAN[i],
      [xx, zz] = PLAN[(i + 1) % PLAN.length]
    skin.wall(x, z, xx, zz, 0, 580, 0xffffff)
    const span = Math.hypot(x - xx, z - zz)
    const rim = (a: number, b: number, h: number): Vec3 => [a, h, b]
    edges.line(rim(x, z, 4), rim(x, z, 580), '#d3f5ff')
    // Narrow metal fins and reflective seams catch the light on the two
    // long curtain walls. The crown steps back above the mechanical band.
    if (span > 55) {
      const count = Math.round(span / 6)
      for (let j = 0; j <= count; j++) {
        const t = j / count,
          a = x + (xx - x) * t + ((zz - z) / span) * 0.75,
          b = z + (zz - z) * t + ((x - xx) / span) * 0.75
        if ((i === 3 || i === 9) && t < 0.78)
          trim.box(a, 297, b, 0.63, 564, 0.67, '#84abbc', '#b9d7e4', true)
        else if (j % 4 === 0) trim.box(a, 302, b, 0.48, 554, 0.53, '#9ec3d1', '#c7e0e6', true)
      }
    }
    for (const h of [8, 23, 24, 138, 139, 390, 391, 559, 560, 579, 580]) {
      edges.line(
        [x * 1.009, h, z * 1.009],
        [xx * 1.009, h, zz * 1.009],
        h === 580 ? '#ecffff' : '#a3c5d5',
      )
    }
    trim.face([0, 580, 0], [x, 580, z], [xx, 580, zz], [0, 580, 0], '#76929e')
    roof.line([x, 580.3, z], [xx, 580.3, zz], '#c6eaf5')
  }
  // A crystalline mechanical screen follows the diagonal roof plan of 01B.
  const crown = [
    [-49, -74, 605],
    [7, -74, 601],
    [49, 39, 585],
    [49, 74, 605],
    [-7, 74, 601],
    [-49, -39, 585],
  ]
  for (let i = 0; i < crown.length; i++) {
    const [x, z, y] = crown[i],
      [xx, zz, yy] = crown[(i + 1) % crown.length]
    const w = Math.hypot(x - xx, z - zz)
    const col = ['#a4c6d9', '#749fb9', '#6087a0', '#719cb5', '#91b6c7', '#b8d7e0'][i]
    trim.face([x, 579, z], [xx, 579, zz], [xx, yy, zz], [x, y, z], col)
    roof.line([x, y, z], [xx, yy, zz], '#e3faff')
    for (let j = 0; j < w; j += 4.5) {
      const a = x + ((xx - x) * j) / w,
        b = z + ((zz - z) * j) / w,
        h = y + ((yy - y) * j) / w
      roof.line([a, 580, b], [a, h, b], '#294359')
    }
    trim.face([0, 592, 0], [x, y, z], [xx, yy, zz], [0, 592, 0], '#89acbd')
  }
  trim.box(0, 593, 0, 30, 8, 36, '#32485c', '#7592a4', true)
  for (let i = -1; i <= 1; i++) {
    trim.box(i * 8, 598, 0, 6, 2, 28, '#1b3446', '#4a6077', true)
    for (let j = 0; j < 6; j++) trim.box(i * 8, 599, -12 + j * 4.5, 5, 0.7, 1, '#afc4ca')
  }
  for (let i = -2; i <= 2; i++) {
    trim.box(i * 9, 11, -76, 0.85, 22, 0.86, '#b1ced2')
    trim.box(-50, 11, i * 15, 1.25, 22, 1.25, '#86a0ab')
  }
  trim.box(0, 14, -81, 70, 1, 11, '#627987', '#93abb6')
  skin.finish(glass())
  trim.finish()
  edges.finish(0.74)
  roof.finish(0.91)
  return group
}

export function referenceEnvelope() {
  const g = new T.Group(),
    stroke = new Strokes(g),
    ghost = new Batch(g)
  const corners: Vec3[] = [
    [-54, HEIGHT, -76],
    [54, HEIGHT, -76],
    [54, HEIGHT, 76],
    [-54, HEIGHT, 76],
  ]
  for (let i = 0; i < corners.length; i++) {
    const [x, y, z] = corners[i],
      [xx, , zz] = corners[(i + 1) % corners.length]
    stroke.line([x, y, z], [x, 0, z], '#d6e7f8')
    ghost.wall(x, z, xx, zz, 0, y, '#adc6d9')
  }
  stroke.path(corners, '#d5e7f2', true)
  stroke.path(
    corners.map(([x, , z]) => [x, 0, z]),
    '#badcea',
    true,
  )
  stroke.finish(0.48, 5)
  ghost.finish(
    new T.MeshBasicMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      transparent: true,
      opacity: 0.04,
      depthWrite: false,
    }),
  )
  return g
}

export function makeFoundation() {
  const group = new T.Group(),
    concrete = new Batch(group),
    retrofit = new T.Group(),
    steel = new Batch(retrofit),
    accents = new Strokes(retrofit),
    wires = new Strokes(group)
  retrofit.name = 'retrofit'
  group.add(retrofit)
  const { width: w, length: l, thickness: t } = MAT
  concrete.box(0, -t / 2, 0, w, t, l, '#7b95a3', '#abbfc6', true)
  // Representative rows only, not a 1:1 inventory or a boring log.
  for (let x = -45; x <= 45; x += 9)
    for (let z = -69; z <= 69; z += 9) {
      concrete.cylinder(x, z, -10, 80, 1.25, '#88a8b9', 6)
    }
  // Expose the repeated edge work and the two distinct Fremont runs.
  steel.box(-41, -5, -80, 38, 10, 8, '#557783', '#87a4ae', true)
  steel.box(-56, -5, -20, 8, 10, 59, '#557783', '#87a4ae', true)
  steel.box(-56, -5, 42, 8, 10, 25, '#557783', '#87a4ae', true)
  for (const pile of PILES) {
    const { x, z } = pile
    steel.cylinder(x, z, 3, 302, 1.34, '#feb86c')
    steel.cylinder(x, z, 4, 6, 1.99, '#ffd699')
    steel.cylinder(x, z, -12, 3, 1.7, '#ffce83')
    accents.line([x, -270, z], [x, -299, z], '#ffe1af')
  }
  const strata = new Batch(group)
  // Diagrammatic depth bands, not a calibrated geological cross-section.
  const random = randomSequence(1701)
  for (let i = 0; i < 7; i++) {
    const extent = 174 + random() * 12
    strata.box(
      0,
      -277 - i * 4,
      0,
      extent,
      4,
      extent + 36,
      i % 2 ? '#283a48' : '#233646',
      '#324853',
      true,
    )
  }
  for (let i = 0; i < 500; i++) {
    const x = (random() - 0.5) * 170,
      z = (random() - 0.5) * 202
    const color = random() > 0.46 ? '#57717d' : '#304858'
    strata.box(x, -275, z, random() * 6 + 1, random() * 5, random() * 5, color, color, true)
  }
  for (let i = -110; i <= 110; i += 10) {
    wires.line([i, 1, -110], [i, 1, 110], '#628999')
    wires.line([-110, 1, i], [110, 1, i], '#628999')
  }
  for (const y of [-90, -271]) {
    wires.path(
      [
        [-79, y, -101],
        [79, y, -101],
        [79, y, 101],
        [-79, y, 101],
      ],
      '#82a9bc',
      true,
    )
  }
  const hint = new Batch(group)
  for (let i = 0; i < PLAN.length; i++) {
    const [x, z] = PLAN[i],
      [xx, zz] = PLAN[(i + 1) % PLAN.length]
    hint.wall(x, z, xx, zz, 0, 57, '#adcbd3')
    wires.line([x, 1, z], [x, 57, z], '#9bbbc5')
    for (let h = 10; h <= 55; h += 10) wires.line([x, h, z], [xx, h, zz], '#88b4c6')
  }
  hint.finish(
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      opacity: 0.1,
      depthWrite: false,
      side: T.DoubleSide,
    }),
  )
  concrete.finish()
  steel.finish()
  accents.finish(0.45)
  strata.finish()
  wires.finish(0.38)
  return group
}

function contextShader() {
  return new T.ShaderMaterial({
    side: T.DoubleSide,
    vertexColors: true,
    vertexShader: facadeVertex,
    fragmentShader:
      common +
      /* glsl */ `
    void main(){
      float dist=length(world.xz);
      vec3 c=pow(base,vec3(.4545));
      vec2 p=tile/vec2(8.,11.);
      if(abs(wall.y)<.1) {
        vec2 cell=floor(p);
        float light=hash(cell+floor(world.xz*.016));
        float isOn=smoothstep(.901,.997,light);
        float glass=(1.-grid(p.x,.14))*(1.-grid(p.y,.19));
        float inside=step(.7,p.y)*step(3.,world.y);
        vec3 tint=mix(vec3(.22,.44,.60),vec3(.96,.65,.36),step(.65,hash(cell+17.)));
        c=c*(.80+.23*glass)*(wall.z<-.5?1.12:.84);
        c+=tint*glass*isOn*inside*.64;
        c*=.85+.24*hash(floor(p/vec2(3.,3.))+wall.xz);
        c+=vec3(.055,.085,.11)*grid(p.x*.32,.031);
      }else{
        c*=.91+hash(floor(tile/8.))*.09;
        c+=vec3(.02,.04,.053)*grid(tile.x/37.,.017);
      }
      c*=.77+.24*smoothstep(0.,120.,world.y);
      c=mix(c,vec3(.12,.216,.306),smoothstep(220.,1740.,dist)*.8);
      gl_FragColor=vec4(c,1.);
    }`,
  })
}

// Original, deliberately schematic surroundings: no third-party tiles, survey
// coordinates or other nearby addresses. Cross-streets follow the project axes.
export function makeCity() {
  const g = new T.Group(),
    shell = new Batch(g),
    line = new Strokes(g),
    street = new Strokes(g),
    glow = new Strokes(g)
  const rand = randomSequence(30158)
  const pick = (colors: string[]) => colors[Math.floor(rand() * colors.length)]
  const slate = ['#253b50', '#1c3044', '#142d42', '#23364d', '#2c4258', '#162c43']
  const roofs = ['#39536a', '#304b61', '#253e56', '#324b62', '#233d53']
  function building(x: number, z: number, w: number, l: number, h: number) {
    const face = pick(slate),
      cap = pick(roofs)
    shell.box(x, h / 2, z, w, h, l, face, cap)
    const x1 = x - w / 2,
      x2 = x + w / 2,
      z1 = z - l / 2,
      z2 = z + l / 2
    const top: Vec3[] = [
      [x1, h, z1],
      [x2, h, z1],
      [x2, h, z2],
      [x1, h, z2],
    ]
    line.path(top, '#718da2', true)
    if (h > 50) {
      for (const corner of top) line.line(corner, [corner[0], 0, corner[2]], '#506b84')
      if (rand() > 0.3) {
        const height = rand() * 18 + 7
        shell.box(x, h + height / 2, z, w * 0.62, height, l * 0.6, face, cap)
        for (let i = 0; i < 4; i++)
          shell.box(
            x + (rand() - 0.5) * w * 0.38,
            h + height + 1.4,
            z + (rand() - 0.5) * l * 0.37,
            6,
            3.5,
            7,
            '#21405a',
            '#3c5567',
          )
      }
    }
    if (h > 98 && rand() > 0.45) {
      const step = h / (2 + Math.floor(rand() * 5))
      for (let t = step; t < h - 1; t += step) {
        line.line([x1, t, z1 - 0.6], [x2, t, z1 - 0.6], '#7393a5')
        line.line([x2 + 0.6, t, z1], [x2 + 0.6, t, z2], '#7393a5')
      }
    }
  }
  // The closest context stays low to leave the monitored object legible.
  for (let u = -5; u <= 5; u++)
    for (let v = -5; v <= 5; v++) {
      const dx = u * 238 + 20,
        dz = v * 297 + 30
      const wide = 181,
        deep = 239
      shell.box(dx, -1.3, dz, wide + 12, 2.5, deep + 12, '#243d55', '#283f56')
      if (!u && !v) {
        building(88, 12, 30, 168, 62)
        building(-9, 128, 138, 55, 37)
        continue
      }
      const cols = rand() > 0.48 ? 2 : 3,
        rows = rand() > 0.34 ? 3 : 2
      for (let a = 0; a < cols; a++)
        for (let b = 0; b < rows; b++) {
          const x = dx + wide * ((a + 0.5) / cols - 0.5),
            z = dz + deep * ((b + 0.5) / rows - 0.5)
          const dist = Math.hypot(x, z)
          const tower = rand() > 0.8
          const h = Math.min(
            tower ? 95 + rand() * 275 : 16 + rand() ** 1.8 * 139,
            Math.max(18, (dist - 80) * 0.22),
          )
          if (rand() > 0.055)
            building(
              x,
              z,
              (wide / cols) * (rand() * 0.22 + 0.68),
              (deep / rows) * (rand() * 0.24 + 0.67),
              h,
            )
        }
    }
  const ground = new Batch(g)
  ground.box(0, -4, 0, 5100, 5, 5100, '#101e30', '#101f31')
  for (let j = -5; j <= 5; j++) {
    const x = 238 * j - 99,
      z = 297 * j - 118.5
    for (const d of [-18, 18, -2, 2]) {
      street.line([x + d, 0, -1650], [x + d, 0, 1650], Math.abs(d) > 4 ? '#677b8c' : '#4f6173')
      street.line([-1450, 0, z + d], [1450, 0, z + d], Math.abs(d) > 4 ? '#5f7387' : '#4c6378')
    }
    for (let i = -1350; i <= 1350; i += 19) {
      street.line([x + 10, 0, i], [x + 10, 0, i + 8], '#a5afae')
      street.line([i, 0, z - 10], [i + 8, 0, z - 10], '#98a39d')
      if (rand() > 0.52) {
        const l = rand() * 15 + 3,
          off = rand() > 0.5 ? -7 : 14
        glow.line([i, 1, z + off], [i + l, 1, z + off], off < 0 ? '#d6e3ff' : '#ff9c56')
        glow.line([x - off, 1, i], [x - off, 1, i - l], off > 0 ? '#ffae70' : '#ccdfff')
      }
    }
  }
  for (let i = 0; i < 22; i++) {
    const a = rand() * 95,
      b = rand() * 168
    line.line([a - 49, 0.2, -90], [a - 49, 0.2, 96], '#60798a')
    line.line([-76, 0.2, b - 82], [65, 0.2, b - 82], '#60798a')
  }
  shell.finish(contextShader())
  ground.finish()
  line.finish(0.29)
  street.finish(0.48)
  glow.finish(0.82)
  return g
}
