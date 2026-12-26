// PureX bottle: proportions measured from the manufacturer renders
// (assets/bottle_front.jpg, 960x1280). 1 unit = 100 px of that render.
// Bottle bottom y=0, dome top y=10.87, body radius 1.315, label y 0.75..7.04.
import * as THREE from 'three';

export const BOTTLE_H = 10.87;

function lathe(pts, seg = 128) {
  return new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r, y)), seg);
}

// Smooth a polyline profile with a centripetal Catmull-Rom curve.
function smoothProfile(pts, n) {
  const c = new THREE.CatmullRomCurve3(pts.map(([r, y]) => new THREE.Vector3(r, y, 0)), false, 'centripetal');
  return c.getSpacedPoints(n).map(v => [Math.max(0, v.x), v.y]);
}

export function buildBottle(labelTex) {
  const root = new THREE.Group();     // positioned / rotated by the page
  const body = new THREE.Group();     // offset so the pivot is the bottle centre
  body.position.y = -BOTTLE_H / 2;
  root.add(body);

  // ---------- materials ----------
  const pet = new THREE.MeshPhysicalMaterial({
    color: 0xffffff, metalness: 0, roughness: 0.05, ior: 1.45,
    transmission: 1, thickness: 2.4,
    attenuationColor: new THREE.Color(0xd5d8db), attenuationDistance: 6.0,
    specularIntensity: 1, envMapIntensity: 1,
  });
  // clear PP over-cap: a light haze over the actuator, like the renders
  const domeMat = new THREE.MeshPhysicalMaterial({
    color: 0xc8cbcf, metalness: 0, roughness: 0.12, transparent: true, opacity: 0.38,
    depthWrite: false, envMapIntensity: 1.2, clearcoat: 1, clearcoatRoughness: 0.08, side: THREE.DoubleSide,
  });
  const actMat = new THREE.MeshPhysicalMaterial({
    color: 0x0a0a0b, roughness: 0.22, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.1,
  });
  const blackGloss = new THREE.MeshPhysicalMaterial({
    color: 0x0b0b0c, roughness: 0.28, metalness: 0, clearcoat: 0.6, clearcoatRoughness: 0.25, envMapIntensity: 0.9,
  });
  const blackRib = new THREE.MeshPhysicalMaterial({
    color: 0x0d0d0e, roughness: 0.42, metalness: 0, clearcoat: 0.25, clearcoatRoughness: 0.4, envMapIntensity: 0.8,
  });
  const labelMat = new THREE.MeshPhysicalMaterial({
    map: labelTex, roughness: 0.5, metalness: 0, clearcoat: 0.2, clearcoatRoughness: 0.5, emissive: 0x141414,
    envMapIntensity: 1.0, side: THREE.FrontSide,
  });
  // Fade the art to the label's black near the silhouette, so neighbouring panel text
  // never shows at the bottle edges (as in the manufacturer renders).
  labelMat.onBeforeCompile = (sh) => {
    sh.fragmentShader = sh.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>
      {
        float ndv = abs(dot(normalize(vNormal), normalize(vViewPosition)));
        float f = smoothstep(0.52, 0.66, ndv);
        diffuseColor.rgb = mix(vec3(0.0055), diffuseColor.rgb * 0.9, f);
      }`);
  };
  const tubeMat = new THREE.MeshStandardMaterial({ color: 0xc2c5c9, roughness: 0.25 });
  const nozzleMat = new THREE.MeshStandardMaterial({ color: 0xf4f4f4, roughness: 0.3, emissive: 0x303030 });
  const dotMat = new THREE.MeshStandardMaterial({ color: 0x2a2a2a, roughness: 0.5 });

  // ---------- PET bottle (filled: treated as one liquid volume) ----------
  const bodyPts = [
    [0, 0.06], [0.45, 0.035], [0.9, 0.01], [1.12, 0.03], [1.23, 0.07], [1.29, 0.13], [1.312, 0.22], [1.315, 0.34],
  ];
  const straight = [];
  for (let y = 0.6; y <= 7.0; y += 0.8) straight.push([1.315, y]);
  const shoulder = smoothProfile([
    [1.315, 7.04], [1.308, 7.30], [1.29, 7.48], [1.255, 7.66], [1.19, 7.84], [1.09, 7.99],
    [0.96, 8.13], [0.84, 8.24], [0.76, 8.32], [0.705, 8.39], [0.68, 8.45],
  ], 40);
  const shell = lathe([...bodyPts, ...straight, ...shoulder, [0.66, 8.5], [0.0, 8.5]], 160);
  const petMesh = new THREE.Mesh(shell, pet);
  body.add(petMesh);

  // dip tube (faint, as in the render)
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 8.3, 8), tubeMat);
  tube.position.set(0.0, 0.3 + 8.3 / 2, -0.05);
  body.add(tube);

  // liquid fill line just under the shoulder, as in the renders
  const fill = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.008, 6, 160), tubeMat);
  fill.rotation.x = Math.PI / 2; fill.position.y = 8.0; body.add(fill);

  // ---------- label band ----------
  // label_art 1120x770 at true aspect = 9.15 units wide for a 6.29 unit tall label,
  // the circumference is 8.36, so ~4.3% of empty margin is trimmed on each side.
  const LR = 1.331, L_BOT = 0.75, L_TOP = 7.04, LH = L_TOP - L_BOT;
  const circ = 2 * Math.PI * LR;
  const artW = LH * (1120 / 770);
  const frac = Math.min(1, circ / artW);
  labelTex.wrapS = THREE.ClampToEdgeWrapping;
  labelTex.repeat.set(frac, 1);
  labelTex.offset.set((1 - frac) / 2, 0);
  // thetaStart = -PI so u = 0.5 (centre panel / PureX logo) faces +Z (camera) at rotation 0
  const labelGeo = new THREE.CylinderGeometry(LR, LR, LH, 256, 1, true, -Math.PI, Math.PI * 2);
  const label = new THREE.Mesh(labelGeo, labelMat);
  label.position.y = L_BOT + LH / 2;
  body.add(label);
  // hairline label edges so the band reads as a wrap, not a painted stripe
  const edgeGeo = new THREE.TorusGeometry(LR - 0.002, 0.008, 6, 200);
  for (const y of [L_BOT, L_TOP]) {
    const e = new THREE.Mesh(edgeGeo, blackRib);
    e.rotation.x = Math.PI / 2; e.position.y = y; body.add(e);
  }

  // ---------- black ribbed collar ----------
  const lip = lathe([
    [0.0, 8.42], [0.66, 8.42], [0.69, 8.43], [0.70, 8.455], [0.70, 8.555], [0.69, 8.575], [0.684, 8.585],
  ], 160);
  body.add(new THREE.Mesh(lip, blackGloss));

  const RIBS = 84, RH = 0.78, RY = 8.58;
  const ribGeo = new THREE.CylinderGeometry(0.69, 0.69, RH, RIBS * 6, 1, true);
  const pos = ribGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), z = pos.getZ(i);
    const a = Math.atan2(x, z);
    const s = Math.cos(a * RIBS);
    const r = 0.676 + 0.014 * Math.sign(s) * Math.pow(Math.abs(s), 0.45);
    pos.setX(i, Math.sin(a) * r); pos.setZ(i, Math.cos(a) * r);
  }
  ribGeo.computeVertexNormals();
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.666, 0.666, RH + 0.04, 96, 1, true), blackRib);
  core.position.y = RY + RH / 2; body.add(core);
  const ribs = new THREE.Mesh(ribGeo, blackRib);
  ribs.position.y = RY + RH / 2;
  body.add(ribs);

  // close the open rib ends so nothing shows through between the ribs
  const ringMat = blackRib.clone(); ringMat.side = THREE.DoubleSide;
  for (const y of [RY + 0.002, RY + RH - 0.002]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.6, 0.692, 96), ringMat);
    ring.rotation.x = -Math.PI / 2; ring.position.y = y; body.add(ring);
  }

  const collarTop = lathe([
    [0.684, 9.36], [0.69, 9.37], [0.685, 9.40], [0.66, 9.43], [0.60, 9.455], [0.50, 9.465], [0.0, 9.465],
  ], 160);
  body.add(new THREE.Mesh(collarTop, blackGloss));

  // ---------- actuator (black pump head inside the dome) ----------
  const act = lathe(smoothProfile([
    [0.0, 9.46], [0.49, 9.46], [0.495, 9.56], [0.49, 9.68], [0.44, 9.72], [0.36, 9.75],
    [0.352, 10.2], [0.348, 10.55], [0.33, 10.6], [0.25, 10.625], [0.0, 10.63],
  ], 60), 96);
  // The pump head is its own group: the page keeps the nozzle facing the viewer
  // (as in all three renders) while the bottle turns underneath.
  const pump = new THREE.Group(); pump.name = 'pump'; body.add(pump);
  pump.add(new THREE.Mesh(act, actMat));

  // nozzle: light disc with dark orifice, facing the front (+Z)
  const nozzle = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.125, 0.05, 40), nozzleMat);
  nozzle.rotation.x = Math.PI / 2; nozzle.position.set(0, 10.34, 0.345);
  pump.add(nozzle);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.11, 0.012, 8, 40), new THREE.MeshStandardMaterial({ color: 0xb8b8b8, roughness: 0.4 }));
  ring.position.set(0, 10.34, 0.372); pump.add(ring);
  const dot = new THREE.Mesh(new THREE.CircleGeometry(0.032, 24), dotMat);
  dot.position.set(0, 10.34, 0.3725); pump.add(dot);

  // ---------- clear dome cap ----------
  const dome = lathe(smoothProfile([
    [0.0, 9.44], [0.54, 9.44], [0.537, 9.62], [0.52, 10.1], [0.50, 10.6], [0.49, 10.76],
    [0.465, 10.835], [0.41, 10.865], [0.25, 10.872], [0.0, 10.872],
  ], 60), 128);
  const domeMesh = new THREE.Mesh(dome, domeMat);
  body.add(domeMesh);

  root.userData = { pet, labelMat };
  return root;
}

// Soft elliptical contact shadow (camera facing), drawn behind the bottle.
export function makeShadowTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const g = c.getContext('2d');
  const grd = g.createRadialGradient(128, 128, 0, 128, 128, 128);
  grd.addColorStop(0, 'rgba(0,0,0,0.5)');
  grd.addColorStop(0.3, 'rgba(0,0,0,0.26)');
  grd.addColorStop(0.65, 'rgba(0,0,0,0.07)');
  grd.addColorStop(1, 'rgba(0,0,0,0)');
  g.fillStyle = grd; g.fillRect(0, 0, 256, 256);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
