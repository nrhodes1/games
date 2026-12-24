// "Deep Sleep": one long dream with four places in it, one for the lobby and one per game.
// The ground is always slightly rolled up, like a tiny planet. To change places it curls
// right over the sky, then unrolls as somewhere else. That bending happens on the GPU:
// every material's vertex shader is patched to wrap the world around a cylinder.
import * as T from './vendor/three.js';
import { COLORS, paint } from './shared.js';

const { sin, cos, abs, max, min, PI, floor } = Math;
const V = (x, y, z) => new T.Vector3(x, y, z);
const TAU = PI * 2;
let seed = 11;
const rand = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; }; // same dream every time
const between = (a, b) => a + (b - a) * rand();
const pickOf = (a) => a[floor(rand() * a.length)];
const smooth = (a, b, x) => { const t = min(1, max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
const wrap = (x, n) => ((x % n) + n) % n;
const range = (n) => Array.from({ length: n }, (_, i) => i);

// Everything is painted from this one box of colours.
const C = { ink: '#1a1033', cream: '#fff0d2', coral: '#ff5a4d', pink: '#ff8fb0', butter: '#ffc83d', mint: '#4fd6a8', teal: '#0f9aa0', blue: '#2f6bff', plum: '#7a2f8f', orange: '#ff8a2b', lime: '#b6dc3c' };
const PLACES = {
  lobby: { top: '#0b2f6b', mid: '#ff5f7c', low: '#ffb25e', ground: '#ff9db0', sun: '#ffdca8', fill: '#5f7dff' },
  telephone: { top: '#0a7f8f', mid: '#ffae2e', low: '#ffd75e', ground: '#ff8a5c', sun: '#fff0c4', fill: '#38c6c0' },
  franken: { top: '#24104f', mid: '#0d9c86', low: '#b9e04a', ground: '#7a4fc0', sun: '#eaff9e', fill: '#a45cff' },
  brawl: { top: '#5a1246', mid: '#ff4527', low: '#ffb02e', ground: '#ff7a2e', sun: '#ffe0a0', fill: '#ff4f9a' },
};

/* ---------- bending ---------- */
const shared = { uK: { value: 0.015 }, uS: { value: 0 }, uT: { value: 0 }, uCam: { value: 9 } };
const WARP = `
uniform float uK; uniform float uS; uniform float uT; uniform float uCam; uniform float uJelly; uniform float uBob;
vec3 bend(vec3 p) {
  p += uJelly * vec3(sin(p.y * 1.7 + p.z + uT * 1.6), sin(p.x * 1.4 + uT * 1.9), sin(p.y * 1.5 + p.x + uT * 1.3));
  float z = uCam - p.z;
  float k = abs(uK) < 0.0005 ? 0.0005 : uK;
  float r = 1.0 / k, a = z * k;
  vec3 q = vec3(p.x, (p.y + r) * cos(a) - r, uCam - (p.y + r) * sin(a));
  float s = uS * z * 0.02; // and a lazy twist
  q.xy = mat2(cos(s), sin(s), -sin(s), cos(s)) * q.xy;
  return q;
}`;
function patch(mat, { jelly = 0, bob = 0 } = {}) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { uJelly: { value: jelly }, uBob: { value: bob } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${WARP}`)
      .replace('#include <project_vertex>', `
vec4 wp = vec4(transformed, 1.0);
vec3 n0 = vec3(0.0, 1.0, 0.0);
#ifdef STANDARD
  n0 = objectNormal;
#endif
#ifdef USE_INSTANCING
  wp = instanceMatrix * wp; n0 = mat3(instanceMatrix) * n0;
  wp.y += uBob * sin(uT * 0.9 + instanceMatrix[3].x * 0.7 + instanceMatrix[3].z * 0.5);
#endif
wp = modelMatrix * wp;
vec3 bent = bend(wp.xyz);
vec4 mvPosition = viewMatrix * vec4(bent, 1.0);
gl_Position = projectionMatrix * mvPosition;
#ifdef STANDARD
  n0 = normalize(mat3(modelMatrix) * n0);
  vec3 t0 = normalize(abs(n0.y) < 0.9 ? cross(n0, vec3(0.0, 1.0, 0.0)) : cross(n0, vec3(1.0, 0.0, 0.0)));
  vec3 b0 = cross(n0, t0);
  vec3 n1 = normalize(cross(bend(wp.xyz + t0 * 0.04) - bent, bend(wp.xyz + b0 * 0.04) - bent));
  vNormal = normalize(mat3(viewMatrix) * (dot(n1, n0) < 0.0 && uK < 0.06 && uK > -0.06 ? -n1 : n1));
#endif`)
      .replace('#include <worldpos_vertex>', '#if defined(USE_ENVMAP) || defined(DISTANCE) || defined(USE_SHADOWMAP) || defined(USE_TRANSMISSION) || NUM_SPOT_LIGHT_COORDS > 0\nvec4 worldPosition = vec4(bent, 1.0);\n#endif');
    // A soft glow round the edges makes everything look like lit-up vinyl.
    if (!mat.isMeshDepthMaterial) s.fragmentShader = s.fragmentShader.replace('#include <clipping_planes_fragment>', 'if (vViewPosition.z < 2.6) discard; // nothing gets to sit on the lens\n#include <clipping_planes_fragment>').replace('#include <opaque_fragment>', '#ifdef STANDARD\nfloat rim = pow(1.0 - clamp(dot(normalize(vNormal), normalize(vViewPosition)), 0.0, 1.0), 3.0);\noutgoingLight += rim * (diffuseColor.rgb * 0.55 + vec3(0.10, 0.07, 0.12));\n#endif\n#include <opaque_fragment>');
  };
  mat.customProgramCacheKey = () => (mat.isMeshDepthMaterial ? 'dream-depth' : 'dream');
  return mat;
}

/* ---------- painted textures ---------- */
function picture(w, h, draw, repeat) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c); t.colorSpace = T.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
const stripes = (a, b, n = 6, repeat = [1, 1]) => picture(256, 256, (g) => { g.fillStyle = a; g.fillRect(0, 0, 256, 256); g.fillStyle = b; for (let i = 0; i < n; i++) g.fillRect(0, i * 256 / n, 256, 128 / n); }, repeat);
const spots = (a, b, n = 4, repeat = [1, 1]) => picture(256, 256, (g) => { g.fillStyle = a; g.fillRect(0, 0, 256, 256); g.fillStyle = b; const s = 256 / n; for (let y = 0; y < n; y++) for (let x = 0; x <= n; x++) { g.beginPath(); g.arc((x + (y % 2) / 2) * s, (y + 0.5) * s, s * 0.27, 0, 7); g.fill(); } }, repeat);
const letterTex = (l, bg) => picture(128, 128, (g) => { g.fillStyle = bg; g.fillRect(0, 0, 128, 128); g.fillStyle = C.cream; g.beginPath(); g.roundRect(13, 13, 102, 102, 22); g.fill(); g.fillStyle = C.ink; g.font = '800 88px Baloo, sans-serif'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.fillText(l, 64, 72); });

export function startDream(host, { still, onGiveUp, keep } = {}) {
  const canvas = document.createElement('canvas'); canvas.className = 'dream-canvas';
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); // throws without WebGL
  host.append(canvas);
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.92;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(), cam = new T.PerspectiveCamera(58, 16 / 9, 0.1, 200);
  const depth = patch(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }));

  /* sky: a big glowing gradient with slow marbled swirls */
  const skyU = { top: { value: new T.Color() }, mid: { value: new T.Color() }, low: { value: new T.Color() }, t: shared.uT, heat: { value: 0 }, flash: { value: 0 } };
  const sky = new T.Mesh(new T.SphereGeometry(90, 32, 24), new T.ShaderMaterial({ side: T.BackSide, depthWrite: false, uniforms: skyU,
    vertexShader: 'varying vec3 vP; void main() { vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }',
    fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 low; uniform float t; uniform float heat; uniform float flash; varying vec3 vP;
void main() {
  vec3 p = vP * 3.2; float a = t * 0.07;
  for (int i = 0; i < 4; i++) { p += 0.62 * sin(p.yzx * 1.35 + a + float(i) * 1.7); }
  float swirl = sin(p.x * 1.5 + p.y) * 0.5 + 0.5;
  float h = clamp(vP.y * 1.25 + (swirl - 0.5) * 0.34 + 0.05, 0.0, 1.0);
  vec3 c = mix(low, mid, smoothstep(0.0, 0.30, h)); c = mix(c, top, smoothstep(0.24, 0.82, h));
  float band = smoothstep(0.47, 0.5, fract(swirl * 5.0)) * (1.0 - smoothstep(0.5, 0.86, fract(swirl * 5.0)));
  c += band * 0.09 * mix(mid, low, 0.5);
  vec2 g = vec2(atan(vP.x, -vP.z) * 26.0, vP.y * 26.0), id = floor(g), f = fract(g) - 0.5;
  float n = fract(sin(dot(id, vec2(12.9, 78.2))) * 43758.5);
  c += step(0.86, n) * smoothstep(0.12, 0.0, length(f)) * smoothstep(0.35, 0.8, h) * (0.6 + 0.4 * sin(t * 3.0 + n * 60.0));
  c = mix(c, vec3(1.0, 0.16, 0.10) * (0.35 + h * 0.5), heat * 0.55); c += flash;
  gl_FragColor = vec4(c, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}` }));
  sky.frustumCulled = false; scene.add(sky);

  /* building blocks */
  const mat = (color, o = {}, w) => patch(new T.MeshStandardMaterial({ color, roughness: 0.34, ...(o.map ? { color: '#fff' } : {}), ...o }), w);
  const M = Object.fromEntries(Object.entries(C).map(([k, c]) => [k, mat(c)]));
  const glowM = (c, k = 1) => patch(new T.MeshStandardMaterial({ color: c, emissive: c, emissiveIntensity: k, roughness: 0.6 }));
  const add = (parent, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
    o.castShadow = o.receiveShadow = true; o.customDepthMaterial = depth; o.frustumCulled = false; parent.add(o); return o;
  };
  const grp = (parent, x = 0, y = 0, z = 0, ry = 0, s = 1) => { const g = new T.Group(); g.position.set(x, y, z); g.rotation.y = ry; g.scale.setScalar(s); parent.add(g); return g; };
  const G = { ball: new T.SphereGeometry(1, 32, 24), blob: new T.SphereGeometry(1, 14, 10), eye: new T.SphereGeometry(1, 22, 16), dome: new T.SphereGeometry(1, 28, 12, 0, TAU, 0, PI / 2), shoe: new T.SphereGeometry(1, 16, 10) };
  const ball = (p, m, x, y, z, sx = 1, sy = sx, sz = sx, geo = G.ball) => { const o = add(p, geo, m, x, y, z); o.scale.set(sx, sy, sz); return o; };
  const box = (w, h, d, r = 0.12) => new T.RoundedBoxGeometry(w, h, d, 4, min(r, w / 2.01, h / 2.01, d / 2.01));
  const cap = (r, l) => new T.CapsuleGeometry(r, l, 6, 14);
  const lathe = (pts, n = 32) => new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), n);
  const tube = (pts, r, n = 48, closed = false) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => V(...p)), closed), n, r, 10, closed);
  const instances = (parent, geo, m, n, place) => { // place(i, helper, color)
    const o = new T.InstancedMesh(geo, m, n), d = new T.Object3D(), c = new T.Color();
    for (let i = 0; i < n; i++) { d.position.set(0, 0, 0); d.rotation.set(0, 0, 0); d.scale.setScalar(1); c.set('#fff'); place(i, d, c); d.updateMatrix(); o.setMatrixAt(i, d.matrix); o.setColorAt(i, c); }
    o.castShadow = o.receiveShadow = true; o.customDepthMaterial = depth; o.frustumCulled = false; parent.add(o); return o;
  };
  const eyes = [];
  const eye = (parent, x, y, z, r, ry = 0) => {
    const g = grp(parent, x, y, z, ry); ball(g, M.cream, 0, 0, 0, r, r, r, G.eye);
    const look = grp(g); ball(look, M.ink, 0, 0, r * 0.62, r * 0.55, r * 0.55, r * 0.48, G.blob); ball(look, M.cream, r * 0.2, r * 0.24, r * 1.04, r * 0.14, r * 0.14, r * 0.14, G.blob);
    g.traverse((o) => { o.castShadow = false; }); eyes.push({ g, look, ph: rand() * 9 }); return g;
  };
  // A pair of legs that strides: swing(phase, how far)
  const legs = (parent, m, shoe, { gap = 0.35, len = 1.2, r = 0.11, y = 0, foot = 0.24 } = {}) => {
    const L = [-1, 1].map((s) => {
      const hip = grp(parent, s * gap, y, 0); add(hip, cap(r, len / 2), m, 0, -len / 4, 0);
      const knee = grp(hip, 0, -len / 2, 0); add(knee, cap(r, len / 2), m, 0, -len / 4, 0); ball(knee, shoe, 0, -len / 2, foot * 0.45, foot * 0.8, foot * 0.62, foot * 1.35, G.shoe);
      return { hip, knee, s };
    });
    return (p, amt = 1) => L.forEach((q) => { const a = p + (q.s > 0 ? PI : 0); q.hip.rotation.x = -sin(a) * 0.75 * amt; q.knee.rotation.x = max(0, cos(a)) * 1.1 * amt; });
  };
  const arm = (parent, m, x, y, side, len = 0.8, r = 0.1) => { const g = grp(parent, x, y, 0); add(g, cap(r, len), m, side * len / 2, 0, 0, 0, 0, PI / 2); ball(g, M.cream, side * (len + r), 0, 0, r * 2.1, r * 2.1, r * 2.1, G.blob); return g; };

  const worlds = {}, ticks = [];
  const world = (name, build) => { const g = new T.Group(); scene.add(g); worlds[name] = { g, tick: build(g), riders: null }; };

  /* ---------- lobby: a town on a whale, swimming through the clouds ---------- */
  world('lobby', (w) => {
    const puff = mat('#fff', { roughness: 0.9 });
    instances(w, G.eye, puff, 300, (i, d, c) => {
      const z = between(-46, 6), x = between(-1, 1) * (16 + -z * 0.7), near = z > 0;
      d.position.set(x, near ? between(-3.6, -2.7) : between(-1.1, -0.1), z); const s = between(1.1, 2.7); d.scale.set(s * 1.25, s * 0.8, s);
      c.set(pickOf(['#ffd3d8', '#ffc1c9', '#fff0e2', '#ffb3a8', '#f7c6ff']));
    });
    puff.onBeforeCompile = null; patch(puff, { bob: 0.28 });
    // whale
    const whale = grp(w, 0.3, 0.9, 0.2, -0.32);
    const hide = picture(256, 256, (g) => { g.fillStyle = '#0f6fae'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#ffe3c2'; g.fillRect(0, 158, 256, 98); g.fillStyle = '#ff9d8a'; for (let y = 172; y < 256; y += 13) g.fillRect(0, y, 256, 4); g.fillStyle = 'rgba(120,230,230,.55)'; for (let i = 0; i < 26; i++) { g.beginPath(); g.arc(rand() * 256, rand() * 120, between(2, 8), 0, 7); g.fill(); } });
    const skin = mat('#fff', { map: hide, roughness: 0.26 }), body = new T.SphereGeometry(1, 56, 36), p = body.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), back = max(0, -x); p.setXYZ(i, x * 3.5 - back * back * 1.7, p.getY(i) * 1.75 * (1 - back * 0.72) + back * back * 1.15, p.getZ(i) * 1.75 * (1 - back * 0.72)); }
    body.computeVertexNormals(); add(whale, body, skin);
    const tail = grp(whale, -5.0, 1.15, 0); for (const s of [-1, 1]) { const f = ball(tail, mat('#0f6fae'), -0.55, 0.2, s * 0.95, 0.85, 0.16, 1.15); f.rotation.y = s * 0.55; }
    const fins = [-1, 1].map((s) => { const f = grp(whale, 0.6, -0.75, s * 1.55); const o = ball(f, mat('#0f6fae'), -0.35, -0.25, s * 0.75, 0.62, 0.15, 1.15); o.rotation.x = s * 0.45; return f; });
    eye(whale, 2.35, 0.12, 1.22, 0.36, 0.55); eye(whale, 2.35, 0.12, -1.22, 0.36, 2.5);
    add(whale, tube([[1.7, -0.62, 1.52], [2.5, -0.72, 1.12], [3.05, -0.5, 0.66]], 0.055, 20), M.ink);
    ball(whale, M.pink, 1.95, -0.42, 1.46, 0.24, 0.14, 0.08, G.blob);
    // the crooked town on its back
    const town = grp(whale, 0, 0, 0), houses = [];
    [[1.15, 1.55, 0.3, 'coral', 'plum'], [0.35, 1.68, -0.35, 'butter', 'blue'], [-0.45, 1.62, 0.35, 'mint', 'coral'], [-1.25, 1.5, -0.2, 'pink', 'teal'], [-2.0, 1.35, 0.15, 'cream', 'orange']].forEach(([x, y, z, a, b], i) => {
      const h = grp(town, x, y, z, 0.32), t = 0.75 + (i % 3) * 0.35; add(h, box(0.62, t, 0.6, 0.08), M[a], 0, t / 2, 0); add(h, new T.ConeGeometry(0.58, 0.85, 20), M[b], 0, t + 0.38, 0);
      add(h, box(0.18, 0.24, 0.06, 0.03), glowM('#ffdf6b', 1.3), -0.12, t * 0.62, 0.3); add(h, box(0.16, 0.3, 0.06, 0.03), M.ink, 0.15, 0.2, 0.3); houses.push(h);
    });
    // it spouts umbrellas
    const brolly = (m) => { const g = grp(w); const top = ball(g, m, 0, 0, 0, 0.5, 0.36, 0.5, G.dome); top.material.side = T.DoubleSide; add(g, new T.CylinderGeometry(0.022, 0.022, 0.75, 6), M.ink, 0, -0.2, 0); return g; };
    const brollies = range(9).map((i) => brolly(mat('#fff', { map: stripes(...[[C.coral, C.cream], [C.butter, C.blue], [C.mint, C.cream]][i % 3], 5) })));
    // a moon in a nightcap
    const moon = grp(w, 11.5, 11.5, -20, -0.35, 1.5); ball(moon, mat('#ffe9a8', { emissive: '#ffb84a', emissiveIntensity: 0.32, roughness: 0.6 }), 0, 0, 0, 2.6);
    for (const s of [-1, 1]) add(moon, tube([[s * 0.95 - 0.42, 0.2, 2.42], [s * 0.95, -0.02, 2.52], [s * 0.95 + 0.42, 0.2, 2.4]], 0.07, 16), M.ink); ball(moon, M.orange, 0, -0.25, 2.6, 0.5, 0.42, 0.45);
    const snore = ball(moon, M.plum, 0.15, -1.15, 2.2, 0.35, 0.35, 0.2); for (const s of [-1, 1]) ball(moon, M.pink, s * 1.45, -0.55, 2.0, 0.42, 0.28, 0.15, G.blob);
    add(moon, tube([[-0.2, 1.7, 0.4], [-0.3, 3.4, 0.2], [-1.5, 4.0, 0.3], [-3.0, 3.0, 0.8]], 0.6, 30), mat('#fff', { map: stripes(C.coral, C.cream, 2, [5, 1]) })); add(moon, new T.TorusGeometry(1.55, 0.42, 14, 40), M.cream, -0.05, 1.75, 0.25, PI / 2 - 0.15); const bobble = ball(moon, M.cream, -3.1, 2.7, 0.9, 0.7);
    const zed = () => { const g = grp(w); for (const [y, r] of [[0.4, 0], [0, 0.85], [-0.4, 0]]) add(g, box(y ? 0.95 : 1.12, 0.24, 0.24, 0.09), M.cream, 0, y, 0, 0, 0, r); return g; }; const zeds = range(4).map(zed);
    // teapots on stilts, strolling along the horizon
    const pots = range(3).map((i) => { const g = grp(w, 0, 5.6, -10 - i * 5), m = [M.mint, M.butter, M.pink][i]; ball(g, m, 0, 0.7, 0, 1.15, 0.95, 1.15); ball(g, m, 0, 1.55, 0, 0.55, 0.25, 0.55); ball(g, M.coral, 0, 1.88, 0, 0.18); add(g, tube([[0.95, 0.5, 0], [1.6, 0.7, 0], [1.75, 1.4, 0]], 0.17, 20), m); add(g, tube([[-0.9, 1.2, 0], [-1.7, 1.3, 0], [-1.7, 0.4, 0], [-0.95, 0.3, 0]], 0.12, 24), m); eye(g, 0.3, 0.95, 0.95, 0.24); eye(g, 0.85, 0.95, 0.66, 0.24); const st = grp(g, 0, 0, 0, PI / 2); return { g, step: legs(st, M.ink, M.coral, { gap: 0.4, len: 5.6, r: 0.07, foot: 0.4 }) }; });
    // doors that open onto light
    const doors = [[-9.5, 4.6, -5, 0.5], [8.6, 3.2, -4, -0.55]].map(([x, y, z, ry], i) => { const g = grp(w, x, y, z, ry, 1.15); for (const [bw, bh, bx, by] of [[0.2, 3, -0.85, 0], [0.2, 3, 0.85, 0], [1.9, 0.2, 0, 1.5]]) add(g, box(bw, bh, 0.24, 0.05), M.cream, bx, by, 0); add(g, new T.PlaneGeometry(1.5, 2.9), glowM('#fff1a8', 1.4), 0, 0, -0.06).castShadow = false; const hinge = grp(g, -0.75, 0, 0.05); add(hinge, box(1.5, 2.85, 0.12, 0.04), i ? M.teal : M.coral, 0.75, 0, 0); ball(hinge, M.butter, 1.3, 0, 0.12, 0.1, 0.1, 0.1, G.blob); return { g, hinge, y }; });
    // winged fish that cross in a ribbon
    const fish = range(9).map((i) => { const g = grp(w, 0, 0, 0, 0, 0.8), m = [M.orange, M.mint, M.pink][i % 3]; ball(g, m, 0, 0, 0, 0.55, 0.36, 0.24); const tl = grp(g, -0.5, 0, 0); ball(tl, m, -0.22, 0, 0, 0.24, 0.34, 0.06, G.blob); eye(g, 0.32, 0.08, 0.19, 0.1); const wing = [-1, 1].map((s) => { const q = grp(g, 0.05, 0.12, s * 0.15); ball(q, M.cream, 0, 0.12, s * 0.4, 0.2, 0.05, 0.42, G.blob); return q; }); return { g, tl, wing }; });
    // stairs to nowhere
    const stairs = grp(w, -14, 0, -13); instances(stairs, box(2.0, 0.24, 0.72, 0.08), mat('#fff'), 34, (i, d, c) => { const a = i * 0.36; d.position.set(cos(a) * 1.5, i * 0.4 - 1, sin(a) * 1.5); d.rotation.y = -a; c.set([C.coral, C.butter, C.cream, C.teal][i % 4]); });
    return (t, dt, hop) => {
      whale.position.y = 1.35 + sin(t * 0.9) * 0.3 + hop * 0.8; whale.rotation.z = sin(t * 0.9 + 1) * 0.07 + hop * 0.12; whale.rotation.y = -0.32 + sin(t * 0.35) * 0.12;
      tail.rotation.z = sin(t * 1.8) * 0.4; fins.forEach((f, i) => { f.rotation.x = (i ? 1 : -1) * sin(t * 1.8 - 1) * 0.35; });
      houses.forEach((h, i) => { h.rotation.z = sin(t * 2.2 + i * 1.3) * 0.11; h.scale.y = 1 + sin(t * 4.4 + i) * 0.05 + hop * 0.5 * abs(sin(t * 9 + i)); });
      const hole = whale.localToWorld(V(1.9, 1.6, 0));
      brollies.forEach((b, i) => { const u = wrap(t * 0.17 + i / 9, 1), a = i * 2.4, up = u < 0.25 ? smooth(0, 0.25, u) * 3.4 : 3.4 - (u - 0.25) * 3.6, out = smooth(0.05, 1, u) * 3.6; b.position.set(hole.x + cos(a) * out, hole.y + up, hole.z + sin(a) * out * 0.7); b.scale.setScalar(smooth(0, 0.22, u) * (1 - smooth(0.9, 1, u)) + 0.001); b.rotation.set(sin(t * 2 + i) * 0.35, t, cos(t * 1.7 + i) * 0.35); });
      moon.rotation.z = sin(t * 0.5) * 0.09; const s = 0.6 + 0.5 * sin(t * 1.4); snore.scale.set(0.3 + s * 0.14, 0.18 + s * 0.3, 0.2); bobble.position.y = 2.7 + sin(t * 1.4) * 0.2;
      zeds.forEach((z, i) => { const u = wrap(t * 0.13 + i / 4, 1); z.position.set(9.5 - u * 9 + sin(u * 9) * 0.8, 11 + u * 3.5, -16 + u * 3); z.scale.setScalar(sin(u * PI) * 1.3 + 0.001); z.rotation.set(0, sin(t + i) * 0.5, sin(t * 1.3 + i) * 0.3); });
      pots.forEach((q, i) => { const x = wrap(t * (0.8 + i * 0.25) + i * 17, 52) - 26; q.g.position.x = x; q.g.position.y = 5.5 + abs(sin(t * 2.2 + i)) * 0.25 + hop; q.g.rotation.z = sin(t * 2.2 + i) * 0.08; q.step(t * 2.2 + i, 0.55); });
      doors.forEach((d, i) => { d.g.position.y = d.y + sin(t * 0.8 + i * 2) * 0.35; d.g.rotation.z = sin(t * 0.6 + i) * 0.1; d.hinge.rotation.y = -(0.9 + 0.8 * sin(t * 0.9 + i * 2.5)) - hop * 0.5; });
      fish.forEach((f, i) => { const u = t * 0.42 - i * 0.24, a = u; f.g.position.set(sin(a) * 9.5, 5.6 + sin(a * 2.3) * 1.5 + sin(t * 3 + i) * 0.1, -3.5 + cos(a) * 5.5); f.g.rotation.y = atan(cos(a) * 9.5, sin(a) * 5.5); f.g.rotation.z = cos(a * 2.3) * 0.35; f.tl.rotation.y = sin(t * 10 + i) * 0.6; f.wing.forEach((q, k) => { q.rotation.x = (k ? -1 : 1) * sin(t * 11 + i) * 0.7; }); });
      stairs.rotation.y = t * 0.25;
    };
  });
  function atan(dx, dz) { return Math.atan2(dz, dx); } // heading for things that face +x

  /* ---------- Doodle Telephone: the phone fields ---------- */
  world('telephone', (w) => {
    const hill = new T.PlaneGeometry(80, 60, 70, 56), p = hill.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), far = smooth(2, 18, abs(x)) + smooth(4, 20, y); p.setZ(i, (sin(x * 0.32) * cos(y * 0.28) + 0.4) * 1.5 * far - 0.9); } hill.computeVertexNormals();
    add(w, hill, mat('#fff', { map: picture(256, 256, (g) => { g.fillStyle = '#ff6a5a'; g.fillRect(0, 0, 256, 256); for (let i = 0; i < 8; i++) { g.fillStyle = [C.coral, '#ff7a4a', C.orange, '#ff6a5a'][i % 4]; g.beginPath(); g.moveTo(0, i * 32); for (let x = 0; x <= 256; x += 16) g.lineTo(x, i * 32 + sin(x / 256 * TAU) * 9); g.lineTo(256, 300); g.lineTo(0, 300); g.fill(); } }, [5, 7]), roughness: 0.8 }), 0, 0, -20, -PI / 2);
    // the telephone, which is having a lovely time
    const ph = grp(w, 0, 1.7, 0.3), bodyG = lathe([[0, 0], [1.75, 0], [2.0, 0.18], [1.95, 0.5], [1.25, 1.55], [0.9, 1.85], [0, 1.95]], 48), red = mat('#e8283c', { roughness: 0.16 });
    add(ph, bodyG, red).scale.z = 0.86; const dial = grp(ph, 0, 0.92, 1.32); dial.rotation.x = -0.62; add(dial, new T.CylinderGeometry(0.82, 0.88, 0.14, 40), M.cream, 0, 0, 0, PI / 2); const wheel = grp(dial, 0, 0, 0.1); for (let i = 0; i < 9; i++) { const a = i / 10 * TAU + 0.4; ball(wheel, M.ink, cos(a) * 0.58, sin(a) * 0.58, 0, 0.13, 0.13, 0.05, G.blob); } ball(wheel, M.butter, 0, 0, 0.02, 0.3, 0.3, 0.1);
    const stalks = [-1, 1].map((s) => { const g = grp(ph, s * 0.55, 1.7, 0.2); add(g, tube([[0, 0, 0], [s * 0.15, 0.5, 0.1], [s * 0.12, 1.0, 0.25]], 0.1, 16), red); eye(g, s * 0.12, 1.25, 0.28, 0.42); return g; });
    const rcv = grp(ph, 0, 3.6, -0.1); add(rcv, tube([[-1.5, -0.25, 0], [-1.05, 0.3, 0], [0, 0.45, 0], [1.05, 0.3, 0], [1.5, -0.25, 0]], 0.24), red); for (const s of [-1, 1]) add(rcv, lathe([[0, 0.3], [0.35, 0.28], [0.52, 0], [0.55, -0.22], [0.3, -0.26], [0, -0.2]]), red, s * 1.52, -0.32, 0, 0, 0, s * 0.35);
    const arms = [-1, 1].map((s) => arm(ph, red, s * 1.5, 0.75, s, 1.0, 0.13)), step = legs(ph, red, M.butter, { gap: 0.8, len: 1.9, r: 0.14, y: 0.1, foot: 0.5 });
    // its cord is a rollercoaster for paper planes
    const pts = range(15).map((i) => { const a = i / 15 * TAU; return [sin(a) * 13 + sin(a * 3) * 1.5, 5.6 + sin(a * 4) * 2.3, -9 + cos(a) * 7]; }), track = new T.CatmullRomCurve3(pts.map((q) => V(...q)), true), coil = [];
    for (let i = 0; i < 900; i++) { const u = i / 900, c = track.getPointAt(u); coil.push([c.x + cos(i * 0.7) * 0.26, c.y + sin(i * 0.7) * 0.26, c.z]); } add(w, tube(coil, 0.075, 1500, true), red);
    const paper = mat(C.cream, { side: T.DoubleSide, roughness: 0.8, flatShading: false }); const plane = () => { const g = grp(w); for (const s of [-1, 1]) { const f = new T.PlaneGeometry(1.5, 0.75), q = f.attributes.position; q.setXYZ(0, -0.75, 0.15, s * 0.65); q.setXYZ(1, 0.9, 0, 0); q.setXYZ(2, -0.75, 0, 0); q.setXYZ(3, 0.9, 0, 0); f.computeVertexNormals(); add(g, f, paper); const k = new T.PlaneGeometry(1, 1), r = k.attributes.position; r.setXYZ(0, -0.75, 0, 0); r.setXYZ(1, 0.9, 0, 0); r.setXYZ(2, -0.75, -0.4, 0); r.setXYZ(3, 0.9, 0, 0); k.computeVertexNormals(); if (s > 0) add(g, k, paper); } return g; }; const planes = range(6).map(plane);
    // gramophone flowers
    const horns = range(9).map((i) => { const x = [-12, -9.5, -6.6, 6.8, 9.4, 12.2, -15, 15, 3.8][i], z = [-3, -7, -2, -2.4, -6.5, -3, -10, -10, -9][i], g = grp(w, x, 0, z, -x * 0.05), h = 2 + (i % 3) * 0.9, m = [M.butter, M.mint, M.pink, M.blue][i % 4]; add(g, tube([[0, -1, 0], [0.25, h * 0.5, 0], [0, h, 0.1]], 0.13, 20), M.teal); const top = grp(g, 0, h, 0.1); top.rotation.x = 1.0; const horn = lathe([[0.12, -0.3], [0.16, 0.2], [0.35, 0.75], [0.85, 1.2], [1.5, 1.4], [1.62, 1.36]], 40), q = horn.attributes.position; for (let k = 0; k < q.count; k++) { const a = Math.atan2(q.getZ(k), q.getX(k)), r = Math.hypot(q.getX(k), q.getZ(k)); if (r > 0.6) { const f = 1 + 0.1 * cos(a * 8) * (r - 0.6); q.setX(k, q.getX(k) * f); q.setZ(k, q.getZ(k) * f); } } horn.computeVertexNormals(); const hm = m.clone(); hm.side = T.DoubleSide; patch(hm); add(top, horn, hm); ball(top, M.coral, 0, 0.7, 0, 0.26); for (const s of [-1, 1]) { const lf = ball(g, M.teal, s * 0.55, h * 0.35, 0, 0.6, 0.1, 0.26, G.blob); lf.rotation.z = s * 0.5; } return { g, top }; });
    // pencils out for a walk
    const pencils = range(4).map((i) => { const g = grp(w), m = [M.butter, M.blue, M.mint, M.pink][i]; add(g, new T.CylinderGeometry(0.42, 0.42, 2.6, 6), m, 0, 2.7, 0); add(g, new T.ConeGeometry(0.42, 0.75, 6), mat('#ffd9a8'), 0, 4.37, 0); add(g, new T.ConeGeometry(0.16, 0.28, 6), M.ink, 0, 4.62, 0); add(g, new T.CylinderGeometry(0.44, 0.44, 0.3, 20), M.cream, 0, 1.3, 0); ball(g, M.pink, 0, 1.15, 0, 0.42, 0.3, 0.42); eye(g, -0.17, 3.2, 0.36, 0.19); eye(g, 0.2, 3.2, 0.36, 0.23); return { g, step: legs(g, M.ink, M.coral, { gap: 0.2, len: 1.1, r: 0.07, y: 1.05, foot: 0.26 }), arms: [-1, 1].map((s) => arm(g, M.ink, s * 0.4, 2.3, s, 0.6, 0.06)) }; });
    // balloon speech bubbles
    const talk = range(6).map((i) => { const g = grp(w), m = [M.cream, M.mint, M.pink][i % 3]; ball(g, m, 0, 0, 0, 1.15, 0.8, 0.5); const c = add(g, new T.ConeGeometry(0.28, 0.75, 16), m, -0.55, -0.85, 0, 0, 0, PI + 0.5); c.scale.z = 0.7; for (let k = -1; k <= 1; k++) ball(g, M.ink, k * 0.42, 0, 0.47, 0.14, 0.14, 0.08, G.blob); return g; });
    return (t, dt, hop) => {
      const beat = abs(sin(t * 3)); ph.position.y = 1.55 + beat * 0.35 + hop * 1.2; ph.rotation.y = sin(t * 0.8) * 0.28; ph.rotation.z = sin(t * 3) * 0.07; ph.scale.set(1 + (1 - beat) * 0.05, 0.93 + beat * 0.1, 1); step(t * 3, 0.45);
      rcv.position.y = 3.65 + abs(sin(t * 3 + 0.5)) * 0.5 + hop; rcv.rotation.z = sin(t * 6) * 0.13; rcv.rotation.y = sin(t * 1.5) * 0.3; wheel.rotation.z = -t * 1.4 - sin(t * 2.6) * 0.7;
      stalks.forEach((s, i) => { s.rotation.z = sin(t * 2.4 + i * 2) * 0.16; }); arms.forEach((a, i) => { a.rotation.z = (i ? 1 : -1) * (0.5 + sin(t * 6 + i) * 0.45); });
      planes.forEach((q, i) => { const u = wrap(t * 0.045 + i / 6, 1), a = track.getPointAt(u), b = track.getPointAt(wrap(u + 0.012, 1)); q.position.copy(a); q.position.y += 0.7; q.rotation.set(sin(t * 2 + i) * 0.3, -Math.atan2(b.z - a.z, b.x - a.x), Math.atan2(b.y - a.y, Math.hypot(b.x - a.x, b.z - a.z)), 'YZX'); });
      horns.forEach((q, i) => { q.g.rotation.z = sin(t * 1.5 + i) * 0.12; const s = 1 + max(0, sin(t * 6 + i * 1.7)) * 0.13 + hop * 0.35; q.top.scale.set(s, 1.05, s); q.top.rotation.z = sin(t * 1.1 + i * 2) * 0.3; });
      pencils.forEach((q, i) => { const dir = i % 2 ? -1 : 1, x = (wrap(t * (1.1 + i * 0.2) + i * 9, 34) - 17) * dir; q.g.position.set(x, abs(sin(t * 4 + i)) * 0.2 + hop * 0.8 - 0.2, -4.5 - i * 1.8); q.g.rotation.y = dir * 1.1; q.g.rotation.z = sin(t * 4 + i) * 0.1; q.step(t * 4 + i); q.arms.forEach((a, k) => { a.rotation.z = (k ? -1 : 1) * (0.7 + sin(t * 8 + k * PI) * 0.4); }); });
      talk.forEach((g, i) => { const u = wrap(t * 0.075 + i / 6, 1); g.position.set((i % 2 ? 1 : -1) * (5 + (i % 3) * 2.8) + sin(t + i) * 0.4, u * 13, -4 - (i % 3) * 2); g.scale.setScalar(smooth(0, 0.2, u) * (1 - smooth(0.85, 1, u)) * 1.15 + 0.001); g.rotation.set(0, sin(t * 0.8 + i) * 0.4, sin(t * 1.3 + i) * 0.15); });
    };
  });

  /* ---------- Franken Family: the body-part gardens ---------- */
  world('franken', (w) => {
    add(w, (() => { const g = new T.PlaneGeometry(80, 60, 60, 50), p = g.attributes.position; for (let i = 0; i < p.count; i++) p.setZ(i, sin(p.getX(i) * 0.5) * sin(p.getY(i) * 0.5) * 0.35 * smooth(1, 12, abs(p.getX(i)) + abs(p.getY(i) + 20))); g.computeVertexNormals(); return g; })(),
      mat('#fff', { map: picture(256, 256, (g) => { const c = ['#5b2f9e', '#7a4fc0', '#3f8f86', '#8a3f8f']; for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) { g.fillStyle = c[(x * 3 + y * 5 + (x * y) % 3) % 4]; g.fillRect(x * 64, y * 64, 64, 64); g.strokeStyle = 'rgba(255,240,210,.75)'; g.lineWidth = 3; g.setLineDash([8, 7]); g.strokeRect(x * 64 + 5, y * 64 + 5, 54, 54); } }, [9, 7]), roughness: 0.85 }), 0, 0, -20, -PI / 2);
    const skins = [mat('#62d46b'), M.pink, M.butter, mat('#58b8ff')];
    const smile = (g, y, z, k = 0.5) => add(g, tube([[-k, y + 0.12, z - 0.05], [0, y - 0.14, z + 0.04], [k, y + 0.12, z - 0.05]], 0.06, 16), M.ink);
    const heads = [
      (g) => { add(g, box(1.8, 1.5, 1.4, 0.25), skins[0], 0, 0.75, 0); add(g, box(1.95, 0.45, 1.5, 0.16), M.ink, 0, 1.5, 0); for (let i = 0; i < 5; i++) add(g, new T.ConeGeometry(0.2, 0.4, 4), M.ink, -0.76 + i * 0.38, 1.2, 0.68, PI, 0, 0); eye(g, -0.4, 0.8, 0.66, 0.3); eye(g, 0.42, 0.76, 0.66, 0.2); smile(g, 0.32, 0.72); for (const s of [-1, 1]) add(g, new T.CylinderGeometry(0.14, 0.14, 0.4, 14), M.butter, s * 1.0, 0.45, 0, 0, 0, PI / 2); },
      (g) => { ball(g, skins[1], 0, 0.95, 0, 1.0, 0.95, 0.95); eye(g, 0, 1.05, 0.7, 0.5); smile(g, 0.42, 0.86, 0.38); for (const s of [-1, 1]) add(g, new T.ConeGeometry(0.2, 0.7, 16), M.cream, s * 0.55, 1.95, 0, 0, 0, -s * 0.35); },
      (g) => { const m = mat('#e8a35a', { roughness: 0.7 }); add(g, box(1.7, 1.6, 0.6, 0.28), m, 0, 0.85, 0); add(g, box(1.4, 1.3, 0.1, 0.05), mat('#ffe2ad', { roughness: 0.8 }), 0, 0.82, 0.28); eye(g, -0.35, 1.05, 0.36, 0.22); eye(g, 0.35, 1.05, 0.36, 0.22); smile(g, 0.55, 0.4, 0.35); add(g, box(0.55, 0.12, 0.5, 0.05), M.butter, 0.1, 1.72, 0, 0, 0.4, 0); },
      (g) => { const m = mat('#fff', { map: spots('#e8283c', C.cream, 4, [2, 1]) }); add(g, new T.CylinderGeometry(0.5, 0.6, 1, 24), M.cream, 0, 0.5, 0); ball(g, m, 0, 0.9, 0, 1.35, 1.1, 1.35, G.dome); eye(g, -0.22, 0.6, 0.5, 0.19); eye(g, 0.24, 0.6, 0.5, 0.19); smile(g, 0.25, 0.58, 0.22); },
    ], bodies = [
      (g) => { ball(g, mat('#fff', { map: stripes(C.blue, C.cream, 7) }), 0, 0.85, 0, 1.0, 0.95, 0.8); return [arm(g, skins[0], -0.9, 1.1, -1, 1.0, 0.15), arm(g, skins[0], 0.9, 1.1, 1, 1.0, 0.15)]; },
      (g) => { add(g, tube(range(60).map((i) => [cos(i * 0.62) * 0.62, i / 59 * 1.7, sin(i * 0.62) * 0.62]), 0.12, 260), M.butter); return [arm(g, M.coral, -0.6, 1.2, -1, 1.3, 0.09), arm(g, M.coral, 0.6, 1.2, 1, 1.3, 0.09)]; },
      (g) => { add(g, box(1.7, 1.7, 1.1, 0.3), M.coral, 0, 0.85, 0); for (let i = 0; i < 3; i++) ball(g, M.cream, 0, 0.4 + i * 0.45, 0.56, 0.11, 0.11, 0.07, G.blob); return [arm(g, skins[3], -0.85, 1.25, -1, 0.9, 0.17), arm(g, skins[3], 0.85, 1.25, 1, 0.9, 0.17)]; },
      (g) => { add(g, lathe([[0, 0], [0.75, 0.02], [1.05, 0.45], [0.95, 0.9], [0.45, 1.35], [0.35, 1.7], [0, 1.72]]), M.mint); return [arm(g, M.plum, -0.75, 0.95, -1, 1.1, 0.12), arm(g, M.plum, 0.75, 0.95, 1, 1.1, 0.12)]; },
    ], feet = [
      (g) => legs(g, M.blue, M.coral, { gap: 0.42, len: 1.4, r: 0.2, y: 1.5, foot: 0.45 }),
      (g) => legs(g, M.orange, M.butter, { gap: 0.35, len: 1.5, r: 0.08, y: 1.55, foot: 0.5 }),
      (g) => { add(g, new T.TorusGeometry(0.55, 0.2, 14, 32), M.ink, 0, 0.62, 0, 0, PI / 2); add(g, box(0.25, 0.9, 0.25), M.cream, 0, 1.15, 0); return () => {}; },
      (g) => { const q = range(6).map((i) => { const a = i / 6 * TAU, k = grp(g, cos(a) * 0.35, 1.45, sin(a) * 0.35, -a); add(k, tube([[0, 0, 0], [0.45, -0.6, 0], [0.3, -1.1, 0], [0.75, -1.35, 0]], 0.13, 20), M.plum); return k; }); return (p) => q.forEach((k, i) => { k.rotation.z = sin(p + i) * 0.2; }); },
    ];
    // three monsters who can't decide who to be
    const crew = [[0.2, 0.6, 1.08], [-6.4, -2.2, 1.05], [6.8, -2.6, 1.05]].map(([x, z, s], n) => { const g = grp(w, x, 0, z, -x * 0.05, s), slot = (y, list) => { const spin = grp(g, 0, y, 0), kinds = list.map((f) => { const k = grp(spin), r = f(k); k.visible = false; return { k, r }; }); return { spin, kinds, now: n, was: 0, at: -9 }; }; const parts = [slot(3.1, heads), slot(1.5, bodies), slot(0, feet)]; parts.forEach((q, i) => { q.now = (n + i) % 4; q.kinds[q.now].k.visible = true; }); return { g, parts, n, turn: 0 }; });
    // hands waving like trees
    const hands = range(7).map((i) => { const x = [-11, -8.8, 9.6, 12, -4, 3.9, -14.5][i], z = [-4, -9, -8, -4, -9, -10, -9][i], m = [skins[0], M.pink, skins[3], M.butter][i % 4], g = grp(w, x, -0.4, z), h = 2 + (i % 3); add(g, new T.CylinderGeometry(0.42, 0.62, h, 20), m, 0, h / 2, 0); const palm = grp(g, 0, h, 0); ball(palm, m, 0, 0.75, 0, 0.95, 1.0, 0.42); const f = range(5).map((k) => { const q = grp(palm, k === 4 ? -0.8 : -0.62 + k * 0.42, k === 4 ? 0.5 : 1.45 - abs(k - 1.5) * 0.1, 0); q.userData.z = k === 4 ? 1.0 : (1.5 - k) * 0.16; add(q, cap(0.2, k === 4 ? 0.6 : 0.95), m, 0, 0.45, 0); ball(q, M.coral, 0, k === 4 ? 0.8 : 1.0, 0.13, 0.13, 0.17, 0.08, G.blob); return q; }); if (i % 2) eye(palm, 0, 0.8, 0.3, 0.36); return { g, palm, f }; });
    // eyeballs on strings, and trousers with nobody in them
    const balloons = range(9).map((i) => { const g = grp(w); eye(g, 0, 0, 0, 0.62); add(g, tube([[0, -0.6, 0], [0.12, -1.3, 0], [-0.1, -2, 0], [0.08, -2.7, 0]], 0.022, 20), M.cream); return g; });
    const pants = range(4).map((i) => { const g = grp(w), m = [M.blue, M.coral, M.mint, M.butter][i]; add(g, lathe([[0, 0], [0.55, 0.05], [0.6, 0.35], [0.5, 0.75], [0.42, 0.75]]), mat('#fff', { map: spots(['#2f6bff', '#ff5a4d', '#4fd6a8', '#ffc83d'][i], C.cream, 5, [2, 1]), side: T.DoubleSide }), 0, 1.75, 0); return { g, step: legs(g, m, M.ink, { gap: 0.28, len: 1.7, r: 0.21, y: 1.85, foot: 0.38 }) }; });
    return (t, dt, hop) => {
      crew.forEach((c) => {
        const beat = floor(t / 0.95 + c.n * 0.33); // someone changes on every beat
        if (beat !== c.turn) { c.turn = beat; const q = c.parts[(beat + c.n) % 3]; q.next = (q.now + 1 + (beat % 2)) % 4; q.at = t; }
        c.g.position.y = abs(sin(t * 3.3 + c.n)) * 0.25 + hop * 1.3; c.g.rotation.z = sin(t * 3.3 + c.n) * 0.05;
        c.parts.forEach((q, i) => {
          const u = (t - q.at) / 0.6;
          if (u >= 0.5 && q.next !== undefined) { q.kinds.forEach((k, j) => { k.k.visible = j === q.next; }); q.now = q.next; q.next = undefined; }
          const on = u > 0 && u < 1; q.spin.rotation.y = on ? smooth(0, 1, u) * TAU * 2 : sin(t * 1.6 + i + c.n) * 0.22; const s = on ? 1 + sin(u * PI) * 0.22 : 1; q.spin.scale.set(s, 2 - s, s);
          q.spin.position.y = [3.1, 1.5, 0][i] + (i < 2 ? sin(t * 6.6 + c.n - i) * 0.07 + (on ? sin(u * PI) * 0.5 : 0) : 0);
          const r = q.kinds[q.now].r; if (i === 1) r.forEach((a, k) => { a.rotation.z = (k ? 1 : -1) * (0.35 + sin(t * 5 + k * 1.5 + c.n) * 0.7); }); if (i === 2) r(t * 6.6 + c.n, 0.4);
        });
      });
      hands.forEach((q, i) => { q.g.rotation.z = sin(t * 1.3 + i) * 0.12; q.palm.rotation.z = sin(t * 2.6 + i * 1.4) * 0.35; q.palm.rotation.y = sin(t * 0.9 + i) * 0.4; q.f.forEach((f, k) => { f.rotation.z = f.userData.z + sin(t * 5.2 + k * 0.8 + i) * 0.13; f.rotation.x = max(0, sin(t * 1.7 + i - k * 0.35)) * 0.9 * (1 - hop); }); });
      balloons.forEach((g, i) => { const u = wrap(t * 0.05 + i / 9, 1); g.position.set(wrap(i * 7.7, 26) - 13 + sin(t * 0.7 + i) * 0.7, u * 16 - 1.5, -5 - (i % 4) * 2); g.rotation.z = sin(t * 1.1 + i) * 0.22; });
      pants.forEach((q, i) => { const d = i % 2 ? -1 : 1, x = (wrap(t * (1.6 + i * 0.3) + i * 8, 34) - 17) * d; q.g.position.set(x, abs(sin(t * 5 + i)) * 0.18 + hop, -4.3 - i * 1.6); q.g.rotation.y = d * PI / 2; q.step(t * 5 + i); });
    };
  });

  /* ---------- Word War: alphabet soup ---------- */
  world('brawl', (w) => {
    const soup = mat('#ff5a1f', { roughness: 0.12 }, { jelly: 0.17 }); add(w, new T.PlaneGeometry(90, 64, 90, 64), soup, 0, 0, -21, -PI / 2);
    const colours = [C.coral, C.blue, C.butter, C.mint, C.plum, C.pink], abc = 'WORDSAUCEFLIPJAMZIGHBOKNTY';
    const tileG = box(1.5, 1.5, 1.5, 0.26), tileM = {}, block = (parent, l, k) => { const key = l + (k % 6); tileM[key] ||= mat('#fff', { map: letterTex(l, colours[k % 6]) }); return add(parent, tileG, tileM[key]); };
    // two letters settling an argument
    const fighters = [[1.7, 'W'], [6.5, 'R']].map(([x, l], i) => { const g = grp(w, x, 1.6, -0.6, i ? -0.45 : 0.45, 1.25), b = block(g, l, i ? 1 : 0); b.position.y = 1.0; eye(g, -0.36, 2.0, 0.55, 0.3); eye(g, 0.36, 2.0, 0.55, 0.3); const gloves = [-1, 1].map((s) => { const q = grp(g, s * 0.8, 1.0, 0.2); add(q, cap(0.1, 0.55), M.ink, 0, 0, 0.35, PI / 2); ball(q, i ? M.butter : M.coral, 0, 0, 0.95, 0.42, 0.38, 0.45); ball(q, i ? M.butter : M.coral, -s * 0.32, 0.12, 0.85, 0.17); return q; }); return { g, gloves, step: legs(g, M.ink, M.cream, { gap: 0.4, len: 1.2, r: 0.1, y: 0.3, foot: 0.32 }), x, i }; });
    const cracker = add(w, new T.CylinderGeometry(4.6, 4.7, 0.6, 9), mat('#f0b45a', { roughness: 0.75 }), 4.1, 0.05, -0.8); instances(w, G.blob, mat('#b9752b'), 14, (i, d) => { const a = i * 2.4, r = 0.7 + (i % 5) * 0.75; d.position.set(4.1 + cos(a) * r, 0.36, -0.8 + sin(a) * r); d.scale.set(0.12, 0.05, 0.12); });
    // letters surfing round and round
    const surf = range(16).map((i) => { const g = grp(w), b = block(g, abc[i + 3], i); b.position.y = 0.75; const board = i % 3 === 0; if (board) ball(g, colours[(i + 2) % 6] && M[['coral', 'blue', 'butter', 'mint', 'plum', 'pink'][(i + 2) % 6]], 0, -0.08, 0, 1.7, 0.16, 0.7); return { g, b, board }; });
    // a wobbling tower
    const towers = [[-9.5, -9, 6], [11.5, -10, 7], [-3.5, -13, 5]].map(([x, z, n], k) => ({ g: grp(w, x, 0, z), n, k })); towers.forEach((q) => { q.b = range(q.n).map((i) => block(q.g, abc[(i * 5 + q.k * 7) % 26], i + q.k)); eye(q.b.at(-1), -0.33, 0.95, 0.4, 0.33); eye(q.b.at(-1), 0.35, 0.95, 0.4, 0.33); });
    // giant spoon, peas, and noodles that loop the loop
    const spoon = grp(w, 9.8, 3.4, -4.5); spoon.rotation.order = 'YZX'; const silver = mat('#dfe6f2', { metalness: 0.85, roughness: 0.16 }); ball(spoon, silver, 0, -3.4, 0, 1.25, 1.7, 0.35); add(spoon, cap(0.2, 6), silver, 0, 1.0, 0); ball(spoon, silver, 0, 4.4, 0, 0.5, 0.75, 0.22);
    const peas = range(12).map((i) => { const g = grp(w); ball(g, mat(['#6fcf3a', '#ff9a3c', '#8fdc4a'][i % 3]), 0, 0, 0, 0.5); eye(g, -0.17, 0.2, 0.38, 0.13); eye(g, 0.17, 0.2, 0.38, 0.13); return g; });
    const noodles = range(5).map((i) => add(w, tube(range(26).map((k) => [k * 0.55 - 7, sin(k * 0.55) * 1.7 + 0.8, cos(k * 0.55) * 0.9]), 0.17, 180), mat('#ffe39a', { roughness: 0.25 }), [-9, 9, 1, -14, 15][i], 0, [-5.5, -7.5, -11, -14, -15][i]));
    return (t, dt, hop) => {
      const wave = (x, z) => sin(x * 0.45 + t * 1.3) * 0.22 + sin(z * 0.6 + t) * 0.2;
      cracker.rotation.z = sin(t * 1.1) * 0.03; cracker.position.y = 0.02 + sin(t * 1.3) * 0.08;
      fighters.forEach((f) => { const s = f.i ? -1 : 1, beat = t * 5 + f.i * PI, hit = max(0, sin(beat)) ** 3, hurt = max(0, sin(beat - PI - 0.5)) ** 4; f.g.position.set(f.x + s * (hit * 0.55 - hurt * 0.7), 1.55 + abs(sin(t * 5)) * 0.18 + hop * 1.4, -0.6); f.g.rotation.set(0, s * (0.85 + hit * 0.2), -s * hit * 0.12 + s * hurt * 0.4); f.gloves.forEach((q, k) => { const on = floor((t * 5 + f.i * PI) / TAU) % 2 === k; q.position.z = 0.2 + (on ? hit * 1.25 : 0) + sin(t * 10 + k * 2) * 0.05; q.rotation.x = -0.25 + (on ? hit * 0.2 : 0); }); f.g.scale.set(1.25 + hurt * 0.2, 1.25 - hurt * 0.25, 1.25); f.step(t * 5 + f.i, 0.35); });
      surf.forEach((q, i) => { const a = -t * 0.2 + i / 16 * TAU, r = 1 + (i % 3) * 0.17, x = 1 + cos(a) * 12.5 * r, z = -6.5 + sin(a) * 6.3 * r, y = wave(x, z); q.g.position.set(x, y - (q.board ? 0 : 0.45) + hop * (0.8 + (i % 4) * 0.5), z); q.g.rotation.set(sin(t * 1.4 + i) * 0.16, -a * (q.board ? 1 : 0) + sin(t * 0.7 + i) * 0.4 + (q.board ? 0 : 0), sin(t * 1.7 + i) * 0.18); if (q.board) q.b.position.y = 0.85 + max(0, sin(t * 2 + i)) * 1.1; });
      towers.forEach((q) => { let x = 0, y = 0.6, a = 0; q.b.forEach((b, i) => { a += sin(t * 1.4 + q.k * 2 - i * 0.35) * 0.075; b.position.set(x, y, 0); b.rotation.z = -a; b.rotation.y = sin(t * 0.8 + i * 1.3 + q.k) * 0.45; x += sin(a) * 1.5; y += cos(a) * 1.5 * (1 + hop * 0.25); }); });
      spoon.rotation.set(0.35 * cos(t * 1.2), 0, 0.42 + sin(t * 1.2) * 0.22); spoon.position.x = 9.8 + sin(t * 1.2) * 1.1;
      peas.forEach((g, i) => { const u = wrap(t * 0.28 + i * 0.37, 1), x = wrap(i * 5.3, 24) - 12, z = -3 - (i % 5) * 1.9; g.position.set(x + u * 1.8, sin(u * PI) * (2.4 + (i % 3)) - 0.6 + hop, z); g.rotation.z = -u * TAU; });
      noodles.forEach((n, i) => { n.position.x = wrap(t * (0.7 + i * 0.1) + i * 11, 44) - 22; n.position.y = -0.4 + sin(t + i) * 0.4; n.rotation.x = sin(t * 0.9 + i) * 0.4; });
    };
  });

  /* ---------- the players themselves drift through on whatever was handy ---------- */
  const cast = grp(scene); let riders = [], castSig = '';
  const RIDES = [
    (g, m) => { add(g, lathe([[0, 0], [0.7, 0.02], [1.15, 0.5], [1.25, 0.9], [1.12, 0.9], [0.9, 0.35], [0, 0.25]]), mat('#fff', { map: spots(C.cream, C.blue, 5, [2, 1]), side: T.DoubleSide }), 0, -0.6, 0); add(g, new T.TorusGeometry(0.34, 0.1, 10, 24), M.cream, 1.35, 0, 0); ball(g, M.butter, 0, -0.62, 0, 1.6, 0.09, 1.6); }, // teacup
    (g, m) => { add(g, box(2.0, 0.4, 2.6, 0.16), M.cream, 0, -0.35, 0); add(g, box(2.08, 0.3, 1.7, 0.14), mat('#fff', { map: stripes(C.coral, C.butter, 5) }), 0, -0.18, 0.5); add(g, box(2.0, 1.3, 0.2, 0.1), M.plum, 0, 0.1, -1.3); for (const x of [-0.85, 0.85]) for (const z of [-1.1, 1.1]) ball(g, M.butter, x, -0.68, z, 0.16, 0.22, 0.16, G.blob); }, // bed
    (g, m) => { add(g, tube([[-1.7, 0.75, 0], [-1.0, -0.2, 0], [0, -0.55, 0], [1.0, -0.2, 0], [1.7, 0.75, 0]], 0.42, 30), M.butter); for (const s of [-1, 1]) ball(g, M.ink, s * 1.78, 0.88, 0, 0.17, 0.2, 0.17, G.blob); }, // banana
    (g, m) => { ball(g, M.pink, 0, -0.45, 0.15, 0.85, 0.4, 1.5); ball(g, mat('#ffd3e0', { roughness: 0.9 }), 0, -0.05, 0.95, 0.72, 0.5, 0.7); for (const s of [-1, 1]) { const e = ball(g, M.pink, s * 0.3, 0.6, 1.0, 0.16, 0.5, 0.1); e.rotation.z = -s * 0.25; } eye(g, -0.26, 0.1, 1.5, 0.15); eye(g, 0.26, 0.1, 1.5, 0.15); }, // bunny slipper
  ];
  function setCast(players) {
    const sig = JSON.stringify(players.map((p) => [p.id, p.color, p.avatar?.face?.length, COLORS[p.color]]));
    if (sig === castSig) return; castSig = sig;
    riders.forEach((r) => { cast.remove(r.g); r.own.forEach((o) => o.dispose()); });
    riders = players.map((p, i) => {
      const g = grp(cast), m = mat(COLORS[p.color] || C.coral), c = document.createElement('canvas'); c.width = c.height = 256; paint(c, p.avatar?.face || []);
      const x = c.getContext('2d'); x.setTransform(1, 0, 0, 1, 0, 0); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 256);
      const tex = new T.CanvasTexture(c); tex.colorSpace = T.SRGBColorSpace; const fm = mat('#fff', { map: tex, roughness: 0.6 });
      RIDES[i % RIDES.length](g, m); const b = grp(g, 0, 0.95, 0); add(b, box(1.5, 1.5, 0.75, 0.24), m); add(b, new T.PlaneGeometry(1.2, 1.2), fm, 0, 0, 0.385).castShadow = false;
      g.traverse((o) => { o.castShadow = false; });
      return { g, b, arms: [-1, 1].map((s) => arm(b, m, s * 0.72, -0.05, s, 0.55, 0.11)), own: [tex, fm, m] };
    });
  }
  function moveCast(t, hop) {
    const n = riders.length;
    riders.forEach((r, i) => {
      const u = wrap(t * 0.021 + i / max(n, 5), 1), x = (u - 0.5) * 34; // a slow procession through the sky
      r.g.position.set(x, 6.3 + sin(u * TAU * 2 + i) * 1.1 + sin(t * 1.3 + i * 2) * 0.3 + hop * 1.5, -5.5 - (i % 3) * 1.7);
      r.g.rotation.set(sin(t * 1.1 + i) * 0.1, sin(t * 0.7 + i) * 0.45, sin(t * 1.3 + i * 2) * 0.16 + hop * 0.6 * (i % 2 ? 1 : -1)); r.g.scale.setScalar(1.0);
      r.arms.forEach((a, k) => { a.rotation.z = (k ? 1 : -1) * (0.55 + sin(t * 5 + i + k) * 0.55); }); r.b.rotation.z = sin(t * 2.5 + i) * 0.1;
    });
  }

  /* ---------- light ---------- */
  const hemi = new T.HemisphereLight('#fff', '#fff', 0.62), sun = new T.DirectionalLight('#fff', 2.6), back = new T.DirectionalLight('#fff', 1.5); scene.add(hemi, sun, sun.target, back);
  sun.position.set(-7, 13, 10); sun.target.position.set(0, 0, -3); sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.06; sun.shadow.radius = 4; Object.assign(sun.shadow.camera, { left: -17, right: 17, top: 13, bottom: -11, near: 1, far: 45 }); sun.shadow.camera.updateProjectionMatrix(); back.position.set(9, 5, -12);
  // Shiny things reflect the sky they're under.
  const envs = {}, pm = new T.PMREMGenerator(renderer), envScene = new T.Scene(), envSky = sky.clone(); envSky.material = sky.material.clone(); envScene.add(envSky);
  const paintSky = (u, pl) => { for (const k of ['top', 'mid', 'low']) u[k].value.set(pl[k]); };
  function dress(name) {
    const pl = PLACES[name]; paintSky(skyU, pl); if (!envs[name]) { paintSky(envSky.material.uniforms, pl); envs[name] = pm.fromScene(envScene, 0.02).texture; }
    scene.environment = envs[name]; scene.environmentIntensity = 0.34; hemi.color.set(pl.mid).lerp(new T.Color('#fff'), 0.5); hemi.groundColor.set(pl.ground); sun.color.set(pl.sun); back.color.set(pl.fill);
    for (const [k, q] of Object.entries(worlds)) q.g.visible = k === name;
  }

  /* ---------- life ---------- */
  let here = 'lobby', going = null, trip = 0, hop = 0, flash = 0, stare = 0, heat = 0, wantHeat = 0, aside = 0, wantAside = 0, clock = 0, lastT = 0, busy = false; dress('lobby');
  const calm = () => still === undefined && matchMedia('(prefers-reduced-motion: reduce)').matches;
  function pose(t, dt, real = dt) {
    const quiet = calm() ? 0.25 : 1; heat += (wantHeat - heat) * min(1, dt * 1.5); clock += dt * quiet * (1 + heat * 0.8);
    hop = max(0, hop - dt * 1.15); flash = max(0, flash - dt * 2.2); stare = max(0, stare - dt);
    const j = hop ? abs(sin((1 - hop) * PI * 2)) * hop * quiet : 0;
    let k = 0.014 + sin(clock * 0.23) * 0.007 + j * 0.012, roll = 0, zoom = 0;
    if (going) { // roll the world up, swap it out of sight, unroll the next one
      trip += real / 2.2; const u = min(1, trip), up = u < 0.5 ? smooth(0, 0.5, u) : 1 - smooth(0.5, 1, u);
      if (u >= 0.5 && here !== going) { here = going; dress(here); }
      if (calm()) { flash = max(flash, up * 0.5); } else { k -= up ** 1.4 * 0.24; roll = up * (u < 0.5 ? 0.5 : -0.5); zoom = up * 26; flash = max(flash, up ** 6 * 0.5); }
      if (u >= 1) going = null;
    }
    shared.uK.value = k; shared.uS.value = sin(clock * 0.31) * 0.32 + roll * 3; shared.uT.value = clock; skyU.heat.value = heat; skyU.flash.value = flash * 0.6;
    worlds[here].tick(clock, dt, j); moveCast(clock, j);
    eyes.forEach((e) => { const a = clock + e.ph, wide = stare > 0 ? 1.12 : 1; e.look.rotation.set(stare ? 0.1 : sin(a * 0.9) * 0.3, stare ? 0 : sin(a * 0.6) * 0.55 + sin(a * 1.7) * 0.15, 0); const b = wrap(a, 4.1) < 0.13 ? 0.08 : wide; e.g.scale.set(wide, b, wide); });
    aside += (wantAside - aside) * min(1, dt * 1.5 + (still === undefined ? 0 : 1)); const lx = here === 'brawl' ? 1.2 - aside * 4.9 : 0, up = here === 'brawl' ? aside : 0; // the board covers the left of the screen in Word War
    cam.position.set(sin(clock * 0.27) * 0.7 + lx * 0.6, 3.5 + sin(clock * 0.37) * 0.3, 10.4 + up * 2.6); cam.lookAt(sin(clock * 0.2) * 0.4 + lx, 3.3 + up * 3.4, -4); cam.rotation.z += sin(clock * 0.24) * 0.035 + roll * 0.5;
    const f = (cam.aspect > 1.5 ? 52 : 74) + zoom; if (abs(cam.fov - f) > 0.01) { cam.fov = f; cam.updateProjectionMatrix(); }
    const flick = flash ? 0.6 + 0.8 * abs(sin(t * 40)) : 1; sun.intensity = 2.6 * flick * (1 - heat * 0.25); back.intensity = 1.5 + flash * 3;
  }

  /* ---------- drawing ---------- */
  let scale = 1, raf = 0, frames = 0, counted = 0, since = 0, windows = 0;
  const woke = () => { since = 0; counted = 0; }; document.addEventListener('visibilitychange', woke); // hidden tabs don't draw, so start counting again
  const size = () => { const w = innerWidth, h = innerHeight, r = min(devicePixelRatio, 1.5); renderer.setPixelRatio(min(1, 1920 / (w * r)) * r * scale); renderer.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); };
  const frame = (ms) => {
    raf = requestAnimationFrame(frame); const t = ms / 1000, gap = t - lastT;
    if (gap < (busy && !going ? 1 / 31 : 1 / 62)) return; // lighter while people are playing
    lastT = t; pose(t, min(0.1, gap), min(0.6, gap)); // trips take the same time however slow the laptop
    renderer.shadowMap.needsUpdate = ++frames % 2 === 0; renderer.render(scene, cam);
    // Older laptop? Quietly drop resolution until it keeps up. No real graphics card? A still picture beats a slideshow.
    counted++;
    if (t - since > 1.5) {
      const fps = counted / (t - since), warm = since > 0 && ++windows > 2; since = t; counted = 0; // the first few seconds are always slow
      if (warm && !keep && fps < (busy ? 18 : 28)) { if (scale > 0.42) { scale = fps < 8 ? 0.4 : scale * 0.8; size(); } else if (fps < 10) { onGiveUp?.(); return; } }
    }
  };
  canvas.addEventListener('webglcontextlost', () => { if (raf) onGiveUp?.(); }); size();
  if (still === undefined) { renderer.shadowMap.autoUpdate = false; addEventListener('resize', size); raf = requestAnimationFrame(frame); }
  return {
    // Things that happen in the game make the dream react.
    kick(kind) { if (kind === 'hop') { hop = 1; stare = 1.2; } if (kind === 'flash') { flash = 1; hop = max(hop, 0.7); } if (kind === 'look') stare = 1.5; },
    mood({ hurry, playing, board }) { if (board !== undefined) wantAside = board ? 1 : 0; if (hurry !== undefined) wantHeat = hurry ? 1 : 0; busy = playing; },
    go(name) { if (!worlds[name] || name === (going || here)) return; going = name; trip = going && here === name ? 1 - min(1, trip) : 0; },
    players: setCast,
    // For stills and tests: jump to a place and moment, optionally part-way through a trip.
    at(name, t, u) { going = null; if (here !== name) { here = name; dress(name); } clock = t; if (u !== undefined) { going = name; trip = u; } for (let i = 0; i < 2; i++) pose(t, 0); renderer.render(scene, cam); },
    info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    stop() { cancelAnimationFrame(raf); raf = 0; removeEventListener('resize', size); document.removeEventListener('visibilitychange', woke); scene.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); Object.values(envs).forEach((e) => e.dispose()); pm.dispose(); renderer.dispose(); canvas.remove(); },
  };
}
