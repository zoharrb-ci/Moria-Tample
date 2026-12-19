import * as THREE from 'three';

export interface ProceduralTextureSet {
  jerusalemStone: THREE.CanvasTexture;
  jerusalemStoneBump: THREE.CanvasTexture;
  plazaMarble: THREE.CanvasTexture;
  grass: THREE.CanvasTexture;
  cedarWood: THREE.CanvasTexture;
  ephodFabric: THREE.CanvasTexture;
  particleGlow: THREE.CanvasTexture;
  contactShadow: THREE.CanvasTexture;
  dispose: () => void;
}

function seededRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function createProceduralTextures(maxAnisotropy: number): ProceduralTextureSet {
  const all: THREE.Texture[] = [];

  const register = (tex: THREE.CanvasTexture, isColor: boolean, rx = 1, ry = 1): THREE.CanvasTexture => {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(rx, ry);
    tex.anisotropy = Math.min(8, Math.max(1, maxAnisotropy));
    if (isColor) {
      tex.colorSpace = THREE.SRGBColorSpace;
    }
    tex.needsUpdate = true;
    all.push(tex);
    return tex;
  };

  // 1. Jerusalem ashlar limestone (albedo + bump)
  const stoneCanvas = document.createElement('canvas');
  stoneCanvas.width = 512;
  stoneCanvas.height = 512;
  const sctx = stoneCanvas.getContext('2d')!;
  const stoneBumpCanvas = document.createElement('canvas');
  stoneBumpCanvas.width = 512;
  stoneBumpCanvas.height = 512;
  const bctx = stoneBumpCanvas.getContext('2d')!;

  sctx.fillStyle = '#c9b799';
  sctx.fillRect(0, 0, 512, 512);
  bctx.fillStyle = '#404040';
  bctx.fillRect(0, 0, 512, 512);

  const randStone = seededRand(42);
  const rows = 8;
  const rowH = 512 / rows;
  for (let r = 0; r < rows; r++) {
    const offset = r % 2 === 0 ? 0 : 64;
    const cols = 4;
    const colW = 512 / cols;
    for (let c = -1; c <= cols; c++) {
      const x = c * colW + offset;
      const y = r * rowH;
      const shade = Math.floor(randStone() * 18) - 9;
      const red = Math.min(248, 224 + shade);
      const green = Math.min(238, 210 + shade);
      const blue = Math.min(218, 184 + shade);

      sctx.fillStyle = `rgb(${red},${green},${blue})`;
      sctx.fillRect(x + 3, y + 3, colW - 6, rowH - 6);

      // Subtle bevel edge highlight on dressed Jerusalem stone
      sctx.strokeStyle = `rgba(255,250,240,0.35)`;
      sctx.lineWidth = 2;
      sctx.strokeRect(x + 5, y + 5, colW - 10, rowH - 10);

      // Subtle speckles
      for (let k = 0; k < 28; k++) {
        const px = x + 6 + randStone() * (colW - 12);
        const py = y + 6 + randStone() * (rowH - 12);
        sctx.fillStyle = randStone() > 0.5 ? 'rgba(130,108,82,0.14)' : 'rgba(255,248,232,0.18)';
        sctx.fillRect(px, py, 3, 2);
      }

      // Bump map block height
      const bh = 185 + Math.floor(randStone() * 35);
      bctx.fillStyle = `rgb(${bh},${bh},${bh})`;
      bctx.fillRect(x + 4, y + 4, colW - 8, rowH - 8);
    }
  }
  const jerusalemStone = register(new THREE.CanvasTexture(stoneCanvas), true, 3, 2);
  const jerusalemStoneBump = register(new THREE.CanvasTexture(stoneBumpCanvas), false, 3, 2);

  // 2. Polished courtyard marble flagstones
  const plazaCanvas = document.createElement('canvas');
  plazaCanvas.width = 512;
  plazaCanvas.height = 512;
  const pctx = plazaCanvas.getContext('2d')!;
  const randPlaza = seededRand(99);
  pctx.fillStyle = '#bfb09a';
  pctx.fillRect(0, 0, 512, 512);
  for (let y = 0; y < 512; y += 64) {
    for (let x = 0; x < 512; x += 64) {
      const tone = 216 + Math.floor(randPlaza() * 20) - 10;
      pctx.fillStyle = `rgb(${tone + 12}, ${tone + 4}, ${tone - 12})`;
      pctx.fillRect(x + 2, y + 2, 60, 60);
      if (randPlaza() > 0.5) {
        pctx.strokeStyle = 'rgba(180,156,120,0.22)';
        pctx.lineWidth = 1.5;
        pctx.beginPath();
        pctx.moveTo(x + 6, y + randPlaza() * 52 + 6);
        pctx.lineTo(x + 58, y + randPlaza() * 52 + 6);
        pctx.stroke();
      }
    }
  }
  const plazaMarble = register(new THREE.CanvasTexture(plazaCanvas), true, 6, 6);

  // 3. Mediterranean meadow & Judean hillside grass
  const grassCanvas = document.createElement('canvas');
  grassCanvas.width = 512;
  grassCanvas.height = 512;
  const gctx = grassCanvas.getContext('2d')!;
  const randGrass = seededRand(7);
  gctx.fillStyle = '#5c7240';
  gctx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 4200; i++) {
    const gx = randGrass() * 512;
    const gy = randGrass() * 512;
    const r = randGrass();
    if (r < 0.35) gctx.fillStyle = '#6c844a';
    else if (r < 0.7) gctx.fillStyle = '#4e6336';
    else gctx.fillStyle = '#8b8352'; // warm dry Mediterranean grass flecks
    gctx.fillRect(gx, gy, 3 + randGrass() * 4, 2 + randGrass() * 6);
  }
  const grass = register(new THREE.CanvasTexture(grassCanvas), true, 22, 22);

  // 4. Cedar wood planks
  const woodCanvas = document.createElement('canvas');
  woodCanvas.width = 256;
  woodCanvas.height = 256;
  const wctx = woodCanvas.getContext('2d')!;
  wctx.fillStyle = '#7c4d2c';
  wctx.fillRect(0, 0, 256, 256);
  const randWood = seededRand(123);
  for (let i = 0; i < 16; i++) {
    const y = i * 16;
    wctx.fillStyle = `rgb(${115 + Math.floor(randWood() * 24)}, ${70 + Math.floor(randWood() * 14)}, ${38 + Math.floor(randWood() * 10)})`;
    wctx.fillRect(0, y, 256, 15);
    wctx.fillStyle = 'rgba(42,24,10,0.45)';
    wctx.fillRect(0, y + 15, 256, 1);
  }
  const cedarWood = register(new THREE.CanvasTexture(woodCanvas), true, 2, 1);

  // 5. High Priest Ephod ornate textile
  const ephodCanvas = document.createElement('canvas');
  ephodCanvas.width = 256;
  ephodCanvas.height = 256;
  const ectx = ephodCanvas.getContext('2d')!;
  ectx.fillStyle = '#8f2622';
  ectx.fillRect(0, 0, 256, 256);
  for (let y = 0; y < 256; y += 32) {
    for (let x = 0; x < 256; x += 32) {
      ectx.strokeStyle = '#d4a017';
      ectx.lineWidth = 2;
      ectx.beginPath();
      ectx.moveTo(x + 16, y + 2);
      ectx.lineTo(x + 30, y + 16);
      ectx.lineTo(x + 16, y + 30);
      ectx.lineTo(x + 2, y + 16);
      ectx.closePath();
      ectx.stroke();
      ectx.fillStyle = '#1e4e8c';
      ectx.beginPath();
      ectx.arc(x + 16, y + 16, 5, 0, Math.PI * 2);
      ectx.fill();
    }
  }
  const ephodFabric = register(new THREE.CanvasTexture(ephodCanvas), true, 2, 2);

  // 6. Radial particle glow sprite
  const partCanvas = document.createElement('canvas');
  partCanvas.width = 64;
  partCanvas.height = 64;
  const ptctx = partCanvas.getContext('2d')!;
  const grad = ptctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(255,250,230,1)');
  grad.addColorStop(0.35, 'rgba(255,232,175,0.6)');
  grad.addColorStop(1, 'rgba(255,215,120,0)');
  ptctx.fillStyle = grad;
  ptctx.fillRect(0, 0, 64, 64);
  const particleGlow = new THREE.CanvasTexture(partCanvas);
  particleGlow.colorSpace = THREE.SRGBColorSpace;
  particleGlow.needsUpdate = true;
  all.push(particleGlow);

  // 7. Soft contact shadow decal
  const shCanvas = document.createElement('canvas');
  shCanvas.width = 128;
  shCanvas.height = 128;
  const shctx = shCanvas.getContext('2d')!;
  const shGrad = shctx.createRadialGradient(64, 64, 8, 64, 64, 60);
  shGrad.addColorStop(0, 'rgba(15, 18, 26, 0.52)');
  shGrad.addColorStop(0.55, 'rgba(15, 18, 26, 0.22)');
  shGrad.addColorStop(1, 'rgba(15, 18, 26, 0)');
  shctx.fillStyle = shGrad;
  shctx.fillRect(0, 0, 128, 128);
  const contactShadow = new THREE.CanvasTexture(shCanvas);
  contactShadow.needsUpdate = true;
  all.push(contactShadow);

  return {
    jerusalemStone,
    jerusalemStoneBump,
    plazaMarble,
    grass,
    cedarWood,
    ephodFabric,
    particleGlow,
    contactShadow,
    dispose: () => {
      all.forEach((t) => t.dispose());
    },
  };
}
