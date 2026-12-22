import { Color, GLSL3, RawShaderMaterial, type IUniform } from 'three'
import { FACE_NORMALS } from '../../game/voxelMesh'
import { ALL_TYPES, LIGHT_LEVELS, TYPE_INDEX, isOre, type BlockType } from '../../game/voxelTypes'
import { blockColor, type Look } from '../../game/worlds/looks'
import { HEAD, VERTEX_HEAD } from './glsl'

const COUNT = ALL_TYPES.length

/** How much a block shines by itself. */
const SHINE: Partial<Record<BlockType, number>> = {
  lava: 1, glowstone: 1, glowice: 1, crystal: 0.62, bladder: 0.5, diamond: 0.4, emerald: 0.4, ruby: 0.5,
}
/** A block whose sides show something else under its top layer. */
const UNDER: Partial<Record<BlockType, BlockType>> = { grass: 'dirt', snow: 'ice', ash: 'basalt', sulphur: 'basalt' }

/** Ore shows as flecks in this rock, whichever the planet is made of. */
const hostRock = (look: Look): BlockType => (look.blocks.basalt ? 'basalt' : look.blocks.frozen ? 'frozen' : 'stone')

const id = (type: BlockType) => `${TYPE_INDEX[type]}`

const vertex = /* glsl */ `
${VERTEX_HEAD}
uniform vec4 uBlock[${COUNT}];
uniform vec3 uUnder[${COUNT}];
in vec4 position;
in vec4 surface;
out vec3 vPos;
out vec3 vLight;
flat out vec3 vNormal;
flat out vec4 vBlock;
flat out vec3 vUnder;
flat out int vType;

const vec3 NORMALS[6] = vec3[6](${FACE_NORMALS.map((n) => `vec3(${n.map((v) => v.toFixed(1)).join(', ')})`).join(', ')});

void main() {
  int face = int(position.w + 0.5);
  vType = int(surface.x + 0.5);
  vNormal = NORMALS[face];
  vBlock = uBlock[vType];
  vUnder = uUnder[vType];
  vPos = position.xyz;
  vec3 at = vPos;

  int packed = int(surface.y + 0.5);
  float shade = float(packed & 3) / 3.0;
  int corner = packed >> 2;
  if (corner < 4) {
    // Joined faces meet at uneven corners, and rounding would let the sky
    // through the seam. Growing each by a hair of a pixel closes it.
    float hair = distance(vPos, cameraPosition) / uPixels * 0.35;
    vec2 grow = vec2(corner & 1, corner >> 1) * 2.0 - 1.0;
    at += hair * (face < 2 ? vec3(0.0, grow.y, grow.x) : face < 4 ? vec3(grow.x, 0.0, grow.y) : vec3(grow, 0.0));
  }
  float day = surface.z / 15.0;
  float lamp = surface.w / 15.0;
  // The sky lights tops most; the two pairs of sides differ so corners read.
  float facing = face == 2 ? 1.0 : face == 3 ? 0.5 : face < 2 ? 0.74 : 0.84;
  float sun = max(dot(vNormal, uLight), 0.0);
  vLight = vec3(
    facing * (0.12 + 0.88 * day * day) * (0.42 + 0.58 * shade),
    sun * smoothstep(0.45, 0.95, day) * (0.55 + 0.45 * shade),
    lamp * lamp * 1.25 * (0.5 + 0.5 * shade));
  gl_Position = projectionMatrix * viewMatrix * vec4(at, 1.0);
}
`

const fragment = /* glsl */ `
${HEAD}
in vec3 vPos;
in vec3 vLight;
flat in vec3 vNormal;
flat in vec4 vBlock;
flat in vec3 vUnder;
flat in int vType;
out vec4 outColor;

void main() {
  vec3 toPixel = vPos - cameraPosition;
  float dist = length(toPixel);
  vec3 dir = toPixel / dist;
  vec3 inside = vPos - vNormal * 0.02;
  vec3 cell = floor(inside);
  float near = 1.0 - smoothstep(14.0, 40.0, dist);
  // Position on the face, with height as the second axis on walls.
  vec2 face = abs(vNormal.y) > 0.5 ? inside.xz : vec2(inside.x + inside.z, inside.y);

  vec3 color = vBlock.rgb;
  float shine = vBlock.a;
  float side = 1.0 - abs(vNormal.y);
  if (vType >= ${id('coal')} && vType <= ${id('ruby')}) {
    // Flecks of ore in the planet's own rock.
    vec2 fleck = floor(face * 5.0);
    vec2 within = abs(fract(face) - 0.5);
    float ore = step(0.42, hash1(fleck + cell.y * 3.0)) * step(max(within.x, within.y), 0.4);
    color = mix(vUnder, color, ore * 0.8);
    shine *= ore;
  } else if (vUnder.r >= 0.0 && vNormal.y < 0.5) {
    float lip = 0.6 + 0.3 * hash1(floor(vec2(face.x * 6.0, cell.y)));
    if (fract(inside.y) < lip) color = vUnder;
  }
  color *= 0.9 + 0.2 * hash1(cell);
#ifdef GRAIN
  if (near > 0.0) {
    vec2 texel = floor(face * 8.0);
    color *= 1.0 + (hash1(texel + cell.y * 17.0 * side) - 0.5) * 0.17 * near;
  }
#endif

  vec3 lit = color * (uAmbient * vLight.x + uLightColor * vLight.y + uGlow * vLight.z);

  if (vType == ${id('lava')}) {
    // Dark crust drifting over a bright flow. On walls it falls.
    vec2 flow = side > 0.5 ? vec2(face.x, face.y + uTime * 1.6) : face + uTime * vec2(0.13, 0.21);
    vec2 q = floor(flow * 5.0) / 5.0;
    if (side > 0.5) q.x *= 2.6;
    float n = noise(q * 0.7 + noise(q * 0.33 + uTime * 0.05) * 2.0) * 0.7 + noise(q * 1.9) * 0.3;
    float hot = smoothstep(0.3, 0.8, n);
    // From cold crust, through the lava's own colour, to a pale hot thread.
    vec3 core = color + vec3(0.5, 0.42, 0.16) + color.b * vec3(-0.35, 0.05, 0.6);
    lit = mix(color * 0.2, color * 1.15, smoothstep(0.0, 0.42, hot));
    lit = mix(lit, core, smoothstep(0.5, 1.0, hot));
  } else if (vType == ${id('ice')} || vType == ${id('frozen')}) {
    // Looked at sideways, ice shows the sky; looked into, it shows its own depth.
    float skim = 1.0 - abs(dot(dir, vNormal));
    vec2 fault = floor((face + vec2(face.y, -face.x) * 0.35) * 1.5);
    lit *= 0.86 + 0.28 * hash1(fault);
    lit += mix(uZenith, uHorizon, 0.55) * skim * skim * skim * 0.42 * vLight.x;
  } else if (vType == ${id('bladder')}) {
    float breath = 0.75 + 0.25 * sin(uTime * 0.9 + cell.y * 0.25);
    lit += color * shine * breath * (0.45 + 0.9 * uNight);
  } else if (vType == ${id('glowice')}) {
    float pulse = 0.72 + 0.28 * sin(uTime * 0.8 - (cell.x + cell.z) * 0.22);
    lit += color * pulse * (0.55 + 0.5 * uNight);
  } else if (shine > 0.0) {
    lit += color * shine * (0.6 + 0.5 * uNight);
  }

  color = mix(lit, haze(dir), fade(dist));
  outColor = vec4(toScreen(color), 1.0);
}
`

const waterVertex = /* glsl */ `
${VERTEX_HEAD}
in vec4 position;
in vec4 surface;
out vec3 vPos;
out float vDay;
flat out float vTop;
void main() {
  vPos = position.xyz;
  vTop = position.w == 2.0 ? 1.0 : 0.0;
  vPos.y -= 0.14 * vTop;
  vDay = surface.z / 15.0;
  gl_Position = projectionMatrix * viewMatrix * vec4(vPos, 1.0);
}
`

const waterFragment = /* glsl */ `
${HEAD}
uniform vec3 uWater;
in vec3 vPos;
in float vDay;
flat in float vTop;
out vec4 outColor;
void main() {
  vec3 toPixel = vPos - cameraPosition;
  float dist = length(toPixel);
  vec3 dir = toPixel / dist;
  vec2 q = floor(vPos.xz * 4.0) / 4.0;
  float ripple = noise(q * vec2(0.9, 1.7) + vec2(uTime * 0.5, -uTime * 0.32)) + noise(q * 2.3 - uTime * 0.4) * 0.5;
  vec3 light = uAmbient + uLightColor * max(uLight.y, 0.0);
  vec3 color = uWater * light * (0.72 + 0.4 * ripple) * (0.3 + 0.7 * vDay);

  // The flatter you look across it, the more it is a mirror.
  float skim = pow(1.0 - abs(dir.y), 3.0) * vTop;
  vec3 up = vec3(dir.x, abs(dir.y), dir.z);
  vec3 mirror = mix(haze(up), uZenith, clamp(up.y * 1.7, 0.0, 1.0));
  color = mix(color, mirror, skim * 0.72);
  float glint = step(1.16, ripple) * pow(max(dot(up, uLight), 0.0), 6.0);
  color += uHalo * glint * 1.4;
  color = mix(color, haze(dir), fade(dist));
  outColor = vec4(toScreen(color), mix(0.66, 0.95, skim));
}
`

type Uniforms = Record<string, IUniform>

/** Everything solid on a planet shares this one material, so it draws in a handful of calls. */
export function terrainMaterial(look: Look, shared: Uniforms, grain: boolean): RawShaderMaterial {
  const block = new Float32Array(COUNT * 4)
  const under = new Float32Array(COUNT * 3).fill(-1)
  const color = new Color()
  ALL_TYPES.forEach((type, i) => {
    color.set(blockColor(look, type)).toArray(block, i * 4)
    block[i * 4 + 3] = SHINE[type] ?? (LIGHT_LEVELS[type] ? 0.4 : 0)
    const beneath = isOre(type) ? hostRock(look) : UNDER[type]
    if (beneath) color.set(blockColor(look, beneath)).toArray(under, i * 3)
  })
  return new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: vertex,
    fragmentShader: fragment,
    defines: grain ? { GRAIN: 1 } : {},
    uniforms: { ...shared, uBlock: { value: block }, uUnder: { value: under } },
  })
}

export function waterMaterial(look: Look, shared: Uniforms): RawShaderMaterial {
  return new RawShaderMaterial({
    glslVersion: GLSL3,
    vertexShader: waterVertex,
    fragmentShader: waterFragment,
    transparent: true,
    depthWrite: false,
    uniforms: { ...shared, uWater: { value: new Color(blockColor(look, 'water')) } },
  })
}
