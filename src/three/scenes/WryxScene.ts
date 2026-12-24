import * as THREE from 'three';
import gsap from 'gsap';
import { AssetManager } from '../core/AssetManager';
import type { ScrollRigState } from '../core/scrollTimeline';
import {
  getWorkstationConfig,
  WRYX_PALETTE,
  type InteractableEntry,
  type QualityTier,
  type ThemeMode,
  type WorkstationConfigId,
} from '../core/types';
import { createStudioSoftboxRig, type StudioSoftboxRig } from '../lighting/StudioSoftboxRig';
import { WorkstationMaterials } from '../materials/WorkstationMaterials';
import {
  buildCurvedUltrawide,
  buildFloatingHeadphones,
  buildGlassCommPanel,
  buildMechanicalKeyboard,
  buildMinimalDesk,
  buildVerticalMonitor,
  buildWirelessMouse,
} from '../objects/WorkstationBuilder';
import {
  createFbmFieldMaterial,
  createGraphiteRimOrbMaterial,
  createSignalGridMaterial,
  updateFbmTheme,
  updateGraphiteRimOrbTheme,
  updateSignalGridTheme,
} from '../shaders/clayBackdropShaders';
import { disposeObjectTree } from '../utils/dispose';
import {
  createFloatingPanelTexture,
  createUltrawideDisplay,
  createVerticalSideDisplay,
  type AnimatedDisplaySurface,
} from '../utils/workstationScreens';

interface ClayOrb {
  mesh: THREE.Mesh;
  basePos: THREE.Vector3;
  edgeOffset: THREE.Vector3;
  clusterPos: THREE.Vector3;
  depthFactor: number;
  phase: number;
  speed: number;
  pushX: number;
  pushY: number;
  isLime: boolean;
}

interface NetworkNode {
  basePos: THREE.Vector3;
  pos: THREE.Vector3;
  phase: number;
}

// Restrained orb compositions: radius strictly 0.5–1.15, positioned strictly
// outside the top nav strip and left hero text column at `hero`.
const ORB_SPECS: ReadonlyArray<{ pos: [number, number, number]; r: number; lime: boolean; depth: number }> = [
  { pos: [1.55, 0.28, -3.4], r: 0.56, lime: true, depth: 1.2 },
  { pos: [2.75, 1.05, -5.8], r: 0.78, lime: false, depth: 0.9 },
  { pos: [3.95, -0.15, -7.2], r: 0.92, lime: false, depth: 0.8 },
  { pos: [2.15, -0.32, -4.6], r: 0.52, lime: true, depth: 1.1 },
  { pos: [4.85, 0.85, -10.4], r: 1.12, lime: false, depth: 0.5 },
  { pos: [0.95, 1.12, -8.5], r: 0.68, lime: false, depth: 0.65 },
  { pos: [3.35, 1.25, -11.2], r: 0.62, lime: true, depth: 0.45 },
  { pos: [5.45, -0.25, -9.0], r: 0.88, lime: false, depth: 0.6 },
  { pos: [1.85, -0.45, -6.4], r: 0.74, lime: false, depth: 0.85 },
  { pos: [4.25, 0.55, -5.2], r: 0.5, lime: true, depth: 1.0 },
];

/**
 * Designed 6-layer claymorphism 3D scene driven by one labeled GSAP scroll timeline:
 *  1. Soft graphite #111210 radial base (<=10% lime tint) with subtle pointer ripple
 *  2. Perspective anti-aliased signal grid (6% lime dark / 6% ink light), tilts 8° in wryxos
 *  3. 10 clay orbs (radius 0.5–1.12, max 4 lime, rest graphite with Fresnel lime rim)
 *  4. Live 40-node network with density controlled by scroll timeline
 *  5. Subtle <=2px circular dust Points (<=30% opacity, no streaks; stops in pricing)
 *  6. Clay hero workstation (desk, curved monitor, vertical monitor, headset, panels)
 */
export class WryxScene {
  readonly scene = new THREE.Scene();

  private assets!: AssetManager;
  private mats!: WorkstationMaterials;
  private lighting!: StudioSoftboxRig;

  // Layer 1 & 2
  private fbmMat!: THREE.ShaderMaterial;
  private gridMat!: THREE.ShaderMaterial;
  private gridPlane!: THREE.Mesh;
  private gridOffset = 0;

  // Layer 3: Clay Orbs (max 4 lime, rest graphite clay + thin lime Fresnel rim)
  private orbs: ClayOrb[] = [];
  private orbGroup = new THREE.Group();
  private rimOrbMat!: THREE.ShaderMaterial;
  private limeOrbMat!: THREE.MeshPhysicalMaterial;

  // Layer 4: Live rebuilding 40-node network
  private nodes: NetworkNode[] = [];
  private nodeInstanced!: THREE.InstancedMesh;
  private networkLines!: THREE.LineSegments;
  private networkLinePositions!: Float32Array;
  private networkLineMat!: THREE.LineBasicMaterial;
  private readonly maxSegments = 220;

  // Layer 5: Subtle <=2px dust specks (no white dash streaks!)
  private dustPoints!: THREE.Points;
  private dustPositions!: Float32Array;
  private dustSeeds!: Float32Array;
  private dustMat!: THREE.PointsMaterial;
  private dustCount = 260;
  private readonly dummy = new THREE.Object3D();

  // Layer 6: Clay workstation
  private workstationRoot = new THREE.Group();
  private mainScreen!: AnimatedDisplaySurface;
  private mainScreenMat!: THREE.MeshBasicMaterial;
  private sideScreen!: AnimatedDisplaySurface;
  private panelTexA!: AnimatedDisplaySurface;
  private panelTexB!: AnimatedDisplaySurface;
  private headsetFloatGroup!: THREE.Group;
  private panelA!: THREE.Group;
  private panelB!: THREE.Group;
  private waveBars!: THREE.InstancedMesh;
  private readonly waveCount = 24;

  private interactables: InteractableEntry[] = [];
  private activeConfig: WorkstationConfigId = 'studio';
  private activeTheme: ThemeMode = 'dark';
  private lastUiDraw = -1;
  private lowTierActive = false;

  private readonly animState = {
    headphoneLift: 0.06,
    panelSpread: 1.0,
    waveformGain: 1.0,
  };

  init(renderer: THREE.WebGLRenderer, quality: QualityTier, theme: ThemeMode, _pixelRatio: number): void {
    this.activeTheme = theme;
    this.lowTierActive = quality === 'low';
    const bgHex = theme === 'dark' ? WRYX_PALETTE.graphite : WRYX_PALETTE.bone;
    this.scene.fog = new THREE.Fog(bgHex, 14, 32);

    this.assets = new AssetManager();
    this.mats = new WorkstationMaterials(this.assets, theme);
    this.lighting = createStudioSoftboxRig(this.scene, renderer, quality, theme);

    // Layer 1: Graphite radial base FBM field (<=10% lime)
    this.fbmMat = createFbmFieldMaterial(theme);
    const fbmQuad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.fbmMat);
    fbmQuad.frustumCulled = false;
    fbmQuad.renderOrder = -100;
    this.scene.add(fbmQuad);

    // Layer 2: Perspective anti-aliased signal grid (6% opacity)
    this.gridMat = createSignalGridMaterial(theme);
    this.gridPlane = new THREE.Mesh(new THREE.PlaneGeometry(54, 54), this.gridMat);
    this.gridPlane.rotation.x = -Math.PI / 2;
    this.gridPlane.position.y = -0.82;
    this.scene.add(this.gridPlane);

    // Layer 3: Restrained clay orbs (radius 0.5–1.12, max 4 lime, rest graphite + rim)
    this.rimOrbMat = createGraphiteRimOrbMaterial(theme);
    this.limeOrbMat = this.mats.orbClayLime;
    const sphereGeo = new THREE.SphereGeometry(1, 32, 24);
    const activeSpecs = this.lowTierActive ? ORB_SPECS.slice(0, 8) : ORB_SPECS;

    activeSpecs.forEach((spec, idx) => {
      const mesh = new THREE.Mesh(sphereGeo, spec.lime ? this.limeOrbMat : this.rimOrbMat);
      mesh.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      mesh.scale.setScalar(spec.r);
      this.orbGroup.add(mesh);

      const fanSign = idx % 2 === 0 ? 1 : -1;
      const edgeOffset = new THREE.Vector3(fanSign * 2.6 + spec.pos[0] * 0.25, (idx % 3 - 1) * 0.35, -0.8);
      const angle = (idx / activeSpecs.length) * Math.PI * 2;
      const clusterPos = new THREE.Vector3(
        1.26 + Math.cos(angle) * (0.9 + (idx % 2) * 0.35),
        0.55 + Math.sin(angle) * 0.55,
        -0.4 - (idx % 3) * 0.65
      );

      this.orbs.push({
        mesh,
        basePos: new THREE.Vector3(spec.pos[0], spec.pos[1], spec.pos[2]),
        edgeOffset,
        clusterPos,
        depthFactor: spec.depth,
        phase: idx * 1.1,
        speed: 0.42 + (idx % 4) * 0.12,
        pushX: 0,
        pushY: 0,
        isLime: spec.lime,
      });
    });
    this.scene.add(this.orbGroup);

    // Layer 4: Live rebuilding 40-node network
    const nodeCount = 40;
    const nodeGeo = new THREE.SphereGeometry(0.036, 10, 10);
    this.nodeInstanced = new THREE.InstancedMesh(
      nodeGeo,
      new THREE.MeshBasicMaterial({ color: theme === 'dark' ? WRYX_PALETTE.accent : WRYX_PALETTE.inkLight }),
      nodeCount
    );
    for (let i = 0; i < nodeCount; i++) {
      const a = (i / nodeCount) * Math.PI * 2;
      const r = 2.0 + (i % 3) * 1.2;
      const base = new THREE.Vector3(
        1.1 + Math.cos(a) * r * 1.2,
        0.45 + Math.sin(i * 1.7) * 1.1,
        -2.2 - (i % 5) * 1.2
      );
      this.nodes.push({ basePos: base, pos: base.clone(), phase: i * 0.85 });
    }
    this.scene.add(this.nodeInstanced);

    this.networkLinePositions = new Float32Array(this.maxSegments * 6);
    const lGeo = new THREE.BufferGeometry();
    lGeo.setAttribute('position', new THREE.BufferAttribute(this.networkLinePositions, 3));
    lGeo.setDrawRange(0, 0);
    this.networkLineMat = new THREE.LineBasicMaterial({
      color: theme === 'dark' ? WRYX_PALETTE.accent : WRYX_PALETTE.inkLight,
      transparent: true,
      opacity: theme === 'dark' ? 0.18 : 0.14,
      depthWrite: false,
    });
    this.networkLines = new THREE.LineSegments(lGeo, this.networkLineMat);
    this.scene.add(this.networkLines);

    // Layer 5: Subtle <=2px dust specks (zero streaks, <=35% opacity)
    this.dustCount = this.lowTierActive ? 100 : 260;
    this.dustPositions = new Float32Array(this.dustCount * 3);
    this.dustSeeds = new Float32Array(this.dustCount * 4);
    for (let i = 0; i < this.dustCount; i++) {
      const x = (Math.random() - 0.35) * 14;
      const y = -0.5 + Math.random() * 4.5;
      const z = -10 + Math.random() * 12;
      this.dustSeeds[i * 4] = x;
      this.dustSeeds[i * 4 + 1] = y;
      this.dustSeeds[i * 4 + 2] = z;
      this.dustSeeds[i * 4 + 3] = Math.random() * Math.PI * 2;
      this.dustPositions[i * 3] = x;
      this.dustPositions[i * 3 + 1] = y;
      this.dustPositions[i * 3 + 2] = z;
    }
    const pGeo = new THREE.BufferGeometry();
    pGeo.setAttribute('position', new THREE.BufferAttribute(this.dustPositions, 3));
    this.dustMat = new THREE.PointsMaterial({
      color: theme === 'dark' ? WRYX_PALETTE.bone : WRYX_PALETTE.inkLight,
      size: 2.0,
      sizeAttenuation: false,
      transparent: true,
      opacity: theme === 'dark' ? 0.28 : 0.2,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(pGeo, this.dustMat);
    this.scene.add(this.dustPoints);

    // Layer 6: Hero Clay Workstation
    this.workstationRoot.name = 'WryxClayWorkstation';
    this.workstationRoot.add(buildMinimalDesk(this.mats));

    this.mainScreen = createUltrawideDisplay();
    this.mainScreenMat = new THREE.MeshBasicMaterial({ map: this.mainScreen.texture, color: 0xffffff });
    const ultrawide = buildCurvedUltrawide(this.mats, this.mainScreenMat);
    ultrawide.group.position.set(0.08, 0, -0.14);
    this.workstationRoot.add(ultrawide.group);
    this.interactables.push({
      object: ultrawide.group,
      meta: { id: 'ultrawide', configId: 'display', title: 'Curved monitor', subtitle: 'Live UI (demo)', metric: 'Display' },
    });

    this.sideScreen = createVerticalSideDisplay();
    const sideMat = new THREE.MeshBasicMaterial({ map: this.sideScreen.texture });
    const sideMon = buildVerticalMonitor(this.mats, sideMat);
    sideMon.position.set(-1.38, 0, -0.18);
    sideMon.rotation.y = 0.44;
    this.workstationRoot.add(sideMon);
    this.interactables.push({
      object: sideMon,
      meta: { id: 'side-display', configId: 'studio', title: 'Side monitor', subtitle: 'Zone feed (demo)', metric: 'Studio' },
    });

    const kb = buildMechanicalKeyboard(this.mats);
    kb.position.set(-0.08, 0.006, 0.24);
    this.workstationRoot.add(kb);
    this.interactables.push({
      object: kb,
      meta: { id: 'keyboard', configId: 'workbench', title: 'Keyboard', subtitle: 'WryxOS input', metric: 'Workbench' },
    });

    const mouse = buildWirelessMouse(this.mats);
    mouse.position.set(0.38, 0.006, 0.25);
    mouse.rotation.y = -0.14;
    this.workstationRoot.add(mouse);

    const hp = buildFloatingHeadphones(this.mats);
    hp.baseGroup.position.set(1.26, 0, 0.14);
    hp.baseGroup.rotation.y = -0.5;
    this.headsetFloatGroup = hp.headset;
    this.workstationRoot.add(hp.baseGroup);
    this.interactables.push({
      object: hp.baseGroup,
      meta: { id: 'headphones', configId: 'audio', title: 'Headset', subtitle: 'Voice audio', metric: 'Audio' },
    });

    const barGeo = new THREE.BoxGeometry(0.014, 0.16, 0.014);
    const barMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    this.waveBars = new THREE.InstancedMesh(barGeo, barMat, this.waveCount);
    const col = new THREE.Color();
    for (let i = 0; i < this.waveCount; i++) {
      col.setHex(i % 3 === 0 ? WRYX_PALETTE.accent : 0x5e6258);
      this.waveBars.setColorAt(i, col);
    }
    if (this.waveBars.instanceColor) this.waveBars.instanceColor.needsUpdate = true;
    this.waveBars.position.set(1.28, 0.72, 0.14);
    this.waveBars.rotation.y = -0.32;
    this.workstationRoot.add(this.waveBars);

    this.panelTexA = createFloatingPanelTexture('Voice room', 'Sample preview (demo)', '#B7F34A');
    this.panelTexB = createFloatingPanelTexture('Screen share', 'Saved clips ready', '#B7F34A');
    this.panelA = buildGlassCommPanel(this.mats, this.panelTexA.texture, 0.62, 0.19);
    this.panelA.rotation.y = -0.24;
    this.panelB = buildGlassCommPanel(this.mats, this.panelTexB.texture, 0.6, 0.185);
    this.panelB.rotation.y = 0.26;
    this.workstationRoot.add(this.panelA, this.panelB);

    this.scene.add(this.workstationRoot);
    this.refreshPanelThemes(theme);
  }

  private refreshPanelThemes(theme: ThemeMode): void {
    this.panelTexA.update(0, this.activeConfig, theme);
    this.panelTexB.update(0, this.activeConfig, theme);
  }

  applyLowTier(): void {
    if (this.lowTierActive) return;
    this.lowTierActive = true;
    this.orbs.forEach((orb, idx) => {
      if (idx >= 8) orb.mesh.visible = false;
    });
    this.dustPoints.geometry.setDrawRange(0, Math.floor(this.dustCount / 2));
  }

  getInteractables(): InteractableEntry[] {
    return this.interactables;
  }

  setConfig(id: WorkstationConfigId, reducedMotion: boolean): void {
    this.activeConfig = id;
    const spec = getWorkstationConfig(id);
    this.lighting.setConfig(id, reducedMotion);
    this.mainScreen.update(0, id, this.activeTheme);
    this.sideScreen.update(0, id, this.activeTheme);
    this.lastUiDraw = -1;

    const dur = reducedMotion ? 0 : 0.6;
    if (dur === 0) {
      this.animState.headphoneLift = spec.headphoneLift;
      this.animState.panelSpread = spec.panelSpread;
      this.animState.waveformGain = spec.waveformGain;
      return;
    }
    gsap.to(this.animState, {
      headphoneLift: spec.headphoneLift,
      panelSpread: spec.panelSpread,
      waveformGain: spec.waveformGain,
      duration: dur,
      ease: 'power2.out',
    });
  }

  setTheme(theme: ThemeMode): void {
    this.activeTheme = theme;
    const dark = theme === 'dark';
    const bgHex = dark ? WRYX_PALETTE.graphite : WRYX_PALETTE.bone;
    if (this.scene.fog instanceof THREE.Fog) this.scene.fog.color.setHex(bgHex);
    updateFbmTheme(this.fbmMat, theme);
    updateSignalGridTheme(this.gridMat, theme);
    updateGraphiteRimOrbTheme(this.rimOrbMat, theme);
    this.mats.setTheme(theme);
    this.lighting.setTheme(theme);
    (this.nodeInstanced.material as THREE.MeshBasicMaterial).color.setHex(
      dark ? WRYX_PALETTE.accent : WRYX_PALETTE.inkLight
    );
    this.networkLineMat.color.setHex(dark ? WRYX_PALETTE.accent : WRYX_PALETTE.inkLight);
    this.networkLineMat.opacity = dark ? 0.18 : 0.14;
    this.dustMat.color.setHex(dark ? WRYX_PALETTE.bone : WRYX_PALETTE.inkLight);
    this.dustMat.opacity = dark ? 0.28 : 0.2;
    this.refreshPanelThemes(theme);
  }

  update(ctx: {
    elapsed: number;
    delta: number;
    pointerX: number;
    pointerY: number;
    scrollVelocity: number;
    rig: ScrollRigState;
    trail: THREE.Vector2[];
    trailWeights: Float32Array;
    aspect: number;
    reducedMotion: boolean;
  }): void {
    const t = ctx.reducedMotion ? 0 : ctx.elapsed;
    const rig = ctx.rig;
    const vel = ctx.reducedMotion ? 0 : Math.min(Math.abs(ctx.scrollVelocity), 32);

    // Fog updated from GSAP scroll timeline
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.near = rig.fogNear;
      this.scene.fog.far = rig.fogFar;
    }

    // 1. Shader field uniforms + lime tint + 8-point ripple trail
    this.fbmMat.uniforms.uTime.value = t;
    this.fbmMat.uniforms.uAspect.value = ctx.aspect;
    this.fbmMat.uniforms.uLimeTint.value = rig.limeTint;
    this.fbmMat.uniforms.uTrail.value = ctx.trail;
    this.fbmMat.uniforms.uTrailWeight.value = ctx.trailWeights;

    // 2. Perspective signal grid speed + tilt from scroll timeline
    if (!ctx.reducedMotion) {
      this.gridOffset += ctx.delta * (0.032 * rig.gridSpeed + vel * 0.006);
      this.gridMat.uniforms.uOffset.value = this.gridOffset;
    }
    this.gridPlane.rotation.x = -Math.PI / 2 + THREE.MathUtils.degToRad(rig.gridTiltDeg);

    // 3. Clay orbs: idle bob + pointer push + spread/cluster/sink from scroll timeline
    for (const orb of this.orbs) {
      if (!orb.mesh.visible) continue;
      const targetPushX = ctx.reducedMotion ? 0 : ctx.pointerX * 0.28 * orb.depthFactor;
      const targetPushY = ctx.reducedMotion ? 0 : ctx.pointerY * 0.2 * orb.depthFactor;
      orb.pushX += (targetPushX - orb.pushX) * 0.08;
      orb.pushY += (targetPushY - orb.pushY) * 0.08;

      const bob = ctx.reducedMotion ? 0 : Math.sin(t * orb.speed + orb.phase) * 0.16;
      const x =
        THREE.MathUtils.lerp(orb.basePos.x + orb.edgeOffset.x * rig.orbSpread, orb.clusterPos.x, rig.orbCluster) +
        orb.pushX;
      const y =
        THREE.MathUtils.lerp(orb.basePos.y + orb.edgeOffset.y * rig.orbSpread, orb.clusterPos.y, rig.orbCluster) +
        bob +
        orb.pushY +
        rig.orbSinkY;
      const z = THREE.MathUtils.lerp(
        orb.basePos.z + orb.edgeOffset.z * rig.orbSpread,
        orb.clusterPos.z,
        rig.orbCluster
      );
      orb.mesh.position.set(x, y, z);
    }

    // 4. Live 40-node network with density driven by scroll timeline
    const activeNodes = Math.max(10, Math.floor(this.nodes.length * Math.min(1, rig.networkDensity)));
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      n.pos.set(
        n.basePos.x + Math.sin(t * 0.35 + n.phase) * 0.22,
        n.basePos.y + Math.cos(t * 0.42 + n.phase * 1.3) * 0.18,
        n.basePos.z
      );
      const visibleScale = i < activeNodes ? (i === Math.floor(t * 1.4) % activeNodes ? 1.7 : 1.0) : 0;
      this.dummy.position.copy(n.pos);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.setScalar(visibleScale);
      this.dummy.updateMatrix();
      this.nodeInstanced.setMatrixAt(i, this.dummy.matrix);
    }
    this.nodeInstanced.instanceMatrix.needsUpdate = true;

    let segIdx = 0;
    const thresh = 2.6 + rig.networkDensity * 1.3;
    const threshSq = thresh * thresh;
    for (let i = 0; i < activeNodes && segIdx < this.maxSegments; i++) {
      for (let j = i + 1; j < activeNodes && segIdx < this.maxSegments; j++) {
        if (this.nodes[i].pos.distanceToSquared(this.nodes[j].pos) < threshSq) {
          const o = segIdx * 6;
          this.networkLinePositions[o] = this.nodes[i].pos.x;
          this.networkLinePositions[o + 1] = this.nodes[i].pos.y;
          this.networkLinePositions[o + 2] = this.nodes[i].pos.z;
          this.networkLinePositions[o + 3] = this.nodes[j].pos.x;
          this.networkLinePositions[o + 4] = this.nodes[j].pos.y;
          this.networkLinePositions[o + 5] = this.nodes[j].pos.z;
          segIdx++;
        }
      }
    }
    this.networkLines.geometry.setDrawRange(0, segIdx * 2);
    (this.networkLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    this.networkLineMat.opacity = (this.activeTheme === 'dark' ? 0.14 : 0.12) * (0.4 + 0.6 * rig.networkDensity);

    // 5. Subtle <=2px circular dust specks (stops in pricing where dustFactor -> 0)
    const dustOpacityBase = this.activeTheme === 'dark' ? 0.28 : 0.2;
    this.dustMat.opacity = dustOpacityBase * rig.dustFactor;
    if (!ctx.reducedMotion && rig.dustFactor > 0.01) {
      const driftVel = 1 + vel * 0.04;
      for (let i = 0; i < this.dustCount; i++) {
        const bx = this.dustSeeds[i * 4];
        const by = this.dustSeeds[i * 4 + 1];
        const bz = this.dustSeeds[i * 4 + 2];
        const ph = this.dustSeeds[i * 4 + 3];
        this.dustPositions[i * 3] = bx + Math.sin(t * 0.22 * driftVel + ph) * 0.35;
        this.dustPositions[i * 3 + 1] = by + Math.cos(t * 0.26 * driftVel + ph) * 0.25;
        this.dustPositions[i * 3 + 2] = bz;
      }
      (this.dustPoints.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
    }

    // 6. Hero workstation float + screen glow + panels + acoustic bars
    const glowScale = Math.min(1.35, 0.92 + (rig.screenGlow - 1.0) * 0.45);
    this.mainScreenMat.color.setScalar(glowScale);

    const slowFloat = ctx.reducedMotion ? 0 : Math.sin((t * Math.PI * 2) / 14) * 0.04;
    this.headsetFloatGroup.position.y = 0.08 + this.animState.headphoneLift + slowFloat;
    const sp = this.animState.panelSpread;
    this.panelA.position.set(1.3 * sp, 1.08 + slowFloat * 0.6, 0.02);
    this.panelB.position.set(-1.34 * sp, 1.32 - slowFloat * 0.5, -0.08);

    for (let i = 0; i < this.waveCount; i++) {
      const n = i / (this.waveCount - 1);
      const env = Math.sin(n * Math.PI);
      const amp = (0.2 + Math.abs(Math.sin(t * 2.6 + i * 0.42)) * 0.95 * env) * this.animState.waveformGain;
      this.dummy.position.set((n - 0.5) * 0.56, 0, 0);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, amp, 1);
      this.dummy.updateMatrix();
      this.waveBars.setMatrixAt(i, this.dummy.matrix);
    }
    this.waveBars.instanceMatrix.needsUpdate = true;

    if (!ctx.reducedMotion && ctx.elapsed - this.lastUiDraw > 0.08) {
      this.lastUiDraw = ctx.elapsed;
      this.mainScreen.update(t, this.activeConfig, this.activeTheme);
      this.sideScreen.update(t, this.activeConfig, this.activeTheme);
    }
  }

  dispose(): void {
    this.mainScreen.dispose();
    this.sideScreen.dispose();
    this.panelTexA.dispose();
    this.panelTexB.dispose();
    disposeObjectTree(this.scene, { disposeMaterials: true, skipTextures: false });
    this.lighting.dispose();
    this.mats.dispose();
    this.rimOrbMat.dispose();
    this.interactables = [];
  }
}
