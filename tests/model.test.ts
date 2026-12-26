import { describe, expect, it } from 'vitest'
import { OrthographicCamera, Vector3, Mesh, LineSegments } from 'three'
import type { Sample } from '../src/domain'
import { SCALES, VIEWS, VERTICAL } from '../src/domain'
import {
  cameraFor,
  coordinates,
  DEFAULT_PITCH,
  DEFAULT_YAW,
  HEIGHT,
  MAT,
  PILES,
  poseFor,
} from '../src/model/math'
import type { Frame, Vec3 } from '../src/model/math'
import { makeTower, makeFoundation, referenceEnvelope } from '../src/model/architecture'

const sample: Sample = { day: 1, a: -24, b: 12, flag: '', kind: 'observed' }
const frame: Frame = {
  width: 1440,
  height: 600,
  view: 'orbit',
  foundation: false,
  cutaway: true,
  yaw: DEFAULT_YAW,
  pitch: DEFAULT_PITCH,
  zoom: 1,
}
const roof = (s: Sample, scale = 1, ref = false) => poseFor(s, scale, false, ref, false, {}, null, [])
const foundation = (a: number, scale: number, marker: string | null = null) =>
  poseFor({ ...sample, a, b: null }, scale, true, false, true, { 'SM-09': [0.25, 0.75] }, marker, [])

describe('displacement-only illustration', () => {
  it('uses feet and project east, up, south in that order', () => {
    expect(HEIGHT).toBe(605)
    expect(roof(sample).observed).toEqual([-2, 605, -1])
    expect(roof({ ...sample, a: 12, b: -24 }).observed).toEqual([1, 605, 2])
    for (const n of SCALES) {
      const pose = roof(sample, n)
      expect(pose.base).toEqual([0, 605, 0])
      expect(pose.observed).toEqual([-2 * n, 605, -n])
      expect(pose).not.toHaveProperty('angle')
    }
  })
  it('holds a fixed datum and hides incomplete, missing or unselected pairs', () => {
    expect(roof(sample, 25, true).observed).toBeNull()
    expect(roof({ ...sample, a: null, b: 2 }).observed).toBeNull()
    expect(roof({ ...sample, b: null }).observed).toBeNull()
    expect(roof({ ...sample, kind: 'unavailable', a: null, b: null }).observed).toBeNull()
    expect(roof({ ...sample, kind: 'illustrated' }).illustrated).toBe(true)
    expect(roof({ ...sample, a: 0, b: 0 }).observed?.every((v, i) => v === roof(sample).base[i])).toBe(
      true,
    )
  })
  it('magnifies vertical displacement independently and leaves marker x,z intact', () => {
    expect(MAT).toEqual({ width: 104, length: 152, thickness: 10 })
    expect(coordinates([0.5, 0.5])).toEqual([0, 0])
    for (const n of VERTICAL) {
      const point = foundation(18, n, 'SM-09')
      expect(point.base).toEqual([-26, 0, 38])
      expect(point.observed).toEqual([-26, -1.5 * n, 38])
      expect(foundation(-12, n).observed).toEqual([0, n, 0])
    }
  })
  it('represents the installed edge piles separately', () => {
    const mission = PILES.filter((p) => p.street === 'Mission'),
      fremont = PILES.filter((p) => p.street === 'Fremont')
    expect(mission).toHaveLength(6)
    expect(fremont).toHaveLength(12)
    expect(new Set(PILES.map((p) => p.id)).size).toBe(18)
    expect(mission.every((p) => p.z < -MAT.length / 2)).toBe(true)
    expect(fremont.every((p) => p.x < -MAT.width / 2)).toBe(true)
  })
  it('builds finite, batched, disposable meshes for both layers and the reference', () => {
    for (const group of [makeTower(), makeFoundation(), referenceEnvelope()]) {
      expect(group.children.length).toBeLessThan(8)
      expect(group.children.length).toBeGreaterThan(0)
      group.traverse((child) => {
        if (!(child instanceof Mesh || child instanceof LineSegments)) return
        const geometry = child.geometry
        const xyz = geometry.getAttribute('position')
        expect(xyz.count).toBeGreaterThan(0)
        expect(xyz.array.every(Number.isFinite)).toBe(true)
        geometry.computeBoundingBox()
        expect(geometry.boundingBox!.max.y).toBeLessThanOrEqual(HEIGHT)
        geometry.dispose()
        child.material.dispose()
      })
    }
  })
})

describe('one orthographic camera for the model and annotations', () => {
  for (const view of VIEWS)
    it('matches Three.js to subpixel precision in ' + view, () => {
      for (const [width, height] of [
        [1440, 600],
        [1024, 480],
        [820, 620],
        [390, 422],
        [320, 375],
      ]) {
        for (const f of [
          { foundation: false, cutaway: false },
          { foundation: true, cutaway: true },
          { foundation: true, cutaway: false },
        ]) {
          for (const zoom of [0.65, 1, 2.6]) {
            const current = { ...frame, ...f, view, width, height, zoom }
            const projection = cameraFor(current)
            const { left, right, top, bottom, eye, up, targetY, xy } = projection
            const camera = new OrthographicCamera(left, right, top, bottom, 1, 9000)
            camera.position.set(eye[0] * 3500, targetY + eye[1] * 3500, eye[2] * 3500)
            camera.up.set(...up)
            camera.lookAt(0, targetY, 0)
            camera.updateMatrixWorld()
            const coords: Vec3[] = [
              [0, 0, 0],
              [0, HEIGHT, 0],
              [-100, HEIGHT, -50],
              [-42, -299, 21],
            ]
            for (const pt of coords) {
              const ndc = new Vector3(...pt).project(camera)
              const [x, y] = xy(pt)
              expect(((ndc.x + 1) * width) / 2).toBeCloseTo(x, 7)
              expect(((1 - ndc.y) * height) / 2).toBeCloseTo(y, 7)
            }
          }
        }
      }
    })
  it('shows west left and north up in plan and the correct components in the two elevations', () => {
    const delta = (view: Frame['view']) => {
      const { xy, k } = cameraFor({ ...frame, view })
      const p = roof(sample)
      const [x, y] = xy(p.base),
        [u, v] = xy(p.observed!)
      return [Math.round((u - x) / k), Math.round((y - v) / k)]
    }
    expect(delta('plan')).toEqual([-2, 1])
    expect(delta('ew')).toEqual([-2, 0])
    expect(delta('ns')).toEqual([1, 0])
  })
  it('keeps the default roof reference between the camera toolbar and bottom controls at all target sizes', () => {
    for (const [width, height] of [
      [320, 375],
      [390, 422],
      [820, 600],
      [1024, 476],
      [1440, 613],
      [1920, 1020],
    ]) {
      const { xy } = cameraFor({ ...frame, width, height })
      const [x, y] = xy([0, HEIGHT, 0])
      expect(x).toBeLessThan(width - 80)
      expect(y).toBeGreaterThan(width <= 900 ? 55 : 65)
      expect(xy([0, 0, 0])[1]).toBeLessThan(height - 52)
    }
  })
})
