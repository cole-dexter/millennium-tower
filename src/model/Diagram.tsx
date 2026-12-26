import { clamp, valueText } from '../domain'
import type { Unit } from '../domain'
import { cameraFor, HEIGHT, MAT, PILES, PLAN } from './math'
import type { Frame, Pose, Vec3 } from './math'

type Project = ReturnType<typeof cameraFor>['xy']
const path = (points: Vec3[], project: Project) => points.map((p) => project(p).join(',')).join(' ')
const plan = (v: Vec3): Vec3[] => PLAN.map(([x, z]) => [v[0] + x, v[1], v[2] + z])

function MatPlan({
  project,
  pose,
  select,
  unit,
  decimals,
}: {
  project: Project
  pose: Pose
  select: (id: string) => void
  unit: Unit
  decimals: number
}) {
  const [left, top] = project([-MAT.width / 2, 0, -MAT.length / 2]),
    [right, bottom] = project([MAT.width / 2, 0, MAT.length / 2])
  const max = Math.max(...pose.markers.map((m) => m.value))
  const min = Math.min(max, ...pose.markers.map((m) => m.value))
  const size = clamp((right - left) * 0.032, 4.5, 12)
  return (
    <g>
      <rect
        x={left}
        y={top}
        width={right - left}
        height={bottom - top}
        fill="#152a3a"
        stroke="#76919e"
      />
      <rect x={left} y={top} width={right - left} height={bottom - top} fill="url(#mesh)" opacity=".5" />
      <text x={(left + right) / 2} y={top - 19} textAnchor="middle" className="map-label">
        MISSION ST · N
      </text>
      <text
        transform={`translate(${left - 18},${(top + bottom) / 2}) rotate(-90)`}
        textAnchor="middle"
        className="map-label"
      >
        FREMONT ST · W
      </text>
      <text x={(left + right) / 2} y={bottom + 25} className="map-label" textAnchor="middle">
        B1 · MARKER PLAN
      </text>
      {!pose.referenceOnly &&
        pose.markers.map(({ id, value, x, z, illustrated }) => {
          const [a, b] = project([x, 0, z])
          const strength = (value - min) / Math.max(0.001, max - min)
          return (
            <g
              key={id}
              className="map-spot"
              role="button"
              aria-pressed={pose.marker === id}
              aria-label={
                id +
                ' · ' +
                valueText(value, unit, decimals) +
                ' ' +
                unit +
                (illustrated ? ', interpolated illustration' : '')
              }
              tabIndex={0}
              onClick={() => select(id)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault()
                  e.stopPropagation()
                  select(id)
                }
              }}
              transform={`translate(${a},${b})`}
            >
              <title>
                {id} · {valueText(value, unit, decimals)} {unit}
              </title>
              <circle r={Math.max(size + 4, 12)} fill="transparent" />
              {pose.marker === id && <circle r={size + 4} stroke="#fff" strokeWidth={1.5} fill="none" />}
              <circle
                r={size}
                stroke={illustrated ? '#f3c888' : '#b8eff9'}
                strokeWidth={illustrated ? 1.4 : 0.6}
                strokeDasharray={illustrated ? '3 2' : undefined}
                fill={`hsl(${199 - 38 * strength} 80% ${34 + strength * 40}%)`}
              />
              <text className="marker-label" x="0" y={-size - 4} textAnchor="middle">
                {id}
              </text>
            </g>
          )
        })}
    </g>
  )
}

function Fallback({ f, xy, original }: { f: Frame; xy: Project; original: boolean }) {
  const { yaw } = cameraFor(f)
  if (f.foundation && f.cutaway) {
    return (
      <g strokeLinecap="round">
        <polygon
          points={path(
            [
              [-85, -275, -105],
              [85, -275, -105],
              [85, -275, 105],
              [-85, -275, 105],
            ],
            xy,
          )}
          fill="#243d51"
          stroke="#3c5b70"
          strokeWidth="8"
        />
        {Array.from({ length: 11 }, (_, i) => (
          <polyline
            key={i}
            points={path(
              [
                [-45 + i * 9, -10, 0],
                [-45 + i * 9, -90, 0],
              ],
              xy,
            )}
            stroke="#7391a7"
            strokeWidth="3"
          />
        ))}
        {!original &&
          PILES.map((p) => (
            <polyline
              key={p.id}
              points={path(
                [
                  [p.x, 0, p.z],
                  [p.x, -300, p.z],
                ],
                xy,
              )}
              stroke="#efae6e"
              strokeWidth="2.5"
            />
          ))}
        <polygon
          points={path(
            [
              [-52, 0, -76],
              [52, 0, -76],
              [52, 0, 76],
              [-52, 0, 76],
            ],
            xy,
          )}
          fill="#557080"
          stroke="#b5cede"
          strokeWidth="3"
        />
      </g>
    )
  }
  return (
    <g>
      <defs>
        <linearGradient id="glass" x1="0" x2="1" y1="1" y2="0">
          <stop stopColor="#123348" />
          <stop offset="1" stopColor="#7badc9" />
        </linearGradient>
      </defs>
      {PLAN.map(([x, z], i) => {
        const [u, v] = PLAN[(i + 1) % PLAN.length]
        if ((v - z) * Math.sin(yaw) - (u - x) * Math.cos(yaw) < 0) return null
        return (
          <polygon
            key={i}
            points={path(
              [
                [x, 0, z],
                [x, HEIGHT, z],
                [u, HEIGHT, v],
                [u, 0, v],
              ],
              xy,
            )}
            fill="url(#glass)"
            stroke="#a2c9df"
            strokeWidth=".6"
          />
        )
      })}
      {Array.from({ length: 58 }, (_, i) => (
        <polygon
          key={i}
          points={path(plan([0, (HEIGHT * i) / 58, 0]), xy)}
          fill="none"
          stroke="#c5e0ee"
          opacity=".25"
          strokeWidth=".65"
        />
      ))}
      <polygon points={path(plan([0, HEIGHT, 0]), xy)} fill="#7b98ab" stroke="#d2f3ff" />
    </g>
  )
}

function Leader({
  at,
  title,
  delta,
  frame,
  dim = false,
  level,
  origin,
}: {
  at: [number, number]
  title: string
  delta: number
  frame: Frame
  dim?: boolean
  level?: number
  origin?: [number, number]
}) {
  const [x, y] = at
  if (x < 0 || x > frame.width || y < 0 || y > frame.height) return null
  const compact = frame.width < 700
  const len = title.length * (compact ? 5.9 : 6.8) + 22
  const { width, height } = frame
  const leftBound = frame.expanded || width <= 900 ? 8 : Math.min(360, width * 0.33) + width * 0.045
  const rightBound = width - (compact ? 54 : 95)
  const preferredLeft = origin ? x < origin[0] - 5 : compact
  const roomOnLeft = x - 60 - len > leftBound
  const roomOnRight = x + 60 + len < rightBound
  const right = dim ? !compact : (!preferredLeft || !roomOnLeft) && roomOnRight
  const dir = right ? 1 : -1
  // Keep depth callouts on one side and the reading on the other. If a roof
  // point sits near the panel, route the leader away from the arrow.
  const onSameSide = origin && Math.sign(x - origin[0]) !== dir
  const down = onSameSide && y < origin[1] ? -1 : 1
  const elbow = dim
    ? cameraFor(frame).xy([0, 0, 0])[0] + dir * clamp(width * 0.16, 100, 210)
    : x + dir * 65
  const tx = dim && compact ? 9 : clamp(elbow - (right ? 0 : len), leftBound, rightBound - len)
  const ty = clamp(level ? level * height : y + delta * down, compact ? 64 : 79, height - 65)
  const color = dim ? '#becfe0' : '#7cf5d6'
  return (
    <g className={dim ? 'scene-label depth-label' : 'scene-label position-label'} pointerEvents="none">
      <polyline
        points={`${x},${y} ${x + dir * Math.min(26, Math.abs(ty - y))},${ty} ${tx + (right ? 0 : len)},${ty}`}
        stroke={color}
        opacity=".83"
        fill="none"
        strokeWidth="1"
      />
      <rect
        x={tx}
        y={ty - 13}
        width={len}
        height="26"
        rx="4"
        fill="#0b1a28"
        fillOpacity=".94"
        stroke={color}
        strokeOpacity=".28"
      />
      <text x={tx + len / 2} y={ty + 4} textAnchor="middle" fill={color}>
        {title}
      </text>
    </g>
  )
}

export function Diagram({
  study,
  frame,
  pose,
  unit,
  decimals,
  fallback,
  select,
}: {
  study: Vec3 | null
  frame: Frame
  pose: Pose
  unit: Unit
  decimals: number
  fallback: boolean
  select: (id: string) => void
}) {
  const { xy } = cameraFor(frame)
  const [x, y] = xy(pose.base)
  const [u, v] = pose.observed ? xy(pose.observed) : [x, y]
  const [sx, sy] = study ? xy(study) : [x, y]
  const distance = Math.hypot(u - x, v - y)
  const lineColor = pose.illustrated ? '#f3c888' : '#71f3d3'
  const matPlan = frame.view === 'plan' && pose.foundation
  const showDepth = pose.foundation && pose.cutaway && !matPlan
  const caption = pose.referenceOnly
    ? 'Reference only'
    : !pose.observed
      ? 'No vector'
      : (pose.illustrated
          ? 'Illustration'
          : (pose.marker ?? (pose.foundation ? 'Settlement' : 'Roof offset'))) +
        ' · ' +
        pose.scale +
        '×'
  return (
    <svg
      className="diagram"
      width="100%"
      height="100%"
      viewBox={`0 0 ${frame.width} ${frame.height}`}
      aria-label={matPlan ? 'Foundation survey markers' : undefined}
      aria-hidden={!matPlan}
      data-testid="projection"
    >
      <defs>
        <pattern id="mesh" width="15" height="15" patternUnits="userSpaceOnUse">
          <path d="M15 0H0V15" fill="none" stroke="#486577" strokeWidth=".7" />
        </pattern>
        <radialGradient id="glow">
          <stop stopColor={lineColor} stopOpacity=".43" />
          <stop offset="1" stopColor={lineColor} stopOpacity="0" />
        </radialGradient>
        <marker
          id="pointer"
          orient="auto"
          refX="6"
          refY="4"
          markerUnits="userSpaceOnUse"
          markerWidth="8"
          markerHeight="8"
        >
          <path d="M0 0L8 4L0 8L2 4Z" fill={lineColor} />
        </marker>
      </defs>
      {fallback && !matPlan && (!pose.referenceOnly || showDepth) && (
        <Fallback f={frame} xy={xy} original={pose.referenceOnly} />
      )}
      {matPlan ? (
        <MatPlan project={xy} pose={pose} select={select} unit={unit} decimals={decimals} />
      ) : (
        <>
          {showDepth && (
            <>
              <Leader
                at={xy([25, -72, -60])}
                title="Original piles"
                delta={-10}
                level={0.385}
                frame={frame}
                dim
              />
              {!pose.referenceOnly && (
                <Leader
                  at={xy([-57, -183, -46])}
                  title="18 new piles"
                  delta={13}
                  level={0.59}
                  frame={frame}
                  dim
                />
              )}
              <Leader
                at={xy([-50, -279, -65])}
                title="Bedrock"
                delta={-7}
                level={0.775}
                frame={frame}
                dim
              />
            </>
          )}
          {!pose.foundation && (
            <>
              {fallback && (
                <g stroke="#bcdae9" fill="none" strokeDasharray="4 4" opacity=".6">
                  <polygon points={path(plan([0, 0, 0]), xy)} />
                  {PLAN.filter((_, i) => i % 3 === 0).map(([a, b]) => (
                    <polyline
                      key={a}
                      points={path(
                        [
                          [a, 0, b],
                          [a, HEIGHT, b],
                        ],
                        xy,
                      )}
                    />
                  ))}
                </g>
              )}
              <polygon
                points={path(plan(pose.base), xy)}
                stroke="#e1f0fe"
                strokeDasharray="4 4"
                strokeWidth="1"
                fill="none"
                opacity=".84"
              />
              {pose.observed && (
                <polygon
                  className="offset"
                  points={path(plan(pose.observed), xy)}
                  stroke={lineColor}
                  strokeDasharray="4 3"
                  fill={lineColor}
                  fillOpacity=".065"
                  strokeOpacity=".71"
                />
              )}
            </>
          )}
          {pose.located && (
            <circle
              cx={x}
              cy={y}
              r="4.5"
              stroke="#e5f3fc"
              strokeWidth="1.5"
              fill="#142c3a"
              data-testid="datum"
            />
          )}
          {pose.observed && (
            <>
              <line x1={x} x2={u} y1={y} y2={v} stroke="#0b3941" strokeWidth={distance > 1 ? 4 : 0} />
              <line
                x1={x}
                x2={u}
                y1={y}
                y2={v}
                stroke={lineColor}
                strokeWidth="2"
                data-testid="offset-vector"
              />
              {distance > 19 && (
                <line
                  x1={x}
                  y1={y}
                  x2={x + 0.7 * (u - x)}
                  y2={y + 0.7 * (v - y)}
                  stroke={lineColor}
                  strokeWidth="1.5"
                  markerEnd="url(#pointer)"
                />
              )}
              <circle cx={u} cy={v} r="26" fill="url(#glow)" />
              <circle
                cx={u}
                cy={v}
                r="9"
                stroke={lineColor}
                strokeOpacity=".68"
                fill="#0e6f63"
                fillOpacity=".27"
              />
              <circle cx={u} cy={v} r="4" fill={lineColor} stroke="#0a3d3d" data-testid="reading" />
            </>
          )}
          {pose.located && (pose.referenceOnly || pose.observed) && (
            <Leader
              at={[u, v]}
              title={caption}
              origin={showDepth ? [u + 9, v] : [x, y]}
              delta={showDepth ? -32 : frame.width < 700 ? 20 : 33}
              frame={frame}
            />
          )}
          {study && (
            <g stroke="#d6baff" fill="none">
              <line
                data-testid="study-vector"
                x1={x}
                x2={sx}
                y1={y}
                y2={sy}
                strokeDasharray="4 3"
                strokeWidth="2"
              />
              <path
                d={`M${sx} ${sy - 8}l8 8 -8 8 -8 -8Z`}
                strokeWidth="2"
                fill="#916ee1"
                fillOpacity=".24"
              />
              {!pose.observed && (
                <text x={sx + 12} y={sy + 4} stroke="none" fill="#eadfff" fontSize="12">
                  Stewart · {pose.scale}×
                </text>
              )}
            </g>
          )}
        </>
      )}
    </svg>
  )
}

export function Compass({ yaw, reset }: { yaw: number; reset: () => void }) {
  const angle = (180 * yaw) / Math.PI
  return (
    <button
      type="button"
      className="compass"
      title="Project axes · reset camera"
      aria-label="Project axes, reset camera to 3D view"
      onClick={reset}
    >
      <svg viewBox="0 0 100 100" aria-hidden="true">
        <circle
          cx="50"
          cy="50"
          r="32"
          stroke="currentColor"
          opacity=".28"
          fill="#0b1725"
          fillOpacity=".45"
        />
        {Array.from({ length: 32 }, (_, i) => (
          <path
            key={i}
            transform={`rotate(${11.25 * i} 50 50)`}
            d={i % 4 === 0 ? 'M50 19V24' : 'M50 19V21.3'}
            opacity=".55"
            stroke="currentColor"
          />
        ))}
        {[
          'M-3 4V-4L3 4V-4',
          'M3 -4H-3V4H3 M-3 0H2',
          'M3-4H-2Q-4-4-3-1L3 1Q4 4 2 4H-3',
          'M-4-4L-2 4L0 0L2 4L4-4',
        ].map((d, i) => {
          const rad = ((angle + i * 90) * Math.PI) / 180
          return (
            <path
              key={d}
              d={d}
              transform={`translate(${50 + Math.sin(rad) * 42} ${50 - Math.cos(rad) * 42})`}
              fill="none"
              stroke={i === 0 ? '#83f6d8' : 'currentColor'}
              strokeWidth="1.15"
              strokeLinejoin="round"
              strokeLinecap="round"
            />
          )
        })}
        <g transform={`rotate(${angle} 50 50)`}>
          <path d="M50 26L57 55L50 51L43 55Z" fill="#80f7d9" />
          <path d="M50 74L44 56L50 53L56 56Z" fill="#8da8ba" />
        </g>
      </svg>
      <span>Project axes</span>
    </button>
  )
}
