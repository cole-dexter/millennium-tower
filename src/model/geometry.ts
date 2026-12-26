import * as T from 'three'
import type { Vec3 } from './math'

export type Color = string | number
// Batch static geometry by purpose. Vary colors per vertex rather than
// allocating separate materials, meshes and draw calls for each floor or pile.
export class Batch {
  positions: number[] = []
  colors: number[] = []
  uvs: number[] = []
  directions: number[] = []
  constructor(private parent: T.Object3D) {}
  private add(v: Vec3, c: T.Color, u: number, t: number, dir: Vec3) {
    this.positions.push(...v)
    this.colors.push(c.r, c.g, c.b)
    this.uvs.push(u, t)
    this.directions.push(...dir)
  }
  face(a: Vec3, b: Vec3, c: Vec3, d: Vec3, color: Color, w = 1, h = 1, dir: Vec3 = [0, 1, 0]) {
    const col = new T.Color(color)
    this.add(a, col, 0, 0, dir)
    this.add(b, col, w, 0, dir)
    this.add(c, col, w, h, dir)
    this.add(a, col, 0, 0, dir)
    this.add(c, col, w, h, dir)
    this.add(d, col, 0, h, dir)
  }
  wall(x: number, z: number, x2: number, z2: number, bottom: number, top: number, col: Color) {
    const width = Math.hypot(x2 - x, z2 - z)
    if (width === 0) return
    this.face([x, bottom, z], [x2, bottom, z2], [x2, top, z2], [x, top, z], col, width, top - bottom, [
      (z2 - z) / width,
      0,
      (x - x2) / width,
    ])
  }
  box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    l: number,
    col: Color,
    topColor: Color = col,
    shade = false,
  ) {
    const lft = x - w / 2,
      r = x + w / 2,
      n = z - l / 2,
      s = z + l / 2,
      b = y - h / 2,
      t = y + h / 2
    const c = (factor: number) => (shade ? new T.Color(col).multiplyScalar(factor).getHex() : col)
    this.wall(lft, n, r, n, b, t, c(1))
    this.wall(r, n, r, s, b, t, c(0.56))
    this.wall(r, s, lft, s, b, t, c(0.75))
    this.wall(lft, s, lft, n, b, t, c(0.86))
    this.face([lft, t, n], [lft, t, s], [r, t, s], [r, t, n], topColor, l, w)
    this.face([lft, b, n], [lft, b, s], [r, b, s], [r, b, n], c(0.38), l, w, [0, -1, 0])
  }
  cylinder(x: number, z: number, top: number, depth: number, radius: number, col: Color, sides = 12) {
    const at = (i: number) => [
      Math.cos((i * 2 * Math.PI) / sides) * radius,
      Math.sin((i * 2 * Math.PI) / sides) * radius,
    ]
    for (let i = 0; i < sides; i++) {
      const [u, v] = at(i),
        [m, n] = at(i + 1)
      this.wall(
        x + u,
        z + v,
        x + m,
        z + n,
        top - depth,
        top,
        new T.Color(col).multiplyScalar(0.53 + 0.44 * Math.cos((i / sides) * Math.PI * 2 + 1)).getHex(),
      )
      this.face([x, top, z], [x + u, top, z + v], [x + m, top, z + n], [x, top, z], col)
    }
  }
  finish(material: T.Material = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })) {
    const g = new T.BufferGeometry()
    g.setAttribute('position', new T.Float32BufferAttribute(this.positions, 3))
    g.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    g.setAttribute('uv', new T.Float32BufferAttribute(this.uvs, 2))
    g.setAttribute('faceDirection', new T.Float32BufferAttribute(this.directions, 3))
    const mesh = new T.Mesh(g, material)
    this.parent.add(mesh)
    return mesh
  }
}

export class Strokes {
  private pts: number[] = []
  private colors: number[] = []
  constructor(private parent: T.Object3D) {}
  line(a: Vec3, b: Vec3, col: Color) {
    const c = new T.Color(col)
    this.pts.push(...a, ...b)
    this.colors.push(c.r, c.g, c.b, c.r, c.g, c.b)
  }
  path(points: Vec3[], col: Color, closed = false) {
    for (let i = 1; i < points.length; i++) this.line(points[i - 1], points[i], col)
    if (closed) this.line(points.at(-1)!, points[0], col)
  }
  finish(opacity = 1, dash = 0) {
    if (!this.pts.length) return
    const geom = new T.BufferGeometry()
    geom.setAttribute('position', new T.Float32BufferAttribute(this.pts, 3))
    geom.setAttribute('color', new T.Float32BufferAttribute(this.colors, 3))
    const opts = { vertexColors: true, opacity, transparent: true, depthWrite: false }
    const material = dash
      ? new T.LineDashedMaterial({ ...opts, dashSize: dash, gapSize: dash * 0.8 })
      : new T.LineBasicMaterial(opts)
    const lines = new T.LineSegments(geom, material)
    if (dash) lines.computeLineDistances()
    this.parent.add(lines)
    return lines
  }
}
export function randomSequence(seed: number) {
  return () => {
    seed = (Math.imul(1664525, seed) + 1013904223) | 0
    return (seed >>> 0) / 4294967296
  }
}
