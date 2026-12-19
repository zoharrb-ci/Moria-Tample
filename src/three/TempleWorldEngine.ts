import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { SpatialAudioEngine } from '../audio/spatialAudio';
import { LIGHTING_PRESETS, STATIONS } from '../data/content';
import type { CameraMode, Gender, LightingMode } from '../types';
import {
  createAtmosphericParticles,
  createEnvironmentFoliage,
  createHumanCharacter,
  createMountMoriahAndTemple,
  createStationPavilion,
  makeLabelSprite,
  type HumanRig,
  type StationVisual,
  type TempleAssets,
} from './models';
import { createProceduralTextures, type ProceduralTextureSet } from './textures';

export type NearbyTarget =
  | null
  | { type: 'entrance'; label: string }
  | { type: 'gate'; label: string }
  | { type: 'station'; id: number; label: string };

export interface ArcadeSnapshot {
  progress: number;
  timeLeft: number;
  duration: number;
  lives: number;
  maxLives: number;
  stability: number;
  statusText?: string;
  phaseLabel?: string;
  inWindow?: boolean;
  strikeFlash?: boolean;
}

export interface EngineCallbacks {
  onNearbyChange: (target: NearbyTarget) => void;
  onInteract: (target: NonNullable<NearbyTarget>) => void;
  onArcadeUpdate: (snapshot: ArcadeSnapshot) => void;
  onArcadeComplete: (stationId: number) => void;
  onArcadeFail: (stationId: number, reason: string) => void;
  onContextLost: (lost: boolean) => void;
  onToast: (msg: string) => void;
}

interface PeerActor {
  rig: HumanRig;
  radius: number;
  angle: number;
  speed: number;
}

const SIMON_FREQS = [293.66, 392.0, 493.88]; // D4, G4, B4
const SIMON_ROUNDS: number[][] = [
  [0, 2, 1],
  [2, 0, 1, 2],
  [1, 0, 2, 2, 0, 1],
];
const ARCADE_DURATIONS = [120, 90, 90, 90];
const MAX_LIVES = 3;

const HASHTIYA_LAYERS = [
  { name: 'אדמה — עיגון גופני', color: 0x10b981, freq: 293.66 },
  { name: 'מים חיים — כיור וטהרה', color: 0x0ea5e9, freq: 369.99 },
  { name: 'קהילה — אבני היסוד', color: 0xf59e0b, freq: 440.0 },
  { name: 'כוונה — מוקד הלב', color: 0xa855f7, freq: 587.33 },
];

const SPAWN_POS = new THREE.Vector3(0, 0, 14.5);
const _targetCamPos = new THREE.Vector3();
const _targetLookAt = new THREE.Vector3();
const _currentLookAt = new THREE.Vector3(0, 8, -14);

function detectSoftwareGl(): boolean {
  try {
    const probeCanvas = document.createElement('canvas');
    const gl = probeCanvas.getContext('webgl2');
    if (!gl) return true;
    const ext = gl.getExtension('WEBGL_debug_renderer_info');
    const param = ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER;
    const gpu = String(gl.getParameter(param));
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    return /SwiftShader|llvmpipe|softpipe|Software|Basic Render/i.test(gpu);
  } catch {
    return true;
  }
}

export class TempleWorldEngine {
  private container: HTMLElement;
  private audio: SpatialAudioEngine;
  private callbacks: EngineCallbacks;
  private isSoftwareGl: boolean;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private hemiLight: THREE.HemisphereLight;
  private keyLight: THREE.DirectionalLight;
  private rimLight: THREE.DirectionalLight;
  private starField: THREE.Points;

  private textures: ProceduralTextureSet;
  private worldGroup: THREE.Group;
  private arcadeGroup: THREE.Group;
  private groundMesh!: THREE.Mesh;
  private walkMarker!: THREE.Mesh;
  private temple!: TempleAssets;
  private stationVisuals: StationVisual[] = [];
  private peers: PeerActor[] = [];
  private particles!: { points: THREE.Points; baseY: Float32Array; speeds: Float32Array };
  private disposables: Array<{ dispose: () => void }> = [];

  private playerRig: HumanRig | null = null;
  private playerRingsGroup: THREE.Group | null = null;
  private playerPos = SPAWN_POS.clone();
  private yaw = Math.PI;
  private gender: Gender = 'female';
  private completedStations: [boolean, boolean, boolean, boolean] = [false, false, false, false];
  private lightingMode: LightingMode = 0;
  private cameraMode: CameraMode = 0;
  private started = false;
  private paused = false;
  private gateUnlocked = false;

  // Free mouse camera orbit & zoom state
  private orbitYawOffset = 0;
  private orbitPitch = 0.42;
  private orbitDist = 12.2;
  private overviewDist = 44;

  // Click-to-move / click-to-interact state
  private walkTarget: THREE.Vector3 | null = null;
  private pendingInteract: NearbyTarget = null;
  private raycaster = new THREE.Raycaster();
  private pointerNDC = new THREE.Vector2();
  private isDragging = false;
  private pointerDownPos = { x: 0, y: 0 };
  private prevPointerPos = { x: 0, y: 0 };
  private pointerMovedDist = 0;
  private activePointerId: number | null = null;
  private mouseNormX = 0; // -1..1 for mouse steering inside Bridge / Sync arcade

  private integrationBeam: THREE.Mesh | null = null;
  private integrationRingsGroup: THREE.Group | null = null;

  // Arcade mini-game state
  private inArcade = false;
  private arcadeType = -1;
  private arcadeTimer = 0;
  private arcadeDuration = 90;
  private arcadeTimeLeft = 90;
  private arcadeLives = MAX_LIVES;
  private arcadeProgress = 0;
  private arcadeStability = 100;
  private arcadeFinished = false;
  private arcadeFailed = false;
  private arcadeStrikeFlash = false;
  private strikeFlashTimer = 0;
  private arcadeStatus = '';
  private arcadeLastEmit = 0;
  private arcadeMeshes: THREE.Mesh[] = [];
  private arcadeFailTimeout: number | null = null;

  // Station 0 (Even HaShtiya 4-layer ritual) state
  private holdStoneActive = false;
  private hsLockedLayers = 0;
  private hsLayerRings: THREE.Mesh[] = [];
  private hsLockedTiers: THREE.Mesh[] = [];
  private hsWaterRipples: THREE.Mesh[] = [];
  private hsBeaconGroup: THREE.Group | null = null;
  private hsInWindow = false;
  private hsPhaseAngle = 0;
  private hsFinalHoldProgress = 0;

  // Station 1 (Simon 3 rounds) state
  private simonRoundIdx = 0;
  private simonSeq: number[] = [];
  private simonInput: number[] = [];
  private simonPlaying = false;
  private simonTimeouts: number[] = [];

  // Station 2 (Bridge) & 3 (Sync) state
  private bridgeBallX = 0;
  private syncPlayerX = 0;
  private syncTargetX = 0;

  // Input state
  private keys: Record<string, boolean> = {};
  private touchMove = { fwd: 0, turn: 0 };
  private lastNearbyKey = '';

  // Loop state
  private frameId = 0;
  private disposed = false;
  private prevTime = 0;
  private elapsed = 0;

  constructor(container: HTMLElement, audio: SpatialAudioEngine, callbacks: EngineCallbacks) {
    this.container = container;
    this.audio = audio;
    this.callbacks = callbacks;
    this.isSoftwareGl = detectSoftwareGl();

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(LIGHTING_PRESETS[0].skyHex);
    this.scene.fog = new THREE.Fog(
      LIGHTING_PRESETS[0].fogHex,
      LIGHTING_PRESETS[0].fogNear,
      LIGHTING_PRESETS[0].fogFar,
    );

    const w = Math.max(1, container.clientWidth);
    const h = Math.max(1, container.clientHeight);
    this.camera = new THREE.PerspectiveCamera(56, w / h, 0.2, 260);
    this.camera.position.set(22, 16, 26);

    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = LIGHTING_PRESETS[0].exposure;
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2));
    this.renderer.setSize(w, h);
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.touchAction = 'none';
    this.renderer.domElement.style.cursor = 'grab';
    this.container.appendChild(this.renderer.domElement);

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.disposables.push(envTex);
    pmrem.dispose();

    this.hemiLight = new THREE.HemisphereLight(0xbfdcf5, 0x8b7355, 1.05);
    this.scene.add(this.hemiLight);

    this.keyLight = new THREE.DirectionalLight(0xfff3db, 2.1);
    this.keyLight.position.set(32, 48, 26);
    if (!this.isSoftwareGl) {
      this.keyLight.castShadow = true;
      this.keyLight.shadow.mapSize.set(2048, 2048);
      this.keyLight.shadow.camera.near = 4;
      this.keyLight.shadow.camera.far = 140;
      const d = 48;
      this.keyLight.shadow.camera.left = -d;
      this.keyLight.shadow.camera.right = d;
      this.keyLight.shadow.camera.top = d;
      this.keyLight.shadow.camera.bottom = -d;
      this.keyLight.shadow.bias = -0.0005;
      this.keyLight.shadow.normalBias = 0.03;
    }
    this.scene.add(this.keyLight);

    this.rimLight = new THREE.DirectionalLight(0xb7d5f0, 0.7);
    this.rimLight.position.set(-28, 22, -38);
    this.scene.add(this.rimLight);

    this.textures = createProceduralTextures(this.renderer.capabilities.getMaxAnisotropy());
    this.worldGroup = new THREE.Group();
    this.arcadeGroup = new THREE.Group();
    this.arcadeGroup.visible = false;
    this.scene.add(this.worldGroup, this.arcadeGroup);

    this.starField = this.buildStarField();
    this.scene.add(this.starField);

    this.buildWorld();
    this.applyLighting(this.lightingMode);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.prevTime = performance.now();
    this.tick();
  }

  private buildStarField(): THREE.Points {
    const count = 400;
    const pos = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const r = 110 + Math.random() * 50;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.42;
      pos[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
      pos[i * 3 + 1] = Math.cos(phi) * r + 14;
      pos[i * 3 + 2] = Math.sin(phi) * Math.sin(theta) * r;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xeef2ff,
      size: 0.75,
      transparent: true,
      opacity: 0.0,
      depthWrite: false,
    });
    this.disposables.push(geo, mat);
    return new THREE.Points(geo, mat);
  }

  private buildWorld(): void {
    const castShadow = !this.isSoftwareGl;

    const groundGeo = new THREE.PlaneGeometry(260, 260);
    const groundMat = new THREE.MeshStandardMaterial({
      map: this.textures.grass,
      roughness: 0.96,
      metalness: 0.0,
    });
    this.groundMesh = new THREE.Mesh(groundGeo, groundMat);
    this.groundMesh.rotation.x = -Math.PI / 2;
    this.groundMesh.receiveShadow = true;
    this.worldGroup.add(this.groundMesh);

    // Click-to-move golden ring marker on ground
    this.walkMarker = new THREE.Mesh(
      new THREE.RingGeometry(0.55, 0.85, 28),
      new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    );
    this.walkMarker.rotation.x = -Math.PI / 2;
    this.walkMarker.visible = false;
    this.worldGroup.add(this.walkMarker);

    const plazaGeo = new THREE.CylinderGeometry(12.2, 13.0, 0.22, 48);
    const plazaMat = new THREE.MeshStandardMaterial({
      map: this.textures.plazaMarble,
      roughness: 0.52,
      metalness: 0.04,
    });
    const plaza = new THREE.Mesh(plazaGeo, plazaMat);
    plaza.position.y = 0.11;
    plaza.receiveShadow = true;
    this.worldGroup.add(plaza);

    const compassRing = new THREE.Mesh(
      new THREE.TorusGeometry(3.2, 0.12, 8, 40),
      new THREE.MeshStandardMaterial({
        color: 0xd4a017,
        emissive: 0xb45309,
        emissiveIntensity: 0.35,
        metalness: 0.85,
        roughness: 0.25,
      }),
    );
    compassRing.rotation.x = Math.PI / 2;
    compassRing.position.set(0, 0.24, 9.6);
    this.worldGroup.add(compassRing);

    const entranceLabel = makeLabelSprite('פנינו אל המרכז · חידת כניסה (E)', '#d4a017', 6.4);
    entranceLabel.position.set(0, 2.7, 9.6);
    this.worldGroup.add(entranceLabel);

    this.temple = createMountMoriahAndTemple(this.textures, castShadow);
    this.worldGroup.add(this.temple.group);

    const pathMat = new THREE.MeshStandardMaterial({
      map: this.textures.jerusalemStone,
      bumpMap: this.textures.jerusalemStoneBump,
      bumpScale: 0.04,
      roughness: 0.78,
    });
    this.stationVisuals = STATIONS.map((st) => {
      const len = Math.hypot(st.pos.x, st.pos.z);
      const path = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.12, len), pathMat);
      path.position.set(st.pos.x / 2, 0.06, st.pos.z / 2);
      path.rotation.y = Math.atan2(st.pos.x, st.pos.z);
      path.receiveShadow = true;
      this.worldGroup.add(path);

      const vis = createStationPavilion(st, this.textures, castShadow);
      vis.group.userData.stationId = st.id;
      this.worldGroup.add(vis.group);
      return vis;
    });

    const foliage = createEnvironmentFoliage(castShadow);
    this.worldGroup.add(foliage.group);
    this.disposables.push(...foliage.disposables);

    this.particles = createAtmosphericParticles(this.textures);
    this.worldGroup.add(this.particles.points);

    const peerDefs: Array<{ name: string; gender: Gender; color: number; radius: number; angle: number; speed: number }> = [
      { name: 'נועה', gender: 'female', color: 0x10b981, radius: 9.6, angle: 0.6, speed: 0.11 },
      { name: 'דניאל', gender: 'male', color: 0xd97706, radius: 11.2, angle: 2.5, speed: -0.09 },
      { name: 'מאיה', gender: 'female', color: 0x9333ea, radius: 12.6, angle: 4.3, speed: 0.08 },
    ];
    this.peers = peerDefs.map((d) => {
      const rig = createHumanCharacter(d.gender, d.color, this.textures, castShadow);
      const label = makeLabelSprite(d.name, '#' + d.color.toString(16).padStart(6, '0'), 3.1);
      label.position.y = 3.05;
      rig.group.add(label);
      this.worldGroup.add(rig.group);
      return { rig, radius: d.radius, angle: d.angle, speed: d.speed };
    });

    this.rebuildPlayer();
  }

  private rebuildPlayer(): void {
    if (this.playerRig) {
      this.worldGroup.remove(this.playerRig.group);
    }
    const color = this.gender === 'female' ? 0xc0396f : 0x1d6fa5;
    this.playerRig = createHumanCharacter(this.gender, color, this.textures, !this.isSoftwareGl);
    this.playerRig.group.position.copy(this.playerPos);
    this.playerRig.group.rotation.y = this.yaw;
    this.worldGroup.add(this.playerRig.group);
    this.rebuildPlayerRings();
  }

  private rebuildPlayerRings(): void {
    if (!this.playerRig) return;
    if (this.playerRingsGroup) {
      this.playerRig.group.remove(this.playerRingsGroup);
    }
    const g = new THREE.Group();
    STATIONS.forEach((st, idx) => {
      if (!this.completedStations[idx]) return;
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(0.88 + idx * 0.14, 0.045, 10, 32),
        new THREE.MeshStandardMaterial({
          color: st.color,
          emissive: st.color,
          emissiveIntensity: 0.85,
          roughness: 0.25,
        }),
      );
      ring.rotation.x = Math.PI / 2 + idx * 0.22;
      ring.position.y = 1.2 + idx * 0.16;
      g.add(ring);
    });
    this.playerRingsGroup = g;
    this.playerRig.group.add(g);
  }

  public getTerrainHeight(x: number, z: number): number {
    const tz = z - -16;
    const dist = Math.hypot(x, tz);
    if (Math.abs(x) <= 4.6 && tz >= 9.6 && tz <= 20.0) {
      return Math.max(0, Math.min(5.4, ((20.0 - tz) / 10.4) * 5.4));
    }
    if (dist <= 14.3) return 5.4;
    if (dist <= 20.2) return 3.2 + ((20.2 - dist) / (20.2 - 14.3)) * (5.4 - 3.2);
    if (dist <= 29.4) return ((29.4 - dist) / (29.4 - 20.2)) * 3.2;
    return 0;
  }

  private resolveCollisions(pos: THREE.Vector3): void {
    pos.x = Math.max(-42, Math.min(42, pos.x));
    pos.z = Math.max(-42, Math.min(42, pos.z));

    const minX = -10.8;
    const maxX = 10.8;
    const minZ = -22.2;
    const maxZ = -13.0;
    if (pos.x > minX && pos.x < maxX && pos.z > minZ && pos.z < maxZ) {
      const dLeft = Math.abs(pos.x - minX);
      const dRight = Math.abs(maxX - pos.x);
      const dFront = Math.abs(maxZ - pos.z);
      const dBack = Math.abs(pos.z - minZ);
      const m = Math.min(dLeft, dRight, dFront, dBack);
      if (m === dFront) pos.z = maxZ;
      else if (m === dBack) pos.z = minZ;
      else if (m === dLeft) pos.x = minX;
      else pos.x = maxX;
    }

    const circles = [
      { x: -7.9, z: -10.6, r: 1.75 },
      { x: 7.9, z: -10.6, r: 1.75 },
      { x: 0, z: -7.8, r: 1.25 },
    ];
    for (const c of circles) {
      const dx = pos.x - c.x;
      const dz = pos.z - c.z;
      const d = Math.hypot(dx, dz);
      if (d < c.r && d > 0.001) {
        pos.x = c.x + (dx / d) * c.r;
        pos.z = c.z + (dz / d) * c.r;
      }
    }
  }

  public setStarted(started: boolean): void {
    this.started = started;
  }

  public setPaused(paused: boolean): void {
    this.paused = paused;
  }

  public setGender(gender: Gender): void {
    if (this.gender === gender) return;
    this.gender = gender;
    this.rebuildPlayer();
  }

  public setCompletedStations(arr: [boolean, boolean, boolean, boolean]): void {
    this.completedStations = [...arr] as [boolean, boolean, boolean, boolean];
    this.rebuildPlayerRings();
    this.stationVisuals.forEach((sv, idx) => {
      const mat = sv.ringMesh.material as THREE.MeshStandardMaterial;
      mat.emissiveIntensity = arr[idx] ? 1.3 : 0.65;
    });
  }

  public setCameraMode(mode: CameraMode): void {
    this.cameraMode = mode;
    this.orbitYawOffset = 0;
    if (mode === 1) {
      this.orbitPitch = 0.0;
    } else if (mode === 0) {
      this.orbitPitch = 0.42;
    }
  }

  public resetCameraAngle(): void {
    this.orbitYawOffset = 0;
    this.orbitPitch = this.cameraMode === 1 ? 0 : 0.42;
    this.orbitDist = 12.2;
    this.overviewDist = 44;
  }

  public resetToStart(): void {
    this.walkTarget = null;
    this.pendingInteract = null;
    this.walkMarker.visible = false;
    this.playerPos.copy(SPAWN_POS);
    this.playerPos.y = this.getTerrainHeight(this.playerPos.x, this.playerPos.z);
    this.yaw = Math.PI;
    this.resetCameraAngle();
  }

  public applyLighting(mode: LightingMode): void {
    this.lightingMode = mode;
    const preset = LIGHTING_PRESETS[mode];
    this.scene.background = new THREE.Color(preset.skyHex);
    if (this.scene.fog instanceof THREE.Fog) {
      this.scene.fog.color.setHex(preset.fogHex);
      this.scene.fog.near = preset.fogNear;
      this.scene.fog.far = preset.fogFar;
    }
    this.hemiLight.color.setHex(preset.hemiSkyHex);
    this.hemiLight.groundColor.setHex(preset.hemiGroundHex);
    this.hemiLight.intensity = preset.hemiIntensity;
    this.keyLight.color.setHex(preset.keyHex);
    this.keyLight.intensity = preset.keyIntensity;
    this.keyLight.position.set(preset.keyPos[0], preset.keyPos[1], preset.keyPos[2]);
    this.rimLight.color.setHex(preset.rimHex);
    this.rimLight.intensity = preset.rimIntensity;
    this.renderer.toneMappingExposure = preset.exposure;

    const starMat = this.starField.material as THREE.PointsMaterial;
    starMat.opacity = mode === 2 ? 0.85 : mode === 1 ? 0.25 : 0.0;
  }

  public setTouchInput(fwd: number, turn: number): void {
    this.touchMove.fwd = fwd;
    this.touchMove.turn = turn;
    if (fwd !== 0 || turn !== 0) {
      this.walkTarget = null;
      this.pendingInteract = null;
      this.walkMarker.visible = false;
    }
  }

  public teleportNear(target: 'entrance' | 'gate' | number): void {
    this.walkTarget = null;
    this.pendingInteract = null;
    this.walkMarker.visible = false;
    if (target === 'entrance') {
      this.playerPos.set(0, 0, 12.6);
      this.yaw = Math.PI;
    } else if (target === 'gate') {
      this.playerPos.set(0, 0, 4.2);
      this.yaw = Math.PI;
    } else {
      const st = STATIONS[target];
      if (!st) return;
      const dist = Math.hypot(st.pos.x, st.pos.z);
      const nx = st.pos.x / dist;
      const nz = st.pos.z / dist;
      this.playerPos.set(st.pos.x - nx * 5.2, 0, st.pos.z - nz * 5.2);
      this.yaw = Math.atan2(nx, nz);
    }
    this.playerPos.y = this.getTerrainHeight(this.playerPos.x, this.playerPos.z);
    this.orbitYawOffset = 0;
  }

  public triggerIntegrationEffect3D(): void {
    if (this.gateUnlocked) return;
    this.gateUnlocked = true;
    this.audio.setIntegrationBoost(true);

    const beamGeo = new THREE.CylinderGeometry(2.4, 5.4, 56, 32, 1, true);
    const beamMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.28,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.integrationBeam = new THREE.Mesh(beamGeo, beamMat);
    this.integrationBeam.position.set(0, 31, -14.2);
    this.worldGroup.add(this.integrationBeam);

    this.integrationRingsGroup = new THREE.Group();
    this.integrationRingsGroup.position.set(0, 14.0, -11.4);
    STATIONS.forEach((st, idx) => {
      const ring = new THREE.Mesh(
        new THREE.TorusGeometry(2.6 + idx * 0.52, 0.12, 12, 48),
        new THREE.MeshStandardMaterial({
          color: st.color,
          emissive: st.color,
          emissiveIntensity: 1.15,
          roughness: 0.18,
          metalness: 0.4,
        }),
      );
      ring.rotation.x = Math.PI / 2 + idx * 0.22;
      this.integrationRingsGroup!.add(ring);
    });
    this.worldGroup.add(this.integrationRingsGroup);
  }

  // ---- 3D Arcade Mini-Games (Extended timers, 3 lives, mouse control, upgraded Even HaShtiya) ----
  private emitArcade(force = false, overrideStatus?: string): void {
    const now = performance.now();
    if (!force && now - this.arcadeLastEmit < 80) return;
    this.arcadeLastEmit = now;

    if (overrideStatus !== undefined) this.arcadeStatus = overrideStatus;

    let phaseLabel: string | undefined;
    if (this.arcadeType === 0) {
      if (this.hsLockedLayers < 4) {
        phaseLabel = `שכבה ${this.hsLockedLayers + 1} מתוך 4: ${HASHTIYA_LAYERS[this.hsLockedLayers].name}`;
      } else {
        phaseLabel = 'שלב סופי: חתימת אבן השתייה — החזיקו לייצוב!';
      }
    } else if (this.arcadeType === 1) {
      phaseLabel = `סבב ${this.simonRoundIdx + 1} מתוך ${SIMON_ROUNDS.length} (${this.simonSeq.length} צלילים)`;
    } else if (this.arcadeType === 2) {
      phaseLabel = 'שמרו על איזון דינמי (עכבר או חצים)';
    } else if (this.arcadeType === 3) {
      phaseLabel = 'התאמה לכדור האור הזהוב (עכבר או חצים)';
    }

    this.callbacks.onArcadeUpdate({
      progress: Math.round(this.arcadeProgress),
      timeLeft: Math.max(0, Math.ceil(this.arcadeTimeLeft)),
      duration: this.arcadeDuration,
      lives: this.arcadeLives,
      maxLives: MAX_LIVES,
      stability: Math.round(this.arcadeStability),
      statusText: this.arcadeStatus,
      phaseLabel,
      inWindow: this.arcadeType === 0 ? this.hsInWindow : undefined,
      strikeFlash: this.arcadeStrikeFlash,
    });
  }

  private applyArcadeStrike(reason: string): void {
    if (this.arcadeFinished || this.arcadeFailed) return;
    this.arcadeLives = Math.max(0, this.arcadeLives - 1);
    this.arcadeStrikeFlash = true;
    this.strikeFlashTimer = 0.7;
    this.audio.playError();

    if (this.arcadeLives <= 0) {
      this.triggerArcadeFail(reason);
      return;
    }

    this.emitArcade(true, `${reason} — נותרו ${this.arcadeLives} פסילות`);
  }

  private triggerArcadeFail(reason: string): void {
    if (this.arcadeFailed || this.arcadeFinished) return;
    this.arcadeFailed = true;
    this.clearSimonTimeouts();
    this.audio.playError();
    this.emitArcade(true, `נפסלתם (${reason}) — חוזרים לנקודת ההתחלה של המשחק...`);

    const failedStationId = this.arcadeType;
    if (this.arcadeFailTimeout !== null) window.clearTimeout(this.arcadeFailTimeout);
    this.arcadeFailTimeout = window.setTimeout(() => {
      this.arcadeFailTimeout = null;
      this.exitArcade();
      this.resetToStart();
      this.callbacks.onArcadeFail(failedStationId, reason);
    }, 1850);
  }

  public startArcade(stationId: number): void {
    this.clearSimonTimeouts();
    if (this.arcadeFailTimeout !== null) {
      window.clearTimeout(this.arcadeFailTimeout);
      this.arcadeFailTimeout = null;
    }
    this.inArcade = true;
    this.arcadeType = stationId;
    this.arcadeTimer = 0;
    this.arcadeDuration = ARCADE_DURATIONS[stationId] ?? 90;
    this.arcadeTimeLeft = this.arcadeDuration;
    this.arcadeLives = MAX_LIVES;
    this.arcadeProgress = 0;
    this.arcadeStability = 100;
    this.arcadeFinished = false;
    this.arcadeFailed = false;
    this.arcadeStrikeFlash = false;
    this.strikeFlashTimer = 0;
    this.holdStoneActive = false;
    this.mouseNormX = 0;
    this.bridgeBallX = 0;
    this.syncPlayerX = 0;
    this.syncTargetX = 0;
    this.hsLockedLayers = 0;
    this.hsInWindow = false;
    this.hsPhaseAngle = 0;
    this.hsFinalHoldProgress = 0;
    this.hsLayerRings = [];
    this.hsLockedTiers = [];
    this.hsWaterRipples = [];
    this.hsBeaconGroup = null;
    this.simonRoundIdx = 0;
    this.simonInput = [];
    this.simonPlaying = false;
    this.orbitYawOffset = 0;

    this.worldGroup.visible = false;
    this.arcadeGroup.visible = true;

    while (this.arcadeGroup.children.length > 0) {
      this.arcadeGroup.remove(this.arcadeGroup.children[0]);
    }
    this.arcadeMeshes = [];

    const st = STATIONS[stationId];

    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(8.8, 9.2, 0.5, 44),
      new THREE.MeshStandardMaterial({
        map: this.textures.plazaMarble,
        roughness: 0.48,
      }),
    );
    floor.position.y = -0.25;
    floor.receiveShadow = true;
    this.arcadeGroup.add(floor);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(8.4, 0.14, 10, 48),
      new THREE.MeshStandardMaterial({
        color: st.color,
        emissive: st.color,
        emissiveIntensity: 0.72,
      }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.05;
    this.arcadeGroup.add(rim);

    if (stationId === 0) {
      // Upgraded Even HaShtiya 4-Layer Bedrock Ritual Arena
      const pool = new THREE.Mesh(
        new THREE.CircleGeometry(6.8, 44),
        new THREE.MeshPhysicalMaterial({
          color: 0x0c4a6e,
          emissive: 0x0284c7,
          emissiveIntensity: 0.25,
          roughness: 0.08,
          metalness: 0.18,
          clearcoat: 1.0,
        }),
      );
      pool.rotation.x = -Math.PI / 2;
      pool.position.y = 0.03;
      this.arcadeGroup.add(pool);

      // Animated expanding ripple rings in the living water basin
      for (let i = 0; i < 3; i++) {
        const rp = new THREE.Mesh(
          new THREE.TorusGeometry(2.1 + i * 1.45, 0.04, 6, 44),
          new THREE.MeshBasicMaterial({
            color: 0x7dd3fc,
            transparent: true,
            opacity: 0.45,
          }),
        );
        rp.rotation.x = Math.PI / 2;
        rp.position.y = 0.06;
        this.arcadeGroup.add(rp);
        this.hsWaterRipples.push(rp);
      }

      // Natural layered bedrock base
      const rockBase = new THREE.Mesh(
        new THREE.CylinderGeometry(2.1, 2.8, 0.85, 8),
        new THREE.MeshStandardMaterial({ map: this.textures.jerusalemStone, roughness: 0.84 }),
      );
      rockBase.position.y = 0.42;
      rockBase.rotation.y = 0.3;
      this.arcadeGroup.add(rockBase);

      // 4 cardinal golden meridian alignment beacons around the rim
      this.hsBeaconGroup = new THREE.Group();
      for (let i = 0; i < 4; i++) {
        const ang = (i * Math.PI) / 2;
        const pillar = new THREE.Mesh(
          new THREE.BoxGeometry(0.45, 1.85, 0.45),
          new THREE.MeshStandardMaterial({ map: this.textures.jerusalemStone, roughness: 0.7 }),
        );
        pillar.position.set(Math.cos(ang) * 5.2, 0.92, Math.sin(ang) * 5.2);
        pillar.lookAt(0, 0.92, 0);
        this.hsBeaconGroup.add(pillar);

        const cap = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.28),
          new THREE.MeshStandardMaterial({
            color: HASHTIYA_LAYERS[i].color,
            emissive: HASHTIYA_LAYERS[i].color,
            emissiveIntensity: 0.65,
          }),
        );
        cap.position.set(Math.cos(ang) * 5.2, 2.15, Math.sin(ang) * 5.2);
        this.hsBeaconGroup.add(cap);
      }
      this.arcadeGroup.add(this.hsBeaconGroup);

      // 4 interlocking foundation stone tiers (descend & glow as each layer locks)
      HASHTIYA_LAYERS.forEach((layer, idx) => {
        const tier = new THREE.Mesh(
          new THREE.TorusGeometry(2.35 - idx * 0.3, 0.24, 12, 32),
          new THREE.MeshPhysicalMaterial({
            color: layer.color,
            emissive: layer.color,
            emissiveIntensity: 0.12,
            roughness: 0.25,
            clearcoat: 0.7,
            transparent: true,
            opacity: 0.3,
          }),
        );
        tier.rotation.x = Math.PI / 2;
        tier.position.y = 3.8 + idx * 0.55;
        this.arcadeGroup.add(tier);
        this.hsLockedTiers.push(tier);

        // Orbiting active ring representing alignment phase
        const ring = new THREE.Mesh(
          new THREE.TorusGeometry(3.35 - idx * 0.32, 0.11, 10, 48),
          new THREE.MeshStandardMaterial({
            color: layer.color,
            emissive: layer.color,
            emissiveIntensity: idx === 0 ? 1.0 : 0.2,
            transparent: true,
            opacity: idx === 0 ? 0.95 : 0.25,
          }),
        );
        ring.position.y = 2.65;
        ring.userData.layerIdx = idx;
        this.arcadeGroup.add(ring);
        this.hsLayerRings.push(ring);
      });

      // Central floating Even HaShtiya heart stone (clickable & holdable!)
      const stone = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.18, 0),
        new THREE.MeshPhysicalMaterial({
          color: st.color,
          emissive: st.color,
          emissiveIntensity: 0.55,
          roughness: 0.14,
          clearcoat: 1.0,
        }),
      );
      stone.position.set(0, 2.65, 0);
      stone.userData.isCoreStone = true;
      this.arcadeGroup.add(stone);
      this.arcadeMeshes.push(stone);

      // Fixed front golden alignment arrow marker
      const marker = new THREE.Mesh(
        new THREE.ConeGeometry(0.38, 0.85, 6),
        new THREE.MeshStandardMaterial({
          color: 0xfacc15,
          emissive: 0xf59e0b,
          emissiveIntensity: 1.1,
        }),
      );
      marker.position.set(0, 0.95, 3.6);
      this.arcadeGroup.add(marker);
    } else if (stationId === 1) {
      // Singing Choshen Stones (3 progressive rounds) — directly clickable in 3D!
      const colors = [0x10b981, 0xf59e0b, 0x0ea5e9];
      colors.forEach((c, i) => {
        const pad = new THREE.Mesh(
          new THREE.BoxGeometry(2.4, 1.05, 2.4),
          new THREE.MeshPhysicalMaterial({
            color: c,
            emissive: c,
            emissiveIntensity: 0.25,
            roughness: 0.18,
            clearcoat: 0.85,
          }),
        );
        pad.position.set((i - 1) * 3.2, 0.72, 0);
        pad.userData.simonPadIdx = i;
        this.arcadeGroup.add(pad);
        this.arcadeMeshes.push(pad);
      });
      this.simonSeq = SIMON_ROUNDS[0];
      this.replaySimonSequence();
    } else if (stationId === 2) {
      // Swaying Cedar Rope Bridge Balance
      const pivot = new THREE.Mesh(
        new THREE.ConeGeometry(0.95, 1.5, 8),
        new THREE.MeshStandardMaterial({ map: this.textures.jerusalemStone, roughness: 0.8 }),
      );
      pivot.position.y = 0.75;
      this.arcadeGroup.add(pivot);

      const plank = new THREE.Mesh(
        new THREE.BoxGeometry(8.4, 0.36, 2.6),
        new THREE.MeshStandardMaterial({ map: this.textures.cedarWood, roughness: 0.72 }),
      );
      plank.position.y = 1.65;
      this.arcadeGroup.add(plank);
      this.arcadeMeshes.push(plank);

      const ball = new THREE.Mesh(
        new THREE.SphereGeometry(0.65, 24, 24),
        new THREE.MeshPhysicalMaterial({
          color: st.color,
          emissive: st.color,
          emissiveIntensity: 0.55,
          roughness: 0.14,
          clearcoat: 1.0,
        }),
      );
      ball.position.set(0, 2.48, 0);
      this.arcadeGroup.add(ball);
      this.arcadeMeshes.push(ball);
    } else {
      // Synchronization Dance
      const targetOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.75, 24, 24),
        new THREE.MeshPhysicalMaterial({
          color: 0xfacc15,
          emissive: 0xf59e0b,
          emissiveIntensity: 0.8,
          roughness: 0.15,
        }),
      );
      targetOrb.position.set(0, 2.4, -0.4);
      this.arcadeGroup.add(targetOrb);
      this.arcadeMeshes.push(targetOrb);

      const playerOrb = new THREE.Mesh(
        new THREE.SphereGeometry(0.62, 24, 24),
        new THREE.MeshPhysicalMaterial({
          color: st.color,
          emissive: st.color,
          emissiveIntensity: 0.65,
          roughness: 0.15,
        }),
      );
      playerOrb.position.set(0, 2.4, 1.35);
      this.arcadeGroup.add(playerOrb);
      this.arcadeMeshes.push(playerOrb);
    }

    this.emitArcade(true, st.arcadeInstruction);
    this.camera.position.set(0, 6.2, 12.6);
    this.camera.lookAt(0, 2.0, 0);
  }

  public setHoldStone(active: boolean): void {
    this.holdStoneActive = active;
  }

  public lockFoundationLayer(): void {
    if (!this.inArcade || this.arcadeType !== 0 || this.arcadeFinished || this.arcadeFailed) return;
    if (this.hsLockedLayers >= 4) return;
    this.audio.unlock();

    if (!this.hsInWindow) {
      this.applyArcadeStrike('הטבעת עדיין לא במרכז הזהב — המתינו לרגע ההתאמה');
      return;
    }

    // Lock current layer!
    const layerIdx = this.hsLockedLayers;
    const layer = HASHTIYA_LAYERS[layerIdx];
    this.audio.playChime(layer.freq, 0.55, 0.2);

    const tier = this.hsLockedTiers[layerIdx];
    if (tier) {
      tier.position.y = 0.92 + layerIdx * 0.34;
      const mat = tier.material as THREE.MeshPhysicalMaterial;
      mat.opacity = 1.0;
      mat.emissiveIntensity = 1.15;
    }

    const ring = this.hsLayerRings[layerIdx];
    if (ring) {
      ring.visible = false;
    }

    this.hsLockedLayers += 1;
    this.arcadeStability = Math.min(100, this.arcadeStability + 25);
    this.hsInWindow = false;
    this.hsPhaseAngle = 0.85;

    if (this.hsLockedLayers < 4) {
      const nextRing = this.hsLayerRings[this.hsLockedLayers];
      if (nextRing) {
        const nm = nextRing.material as THREE.MeshStandardMaterial;
        nm.opacity = 0.95;
        nm.emissiveIntensity = 1.0;
      }
      this.arcadeProgress = this.hsLockedLayers * 20;
      this.emitArcade(true, `מעולה! שכבת "${layer.name}" ננעלה. כעת עצבו את "${HASHTIYA_LAYERS[this.hsLockedLayers].name}"`);
    } else {
      this.arcadeProgress = 80;
      this.emitArcade(true, 'ארבע השכבות נעולות! החזיקו עכשיו (רווח או הכפתור) לחתימה סופית של אבן השתייה');
    }
  }

  private clearSimonTimeouts(): void {
    this.simonTimeouts.forEach((id) => window.clearTimeout(id));
    this.simonTimeouts = [];
    this.simonPlaying = false;
  }

  public replaySimonSequence(): void {
    if (!this.inArcade || this.arcadeType !== 1 || this.arcadeFailed) return;
    this.clearSimonTimeouts();
    this.simonPlaying = true;
    this.audio.unlock();
    this.simonSeq.forEach((padIdx, i) => {
      const id = window.setTimeout(() => {
        this.audio.playChime(SIMON_FREQS[padIdx], 0.42, 0.16);
        const mesh = this.arcadeMeshes[padIdx];
        if (mesh) {
          const mat = mesh.material as THREE.MeshPhysicalMaterial;
          mat.emissiveIntensity = 1.45;
          const offId = window.setTimeout(() => {
            mat.emissiveIntensity = 0.25;
          }, 360);
          this.simonTimeouts.push(offId);
        }
        if (i === this.simonSeq.length - 1) {
          const doneId = window.setTimeout(() => {
            this.simonPlaying = false;
          }, 380);
          this.simonTimeouts.push(doneId);
        }
      }, i * 620 + 200);
      this.simonTimeouts.push(id);
    });
  }

  public pressSimonPad(idx: number): void {
    if (!this.inArcade || this.arcadeType !== 1 || this.arcadeFinished || this.arcadeFailed || this.simonPlaying) {
      return;
    }
    this.audio.unlock();
    this.audio.playChime(SIMON_FREQS[idx], 0.3, 0.16);
    const mesh = this.arcadeMeshes[idx];
    if (mesh) {
      const mat = mesh.material as THREE.MeshPhysicalMaterial;
      mat.emissiveIntensity = 1.35;
      window.setTimeout(() => {
        mat.emissiveIntensity = 0.25;
      }, 220);
    }

    this.simonInput.push(idx);
    if (this.simonSeq[this.simonInput.length - 1] !== idx) {
      this.simonInput = [];
      this.applyArcadeStrike('רצף שגוי! האזינו שוב לרצף');
      if (!this.arcadeFailed) {
        const replayId = window.setTimeout(() => this.replaySimonSequence(), 850);
        this.simonTimeouts.push(replayId);
      }
      return;
    }

    const roundBase = (this.simonRoundIdx / SIMON_ROUNDS.length) * 100;
    const roundFrac = (this.simonInput.length / this.simonSeq.length) * (100 / SIMON_ROUNDS.length);
    this.arcadeProgress = Math.round(roundBase + roundFrac);

    if (this.simonInput.length === this.simonSeq.length) {
      if (this.simonRoundIdx < SIMON_ROUNDS.length - 1) {
        this.simonRoundIdx += 1;
        this.simonSeq = SIMON_ROUNDS[this.simonRoundIdx];
        this.simonInput = [];
        this.audio.playSuccess();
        this.emitArcade(true, `סבב הושלם! עוברים לסבב ${this.simonRoundIdx + 1} מתוך ${SIMON_ROUNDS.length}`);
        const nextId = window.setTimeout(() => this.replaySimonSequence(), 1000);
        this.simonTimeouts.push(nextId);
      } else {
        this.finishArcade(1);
      }
    } else {
      this.emitArcade(true);
    }
  }

  private finishArcade(stationId: number): void {
    if (this.arcadeFinished || this.arcadeFailed) return;
    this.arcadeFinished = true;
    this.arcadeProgress = 100;
    this.audio.playSuccess();
    this.emitArcade(
      true,
      `האתגר הושלם! אספתם את ${STATIONS[stationId].ringName} (תו: ${STATIONS[stationId].codeChar})`,
    );
    this.callbacks.onArcadeComplete(stationId);
  }

  public exitArcade(): void {
    this.clearSimonTimeouts();
    if (this.arcadeFailTimeout !== null) {
      window.clearTimeout(this.arcadeFailTimeout);
      this.arcadeFailTimeout = null;
    }
    this.inArcade = false;
    this.arcadeType = -1;
    this.arcadeFailed = false;
    this.holdStoneActive = false;
    this.arcadeGroup.visible = false;
    this.worldGroup.visible = true;
    this.resetCameraAngle();
  }

  private updateArcade(dt: number): void {
    this.arcadeTimer += dt;
    if (this.strikeFlashTimer > 0) {
      this.strikeFlashTimer = Math.max(0, this.strikeFlashTimer - dt);
      if (this.strikeFlashTimer === 0) {
        this.arcadeStrikeFlash = false;
      }
    }

    if (this.arcadeFinished || this.arcadeFailed) {
      this.emitArcade();
      return;
    }

    // Countdown timer
    this.arcadeTimeLeft -= dt;
    if (this.arcadeTimeLeft <= 0) {
      this.arcadeTimeLeft = 0;
      this.triggerArcadeFail('נגמר הזמן');
      return;
    }

    // Allow subtle mouse orbit in arcade for viewing angle freedom (except horizontal-steering games)
    if (this.arcadeType === 0 || this.arcadeType === 1) {
      const dist = 12.6;
      const elev = 5.8 + Math.sin(this.orbitPitch) * 3.5;
      this.camera.position.set(
        Math.sin(this.orbitYawOffset) * dist,
        Math.max(2.8, elev),
        Math.cos(this.orbitYawOffset) * dist,
      );
      this.camera.lookAt(0, 2.0, 0);
    } else {
      this.camera.position.set(0, 6.0, 12.2);
      this.camera.lookAt(0, 2.0, 0);
    }

    if (this.arcadeType === 0 && this.arcadeMeshes[0]) {
      const stone = this.arcadeMeshes[0];
      const active = this.holdStoneActive || Boolean(this.keys['Space']);

      // Animate expanding water ripples
      this.hsWaterRipples.forEach((rp, i) => {
        const phase = (this.elapsed * 0.42 + i * 0.33) % 1;
        rp.scale.setScalar(0.55 + phase * 1.45);
        (rp.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.55;
      });

      if (this.hsBeaconGroup) {
        this.hsBeaconGroup.rotation.y = this.arcadeTimer * 0.14;
      }

      // Tremor & stability simulation
      const tremorDrain = 5.8 + this.hsLockedLayers * 1.1;
      this.arcadeStability = active
        ? Math.min(100, this.arcadeStability + dt * 24)
        : Math.max(0, this.arcadeStability - dt * tremorDrain);

      if (this.arcadeStability <= 0) {
        this.arcadeStability = 72;
        this.applyArcadeStrike('האבן התערערה מרעידת אדמה — החזיקו לייצוב');
        return;
      }

      const stoneMat = stone.material as THREE.MeshPhysicalMaterial;
      stoneMat.emissiveIntensity = active ? 1.25 : 0.45 + (1 - this.arcadeStability / 100) * 0.5;
      stone.rotation.y += dt * (active ? 1.8 : 0.6);
      const jitter = active ? 0.03 : (1 - this.arcadeStability / 100) * 0.28;
      stone.position.y = 2.65 + Math.sin(this.elapsed * (active ? 3.5 : 10)) * jitter;

      if (this.hsLockedLayers < 4) {
        const ring = this.hsLayerRings[this.hsLockedLayers];
        const speed = 1.15 + this.hsLockedLayers * 0.28;
        this.hsPhaseAngle += dt * speed;
        if (ring) {
          ring.rotation.x = Math.sin(this.hsPhaseAngle) * 0.92;
          ring.rotation.y = this.hsPhaseAngle;
          const aligned = Math.abs(Math.sin(this.hsPhaseAngle)) < 0.42;
          this.hsInWindow = aligned;
          const rMat = ring.material as THREE.MeshStandardMaterial;
          if (aligned) {
            rMat.color.setHex(0xfacc15);
            rMat.emissive.setHex(0xf59e0b);
            rMat.emissiveIntensity = 1.5;
          } else {
            rMat.color.setHex(HASHTIYA_LAYERS[this.hsLockedLayers].color);
            rMat.emissive.setHex(HASHTIYA_LAYERS[this.hsLockedLayers].color);
            rMat.emissiveIntensity = 0.6;
          }
        }
      } else {
        // Phase 5: final unification hold (6 seconds steady!)
        this.hsInWindow = false;
        this.hsFinalHoldProgress = active
          ? Math.min(100, this.hsFinalHoldProgress + dt * 16.5)
          : Math.max(0, this.hsFinalHoldProgress - dt * 8);
        this.arcadeProgress = 80 + this.hsFinalHoldProgress * 0.2;
        if (this.hsFinalHoldProgress >= 100) {
          this.finishArcade(0);
          return;
        }
      }

      this.emitArcade();
    } else if (this.arcadeType === 2 && this.arcadeMeshes.length >= 2) {
      // Extended ~35s swaying cedar rope bridge balance (supports mouse X + keyboard!)
      const plank = this.arcadeMeshes[0];
      const ball = this.arcadeMeshes[1];
      const gust = Math.sin(this.arcadeTimer * 0.85) * 0.16 + Math.sin(this.arcadeTimer * 1.9) * 0.11;
      plank.rotation.z = gust;

      let move = -this.touchMove.turn;
      if (this.keys['ArrowLeft'] || this.keys['KeyA']) move -= 1;
      if (this.keys['ArrowRight'] || this.keys['KeyD']) move += 1;
      if (move === 0 && Math.abs(this.mouseNormX) > 0.05) {
        move = this.mouseNormX * 1.15;
      }

      this.bridgeBallX += (-gust * 5.2 + move * 5.0) * dt;

      if (Math.abs(this.bridgeBallX) > 3.9) {
        this.audio.playSplash();
        this.bridgeBallX = 0;
        this.arcadeProgress = Math.max(0, this.arcadeProgress - 14);
        this.applyArcadeStrike('נפילה מהגשר — שמרו על תיקון עדין אל המרכז');
        return;
      } else {
        this.arcadeProgress = Math.min(100, this.arcadeProgress + dt * 2.9);
      }

      ball.position.x = this.bridgeBallX;
      ball.position.y = 2.48 + Math.sin(gust) * this.bridgeBallX;
      this.arcadeStability = Math.max(0, Math.round((1 - Math.abs(this.bridgeBallX) / 4.0) * 100));
      if (this.arcadeProgress >= 100) this.finishArcade(2);
      else this.emitArcade();
    } else if (this.arcadeType === 3 && this.arcadeMeshes.length >= 2) {
      // Extended ~34s synchronization dance with mouse X + keyboard + resonance fail!
      const targetOrb = this.arcadeMeshes[0];
      const playerOrb = this.arcadeMeshes[1];
      const tempo = 0.9 + Math.sin(this.arcadeTimer * 0.25) * 0.35;
      this.syncTargetX = Math.sin(this.arcadeTimer * tempo) * 3.85;
      targetOrb.position.x = this.syncTargetX;

      let keyMove = -this.touchMove.turn;
      if (this.keys['ArrowLeft'] || this.keys['KeyA']) keyMove -= 1;
      if (this.keys['ArrowRight'] || this.keys['KeyD']) keyMove += 1;

      if (keyMove !== 0) {
        this.syncPlayerX = Math.max(-4.6, Math.min(4.6, this.syncPlayerX + keyMove * dt * 6.4));
      } else {
        const desiredX = this.mouseNormX * 4.5;
        this.syncPlayerX = THREE.MathUtils.damp(this.syncPlayerX, desiredX, 6.2, dt);
      }
      playerOrb.position.x = this.syncPlayerX;

      const dist = Math.abs(this.syncPlayerX - this.syncTargetX);
      const aligned = dist < 1.35;
      if (aligned) {
        this.arcadeProgress = Math.min(100, this.arcadeProgress + dt * 3.05);
        this.arcadeStability = Math.min(100, this.arcadeStability + dt * 22);
      } else {
        this.arcadeStability = Math.max(0, this.arcadeStability - dt * 19);
        if (this.arcadeStability <= 0) {
          this.arcadeStability = 75;
          this.applyArcadeStrike('איבדתם סנכרון עם כדור האור');
          return;
        }
      }

      if (this.arcadeProgress >= 100) this.finishArcade(3);
      else this.emitArcade();
    } else {
      this.emitArcade();
    }
  }

  private updateWorldAnimations(t: number, dt: number): void {
    this.temple.choshenGems.forEach((gem, i) => {
      const mat = gem.material as THREE.MeshPhysicalMaterial;
      mat.emissiveIntensity = this.gateUnlocked
        ? 1.35 + Math.sin(t * 3.5 + i * 0.4) * 0.25
        : 0.45 + Math.sin(t * 2.2 + i * 0.55) * 0.22;
      gem.rotation.y = t * (this.gateUnlocked ? 1.5 : 0.7) + i * 0.25;
    });

    this.temple.menorahFlames.forEach((fl, i) => {
      const boost = this.gateUnlocked ? 1.38 : 1.0;
      fl.scale.set(boost, boost * (0.92 + Math.sin(t * 8.5 + i * 1.3) * 0.16), boost);
    });
    this.temple.menorahLights.forEach((lt, i) => {
      lt.intensity = (this.gateUnlocked ? 3.2 : 2.2) + Math.sin(t * 6.5 + i) * 0.35;
    });

    if (this.gateUnlocked && this.integrationRingsGroup) {
      this.integrationRingsGroup.rotation.y = t * 0.75;
      this.integrationRingsGroup.children.forEach((ring, idx) => {
        ring.rotation.x = Math.PI / 2 + Math.sin(t * 1.2 + idx) * 0.42;
        ring.rotation.z = t * (idx % 2 === 0 ? 0.55 : -0.55);
      });
    }
    if (this.gateUnlocked && this.integrationBeam) {
      const bm = this.integrationBeam.material as THREE.MeshBasicMaterial;
      bm.opacity = 0.24 + Math.sin(t * 2.0) * 0.08;
    }

    // Station pavilion sculptures
    this.stationVisuals.forEach((sv, idx) => {
      if (idx === 0) {
        if (sv.extraMeshes[0]) {
          sv.extraMeshes[0].rotation.y = t * 0.45;
          sv.extraMeshes[0].position.y = 2.28 + Math.sin(t * 1.6) * 0.15;
          const rings = sv.extraMeshes[0].children;
          if (rings[1]) rings[1].rotation.z = t * 0.55;
          if (rings[2]) rings[2].rotation.x = -t * 0.42;
        }
        if (sv.extraMeshes[1]) {
          sv.extraMeshes[1].children.forEach((rp, rIdx) => {
            const ph = (t * 0.35 + rIdx * 0.33) % 1;
            rp.scale.setScalar(0.8 + ph * 0.45);
            const mat = (rp as THREE.Mesh).material as THREE.MeshBasicMaterial;
            mat.opacity = (1 - ph) * 0.6;
          });
        }
      } else if (idx === 1 && sv.extraMeshes[0]) {
        sv.extraMeshes[0].rotation.y = Math.sin(t * 0.6) * 0.45;
      } else if (idx === 2 && sv.extraMeshes[0]) {
        sv.extraMeshes[0].rotation.z = Math.sin(t * 1.3) * 0.18;
      } else if (idx === 3 && sv.extraMeshes[0]) {
        sv.extraMeshes[0].rotation.y = t * 0.65;
        sv.extraMeshes[0].rotation.x = Math.sin(t * 0.9) * 0.22;
      }
    });

    if (this.walkMarker.visible) {
      const pulse = 0.85 + Math.sin(t * 5.0) * 0.18;
      this.walkMarker.scale.setScalar(pulse);
    }

    this.peers.forEach((p, idx) => {
      p.angle += p.speed * dt;
      const px = Math.cos(p.angle) * p.radius;
      const pz = Math.sin(p.angle) * p.radius;
      p.rig.group.position.set(px, this.getTerrainHeight(px, pz), pz);
      p.rig.group.rotation.y = p.speed > 0 ? -p.angle : -p.angle + Math.PI;
      const swing = Math.sin(t * 5.2 + idx) * 0.28;
      p.rig.legL.rotation.x = swing;
      p.rig.legR.rotation.x = -swing;
      p.rig.armL.rotation.x = -swing * 0.7;
      p.rig.armR.rotation.x = swing * 0.7;
    });

    const posAttr = this.particles.points.geometry.getAttribute('position') as THREE.BufferAttribute;
    for (let i = 0; i < this.particles.baseY.length; i++) {
      let y = posAttr.getY(i) + this.particles.speeds[i] * dt;
      const maxY = i < 70 ? 24 : 20;
      if (y > maxY) y = i < 70 ? 5.5 : 1.5;
      posAttr.setY(i, y);
    }
    posAttr.needsUpdate = true;
  }

  private updatePlayerAndCamera(t: number, dt: number): void {
    let moving = false;

    if (!this.started) {
      const orbitA = t * 0.095 + 0.55;
      _targetCamPos.set(Math.sin(orbitA) * 32, 16.5, -6 + Math.cos(orbitA) * 32);
      _targetLookAt.set(0, 9.2, -14);
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _targetCamPos.x, 3.2, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _targetCamPos.y, 3.2, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _targetCamPos.z, 3.2, dt);
      _currentLookAt.lerp(_targetLookAt, Math.min(1, dt * 3));
      this.camera.lookAt(_currentLookAt);
      return;
    }

    if (!this.paused) {
      const moveSpeed = 12.5 * dt;
      const turnSpeed = 2.4 * dt;

      const hasKeyMove =
        this.keys['ArrowUp'] ||
        this.keys['ArrowDown'] ||
        this.keys['ArrowLeft'] ||
        this.keys['ArrowRight'] ||
        this.keys['KeyW'] ||
        this.keys['KeyS'] ||
        this.keys['KeyA'] ||
        this.keys['KeyD'];

      if (hasKeyMove) {
        this.walkTarget = null;
        this.pendingInteract = null;
        this.walkMarker.visible = false;
      }

      if (this.cameraMode === 2) {
        let mx = -this.touchMove.turn;
        let mz = -this.touchMove.fwd;
        if (this.keys['ArrowUp'] || this.keys['KeyW']) mz -= 1;
        if (this.keys['ArrowDown'] || this.keys['KeyS']) mz += 1;
        if (this.keys['ArrowLeft'] || this.keys['KeyA']) mx -= 1;
        if (this.keys['ArrowRight'] || this.keys['KeyD']) mx += 1;
        if (mx !== 0 || mz !== 0) {
          const len = Math.hypot(mx, mz);
          this.playerPos.x += (mx / len) * moveSpeed;
          this.playerPos.z += (mz / len) * moveSpeed;
          const desiredYaw = Math.atan2(mx, mz);
          let diff = desiredYaw - this.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.yaw += diff * Math.min(1, dt * 9);
          moving = true;
        }
      } else {
        if (this.keys['ArrowLeft'] || this.keys['KeyA']) this.yaw += turnSpeed;
        if (this.keys['ArrowRight'] || this.keys['KeyD']) this.yaw -= turnSpeed;
        this.yaw += this.touchMove.turn * turnSpeed;

        let fwd = this.touchMove.fwd;
        if (this.keys['ArrowUp'] || this.keys['KeyW']) fwd += 1;
        if (this.keys['ArrowDown'] || this.keys['KeyS']) fwd -= 1;
        if (fwd !== 0) {
          const moveYaw = this.yaw + this.orbitYawOffset;
          this.playerPos.x += Math.sin(moveYaw) * fwd * moveSpeed;
          this.playerPos.z += Math.cos(moveYaw) * fwd * moveSpeed;
          if (this.orbitYawOffset !== 0) {
            this.yaw = moveYaw;
            this.orbitYawOffset = 0;
          }
          moving = true;
        }
      }

      // Click-to-move auto navigation
      if (this.walkTarget) {
        const dx = this.walkTarget.x - this.playerPos.x;
        const dz = this.walkTarget.z - this.playerPos.z;
        const dist = Math.hypot(dx, dz);
        if (dist > 0.7) {
          const step = Math.min(dist, moveSpeed * 1.05);
          this.playerPos.x += (dx / dist) * step;
          this.playerPos.z += (dz / dist) * step;
          const desiredYaw = Math.atan2(dx, dz);
          let diff = desiredYaw - this.yaw;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          this.yaw += diff * Math.min(1, dt * 10);
          moving = true;
        } else {
          this.walkTarget = null;
          this.walkMarker.visible = false;
          if (this.pendingInteract) {
            const target = this.pendingInteract;
            this.pendingInteract = null;
            this.callbacks.onInteract(target);
          }
        }
      }
    }

    this.resolveCollisions(this.playerPos);
    const groundY = this.getTerrainHeight(this.playerPos.x, this.playerPos.z);
    this.playerPos.y = THREE.MathUtils.damp(this.playerPos.y, groundY, 10, dt);

    if (this.playerRig) {
      this.playerRig.group.position.copy(this.playerPos);
      this.playerRig.group.rotation.y = this.yaw;
      this.playerRig.group.visible = this.cameraMode !== 1;
      const swing = moving ? Math.sin(t * 9.5) * 0.48 : 0;
      this.playerRig.legL.rotation.x = swing;
      this.playerRig.legR.rotation.x = -swing;
      this.playerRig.armL.rotation.x = -swing * 0.65;
      this.playerRig.armR.rotation.x = swing * 0.65;
      if (this.playerRingsGroup) {
        this.playerRingsGroup.rotation.y = t * 0.65;
      }
    }

    // Damped free-orbiting cameras for all 3 viewing modes
    const viewYaw = this.yaw + this.orbitYawOffset;
    if (this.cameraMode === 0) {
      const horiz = Math.cos(this.orbitPitch) * this.orbitDist;
      const vert = Math.sin(this.orbitPitch) * this.orbitDist + 1.8;
      _targetCamPos.set(
        this.playerPos.x - Math.sin(viewYaw) * horiz,
        Math.max(this.playerPos.y + 1.1, this.playerPos.y + vert),
        this.playerPos.z - Math.cos(viewYaw) * horiz,
      );
      _targetLookAt.set(this.playerPos.x, this.playerPos.y + 2.2, this.playerPos.z);
    } else if (this.cameraMode === 1) {
      _targetCamPos.set(this.playerPos.x, this.playerPos.y + 2.35, this.playerPos.z);
      _targetLookAt.set(
        this.playerPos.x + Math.sin(viewYaw) * Math.cos(this.orbitPitch) * 12,
        this.playerPos.y + 2.35 + Math.sin(this.orbitPitch) * 10,
        this.playerPos.z + Math.cos(viewYaw) * Math.cos(this.orbitPitch) * 12,
      );
    } else {
      const horiz = Math.cos(Math.max(0.25, this.orbitPitch)) * this.overviewDist * 0.72;
      const vert = Math.sin(Math.max(0.45, this.orbitPitch)) * this.overviewDist + 12;
      _targetCamPos.set(
        this.playerPos.x - Math.sin(this.orbitYawOffset) * horiz,
        this.playerPos.y + vert,
        this.playerPos.z + Math.cos(this.orbitYawOffset) * horiz,
      );
      _targetLookAt.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
    }

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _targetCamPos.x, 7.5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _targetCamPos.y, 7.5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _targetCamPos.z, 7.5, dt);
    _currentLookAt.lerp(_targetLookAt, Math.min(1, dt * 8.5));
    this.camera.lookAt(_currentLookAt);

    this.audio.updateListener(this.playerPos.x, this.playerPos.y, this.playerPos.z, viewYaw);

    let nearby: NearbyTarget = null;
    let key = 'none';
    if (Math.hypot(this.playerPos.x - 0, this.playerPos.z - 9.6) < 3.6) {
      nearby = { type: 'entrance', label: 'חידה 1: פנינו אל המרכז (כיוון התפילה)' };
      key = 'entrance';
    } else if (Math.hypot(this.playerPos.x - 0, this.playerPos.z - -3.0) < 7.8) {
      nearby = { type: 'gate', label: 'שער האינטגרציה — איחוד חושן המשפט' };
      key = 'gate';
    } else {
      for (const st of STATIONS) {
        if (Math.hypot(this.playerPos.x - st.pos.x, this.playerPos.z - st.pos.z) < 7.0) {
          nearby = { type: 'station', id: st.id, label: `כניסה לשער: ${st.name}` };
          key = `station_${st.id}`;
          break;
        }
      }
    }
    if (key !== this.lastNearbyKey) {
      this.lastNearbyKey = key;
      this.callbacks.onNearbyChange(nearby);
    }
  }

  private handleWorldClick(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    // 1. Check direct click on a Station Pavilion
    const stationRoots = this.stationVisuals.map((sv) => sv.group);
    const stHits = this.raycaster.intersectObjects(stationRoots, true);
    if (stHits.length > 0) {
      let obj: THREE.Object3D | null = stHits[0].object;
      while (obj && obj.userData.stationId === undefined) obj = obj.parent;
      if (obj && typeof obj.userData.stationId === 'number') {
        const sid = obj.userData.stationId as number;
        const st = STATIONS[sid];
        if (Math.hypot(this.playerPos.x - st.pos.x, this.playerPos.z - st.pos.z) < 7.8) {
          this.callbacks.onInteract({ type: 'station', id: sid, label: `כניסה לשער: ${st.name}` });
        } else {
          const dist = Math.hypot(st.pos.x, st.pos.z);
          this.walkTarget = new THREE.Vector3(
            st.pos.x - (st.pos.x / dist) * 5.0,
            0,
            st.pos.z - (st.pos.z / dist) * 5.0,
          );
          this.pendingInteract = { type: 'station', id: sid, label: `כניסה לשער: ${st.name}` };
          this.walkMarker.position.set(this.walkTarget.x, 0.28, this.walkTarget.z);
          this.walkMarker.visible = true;
        }
        return;
      }
    }

    // 2. Check click on ground for point-and-click movement
    const gHits = this.raycaster.intersectObject(this.groundMesh, false);
    if (gHits.length > 0) {
      const pt = gHits[0].point;
      pt.x = Math.max(-40, Math.min(40, pt.x));
      pt.z = Math.max(-40, Math.min(40, pt.z));

      // Smart target detection near entrance compass or integration gate
      if (Math.hypot(pt.x, pt.z - 9.6) < 3.6) {
        this.walkTarget = new THREE.Vector3(0, 0, 9.6);
        this.pendingInteract = { type: 'entrance', label: 'חידה 1: פנינו אל המרכז (כיוון התפילה)' };
      } else if (Math.hypot(pt.x, pt.z - -3.0) < 6.5) {
        this.walkTarget = new THREE.Vector3(0, 0, -2.0);
        this.pendingInteract = { type: 'gate', label: 'שער האינטגרציה — איחוד חושן המשפט' };
      } else {
        this.walkTarget = new THREE.Vector3(pt.x, 0, pt.z);
        this.pendingInteract = null;
      }
      this.walkMarker.position.set(
        this.walkTarget.x,
        this.getTerrainHeight(this.walkTarget.x, this.walkTarget.z) + 0.14,
        this.walkTarget.z,
      );
      this.walkMarker.visible = true;
    }
  }

  private handleArcadeClick(clientX: number, clientY: number): void {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNDC.x = ((clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNDC.y = -((clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNDC, this.camera);

    if (this.arcadeType === 0) {
      const hits = this.raycaster.intersectObjects([this.arcadeMeshes[0], ...this.hsLayerRings], false);
      if (hits.length > 0 && this.hsLockedLayers < 4) {
        this.lockFoundationLayer();
      }
    } else if (this.arcadeType === 1) {
      const hits = this.raycaster.intersectObjects(this.arcadeMeshes, false);
      if (hits.length > 0) {
        const idx = hits[0].object.userData.simonPadIdx;
        if (typeof idx === 'number') this.pressSimonPad(idx);
      }
    }
  }

  private handlePointerDown = (e: PointerEvent): void => {
    if (!this.started || this.paused) return;
    this.activePointerId = e.pointerId;
    this.isDragging = true;
    this.pointerDownPos = { x: e.clientX, y: e.clientY };
    this.prevPointerPos = { x: e.clientX, y: e.clientY };
    this.pointerMovedDist = 0;
    this.renderer.domElement.style.cursor = 'grabbing';

    // In Station 0, holding down mouse on the central stone stabilizes it!
    if (this.inArcade && this.arcadeType === 0 && !this.arcadeFailed) {
      const rect = this.renderer.domElement.getBoundingClientRect();
      this.pointerNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
      this.pointerNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
      this.raycaster.setFromCamera(this.pointerNDC, this.camera);
      if (this.arcadeMeshes[0] && this.raycaster.intersectObject(this.arcadeMeshes[0], false).length > 0) {
        this.holdStoneActive = true;
      }
    }
  };

  private handlePointerMove = (e: PointerEvent): void => {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouseNormX = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / rect.width) * 2 - 1));

    if (!this.isDragging || e.pointerId !== this.activePointerId) return;
    const dx = e.clientX - this.prevPointerPos.x;
    const dy = e.clientY - this.prevPointerPos.y;
    this.prevPointerPos = { x: e.clientX, y: e.clientY };
    this.pointerMovedDist += Math.hypot(dx, dy);

    // Free camera orbit / viewing angle change
    if (!this.inArcade || this.arcadeType === 0 || this.arcadeType === 1) {
      this.orbitYawOffset -= dx * 0.0068;
      if (this.cameraMode === 1) {
        this.orbitPitch = Math.max(-0.55, Math.min(0.72, this.orbitPitch - dy * 0.0055));
      } else {
        this.orbitPitch = Math.max(-0.08, Math.min(1.22, this.orbitPitch + dy * 0.0055));
      }
    }
  };

  private handlePointerUp = (e: PointerEvent): void => {
    if (e.pointerId !== this.activePointerId) return;
    const wasClick = this.pointerMovedDist <= 6;
    this.isDragging = false;
    this.activePointerId = null;
    this.renderer.domElement.style.cursor = 'grab';

    if (this.inArcade && this.arcadeType === 0) {
      this.holdStoneActive = false;
    }

    if (wasClick && this.started && !this.paused && e.button === 0) {
      if (this.inArcade) {
        this.handleArcadeClick(e.clientX, e.clientY);
      } else {
        this.handleWorldClick(e.clientX, e.clientY);
      }
    }
  };

  private handleWheel = (e: WheelEvent): void => {
    if (!this.started || this.paused) return;
    if (this.inArcade) return;
    e.preventDefault();
    const delta = Math.sign(e.deltaY) * 1.4;
    if (this.cameraMode === 2) {
      this.overviewDist = Math.max(18, Math.min(72, this.overviewDist + delta * 2.2));
    } else if (this.cameraMode === 0) {
      this.orbitDist = Math.max(5.0, Math.min(28.0, this.orbitDist + delta));
    }
  };

  private handleContextMenu = (e: MouseEvent): void => {
    e.preventDefault();
  };

  private afterDraw(cb: () => void): void {
    const gl = this.renderer.getContext() as WebGL2RenderingContext;
    if (typeof gl.fenceSync !== 'function') {
      this.frameId = window.setTimeout(cb, 80);
      return;
    }
    const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
    gl.flush();
    const poll = () => {
      if (this.disposed) {
        if (sync) gl.deleteSync(sync);
        return;
      }
      const status = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
      if (status === gl.UNSIGNALED) {
        this.frameId = window.setTimeout(poll, 6);
      } else {
        if (sync) gl.deleteSync(sync);
        this.frameId = window.setTimeout(cb, 80);
      }
    };
    this.frameId = window.setTimeout(poll, 6);
  }

  private tick = (): void => {
    if (this.disposed) return;
    const now = performance.now();
    const dt = Math.min((now - this.prevTime) / 1000, 0.05);
    this.prevTime = now;
    this.elapsed += dt;

    if (this.inArcade) {
      this.updateArcade(dt);
    } else {
      this.updateWorldAnimations(this.elapsed, dt);
      this.updatePlayerAndCamera(this.elapsed, dt);
    }

    this.renderer.render(this.scene, this.camera);

    if (this.isSoftwareGl) {
      this.afterDraw(this.tick);
    } else {
      this.frameId = window.requestAnimationFrame(this.tick);
    }
  };

  private handleKeyDown = (e: KeyboardEvent): void => {
    this.keys[e.code] = true;
    if (this.inArcade && this.arcadeType === 0 && e.code === 'Enter') {
      this.lockFoundationLayer();
    }
  };

  private handleKeyUp = (e: KeyboardEvent): void => {
    this.keys[e.code] = false;
  };

  private handleResize = (): void => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleContextLost = (e: Event): void => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private handleContextRestored = (): void => {
    this.callbacks.onContextLost(false);
  };

  private bindEvents(): void {
    const dom = this.renderer.domElement;
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('resize', this.handleResize);
    dom.addEventListener('pointerdown', this.handlePointerDown);
    window.addEventListener('pointermove', this.handlePointerMove);
    window.addEventListener('pointerup', this.handlePointerUp);
    window.addEventListener('pointercancel', this.handlePointerUp);
    dom.addEventListener('wheel', this.handleWheel, { passive: false });
    dom.addEventListener('contextmenu', this.handleContextMenu);
    dom.addEventListener('webglcontextlost', this.handleContextLost);
    dom.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  public dispose(): void {
    this.disposed = true;
    this.clearSimonTimeouts();
    if (this.arcadeFailTimeout !== null) window.clearTimeout(this.arcadeFailTimeout);
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);

    const dom = this.renderer.domElement;
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('resize', this.handleResize);
    dom.removeEventListener('pointerdown', this.handlePointerDown);
    window.removeEventListener('pointermove', this.handlePointerMove);
    window.removeEventListener('pointerup', this.handlePointerUp);
    window.removeEventListener('pointercancel', this.handlePointerUp);
    dom.removeEventListener('wheel', this.handleWheel);
    dom.removeEventListener('contextmenu', this.handleContextMenu);
    dom.removeEventListener('webglcontextlost', this.handleContextLost);
    dom.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.textures.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.renderer.dispose();
    if (dom.parentNode === this.container) {
      this.container.removeChild(dom);
    }
  }
}
