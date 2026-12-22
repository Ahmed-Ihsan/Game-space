import type { ViewId } from '../../game/cabin/views'

/**
 * Skies drawn entirely in a shader: `sky(d)` returns the colour in direction
 * `d`, with -z ahead of the ship and +y up through the dome.
 */
export type VistaId = Exclude<ViewId, 'here' | 'tour'>
/** `deep` is the sky behind the real planets. */
export type SkyId = VistaId | 'deep'

const NOISE = /* glsl */ `
  float hash(vec3 p) {
    p = fract(p * 0.3183099 + 0.1);
    p *= 17.0;
    return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
  }
  float noise(vec3 p) {
    vec3 i = floor(p);
    vec3 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y),
      mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y),
      f.z);
  }
  float fbm(vec3 p) {
    float sum = 0.0;
    float size = 0.5;
    for (int i = 0; i < 5; i++) {
      sum += size * noise(p);
      p = p * 2.03 + 11.3;
      size *= 0.5;
    }
    return sum;
  }
  vec3 stars(vec3 d, float scale, float share) {
    vec3 p = d * scale;
    vec3 cell = floor(p);
    float chosen = step(1.0 - share, hash(cell + 3.7));
    vec3 at = cell + 0.3 + 0.4 * vec3(hash(cell + 1.1), hash(cell + 5.2), hash(cell + 9.4));
    float glow = smoothstep(0.32, 0.0, length(p - at)) * (0.35 + 0.65 * hash(cell + 7.9));
    vec3 tint = mix(vec3(1.0, 0.82, 0.62), vec3(0.72, 0.84, 1.0), hash(cell + 2.6));
    return tint * glow * glow * chosen;
  }
`

const BLACK_HOLE = /* glsl */ `
  // Lengths are in units of the horizon's radius.
  const float INNER = 2.7;
  const float OUTER = 9.5;

  vec4 disc(vec3 p, vec3 v) {
    float r = length(p.xz);
    if (r < INNER || r > OUTER) return vec4(0.0);
    float angle = atan(p.z, p.x);
    float turn = uTime * 2.2 / pow(r, 1.5);
    vec3 q = vec3(cos(angle + turn) * r, r * 2.4, sin(angle + turn) * r);
    float gas = fbm(q * vec3(0.55, 1.3, 0.55)) * 1.5;
    gas *= 0.65 + 0.35 * sin(r * 5.0 + fbm(q * 0.4) * 9.0);
    float heat = 1.0 - (r - INNER) / (OUTER - INNER);
    vec3 color = mix(vec3(0.75, 0.13, 0.02), vec3(1.0, 0.55, 0.16), smoothstep(0.1, 0.6, heat));
    color = mix(color, vec3(1.0, 0.94, 0.82), smoothstep(0.6, 1.0, heat));
    // Gas coming toward us is brighter than gas going away.
    vec3 flow = normalize(vec3(p.z, 0.0, -p.x));
    float beam = pow(1.0 + 0.55 * dot(flow, -v), 3.0);
    float edge = smoothstep(INNER, INNER + 0.4, r) * smoothstep(OUTER, OUTER - 3.5, r);
    float density = clamp(gas * edge * 1.3, 0.0, 1.0);
    return vec4(color * beam * (0.6 + heat * 2.0) * density, density * 0.9);
  }

  vec3 sky(vec3 d) {
    // The hole sits ahead and a little up, with its disc tipped toward us.
    vec3 p = -normalize(vec3(-0.12, 0.10, -1.0)) * 15.0;
    float c = cos(0.13);
    float s = sin(0.13);
    float lift = 0.38;
    mat3 tip = mat3(1.0, 0.0, 0.0, 0.0, cos(lift - 0.2), sin(lift - 0.2), 0.0, -sin(lift - 0.2), cos(lift - 0.2));
    mat3 roll = mat3(c, s, 0.0, -s, c, 0.0, 0.0, 0.0, 1.0);
    p = roll * tip * p;
    vec3 v = roll * tip * d;
    vec3 spin = cross(p, v);
    float h2 = dot(spin, spin);

    vec3 color = vec3(0.0);
    float through = 1.0;
    bool fell = false;
    // A ray that passes far from the hole hardly bends.
    if (h2 < 400.0) {
      for (int i = 0; i < 90; i++) {
        float r = length(p);
        if (r < 1.02) { fell = true; break; }
        if (r > 17.0 && dot(p, v) > 0.0) break;
        float dt = clamp(r * 0.11, 0.05, 1.2);
        vec3 next = p + v * dt;
        if (p.y * next.y < 0.0) {
          vec4 hit = disc(mix(p, next, p.y / (p.y - next.y)), normalize(v));
          color += hit.rgb * through;
          through *= 1.0 - hit.a;
        }
        p = next;
        v += -1.5 * h2 * p / pow(length(p), 5.0) * dt;
      }
    }
    if (!fell) {
      vec3 out_ = normalize(v);
      vec3 haze = vec3(0.10, 0.045, 0.02) * pow(fbm(out_ * 2.4 + 4.0), 2.0) * 2.0 + vec3(0.012, 0.018, 0.05);
      color += (haze + stars(out_, 90.0, 0.10) + stars(out_, 210.0, 0.06) * 0.6) * through;
    }
    return color;
  }
`

const NURSERY = /* glsl */ `
  vec3 newborn(vec3 d, vec3 at, vec3 tint, float size) {
    at = normalize(at);
    float away = acos(clamp(dot(d, at), -1.0, 1.0));
    if (away > 0.6) return vec3(0.0);
    vec3 side = normalize(cross(at, vec3(0.0, 1.0, 0.0)));
    vec3 up = cross(side, at);
    vec2 q = vec2(dot(d, side), dot(d, up)) / size;
    float core = 0.0016 / (away * away / (size * size) * 0.02 + 0.0009);
    float spikes = exp(-abs(q.x) * 60.0) * exp(-abs(q.y) * 7.0) + exp(-abs(q.y) * 60.0) * exp(-abs(q.x) * 7.0);
    return tint * (core * 0.55 + spikes * 1.1) * smoothstep(0.6, 0.1, away);
  }

  vec3 sky(vec3 d) {
    vec3 p = d * 2.1 + vec3(3.1, 0.4, 1.7);
    vec3 drift = vec3(fbm(p + 1.7), fbm(p * 1.1 + 8.3), 0.0);
    float gas = fbm(p * 1.25 + drift * 2.1);
    float veil = fbm(p * 2.6 - drift * 1.4 + 5.0);
    // Columns of dust stand up from below, dark against the glow behind them.
    float column = fbm(vec3(p.x * 2.4, p.y * 0.75, p.z * 2.4) + drift * 0.8 + 20.0);
    float dust = smoothstep(0.5, 0.68, column + 0.12 - d.y * 0.28);
    float rim = smoothstep(0.43, 0.52, column + 0.12 - d.y * 0.28) * (1.0 - dust);

    float glow = smoothstep(0.32, 0.85, gas);
    vec3 teal = vec3(0.10, 0.62, 0.70);
    vec3 amber = vec3(0.95, 0.46, 0.15);
    vec3 rose = vec3(0.72, 0.16, 0.24);
    vec3 color = mix(teal, amber, smoothstep(0.38, 0.66, veil));
    color = mix(color, rose, smoothstep(0.52, 0.75, fbm(p * 0.8 + 14.0)) * 0.7);
    color *= color * (glow * glow * 1.5 + 0.05);
    color += vec3(1.0, 0.86, 0.66) * pow(glow, 7.0) * 0.45;
    color += (stars(d, 80.0, 0.14) + stars(d, 190.0, 0.12) * 0.7) * (1.0 - dust);
    color = mix(color, vec3(0.045, 0.018, 0.014), dust * 0.93);
    color += amber * rim * 0.5 * (0.4 + glow);

    color += newborn(d, vec3(-0.28, 0.30, -1.0), vec3(0.72, 0.86, 1.0), 1.0);
    color += newborn(d, vec3(0.45, 0.62, -0.7), vec3(1.0, 0.86, 0.66), 0.7);
    color += newborn(d, vec3(0.15, 1.0, 0.2), vec3(0.74, 0.88, 1.0), 0.85);
    color += newborn(d, vec3(1.0, 0.12, 0.2), vec3(1.0, 0.78, 0.6), 0.9);
    color += newborn(d, vec3(0.3, 0.16, 1.0), vec3(0.76, 0.88, 1.0), 0.8);
    color += newborn(d, vec3(-0.5, -0.8, -0.1), vec3(1.0, 0.82, 0.7), 0.6);
    return color;
  }
`

const AURORA = /* glsl */ `
  const float GROUND = 200.0;
  const float HEIGHT = 2.2;

  vec3 surface(vec3 p) {
    float land = smoothstep(0.42, 0.5, fbm(p * 0.35 + 7.0));
    float cloud = smoothstep(0.52, 0.85, fbm(p * vec3(0.5, 0.5, 0.3) + uTime * 0.01));
    vec3 color = mix(vec3(0.008, 0.022, 0.055), vec3(0.016, 0.024, 0.03), land);
    float towns = smoothstep(0.42, 0.7, fbm(p * 1.4 + 31.0)) * land;
    float street = pow(noise(p * 24.0), 5.0) + 0.8 * pow(noise(p * 61.0), 6.0);
    color += vec3(1.0, 0.66, 0.28) * towns * street * 7.0;
    color = mix(color, vec3(0.05, 0.085, 0.12), cloud * 0.75);
    // The aurora lights the ground beneath it.
    return color + vec3(0.004, 0.03, 0.02) * (0.2 + cloud);
  }

  vec3 curtains(vec3 eye, vec3 center, vec3 d, float reach) {
    vec3 sum = vec3(0.0);
    float t = 0.5 + hash(d * 311.0) * 0.16;
    float gap = 0.16;
    for (int i = 0; i < 26; i++) {
      if (t > reach) break;
      vec3 p = eye + d * t;
      float up = length(p - center) - GROUND;
      // Once out of the glowing layer, a ray that is climbing or falling away stays out.
      if (d.y > 0.0 ? up > 7.5 : up < 1.0) break;
      if (up > 1.0) {
        vec3 q = vec3(p.x * 0.10, uTime * 0.018, p.z * 0.17);
        float bend = noise(q * 2.0) * 1.6;
        float fold = abs(noise(q + vec3(bend, 0.0, bend * 0.6)) * 2.0 - 1.0);
        float sheet = pow(1.0 - fold, 16.0);
        if (sheet > 0.01) {
          float rays = 0.55 + 0.45 * noise(vec3(p.x * 3.1, uTime * 0.25, p.z * 3.1));
          float rise = smoothstep(1.0, 1.7, up) * exp(-(up - 1.7) * 0.55);
          vec3 tint = mix(vec3(0.12, 1.0, 0.52), vec3(0.62, 0.16, 0.86), smoothstep(2.4, 5.5, up));
          sum += tint * sheet * rays * rise * gap;
        }
      }
      t += gap;
      gap *= 1.15;
    }
    return sum;
  }

  vec3 sky(vec3 d) {
    vec3 center = vec3(0.0, -(GROUND + HEIGHT), 0.0);
    float along = dot(center, d);
    float miss2 = dot(center, center) - along * along;
    bool below = along > 0.0 && miss2 < GROUND * GROUND;
    float reach = below ? along - sqrt(GROUND * GROUND - miss2) : 60.0;

    // Air glows in a thin line along the horizon, and dawn is coming up ahead.
    float horizon = -acos(GROUND / (GROUND + HEIGHT));
    float over = asin(d.y) - horizon;
    float dawn = pow(max(dot(normalize(d.xz), normalize(vec2(0.35, -1.0))), 0.0), 9.0);
    vec3 air = vec3(0.10, 0.42, 0.42) * exp(-abs(over - 0.02) * 60.0) * 0.7;
    air += mix(vec3(0.02, 0.09, 0.2), vec3(1.0, 0.42, 0.13), dawn) * exp(-max(over, 0.0) * 17.0) * (0.35 + dawn * 1.5);
    air *= below ? exp(over * 40.0) : 1.0;

    // Too far off to make anything out, the ground is dark.
    vec3 color = below
      ? reach > 48.0 ? vec3(0.0) : surface(d * reach + vec3(uTime * 0.05, 0.0, -uTime * 0.12)) * smoothstep(48.0, 8.0, reach)
      : stars(d, 90.0, 0.13) + stars(d, 200.0, 0.10) * 0.6 + vec3(0.006, 0.012, 0.03);
    return color + air + curtains(vec3(0.0), center, d, reach) * 0.62;
  }
`

const DEEP = /* glsl */ `
  // The galaxy we are inside, edge on: a pale band split by dust.
  vec3 sky(vec3 d) {
    float off = dot(d, normalize(vec3(0.35, 0.8, 0.45)));
    float ragged = off + (fbm(d * 2.6 + 3.0) - 0.5) * 0.22;
    float band = exp(-ragged * ragged * 26.0);
    float dust = smoothstep(0.42, 0.62, fbm(d * 5.0 + 9.0)) * exp(-ragged * ragged * 90.0);
    float core = pow(max(dot(d, normalize(vec3(-0.55, 0.62, -0.68))), 0.0), 3.0);
    vec3 light = mix(vec3(0.10, 0.13, 0.26), vec3(0.62, 0.40, 0.26), core) * band * (0.35 + 0.5 * fbm(d * 9.0));
    vec3 grains = stars(d, 160.0, 0.05 + band * 0.4) * 0.5 + stars(d, 300.0, band * 0.5) * 0.4;
    return vec3(0.010, 0.008, 0.028) + light * (1.0 - dust * 0.85) + grains * (1.0 - dust * 0.7);
  }
`

const SKIES: Record<SkyId, string> = { deep: DEEP, blackhole: BLACK_HOLE, nursery: NURSERY, aurora: AURORA }

export const vistaVertex = /* glsl */ `
  varying vec3 vDirection;
  void main() {
    vDirection = position;
    gl_Position = projectionMatrix * mat4(mat3(viewMatrix)) * vec4(position, 1.0);
    // As far off as anything can be, so walls already drawn hide it.
    gl_Position.z = gl_Position.w;
  }
`

export const vistaFragment = (id: SkyId) => /* glsl */ `
  uniform float uTime;
  varying vec3 vDirection;
  ${NOISE}
  ${SKIES[id]}
  void main() {
    gl_FragColor = vec4(sky(normalize(vDirection)), 1.0);
    #include <tonemapping_fragment>
    #include <colorspace_fragment>
  }
`
