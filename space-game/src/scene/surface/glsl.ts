/** Shader source shared by everything on a planet's surface. */

export const HEAD = /* glsl */ `
precision highp float;
precision highp int;
uniform float uTime;
uniform vec3 uLight;
uniform vec3 uSun;
uniform vec3 uLightColor;
uniform vec3 uAmbient;
uniform vec3 uZenith;
uniform vec3 uHorizon;
uniform vec3 uHalo;
uniform vec3 uGlow;
uniform float uNight;
uniform float uFog;
uniform float uPixels;
uniform vec3 cameraPosition;

float hash1(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * 0.1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float hash1(vec3 p) {
  p = fract(p * 0.1031);
  p += dot(p, p.zyx + 31.32);
  return fract((p.x + p.y) * p.z);
}
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(
    mix(hash1(i), hash1(i + vec2(1.0, 0.0)), f.x),
    mix(hash1(i + vec2(0.0, 1.0)), hash1(i + 1.0), f.x),
    f.y);
}

/** The colour of the air along the horizon, warmer towards the sun. */
vec3 haze(vec3 dir) {
  float near = max(dot(dir, uSun), 0.0);
  return mix(uHorizon, uHalo, pow(near, 5.0) * 0.5 + pow(near, 40.0) * 0.4);
}
/** How much of something this far away is lost in the air. */
float fade(float dist) {
  float d = dist * uFog;
  return 1.0 - exp(-d * d * d * 1.7);
}
vec3 toScreen(vec3 c) {
  c = max(c, 0.0);
  // A soft shoulder keeps lit snow and lava from clipping flat.
  c = c * (1.0 + c * 0.12) / (1.0 + c * 0.34);
  c *= 1.19;
  return pow(c, vec3(1.0 / 2.2));
}
`

export const VERTEX_HEAD = /* glsl */ `
${HEAD}
uniform mat4 projectionMatrix;
uniform mat4 viewMatrix;
uniform mat4 modelMatrix;
`
