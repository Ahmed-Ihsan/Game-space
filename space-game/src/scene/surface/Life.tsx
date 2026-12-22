import { useEffect, useMemo, useRef } from 'react'
import { useFrame } from '@react-three/fiber'
import {
  AdditiveBlending, BufferAttribute, BufferGeometry, Color, GLSL3, InstancedBufferAttribute,
  InstancedBufferGeometry, NormalBlending, RawShaderMaterial,
} from 'three'
import type { PlanetKind } from '../../game/planets'
import { createRng } from '../../game/rng'
import type { SurfaceWorld } from '../../game/surfaceWorld'
import { ALL_TYPES, CHUNK_SIZE, WORLD_HEIGHT, blockIndex, type BlockType } from '../../game/voxelTypes'
import { CLOUD_SEA } from '../../game/worlds/gas'
import { CENTRE } from '../../game/worlds/landform'
import type { Look } from '../../game/worlds/looks'
import { noise } from '../../game/worlds/noise'
import type { Atmosphere } from './atmosphere'
import { HEAD, VERTEX_HEAD } from './glsl'

/** Small things that move. Each is one draw call, and all the motion is in the shader. */

function useDisposable<T extends { geometry: BufferGeometry; material: RawShaderMaterial }>(make: () => T, deps: unknown[]): T {
  // eslint-disable-next-line react-hooks/exhaustive-deps, react-hooks/use-memo
  const made = useMemo(make, deps)
  useEffect(() => () => {
    made.geometry.dispose()
    made.material.dispose()
  }, [made])
  return made
}

interface Drift {
  /** Blocks per second. */
  wind: [number, number, number]
  /** How far a mote wanders off its path. */
  wander: number
  /** In blocks. */
  size: number
  glows: boolean
}

const DRIFT: Record<PlanetKind, Drift> = {
  rocky: { wind: [0.5, 0.08, 0.25], wander: 0.9, size: 0.055, glows: false },
  ice: { wind: [0.35, -0.7, 0.15], wander: 0.5, size: 0.05, glows: false },
  lava: { wind: [0.3, 1.5, -0.2], wander: 0.7, size: 0.07, glows: true },
  gas: { wind: [2.6, 0.12, 0.7], wander: 0.4, size: 0.055, glows: false },
}

const motesVertex = /* glsl */ `
${VERTEX_HEAD}
uniform vec3 uWind;
uniform float uWander;
uniform float uSize;
in vec3 position;
out float vAlpha;
out float vSeed;
const vec3 BOX = vec3(44.0, 26.0, 44.0);
void main() {
  // The same few motes follow the camera around, wrapping from one side to the other.
  vSeed = hash1(position.xy * 91.0);
  vec3 at = position * BOX + uWind * uTime * (0.6 + vSeed * 0.8);
  at += sin(uTime * (0.4 + vSeed) + position.zxy * 40.0) * uWander;
  at = mod(at - cameraPosition, BOX) - BOX * 0.5;
  float dist = length(at);
  vAlpha = smoothstep(20.0, 12.0, dist) * smoothstep(0.6, 2.0, dist);
  gl_Position = projectionMatrix * viewMatrix * vec4(at + cameraPosition, 1.0);
  gl_PointSize = clamp(uSize * (0.6 + vSeed) * uPixels / gl_Position.w, 1.5, 16.0);
}
`

const motesFragment = /* glsl */ `
${HEAD}
uniform vec3 uColor;
in float vAlpha;
in float vSeed;
out vec4 outColor;
void main() {
  // Square, like everything else here.
  vec2 p = abs(gl_PointCoord - 0.5);
  if (max(p.x, p.y) > 0.36) discard;
#ifdef GLOWS
  float flicker = 0.55 + 0.45 * sin(uTime * (5.0 + vSeed * 9.0) + vSeed * 70.0);
  outColor = vec4(toScreen(uColor * 1.6) * flicker, vAlpha);
#else
  outColor = vec4(toScreen(uColor * (uAmbient + uLightColor * 0.8 + 0.12)), vAlpha * 0.75);
#endif
}
`

/** Pollen, snow, embers or ice crystals in the air around the pilot. */
export function Motes({ kind, look, atmosphere, count }: { kind: PlanetKind; look: Look; atmosphere: Atmosphere; count: number }) {
  const { geometry, material } = useDisposable(() => {
    const rng = createRng(77)
    const drift = DRIFT[kind]
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(Float32Array.from({ length: count * 3 }, rng), 3))
    const material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: motesVertex,
      fragmentShader: motesFragment,
      defines: drift.glows ? { GLOWS: 1 } : {},
      transparent: true,
      depthWrite: false,
      blending: drift.glows ? AdditiveBlending : NormalBlending,
      uniforms: {
        ...atmosphere.uniforms,
        uWind: { value: drift.wind },
        uWander: { value: drift.wander },
        uSize: { value: drift.size },
        uColor: { value: new Color(look.motes) },
      },
    })
    return { geometry, material }
  }, [kind, look, atmosphere, count])
  return <points geometry={geometry} material={material} frustumCulled={false} renderOrder={20} />
}

interface Growth {
  on: BlockType
  height: number
  width: number
  /** How much of the ground it covers, 0 to 1. */
  cover: number
  sway: number
}

const GROWTH: Partial<Record<PlanetKind, Growth>> = {
  rocky: { on: 'grass', height: 0.6, width: 0.09, cover: 0.46, sway: 0.14 },
  ice: { on: 'snow', height: 0.55, width: 0.09, cover: 0.3, sway: 0 },
  gas: { on: 'grass', height: 0.6, width: 0.07, cover: 0.55, sway: 0.2 },
}

const tuftsVertex = /* glsl */ `
${VERTEX_HEAD}
uniform float uSway;
in vec3 position;
in vec4 spot;
out vec3 vPos;
out float vTip;
out float vTint;
void main() {
  vTip = position.y;
  vTint = spot.w;
  float turn = spot.w * 40.0;
  float grow = (0.55 + 0.75 * fract(spot.w * 7.0)) * smoothstep(40.0, 30.0, distance(spot.xz, cameraPosition.xz));
  vec3 p = position * vec3(1.0, grow, 1.0);
  p.xz = mat2(cos(turn), sin(turn), -sin(turn), cos(turn)) * p.xz * min(grow * 4.0, 1.0);
  float gust = sin(uTime * 1.3 + spot.x * 0.35 + spot.z * 0.2) + 0.4 * sin(uTime * 3.1 + spot.w * 30.0);
  p.xz += vec2(gust, gust * 0.4) * uSway * position.y * position.y;
  vPos = spot.xyz + p;
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
}
`

const tuftsFragment = /* glsl */ `
${HEAD}
uniform vec3 uColor;
uniform vec3 uRoot;
in vec3 vPos;
in float vTip;
in float vTint;
out vec4 outColor;
void main() {
  vec3 toPixel = vPos - cameraPosition;
  float dist = length(toPixel);
  vec3 color = mix(uRoot * 0.8, uColor, smoothstep(0.0, 0.8, vTip)) * (0.86 + 0.28 * fract(vTint * 13.0));
  color *= uAmbient + uLightColor * (0.35 + 0.5 * max(uLight.y, 0.0));
  outColor = vec4(toScreen(mix(color, haze(toPixel / dist), fade(dist))), 1.0);
}
`

/** Blades of grass, or needles of frost, growing in drifts. */
export function Tufts({ world, kind, look, root, atmosphere, count }: {
  world: SurfaceWorld
  kind: PlanetKind
  look: Look
  /** Colour of the ground they stand in. */
  root: string
  atmosphere: Atmosphere
  count: number
}) {
  const growth = GROWTH[kind]
  const { geometry, material, spots } = useDisposable(() => {
    const geometry = new InstancedBufferGeometry()
    const { height = 1, width = 0.1 } = growth ?? {}
    const blades: number[] = []
    for (let b = 0; b < 4; b += 1) {
      const a = (b / 4) * Math.PI
      const lean = (b % 2 ? 1 : -1) * 0.16
      const [cx, cz] = [Math.cos(a * 2.3) * 0.2, Math.sin(a * 2.3) * 0.2]
      const [ux, uz] = [Math.cos(a) * width, Math.sin(a) * width]
      const tall = height * (0.7 + 0.3 * ((b * 7) % 4) / 3)
      blades.push(cx - ux, 0, cz - uz, cx + ux, 0, cz + uz, cx + lean, tall, cz + lean * 0.6)
    }
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(blades), 3))
    const spots = new InstancedBufferAttribute(new Float32Array(count * 4), 4)
    geometry.setAttribute('spot', spots)
    geometry.instanceCount = 0
    const material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: tuftsVertex,
      fragmentShader: tuftsFragment,
      side: 2,
      uniforms: {
        ...atmosphere.uniforms,
        uSway: { value: growth?.sway ?? 0 },
        uColor: { value: new Color(look.tufts) },
        uRoot: { value: new Color(root) },
      },
    })
    if (growth) geometry.instanceCount = sow(world, growth, spots.array as Float32Array, count)
    return { geometry, material, spots }
  }, [world, growth, look, root, atmosphere, count])

  // A tuft goes when its block is dug up or built over.
  const seen = useRef(world.edits)
  useFrame(() => {
    if (!growth || world.edits === seen.current) return
    seen.current = world.edits
    const at = spots.array as Float32Array
    for (let i = 0; i < geometry.instanceCount * 4; i += 4) {
      if (!stands(world, growth, Math.floor(at[i]), at[i + 1], Math.floor(at[i + 2]))) at[i + 1] = -99
    }
    spots.needsUpdate = true
  })

  if (!growth) return null
  return <mesh geometry={geometry} material={material} frustumCulled={false} />
}

function stands({ blocks }: SurfaceWorld, growth: Growth, x: number, y: number, z: number): boolean {
  return y > 0 && ALL_TYPES[blocks[blockIndex(x, y - 1, z)]] === growth.on && blocks[blockIndex(x, y, z)] === 0
}

function sow(world: SurfaceWorld, growth: Growth, out: Float32Array, count: number): number {
  const rng = createRng(4242)
  let placed = 0
  for (let tries = 0; tries < count * 5 && placed < count; tries += 1) {
    // Denser near the landing spot, where they are seen first.
    const spread = tries % 3 === 0 ? CENTRE : 30
    const x = CENTRE + (rng() * 2 - 1) * spread
    const z = CENTRE + (rng() * 2 - 1) * spread
    if (noise(x / 5, z / 5, 5) > growth.cover || Math.hypot(x - CENTRE, z - CENTRE) < 2.5) continue
    const [i, k] = [Math.min(CHUNK_SIZE - 1, Math.floor(x)), Math.min(CHUNK_SIZE - 1, Math.floor(z))]
    let y = WORLD_HEIGHT - 1
    while (y > 0 && world.open[blockIndex(i, y - 1, k)] === 1) y -= 1
    if (!stands(world, growth, i, y, k)) continue
    out.set([x, y, z, rng()], placed * 4)
    placed += 1
  }
  return placed
}

const seaVertex = /* glsl */ `
${VERTEX_HEAD}
in vec3 position;
out vec3 vPos;
void main() {
  vPos = position + vec3(cameraPosition.x, 0.0, cameraPosition.z);
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
}
`

const seaFragment = /* glsl */ `
${HEAD}
uniform vec3 uCrest;
uniform vec3 uBand;
uniform vec3 uDeep;
uniform vec2 uStorm;
in vec3 vPos;
out vec4 outColor;
void main() {
  vec3 toPixel = vPos - cameraPosition;
  float dist = length(toPixel);
  vec3 dir = toPixel / dist;

  // Winds blow in opposite ways on either side of the storm, and wind up inside it.
  vec2 p = vPos.xz - uStorm;
  p.x *= 0.72;
  float r = length(p);
  float wind = 3.6 * exp(-r / 34.0) + uTime * 0.05 * exp(-r / 60.0);
  p = mat2(cos(wind), sin(wind), -sin(wind), cos(wind)) * p;
  vec2 q = vec2(p.x * 0.011 + uTime * 0.012 * sin(p.y * 0.03), p.y * 0.034);
  float fold = noise(q * 2.0);
  float n = noise(q * 3.0 + fold * 1.9) * 0.6 + noise(vec2(q.x * 9.0, q.y * 6.0) + fold * 3.0) * 0.4;

  float eye = smoothstep(58.0, 16.0, r);
  vec3 color = mix(uBand, uCrest, smoothstep(0.34, 0.62, n));
  color = mix(color, uDeep, max(smoothstep(0.42, 0.2, n) * 0.75, eye * (0.35 + 0.6 * smoothstep(0.7, 0.35, n))));
  // Crests catch the light, folds hold shade.
  float relief = noise(vPos.xz * 0.09 + vec2(uTime * 0.05, 0.0)) * 0.6 + n * 0.4;
  color *= uAmbient * (0.55 + 0.5 * relief) + uLightColor * (0.25 + 0.75 * relief) * max(uLight.y, 0.15);

  // Lightning, deep down, one flash at a time.
  float beat = floor(uTime * 0.7);
  vec2 where = uStorm * 0.55 + (vec2(hash1(vec2(beat, 3.0)), hash1(vec2(beat, 8.0))) - 0.5) * 190.0;
  float flash = step(0.45, hash1(vec2(beat, 1.0))) * exp(-fract(uTime * 0.7) * 7.0) * (0.6 + 0.4 * sin(uTime * 60.0));
  color += (uCrest * 0.6 + uGlow * 0.5) * flash * exp(-length(vPos.xz - where) / 26.0) * (0.25 + uNight) * (1.3 - relief);

  float d = dist / 420.0;
  color = mix(color, haze(dir), 1.0 - exp(-d * d * 2.4));
  outColor = vec4(toScreen(color), 1.0);
}
`

/** The top of a gas giant's clouds, out to the horizon, with one great storm ahead. */
export function CloudSea({ look, atmosphere }: { look: Look; atmosphere: Atmosphere }) {
  const { geometry, material } = useDisposable(() => {
    const geometry = new BufferGeometry()
    const reach = 1400
    const corners = [-reach, 0, -reach, -reach, 0, reach, reach, 0, reach, reach, 0, -reach]
    geometry.setAttribute('position', new BufferAttribute(Float32Array.from(corners, (v, i) => (i % 3 === 1 ? CLOUD_SEA : v)), 3))
    geometry.setIndex([0, 1, 2, 0, 2, 3])
    const [crest, band, deep] = look.sea ?? ['#ffffff', '#cccccc', '#888888']
    const material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: seaVertex,
      fragmentShader: seaFragment,
      uniforms: {
        ...atmosphere.uniforms,
        uCrest: { value: new Color(crest) },
        uBand: { value: new Color(band) },
        uDeep: { value: new Color(deep) },
        uStorm: { value: [CENTRE + 62, CENTRE - 170] },
      },
    })
    return { geometry, material }
  }, [look, atmosphere])
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={5} />
}

const DRIFTERS = 11

const driftersVertex = /* glsl */ `
${VERTEX_HEAD}
in vec3 position;
in vec3 normal;
in vec4 spot;
out vec3 vPos;
out float vLit;
out float vBody;
void main() {
  float size = 0.7 + fract(spot.w * 9.0) * 1.5;
  float beat = uTime * 0.9 + spot.w * 40.0;
  vec3 p = position;
  // The bell squeezes, and the wave runs on down the arms.
  float squeeze = 1.0 + 0.13 * sin(beat) * step(-0.5, p.y);
  p.xz *= squeeze;
  p.x += sin(beat - p.y * -0.9) * 0.16 * max(-p.y, 0.0);
  p.z += cos(beat * 0.8 - p.y * -0.7) * 0.12 * max(-p.y, 0.0);
  float around = spot.w * 6.2832 + uTime * 0.018 * (0.6 + fract(spot.w * 5.0));
  float out_ = 26.0 + spot.x * 40.0;
  vec3 at = vec3(${CENTRE.toFixed(1)} + cos(around) * out_, 24.0 + spot.y * 22.0 + sin(beat * 0.5) * 1.6, ${CENTRE.toFixed(1)} + sin(around) * out_);
  vPos = at + p * size;
  vBody = p.y;
  vLit = 0.6 + 0.4 * dot(normal, uLight);
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
}
`

const driftersFragment = /* glsl */ `
${HEAD}
uniform vec3 uColor;
in vec3 vPos;
in float vLit;
in float vBody;
out vec4 outColor;
void main() {
  vec3 toPixel = vPos - cameraPosition;
  float dist = length(toPixel);
  vec3 color = mix(uGlow, uColor, smoothstep(-1.5, 1.0, vBody));
  vec3 lit = color * (uAmbient + uLightColor * vLit) + color * (0.3 + 0.7 * uNight) * smoothstep(0.6, -0.6, vBody);
  outColor = vec4(toScreen(mix(lit, haze(toPixel / dist), fade(dist))), 1.0);
}
`

/** Boxes from their middles and sizes, as one geometry. */
function boxes(list: readonly (readonly number[])[]): { position: Float32Array; normal: Float32Array } {
  const position: number[] = []
  const normal: number[] = []
  for (const [cx, cy, cz, sx, sy, sz] of list) {
    for (let axis = 0; axis < 3; axis += 1) {
      for (const sign of [1, -1]) {
        const [u, v] = [(axis + 1) % 3, (axis + 2) % 3]
        const corner = (a: number, b: number) => {
          const p = [0, 0, 0]
          p[axis] = sign
          p[u] = a * sign
          p[v] = b
          return [cx + (p[0] * sx) / 2, cy + (p[1] * sy) / 2, cz + (p[2] * sz) / 2]
        }
        const n = [0, 0, 0]
        n[axis] = sign
        for (const [a, b] of [[-1, -1], [1, -1], [1, 1], [-1, -1], [1, 1], [-1, 1]]) {
          position.push(...corner(a, b))
          normal.push(...n)
        }
      }
    }
  }
  return { position: new Float32Array(position), normal: new Float32Array(normal) }
}

/** Slow creatures that live between the islands and have never touched ground. */
export function Drifters({ look, atmosphere }: { look: Look; atmosphere: Atmosphere }) {
  const { geometry, material } = useDisposable(() => {
    const body = [[0, 0.75, 0, 1.4, 0.5, 1.4], [0, 0.25, 0, 2.2, 0.6, 2.2], [0, -0.2, 0, 2.6, 0.35, 2.6]]
    const arms = [[-0.9, -0.9], [0.9, -0.9], [-0.9, 0.9], [0.9, 0.9], [0, 0]].flatMap(([x, z], i) =>
      [0, 1, 2, 3].slice(0, i === 4 ? 4 : 3).map((n) => [x, -0.8 - n * 0.9, z, 0.3 - n * 0.05, 0.9, 0.3 - n * 0.05]))
    const { position, normal } = boxes([...body, ...arms])
    const rng = createRng(911)
    const geometry = new InstancedBufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(position, 3))
    geometry.setAttribute('normal', new BufferAttribute(normal, 3))
    geometry.setAttribute('spot', new InstancedBufferAttribute(Float32Array.from({ length: DRIFTERS * 4 }, rng), 4))
    geometry.instanceCount = DRIFTERS
    const material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: driftersVertex,
      fragmentShader: driftersFragment,
      uniforms: { ...atmosphere.uniforms, uColor: { value: new Color(look.motes) } },
    })
    return { geometry, material }
  }, [look, atmosphere])
  return <mesh geometry={geometry} material={material} frustumCulled={false} />
}
