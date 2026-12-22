// "The Big Yawn": a 3D living room at night with an enormous mouth in the floor.
// Every breath drags the whole room towards it. The bending happens on the GPU:
// each material's vertex shader is patched to pull points towards the mouth.
import * as T from './vendor/three.js';

const V = (x, y, z) => new T.Vector3(x, y, z);
const rand = (() => { let s = 7; return () => { s = (s * 16807) % 2147483647; return s / 2147483647; }; })(); // same room every time
const between = (a, b) => a + (b - a) * rand();
const smooth = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export const BREATH = 9; // seconds
// 1 = lungs full, below 0 = blowing out
export function breathAt(t) {
  const p = (t % BREATH) / BREATH;
  if (p < 0.5) return smooth(0, 0.46, p) + Math.sin(t * 9) * 0.012 * smooth(0.25, 0.45, p);
  if (p < 0.78) { const k = (p - 0.5) / 0.28; return 1 - 1.38 * smooth(0, 0.45, k) + Math.sin(t * 46) * 0.035 * Math.sin(k * Math.PI); }
  return -0.38 * (1 - smooth(0.78, 1, p));
}

const MOUTH = V(0, 0.95, 1.75);
const shared = { uB: { value: 0 }, uT: { value: 0 }, uM: { value: MOUTH } };
const WARP = `
uniform float uB; uniform float uT; uniform vec3 uM; uniform float uRip;
vec3 bend(vec3 p) {
  vec3 d = uM - p;
  float r = length(d);
  float near = smoothstep(0.6, 4.2, r);
  float pull = uB * 0.50 * exp(-r * r / 52.0) * near;
  float a = uB * 0.20 * exp(-r * r / 46.0) * near;
  vec3 q = p + d * pull;
  q.xy = uM.xy + mat2(cos(a), sin(a), -sin(a), cos(a)) * (q.xy - uM.xy);
  float amp = uRip * (0.05 + abs(uB)) * smoothstep(2.0, 6.0, r);
  q += amp * vec3(sin(p.y * 2.1 + p.z * 1.3 + uT * 1.1), sin(p.x * 1.9 - p.z * 1.7 + uT * 0.9), sin(p.x * 2.3 + p.y * 1.6 - uT * 1.3) * 1.5);
  return q;
}`;
function patch(mat, ripple = 0, hole = false) {
  mat.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, shared, { uRip: { value: ripple } });
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${WARP}`)
      .replace('#include <project_vertex>', `
vec4 wp = modelMatrix * vec4(transformed, 1.0);
vec3 bent = bend(wp.xyz);
vec4 mvPosition = viewMatrix * vec4(bent, 1.0);
gl_Position = projectionMatrix * mvPosition;
#ifdef STANDARD
  vec3 n0 = normalize(mat3(modelMatrix) * objectNormal);
  vec3 t0 = normalize(abs(n0.y) < 0.9 ? cross(n0, vec3(0.0, 1.0, 0.0)) : cross(n0, vec3(1.0, 0.0, 0.0)));
  vec3 b0 = cross(n0, t0);
  vec3 n1 = normalize(cross(bend(wp.xyz + t0 * 0.03) - bent, bend(wp.xyz + b0 * 0.03) - bent));
  vNormal = normalize(mat3(viewMatrix) * (dot(n1, n0) < 0.0 ? -n1 : n1));
#endif${hole ? '\nvFloor = wp.xz;' : ''}`)
      .replace('#include <worldpos_vertex>', '#if defined(USE_ENVMAP) || defined(DISTANCE) || defined(USE_SHADOWMAP) || defined(USE_TRANSMISSION) || NUM_SPOT_LIGHT_COORDS > 0\nvec4 worldPosition = vec4(bent, 1.0);\n#endif');
    if (hole) { // the mouth goes down through the carpet
      s.vertexShader = `varying vec2 vFloor;\n${s.vertexShader}`;
      s.fragmentShader = `varying vec2 vFloor;\n${s.fragmentShader}`.replace('#include <clipping_planes_fragment>', 'if (length((vFloor - vec2(0.0, 1.7)) / vec2(2.3, 1.75)) < 1.0) discard;');
    }
  };
  mat.customProgramCacheKey = () => (mat.isMeshDepthMaterial ? 'bend-depth' : 'bend') + hole;
  return mat;
}

/* ---------- painted textures ---------- */
function paintTexture(w, h, draw, repeat, colour = true) {
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  draw(c.getContext('2d'), w, h);
  const t = new T.CanvasTexture(c);
  if (colour) t.colorSpace = T.SRGBColorSpace;
  t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = T.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
function speckle(g, w, h, n, a, size = 2) {
  for (let i = 0; i < n; i++) { g.fillStyle = `rgba(${rand() < 0.5 ? '0,0,0' : '255,240,200'},${a * rand()})`; g.fillRect(rand() * w, rand() * h, size, size * between(1, 3)); }
}
const wallpaper = () => paintTexture(256, 256, (g, w, h) => {
  g.fillStyle = '#66785c'; g.fillRect(0, 0, w, h);
  for (const [ox, oy] of [[0, 0], [128, 128], [256, 0], [0, 256], [256, 256]]) {
    for (const [r, c] of [[1, '#435c4d'], [0.74, '#8f7238'], [0.5, '#5c2519'], [0.24, '#a88f56']]) {
      g.fillStyle = c; g.beginPath();
      g.moveTo(ox, oy - 118 * r); g.bezierCurveTo(ox + 26 * r, oy - 70 * r, ox + 74 * r, oy - 48 * r, ox + 62 * r, oy + 12 * r); g.bezierCurveTo(ox + 50 * r, oy + 62 * r, ox + 16 * r, oy + 70 * r, ox, oy + 116 * r);
      g.bezierCurveTo(ox - 16 * r, oy + 70 * r, ox - 50 * r, oy + 62 * r, ox - 62 * r, oy + 12 * r); g.bezierCurveTo(ox - 74 * r, oy - 48 * r, ox - 26 * r, oy - 70 * r, ox, oy - 118 * r); g.fill();
    }
  }
  speckle(g, w, h, 2500, 0.1);
}, [5, 3]);
const carpet = () => paintTexture(512, 512, (g, w, h) => {
  g.fillStyle = '#3f6a22'; g.fillRect(0, 0, w, h);
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4; x++) if ((x + y) % 2) { g.fillStyle = '#2c4f1c'; g.fillRect(x * 128, y * 128, 128, 128); }
  for (let i = 0; i < 26000; i++) { const l = rand(); g.strokeStyle = l < 0.5 ? `rgba(10,24,4,${0.4 * rand()})` : `rgba(160,200,80,${0.3 * rand()})`; g.beginPath(); const x = rand() * w, y = rand() * h; g.moveTo(x, y); g.lineTo(x + between(-3, 3), y + between(3, 9)); g.stroke(); }
}, [3.5, 3.5]);
const wood = (base, dark) => paintTexture(256, 256, (g, w, h) => {
  g.fillStyle = base; g.fillRect(0, 0, w, h);
  for (let i = 0; i < 90; i++) { g.strokeStyle = dark; g.globalAlpha = between(0.08, 0.45); g.lineWidth = between(1, 4); g.beginPath(); const y = rand() * h; g.moveTo(0, y); g.bezierCurveTo(80, y + between(-14, 14), 170, y + between(-14, 14), w, y + between(-5, 5)); g.stroke(); }
});

/* ---------- the scene ---------- */
export function startYawn(host, { still, onBreath, onGiveUp, keep } = {}) {
  const canvas = document.createElement('canvas');
  canvas.className = 'yawn-canvas';
  const renderer = new T.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' }); // throws without WebGL
  host.append(canvas);
  renderer.toneMapping = T.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.02;
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = T.PCFShadowMap;
  const scene = new T.Scene(); scene.background = new T.Color('#080504');
  const cam = new T.PerspectiveCamera(76, 16 / 9, 0.1, 60);
  const depth = patch(new T.MeshDepthMaterial({ depthPacking: T.RGBADepthPacking }), 0.02);

  const mat = (color, o = {}, ripple = 0.025) => patch(new T.MeshStandardMaterial({ color, roughness: 0.75, ...o }), ripple);
  const glow = (color, k = 1, ripple = 0.025) => patch(new T.MeshStandardMaterial({ color: '#000', emissive: color, emissiveIntensity: k, roughness: 1 }), ripple);
  const mouthRef = {}; // the mouth's meshes start empty, so size can't be judged
  const add = (parent, geo, m, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) => {
    const o = new T.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz);
    o.receiveShadow = true; geo.computeBoundingSphere(); o.castShadow = geo.boundingSphere.radius > 0.16 || parent === mouthRef.g; o.customDepthMaterial = depth; o.frustumCulled = false; parent.add(o);
    return o;
  };
  const group = (x, y, z, ry = 0, rz = 0, s = 1) => { const g = new T.Group(); g.position.set(x, y, z); g.rotation.set(0, ry, rz); g.scale.setScalar(s); scene.add(g); return g; };
  const box = (w, h, d, r = 0.08) => new T.RoundedBoxGeometry(w, h, d, 5, Math.min(r, w / 2.01, h / 2.01, d / 2.01));
  const slab = (w, h, d) => new T.BoxGeometry(w, h, d, Math.ceil(w * 4), Math.ceil(h * 4), Math.ceil(d * 4));
  const lathe = (pts, n = 28) => new T.LatheGeometry(pts.map(([x, y]) => new T.Vector2(x, y)), n);
  const tube = (pts, r, n = 40) => new T.TubeGeometry(new T.CatmullRomCurve3(pts.map((p) => V(...p))), n, r, 8);

  const W = { walnut: mat('#ffffff', { map: wood('#6b3518', '#1f0b04'), roughness: 0.45 }), teak: mat('#ffffff', { map: wood('#a4581f', '#4a1c06'), roughness: 0.4 }), dark: mat('#23100a', { roughness: 0.5 }), brass: mat('#c08a35', { roughness: 0.28, metalness: 0.75 }), red: mat('#8f1a14', { roughness: 0.62 }), cream: mat('#e8d3a4'), black: mat('#0b0908', { roughness: 0.3 }) };

  /* room */
  const wall = mat('#ffffff', { map: wallpaper(), roughness: 0.9, side: T.DoubleSide }, 0.13);
  const plane = (w, h) => new T.PlaneGeometry(w, h, Math.round(w * 4), Math.round(h * 4));
  add(scene, plane(15, 8), wall, 0, 4, -7);
  add(scene, plane(16, 8), wall, -6.6, 4, 0, 0, Math.PI / 2);
  add(scene, plane(16, 8), wall, 6.6, 4, 0, 0, -Math.PI / 2);
  add(scene, plane(15, 16), mat('#7d5a34', { roughness: 1, side: T.DoubleSide }, 0.2), 0, 7.4, 0, Math.PI / 2);
  add(scene, plane(15, 16), patch(new T.MeshStandardMaterial({ map: carpet(), roughness: 1 }), 0.05, true), 0, 0, 0, -Math.PI / 2);
  const skirting = mat('#ffffff', { map: W.walnut.map, roughness: 0.45 }, 0.13);
  for (const [w, x, z, ry] of [[15, 0, -6.93, 0], [16, -6.53, 0, Math.PI / 2], [16, 6.53, 0, -Math.PI / 2]]) add(scene, slab(w, 0.5, 0.12), skirting, x, 0.25, z, 0, ry);

  /* window with a moon that keeps an eye on you */
  const win = group(-1.75, 4.2, -6.62);
  add(win, slab(2.6, 3, 0.05), glow('#0a1c3a', 0.5));
  const moonTex = paintTexture(256, 256, (g) => {
    const l = g.createRadialGradient(100, 90, 10, 128, 128, 130); l.addColorStop(0, '#fff6dc'); l.addColorStop(1, '#a99f86'); g.fillStyle = l; g.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 46; i++) { g.fillStyle = `rgba(90,82,66,${between(0.1, 0.4)})`; g.beginPath(); g.arc(rand() * 256, rand() * 256, between(3, 20), 0, 7); g.fill(); }
  });
  const moon = add(win, new T.SphereGeometry(0.62, 32, 24), patch(new T.MeshStandardMaterial({ map: moonTex, emissive: '#fff', emissiveMap: moonTex, emissiveIntensity: 0.5 }), 0.02), 0.35, 0.45, 0.1);
  const moonLid = add(win, new T.SphereGeometry(0.65, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), mat('#1a2a52', { side: T.DoubleSide }), 0.35, 0.45, 0.1);
  for (const [w, h, x, y] of [[3, 0.2, 0, 1.55], [3, 0.24, 0, -1.55], [0.2, 3.2, -1.4, 0], [0.2, 3.2, 1.4, 0], [0.11, 3, 0, 0], [2.7, 0.11, 0, 0]]) add(win, slab(w, h, 0.22), W.walnut, x, y, 0.12);
  const drape = (side) => {
    const g = new T.PlaneGeometry(1.5, 4.3, 40, 34), p = g.attributes.position;
    for (let i = 0; i < p.count; i++) { const x = p.getX(i), k = 1 - 0.45 * Math.exp(-((p.getY(i) + 0.7) ** 2) * 1.6); p.setX(i, (x - side * 0.75) * k + side * 0.75); p.setZ(i, Math.sin(x * 19) * 0.12); }
    g.computeVertexNormals();
    add(win, g, mat('#8f1a14', { side: T.DoubleSide, roughness: 0.7 }, 0.1), side * 1.85, -0.1, 0.35);
  };
  drape(-1); drape(1);
  add(win, new T.CylinderGeometry(0.07, 0.07, 5.4, 10, 20), W.brass, 0, 2.05, 0.36, 0, 0, Math.PI / 2);

  /* a clock that has given up standing straight */
  const clock = group(1.35, 0, -6.1, -0.08, 0.05);
  const bendy = (geo) => { const p = geo.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); p.setX(i, p.getX(i) * (1 + 0.12 * Math.sin(y * 2.2)) + Math.sin(y * 1.5) * 0.16); } geo.computeVertexNormals(); return geo; };
  const upright = (geo, y) => { geo.translate(0, y, 0); return bendy(geo); };
  add(clock, upright(slab(1.35, 0.7, 0.85), 0.35), W.teak);
  add(clock, upright(slab(0.95, 2.7, 0.65), 2.0), W.teak);
  add(clock, upright(slab(0.6, 2.1, 0.04), 2.0), W.black, 0, 0, 0.34);
  add(clock, upright(slab(1.4, 1.45, 0.85), 4.0), W.teak);
  add(clock, upright(new T.TorusGeometry(0.55, 0.12, 12, 40, Math.PI), 4.7), W.teak, 0, 0, 0.2);
  const face = paintTexture(256, 256, (g) => {
    g.fillStyle = '#f0dcae'; g.fillRect(0, 0, 256, 256); g.fillStyle = '#2a120a'; g.font = '900 38px Georgia'; g.textAlign = 'center'; g.textBaseline = 'middle';
    for (let i = 1; i <= 12; i++) { const a = i * Math.PI / 6 + Math.sin(i * 5) * 0.12, R = 96 + Math.sin(i * 7) * 9; g.save(); g.translate(128 + Math.sin(a) * R, 128 - Math.cos(a) * R); g.rotate(Math.sin(i * 9) * 0.5); g.fillText(i === 7 ? '?' : i, 0, 0); g.restore(); }
  });
  add(clock, new T.CylinderGeometry(0.55, 0.55, 0.05, 40), mat('#fff', { map: face, emissive: '#fff', emissiveMap: face, emissiveIntensity: 0.18 }), 0, 4, 0.46, Math.PI / 2, Math.PI / 2);
  const hand = (l, w) => { const g = box(w, l, 0.03, 0.01); g.translate(0, l / 2 - 0.05, 0); return add(clock, g, W.black, 0, 4, 0.52); };
  const hourHand = hand(0.32, 0.07), minuteHand = hand(0.48, 0.045);
  const pendulum = new T.Group(); pendulum.position.set(0.1, 2.9, 0.42); clock.add(pendulum);
  add(pendulum, new T.CylinderGeometry(0.02, 0.02, 1.4, 8, 10), W.brass, 0, -0.7, 0);
  add(pendulum, new T.SphereGeometry(0.22, 24, 16), W.brass, 0, -1.45, 0).scale.z = 0.35;

  /* red armchair, well fed */
  const chair = group(4.35, 0, -3.5, -0.75, 0, 1.12);
  const puff = (w, h, d, bulge = 0.12) => { const g = new T.BoxGeometry(w, h, d, 16, 14, 10), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const v = V(p.getX(i) / w * 2, p.getY(i) / h * 2, p.getZ(i) / d * 2), n = v.clone().normalize(), k = Math.max(Math.abs(v.x), Math.abs(v.y), Math.abs(v.z)); v.lerp(n.multiplyScalar(k * 1.15), 0.42); p.setXYZ(i, v.x * w / 2 * (1 + bulge), v.y * h / 2 * (1 + bulge), v.z * d / 2 * (1 + bulge)); } g.computeVertexNormals(); return g; };
  add(chair, puff(2.1, 0.75, 1.8), W.red, 0, 0.72, 0); add(chair, puff(1.55, 0.5, 1.6), mat('#a92a1c', { roughness: 0.6 }), 0, 1.15, 0.12);
  add(chair, puff(2.1, 2.5, 0.65), W.red, 0, 2.0, -0.75, -0.16);
  for (const s of [-1, 1]) { add(chair, puff(0.55, 1.15, 1.8), W.red, s * 1.0, 1.1, 0.05); add(chair, puff(0.4, 1.3, 0.75), W.red, s * 1.02, 2.45, -0.5, -0.16, s * -0.35); for (const z of [-0.65, 0.7]) add(chair, lathe([[0.02, 0], [0.09, 0.05], [0.13, 0.2], [0.07, 0.4]]), W.walnut, s * 0.8, 0, z); }
  for (let y = 0; y < 4; y++) for (let x = 0; x < 4 - (y % 2); x++) add(chair, new T.SphereGeometry(0.05, 8, 6), W.brass, -0.6 + x * 0.4 + (y % 2) * 0.2, 1.65 + y * 0.36, -0.4 - y * 0.06);

  /* fringed lamp leaning in to listen */
  const lamp = group(5.0, 0, -0.9, 0, 0.1);
  add(lamp, lathe([[0, 0], [0.5, 0.02], [0.5, 0.1], [0.12, 0.22], [0.08, 0.6], [0.16, 0.9], [0.06, 1.2], [0.05, 2.2], [0.13, 2.4], [0.05, 2.6], [0.04, 3.4]]), W.brass);
  const shadeTex = paintTexture(256, 64, (g) => { const l = g.createLinearGradient(0, 0, 0, 64); l.addColorStop(0, '#b05a12'); l.addColorStop(0.55, '#ffcb62'); l.addColorStop(1, '#ffe9ae'); g.fillStyle = l; g.fillRect(0, 0, 256, 64); g.strokeStyle = 'rgba(110,40,5,.5)'; for (let x = 0; x < 256; x += 16) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, 64); g.stroke(); } });
  const shade = patch(new T.MeshStandardMaterial({ map: shadeTex, emissive: '#ffb040', emissiveMap: shadeTex, emissiveIntensity: 1.5, side: T.DoubleSide, roughness: 1 }), 0.05);
  const shadeMesh = add(lamp, lathe([[1.12, 0], [1.0, 0.25], [0.72, 0.75], [0.5, 1.05], [0.42, 1.15]], 40), shade, 0, 3.15, 0); shadeMesh.castShadow = false;
  for (let i = 0; i < 44; i++) { const a = i / 44 * Math.PI * 2; add(lamp, new T.CylinderGeometry(0.018, 0.03, 0.24, 5), W.red, Math.cos(a) * 1.11, 3.05, Math.sin(a) * 1.11).castShadow = false; }

  /* side table, cactus, and a phone that has come off the hook */
  const table = group(-4.7, 0, -1.6, 0.2);
  add(table, new T.CylinderGeometry(1.15, 1.1, 0.14, 40, 2), W.walnut, 0, 2, 0);
  add(table, new T.CylinderGeometry(0.85, 0.85, 0.08, 32, 2), W.walnut, 0, 0.7, 0);
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + 0.6; add(table, lathe([[0.03, 0], [0.09, 0.1], [0.05, 0.3], [0.11, 0.6], [0.05, 0.9], [0.1, 1.2], [0.05, 1.5], [0.12, 1.8], [0.1, 1.95]], 14), W.walnut, Math.cos(a) * 0.8, 0, Math.sin(a) * 0.8); }
  const phoneRed = mat('#b32a1a', { roughness: 0.22 });
  const base = group(-4.55, 2.08, -1.35, 0.55);
  add(base, puff(1.0, 0.42, 0.85, 0.05), phoneRed, 0, 0.22, 0);
  add(base, new T.CylinderGeometry(0.33, 0.36, 0.08, 32), W.cream, 0, 0.42, 0.18, 0.45);
  for (let i = 0; i < 10; i++) { const a = i / 11 * Math.PI * 2; add(base, new T.SphereGeometry(0.05, 8, 6), W.black, Math.cos(a) * 0.23, 0.46 - Math.sin(a) * 0.1, 0.2 + Math.sin(a) * 0.21); }
  const handset = new T.Group(); scene.add(handset);
  add(handset, tube([[-0.55, -0.1, 0], [-0.4, 0.14, 0], [0, 0.2, 0], [0.4, 0.14, 0], [0.55, -0.1, 0]], 0.1), phoneRed);
  for (const s of [-1, 1]) add(handset, new T.SphereGeometry(0.22, 24, 16), phoneRed, s * 0.56, -0.14, 0).scale.y = 0.72;
  const coilGeo = new T.TubeGeometry(new T.CatmullRomCurve3([V(0, 0, 0), V(0, 1, 0)]), 220, 0.025, 5); const coil = add(scene, coilGeo, phoneRed);
  const cactus = group(-5.7, 0, -4.7, 0, 0, 1.25), green = mat('#5c7c2c', { roughness: 0.85 });
  add(cactus, lathe([[0, 0], [0.45, 0], [0.62, 0.8], [0.66, 0.85], [0.6, 0.95], [0.1, 0.92]]), mat('#b5552a'));
  add(cactus, new T.TubeGeometry(new T.CatmullRomCurve3([V(0, 0.8, 0), V(0.05, 1.8, 0), V(-0.08, 3.1, 0)]), 40, 0.34, 14), green); add(cactus, new T.SphereGeometry(0.345, 20, 14), green, -0.08, 3.1, 0);
  for (const s of [-1, 1]) { add(cactus, tube([[0, 1.5 + s * 0.25, 0], [s * 0.6, 1.55 + s * 0.25, 0], [s * 0.72, 1.9 + s * 0.25, 0], [s * 0.7, 2.4 + s * 0.25, 0]], 0.2), green); add(cactus, new T.SphereGeometry(0.205, 16, 12), green, s * 0.7, 2.4 + s * 0.25, 0); }
  add(cactus, new T.SphereGeometry(0.16, 12, 10), mat('#d8536a'), -0.08, 3.5, 0);

  /* fish that floats about in his bowl, over the armchair side */
  const bowl = group(3.0, 3.9, -4.6);
  const glass = patch(new T.MeshStandardMaterial({ color: '#7fd0c4', transparent: true, opacity: 0.42, roughness: 0.08, metalness: 0.1, depthWrite: false }), 0.02);
  const glassMesh = add(bowl, new T.SphereGeometry(0.75, 32, 24, 0, Math.PI * 2, 0.55, Math.PI - 0.55), glass); glassMesh.castShadow = false; glassMesh.renderOrder = 2;
  add(bowl, new T.TorusGeometry(0.4, 0.05, 10, 32), glass, 0, 0.64, 0, Math.PI / 2).castShadow = false;
  const fish = new T.Group(); fish.scale.setScalar(1.45); bowl.add(fish); const orange = mat('#e2641c', { roughness: 0.4, emissive: '#7a2200', emissiveIntensity: 0.5 });
  add(fish, new T.SphereGeometry(0.24, 20, 14), orange).scale.set(1.25, 0.9, 0.65);
  const tail = add(fish, new T.SphereGeometry(0.17, 14, 10), orange, -0.38, 0, 0); tail.scale.set(0.9, 1.2, 0.2);
  for (const s of [-1, 1]) { add(fish, new T.SphereGeometry(0.075, 12, 10), W.cream, 0.18, 0.07, s * 0.12); add(fish, new T.SphereGeometry(0.035, 8, 8), W.black, 0.22, 0.08, s * 0.18); }

  /* pictures: an eye that follows, an ear, a hand */
  const pictures = [];
  const picture = (x, y, z, ry, w, hgt, tilt, frame, draw) => {
    const g = group(x, y, z, ry, tilt); pictures.push({ g, tilt });
    add(g, box(w + 0.36, hgt + 0.36, 0.16, 0.07), frame);
    const p = add(g, plane(w, hgt), mat('#fff', { map: paintTexture(256, Math.round(256 * hgt / w), draw), roughness: 0.6 }), 0, 0, 0.1); p.castShadow = false;
    return g;
  };
  const eye = picture(-6.2, 4.7, -1.2, Math.PI / 2, 1.9, 1.4, 0.07, W.brass, (g, w, h) => { g.fillStyle = '#7a1f16'; g.fillRect(0, 0, w, h); g.fillStyle = '#d99a76'; g.beginPath(); g.ellipse(w / 2, h / 2, w * 0.45, h * 0.42, 0, 0, 7); g.fill(); });
  const eyeball = add(eye, new T.SphereGeometry(0.44, 32, 24), mat('#f3e7cc', { roughness: 0.2 }), 0, 0, 0.02);
  const iris = new T.Group(); eye.add(iris); iris.position.z = 0.02;
  add(iris, new T.SphereGeometry(0.455, 24, 16, 0, Math.PI * 2, 0, 0.5), mat('#2f7f78', { roughness: 0.15 }), 0, 0, 0, Math.PI / 2); add(iris, new T.SphereGeometry(0.463, 20, 12, 0, Math.PI * 2, 0, 0.24), W.black, 0, 0, 0, Math.PI / 2);
  const skinFlat = mat('#d28f6c', { side: T.DoubleSide });
  const lidTop = add(eye, new T.SphereGeometry(0.48, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), skinFlat, 0, 0, 0.02), lidLow = add(eye, new T.SphereGeometry(0.48, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), skinFlat, 0, 0, 0.02);
  const ear = picture(6.2, 5.0, -3.6, -Math.PI / 2, 1.2, 1.6, -0.08, W.teak, (g, w, h) => { g.fillStyle = '#1f5a55'; g.fillRect(0, 0, w, h); });
  add(ear, tube([[0.1, -0.55, 0.1], [-0.22, -0.35, 0.14], [-0.3, 0.2, 0.2], [0, 0.55, 0.2], [0.3, 0.3, 0.18], [0.18, 0, 0.14], [0.02, -0.2, 0.12], [0.12, -0.5, 0.1]], 0.12, 60), skinFlat); add(ear, tube([[-0.1, 0.2, 0.14], [0.05, 0.32, 0.16], [0.12, 0.12, 0.14], [-0.06, -0.1, 0.13]], 0.07), skinFlat);
  picture(-6.2, 5.5, -4.2, Math.PI / 2, 1.0, 1.3, -0.12, W.teak, (g, w, h) => { const l = g.createLinearGradient(0, 0, 0, h); l.addColorStop(0, '#d9912e'); l.addColorStop(0.6, '#8f2a1a'); l.addColorStop(1, '#2a0d12'); g.fillStyle = l; g.fillRect(0, 0, w, h); g.fillStyle = '#1b0c0a'; g.beginPath(); g.moveTo(0, h); g.lineTo(w * 0.3, h * 0.55); g.lineTo(w * 0.5, h * 0.75); g.lineTo(w * 0.75, h * 0.45); g.lineTo(w, h); g.fill(); g.fillStyle = '#f5dfa0'; g.beginPath(); g.arc(w * 0.6, h * 0.28, 26, 0, 7); g.fill(); });
  picture(4.9, 5.2, -6.62, 0, 1.5, 1.1, 0.1, W.brass, (g, w, h) => { g.fillStyle = '#c98f35'; g.fillRect(0, 0, w, h); g.strokeStyle = '#7a1f16'; g.lineWidth = 12; for (let r = 14; r < 200; r += 28) { g.beginPath(); g.ellipse(w / 2 + r * 0.2, h / 2, r, r * 0.8, r / 60, 0, 7); g.stroke(); } });

  /* bare bulb on a wire */
  const bulb = new T.Group(); bulb.position.set(-0.3, 7.4, -1.8); scene.add(bulb);
  add(bulb, new T.CylinderGeometry(0.025, 0.025, 1.6, 6, 14), W.black, 0, -0.8, 0); add(bulb, new T.CylinderGeometry(0.1, 0.13, 0.25, 16), W.brass, 0, -1.65, 0);
  const bulbMat = glow('#ffd98a', 3.5); add(bulb, new T.SphereGeometry(0.2, 20, 16), bulbMat, 0, -1.92, 0).castShadow = false;

  /* ---------- the mouth ---------- */
  const mouth = new T.Group(); mouth.position.copy(MOUTH); mouth.rotation.x = -1.02; scene.add(mouth); mouthRef.g = mouth; // local z points out of the mouth
  const skinTex = paintTexture(256, 256, (g, w, h) => { g.fillStyle = '#c98363'; g.fillRect(0, 0, w, h); for (let i = 0; i < 2600; i++) { g.fillStyle = `rgba(${rand() < 0.6 ? '120,40,24' : '255,205,170'},${0.16 * rand()})`; g.beginPath(); g.arc(rand() * w, rand() * h, between(0.5, 3), 0, 7); g.fill(); } }, [6, 3]);
  const throatTex = paintTexture(64, 256, (g, w, h) => { const l = g.createLinearGradient(0, h, 0, 0); l.addColorStop(0, '#7d1a14'); l.addColorStop(0.3, '#5a0d0c'); l.addColorStop(0.65, '#1d0304'); l.addColorStop(1, '#050001'); g.fillStyle = l; g.fillRect(0, 0, w, h); for (let y = 20; y < h; y += 26) { g.fillStyle = 'rgba(190,50,36,.28)'; g.fillRect(0, y, w, 9); } });
  const skin = mat('#fff', { map: skinTex, roughness: 0.52, side: T.DoubleSide }, 0), lipM = mat('#96201a', { roughness: 0.3, side: T.DoubleSide }, 0), throatM = mat('#fff', { map: throatTex, roughness: 0.4, side: T.DoubleSide }, 0), gum = mat('#a8403a', { roughness: 0.3 }, 0), ivory = mat('#efdfb4', { roughness: 0.22 }, 0), gold = mat('#e0a02c', { roughness: 0.2, metalness: 0.8 }, 0), pink = mat('#b8443f', { roughness: 0.36 }, 0), hair = mat('#2a140b', { roughness: 0.6, side: T.DoubleSide }, 0);
  const U = 72;
  const grid = (rows, m) => {
    const g = new T.BufferGeometry(), idx = [], uv = [];
    for (let j = 0; j < rows; j++) for (let i = 0; i <= U; i++) { uv.push(i / U, j / rows); if (j < rows - 1 && i < U) { const a = j * (U + 1) + i, b = a + U + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); } }
    g.setAttribute('position', new T.BufferAttribute(new Float32Array(rows * (U + 1) * 3), 3)); g.setAttribute('uv', new T.BufferAttribute(new Float32Array(uv), 2)); g.setIndex(idx);
    add(mouth, g, m);
    return (f) => { const p = g.attributes.position; for (let j = 0; j < rows; j++) for (let i = 0; i <= U; i++) p.setXYZ(j * (U + 1) + i, ...f((i % U) / U * Math.PI * 2, j / (rows - 1))); p.needsUpdate = true; g.computeVertexNormals();
      const n = g.attributes.normal; for (let j = 0; j < rows; j++) { const a = j * (U + 1), b = a + U; const v = V(n.getX(a) + n.getX(b), n.getY(a) + n.getY(b), n.getZ(a) + n.getZ(b)).normalize(); n.setXYZ(a, v.x, v.y, v.z); n.setXYZ(b, v.x, v.y, v.z); } };
  };
  const face3 = grid(20, skin), lips = grid(18, lipM), throat = grid(14, throatM);
  // Opening outline at angle a. o = how open, 0..1.
  const rim = (a, o) => [Math.cos(a) * (2.15 - o * 0.35), Math.sin(a) * (0.2 + o * 1.0) * (Math.sin(a) > 0 ? 1 : 1.12)];
  const fat = (a) => 0.16 + 0.24 * Math.abs(Math.sin(a)) ** 0.7 - (Math.sin(a) > 0 ? 0.1 * Math.exp(-((Math.cos(a)) ** 2) * 60) : -0.04);
  const teeth = [];
  for (const [top, n] of [[1, 9], [-1, 8]]) for (let i = 0; i < n; i++) {
    const f = (i + 0.5) / n, w = 0.29 + 0.1 * Math.sin(f * Math.PI), g = puff(w, 0.42 + 0.14 * Math.sin(f * Math.PI) + between(-0.04, 0.06), 0.24, 0.02);
    teeth.push({ top, a: top > 0 ? Math.PI * (0.15 + 0.7 * f) : -Math.PI * (0.17 + 0.66 * f), tilt: between(-0.14, 0.14), m: add(mouth, g, top > 0 && i === 6 ? gold : ivory) });
  }
  const tongueGeo = new T.SphereGeometry(1, 40, 28), tongueRest = tongueGeo.attributes.position.array.slice(); add(mouth, tongueGeo, pink);
  const uvula = add(mouth, lathe([[0, -0.34], [0.12, -0.28], [0.15, -0.15], [0.06, 0.05], [0.05, 0.3]]), gum);
  const throatLight = new T.PointLight('#ff3a14', 20, 9, 1.6); mouth.add(throatLight); throatLight.position.set(0, 0, -0.1);
  /* moustache: every hair is a flat curved ribbon, re-posed each frame */
  const HAIRS = 340, SEG = 9, hg = new T.BufferGeometry(), hp = new Float32Array(HAIRS * SEG * 3 * 3), hi = [];
  for (let k = 0; k < HAIRS; k++) for (let s = 0; s < SEG - 1; s++) for (let e = 0; e < 3; e++) { const b = (k * SEG + s) * 3, e2 = (e + 1) % 3; hi.push(b + e, b + 3 + e, b + e2, b + 3 + e, b + 3 + e2, b + e2); }
  hg.setAttribute('position', new T.BufferAttribute(hp, 3)); hg.setIndex(hi); add(mouth, hg, hair);
  const hairs = Array.from({ length: HAIRS }, (_, k) => ({ side: k % 2 ? 1 : -1, root: rand() ** 1.15, off: between(-0.13, 0.2), z: between(0.05, 0.36), len: between(0.75, 1.25), ph: rand() * 7, w: between(0.032, 0.062) }));

  function poseMouth(t, b, extra) {
    const wide = Math.min(1.15, 0.2 + 0.85 * Math.max(0, b) + extra), blow = Math.max(0, -b), flap = blow * Math.sin(t * 38) * 0.16;
    const o = wide + flap;
    const R = (a) => { const [x, y] = rim(a, o); return [x, y, fat(a) * (1 + blow * 0.5)]; };
    lips((a, k) => { const [x, y, f] = R(a), c = Math.cos(a), s = Math.sin(a), q = k * Math.PI * 1.35 - 0.6; const out = f * (1 - Math.cos(q)) ; return [x + c * out, y + s * out, Math.sin(q) * f * 1.15 + 0.12 + Math.sin(a * 23) * 0.012 * Math.sin(q)]; });
    face3((a, k) => { const [x, y, f] = R(a), c = Math.cos(a), s = Math.sin(a), out = f * 1.55 + k * (2.0 + 0.5 * Math.abs(c)), up = Math.sin(a) > 0 ? 0.34 : 0.2; return [x + c * out, y + s * out * 0.82, 0.2 + up * Math.sin(Math.min(1, k * 1.5) * Math.PI) - 2.4 * k ** 2.3 + 0.05 * Math.sin(a * 6) * k]; });
    throat((a, k) => { const [x, y] = R(a), q = 1 - 0.55 * k; return [x * q * (1 + 0.12 * Math.sin(k * 5)), y * q * (1 + 0.25 * Math.sin(k * 3)) + 0.12 * k, 0.1 - k * 3.2]; });
    for (const q of teeth) { const [x, y] = rim(q.a, o); q.m.position.set(x * 0.9, y * 0.94 - q.top * 0.17, 0.02 + 0.1 * Math.abs(Math.sin(q.a))); q.m.rotation.set(q.top * -0.12, x * 0.16, q.tilt - x * 0.09 * q.top); }
    const p = tongueGeo.attributes.position, loll = 0.35 + 0.65 * wide;
    for (let i = 0; i < p.count; i++) {
      const x = tongueRest[i * 3], y = tongueRest[i * 3 + 1], z = tongueRest[i * 3 + 2], along = (z + 1) / 2;
      const groove = y > 0 ? 0.2 * Math.exp(-x * x * 14) : 0;
      p.setXYZ(i, x * (0.95 - 0.2 * along) + Math.sin(t * 1.4 + along * 3) * 0.16 * along * loll, -0.32 * o - 0.13 + y * 0.3 - groove * 0.5 - along ** 2 * 0.16 * o + Math.sin(t * 2.1 + along * 4) * 0.05, -1.7 + along * (1.75 + 0.6 * loll));
    }
    p.needsUpdate = true; tongueGeo.computeVertexNormals();
    uvula.position.set(Math.sin(t * 3) * 0.05, 0.42 * o + 0.05, -1.25); uvula.rotation.z = Math.sin(t * 5 + blow * t * 20) * (0.2 + blow * 0.5);
    throatLight.intensity = 8 + 26 * Math.max(0, wide) ** 2;
    const top = rim(Math.PI / 2, o)[1];
    hairs.forEach((q, k) => {
      const x0 = q.side * (0.06 + q.root * 1.25), y0 = top * (1 - 0.32 * q.root ** 2) + 0.62 + q.off - 0.12 * q.root, L = q.len * (1.05 + 0.5 * q.root);
      const wind = Math.max(0, b) * -0.42 + blow * (0.75 + 0.5 * Math.sin(t * 31 + q.ph)), sway = Math.sin(t * 1.7 + q.ph) * 0.05;
      for (let s = 0; s < SEG; s++) {
        const u = s / (SEG - 1), cx = x0 + q.side * L * (u * 0.95), cy = y0 - L * (0.62 * u - 0.72 * u ** 3.2) + (wind * 0.5 + sway) * u * u, cz = 0.5 + q.z + Math.sin(u * Math.PI) * 0.22 - 0.16 * u + wind * 0.5 * u * u, r = q.w * (1 - u * 0.86) * Math.min(1, 0.35 + u * 4);
        for (let e = 0; e < 3; e++) { const n = (k * SEG + s) * 9 + e * 3, A = e * 2.094; hp[n] = cx + Math.cos(A) * r * 0.4; hp[n + 1] = cy + Math.sin(A) * r; hp[n + 2] = cz + Math.cos(A) * r; }
      }
    });
    hg.attributes.position.needsUpdate = true; hg.computeVertexNormals();
  }

  /* ---------- lights ---------- */
  const hemi = new T.HemisphereLight('#4b7f7a', '#4a1c0c', 0.55); scene.add(hemi);
  const spot = (color, power, from, to, angle, shadow) => { const l = new T.SpotLight(color, power, 40, angle, 0.65, 1.25); l.position.set(...from); l.target.position.set(...to); scene.add(l, l.target); if (shadow) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -0.002; l.shadow.normalBias = 0.05; l.shadow.radius = 5; l.shadow.camera.near = 0.5; l.shadow.camera.far = 26; } return l; };
  const teal = spot('#5fe0cc', 78, [4.2, 6.4, 5.2], [-5.2, 2.4, -3.4], 0.62, true);
  const amber = spot('#ffa040', 52, [5.6, 4.6, 2.2], [0.5, 0.4, -2.5], 0.85, true);
  const key = spot('#ffc890', 42, [-3.2, 6.2, 6.4], [0, 0.4, 1.6], 0.42, false);
  const lampLight = new T.PointLight('#ff9c34', 24, 11, 1.7); lampLight.position.set(4.6, 3.3, -0.8); scene.add(lampLight);
  const moonLight = new T.PointLight('#86b8ff', 12, 8, 1.7); moonLight.position.set(-1.6, 4.4, -5.8); scene.add(moonLight);
  const bulbLight = new T.PointLight('#ffd08a', 9, 8, 1.7); scene.add(bulbLight);

  /* ---------- life ---------- */
  let gasp = 0, flicker = 0, blink = 0, hurry = 0, wantHurry = 0, stare = 0, clockT = 0, lastT = 0;
  function pose(t, dt) {
    hurry += (wantHurry - hurry) * Math.min(1, dt * 1.5);
    clockT += dt * (1 + hurry * 1.6);
    gasp = Math.max(0, gasp - dt * 0.9); flicker = Math.max(0, flicker - dt * 1.4);
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches && !still ? 0.15 : 1;
    const b = (breathAt(clockT) + gasp * 0.35) * calm;
    shared.uB.value = b; shared.uT.value = clockT;
    poseMouth(clockT, b, gasp * 0.35);
    cam.position.set(Math.sin(t * 0.21) * 0.32, 3.55 + Math.sin(t * 0.33) * 0.1 - b * 0.12, 6.7 - b * 0.3); cam.lookAt(Math.sin(t * 0.17) * 0.25, 2.35 - b * 0.15, -3); cam.rotation.z += Math.sin(t * 0.26) * 0.018 + b * 0.012;
    pendulum.rotation.z = Math.sin(clockT * 3.3) * 0.26; minuteHand.rotation.z = -t * 0.9 - Math.sin(t * 2.2) * 0.4; hourHand.rotation.z = t * 0.13;
    lamp.rotation.z = 0.1 + b * 0.09 + Math.sin(t * 0.8) * 0.015; bulb.rotation.z = Math.sin(t * 1.3) * 0.13; bulb.rotation.x = b * 0.3 + Math.cos(t * 1.1) * 0.06;
    pictures.forEach((q, i) => { q.g.rotation.z = q.tilt + Math.sin(t * 0.9 + i * 2) * 0.03 + b * 0.09 * (i % 2 ? -1 : 1); });
    bowl.position.set(3.0 + Math.sin(t * 0.5) * 0.18, 4.0 + Math.sin(t * 0.8) * 0.2, -4.6); bowl.rotation.z = Math.sin(t * 0.7) * 0.14 + b * 0.2;
    const f = t * 0.75; fish.position.set(Math.cos(f) * 0.27, Math.sin(t * 1.3) * 0.12 - 0.05, Math.sin(f) * 0.2); fish.rotation.y = -f - Math.PI / 2; tail.rotation.y = Math.sin(t * 9) * 0.5;
    handset.position.set(-3.1 + Math.sin(t * 0.6) * 0.22, 3.55 + Math.sin(t * 0.9) * 0.18, -1.0); handset.rotation.set(Math.sin(t * 0.7) * 0.25, 0.3 + Math.sin(t * 0.5) * 0.3, 0.45 + Math.sin(t * 0.8) * 0.2 + flicker * Math.sin(t * 40) * 0.12);
    // coiled cord from the phone to the floating handset
    { const A = V(-4.95, 2.35, -1.2), B = handset.localToWorld(V(-0.56, -0.25, 0)); handset.updateMatrixWorld(); const p = coilGeo.attributes.position, mid = A.clone().lerp(B, 0.5).add(V(-0.3, -0.75, 0.2)), P = 221, Q = 6, c = V(0, 0, 0);
      for (let i = 0; i < P; i++) { const u = i / (P - 1), w = u * Math.PI * 2 * 26; c.copy(A).multiplyScalar((1 - u) ** 2).addScaledVector(mid, 2 * u * (1 - u)).addScaledVector(B, u * u); const cx = c.x + Math.cos(w) * 0.085, cy = c.y + Math.sin(w) * 0.03, cz = c.z + Math.sin(w) * 0.085; for (let j = 0; j < Q; j++) { const e = j / 5 * Math.PI * 2; p.setXYZ(i * Q + j, cx + Math.cos(w) * Math.cos(e) * 0.022, cy + Math.sin(e) * 0.022, cz + Math.sin(w) * Math.cos(e) * 0.022); } }
      p.needsUpdate = true; coilGeo.computeVertexNormals(); }
    // eye: wanders, then snaps to the room when something happens
    blink = t % 5.3 < 0.16 || (t % 11 > 6 && t % 11 < 6.14) ? 1 : 0; stare = Math.max(0, stare - dt);
    iris.rotation.set(stare ? 0.2 : Math.sin(t * 0.7) * 0.3, stare ? 0.65 : Math.sin(t * 0.43) * 0.6, 0);
    const lid = blink ? 0.02 : 0.95 - 0.35 * Math.max(0, b) + (stare ? 0.3 : 0); lidTop.rotation.x = -lid; lidLow.rotation.x = Math.PI + lid * 0.8;
    moon.rotation.y = t * 0.05; const wink = t % 17 > 15 ? smooth(15, 15.4, t % 17) - smooth(16.4, 17, t % 17) : 0; moonLid.rotation.x = -0.9 + wink * 2.4; moonLid.visible = wink > 0.02;
    const buzz = flicker ? 0.35 + 0.65 * Math.abs(Math.sin(t * 37) * Math.sin(t * 23)) : 1 - 0.05 * Math.sin(t * 13) * Math.sin(t * 7);
    lampLight.intensity = 24 * buzz; shade.emissiveIntensity = 1.5 * buzz; bulbMat.emissiveIntensity = 3.5 * buzz; bulbLight.intensity = 9 * buzz; bulbLight.position.set(-0.3 + Math.sin(bulb.rotation.z) * 1.9, 5.5, -1.8);
    teal.intensity = 78 * (1 - hurry * 0.55) * (0.92 + 0.08 * Math.sin(t * 0.9)); teal.color.set('#5fe0cc').lerp(new T.Color('#ff3018'), hurry * 0.75); amber.intensity = 52 * (0.8 + 0.2 * b) * buzz; key.intensity = 42;
  }

  let scale = 1, raf = 0, busy = false, drawnFrames = 0, counted = 0, since = 0, windows = 0;
  const woke = () => { since = 0; counted = 0; }; // hidden tabs don't draw, so start counting again
  document.addEventListener('visibilitychange', woke);
  const size = () => {
    const w = innerWidth, h = innerHeight, k = Math.min(1, 1920 / (w * Math.min(devicePixelRatio, 1.5))) * Math.min(devicePixelRatio, 1.5) * scale;
    renderer.setPixelRatio(k); renderer.setSize(w, h, false);
    cam.aspect = w / h; cam.fov = w / h > 1.5 ? 72 : 80; cam.updateProjectionMatrix();
  };
  const frame = (ms) => {
    raf = requestAnimationFrame(frame);
    const t = ms / 1000, gap = t - lastT;
    if (gap < (busy ? 1 / 31 : 1 / 62)) return; // lighter while people are playing
    const dt = Math.min(0.1, gap); lastT = t;
    pose(t, dt);
    renderer.shadowMap.needsUpdate = ++drawnFrames % 2 === 0; // shadows every other frame is plenty
    renderer.render(scene, cam);
    // Older laptop? Quietly drop resolution until it keeps up. No real graphics card? A still picture beats a slideshow.
    counted++;
    if (t - since > 1.5) {
      const fps = counted / (t - since), warm = since > 0 && ++windows > 2; // the first few seconds are always slow
      since = t; counted = 0;
      if (warm && !keep && fps < (busy ? 18 : 28)) {
        if (scale > 0.42) { scale = fps < 8 ? 0.4 : scale * 0.8; size(); } else if (fps < 10) { onGiveUp?.(); return; }
      }
    }
    onBreath?.(shared.uB.value, clockT);
  };
  canvas.addEventListener('webglcontextlost', () => { if (raf) onGiveUp?.(); });
  size();
  if (still === undefined) { renderer.shadowMap.autoUpdate = false; addEventListener('resize', size); raf = requestAnimationFrame(frame); } else { clockT = still; pose(still, 0); renderer.render(scene, cam); }
  return {
    // Things that happen in the game make the room react.
    kick(kind) { if (kind === 'gulp') { gasp = 1; stare = 2; } if (kind === 'flicker') { flicker = 1; stare = 1.5; } if (kind === 'look') stare = 1.5; },
    mood({ hurry: u, playing }) { if (u !== undefined) wantHurry = u ? 1 : 0; busy = playing; },
    at(t) { clockT = t; pose(t, 0); renderer.render(scene, cam); },
    info: () => ({ calls: renderer.info.render.calls, triangles: renderer.info.render.triangles }),
    stop() { cancelAnimationFrame(raf); raf = 0; removeEventListener('resize', size); document.removeEventListener('visibilitychange', woke); scene.traverse((o) => { o.geometry?.dispose(); if (o.material) { o.material.map?.dispose(); o.material.dispose(); } }); renderer.dispose(); canvas.remove(); },
  };
}
