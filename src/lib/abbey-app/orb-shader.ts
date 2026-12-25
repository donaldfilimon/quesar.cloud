/** Abbey's sphere. A WebGL port of the Nebula look in the app's AbbeyOrb.metal. */
export const orbVertex = `
attribute vec2 corner;
void main() { gl_Position = vec4(corner, 0.0, 1.0); }
`;

export const orbFragment = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
uniform float side, t, energy, turn;
uniform vec3 deep, body, light;

float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 cell = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(cell), hash(cell + vec2(1.0, 0.0)), f.x),
             mix(hash(cell + vec2(0.0, 1.0)), hash(cell + vec2(1.0, 1.0)), f.x), f.y);
}
float cloud(vec2 p) {
  float sum = 0.0, part = 0.5;
  for (int i = 0; i < 4; i++) {
    sum += noise(p) * part;
    p = vec2(p.x * 0.8 - p.y * 0.6, p.x * 0.6 + p.y * 0.8) * 2.03 + 7.1;
    part *= 0.5;
  }
  return sum;
}
vec3 nebula(vec3 n) {
  vec2 p = n.xy * (1.5 - 0.45 * n.z);
  vec2 fold = vec2(cloud(p * 1.5 + vec2(t * 0.22, -t * 0.13)), cloud(p * 1.5 + vec2(5.2 - t * 0.17, 1.3 + t * 0.2)));
  float ink = cloud(p * 1.7 + fold * (2.2 + energy) + t * 0.08);
  vec3 color = mix(deep, body, smoothstep(0.22, 0.62, ink));
  color = mix(color, light, smoothstep(0.52, 0.82, ink + fold.x * 0.28) * 0.9);
  float vein = 1.0 - smoothstep(0.0, 0.05, abs(fold.x - fold.y));
  return color + light * vein * (0.12 + 0.3 * energy);
}
void main() {
  vec2 at = (vec2(gl_FragCoord.x, side - gl_FragCoord.y) - side * 0.5) / (side * 0.5);
  float r = length(at), angle = r > 0.0001 ? atan(at.y, at.x) : 0.0;
  float give = 0.006 + 0.012 * energy;
  float edge = 0.76 + give * (sin(angle * 3.0 + t * 1.3) + 0.6 * sin(angle * 5.0 - t * 1.9));
  float soft = 2.5 / side;
  float inside = 1.0 - smoothstep(edge - soft, edge + soft, r);
  vec3 color = vec3(0.0);
  if (inside > 0.0) {
    vec2 flat_ = at / edge;
    float z = sqrt(max(1.0 - dot(flat_, flat_), 0.0));
    color = nebula(vec3(flat_, z));
    color *= 0.72 + 0.34 * z - 0.14 * flat_.y;
    float rim = pow(1.0 - z, 2.6);
    color += mix(body, light, 0.7) * rim * (0.65 + 0.35 * energy);
    float spot = pow(0.5 + 0.5 * cos(angle - t * 2.6), 10.0);
    color += light * spot * rim * 2.2 * turn;
    vec2 pane = (flat_ - vec2(-0.34, -0.46)) * vec2(1.0, 1.55);
    color += exp(-dot(pane, pane) * 11.0) * 0.42;
    color = min(color, 1.0);
  }
  float reach = max(r - edge, 0.0);
  float glow = exp(-reach * 13.0) * (0.26 + 0.2 * energy) * (1.0 - smoothstep(0.86, 1.0, r));
  gl_FragColor = vec4(color * inside + mix(body, light, 0.35) * glow * (1.0 - inside), inside + (1.0 - inside) * glow);
}
`;
