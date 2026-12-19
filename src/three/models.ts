import * as THREE from 'three';
import type { Gender, StationConfig } from '../types';
import type { ProceduralTextureSet } from './textures';

export const CHOSHEN_COLORS = [
  0xdc2626, // אודם
  0xca8a04, // פטדה
  0x10b981, // ברקת
  0x991b1b, // נופך
  0x1d4ed8, // ספיר
  0xe2e8f0, // יהלום
  0xea580c, // לשם
  0x64748b, // שבו
  0x7e22ce, // אחלמה
  0x06b6d4, // תרשיש
  0x1e293b, // שהם
  0x65a30d, // ישפה
];

export interface HumanRig {
  group: THREE.Group;
  legL: THREE.Group;
  legR: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  head: THREE.Mesh;
}

export interface TempleAssets {
  group: THREE.Group;
  choshenGems: THREE.Mesh[];
  choshenGroup: THREE.Group;
  menorahFlames: THREE.Mesh[];
  menorahLights: THREE.PointLight[];
  sanctuaryGlow: THREE.PointLight;
}

export interface StationVisual {
  group: THREE.Group;
  sculpture: THREE.Group;
  ringMesh: THREE.Mesh;
  extraMeshes: THREE.Object3D[];
}

export function makeLabelSprite(text: string, borderHex = '#f59e0b', scaleW = 7.4): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 112;
  const ctx = canvas.getContext('2d')!;

  ctx.clearRect(0, 0, 512, 112);
  ctx.fillStyle = 'rgba(13, 20, 33, 0.88)';
  ctx.strokeStyle = borderHex;
  ctx.lineWidth = 3.5;

  const r = 18;
  ctx.beginPath();
  ctx.moveTo(16 + r, 14);
  ctx.lineTo(496 - r, 14);
  ctx.quadraticCurveTo(496, 14, 496, 14 + r);
  ctx.lineTo(496, 98 - r);
  ctx.quadraticCurveTo(496, 98, 496 - r, 98);
  ctx.lineTo(16 + r, 98);
  ctx.quadraticCurveTo(16, 98, 16, 98 - r);
  ctx.lineTo(16, 14 + r);
  ctx.quadraticCurveTo(16, 14, 16 + r, 14);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();

  ctx.fillStyle = '#f8f4ec';
  ctx.font = 'bold 31px "Heebo", Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.direction = 'rtl';
  ctx.fillText(text, 256, 57);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  const sp = new THREE.Sprite(
    new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }),
  );
  sp.scale.set(scaleW, scaleW * (112 / 512), 1);
  return sp;
}

export function addContactShadow(
  parent: THREE.Group,
  textures: ProceduralTextureSet,
  radius: number,
  y = 0.03,
  opacity = 0.5,
): THREE.Mesh {
  const geo = new THREE.PlaneGeometry(radius * 2, radius * 2);
  const mat = new THREE.MeshBasicMaterial({
    map: textures.contactShadow,
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });
  const m = new THREE.Mesh(geo, mat);
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  parent.add(m);
  return m;
}

export function createSevenBranchedMenorah(
  goldMat: THREE.Material,
  castShadow: boolean,
  withPointLight = true,
): { group: THREE.Group; flames: THREE.Mesh[]; light: THREE.PointLight | null } {
  const group = new THREE.Group();
  const flames: THREE.Mesh[] = [];

  // Stepped octagonal carved base (3 parts)
  const baseLower = new THREE.Mesh(new THREE.CylinderGeometry(0.68, 0.9, 0.28, 8), goldMat);
  baseLower.position.y = 0.14;
  baseLower.castShadow = castShadow;
  baseLower.receiveShadow = true;
  group.add(baseLower);

  const baseMid = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.62, 0.26, 8), goldMat);
  baseMid.position.y = 0.4;
  baseMid.castShadow = castShadow;
  group.add(baseMid);

  // Turned central shaft using LatheGeometry
  const lathePts: THREE.Vector2[] = [
    new THREE.Vector2(0.02, 0),
    new THREE.Vector2(0.28, 0),
    new THREE.Vector2(0.18, 0.25),
    new THREE.Vector2(0.14, 0.8),
    new THREE.Vector2(0.24, 1.05),
    new THREE.Vector2(0.13, 1.25),
    new THREE.Vector2(0.12, 1.85),
    new THREE.Vector2(0.22, 2.05),
    new THREE.Vector2(0.11, 2.25),
    new THREE.Vector2(0.11, 2.85),
    new THREE.Vector2(0.19, 3.0),
    new THREE.Vector2(0.09, 3.25),
    new THREE.Vector2(0.02, 3.28),
  ];
  const shaft = new THREE.Mesh(new THREE.LatheGeometry(lathePts, 18), goldMat);
  shaft.position.y = 0.5;
  shaft.castShadow = castShadow;
  group.add(shaft);

  // 3 concentric curved tubular branches with decorative knops
  const branchRadii = [0.62, 1.12, 1.62];
  const branchHeights = [2.15, 1.78, 1.42];
  const flameOuterMat = new THREE.MeshBasicMaterial({
    color: 0xffb703,
    transparent: true,
    opacity: 0.9,
  });
  const flameCoreMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });

  branchRadii.forEach((rad, i) => {
    const startY = branchHeights[i];
    const pts: THREE.Vector3[] = [];
    const segs = 22;
    for (let s = 0; s <= segs; s++) {
      const a = Math.PI + (s / segs) * Math.PI;
      pts.push(new THREE.Vector3(Math.cos(a) * rad, startY + 1.55 + Math.sin(a) * (rad * 0.72), 0));
    }
    const curve = new THREE.CatmullRomCurve3(pts);
    const tube = new THREE.Mesh(new THREE.TubeGeometry(curve, 24, 0.068, 10, false), goldMat);
    tube.castShadow = castShadow;
    group.add(tube);

    // Decorative left & right upper vertical stems reaching unified height
    [-rad, rad].forEach((ox) => {
      const arcTopY = startY + 1.55;
      const targetTopY = 3.75;
      const stemH = Math.max(0.25, targetTopY - arcTopY);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.072, stemH, 10), goldMat);
      stem.position.set(ox, arcTopY + stemH / 2, 0);
      group.add(stem);

      // Decorative knop sphere on each arm
      const knop = new THREE.Mesh(new THREE.SphereGeometry(0.11, 12, 12), goldMat);
      knop.scale.set(1, 0.7, 1);
      knop.position.set(ox, arcTopY + stemH * 0.45, 0);
      group.add(knop);

      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.08, 0.18, 12), goldMat);
      cup.position.set(ox, targetTopY + 0.06, 0);
      group.add(cup);

      const flame = new THREE.Mesh(new THREE.ConeGeometry(0.085, 0.28, 10), flameOuterMat);
      flame.position.set(ox, targetTopY + 0.29, 0);
      const core = new THREE.Mesh(new THREE.SphereGeometry(0.045, 8, 8), flameCoreMat);
      core.position.y = -0.04;
      flame.add(core);
      group.add(flame);
      flames.push(flame);
    });
  });

  // Center cup & flame
  const centerCup = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.09, 0.2, 12), goldMat);
  centerCup.position.set(0, 3.82, 0);
  group.add(centerCup);
  const centerFlame = new THREE.Mesh(new THREE.ConeGeometry(0.1, 0.34, 10), flameOuterMat);
  centerFlame.position.set(0, 4.08, 0);
  const centerCore = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 8), flameCoreMat);
  centerCore.position.y = -0.05;
  centerFlame.add(centerCore);
  group.add(centerFlame);
  flames.push(centerFlame);

  let light: THREE.PointLight | null = null;
  if (withPointLight) {
    light = new THREE.PointLight(0xffb347, 2.2, 16, 1.8);
    light.position.set(0, 4.1, 0.4);
    group.add(light);
  }

  return { group, flames, light };
}

export function createMountMoriahAndTemple(
  textures: ProceduralTextureSet,
  castShadow: boolean,
): TempleAssets {
  const group = new THREE.Group();
  group.position.set(0, 0, -16);

  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.jerusalemStone,
    bumpMap: textures.jerusalemStoneBump,
    bumpScale: 0.08,
    roughness: 0.82,
    metalness: 0.04,
  });

  const marbleMat = new THREE.MeshStandardMaterial({
    map: textures.plazaMarble,
    roughness: 0.42,
    metalness: 0.06,
  });

  const hillMat = new THREE.MeshStandardMaterial({
    color: 0xb6a182,
    bumpMap: textures.jerusalemStoneBump,
    bumpScale: 0.14,
    roughness: 0.94,
    metalness: 0.0,
  });

  const goldMat = new THREE.MeshPhysicalMaterial({
    color: 0xe6b422,
    metalness: 0.92,
    roughness: 0.22,
    clearcoat: 0.4,
    clearcoatRoughness: 0.25,
  });

  const darkWoodMat = new THREE.MeshStandardMaterial({
    map: textures.cedarWood,
    roughness: 0.72,
    metalness: 0.05,
  });

  // Stepped Mount Moriah base (matching getTerrainHeight math)
  const mountLower = new THREE.Mesh(new THREE.CylinderGeometry(20.5, 29.5, 3.2, 32), hillMat);
  mountLower.position.y = 1.6;
  mountLower.receiveShadow = true;
  group.add(mountLower);

  const mountUpper = new THREE.Mesh(new THREE.CylinderGeometry(14.5, 20, 2.2, 28), stoneMat);
  mountUpper.position.y = 4.3;
  mountUpper.receiveShadow = true;
  group.add(mountUpper);

  // Decorative terraced retaining wall ring
  const retainingWall = new THREE.Mesh(new THREE.TorusGeometry(14.6, 0.42, 8, 36), stoneMat);
  retainingWall.rotation.x = Math.PI / 2;
  retainingWall.position.y = 5.45;
  group.add(retainingWall);

  // Broad ascending stone stairs (9 steps)
  for (let s = 0; s < 9; s++) {
    const t = s / 8;
    const step = new THREE.Mesh(new THREE.BoxGeometry(8.8, 0.62, 1.4), marbleMat);
    step.position.set(0, 0.31 + s * 0.6, 19.6 - t * 9.8);
    step.receiveShadow = true;
    step.castShadow = castShadow;
    group.add(step);
  }

  // Stairway cheek walls with golden brazier finials
  [-4.75, 4.75].forEach((sx) => {
    const pillarBottom = new THREE.Mesh(new THREE.BoxGeometry(0.9, 2.1, 1.2), stoneMat);
    pillarBottom.position.set(sx, 1.05, 19.5);
    pillarBottom.castShadow = castShadow;
    group.add(pillarBottom);
    const brazierBottom = new THREE.Mesh(new THREE.SphereGeometry(0.32, 12, 12), goldMat);
    brazierBottom.position.set(sx, 2.25, 19.5);
    group.add(brazierBottom);

    const pillarTop = new THREE.Mesh(new THREE.BoxGeometry(0.95, 2.4, 1.3), stoneMat);
    pillarTop.position.set(sx, 6.5, 9.8);
    pillarTop.castShadow = castShadow;
    group.add(pillarTop);
    const brazierTop = new THREE.Mesh(new THREE.SphereGeometry(0.34, 12, 12), goldMat);
    brazierTop.position.set(sx, 7.85, 9.8);
    group.add(brazierTop);
  });

  // Temple upper podium & porch
  const podium = new THREE.Mesh(new THREE.BoxGeometry(20.6, 1.3, 11.4), marbleMat);
  podium.position.set(0, 5.95, -1.6);
  podium.receiveShadow = true;
  podium.castShadow = castShadow;
  group.add(podium);

  // Main sanctuary hall (Heichal)
  const hall = new THREE.Mesh(new THREE.BoxGeometry(14.8, 10.2, 6.8), stoneMat);
  hall.position.set(0, 11.6, -2.0);
  hall.castShadow = castShadow;
  hall.receiveShadow = true;
  group.add(hall);

  // Side flanking buttress wings (referencing Second Temple facade photo)
  [-8.6, 8.6].forEach((wx) => {
    const wing = new THREE.Mesh(new THREE.BoxGeometry(2.6, 8.6, 5.6), stoneMat);
    wing.position.set(wx, 10.8, -2.3);
    wing.castShadow = castShadow;
    wing.receiveShadow = true;
    group.add(wing);

    const wingTrim = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.55, 6.0), goldMat);
    wingTrim.position.set(wx, 15.2, -2.3);
    group.add(wingTrim);
  });

  // Layered golden cornice & roof crown spikes (kalei orev)
  const cornice = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.95, 7.8), goldMat);
  cornice.position.set(0, 16.9, -2.0);
  group.add(cornice);

  const roofParapet = new THREE.Mesh(new THREE.BoxGeometry(15.4, 0.7, 7.2), stoneMat);
  roofParapet.position.set(0, 17.65, -2.0);
  group.add(roofParapet);

  for (let i = -6; i <= 6; i++) {
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.16, 0.75, 6), goldMat);
    finial.position.set(i * 1.15, 18.35, 1.55);
    group.add(finial);
  }

  // Ornate cedar doorway framed in stepped stone lintels
  const frameOuter = new THREE.Mesh(new THREE.BoxGeometry(5.8, 7.2, 0.9), marbleMat);
  frameOuter.position.set(0, 10.1, 1.55);
  group.add(frameOuter);

  const doorway = new THREE.Mesh(
    new THREE.BoxGeometry(4.1, 5.9, 0.7),
    new THREE.MeshStandardMaterial({ color: 0x1a1523, roughness: 0.95 }),
  );
  doorway.position.set(0, 9.5, 1.72);
  group.add(doorway);

  // Inner golden sanctuary curtain hint (Parochet)
  const curtain = new THREE.Mesh(
    new THREE.PlaneGeometry(3.4, 5.2),
    new THREE.MeshStandardMaterial({
      color: 0x1d4e89,
      emissive: 0xb45309,
      emissiveIntensity: 0.25,
      roughness: 0.8,
    }),
  );
  curtain.position.set(0, 9.5, 1.55);
  group.add(curtain);

  // Wooden door leaves slightly ajar
  [-1.95, 1.95].forEach((dx, idx) => {
    const doorLeaf = new THREE.Mesh(new THREE.BoxGeometry(1.1, 5.5, 0.16), darkWoodMat);
    doorLeaf.position.set(dx * 0.78, 9.4, 2.02);
    doorLeaf.rotation.y = idx === 0 ? 0.55 : -0.55;
    group.add(doorLeaf);
  });

  // Two monumental fluted golden pillars (Jachin & Boaz) with carved capitals
  [-4.2, 4.2].forEach((px) => {
    const pBase = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.7, 1.7), marbleMat);
    pBase.position.set(px, 6.9, 2.25);
    group.add(pBase);

    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.66, 8.2, 20), goldMat);
    shaft.position.set(px, 11.35, 2.25);
    shaft.castShadow = castShadow;
    group.add(shaft);

    // Decorative collar bands
    [8.2, 14.5].forEach((ry) => {
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.66, 0.08, 8, 20), goldMat);
      band.rotation.x = Math.PI / 2;
      band.position.set(px, ry, 2.25);
      group.add(band);
    });

    const capital = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 0.58, 1.05, 12), goldMat);
    capital.position.set(px, 15.85, 2.25);
    group.add(capital);
  });

  // Floating Hero Choshen Mishpat (12 faceted gemstones in individual gold bezels)
  const choshenGroup = new THREE.Group();
  choshenGroup.position.set(0, 14.0, 2.75);

  const plaqueFrame = new THREE.Mesh(new THREE.BoxGeometry(3.8, 4.5, 0.36), goldMat);
  choshenGroup.add(plaqueFrame);

  const plaqueBack = new THREE.Mesh(
    new THREE.BoxGeometry(3.3, 4.0, 0.42),
    new THREE.MeshStandardMaterial({
      color: 0x3f2e17,
      roughness: 0.65,
      metalness: 0.3,
    }),
  );
  choshenGroup.add(plaqueBack);

  const choshenGems: THREE.Mesh[] = [];
  for (let row = 0; row < 4; row++) {
    for (let col = 0; col < 3; col++) {
      const c = CHOSHEN_COLORS[row * 3 + col];
      const gx = (col - 1) * 1.0;
      const gy = (1.5 - row) * 0.92;

      const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.06, 8, 12), goldMat);
      bezel.position.set(gx, gy, 0.23);
      choshenGroup.add(bezel);

      const gem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.31, 0),
        new THREE.MeshPhysicalMaterial({
          color: c,
          emissive: c,
          emissiveIntensity: 0.55,
          roughness: 0.14,
          metalness: 0.18,
          clearcoat: 1.0,
          clearcoatRoughness: 0.08,
        }),
      );
      gem.position.set(gx, gy, 0.32);
      choshenGroup.add(gem);
      choshenGems.push(gem);
    }
  }
  group.add(choshenGroup);

  const sanctuaryGlow = new THREE.PointLight(0xffd073, 2.4, 24, 1.5);
  sanctuaryGlow.position.set(0, 12.2, 4.5);
  group.add(sanctuaryGlow);

  // Two monumental golden Menorahs flanking the entrance
  const menorahFlames: THREE.Mesh[] = [];
  const menorahLights: THREE.PointLight[] = [];
  [-7.9, 7.9].forEach((mx) => {
    const m = createSevenBranchedMenorah(goldMat, castShadow, true);
    m.group.position.set(mx, 5.4, 5.4);
    group.add(m.group);
    menorahFlames.push(...m.flames);
    if (m.light) menorahLights.push(m.light);
  });

  // High Priest NPC standing gracefully in front of the sanctuary
  const priest = createHighPriestNPC(textures, goldMat, castShadow);
  priest.position.set(0, 5.4, 8.2);
  group.add(priest);

  const templeLabel = makeLabelSprite('הר המוריה · בית המקדש וחושן המשפט (E)', '#e6b422', 9.2);
  templeLabel.position.set(0, 20.4, 0.8);
  group.add(templeLabel);

  return { group, choshenGems, choshenGroup, menorahFlames, menorahLights, sanctuaryGlow };
}

export function createHighPriestNPC(
  textures: ProceduralTextureSet,
  goldMat: THREE.Material,
  castShadow: boolean,
): THREE.Group {
  const g = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xe8bc87, roughness: 0.62 });
  const robeMat = new THREE.MeshStandardMaterial({ color: 0x1d4e89, roughness: 0.58 });
  const linenMat = new THREE.MeshStandardMaterial({ color: 0xf4f1ea, roughness: 0.72 });
  const ephodMat = new THREE.MeshStandardMaterial({ map: textures.ephodFabric, roughness: 0.65 });
  const beardMat = new THREE.MeshStandardMaterial({ color: 0xd9d4ca, roughness: 0.85 });

  addContactShadow(g, textures, 0.9, 0.03, 0.45);

  // Full blue robe (Me'il Tekhelet)
  const robe = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.56, 1.85, 20), robeMat);
  robe.position.y = 0.95;
  robe.castShadow = castShadow;
  g.add(robe);

  // Golden bells/pomegranates hem
  const hem = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.045, 8, 24), goldMat);
  hem.rotation.x = Math.PI / 2;
  hem.position.y = 0.14;
  g.add(hem);

  // Ornate Ephod front panel
  const ephod = new THREE.Mesh(new THREE.BoxGeometry(0.68, 0.92, 0.42), ephodMat);
  ephod.position.set(0, 1.42, 0.02);
  g.add(ephod);

  // White linen sleeves & hands
  [-0.46, 0.46].forEach((ax) => {
    const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.12, 0.72, 12), linenMat);
    sleeve.position.set(ax, 1.46, 0.06);
    sleeve.rotation.z = ax < 0 ? 0.18 : -0.18;
    g.add(sleeve);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.095, 10, 10), skinMat);
    hand.position.set(ax * 1.12, 1.1, 0.1);
    g.add(hand);
  });

  // Chest Choshen plate with miniature glowing gems
  const choshen = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 0.08), goldMat);
  choshen.position.set(0, 1.56, 0.28);
  g.add(choshen);
  for (let r = 0; r < 4; r++) {
    for (let c = 0; c < 3; c++) {
      const col = CHOSHEN_COLORS[r * 3 + c];
      const dot = new THREE.Mesh(
        new THREE.BoxGeometry(0.09, 0.07, 0.05),
        new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.45 }),
      );
      dot.position.set((c - 1) * 0.12, (1.5 - r) * 0.095 + 1.56, 0.32);
      g.add(dot);
    }
  }

  // Head & venerable beard
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.28, 20, 20), skinMat);
  head.position.y = 2.24;
  head.castShadow = castShadow;
  g.add(head);

  const beard = new THREE.Mesh(new THREE.ConeGeometry(0.21, 0.38, 12), beardMat);
  beard.rotation.x = Math.PI;
  beard.position.set(0, 1.98, 0.15);
  g.add(beard);

  // White pleated turban (Mitznefet)
  const turban = new THREE.Mesh(new THREE.SphereGeometry(0.32, 18, 14), linenMat);
  turban.scale.set(1.12, 0.72, 1.05);
  turban.position.set(0, 2.48, -0.02);
  g.add(turban);

  // Golden forehead plate (Tzitz)
  const tzitz = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.09, 0.06), goldMat);
  tzitz.position.set(0, 2.34, 0.27);
  g.add(tzitz);

  const label = makeLabelSprite('הכהן הגדול', '#38bdf8', 3.6);
  label.position.set(0, 3.25, 0);
  g.add(label);

  return g;
}

export function createHumanCharacter(
  gender: Gender,
  primaryColor: number,
  textures: ProceduralTextureSet,
  castShadow: boolean,
): HumanRig {
  const group = new THREE.Group();
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xeac08d, roughness: 0.58 });
  const clothMat = new THREE.MeshStandardMaterial({ color: primaryColor, roughness: 0.62 });
  const trouserMat = new THREE.MeshStandardMaterial({
    color: gender === 'female' ? 0x2a3142 : 0x1e293b,
    roughness: 0.75,
  });
  const hairMat = new THREE.MeshStandardMaterial({
    color: gender === 'female' ? 0x3b2416 : 0x1d1a16,
    roughness: 0.85,
  });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x38281c, roughness: 0.65 });
  const beltMat = new THREE.MeshStandardMaterial({ color: 0xd4a017, metalness: 0.72, roughness: 0.3 });

  addContactShadow(group, textures, 0.7, 0.02, 0.42);

  // Articulated legs pivoted at hip
  const makeLeg = (x: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.92, 0);
    const leg = new THREE.Mesh(new THREE.CylinderGeometry(0.125, 0.105, 0.82, 12), trouserMat);
    leg.position.y = -0.41;
    leg.castShadow = castShadow;
    pivot.add(leg);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.34), shoeMat);
    shoe.position.set(0, -0.84, 0.07);
    pivot.add(shoe);
    return pivot;
  };
  const legL = makeLeg(-0.17);
  const legR = makeLeg(0.17);
  group.add(legL, legR);

  // Tunic / Torso
  const torso = new THREE.Mesh(
    new THREE.CylinderGeometry(gender === 'female' ? 0.28 : 0.32, gender === 'female' ? 0.36 : 0.28, 0.92, 16),
    clothMat,
  );
  torso.position.y = 1.34;
  torso.castShadow = castShadow;
  group.add(torso);

  // Golden sash belt
  const belt = new THREE.Mesh(
    new THREE.TorusGeometry(gender === 'female' ? 0.29 : 0.3, 0.045, 8, 20),
    beltMat,
  );
  belt.rotation.x = Math.PI / 2;
  belt.position.y = 1.1;
  group.add(belt);

  // Articulated arms pivoted at shoulders
  const makeArm = (x: number): THREE.Group => {
    const pivot = new THREE.Group();
    pivot.position.set(x, 1.72, 0);
    const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.08, 0.72, 10), clothMat);
    arm.position.y = -0.34;
    arm.castShadow = castShadow;
    pivot.add(arm);
    const hand = new THREE.Mesh(new THREE.SphereGeometry(0.085, 10, 10), skinMat);
    hand.position.y = -0.74;
    pivot.add(hand);
    return pivot;
  };
  const armL = makeArm(-0.4);
  const armR = makeArm(0.4);
  group.add(armL, armR);

  // Head & hair
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.25, 20, 20), skinMat);
  head.position.y = 2.08;
  head.castShadow = castShadow;
  group.add(head);

  const hair = new THREE.Mesh(
    new THREE.SphereGeometry(
      0.275,
      18,
      14,
      0,
      Math.PI * 2,
      0,
      gender === 'female' ? Math.PI * 0.74 : Math.PI * 0.56,
    ),
    hairMat,
  );
  hair.position.set(0, 2.12, -0.03);
  group.add(hair);

  if (gender === 'female') {
    const ponytail = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.12, 0.42, 10), hairMat);
    ponytail.position.set(0, 1.94, -0.26);
    ponytail.rotation.x = 0.25;
    group.add(ponytail);
  }

  return { group, legL, legR, armL, armR, head };
}

export function createStationPavilion(
  st: StationConfig,
  textures: ProceduralTextureSet,
  castShadow: boolean,
): StationVisual {
  const group = new THREE.Group();
  group.position.set(st.pos.x, 0, st.pos.z);

  const stoneMat = new THREE.MeshStandardMaterial({
    map: textures.jerusalemStone,
    bumpMap: textures.jerusalemStoneBump,
    bumpScale: 0.06,
    roughness: 0.8,
  });
  const marbleMat = new THREE.MeshStandardMaterial({
    map: textures.plazaMarble,
    roughness: 0.42,
    metalness: 0.05,
  });
  const accentMat = new THREE.MeshPhysicalMaterial({
    color: st.color,
    emissive: st.color,
    emissiveIntensity: 0.45,
    roughness: 0.22,
    metalness: 0.25,
    clearcoat: 0.8,
  });
  const goldMat = new THREE.MeshStandardMaterial({
    color: 0xd9a72a,
    metalness: 0.88,
    roughness: 0.24,
  });

  // Stepped octagonal podium
  const podLow = new THREE.Mesh(new THREE.CylinderGeometry(6.0, 6.4, 0.28, 8), stoneMat);
  podLow.position.y = 0.14;
  podLow.receiveShadow = true;
  group.add(podLow);

  const podTop = new THREE.Mesh(new THREE.CylinderGeometry(5.1, 5.4, 0.22, 8), marbleMat);
  podTop.position.y = 0.38;
  podTop.receiveShadow = true;
  group.add(podTop);

  // Glowing inlaid energy ring
  const ringMesh = new THREE.Mesh(
    new THREE.TorusGeometry(4.4, 0.12, 10, 40),
    new THREE.MeshStandardMaterial({
      color: st.color,
      emissive: st.color,
      emissiveIntensity: 0.65,
      roughness: 0.3,
    }),
  );
  ringMesh.rotation.x = Math.PI / 2;
  ringMesh.position.y = 0.52;
  group.add(ringMesh);

  // 4 carved corner columns with capitals & plinths
  for (let i = 0; i < 4; i++) {
    const ang = (i * Math.PI) / 2 + Math.PI / 4;
    const cx = Math.cos(ang) * 4.05;
    const cz = Math.sin(ang) * 4.05;

    const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.5, 0.85), marbleMat);
    plinth.position.set(cx, 0.72, cz);
    group.add(plinth);

    const col = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.33, 4.3, 14), stoneMat);
    col.position.set(cx, 3.05, cz);
    col.castShadow = castShadow;
    group.add(col);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.52, 0.28, 0.42, 10), goldMat);
    cap.position.set(cx, 5.38, cz);
    group.add(cap);
  }

  // Stepped canopy roof
  const roofRing = new THREE.Mesh(new THREE.CylinderGeometry(5.5, 5.9, 0.42, 8), stoneMat);
  roofRing.position.y = 5.75;
  roofRing.castShadow = castShadow;
  group.add(roofRing);

  const roofDome = new THREE.Mesh(
    new THREE.SphereGeometry(4.4, 24, 14, 0, Math.PI * 2, 0, Math.PI * 0.46),
    new THREE.MeshStandardMaterial({ color: st.color, roughness: 0.48, metalness: 0.15 }),
  );
  roofDome.position.y = 5.95;
  roofDome.castShadow = castShadow;
  group.add(roofDome);

  const finial = new THREE.Mesh(new THREE.OctahedronGeometry(0.45), goldMat);
  finial.position.y = 9.05;
  group.add(finial);

  // Thematic composite central sculpture per station
  const sculpture = new THREE.Group();
  sculpture.position.y = 0.52;
  const extraMeshes: THREE.Object3D[] = [];

  if (st.id === 0) {
    // Upgraded Even HaShtiya monument: living water basin + terraced Jerusalem bedrock + 4 cardinal stones + emerald heart crystal + meridian rings
    const basinOuter = new THREE.Mesh(new THREE.CylinderGeometry(2.15, 2.35, 0.42, 24), stoneMat);
    basinOuter.position.y = 0.21;
    basinOuter.receiveShadow = true;
    sculpture.add(basinOuter);

    const water = new THREE.Mesh(
      new THREE.CircleGeometry(1.92, 32),
      new THREE.MeshPhysicalMaterial({
        color: 0x0ea5e9,
        emissive: 0x0284c7,
        emissiveIntensity: 0.32,
        roughness: 0.06,
        metalness: 0.15,
        clearcoat: 1.0,
      }),
    );
    water.rotation.x = -Math.PI / 2;
    water.position.y = 0.44;
    sculpture.add(water);

    // Expanding subtle water ripple rings
    const rippleGroup = new THREE.Group();
    rippleGroup.position.y = 0.46;
    [0.95, 1.38, 1.72].forEach((r) => {
      const rp = new THREE.Mesh(
        new THREE.TorusGeometry(r, 0.024, 6, 32),
        new THREE.MeshBasicMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.55 }),
      );
      rp.rotation.x = Math.PI / 2;
      rippleGroup.add(rp);
    });
    sculpture.add(rippleGroup);

    // Layered bedrock outcrop emerging from the center of the water
    const bedLow = new THREE.Mesh(new THREE.CylinderGeometry(1.05, 1.38, 0.55, 7), stoneMat);
    bedLow.position.y = 0.65;
    bedLow.rotation.y = 0.4;
    bedLow.castShadow = castShadow;
    sculpture.add(bedLow);

    const bedTop = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 1.02, 0.46, 6), marbleMat);
    bedTop.position.y = 1.08;
    bedTop.rotation.y = -0.35;
    bedTop.castShadow = castShadow;
    sculpture.add(bedTop);

    // 4 cardinal foundation stones converging toward the center
    const cardinalColors = [0x10b981, 0x0ea5e9, 0xf59e0b, 0xa855f7];
    cardinalColors.forEach((cc, i) => {
      const ang = (i * Math.PI) / 2;
      const pill = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.92, 0.28), marbleMat);
      pill.position.set(Math.cos(ang) * 1.62, 0.78, Math.sin(ang) * 1.62);
      pill.lookAt(0, 0.78, 0);
      sculpture.add(pill);

      const capGem = new THREE.Mesh(
        new THREE.OctahedronGeometry(0.14),
        new THREE.MeshStandardMaterial({ color: cc, emissive: cc, emissiveIntensity: 0.8 }),
      );
      capGem.position.set(Math.cos(ang) * 1.62, 1.35, Math.sin(ang) * 1.62);
      sculpture.add(capGem);
    });

    // Central floating Even HaShtiya heart stone + counter-rotating meridian rings
    const heartGroup = new THREE.Group();
    heartGroup.position.y = 2.28;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.68, 0), accentMat);
    heartGroup.add(stone);

    const ringA = new THREE.Mesh(new THREE.TorusGeometry(1.06, 0.045, 8, 36), goldMat);
    ringA.rotation.x = Math.PI / 2.4;
    heartGroup.add(ringA);

    const ringB = new THREE.Mesh(new THREE.TorusGeometry(1.26, 0.036, 8, 36), goldMat);
    ringB.rotation.y = Math.PI / 3;
    heartGroup.add(ringB);

    const coreLight = new THREE.PointLight(0x34d399, 1.6, 8.5, 1.8);
    heartGroup.add(coreLight);

    sculpture.add(heartGroup);
    extraMeshes.push(heartGroup, rippleGroup);
  } else if (st.id === 1) {
    // Rotating Choshen stele with 12 miniature glowing stones
    const ped = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.8, 1.1, 8), marbleMat);
    ped.position.y = 0.55;
    sculpture.add(ped);

    const holder = new THREE.Group();
    holder.position.y = 2.25;
    holder.add(new THREE.Mesh(new THREE.BoxGeometry(1.65, 2.0, 0.18), goldMat));
    for (let r = 0; r < 4; r++) {
      for (let c = 0; c < 3; c++) {
        const col = CHOSHEN_COLORS[r * 3 + c];
        const gem = new THREE.Mesh(
          new THREE.OctahedronGeometry(0.16),
          new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.65 }),
        );
        gem.position.set((c - 1) * 0.44, (1.5 - r) * 0.41, 0.16);
        holder.add(gem);
      }
    }
    sculpture.add(holder);
    extraMeshes.push(holder);
  } else if (st.id === 2) {
    // Balance fulcrum & swinging stone beam with turquoise orb
    const fulcrum = new THREE.Mesh(new THREE.ConeGeometry(0.75, 1.55, 8), marbleMat);
    fulcrum.position.y = 0.77;
    sculpture.add(fulcrum);

    const beamGroup = new THREE.Group();
    beamGroup.position.y = 1.6;
    const beam = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.22, 0.52), goldMat);
    beamGroup.add(beam);
    const orb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 18, 18), accentMat);
    orb.position.set(0, 0.55, 0);
    beamGroup.add(orb);
    sculpture.add(beamGroup);
    extraMeshes.push(beamGroup);
  } else {
    // Miniature Menorah & purple harmonic halo ring
    const m = createSevenBranchedMenorah(goldMat, false, false);
    m.group.scale.setScalar(0.55);
    sculpture.add(m.group);

    const halo = new THREE.Mesh(new THREE.TorusGeometry(1.25, 0.08, 12, 36), accentMat);
    halo.position.y = 1.85;
    sculpture.add(halo);
    extraMeshes.push(halo);
  }

  group.add(sculpture);

  const label = makeLabelSprite(`${st.id + 1}. ${st.name} (E)`, st.hex, 7.2);
  label.position.y = 9.95;
  group.add(label);

  return { group, sculpture, ringMesh, extraMeshes };
}

export function createEnvironmentFoliage(
  castShadow: boolean,
): { group: THREE.Group; disposables: Array<{ dispose: () => void }> } {
  const group = new THREE.Group();
  const disposables: Array<{ dispose: () => void }> = [];

  // Instanced Mediterranean Cypress trees around outer hillside (48 trees)
  const cypressCount = 48;
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.34, 2.2, 8);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c3e26, roughness: 0.92 });
  const cypressGeo = new THREE.ConeGeometry(1.25, 5.8, 9);
  const cypressMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.86 });

  const trunks = new THREE.InstancedMesh(trunkGeo, trunkMat, cypressCount);
  const crowns = new THREE.InstancedMesh(cypressGeo, cypressMat, cypressCount);
  trunks.castShadow = castShadow;
  crowns.castShadow = castShadow;

  const dummy = new THREE.Object3D();
  const color = new THREE.Color();
  const greens = [0x2f5a33, 0x3b6a3b, 0x456b38, 0x2a4f2f];

  for (let i = 0; i < cypressCount; i++) {
    const angle = (i / cypressCount) * Math.PI * 2 + (i % 3) * 0.08;
    const radius = 44 + (i % 5) * 7.5;
    const x = Math.cos(angle) * radius;
    const z = Math.sin(angle) * radius;
    const s = 0.82 + ((i * 37) % 100) / 220;

    dummy.position.set(x, 1.1 * s, z);
    dummy.scale.set(s, s, s);
    dummy.rotation.y = i * 1.1;
    dummy.updateMatrix();
    trunks.setMatrixAt(i, dummy.matrix);

    dummy.position.set(x, 4.6 * s, z);
    dummy.scale.set(s * 0.95, s * 1.05, s * 0.95);
    dummy.updateMatrix();
    crowns.setMatrixAt(i, dummy.matrix);
    color.setHex(greens[i % greens.length]);
    crowns.setColorAt(i, color);
  }
  trunks.computeBoundingSphere();
  crowns.computeBoundingSphere();
  group.add(trunks, crowns);

  // Scattered Judean limestone boulders (instanced, 36 rocks)
  const rockCount = 36;
  const rockGeo = new THREE.DodecahedronGeometry(0.9, 0);
  const rockMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.92 });
  const rocks = new THREE.InstancedMesh(rockGeo, rockMat, rockCount);
  const rockTones = [0xc2b29a, 0xb29f84, 0xd0c2ab];

  for (let i = 0; i < rockCount; i++) {
    const angle = (i / rockCount) * Math.PI * 2 + 0.14;
    const radius = 34 + ((i * 19) % 28);
    const sx = 0.7 + ((i * 13) % 10) * 0.14;
    const sy = 0.4 + ((i * 7) % 10) * 0.08;
    const sz = 0.65 + ((i * 23) % 10) * 0.12;
    dummy.position.set(Math.cos(angle) * radius, sy * 0.45, Math.sin(angle) * radius);
    dummy.scale.set(sx, sy, sz);
    dummy.rotation.set(i * 0.4, i * 1.3, i * 0.2);
    dummy.updateMatrix();
    rocks.setMatrixAt(i, dummy.matrix);
    color.setHex(rockTones[i % rockTones.length]);
    rocks.setColorAt(i, color);
  }
  rocks.computeBoundingSphere();
  group.add(rocks);

  disposables.push(trunkGeo, trunkMat, cypressGeo, cypressMat, rockGeo, rockMat);
  return { group, disposables };
}

export function createAtmosphericParticles(textures: ProceduralTextureSet): {
  points: THREE.Points;
  baseY: Float32Array;
  speeds: Float32Array;
} {
  const count = 180;
  const positions = new Float32Array(count * 3);
  const baseY = new Float32Array(count);
  const speeds = new Float32Array(count);

  for (let i = 0; i < count; i++) {
    const isIncense = i < 70;
    const x = isIncense ? (Math.random() - 0.5) * 20 : (Math.random() - 0.5) * 78;
    const z = isIncense ? -14 + (Math.random() - 0.5) * 14 : (Math.random() - 0.5) * 78;
    const y = isIncense ? 5.5 + Math.random() * 14 : 1.5 + Math.random() * 18;
    positions[i * 3] = x;
    positions[i * 3 + 1] = y;
    positions[i * 3 + 2] = z;
    baseY[i] = y;
    speeds[i] = isIncense ? 0.65 + Math.random() * 0.55 : 0.22 + Math.random() * 0.25;
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  const mat = new THREE.PointsMaterial({
    size: 0.55,
    map: textures.particleGlow,
    transparent: true,
    opacity: 0.55,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    color: 0xfde68a,
  });
  const points = new THREE.Points(geo, mat);
  points.frustumCulled = false;
  return { points, baseY, speeds };
}
