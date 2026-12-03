import * as THREE from 'three';

export interface HouseMaterialLibrary {
  floorWood: THREE.MeshStandardMaterial;
  wallPlaster: THREE.MeshStandardMaterial;
  wallHallway: THREE.MeshStandardMaterial;
  ceiling: THREE.MeshStandardMaterial;
  darkWood: THREE.MeshStandardMaterial;
  doorWood: THREE.MeshStandardMaterial;
  mainExitDoor: THREE.MeshStandardMaterial;
  rustedMetal: THREE.MeshStandardMaterial;
  brassMetal: THREE.MeshStandardMaterial;
  boneMat: THREE.MeshStandardMaterial;
  rugMat: THREE.MeshStandardMaterial;
  fabricTattered: THREE.MeshStandardMaterial;
  glassFoggy: THREE.MeshStandardMaterial;
  clockFace: THREE.MeshStandardMaterial;
  mirrorClue: THREE.MeshStandardMaterial;
  scratchClue: THREE.MeshStandardMaterial;
  portraitMat: THREE.MeshStandardMaterial;
  paperNote: THREE.MeshStandardMaterial;
  dustTex: THREE.CanvasTexture;
  dispose: () => void;
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  const ctx = c.getContext('2d')!;
  return [c, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  isColor: boolean,
  anisotropy: number,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.anisotropy = anisotropy;
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.needsUpdate = true;
  return tex;
}

export function createHouseMaterials(
  maxAnisotropy: number,
): HouseMaterialLibrary {
  const disposableTextures: THREE.Texture[] = [];
  const disposableMaterials: THREE.Material[] = [];

  const trackTex = (t: THREE.CanvasTexture) => {
    disposableTextures.push(t);
    return t;
  };
  const trackMat = <T extends THREE.Material>(m: T): T => {
    disposableMaterials.push(m);
    return m;
  };

  // 1. Old Oak Floorboards (Color + Bump)
  const [floorC, floorCtx] = makeCanvas(512, 512);
  const [floorBC, floorBCtx] = makeCanvas(512, 512);
  floorCtx.fillStyle = '#241a13';
  floorCtx.fillRect(0, 0, 512, 512);
  floorBCtx.fillStyle = '#888888';
  floorBCtx.fillRect(0, 0, 512, 512);

  const plankCount = 8;
  const plankW = 512 / plankCount;
  for (let p = 0; p < plankCount; p++) {
    const x = p * plankW;
    const tone = 22 + ((p * 17) % 16);
    floorCtx.fillStyle = `rgb(${tone + 14}, ${tone + 4}, ${tone - 3})`;
    floorCtx.fillRect(x + 2, 0, plankW - 4, 512);

    // Wood grain streaks
    for (let g = 0; g < 45; g++) {
      const gx = x + 4 + Math.random() * (plankW - 8);
      const gy = Math.random() * 512;
      const gh = 30 + Math.random() * 110;
      floorCtx.fillStyle =
        Math.random() > 0.5 ? 'rgba(12,8,5,0.32)' : 'rgba(65,45,30,0.16)';
      floorCtx.fillRect(gx, gy, 1.5, gh);
      floorBCtx.fillStyle =
        Math.random() > 0.5 ? 'rgba(40,40,40,0.35)' : 'rgba(170,170,170,0.2)';
      floorBCtx.fillRect(gx, gy, 1.5, gh);
    }

    // Horizontal plank joints
    const jointY = ((p * 173 + 90) % 420) + 40;
    floorCtx.fillStyle = '#0c0806';
    floorCtx.fillRect(x, jointY, plankW, 3);
    floorBCtx.fillStyle = '#181818';
    floorBCtx.fillRect(x, jointY, plankW, 4);

    // Vertical seam
    floorCtx.fillStyle = '#0b0705';
    floorCtx.fillRect(x, 0, 3, 512);
    floorBCtx.fillStyle = '#141414';
    floorBCtx.fillRect(x, 0, 3, 512);

    // Rusty nails near joint
    floorCtx.fillStyle = '#19110d';
    floorCtx.fillRect(x + 10, jointY + 8, 3, 3);
    floorCtx.fillRect(x + plankW - 14, jointY + 8, 3, 3);
  }
  // Damp grime patches
  for (let i = 0; i < 18; i++) {
    const rx = Math.random() * 512;
    const ry = Math.random() * 512;
    const rad = 25 + Math.random() * 65;
    const grd = floorCtx.createRadialGradient(rx, ry, 2, rx, ry, rad);
    grd.addColorStop(0, 'rgba(8, 10, 7, 0.36)');
    grd.addColorStop(1, 'rgba(8, 10, 7, 0)');
    floorCtx.fillStyle = grd;
    floorCtx.fillRect(rx - rad, ry - rad, rad * 2, rad * 2);
  }

  const floorMap = trackTex(finalizeTexture(floorC, true, maxAnisotropy, 6, 6));
  const floorBump = trackTex(finalizeTexture(floorBC, false, maxAnisotropy, 6, 6));

  const floorWood = trackMat(
    new THREE.MeshStandardMaterial({
      map: floorMap,
      bumpMap: floorBump,
      bumpScale: 0.035,
      roughness: 0.82,
      metalness: 0.04,
    }),
  );

  // 2. Peeling Dirty Wallpaper / Plaster Wall (Color + Bump)
  const [wallC, wallCtx] = makeCanvas(512, 512);
  const [wallBC, wallBCtx] = makeCanvas(512, 512);
  wallCtx.fillStyle = '#33312b';
  wallCtx.fillRect(0, 0, 512, 512);
  wallBCtx.fillStyle = '#808080';
  wallBCtx.fillRect(0, 0, 512, 512);

  // Faded damask stripes
  for (let sx = 0; sx < 512; sx += 32) {
    wallCtx.fillStyle = 'rgba(20, 22, 18, 0.25)';
    wallCtx.fillRect(sx, 0, 12, 512);
  }
  // Lower wainscot / baseboard band
  wallCtx.fillStyle = '#1b1612';
  wallCtx.fillRect(0, 415, 512, 97);
  wallCtx.fillStyle = '#100d0b';
  wallCtx.fillRect(0, 412, 512, 6);

  // Damp water-stain streaks dripping from top
  for (let d = 0; d < 28; d++) {
    const dx = Math.random() * 512;
    const dw = 6 + Math.random() * 26;
    const dh = 90 + Math.random() * 280;
    const grd = wallCtx.createLinearGradient(dx, 0, dx, dh);
    grd.addColorStop(0, 'rgba(12, 14, 10, 0.55)');
    grd.addColorStop(1, 'rgba(12, 14, 10, 0)');
    wallCtx.fillStyle = grd;
    wallCtx.fillRect(dx, 0, dw, dh);
  }
  // Peeling plaster holes
  for (let p = 0; p < 16; p++) {
    const px = Math.random() * 480;
    const py = 50 + Math.random() * 330;
    const pw = 18 + Math.random() * 50;
    const ph = 20 + Math.random() * 65;
    wallCtx.fillStyle = '#1f1d1a';
    wallCtx.fillRect(px, py, pw, ph);
    wallCtx.strokeStyle = '#47433a';
    wallCtx.lineWidth = 2;
    wallCtx.strokeRect(px, py, pw, ph);
    wallBCtx.fillStyle = '#303030';
    wallBCtx.fillRect(px, py, pw, ph);
  }
  // Fine plaster noise
  for (let n = 0; n < 2400; n++) {
    const nx = Math.random() * 512;
    const ny = Math.random() * 512;
    wallCtx.fillStyle =
      Math.random() > 0.5 ? 'rgba(0,0,0,0.14)' : 'rgba(200,195,180,0.06)';
    wallCtx.fillRect(nx, ny, 2, 2);
    wallBCtx.fillStyle =
      Math.random() > 0.5 ? 'rgba(30,30,30,0.2)' : 'rgba(210,210,210,0.18)';
    wallBCtx.fillRect(nx, ny, 2, 2);
  }

  const wallMap = trackTex(finalizeTexture(wallC, true, maxAnisotropy, 2, 1));
  const wallBump = trackTex(finalizeTexture(wallBC, false, maxAnisotropy, 2, 1));

  const wallPlaster = trackMat(
    new THREE.MeshStandardMaterial({
      map: wallMap,
      bumpMap: wallBump,
      bumpScale: 0.04,
      roughness: 0.9,
      metalness: 0.02,
    }),
  );

  // Hallway darker crimson-stained wallpaper
  const [hallC, hallCtx] = makeCanvas(512, 512);
  hallCtx.drawImage(wallC, 0, 0);
  hallCtx.fillStyle = 'rgba(38, 12, 12, 0.28)';
  hallCtx.fillRect(0, 0, 512, 412);
  const hallMap = trackTex(finalizeTexture(hallC, true, maxAnisotropy, 2, 1));

  const wallHallway = trackMat(
    new THREE.MeshStandardMaterial({
      map: hallMap,
      bumpMap: wallBump,
      bumpScale: 0.04,
      roughness: 0.88,
      metalness: 0.02,
    }),
  );

  // 3. Ceiling Plaster
  const [ceilC, ceilCtx] = makeCanvas(512, 512);
  ceilCtx.fillStyle = '#1c1c1e';
  ceilCtx.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 24; i++) {
    const cx = Math.random() * 512;
    const cy = Math.random() * 512;
    const r = 30 + Math.random() * 80;
    const g = ceilCtx.createRadialGradient(cx, cy, 4, cx, cy, r);
    g.addColorStop(0, 'rgba(8,9,8,0.65)');
    g.addColorStop(1, 'rgba(8,9,8,0)');
    ceilCtx.fillStyle = g;
    ceilCtx.fillRect(cx - r, cy - r, r * 2, r * 2);
  }
  ceilCtx.strokeStyle = '#0c0c0e';
  ceilCtx.lineWidth = 2;
  for (let c = 0; c < 12; c++) {
    ceilCtx.beginPath();
    let cx = Math.random() * 512;
    let cy = Math.random() * 512;
    ceilCtx.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) {
      cx += (Math.random() - 0.5) * 90;
      cy += (Math.random() - 0.5) * 90;
      ceilCtx.lineTo(cx, cy);
    }
    ceilCtx.stroke();
  }
  const ceilMap = trackTex(finalizeTexture(ceilC, true, maxAnisotropy, 5, 5));
  const ceiling = trackMat(
    new THREE.MeshStandardMaterial({
      map: ceilMap,
      roughness: 0.95,
      metalness: 0.0,
    }),
  );

  // 4. Doors (Interior & Main Exit)
  const [doorC, doorCtx] = makeCanvas(256, 512);
  doorCtx.fillStyle = '#2a1d14';
  doorCtx.fillRect(0, 0, 256, 512);
  doorCtx.strokeStyle = '#160e09';
  doorCtx.lineWidth = 8;
  doorCtx.strokeRect(24, 28, 208, 195);
  doorCtx.strokeRect(24, 258, 208, 215);
  doorCtx.fillStyle = '#1c130d';
  doorCtx.fillRect(34, 38, 188, 175);
  doorCtx.fillRect(34, 268, 188, 195);
  // Scratches
  doorCtx.strokeStyle = 'rgba(130, 105, 80, 0.32)';
  doorCtx.lineWidth = 2;
  for (let s = 0; s < 6; s++) {
    doorCtx.beginPath();
    doorCtx.moveTo(60 + s * 14, 190);
    doorCtx.lineTo(75 + s * 14, 290);
    doorCtx.stroke();
  }
  const doorMap = trackTex(finalizeTexture(doorC, true, maxAnisotropy, 1, 1));
  const doorWood = trackMat(
    new THREE.MeshStandardMaterial({
      map: doorMap,
      roughness: 0.78,
      metalness: 0.08,
    }),
  );

  const [exitC, exitCtx] = makeCanvas(256, 512);
  exitCtx.drawImage(doorC, 0, 0);
  exitCtx.fillStyle = 'rgba(15, 10, 10, 0.45)';
  exitCtx.fillRect(0, 0, 256, 512);
  // Iron reinforcement bands
  exitCtx.fillStyle = '#242629';
  exitCtx.fillRect(0, 80, 256, 22);
  exitCtx.fillRect(0, 390, 256, 22);
  const exitMap = trackTex(finalizeTexture(exitC, true, maxAnisotropy, 1, 1));
  const mainExitDoor = trackMat(
    new THREE.MeshStandardMaterial({
      map: exitMap,
      roughness: 0.65,
      metalness: 0.25,
    }),
  );

  // 5. Furniture, Metals, Rugs, Fabric
  const darkWood = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x261b14,
      roughness: 0.82,
      metalness: 0.05,
    }),
  );
  const rustedMetal = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x3b2c26,
      roughness: 0.72,
      metalness: 0.75,
    }),
  );
  const brassMetal = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xc29b48,
      roughness: 0.32,
      metalness: 0.88,
      emissive: 0x261a05,
      emissiveIntensity: 0.35,
    }),
  );
  const boneMat = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0xbcb6a6,
      roughness: 0.78,
      metalness: 0.05,
    }),
  );

  // Rug texture
  const [rugC, rugCtx] = makeCanvas(256, 512);
  rugCtx.fillStyle = '#3d1719';
  rugCtx.fillRect(0, 0, 256, 512);
  rugCtx.strokeStyle = '#6b4f2a';
  rugCtx.lineWidth = 10;
  rugCtx.strokeRect(16, 16, 224, 480);
  rugCtx.strokeStyle = '#261012';
  rugCtx.lineWidth = 4;
  rugCtx.strokeRect(36, 36, 184, 440);
  for (let i = 0; i < 40; i++) {
    rugCtx.fillStyle = 'rgba(10, 10, 8, 0.3)';
    rugCtx.beginPath();
    rugCtx.arc(
      Math.random() * 256,
      Math.random() * 512,
      10 + Math.random() * 24,
      0,
      Math.PI * 2,
    );
    rugCtx.fill();
  }
  const rugMap = trackTex(finalizeTexture(rugC, true, maxAnisotropy, 1, 1));
  const rugMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: rugMap,
      roughness: 0.96,
      metalness: 0.0,
    }),
  );

  const fabricTattered = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x322e2b,
      roughness: 0.94,
      metalness: 0.02,
    }),
  );

  const glassFoggy = trackMat(
    new THREE.MeshStandardMaterial({
      color: 0x1e2832,
      roughness: 0.35,
      metalness: 0.15,
      transparent: true,
      opacity: 0.45,
    }),
  );

  // 6. Clue Textures
  // Clock Face (Stopped at 3)
  const [clkC, clkCtx] = makeCanvas(256, 256);
  clkCtx.fillStyle = '#c9bfa8';
  clkCtx.fillRect(0, 0, 256, 256);
  clkCtx.strokeStyle = '#201a14';
  clkCtx.lineWidth = 8;
  clkCtx.beginPath();
  clkCtx.arc(128, 128, 112, 0, Math.PI * 2);
  clkCtx.stroke();
  clkCtx.fillStyle = '#1d1712';
  clkCtx.font = 'bold 26px serif';
  clkCtx.textAlign = 'center';
  clkCtx.textBaseline = 'middle';
  ['XII', 'I', 'II', 'III', 'IV', 'V', 'VI', 'VII', 'VIII', 'IX', 'X', 'XI'].forEach(
    (num, idx) => {
      const ang = (idx / 12) * Math.PI * 2 - Math.PI / 2;
      clkCtx.fillText(num, 128 + Math.cos(ang) * 84, 128 + Math.sin(ang) * 84);
    },
  );
  // Hour hand pointing to 3 (III), minute hand to 12
  clkCtx.strokeStyle = '#8b1414';
  clkCtx.lineWidth = 7;
  clkCtx.beginPath();
  clkCtx.moveTo(128, 128);
  clkCtx.lineTo(192, 128);
  clkCtx.stroke();
  clkCtx.strokeStyle = '#111111';
  clkCtx.lineWidth = 4;
  clkCtx.beginPath();
  clkCtx.moveTo(128, 128);
  clkCtx.lineTo(128, 56);
  clkCtx.stroke();
  const clkMap = trackTex(finalizeTexture(clkC, true, maxAnisotropy, 1, 1));
  const clockFace = trackMat(
    new THREE.MeshStandardMaterial({
      map: clkMap,
      roughness: 0.75,
    }),
  );

  // Cracked Mirror with bloody '7'
  const [mirC, mirCtx] = makeCanvas(256, 384);
  const mirGrad = mirCtx.createLinearGradient(0, 0, 256, 384);
  mirGrad.addColorStop(0, '#303940');
  mirGrad.addColorStop(0.5, '#525f68');
  mirGrad.addColorStop(1, '#20262b');
  mirCtx.fillStyle = mirGrad;
  mirCtx.fillRect(0, 0, 256, 384);
  mirCtx.strokeStyle = '#0e1114';
  mirCtx.lineWidth = 2;
  for (let i = 0; i < 12; i++) {
    mirCtx.beginPath();
    mirCtx.moveTo(190, 90);
    mirCtx.lineTo(Math.random() * 256, Math.random() * 384);
    mirCtx.stroke();
  }
  // Bloody '7'
  mirCtx.strokeStyle = '#8c1111';
  mirCtx.lineWidth = 14;
  mirCtx.lineCap = 'round';
  mirCtx.beginPath();
  mirCtx.moveTo(75, 120);
  mirCtx.lineTo(175, 118);
  mirCtx.lineTo(105, 275);
  mirCtx.stroke();
  const mirMap = trackTex(finalizeTexture(mirC, true, maxAnisotropy, 1, 1));
  const mirrorClue = trackMat(
    new THREE.MeshStandardMaterial({
      map: mirMap,
      roughness: 0.22,
      metalness: 0.78,
    }),
  );

  // Study Wall Tally (9 claw scratches)
  const [scrC, scrCtx] = makeCanvas(256, 256);
  scrCtx.fillStyle = '#2c2924';
  scrCtx.fillRect(0, 0, 256, 256);
  scrCtx.strokeStyle = '#8e1b1b';
  scrCtx.lineWidth = 5;
  for (let i = 0; i < 9; i++) {
    const sx = 28 + i * 23;
    scrCtx.beginPath();
    scrCtx.moveTo(sx, 50 + (i % 3) * 8);
    scrCtx.lineTo(sx - 6, 200 - (i % 2) * 14);
    scrCtx.stroke();
  }
  const scrMap = trackTex(finalizeTexture(scrC, true, maxAnisotropy, 1, 1));
  const scratchClue = trackMat(
    new THREE.MeshStandardMaterial({
      map: scrMap,
      roughness: 0.85,
    }),
  );

  // Haunted Victorian Portrait
  const [portC, portCtx] = makeCanvas(256, 320);
  portCtx.fillStyle = '#181412';
  portCtx.fillRect(0, 0, 256, 320);
  portCtx.fillStyle = '#5c4f43';
  portCtx.beginPath();
  portCtx.ellipse(128, 125, 42, 56, 0, 0, Math.PI * 2);
  portCtx.fill();
  portCtx.fillStyle = '#241e1a';
  portCtx.fillRect(68, 190, 120, 130);
  // Hollow black eyes
  portCtx.fillStyle = '#070606';
  portCtx.beginPath();
  portCtx.ellipse(110, 118, 9, 6, 0, 0, Math.PI * 2);
  portCtx.ellipse(146, 118, 9, 6, 0, 0, Math.PI * 2);
  portCtx.fill();
  const portMap = trackTex(finalizeTexture(portC, true, maxAnisotropy, 1, 1));
  const portraitMat = trackMat(
    new THREE.MeshStandardMaterial({
      map: portMap,
      roughness: 0.78,
    }),
  );

  // Paper Note
  const [noteC, noteCtx] = makeCanvas(256, 256);
  noteCtx.fillStyle = '#c8bca0';
  noteCtx.fillRect(0, 0, 256, 256);
  noteCtx.fillStyle = '#2a221b';
  for (let y = 36; y < 220; y += 22) {
    noteCtx.fillRect(28, y, 160 + ((y * 13) % 45), 3);
  }
  const noteMap = trackTex(finalizeTexture(noteC, true, maxAnisotropy, 1, 1));
  const paperNote = trackMat(
    new THREE.MeshStandardMaterial({
      map: noteMap,
      roughness: 0.92,
    }),
  );

  // Dust particle radial sprite
  const [dustC, dustCtx] = makeCanvas(64, 64);
  const dGrad = dustCtx.createRadialGradient(32, 32, 0, 32, 32, 32);
  dGrad.addColorStop(0, 'rgba(255, 250, 235, 0.9)');
  dGrad.addColorStop(0.45, 'rgba(215, 210, 195, 0.35)');
  dGrad.addColorStop(1, 'rgba(215, 210, 195, 0)');
  dustCtx.fillStyle = dGrad;
  dustCtx.fillRect(0, 0, 64, 64);
  const dustTex = trackTex(finalizeTexture(dustC, true, 1, 1, 1));

  return {
    floorWood,
    wallPlaster,
    wallHallway,
    ceiling,
    darkWood,
    doorWood,
    mainExitDoor,
    rustedMetal,
    brassMetal,
    boneMat,
    rugMat,
    fabricTattered,
    glassFoggy,
    clockFace,
    mirrorClue,
    scratchClue,
    portraitMat,
    paperNote,
    dustTex,
    dispose: () => {
      disposableTextures.forEach((t) => t.dispose());
      disposableMaterials.forEach((m) => m.dispose());
    },
  };
}
