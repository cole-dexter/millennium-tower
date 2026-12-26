import type { Sample, View, LocationMap } from '../domain'

// World units are feet. x = project east, y = up, z = project south.
// 605 ft is the structural illustration height, NEVER a survey lever arm.
export const HEIGHT = 605
export const MAT = { width: 104, length: 152, thickness: 10 }
export const PLAN = [
  [-50, -75],
  [8, -75],
  [12, -63],
  [53, -39],
  [53, 29],
  [49, 32],
  [50, 75],
  [-8, 75],
  [-12, 63],
  [-53, 39],
  [-53, -29],
  [-49, -32],
] as const
export const PILES = [
  ...[30, 31, 32, 33, 35, 36].map((id, i) => ({
    id,
    x: [-56, -51, -46, -41, -34, -26][i],
    z: -81,
    street: 'Mission',
  })),
  ...[27, 26, 25, 23, 22, 20, 18, 16, 11, 9, 8, 7].map((id, i) => ({
    id,
    x: -57,
    z: [-46, -41, -36, -27, -22, -13, -4, 5, 33, 41, 45, 50][i],
    street: 'Fremont',
  })),
]
export const DEFAULT_YAW = 2.53
export const DEFAULT_PITCH = 0.38
export type Vec3 = [number, number, number]
export type Frame = {
  view: View
  yaw: number
  pitch: number
  zoom: number
  width: number
  height: number
  foundation: boolean
  cutaway: boolean
  expanded?: boolean
}
export interface Pose {
  base: Vec3
  observed: Vec3 | null
  scale: number
  foundation: boolean
  illustrated: boolean
  located: boolean
  cutaway: boolean
  marker: string | null
  markers: { id: string; value: number; x: number; z: number; illustrated: boolean }[]
  referenceOnly: boolean
}
export function coordinates(pos: [number, number]): [number, number] {
  // Scale the plan crop into the illustrated mat, never use this for survey distances.
  return [(pos[0] - 0.5) * MAT.width, (pos[1] - 0.5) * MAT.length]
}
export function poseFor(
  reading: Sample,
  scale: number,
  foundation: boolean,
  referenceOnly: boolean,
  cutaway: boolean,
  locations: LocationMap,
  marker: string | null,
  markers: Pose['markers'],
): Pose {
  // Early vertices share the later SM-27 path, but their original instrument
  // location was not established. Preserve the reading without spatializing it.
  const located = reading.flag !== 'early-history'
  const [x, z] = located && marker ? coordinates(locations[marker]) : [0, 0]
  const base: Vec3 = foundation ? [x, 0, z] : [0, HEIGHT, 0]
  let observed: Vec3 | null = null
  if (located && !referenceOnly && reading.a !== null) {
    if (foundation) observed = [x, (-reading.a * scale) / 12, z]
    else if (reading.b !== null) observed = [(reading.a * scale) / 12, HEIGHT, (-reading.b * scale) / 12]
  }
  return {
    base,
    observed,
    scale,
    foundation,
    cutaway,
    marker,
    markers,
    referenceOnly,
    located,
    illustrated: reading.kind === 'illustrated',
  }
}

// This exact orthographic projection drives both the Three camera and the
// accessible 2D overlay, even when WebGL is unavailable or the context is lost.
export function cameraFor(f: Frame) {
  const { view, foundation, cutaway, width, height } = f
  const plan = view === 'plan',
    section = foundation && cutaway && !plan
  const yaw = view === 'orbit' ? f.yaw : view === 'ns' ? Math.PI / 2 : 0
  const pitch = plan ? Math.PI / 2 : view === 'orbit' ? f.pitch : 0
  const compact = width <= 900
  const maxTall = plan ? (foundation ? 156 : 280) : section ? 408 : 670
  const minWide = plan ? (foundation ? 155 : 420) : section ? 280 : 355
  // Reserve the toolbar and scale rail in CSS pixels for every viewport.
  const topSpace = (compact ? 56 : 68) + (plan && foundation ? 32 : 0)
  const bottomSpace = (compact ? 57 : 66) + (plan && foundation ? 32 : 0)
  const maxWidth = compact || f.expanded ? width - 68 : width * 0.57 - 62
  const k =
    Math.max(0.001, Math.min((height - topSpace - bottomSpace) / maxTall, maxWidth / minWide)) * f.zoom
  // Zoom toward the selected datum so the offset stays in view.
  const focus = foundation ? 0 : HEIGHT
  const targetY = plan ? focus : focus + ((section ? -132 : 299) - focus) / Math.max(1, f.zoom ** 1.5)
  const centerX = compact || f.expanded ? width / 2 : width * (width <= 1150 ? 0.613 : 0.562)
  const centerY = (height + topSpace - bottomSpace) / 2
  const sinYaw = Math.sin(yaw),
    cosYaw = Math.cos(yaw),
    sinP = Math.sin(pitch),
    cosP = Math.cos(pitch)
  const eye: Vec3 = [sinYaw * cosP, sinP, cosYaw * cosP]
  const up: Vec3 = [-sinYaw * sinP, cosP, -cosYaw * sinP]
  function xy([x, y, z]: Vec3): [number, number] {
    return [
      centerX + k * (cosYaw * x - sinYaw * z),
      centerY - k * (up[0] * x + up[1] * (y - targetY) + up[2] * z),
    ]
  }
  return {
    xy,
    k,
    yaw,
    pitch,
    eye,
    up,
    targetY,
    left: -centerX / k,
    right: (width - centerX) / k,
    top: centerY / k,
    bottom: (centerY - height) / k,
  }
}
