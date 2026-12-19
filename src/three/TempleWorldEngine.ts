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

export interface EngineCallbacks {
  onNearbyChange: (target: NearbyTarget) => void;
  onArcadeProgress: (progress: number, statusText?: string) => void;
  onArcadeComplete: (stationId: number) => void;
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
  private temple!: TempleAssets;
  private stationVisuals: StationVisual[] = [];
  private peers: PeerActor[] = [];
  private particles!: { points: THREE.Points; baseY: Float32Array; speeds: Float32Array };
  private disposables: Array<{ dispose: () => void }> = [];

  private playerRig: HumanRig | null = null;
  private playerRingsGroup: THREE.Group | null = null;
  private playerPos = new THREE.Vector3(0, 0, 14.5);
  private yaw = Math.PI;
  private gender: Gender = 'female';
  private completedStations: [boolean, boolean, boolean, boolean] = [false, false, false, false];
  private lightingMode: LightingMode = 0;
  private cameraMode: CameraMode = 0;
  private started = false;
  private paused = false;
  private gateUnlocked = false;

  private integrationBeam: THREE.Mesh | null = null;
  private integrationRingsGroup: THREE.Group | null = null;

  // Arcade mini-game state
  private inArcade = false;
  private arcadeType = -1;
  private arcadeTimer = 0;
  private arcadeProgress = 0;
  private arcadeFinished = false;
  private arcadeMeshes: THREE.Mesh[] = [];
  private holdStoneActive = false;
  private simonSeq: number[] = [];
  private simonInput: number[] = [];
  private simonTimeouts: number[] = [];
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
    this.container.appendChild(this.renderer.domElement);

    // Studio environment reflections for gold, bronze & gemstones
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const envTex = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environment = envTex;
    this.disposables.push(envTex);
    pmrem.dispose();

    // 3-point warm/cool outdoor rig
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

    // Vast natural Mediterranean hillside extending into horizon fog
    const groundGeo = new THREE.PlaneGeometry(260, 260);
    const groundMat = new THREE.MeshStandardMaterial({
      map: this.textures.grass,
      roughness: 0.96,
      metalness: 0.0,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.rotation.x = -Math.PI / 2;
    ground.receiveShadow = true;
    this.worldGroup.add(ground);

    // Central compass plaza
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

    // Golden compass star inlaid in central plaza (Entrance Riddle 1 marker)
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

    // Temple & Mount Moriah
    this.temple = createMountMoriahAndTemple(this.textures, castShadow);
    this.worldGroup.add(this.temple.group);

    // 4 stone pathways + 4 themed Station Pavilions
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
      this.worldGroup.add(vis.group);
      return vis;
    });

    // Instanced Mediterranean cypress trees & rocks
    const foliage = createEnvironmentFoliage(castShadow);
    this.worldGroup.add(foliage.group);
    this.disposables.push(...foliage.disposables);

    // Atmospheric incense wisps & golden dust motes
    this.particles = createAtmosphericParticles(this.textures);
    this.worldGroup.add(this.particles.points);

    // Animated peer learners orbiting the plaza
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
    // Ascending broad staircase on Mount Moriah
    if (Math.abs(x) <= 4.6 && tz >= 9.6 && tz <= 20.0) {
      return Math.max(0, Math.min(5.4, ((20.0 - tz) / 10.4) * 5.4));
    }
    if (dist <= 14.3) return 5.4;
    if (dist <= 20.2) return 3.2 + ((20.2 - dist) / (20.2 - 14.3)) * (5.4 - 3.2);
    if (dist <= 29.4) return ((29.4 - dist) / (29.4 - 20.2)) * 3.2;
    return 0;
  }

  private resolveCollisions(pos: THREE.Vector3): void {
    // Keep player inside the walkable valley (natural outer barrier)
    pos.x = Math.max(-42, Math.min(42, pos.x));
    pos.z = Math.max(-42, Math.min(42, pos.z));

    // Temple main sanctuary walls box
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

    // Menorahs and High Priest obstacles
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
  }

  public teleportNear(target: 'entrance' | 'gate' | number): void {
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
  }

  public triggerIntegrationEffect3D(): void {
    if (this.gateUnlocked) return;
    this.gateUnlocked = true;
    this.audio.setIntegrationBoost(true);

    // Tall volumetric golden light beam soaring skyward from Mount Moriah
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

    // 4 uniting colored energy rings orbiting before the Choshen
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

  // ---- 3D Arcade Mini-Games ----
  public startArcade(stationId: number): void {
    this.clearSimonTimeouts();
    this.inArcade = true;
    this.arcadeType = stationId;
    this.arcadeTimer = 0;
    this.arcadeProgress = 0;
    this.arcadeFinished = false;
    this.holdStoneActive = false;
    this.bridgeBallX = 0;
    this.syncPlayerX = 0;
    this.syncTargetX = 0;
    this.simonInput = [];
    this.worldGroup.visible = false;
    this.arcadeGroup.visible = true;

    while (this.arcadeGroup.children.length > 0) {
      this.arcadeGroup.remove(this.arcadeGroup.children[0]);
    }
    this.arcadeMeshes = [];

    const st = STATIONS[stationId];

    // Arena marble circular floor
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(8.5, 9.0, 0.5, 40),
      new THREE.MeshStandardMaterial({
        map: this.textures.plazaMarble,
        roughness: 0.5,
      }),
    );
    floor.position.y = -0.25;
    floor.receiveShadow = true;
    this.arcadeGroup.add(floor);

    const rim = new THREE.Mesh(
      new THREE.TorusGeometry(8.2, 0.14, 10, 48),
      new THREE.MeshStandardMaterial({
        color: st.color,
        emissive: st.color,
        emissiveIntensity: 0.7,
      }),
    );
    rim.rotation.x = Math.PI / 2;
    rim.position.y = 0.05;
    this.arcadeGroup.add(rim);

    if (stationId === 0) {
      // Foundation Stone stabilize challenge
      const pedestal = new THREE.Mesh(
        new THREE.CylinderGeometry(1.6, 2.0, 0.9, 8),
        new THREE.MeshStandardMaterial({ map: this.textures.jerusalemStone, roughness: 0.78 }),
      );
      pedestal.position.y = 0.45;
      this.arcadeGroup.add(pedestal);

      const stone = new THREE.Mesh(
        new THREE.DodecahedronGeometry(1.35, 0),
        new THREE.MeshPhysicalMaterial({
          color: st.color,
          emissive: st.color,
          emissiveIntensity: 0.5,
          roughness: 0.18,
          clearcoat: 1.0,
        }),
      );
      stone.position.set(0, 2.35, 0);
      this.arcadeGroup.add(stone);
      this.arcadeMeshes.push(stone);
    } else if (stationId === 1) {
      // Singing Choshen Stones (Simon)
      const colors = [0x10b981, 0xf59e0b, 0x0ea5e9];
      colors.forEach((c, i) => {
        const pad = new THREE.Mesh(
          new THREE.BoxGeometry(2.3, 0.9, 2.3),
          new THREE.MeshPhysicalMaterial({
            color: c,
            emissive: c,
            emissiveIntensity: 0.25,
            roughness: 0.2,
            clearcoat: 0.8,
          }),
        );
        pad.position.set((i - 1) * 3.1, 0.65, 0);
        this.arcadeGroup.add(pad);
        this.arcadeMeshes.push(pad);
      });
      this.simonSeq = [0, 2, 1, 2];
      this.replaySimonSequence();
    } else if (stationId === 2) {
      // Swaying Cedar Rope Bridge Balance
      const pivot = new THREE.Mesh(
        new THREE.ConeGeometry(0.9, 1.5, 8),
        new THREE.MeshStandardMaterial({ map: this.textures.jerusalemStone, roughness: 0.8 }),
      );
      pivot.position.y = 0.75;
      this.arcadeGroup.add(pivot);

      const plank = new THREE.Mesh(
        new THREE.BoxGeometry(7.8, 0.36, 2.5),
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

    this.callbacks.onArcadeProgress(0, st.arcadeInstruction);
    this.camera.position.set(0, 5.4, 11.4);
    this.camera.lookAt(0, 2.0, 0);
  }

  public setHoldStone(active: boolean): void {
    this.holdStoneActive = active;
  }

  private clearSimonTimeouts(): void {
    this.simonTimeouts.forEach((id) => window.clearTimeout(id));
    this.simonTimeouts = [];
  }

  public replaySimonSequence(): void {
    if (!this.inArcade || this.arcadeType !== 1) return;
    this.clearSimonTimeouts();
    this.audio.unlock();
    this.simonSeq.forEach((padIdx, i) => {
      const id = window.setTimeout(() => {
        this.audio.playChime(SIMON_FREQS[padIdx], 0.4, 0.16);
        const mesh = this.arcadeMeshes[padIdx];
        if (mesh) {
          const mat = mesh.material as THREE.MeshPhysicalMaterial;
          mat.emissiveIntensity = 1.4;
          const offId = window.setTimeout(() => {
            mat.emissiveIntensity = 0.25;
          }, 340);
          this.simonTimeouts.push(offId);
        }
      }, i * 560 + 180);
      this.simonTimeouts.push(id);
    });
  }

  public pressSimonPad(idx: number): void {
    if (!this.inArcade || this.arcadeType !== 1 || this.arcadeFinished) return;
    this.audio.unlock();
    this.audio.playChime(SIMON_FREQS[idx], 0.3, 0.16);
    const mesh = this.arcadeMeshes[idx];
    if (mesh) {
      const mat = mesh.material as THREE.MeshPhysicalMaterial;
      mat.emissiveIntensity = 1.3;
      window.setTimeout(() => {
        mat.emissiveIntensity = 0.25;
      }, 220);
    }

    this.simonInput.push(idx);
    if (this.simonSeq[this.simonInput.length - 1] !== idx) {
      this.audio.playError();
      this.simonInput = [];
      this.arcadeProgress = 0;
      this.callbacks.onArcadeProgress(0, 'רצף שגוי — לחצו "רמז" להאזנה חוזרת ונסו שוב');
      return;
    }

    this.arcadeProgress = Math.round((this.simonInput.length / this.simonSeq.length) * 100);
    this.callbacks.onArcadeProgress(this.arcadeProgress);
    if (this.simonInput.length === this.simonSeq.length) {
      this.finishArcade(1);
    }
  }

  private finishArcade(stationId: number): void {
    if (this.arcadeFinished) return;
    this.arcadeFinished = true;
    this.arcadeProgress = 100;
    this.audio.playSuccess();
    this.callbacks.onArcadeProgress(
      100,
      `האתגר הושלם! אספתם את ${STATIONS[stationId].ringName} (תו: ${STATIONS[stationId].codeChar})`,
    );
    this.callbacks.onArcadeComplete(stationId);
  }

  public exitArcade(): void {
    this.clearSimonTimeouts();
    this.inArcade = false;
    this.arcadeType = -1;
    this.arcadeGroup.visible = false;
    this.worldGroup.visible = true;
  }

  private updateArcade(dt: number): void {
    this.arcadeTimer += dt;
    if (this.arcadeFinished) return;

    if (this.arcadeType === 0 && this.arcadeMeshes[0]) {
      const stone = this.arcadeMeshes[0];
      const active = this.holdStoneActive || Boolean(this.keys['Space']);
      stone.rotation.y += dt * (active ? 1.9 : 0.45);
      stone.position.y = 2.35 + (active ? Math.sin(this.elapsed * 7) * 0.08 : Math.sin(this.elapsed * 1.8) * 0.16);
      this.arcadeProgress = active
        ? Math.min(100, this.arcadeProgress + dt * 36)
        : Math.max(0, this.arcadeProgress - dt * 14);
      this.callbacks.onArcadeProgress(Math.round(this.arcadeProgress));
      if (this.arcadeProgress >= 100) this.finishArcade(0);
    } else if (this.arcadeType === 2 && this.arcadeMeshes.length >= 2) {
      const plank = this.arcadeMeshes[0];
      const ball = this.arcadeMeshes[1];
      const sway = Math.sin(this.arcadeTimer * 1.65) * 0.24;
      plank.rotation.z = sway;

      let move = -this.touchMove.turn;
      if (this.keys['ArrowLeft'] || this.keys['KeyA']) move -= 1;
      if (this.keys['ArrowRight'] || this.keys['KeyD']) move += 1;
      this.bridgeBallX += (-sway * 4.8 + move * 4.8) * dt;

      if (Math.abs(this.bridgeBallX) > 3.5) {
        this.audio.playSplash();
        this.bridgeBallX = 0;
        this.arcadeProgress = Math.max(0, this.arcadeProgress - 22);
        this.callbacks.onArcadeProgress(
          Math.round(this.arcadeProgress),
          'נפילה מהגשר — שמרו על תיקון עדין אל המרכז',
        );
      } else {
        this.arcadeProgress = Math.min(100, this.arcadeProgress + dt * 21);
        this.callbacks.onArcadeProgress(Math.round(this.arcadeProgress));
      }

      ball.position.x = this.bridgeBallX;
      ball.position.y = 2.48 + Math.sin(sway) * this.bridgeBallX;
      if (this.arcadeProgress >= 100) this.finishArcade(2);
    } else if (this.arcadeType === 3 && this.arcadeMeshes.length >= 2) {
      const targetOrb = this.arcadeMeshes[0];
      const playerOrb = this.arcadeMeshes[1];
      this.syncTargetX = Math.sin(this.arcadeTimer * 1.15) * 3.8;
      targetOrb.position.x = this.syncTargetX;

      let move = -this.touchMove.turn;
      if (this.keys['ArrowLeft'] || this.keys['KeyA']) move -= 1;
      if (this.keys['ArrowRight'] || this.keys['KeyD']) move += 1;
      this.syncPlayerX = Math.max(-4.5, Math.min(4.5, this.syncPlayerX + move * dt * 5.8));
      playerOrb.position.x = this.syncPlayerX;

      const aligned = Math.abs(this.syncPlayerX - this.syncTargetX) < 1.35;
      if (aligned) {
        this.arcadeProgress = Math.min(100, this.arcadeProgress + dt * 26);
      }
      this.callbacks.onArcadeProgress(Math.round(this.arcadeProgress));
      if (this.arcadeProgress >= 100) this.finishArcade(3);
    }
  }

  private updateWorldAnimations(t: number, dt: number): void {
    // 12 Choshen gemstones shimmer
    this.temple.choshenGems.forEach((gem, i) => {
      const mat = gem.material as THREE.MeshPhysicalMaterial;
      mat.emissiveIntensity = this.gateUnlocked
        ? 1.35 + Math.sin(t * 3.5 + i * 0.4) * 0.25
        : 0.45 + Math.sin(t * 2.2 + i * 0.55) * 0.22;
      gem.rotation.y = t * (this.gateUnlocked ? 1.5 : 0.7) + i * 0.25;
    });

    // Menorah flames flicker
    this.temple.menorahFlames.forEach((fl, i) => {
      const boost = this.gateUnlocked ? 1.38 : 1.0;
      fl.scale.set(
        boost,
        boost * (0.92 + Math.sin(t * 8.5 + i * 1.3) * 0.16),
        boost,
      );
    });
    this.temple.menorahLights.forEach((lt, i) => {
      lt.intensity = (this.gateUnlocked ? 3.2 : 2.2) + Math.sin(t * 6.5 + i) * 0.35;
    });

    // Integration Climax Beam & 4 uniting rings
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
      if (idx === 0 && sv.extraMeshes[0]) {
        sv.extraMeshes[0].rotation.y = t * 0.55;
        sv.extraMeshes[0].position.y = 2.05 + Math.sin(t * 1.8) * 0.18;
      } else if (idx === 1 && sv.extraMeshes[0]) {
        sv.extraMeshes[0].rotation.y = Math.sin(t * 0.6) * 0.45;
      } else if (idx === 2 && sv.extraMeshes[0]) {
        sv.extraMeshes[0].rotation.z = Math.sin(t * 1.3) * 0.18;
      } else if (idx === 3 && sv.extraMeshes[0]) {
        sv.extraMeshes[0].rotation.y = t * 0.65;
        sv.extraMeshes[0].rotation.x = Math.sin(t * 0.9) * 0.22;
      }
    });

    // Animated peer learners orbiting Mount Moriah plaza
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

    // Atmospheric incense wisps rising softly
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
      // Slow cinematic orbiting intro shot around Mount Moriah & Temple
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
          this.playerPos.x += Math.sin(this.yaw) * fwd * moveSpeed;
          this.playerPos.z += Math.cos(this.yaw) * fwd * moveSpeed;
          moving = true;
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

    // Damped cameras for all 3 viewing modes
    if (this.cameraMode === 0) {
      _targetCamPos.set(
        this.playerPos.x - Math.sin(this.yaw) * 10.8,
        this.playerPos.y + 5.8,
        this.playerPos.z - Math.cos(this.yaw) * 10.8,
      );
      _targetLookAt.set(this.playerPos.x, this.playerPos.y + 2.2, this.playerPos.z);
    } else if (this.cameraMode === 1) {
      _targetCamPos.set(this.playerPos.x, this.playerPos.y + 2.35, this.playerPos.z);
      _targetLookAt.set(
        this.playerPos.x + Math.sin(this.yaw) * 12,
        this.playerPos.y + 2.25,
        this.playerPos.z + Math.cos(this.yaw) * 12,
      );
    } else {
      _targetCamPos.set(this.playerPos.x, this.playerPos.y + 44, this.playerPos.z + 20);
      _targetLookAt.set(this.playerPos.x, this.playerPos.y, this.playerPos.z);
    }

    this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, _targetCamPos.x, 7.5, dt);
    this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, _targetCamPos.y, 7.5, dt);
    this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, _targetCamPos.z, 7.5, dt);
    _currentLookAt.lerp(_targetLookAt, Math.min(1, dt * 8.5));
    this.camera.lookAt(_currentLookAt);

    // Sync spatial audio listener to player head & heading
    this.audio.updateListener(this.playerPos.x, this.playerPos.y, this.playerPos.z, this.yaw);

    // Detect nearby interactive landmark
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
    window.addEventListener('keydown', this.handleKeyDown);
    window.addEventListener('keyup', this.handleKeyUp);
    window.addEventListener('resize', this.handleResize);
    this.renderer.domElement.addEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.addEventListener('webglcontextrestored', this.handleContextRestored);
  }

  public dispose(): void {
    this.disposed = true;
    this.clearSimonTimeouts();
    window.cancelAnimationFrame(this.frameId);
    window.clearTimeout(this.frameId);
    window.removeEventListener('keydown', this.handleKeyDown);
    window.removeEventListener('keyup', this.handleKeyUp);
    window.removeEventListener('resize', this.handleResize);
    this.renderer.domElement.removeEventListener('webglcontextlost', this.handleContextLost);
    this.renderer.domElement.removeEventListener('webglcontextrestored', this.handleContextRestored);

    this.textures.dispose();
    this.disposables.forEach((d) => d.dispose());
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }
}
