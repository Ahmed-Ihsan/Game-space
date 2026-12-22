import { useEffect, useMemo } from 'react'
import { BufferAttribute, BufferGeometry, Color, GLSL3, LessEqualDepth, RawShaderMaterial, Vector3, Vector4 } from 'three'
import { moonCount, type Planet, type PlanetKind } from '../../game/planets'
import { createRng } from '../../game/rng'
import { planetHasRings, planetRingColor } from '../planetTexture'
import type { Atmosphere } from './atmosphere'
import { HEAD, VERTEX_HEAD } from './glsl'

const vertex = /* glsl */ `
${VERTEX_HEAD}
in vec3 position;
out vec3 vDir;
void main() {
  gl_Position = vec4(position.xy, 1.0, 1.0);
  vec3 view = vec3(position.x / projectionMatrix[0][0], position.y / projectionMatrix[1][1], -1.0);
  vDir = transpose(mat3(viewMatrix)) * view;
}
`

/** What each kind of planet has in its air. Adds to `color`. */
const WEATHER: Record<PlanetKind, string> = {
  // High thin cloud, combed by the wind.
  rocky: /* glsl */ `
    if (dir.y > 0.02) {
      vec2 p = dir.xz / (dir.y + 0.16);
      float n = noise(p * vec2(0.7, 2.1) + vec2(uTime * 0.012, 3.0)) * 0.65 + noise(p * vec2(2.3, 5.2) + uTime * 0.02) * 0.35;
      float cloud = smoothstep(0.52, 0.86, n) * smoothstep(0.02, 0.22, dir.y);
      color = mix(color, mix(uHorizon, uHalo, 0.6) * (1.0 - 0.45 * uNight), cloud * 0.6);
    }`,
  // Curtains of light: the same fold sampled at rising heights.
  ice: /* glsl */ `
    if (dir.y > 0.03) {
      vec3 light = vec3(0.0);
      // Each pixel samples at its own heights, so the layers blur into one curtain.
      float shift = fract(52.9829 * fract(dot(gl_FragCoord.xy, vec2(0.06711, 0.00584))));
      for (int i = 0; i < STEPS; i++) {
        float h = (float(i) + shift) / float(STEPS);
        vec2 p = dir.xz / (dir.y + 0.12) * (1.0 + h * 0.62);
        p.x += noise(p * 0.55 + uTime * 0.03) * 2.6;
        float fold = 1.0 - abs(noise(vec2(p.x * 1.15, p.y * 0.42 - uTime * 0.025)) * 2.0 - 1.0);
        fold = pow(fold, 9.0) * (0.6 + 0.4 * noise(vec2(p.x * 7.0, uTime * 0.6)));
        light += mix(vec3(0.1, 1.0, 0.62), vec3(0.62, 0.2, 1.0), h) * fold * (1.0 - h * 0.75);
      }
      float show = smoothstep(0.06, 0.34, dir.y) * (0.1 + 0.9 * smoothstep(0.3, 0.0, uSun.y));
      color += light * show * 9.0 / float(STEPS);
    }`,
  // Smoke lying in layers, lit from below by the mountain.
  lava: /* glsl */ `
    float az = atan(dir.x, -dir.z);
    vec2 p = vec2(az * 1.7, dir.y * 7.0);
    float n = noise(p + vec2(uTime * 0.015, -uTime * 0.02)) * 0.6 + noise(p * 2.7 + uTime * 0.03) * 0.4;
    float smoke = smoothstep(0.42, 0.78, n) * smoothstep(-0.02, 0.1, dir.y) * smoothstep(0.85, 0.2, dir.y);
    float fire = exp(-az * az * 2.6) * smoothstep(0.75, 0.05, dir.y);
    color = mix(color, uZenith * 0.7 + uGlow * fire * 0.3, smoke * 0.72);
    float plume = smoothstep(0.2 + dir.y * 0.5, 0.0, abs(az + (noise(vec2(dir.y * 5.0 - uTime * 0.12, 1.0)) - 0.5) * 0.42)) * smoothstep(0.3, 0.42, dir.y) * smoothstep(1.0, 0.5, dir.y);
    color = mix(color, uZenith * 0.45 + uGlow * 0.22 * smoothstep(0.75, 0.34, dir.y), plume * 0.75);
    color += uGlow * fire * (0.1 + 0.16 * uNight);`,
  // Bands of ice crystals running round the whole planet.
  gas: /* glsl */ `
    float lat = dir.y * 5.0 + noise(vec2(atan(dir.x, dir.z) * 2.2, dir.y * 3.0) + uTime * 0.02) * 0.8;
    float band = noise(vec2(lat * 1.9, 4.0)) * 0.6 + noise(vec2(lat * 5.3, 9.0)) * 0.4;
    float veil = smoothstep(0.5, 0.68, band) * smoothstep(0.0, 0.12, dir.y) * smoothstep(0.95, 0.35, dir.y);
    color = mix(color, mix(uHorizon, uHalo, 0.5), veil * 0.5);`,
}

const fragment = (weather: string) => /* glsl */ `
${HEAD}
#define MOONS 4
uniform vec4 uMoon[MOONS];
uniform vec3 uMoonColor[MOONS];
uniform vec3 uRing;
uniform vec3 uRingColor;
in vec3 vDir;
out vec4 outColor;

void main() {
  vec3 dir = normalize(vDir);
  float up = max(dir.y, 0.0);
  float air = exp(-up * 4.4);
  vec3 color = mix(uZenith, haze(dir), air);

  // Stars.
  float dark = max(uNight, 0.55 * smoothstep(0.16, -0.05, uSun.y)) * (1.0 - air);
  if (dark > 0.01) {
    vec3 p = dir * 92.0;
    vec3 cell = floor(p);
    float pick = hash1(cell);
    if (pick > 0.982) {
      float d = length(fract(p) - 0.5);
      float twinkle = 0.7 + 0.3 * sin(uTime * (1.0 + pick * 60.0 - 58.0) + pick * 900.0);
      color += mix(vec3(0.75, 0.85, 1.0), vec3(1.0, 0.85, 0.7), fract(pick * 571.0)) * smoothstep(0.42, 0.05, d) * twinkle * dark * 1.5;
    }
  }

  // The rings this planet wears: from the ground, an arch from horizon to horizon.
#ifdef RINGS
  float tilt = dot(dir, uRing);
  if (abs(tilt) < 0.12 && dir.y > 0.0) {
    float r = tilt / 0.24 + 0.5;
    // A few broad bands and two clean gaps read as rings; fine grooves only shimmer.
    float grooves = 0.5 + 0.5 * noise(vec2(r * 13.0, 0.0));
    grooves *= smoothstep(0.012, 0.03, abs(r - 0.36)) * smoothstep(0.03, 0.06, abs(r - 0.68));
    float body = smoothstep(0.0, 0.05, r) * smoothstep(1.0, 0.86, r) * grooves;
    float lit = 0.55 + 0.45 * smoothstep(-0.4, 0.5, dot(dir, uSun));
    color = mix(color, uRingColor * lit * (1.0 - 0.35 * uNight) + uHalo * 0.12, body * (1.0 - air * 0.75) * 0.9);
  }
#endif

  // Its moons, and the nearest world.
  for (int i = 0; i < MOONS; i++) {
    float size = uMoon[i].w;
    if (size <= 0.0) continue;
    vec3 to = uMoon[i].xyz;
    vec3 across = dir - to * dot(dir, to);
    float d = length(across) / size;
    if (d >= 1.0 || dot(dir, to) < 0.0) continue;
    vec3 normal = normalize(across / size - to * sqrt(1.0 - d * d));
    float lit = smoothstep(-0.12, 0.35, dot(normal, normalize(uSun + vec3(0.0, 0.25, 0.0))));
    vec2 ground = normal.xy * 3.4 + float(i) * 7.0;
    float marks = 0.78 + 0.34 * noise(ground) - 0.2 * smoothstep(0.6, 0.72, noise(ground * 2.6 + 3.0));
    vec3 disc = uMoonColor[i] * marks * (0.06 + 0.94 * lit) + uHorizon * 0.05;
    // By day the lit air in front of a moon washes it out.
    float veil = air * 0.75 + 0.24 * (1.0 - uNight) * smoothstep(-0.1, 0.4, uSun.y);
    color = mix(color, mix(disc, color, veil), smoothstep(1.0, 0.965, d) * (0.35 + 0.65 * lit));
  }

  // The sun.
  float toSun = dot(dir, uSun);
  color += uHalo * (smoothstep(0.9982, 0.9988, toSun) * 1.6 + pow(max(toSun, 0.0), 240.0) * 0.5) * smoothstep(-0.12, 0.0, uSun.y);
  ${weather}
  // Below the horizon there is only haze, the colour the land fades to.
  color = mix(color, haze(dir), smoothstep(0.025, -0.01, dir.y));
  // Noise finer than one step of colour, so the gradient shows no bands.
  outColor = vec4(toScreen(color) + (hash1(gl_FragCoord.xy) - 0.5) / 180.0, 1.0);
}
`

const MOON_PAINT = ['#e8dfd2', '#b9c4d8', '#d8b9a4']
const WORLD_PAINT: Record<PlanetKind, string> = { rocky: '#c48a62', gas: '#eab36a', ice: '#a9d6ee', lava: '#d2563a' }

/** Moons spread to the left and right of the landmark, high enough to clear the land. */
function placeMoons(planet: Planet, planets: readonly Planet[]) {
  const rng = createRng(planet.seed ^ 0x6d6f6f6e)
  const spots = Array.from({ length: 4 }, () => new Vector4())
  const colors = Array.from({ length: 4 }, () => new Color())
  const put = (i: number, turn: number, height: number, size: number, color: string) => {
    const flat = Math.sqrt(1 - height * height)
    spots[i].set(Math.sin(turn) * flat, height, -Math.cos(turn) * flat, size)
    colors[i].set(color)
  }
  const side = rng() < 0.5 ? -1 : 1
  for (let i = 0; i < moonCount(planet); i += 1) {
    const turn = side * (i === 0 ? 0.42 + rng() * 0.22 : -0.5 - i * 0.55 - rng() * 0.4)
    put(i, turn, 0.3 + rng() * 0.2 + i * 0.05, i === 0 ? 0.105 + rng() * 0.05 : 0.025 + rng() * 0.03, MOON_PAINT[i])
  }
  let nearest: Planet | null = null
  for (const other of planets) {
    if (other.id === planet.id || other.destroyed) continue
    if (!nearest || other.position.distanceTo(planet.position) < nearest.position.distanceTo(planet.position)) nearest = other
  }
  if (nearest) put(3, side * -(0.3 + rng() * 0.3), 0.36 + rng() * 0.12, 0.038 + nearest.radius / 2200, WORLD_PAINT[nearest.kind])
  return { spots, colors }
}

export function SurfaceSky({ planet, planets, atmosphere, steps }: {
  planet: Planet
  planets: readonly Planet[]
  atmosphere: Atmosphere
  steps: number
}) {
  const { geometry, material } = useMemo(() => {
    // One triangle that covers the screen, drawn last so hidden sky costs nothing.
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array([-1, -1, 0, 3, -1, 0, -1, 3, 0]), 3))
    const { spots, colors } = placeMoons(planet, planets)
    const rng = createRng(planet.seed ^ 0x72696e67)
    const defines: Record<string, number> = { STEPS: steps }
    if (planetHasRings(planet.kind)) defines.RINGS = 1
    const material = new RawShaderMaterial({
      glslVersion: GLSL3,
      vertexShader: vertex,
      fragmentShader: fragment(WEATHER[planet.kind]),
      defines,
      depthWrite: false,
      depthFunc: LessEqualDepth,
      uniforms: {
        ...atmosphere.uniforms,
        uMoon: { value: spots },
        uMoonColor: { value: colors },
        uRing: { value: new Vector3((rng() < 0.5 ? -1 : 1) * (0.25 + rng() * 0.3), 0.86, 0.46).normalize() },
        uRingColor: { value: new Color(planetRingColor(planet.kind)) },
      },
    })
    return { geometry, material }
  }, [planet, planets, atmosphere, steps])
  useEffect(() => () => {
    geometry.dispose()
    material.dispose()
  }, [geometry, material])
  return <mesh geometry={geometry} material={material} frustumCulled={false} renderOrder={10} />
}
