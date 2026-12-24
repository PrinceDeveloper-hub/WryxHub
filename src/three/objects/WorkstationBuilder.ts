import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import type { WorkstationMaterials } from '../materials/WorkstationMaterials';

function curvedArcGeo(arcWidth: number, height: number, radius: number, segs = 48): THREE.BufferGeometry {
  const theta = arcWidth / radius;
  const geo = new THREE.PlaneGeometry(arcWidth, height, segs, 1);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const angle = (x / (arcWidth / 2)) * (theta / 2);
    pos.setX(i, Math.sin(angle) * radius);
    pos.setZ(i, radius - Math.cos(angle) * radius);
  }
  geo.computeVertexNormals();
  return geo;
}

function curvedShellGeo(
  arcWidth: number,
  height: number,
  radius: number,
  depth: number,
  segs = 48
): THREE.BufferGeometry {
  const theta = arcWidth / radius;
  const halfH = height / 2;
  const positions: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];

  const arc = (t: number, rOff: number): [number, number] => {
    const a = (t - 0.5) * theta;
    const r = radius + rOff;
    return [Math.sin(a) * r, radius - Math.cos(a) * r];
  };

  // Back (-Z)
  const bStart = 0;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const [bx, bz] = arc(t, depth);
    positions.push(bx, -halfH, bz - depth, bx, halfH, bz - depth);
    uvs.push(t, 0, t, 1);
  }
  for (let i = 0; i < segs; i++) {
    const a = bStart + i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  // Front (+Z)
  const fStart = positions.length / 3;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const [fx, fz] = arc(t, 0);
    positions.push(fx, -halfH, fz, fx, halfH, fz);
    uvs.push(t, 0, t, 1);
  }
  for (let i = 0; i < segs; i++) {
    const a = fStart + i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }

  // Top (+Y)
  const tStart = positions.length / 3;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const [fx, fz] = arc(t, 0);
    const [bx, bz] = arc(t, depth);
    positions.push(fx, halfH, fz, bx, halfH, bz - depth);
    uvs.push(t, 0, t, 1);
  }
  for (let i = 0; i < segs; i++) {
    const a = tStart + i * 2;
    indices.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
  }

  // Bottom (-Y)
  const botStart = positions.length / 3;
  for (let i = 0; i <= segs; i++) {
    const t = i / segs;
    const [fx, fz] = arc(t, 0);
    const [bx, bz] = arc(t, depth);
    positions.push(fx, -halfH, fz, bx, -halfH, bz - depth);
    uvs.push(t, 0, t, 1);
  }
  for (let i = 0; i < segs; i++) {
    const a = botStart + i * 2;
    indices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }

  // Left (-X) & Right (+X) caps
  const lS = positions.length / 3;
  const [lfx, lfz] = arc(0, 0);
  const [lbx, lbz] = arc(0, depth);
  positions.push(lfx, -halfH, lfz, lfx, halfH, lfz, lbx, -halfH, lbz - depth, lbx, halfH, lbz - depth);
  uvs.push(0, 0, 0, 1, 1, 0, 1, 1);
  indices.push(lS, lS + 1, lS + 2, lS + 1, lS + 3, lS + 2);

  const rS = positions.length / 3;
  const [rfx, rfz] = arc(1, 0);
  const [rbx, rbz] = arc(1, depth);
  positions.push(rfx, -halfH, rfz, rfx, halfH, rfz, rbx, -halfH, rbz - depth, rbx, halfH, rbz - depth);
  uvs.push(0, 0, 0, 1, 1, 0, 1, 1);
  indices.push(rS, rS + 2, rS + 1, rS + 1, rS + 2, rS + 3);

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geo.setIndex(indices);
  geo.computeVertexNormals();
  return geo;
}

export function buildInfinityStudioCove(mats: WorkstationMaterials): THREE.Group {
  const group = new THREE.Group();
  const shape = new THREE.Shape();
  const floorZ = 14;
  const backZ = -6.2;
  const r = 2.4;
  shape.moveTo(floorZ, -0.78);
  shape.lineTo(backZ + r, -0.78);
  shape.absarc(backZ + r, -0.78 + r, r, -Math.PI / 2, -Math.PI, true);
  shape.lineTo(backZ, 9.0);
  shape.lineTo(backZ - 0.22, 9.0);
  shape.lineTo(backZ - 0.22, -1.0);
  shape.lineTo(floorZ, -1.0);
  shape.closePath();

  const geo = new THREE.ExtrudeGeometry(shape, { depth: 44, bevelEnabled: false, curveSegments: 64 });
  geo.translate(0, 0, -22);
  geo.rotateY(-Math.PI / 2);

  const cove = new THREE.Mesh(geo, mats.floorConcrete);
  cove.receiveShadow = true;
  group.add(cove);

  // Subtle rear architectural light recess strip
  const recess = new THREE.Mesh(new THREE.BoxGeometry(8.4, 0.018, 0.02), mats.purpleAccent);
  recess.position.set(0, 2.5, -6.12);
  group.add(recess);

  return group;
}

export function buildMinimalDesk(mats: WorkstationMaterials): THREE.Group {
  const group = new THREE.Group();
  const w = 3.55;
  const d = 1.26;
  const halfD = d / 2;

  const profile = new THREE.Shape();
  profile.moveTo(-halfD, 0);
  profile.lineTo(halfD, 0);
  profile.lineTo(halfD, -0.022);
  profile.lineTo(halfD - 0.068, -0.048);
  profile.lineTo(-halfD + 0.04, -0.048);
  profile.lineTo(-halfD, -0.024);
  profile.closePath();

  const geo = new THREE.ExtrudeGeometry(profile, {
    depth: w,
    bevelEnabled: true,
    bevelThickness: 0.008,
    bevelSize: 0.004,
    bevelSegments: 3,
  });
  geo.translate(0, 0, -w / 2);
  geo.rotateY(-Math.PI / 2);

  const slab = new THREE.Mesh(geo, mats.deskWalnut);
  slab.castShadow = true;
  slab.receiveShadow = true;
  group.add(slab);

  const beam = new THREE.Mesh(new RoundedBoxGeometry(w - 0.44, 0.045, 0.14, 2, 0.008), mats.deskSteel);
  beam.position.set(0, -0.072, -0.18);
  group.add(beam);

  const biasLight = new THREE.Mesh(new THREE.BoxGeometry(2.25, 0.009, 0.014), mats.cyanAccent);
  biasLight.position.set(0, -0.05, -0.58);
  group.add(biasLight);

  for (const side of [-1, 1]) {
    const leg = new THREE.Mesh(new RoundedBoxGeometry(0.058, 0.72, 0.12, 2, 0.01), mats.deskSteel);
    leg.position.set(side * (w / 2 - 0.34), -0.41, -0.16);
    leg.castShadow = true;
    leg.receiveShadow = true;
    group.add(leg);

    const foot = new THREE.Mesh(new RoundedBoxGeometry(0.07, 0.024, 0.9, 2, 0.008), mats.deskSteel);
    foot.position.set(side * (w / 2 - 0.34), -0.768, 0.02);
    foot.castShadow = true;
    foot.receiveShadow = true;
    group.add(foot);
  }

  const mat = new THREE.Mesh(new RoundedBoxGeometry(1.52, 0.006, 0.56, 3, 0.003), mats.leatherMat);
  mat.position.set(-0.08, 0.003, 0.22);
  mat.receiveShadow = true;
  group.add(mat);

  return group;
}

export function buildCurvedUltrawide(
  mats: WorkstationMaterials,
  screenMat: THREE.Material
): { group: THREE.Group; screenMesh: THREE.Mesh; chinLed: THREE.Mesh } {
  const group = new THREE.Group();
  const arcW = 1.94;
  const h = 0.82;
  const r = 3.0;
  const depth = 0.044;

  const foot = new THREE.Mesh(new RoundedBoxGeometry(0.44, 0.014, 0.26, 4, 0.006), mats.brushedTitanium);
  foot.position.set(0, 0.007, -0.22);
  foot.castShadow = true;
  foot.receiveShadow = true;
  group.add(foot);

  const arm = new THREE.Mesh(new RoundedBoxGeometry(0.088, 0.48, 0.028, 3, 0.008), mats.brushedTitanium);
  arm.position.set(0, 0.245, -0.29);
  arm.rotation.x = -0.1;
  arm.castShadow = true;
  group.add(arm);

  const head = new THREE.Group();
  head.position.set(0, 0.58, -0.26);
  head.rotation.x = -0.025;

  const shell = new THREE.Mesh(curvedShellGeo(arcW + 0.036, h + 0.036, r, depth, 48), mats.anodizedGray);
  shell.castShadow = true;
  shell.receiveShadow = true;
  head.add(shell);

  const screenMesh = new THREE.Mesh(curvedArcGeo(arcW, h, r, 48), screenMat);
  screenMesh.position.z = 0.003;
  head.add(screenMesh);

  const glass = new THREE.Mesh(curvedArcGeo(arcW + 0.012, h + 0.012, r, 48), mats.smokedGlass);
  glass.position.z = 0.0065;
  head.add(glass);

  const chinLed = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.005, 0.006), mats.cyanAccent.clone());
  chinLed.position.set(0, -h / 2 - 0.014, 0.004);
  head.add(chinLed);

  group.add(head);
  return { group, screenMesh, chinLed };
}

export function buildVerticalMonitor(
  mats: WorkstationMaterials,
  screenMat: THREE.Material
): THREE.Group {
  const group = new THREE.Group();
  const w = 0.56;
  const h = 0.94;

  const foot = new THREE.Mesh(new RoundedBoxGeometry(0.24, 0.012, 0.22, 4, 0.005), mats.brushedTitanium);
  foot.position.set(0, 0.006, -0.02);
  foot.castShadow = true;
  foot.receiveShadow = true;
  group.add(foot);

  const neck = new THREE.Mesh(new RoundedBoxGeometry(0.056, 0.44, 0.024, 3, 0.006), mats.brushedTitanium);
  neck.position.set(0, 0.22, -0.08);
  neck.rotation.x = -0.08;
  neck.castShadow = true;
  group.add(neck);

  const head = new THREE.Group();
  head.position.set(0, 0.61, -0.04);
  head.rotation.x = -0.03;

  const body = new THREE.Mesh(new RoundedBoxGeometry(w + 0.028, h + 0.028, 0.026, 3, 0.008), mats.anodizedGray);
  body.castShadow = true;
  body.receiveShadow = true;
  head.add(body);

  const screen = new THREE.Mesh(new THREE.PlaneGeometry(w, h), screenMat);
  screen.position.z = 0.014;
  head.add(screen);

  const glass = new THREE.Mesh(new THREE.PlaneGeometry(w + 0.01, h + 0.01), mats.smokedGlass);
  glass.position.z = 0.0165;
  head.add(glass);

  group.add(head);
  return group;
}

export function buildMechanicalKeyboard(mats: WorkstationMaterials): THREE.Group {
  const group = new THREE.Group();
  const w = 0.56;
  const d = 0.19;
  const angle = 0.1;

  const wedge = new THREE.Shape();
  wedge.moveTo(-d / 2, 0.003);
  wedge.lineTo(d / 2, 0.003);
  wedge.lineTo(d / 2, 0.016);
  wedge.lineTo(-d / 2, 0.036);
  wedge.closePath();

  const bodyGeo = new THREE.ExtrudeGeometry(wedge, {
    depth: w,
    bevelEnabled: true,
    bevelThickness: 0.004,
    bevelSize: 0.003,
    bevelSegments: 2,
  });
  bodyGeo.translate(0, 0, -w / 2);
  bodyGeo.rotateY(-Math.PI / 2);

  const body = new THREE.Mesh(bodyGeo, mats.anodizedGray);
  body.castShadow = true;
  body.receiveShadow = true;
  group.add(body);

  const bar = new THREE.Mesh(new RoundedBoxGeometry(w * 0.44, 0.011, 0.014, 2, 0.003), mats.brushedTitanium);
  bar.position.set(0, 0.02, -d / 2 - 0.001);
  group.add(bar);

  const rows = 5;
  const cols = 13;
  const keyGeo = new RoundedBoxGeometry(0.034, 0.01, 0.029, 2, 0.003);
  const keys = new THREE.InstancedMesh(keyGeo, mats.keycapMat, rows * cols);
  keys.castShadow = true;
  keys.receiveShadow = true;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  let idx = 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const z = -0.068 + r * 0.034;
      const x = -0.24 + c * 0.04;
      const y = 0.036 - (z + d / 2) * Math.tan(angle);
      const isSpace = r === 4 && c >= 4 && c <= 8;
      if (isSpace && c !== 6) {
        dummy.position.set(0, -10, 0);
        dummy.scale.set(0.0001, 0.0001, 0.0001);
      } else {
        dummy.position.set(x, y + 0.002, z);
        dummy.rotation.set(angle, 0, 0);
        dummy.scale.set(isSpace ? 4.8 : 1.0, 1.0, 1.0);
      }
      dummy.updateMatrix();
      keys.setMatrixAt(idx, dummy.matrix);

      if (r === 0 && c === 0) color.setHex(0xb7f34a);
      else if (r === 2 && c === 12) color.setHex(0x3e6f00);
      else if (c === 0 || c === cols - 1 || r === 4) color.setHex(0x1e201c);
      else color.setHex(0x2f322c);
      keys.setColorAt(idx, color);
      idx++;
    }
  }
  keys.instanceMatrix.needsUpdate = true;
  if (keys.instanceColor) keys.instanceColor.needsUpdate = true;
  group.add(keys);

  return group;
}

export function buildWirelessMouse(mats: WorkstationMaterials): THREE.Group {
  const group = new THREE.Group();
  const geo = new THREE.SphereGeometry(1, 32, 24, 0, Math.PI * 2, 0, Math.PI / 2);
  const pos = geo.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);
    pos.setXYZ(i, x * 0.054 * (1 - Math.max(0, -z) * 0.14), y * 0.044 * (1 - z * 0.2), z * 0.098);
  }
  geo.computeVertexNormals();
  const shell = new THREE.Mesh(geo, mats.mouseShell);
  shell.position.y = 0.004;
  shell.castShadow = true;
  shell.receiveShadow = true;
  group.add(shell);

  const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.009, 0.009, 0.012, 20), mats.brushedTitanium);
  wheel.rotation.z = Math.PI / 2;
  wheel.position.set(0, 0.036, -0.04);
  group.add(wheel);
  return group;
}

export function buildFloatingHeadphones(mats: WorkstationMaterials): {
  baseGroup: THREE.Group;
  headset: THREE.Group;
} {
  const baseGroup = new THREE.Group();

  const plinth = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.155, 0.016, 48), mats.brushedTitanium);
  plinth.position.y = 0.008;
  plinth.castShadow = true;
  plinth.receiveShadow = true;
  baseGroup.add(plinth);

  // Subtle ambient rim dot on plinth
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.125, 0.003, 8, 48), mats.cyanAccent);
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.017;
  baseGroup.add(ring);

  const headset = new THREE.Group();
  headset.position.y = 0.12;

  const arch = new THREE.CatmullRomCurve3([
    new THREE.Vector3(-0.14, 0.19, 0),
    new THREE.Vector3(-0.13, 0.308, 0),
    new THREE.Vector3(0, 0.348, 0),
    new THREE.Vector3(0.13, 0.308, 0),
    new THREE.Vector3(0.14, 0.19, 0),
  ]);
  const band = new THREE.Mesh(new THREE.TubeGeometry(arch, 36, 0.019, 14, false), mats.canopyMesh);
  band.scale.set(1, 1, 1.32);
  band.castShadow = true;
  headset.add(band);

  for (const zOff of [-0.018, 0.018]) {
    const railCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-0.14, 0.155, zOff * 0.4),
      new THREE.Vector3(-0.134, 0.305, zOff * 0.7),
      new THREE.Vector3(0, 0.354, zOff * 0.7),
      new THREE.Vector3(0.134, 0.305, zOff * 0.7),
      new THREE.Vector3(0.14, 0.155, zOff * 0.4),
    ]);
    headset.add(new THREE.Mesh(new THREE.TubeGeometry(railCurve, 32, 0.0045, 10, false), mats.brushedTitanium));
  }

  const cupProfile = [
    new THREE.Vector2(0.001, 0.044),
    new THREE.Vector2(0.056, 0.042),
    new THREE.Vector2(0.072, 0.028),
    new THREE.Vector2(0.074, 0.004),
    new THREE.Vector2(0.064, 0.0),
  ];
  const cupGeo = new THREE.LatheGeometry(cupProfile, 36);
  const cushionGeo = new THREE.TorusGeometry(0.056, 0.019, 16, 36);

  for (const side of [-1, 1]) {
    const ear = new THREE.Group();
    ear.position.set(side * 0.106, 0.146, 0);
    ear.rotation.z = -side * (Math.PI / 2);
    ear.rotation.x = side * 0.08;
    ear.scale.set(1.26, 1.0, 0.94);

    const cup = new THREE.Mesh(cupGeo, mats.anodizedGray);
    cup.castShadow = true;
    cup.receiveShadow = true;
    ear.add(cup);

    const trim = new THREE.Mesh(new THREE.TorusGeometry(0.071, 0.0025, 8, 36), mats.brushedTitanium);
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 0.014;
    ear.add(trim);

    const cushion = new THREE.Mesh(cushionGeo, mats.cushionLeather);
    cushion.rotation.x = Math.PI / 2;
    cushion.position.y = -0.008;
    cushion.castShadow = true;
    ear.add(cushion);

    if (side === 1) {
      const dot = new THREE.Mesh(new THREE.SphereGeometry(0.0035, 10, 10), mats.statusDot);
      dot.position.set(0.052, 0.032, 0.02);
      ear.add(dot);
    }
    headset.add(ear);
  }

  baseGroup.add(headset);
  return { baseGroup, headset };
}

export function buildGlassCommPanel(
  mats: WorkstationMaterials,
  texture: THREE.CanvasTexture,
  w = 0.56,
  h = 0.17
): THREE.Group {
  const group = new THREE.Group();
  const body = new THREE.Mesh(new RoundedBoxGeometry(w, h, 0.008, 3, 0.004), mats.panelGlass);
  group.add(body);
  const face = new THREE.Mesh(
    new THREE.PlaneGeometry(w - 0.01, h - 0.01),
    new THREE.MeshBasicMaterial({ map: texture, transparent: true })
  );
  face.position.z = 0.0052;
  group.add(face);
  return group;
}
