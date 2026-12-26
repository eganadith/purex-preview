import * as THREE from 'three';
import { buildBottle, makeShadowTexture, BOTTLE_H } from './bottle.js';

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
const D2R = Math.PI / 180;
const $ = (s, r = document) => r.querySelector(s);
const $$ = (s, r = document) => [...r.querySelectorAll(s)];

/* ------------------------------------------------------------------ */
/* DOM helpers that do not need WebGL                                  */
/* ------------------------------------------------------------------ */
const io = new IntersectionObserver(es => es.forEach(e => { if (e.isIntersecting) { e.target.classList.add('in'); io.unobserve(e.target); } }), { rootMargin: '0px 0px -8% 0px' });
$$('.io').forEach(el => io.observe(el));

const buybar = $('#buybar');
const isMobile = () => innerWidth <= 760;

/* ------------------------------------------------------------------ */
/* WebGL setup                                                         */
/* ------------------------------------------------------------------ */
const canvas = $('#gl');
let renderer;
try {
  const probe = document.createElement('canvas');
  if (!(probe.getContext('webgl2') || probe.getContext('webgl'))) throw new Error('no webgl');
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false, powerPreference: 'high-performance' });
  if (!renderer.getContext()) throw new Error('no ctx');
} catch (e) {
  document.documentElement.classList.add('no-gl');
  renderer = null;
}

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xffffff);
const camera = new THREE.PerspectiveCamera(7, innerWidth / innerHeight, 20, 400);
const CAM_D = 190;
camera.position.set(0, 0, CAM_D);
const VIEW_H = 2 * CAM_D * Math.tan((camera.fov / 2) * D2R);   // world height visible at z=0

// Product-photo studio for reflections: soft grey sweep, two tall strip softboxes
// (the vertical streaks on the PET), a wide top box and a low fill card.
function studioEnv() {
  const env = new THREE.Scene();
  const room = new THREE.Mesh(new THREE.SphereGeometry(50, 32, 16), new THREE.MeshBasicMaterial({ color: 0xb4b6ba, side: THREE.BackSide }));
  env.add(room);
  const floor = new THREE.Mesh(new THREE.PlaneGeometry(200, 200), new THREE.MeshBasicMaterial({ color: 0xd8d8d8 }));
  floor.rotation.x = -Math.PI / 2; floor.position.y = -14; env.add(floor);
  const box = (w, h, x, y, z, ry, c) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(c, c, c), side: THREE.DoubleSide }));
    m.position.set(x, y, z); m.lookAt(0, y, 0); env.add(m); return m;
  };
  box(5, 46, -16, 2, 12, 0, 5.5);     // left strip
  box(4, 46, 17, 2, 9, 0, 4.5);       // right strip
  box(3, 40, -6, 2, -20, 0, 2.2);     // back-left kicker
  const top = new THREE.Mesh(new THREE.PlaneGeometry(30, 30), new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3, 3), side: THREE.DoubleSide }));
  top.rotation.x = Math.PI / 2; top.position.y = 30; env.add(top);
  box(40, 10, 0, -6, 30, 0, 1.4);     // front fill card
  return env;
}

const bottles = [];
const shadows = [];
let ready = false;

if (renderer) {
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.NeutralToneMapping;
  renderer.toneMappingExposure = 1.0;

  const pmrem = new THREE.PMREMGenerator(renderer);
  scene.environment = pmrem.fromScene(studioEnv(), 0.02).texture;

  const key = new THREE.DirectionalLight(0xffffff, 1.1); key.position.set(-6, 10, 12); scene.add(key);
  const rim = new THREE.DirectionalLight(0xffffff, 0.7); rim.position.set(8, 4, -6); scene.add(rim);

  const tex = await new THREE.TextureLoader().loadAsync('assets/label_tex.jpg').catch(() => null);
  if (!tex) { document.documentElement.classList.add('no-gl'); }
  else {
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.anisotropy = renderer.capabilities.getMaxAnisotropy();
    tex.generateMipmaps = true;
    tex.minFilter = THREE.LinearMipmapLinearFilter;

    const proto = buildBottle(tex);
    const shTex = makeShadowTexture();
    const shMat = new THREE.MeshBasicMaterial({ map: shTex, transparent: true, depthWrite: false, toneMapped: false });
    const shGeo = new THREE.PlaneGeometry(1, 1);
    for (let i = 0; i < 3; i++) {
      const b = i === 0 ? proto : proto.clone();
      scene.add(b); bottles.push(b);
      const s = new THREE.Mesh(shGeo, shMat); s.renderOrder = -1; scene.add(s); shadows.push(s);
    }
    ready = true;
  }
}

/* ------------------------------------------------------------------ */
/* Scroll choreography                                                 */
/* Each bottle state: sx/sy = screen centre (0..1), h = height as a    */
/* fraction of viewport height, rot = Y rotation (deg).                */
/* Label: rot 0 = PureX logo, -127 = "3 surfaces" panel, +127 = back.  */
/* ------------------------------------------------------------------ */
const OFF = { sy: 1.6 };
function layout(m, portrait) {
  if (m) return {
    hero: { sx: .5, sy: .695, h: .43, rot: 0 },
    surfA: { sx: .5, sy: .28, h: .40, rot: -122 }, surfB: { sx: .5, sy: .28, h: .40, rot: -131 },
    cleanA: { sx: .5, sy: .28, h: .40, rot: 122 }, cleanB: { sx: .5, sy: .28, h: .40, rot: 131 },
    slots: [{ sx: .2, sy: .545, h: .35, rot: 0 }, { sx: .5, sy: .545, h: .35, rot: -127 }, { sx: .8, sy: .545, h: .35, rot: 127 }],
    buy: { sx: .5, sy: .29, h: .40, rot: 0 },
  };
  return {
    hero: { sx: .5, sy: .725, h: .50, rot: 0 },
    surfA: { sx: .69, sy: .53, h: .80, rot: -122 }, surfB: { sx: .69, sy: .53, h: .80, rot: -131 },
    cleanA: { sx: .31, sy: .53, h: .80, rot: 122 }, cleanB: { sx: .31, sy: .53, h: .80, rot: 131 },
    slots: [{ sx: .3, sy: .615, h: .50, rot: 0 }, { sx: .5, sy: .615, h: .50, rot: -127 }, { sx: .7, sy: .615, h: .50, rot: 127 }],
    buy: { sx: .68, sy: .52, h: .78, rot: -8 },
  };
}

const secs = {};
let keys = [], L, vh = innerHeight, vw = innerWidth;

function measure() {
  vh = innerHeight; vw = innerWidth;
  L = layout(isMobile(), vh > vw);
  for (const id of ['hero', 'surfaces', 'clean', 'lineup', 'buy']) {
    const el = document.getElementById(id);
    let top = 0, n = el; while (n) { top += n.offsetTop; n = n.offsetParent; }
    secs[id] = { el, top, h: el.offsetHeight, pinEnd: top + el.offsetHeight - vh };
  }
  const S = secs, ln = S.lineup, lLen = ln.pinEnd - ln.top;
  const below = (slot) => ({ ...slot, sy: 1.45 });
  // keyframes: scrollY -> [b0, b1, b2]
  keys = [
    [0, [L.hero, below(L.slots[1]), below(L.slots[2])]],
    [S.surfaces.top, [L.surfA, below(L.slots[1]), below(L.slots[2])]],
    [S.surfaces.pinEnd, [L.surfB, below(L.slots[1]), below(L.slots[2])]],
    [S.clean.top, [L.cleanA, below(L.slots[1]), below(L.slots[2])]],
    [S.clean.pinEnd, [L.cleanB, below(L.slots[1]), below(L.slots[2])]],
    [ln.top, [L.slots[0], below(L.slots[1]), below(L.slots[2])]],
    [ln.top + lLen * .38, [L.slots[0], L.slots[1], below(L.slots[2])]],
    [ln.top + lLen * .72, [L.slots[0], L.slots[1], L.slots[2]]],
    [ln.pinEnd, [L.slots[0], L.slots[1], L.slots[2]]],
  ];
  // the hero shot sits lower until the intro finishes
  renderer && resize();
}

const ease = t => t * t * (3 - 2 * t);
const lerp = (a, b, t) => a + (b - a) * t;
function mix(a, b, t) { return { sx: lerp(a.sx, b.sx, t), sy: lerp(a.sy, b.sy, t), h: lerp(a.h, b.h, t), rot: lerp(a.rot, b.rot, t) }; }

const INSPECT = new URLSearchParams(location.search).get('view');
if (INSPECT) document.documentElement.classList.add('inspect');
function targets(y) {
  const S = secs;
  if (INSPECT) {
    const r = { front: 0, side: -127, back: 127 }[INSPECT] ?? +INSPECT;
    return [{ sx: .5, sy: .5, h: .849, rot: r }, { ...L.slots[1], sy: 3 }, { ...L.slots[2], sy: 3 }];
  }
  // final CTA: bottle rides in with the section
  const buyTopScreen = S.buy.top - y;               // px from viewport top
  if (buyTopScreen < vh * 1.05) {
    const t = { ...L.buy, sy: L.buy.sy + buyTopScreen / vh };
    const idle = reduce ? 0 : Math.sin(performance.now() / 2600) * 10;
    t.rot += idle;
    return [t, { ...L.slots[1], sy: 3 }, { ...L.slots[2], sy: 3 }];
  }
  if (y >= keys[keys.length - 1][0]) {
    const off = (y - keys[keys.length - 1][0]) / vh;
    return keys[keys.length - 1][1].map(s => ({ ...s, sy: s.sy - off }));
  }
  let i = 0; while (i < keys.length - 2 && y >= keys[i + 1][0]) i++;
  const [y0, s0] = keys[i], [y1, s1] = keys[i + 1];
  const t = ease(Math.min(1, Math.max(0, (y - y0) / Math.max(1, y1 - y0))));
  return s0.map((s, k) => mix(s, s1[k], t));
}

/* ------------------------------------------------------------------ */
/* Text choreography inside the pinned scenes                          */
/* ------------------------------------------------------------------ */
const feats = $$('#surfaces .feat'), dots = $$('#surfaces .dots i');
const ticks = $$('#clean .ticks li');
const caps = $$('#lineup .cap');
const afters = { surfaces: $('#surfaces .after'), clean: $('#clean .after') };
const lineCta = $('#lineup .lineup__cta');

function pinProgress(id, y) {
  const s = secs[id];
  return (y - s.top) / Math.max(1, s.pinEnd - s.top);
}
function updateText(y) {
  const m = isMobile();
  // live = scene is on screen enough to show its heading
  for (const id of ['surfaces', 'clean', 'lineup']) {
    const p = pinProgress(id, y);
    secs[id].el.classList.toggle('live', id === 'lineup' ? (p > -0.1 && p < 1.4) : (p > -0.35 && p < 1.3));
  }
  const ps = pinProgress('surfaces', y);
  const th = [0.04, 0.32, 0.6];
  let active = -1;
  th.forEach((t, i) => { if (ps > t) active = i; });
  feats.forEach((f, i) => {
    f.classList.toggle('on', i <= active);
    f.classList.toggle('dim', m ? i < active : false);
  });
  dots.forEach((d, i) => d.classList.toggle('on', i === Math.max(0, active)));
  afters.surfaces.classList.toggle('on', ps > 0.72);

  const pc = pinProgress('clean', y);
  ticks.forEach((t, i) => t.classList.toggle('on', pc > -0.1 + i * 0.17));
  afters.clean.classList.toggle('on', pc > 0.55);

  const pl = pinProgress('lineup', y);
  caps.forEach((c, i) => c.classList.toggle('on', pl > [-0.05, 0.3, 0.64][i]));
  lineCta.classList.toggle('on', pl > 0.78);

  // sticky buy bar: always on mobile, after the hero on desktop, hidden over the final CTA
  const nearBuy = y > secs.buy.top - vh * 0.6;
  const inLine = pl > -0.2 && pl < 1.05;
  buybar.classList.toggle('show', m ? true : (y > vh * 0.6 && !nearBuy && !inLine));
}

/* ------------------------------------------------------------------ */
/* Render loop                                                         */
/* ------------------------------------------------------------------ */
const cur = [null, null, null];
const t0 = performance.now();
let running = true, lastY = -1;

function resize() {
  const w = innerWidth, h = innerHeight;
  renderer.setSize(w, h, false);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
}

function place(i, s, time) {
  const b = bottles[i], sh = shadows[i];
  const onScreen = s.sy > -0.7 && s.sy < 1.7;
  b.visible = sh.visible = onScreen;
  if (!onScreen) return false;
  const scale = (s.h * VIEW_H) / BOTTLE_H;
  const bob = (reduce || INSPECT) ? 0 : Math.sin(time * 1.25 + i * 1.7) * 0.0075;
  const x = (s.sx - 0.5) * VIEW_H * camera.aspect;
  const y = (0.5 - (s.sy + bob)) * VIEW_H;
  b.position.set(x, y, 0);
  b.scale.setScalar(scale);
  const sway = (reduce || INSPECT) ? 0 : Math.sin(time * 0.55 + i) * 2.5;
  const pump = b.getObjectByName('pump');
  if (pump) pump.rotation.y = -(s.rot + sway) * D2R;
  b.rotation.set((reduce || INSPECT) ? 0 : Math.sin(time * 0.8 + i) * 0.012, (s.rot + sway) * D2R, (reduce || INSPECT) ? 0 : Math.sin(time * 0.7 + i * 2) * 0.018);
  // contact shadow: below the bottle base, shrinks a little as the bottle bobs up
  const baseY = (0.5 - (s.sy + s.h / 2)) * VIEW_H;
  const lift = 1 - bob * 18;
  sh.position.set(x, baseY - s.h * VIEW_H * 0.012, -2);
  sh.scale.set(s.h * VIEW_H * 0.36 * lift, s.h * VIEW_H * 0.05 * lift, 1);
  sh.material.opacity = 0.9;
  return true;
}

function step(time, y) {
  if (y !== lastY) { updateText(y); lastY = y; }
  if (!ready) return;
  const tg = targets(y);
  // intro: the hero bottle rises into view
  const intro = reduce ? 1 : Math.min(1, time / 1.6);
  if (intro < 1 && y < vh * 0.2) tg[0] = { ...tg[0], sy: tg[0].sy + (1 - ease(intro)) * 0.75, rot: tg[0].rot - (1 - ease(intro)) * 50 };
  let any = false;
  for (let i = 0; i < 3; i++) {
    const t = tg[i];
    if (!cur[i] || reduce) cur[i] = { ...t, sy: i === 0 && !reduce ? t.sy + 0.75 : t.sy };
    const c = cur[i];
    const k = intro < 1 ? 0.2 : 0.14;
    // snap when both are far off-screen so the bottle never flies across the page
    const offBoth = (c.sy > 1.7 || c.sy < -0.7) && (t.sy > 1.7 || t.sy < -0.7);
    for (const p of ['sx', 'sy', 'h', 'rot']) c[p] = offBoth ? t[p] : lerp(c[p], t[p], k);
    if (place(i, c, time)) any = true;
  }
  if (any) renderer.render(scene, camera);
  canvas.style.visibility = any ? 'visible' : 'hidden';
}

let manual = false;
function frame(now) {
  requestAnimationFrame(frame);
  if (manual) return;
  if (!running) return;
  step((now - t0) / 1000, scrollY);
}

addEventListener('resize', () => { measure(); }, { passive: true });
document.addEventListener('visibilitychange', () => { running = !document.hidden; });
addEventListener('load', measure);
document.fonts && document.fonts.ready.then(measure);
measure();
requestAnimationFrame(frame);

// expose for capture tooling
window.__purex = { secs, measure, manual: (v) => { manual = v; }, tick: (time) => step(time, scrollY) };
