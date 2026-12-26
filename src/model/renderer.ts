import * as T from 'three'
import { makeCity, makeFoundation, makeTower, referenceEnvelope } from './architecture'
import { cameraFor } from './math'
import type { Frame, Pose } from './math'

export function createRenderer(canvas: HTMLCanvasElement) {
  const context = canvas.getContext('webgl2', {
    alpha: true,
    antialias: true,
    powerPreference: 'low-power',
    premultipliedAlpha: true,
  })
  if (!context) throw new Error('3D context unavailable')
  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true })
  renderer.setClearColor(0x000000, 0)
  const scene = new T.Scene()
  const tower = makeTower(),
    city = makeCity(),
    envelope = referenceEnvelope()
  scene.add(tower, city, envelope)
  let underground: T.Group | undefined
  let width = 0,
    height = 0
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 1, 9000)
  return {
    draw(frame: Frame, pose: Pose) {
      if (frame.width !== width || frame.height !== height) {
        width = frame.width
        height = frame.height
        renderer.setPixelRatio(
          Math.min(window.devicePixelRatio || 1, 2, Math.sqrt(3_800_000 / (width * height))),
        )
        renderer.setSize(width, height, false)
      }
      const { left, right, top, bottom, up, eye, targetY } = cameraFor(frame)
      camera.left = left
      camera.right = right
      camera.top = top
      camera.bottom = bottom
      camera.position.set(eye[0] * 3500, targetY + eye[1] * 3500, eye[2] * 3500)
      camera.up.set(...up)
      camera.lookAt(0, targetY, 0)
      camera.updateProjectionMatrix()
      const cut = frame.foundation && (frame.cutaway || frame.view === 'plan')
      if (cut && !underground) {
        underground = makeFoundation()
        scene.add(underground)
      }
      if (underground) {
        underground.visible = cut && frame.view !== 'plan'
        underground.getObjectByName('retrofit')!.visible = !pose.referenceOnly
      }
      tower.visible = !cut && !pose.referenceOnly
      envelope.visible = !cut
      city.visible = !cut && frame.view === 'orbit'
      renderer.render(scene, camera)
    },
    dispose() {
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.LineSegments) {
          o.geometry.dispose()
          o.material.dispose()
        }
      })
      renderer.dispose()
    },
  }
}
