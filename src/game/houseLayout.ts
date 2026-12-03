import * as THREE from 'three';
import { HouseMaterialLibrary } from './textures';
import { BoxCollider, InteractableMeta, KeyId } from './types';

export interface DoorController {
  id: string;
  pivot: THREE.Group;
  collider: BoxCollider;
  isOpen: boolean;
  targetAngle: number;
  currentAngle: number;
  closedAngle: number;
  openAngle: number;
}

export interface FlickerLight {
  light: THREE.PointLight;
  bulbMat: THREE.MeshStandardMaterial;
  baseIntensity: number;
  timer: number;
  nextFlicker: number;
  isOff: boolean;
}

export interface KeyVisual {
  id: KeyId;
  mesh: THREE.Group;
  collected: boolean;
  lockedInPuzzle?: boolean;
}

export interface BatteryVisual {
  id: string;
  mesh: THREE.Group;
  collected: boolean;
}

export interface WaypointNode {
  id: string;
  pos: THREE.Vector3;
  neighbors: string[];
}

export interface HouseWorld {
  root: THREE.Group;
  colliders: BoxCollider[];
  raycastTargets: THREE.Object3D[];
  doors: Map<string, DoorController>;
  keys: Map<KeyId, KeyVisual>;
  batteries: Map<string, BatteryVisual>;
  flickerLights: FlickerLight[];
  puzzleLidPivot: THREE.Group;
  exitDoorPivot: THREE.Group;
  exitDoorCollider: BoxCollider;
  exitPadlocks: THREE.Group;
  dustPoints: THREE.Points;
  waypoints: Map<string, WaypointNode>;
}

const WALL_H = 3.4;
const WALL_T = 0.28;

export function buildAbandonedHouse(
  mats: HouseMaterialLibrary,
  shadowsEnabled: boolean,
): HouseWorld {
  const root = new THREE.Group();
  const colliders: BoxCollider[] = [];
  const raycastTargets: THREE.Object3D[] = [];
  const doors = new Map<string, DoorController>();
  const keys = new Map<KeyId, KeyVisual>();
  const batteries = new Map<string, BatteryVisual>();
  const flickerLights: FlickerLight[] = [];

  const registerInteractable = (
    obj: THREE.Object3D,
    meta: InteractableMeta,
  ) => {
    obj.userData.interactable = meta;
    obj.traverse((child) => {
      child.userData.interactable = meta;
    });
    raycastTargets.push(obj);
  };

  // Helper: Wall Segment with auto-collider
  const addWall = (
    id: string,
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    mat: THREE.Material = mats.wallPlaster,
    height = WALL_H,
    yBase = 0,
  ) => {
    const dx = x2 - x1;
    const dz = z2 - z1;
    const len = Math.hypot(dx, dz);
    if (len < 0.05) return;

    const cx = (x1 + x2) / 2;
    const cz = (z1 + z2) / 2;
    const horizontal = Math.abs(dx) >= Math.abs(dz);

    const w = horizontal ? len : WALL_T;
    const d = horizontal ? WALL_T : len;

    const geo = new THREE.BoxGeometry(w, height, d);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(cx, yBase + height / 2, cz);
    mesh.castShadow = shadowsEnabled;
    mesh.receiveShadow = true;
    root.add(mesh);

    if (yBase < 1.8) {
      colliders.push({
        id,
        minX: cx - w / 2,
        maxX: cx + w / 2,
        minZ: cz - d / 2,
        maxZ: cz + d / 2,
        enabled: true,
      });
    }
  };

  // Helper: Doorway wall with upper lintel above door (2.4m..3.4m)
  const addDoorLintel = (
    x1: number,
    z1: number,
    x2: number,
    z2: number,
    mat: THREE.Material = mats.wallPlaster,
  ) => {
    addWall('lintel', x1, z1, x2, z2, mat, WALL_H - 2.35, 2.35);
  };

  // Helper: Prop box collider
  const addPropCollider = (
    id: string,
    cx: number,
    cz: number,
    w: number,
    d: number,
  ) => {
    colliders.push({
      id,
      minX: cx - w / 2,
      maxX: cx + w / 2,
      minZ: cz - d / 2,
      maxZ: cz + d / 2,
      enabled: true,
    });
  };

  // =========================================================================
  // 1. FLOORS, CEILINGS & EXTERIOR MOONLIT GROUND
  // =========================================================================
  // Exterior ground (dead forest yard outside)
  const yardGeo = new THREE.PlaneGeometry(90, 90);
  const yardMat = new THREE.MeshStandardMaterial({
    color: 0x0d100d,
    roughness: 0.98,
    metalness: 0.0,
  });
  const yard = new THREE.Mesh(yardGeo, yardMat);
  yard.rotation.x = -Math.PI / 2;
  yard.position.y = -0.04;
  yard.receiveShadow = true;
  root.add(yard);

  // Main House Floor (X: -10..10, Z: -12..8)
  const mainFloor = new THREE.Mesh(
    new THREE.BoxGeometry(20, 0.1, 20),
    mats.floorWood,
  );
  mainFloor.position.set(0, -0.05, -2);
  mainFloor.receiveShadow = true;
  root.add(mainFloor);

  // Foyer Floor (X: -5..5, Z: 8..16)
  const foyerFloor = new THREE.Mesh(
    new THREE.BoxGeometry(10, 0.1, 8),
    mats.floorWood,
  );
  foyerFloor.position.set(0, -0.05, 12);
  foyerFloor.receiveShadow = true;
  root.add(foyerFloor);

  // Ceilings
  const mainCeiling = new THREE.Mesh(
    new THREE.PlaneGeometry(20.2, 20.2),
    mats.ceiling,
  );
  mainCeiling.rotation.x = Math.PI / 2;
  mainCeiling.position.set(0, WALL_H, -2);
  root.add(mainCeiling);

  const foyerCeiling = new THREE.Mesh(
    new THREE.PlaneGeometry(10.2, 8.2),
    mats.ceiling,
  );
  foyerCeiling.rotation.x = Math.PI / 2;
  foyerCeiling.position.set(0, WALL_H, 12);
  root.add(foyerCeiling);

  // =========================================================================
  // 2. OUTER & INTERIOR WALLS
  // =========================================================================
  // Foyer Outer Walls
  addWall('foyer_west', -5, 8, -5, 16, mats.wallHallway);
  addWall('foyer_east', 5, 8, 5, 16, mats.wallHallway);
  // Foyer South wall with Main Exit Door gap (-0.95..0.95)
  addWall('foyer_south_l', -5, 16, -0.95, 16, mats.wallHallway);
  addWall('foyer_south_r', 0.95, 16, 5, 16, mats.wallHallway);
  addDoorLintel(-0.95, 16, 0.95, 16, mats.wallHallway);

  // Foyer North wall separating Foyer from Wings & Hallway (z = 8)
  addWall('south_wing_w', -10, 8, -1.6, 8, mats.wallPlaster);
  addDoorLintel(-1.6, 8, 1.6, 8, mats.wallHallway);
  addWall('south_wing_e', 1.6, 8, 10, 8, mats.wallPlaster);

  // Outer Perimeter of Main Mansion (X: -10..10, Z: -12..8)
  addWall('outer_west', -10, -12, -10, 8, mats.wallPlaster);
  addWall('outer_east', 10, -12, 10, 8, mats.wallPlaster);
  addWall('outer_north', -10, -12, 10, -12, mats.wallPlaster);

  // Central Hallway West Wall (x = -1.6, z: -6..8)
  // Gaps: z = 3..5 (Living Room), z = -4.5..-2.5 (Study)
  addWall('hall_w1', -1.6, 5, -1.6, 8, mats.wallHallway);
  addDoorLintel(-1.6, 3, -1.6, 5, mats.wallHallway);
  addWall('hall_w2', -1.6, -2.5, -1.6, 3, mats.wallHallway);
  addDoorLintel(-1.6, -4.5, -1.6, -2.5, mats.wallHallway);
  addWall('hall_w3', -1.6, -6, -1.6, -4.5, mats.wallHallway);

  // Central Hallway East Wall (x = +1.6, z: -6..8)
  // Gaps: z = 3..5 (Dining), z = -4.5..-2.5 (Bedroom)
  addWall('hall_e1', 1.6, 5, 1.6, 8, mats.wallHallway);
  addDoorLintel(1.6, 3, 1.6, 5, mats.wallHallway);
  addWall('hall_e2', 1.6, -2.5, 1.6, 3, mats.wallHallway);
  addDoorLintel(1.6, -4.5, 1.6, -2.5, mats.wallHallway);
  addWall('hall_e3', 1.6, -6, 1.6, -4.5, mats.wallHallway);

  // Divider between West Living Room & Study (z = 0, x: -10..-1.6)
  // Door gap at x: -6.8..-5.2
  addWall('west_div_1', -10, 0, -6.8, 0, mats.wallPlaster);
  addDoorLintel(-6.8, 0, -5.2, 0, mats.wallPlaster);
  addWall('west_div_2', -5.2, 0, -1.6, 0, mats.wallPlaster);

  // Divider between East Dining & Bedroom (z = 0, x: 1.6..10)
  // Door gap at x: 5.2..6.8
  addWall('east_div_1', 1.6, 0, 5.2, 0, mats.wallPlaster);
  addDoorLintel(5.2, 0, 6.8, 0, mats.wallPlaster);
  addWall('east_div_2', 6.8, 0, 10, 0, mats.wallPlaster);

  // Divider along North Gallery (z = -6, x: -10..10)
  // Archways at x: -6.8..-5.2 (Study), x: -1.6..1.6 (Hallway), x: 5.2..6.8 (Bedroom)
  addWall('north_div_1', -10, -6, -6.8, -6, mats.wallPlaster);
  addDoorLintel(-6.8, -6, -5.2, -6, mats.wallPlaster);
  addWall('north_div_2', -5.2, -6, -1.6, -6, mats.wallPlaster);
  addDoorLintel(-1.6, -6, 1.6, -6, mats.wallHallway);
  addWall('north_div_3', 1.6, -6, 5.2, -6, mats.wallPlaster);
  addDoorLintel(5.2, -6, 6.8, -6, mats.wallPlaster);
  addWall('north_div_4', 6.8, -6, 10, -6, mats.wallPlaster);

  // =========================================================================
  // 3. HINGED DOORS & MAIN EXIT DOOR
  // =========================================================================
  const createHingedDoor = (
    id: string,
    label: string,
    hingeX: number,
    hingeZ: number,
    width: number,
    axis: 'x' | 'z',
    dirSign: number,
    swingSign: number,
  ) => {
    const pivot = new THREE.Group();
    pivot.position.set(hingeX, 0, hingeZ);
    root.add(pivot);

    // Door frame posts
    const frameL = new THREE.Mesh(
      new THREE.BoxGeometry(0.1, 2.38, 0.34),
      mats.darkWood,
    );
    frameL.position.set(hingeX, 1.19, hingeZ);
    root.add(frameL);

    const doorPanel = new THREE.Mesh(
      new THREE.BoxGeometry(width, 2.32, 0.08),
      mats.doorWood,
    );
    doorPanel.position.set((width / 2) * dirSign, 1.16, 0);
    doorPanel.castShadow = shadowsEnabled;
    doorPanel.receiveShadow = true;
    pivot.add(doorPanel);

    // Brass doorknob (both sides)
    const knob = new THREE.Mesh(
      new THREE.SphereGeometry(0.05, 10, 10),
      mats.brassMetal,
    );
    knob.position.set((width - 0.16) * dirSign, 1.05, 0.06);
    pivot.add(knob);
    const knobBack = knob.clone();
    knobBack.position.z = -0.06;
    pivot.add(knobBack);

    const closedAngle = axis === 'x' ? 0 : Math.PI / 2;
    pivot.rotation.y = closedAngle;

    const collider: BoxCollider =
      axis === 'x'
        ? {
            id: `col_${id}`,
            minX: Math.min(hingeX, hingeX + width * dirSign),
            maxX: Math.max(hingeX, hingeX + width * dirSign),
            minZ: hingeZ - 0.12,
            maxZ: hingeZ + 0.12,
            enabled: true,
            isDoor: true,
          }
        : {
            id: `col_${id}`,
            minX: hingeX - 0.12,
            maxX: hingeX + 0.12,
            minZ: Math.min(hingeZ, hingeZ - width * dirSign),
            maxZ: Math.max(hingeZ, hingeZ - width * dirSign),
            enabled: true,
            isDoor: true,
          };
    colliders.push(collider);

    registerInteractable(doorPanel, {
      id,
      type: 'door',
      label,
      sublabel: 'Tekan [E] untuk buka/tutup',
    });

    doors.set(id, {
      id,
      pivot,
      collider,
      isOpen: false,
      closedAngle,
      openAngle: closedAngle + (Math.PI * 0.48) * swingSign,
      currentAngle: closedAngle,
      targetAngle: closedAngle,
    });
  };

  // 4 Interior Hinged Doors
  createHingedDoor('door_living_study', 'Pintu Ruang Studi', -6.8, 0, 1.56, 'x', 1, -1);
  createHingedDoor('door_dining_bed', 'Pintu Kamar Tidur', 5.2, 0, 1.56, 'x', 1, 1);
  createHingedDoor('door_hall_study', 'Pintu Lorong Barat', -1.6, -2.5, 1.96, 'z', 1, 1);
  createHingedDoor('door_hall_bed', 'Pintu Lorong Timur', 1.6, -2.5, 1.96, 'z', 1, -1);

  // Main Exit Door (South Foyer at z = 16, x = -0.95..0.95)
  const exitDoorPivot = new THREE.Group();
  exitDoorPivot.position.set(-0.95, 0, 16);
  root.add(exitDoorPivot);

  const exitLeaf = new THREE.Mesh(
    new THREE.BoxGeometry(1.9, 2.36, 0.12),
    mats.mainExitDoor,
  );
  exitLeaf.position.set(0.95, 1.18, 0);
  exitLeaf.castShadow = shadowsEnabled;
  exitLeaf.receiveShadow = true;
  exitDoorPivot.add(exitLeaf);

  // Heavy Iron Padlocks & Chain Bar across Main Exit Door
  const exitPadlocks = new THREE.Group();
  exitPadlocks.position.set(0.95, 1.15, -0.09);
  const chainBar = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.08, 0.05),
    mats.rustedMetal,
  );
  exitPadlocks.add(chainBar);
  [-0.45, 0, 0.45].forEach((px) => {
    const lockBody = new THREE.Mesh(
      new THREE.BoxGeometry(0.14, 0.18, 0.06),
      mats.brassMetal,
    );
    lockBody.position.set(px, -0.08, -0.02);
    exitPadlocks.add(lockBody);
  });
  exitDoorPivot.add(exitPadlocks);

  const exitDoorCollider: BoxCollider = {
    id: 'col_exit_door',
    minX: -0.95,
    maxX: 0.95,
    minZ: 15.84,
    maxZ: 16.16,
    enabled: true,
    isDoor: true,
  };
  colliders.push(exitDoorCollider);

  registerInteractable(exitLeaf, {
    id: 'main_exit_door',
    type: 'exit_door',
    label: 'Pintu Utama Rumah',
    sublabel: 'Terkunci dengan 3 gembok besar',
  });

  // =========================================================================
  // 4. COMPOSITE 3D PROPS, FURNITURE & CLUE OBJECTS
  // =========================================================================

  // --- A. FOYER: Rug, Grandfather Clock (Clue #1 = 3), Side Table + Intro Note ---
  const foyerRug = new THREE.Mesh(
    new THREE.PlaneGeometry(3.2, 5.4),
    mats.rugMat,
  );
  foyerRug.rotation.x = -Math.PI / 2;
  foyerRug.position.set(0, 0.02, 11.6);
  foyerRug.receiveShadow = true;
  root.add(foyerRug);

  // Grandfather Clock (Composite 4-part) at (-4.3, 0, 12.2)
  const clockGroup = new THREE.Group();
  clockGroup.position.set(-4.35, 0, 12.2);
  clockGroup.rotation.y = Math.PI / 2;
  const clkBase = new THREE.Mesh(new THREE.BoxGeometry(0.8, 0.45, 0.55), mats.darkWood);
  clkBase.position.y = 0.225;
  const clkTrunk = new THREE.Mesh(new THREE.BoxGeometry(0.62, 1.45, 0.44), mats.darkWood);
  clkTrunk.position.y = 1.15;
  const clkHood = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.58, 0.52), mats.darkWood);
  clkHood.position.y = 2.16;
  const clkDial = new THREE.Mesh(new THREE.CircleGeometry(0.24, 24), mats.clockFace);
  clkDial.position.set(0, 2.15, 0.27);
  clockGroup.add(clkBase, clkTrunk, clkHood, clkDial);
  clockGroup.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = shadowsEnabled;
      c.receiveShadow = true;
    }
  });
  root.add(clockGroup);
  addPropCollider('col_clock', -4.35, 12.2, 0.65, 0.85);
  registerInteractable(clockGroup, {
    id: 'clue_clock',
    type: 'clue',
    clueId: 'clue_clock',
    label: 'Jam Tua Foyer',
    sublabel: 'Tekan [E] untuk memeriksa jam yang berhenti',
  });

  // Side Table in Foyer with House Note
  const foyerTable = new THREE.Group();
  foyerTable.position.set(3.4, 0, 12.8);
  const fTop = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 0.7), mats.darkWood);
  fTop.position.y = 0.78;
  foyerTable.add(fTop);
  [-0.45, 0.45].forEach((lx) => {
    [-0.25, 0.25].forEach((lz) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.78, 0.08), mats.darkWood);
      leg.position.set(lx, 0.39, lz);
      foyerTable.add(leg);
    });
  });
  const introNote = new THREE.Mesh(
    new THREE.BoxGeometry(0.32, 0.015, 0.4),
    mats.paperNote,
  );
  introNote.position.set(0, 0.83, 0);
  introNote.rotation.y = 0.25;
  foyerTable.add(introNote);
  root.add(foyerTable);
  addPropCollider('col_foyer_table', 3.4, 12.8, 1.15, 0.75);
  registerInteractable(introNote, {
    id: 'note_foyer',
    type: 'clue',
    label: 'Catatan Penghuni Terakhir',
    sublabel: 'Tekan [E] untuk membaca catatan',
  });

  // --- B. CENTRAL HALLWAY: Crooked Portraits ---
  [-3.8, 0.5, 5.2].forEach((pz, i) => {
    const frame = new THREE.Group();
    frame.position.set(i % 2 === 0 ? -1.43 : 1.43, 1.85, pz);
    frame.rotation.y = i % 2 === 0 ? Math.PI / 2 : -Math.PI / 2;
    frame.rotation.z = (i % 2 === 0 ? 1 : -1) * 0.09;
    const outer = new THREE.Mesh(new THREE.BoxGeometry(0.9, 1.1, 0.05), mats.darkWood);
    const pic = new THREE.Mesh(new THREE.PlaneGeometry(0.74, 0.94), mats.portraitMat);
    pic.position.z = 0.03;
    frame.add(outer, pic);
    root.add(frame);
  });

  // --- C. WEST LIVING ROOM: Fireplace, Sofa, Coffee Table, Cabinet + BRASS KEY ---
  // Fireplace at x = -9.55, z = 4.0
  const fireplace = new THREE.Group();
  fireplace.position.set(-9.55, 0, 4.0);
  const fpLeft = new THREE.Mesh(new THREE.BoxGeometry(0.65, 1.4, 0.45), mats.wallPlaster);
  fpLeft.position.set(0, 0.7, -0.85);
  const fpRight = fpLeft.clone();
  fpRight.position.z = 0.85;
  const fpMantel = new THREE.Mesh(new THREE.BoxGeometry(0.75, 0.16, 2.3), mats.darkWood);
  fpMantel.position.set(0.04, 1.48, 0);
  const fpChimney = new THREE.Mesh(new THREE.BoxGeometry(0.55, 1.9, 1.5), mats.wallPlaster);
  fpChimney.position.set(-0.05, 2.45, 0);
  fireplace.add(fpLeft, fpRight, fpMantel, fpChimney);
  root.add(fireplace);
  addPropCollider('col_fireplace', -9.55, 4.0, 0.8, 2.2);

  // Tattered Sofa facing fireplace
  const sofa = new THREE.Group();
  sofa.position.set(-5.8, 0, 4.0);
  const sSeat = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.42, 2.3), mats.fabricTattered);
  sSeat.position.y = 0.25;
  const sBack = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.9, 2.3), mats.fabricTattered);
  sBack.position.set(0.38, 0.55, 0);
  sofa.add(sSeat, sBack);
  root.add(sofa);
  addPropCollider('col_sofa', -5.8, 4.0, 1.0, 2.35);

  // Coffee Table with Battery #1
  const cTable = new THREE.Mesh(new THREE.BoxGeometry(0.7, 0.45, 1.3), mats.darkWood);
  cTable.position.set(-7.5, 0.225, 4.0);
  cTable.castShadow = shadowsEnabled;
  cTable.receiveShadow = true;
  root.add(cTable);
  addPropCollider('col_ctable', -7.5, 4.0, 0.75, 1.35);

  // SW Corner Pedestal / Old Cabinet holding KEY #1 (Brass Key)
  const keyStand = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.88, 0.95),
    mats.darkWood,
  );
  keyStand.position.set(-9.1, 0.44, 7.1);
  keyStand.castShadow = shadowsEnabled;
  keyStand.receiveShadow = true;
  root.add(keyStand);
  addPropCollider('col_keystand', -9.1, 7.1, 1.0, 1.0);

  // --- D. WEST STUDY: Desk, Puzzle Lockbox (holds Iron Key), Bookshelf, Clue #4 (9 Scratches) ---
  const studyDesk = new THREE.Group();
  studyDesk.position.set(-7.8, 0, -3.0);
  const sdTop = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.08, 1.9), mats.darkWood);
  sdTop.position.y = 0.78;
  const sdSideL = new THREE.Mesh(new THREE.BoxGeometry(0.95, 0.76, 0.45), mats.darkWood);
  sdSideL.position.set(0, 0.38, -0.68);
  const sdSideR = sdSideL.clone();
  sdSideR.position.z = 0.68;
  studyDesk.add(sdTop, sdSideL, sdSideR);
  studyDesk.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = shadowsEnabled;
      c.receiveShadow = true;
    }
  });
  root.add(studyDesk);
  addPropCollider('col_study_desk', -7.8, -3.0, 1.15, 1.95);

  // Puzzle Lockbox on Study Desk
  const puzzleBoxGroup = new THREE.Group();
  puzzleBoxGroup.position.set(-7.8, 0.82, -3.0);
  const boxBase = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.16, 0.42),
    mats.rustedMetal,
  );
  boxBase.position.y = 0.08;
  const puzzleLidPivot = new THREE.Group();
  puzzleLidPivot.position.set(-0.28, 0.17, 0);
  const boxLid = new THREE.Mesh(
    new THREE.BoxGeometry(0.56, 0.08, 0.42),
    mats.darkWood,
  );
  boxLid.position.set(0.28, 0.04, 0);
  const boxLockPlate = new THREE.Mesh(
    new THREE.BoxGeometry(0.05, 0.12, 0.16),
    mats.brassMetal,
  );
  boxLockPlate.position.set(0.56, -0.02, 0);
  puzzleLidPivot.add(boxLid, boxLockPlate);
  puzzleBoxGroup.add(boxBase, puzzleLidPivot);
  root.add(puzzleBoxGroup);
  registerInteractable(puzzleBoxGroup, {
    id: 'puzzle_box',
    type: 'puzzle_box',
    label: 'Peti Teka-Teki Terkunci',
    sublabel: 'Tekan [E] untuk memasukkan kode 4 digit',
  });

  // Bookshelf in Study
  const bookshelf = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 2.3, 1.8),
    mats.darkWood,
  );
  bookshelf.position.set(-9.55, 1.15, -1.2);
  bookshelf.castShadow = shadowsEnabled;
  bookshelf.receiveShadow = true;
  root.add(bookshelf);
  addPropCollider('col_bookshelf', -9.55, -1.2, 0.65, 1.85);

  // Clue #4: 9 Scratches on Study North-East wall (x = -3.4, z = -5.84)
  const scratchPanel = new THREE.Mesh(
    new THREE.PlaneGeometry(1.15, 1.15),
    mats.scratchClue,
  );
  scratchPanel.position.set(-3.4, 1.65, -5.84);
  root.add(scratchPanel);
  registerInteractable(scratchPanel, {
    id: 'clue_tally',
    type: 'clue',
    clueId: 'clue_tally',
    label: 'Goresan Kuku di Dinding',
    sublabel: 'Tekan [E] untuk menghitung goresan',
  });

  // --- E. EAST DINING & KITCHEN: Table, 4 Chairs, 4 Black Candles (Clue #3 = 4), Counter ---
  const diningTable = new THREE.Group();
  diningTable.position.set(5.8, 0, 4.0);
  const dtTop = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.09, 2.8), mats.darkWood);
  dtTop.position.y = 0.82;
  diningTable.add(dtTop);
  [-0.6, 0.6].forEach((lx) => {
    [-1.15, 1.15].forEach((lz) => {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.82, 0.1), mats.darkWood);
      leg.position.set(lx, 0.41, lz);
      diningTable.add(leg);
    });
  });

  // 4 Black Candles on Dining Table (Clue #3 = 4)
  const candleCluster = new THREE.Group();
  candleCluster.position.set(0, 0.87, 0);
  [-0.36, -0.12, 0.12, 0.36].forEach((cz, idx) => {
    const candle = new THREE.Mesh(
      new THREE.CylinderGeometry(0.035, 0.04, 0.22 + (idx % 2) * 0.06, 10),
      mats.boneMat,
    );
    candle.position.set((idx % 2 === 0 ? -0.1 : 0.1), 0.12, cz);
    const wick = new THREE.Mesh(
      new THREE.SphereGeometry(0.018, 6, 6),
      new THREE.MeshBasicMaterial({ color: 0xff9b3d }),
    );
    wick.position.set(candle.position.x, 0.25 + (idx % 2) * 0.06, cz);
    candleCluster.add(candle, wick);
  });
  diningTable.add(candleCluster);
  diningTable.traverse((c) => {
    if ((c as THREE.Mesh).isMesh) {
      c.castShadow = shadowsEnabled;
      c.receiveShadow = true;
    }
  });
  root.add(diningTable);
  addPropCollider('col_dining_table', 5.8, 4.0, 1.55, 2.85);
  registerInteractable(candleCluster, {
    id: 'clue_candles',
    type: 'clue',
    clueId: 'clue_candles',
    label: 'Lilin Hitam Meja Makan',
    sublabel: 'Tekan [E] untuk memeriksa susunan lilin',
  });

  // Kitchen Counter (East Wall)
  const counter = new THREE.Mesh(
    new THREE.BoxGeometry(0.95, 0.9, 3.2),
    mats.darkWood,
  );
  counter.position.set(9.35, 0.45, 5.8);
  counter.castShadow = shadowsEnabled;
  counter.receiveShadow = true;
  root.add(counter);
  addPropCollider('col_counter', 9.35, 5.8, 1.0, 3.25);

  // --- F. EAST MASTER BEDROOM: Broken Bed, Wardrobe, Vanity + Bloody Mirror (Clue #2 = 7), Nightstand ---
  const bed = new THREE.Group();
  bed.position.set(8.3, 0, -2.2);
  const mattress = new THREE.Mesh(
    new THREE.BoxGeometry(2.1, 0.45, 1.6),
    mats.fabricTattered,
  );
  mattress.position.y = 0.42;
  const headboard = new THREE.Mesh(
    new THREE.BoxGeometry(0.14, 1.35, 1.7),
    mats.darkWood,
  );
  headboard.position.set(1.0, 0.68, 0);
  bed.add(mattress, headboard);
  root.add(bed);
  addPropCollider('col_bed', 8.3, -2.2, 2.15, 1.65);

  // Nightstand next to bed (holds KEY #3: Skeleton Key)
  const nightstand = new THREE.Mesh(
    new THREE.BoxGeometry(0.65, 0.72, 0.65),
    mats.darkWood,
  );
  nightstand.position.set(9.2, 0.36, -0.75);
  root.add(nightstand);
  addPropCollider('col_nightstand', 9.2, -0.75, 0.7, 0.7);

  // Vanity & Cracked Bloody Mirror ('7') at x = 3.5, z = -5.4
  const vanity = new THREE.Group();
  vanity.position.set(3.5, 0, -5.45);
  const vTable = new THREE.Mesh(new THREE.BoxGeometry(1.3, 0.78, 0.58), mats.darkWood);
  vTable.position.y = 0.39;
  const mirrorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.92, 1.3, 0.08), mats.darkWood);
  mirrorFrame.position.set(0, 1.44, -0.22);
  const mirrorGlass = new THREE.Mesh(new THREE.PlaneGeometry(0.76, 1.14), mats.mirrorClue);
  mirrorGlass.position.set(0, 1.44, -0.17);
  vanity.add(vTable, mirrorFrame, mirrorGlass);
  root.add(vanity);
  addPropCollider('col_vanity', 3.5, -5.45, 1.35, 0.65);
  registerInteractable(mirrorGlass, {
    id: 'clue_mirror',
    type: 'clue',
    clueId: 'clue_mirror',
    label: 'Cermin Retak Berdarah',
    sublabel: 'Tekan [E] untuk melihat tulisan di cermin',
  });

  // Wardrobe
  const wardrobe = new THREE.Mesh(
    new THREE.BoxGeometry(1.3, 2.2, 0.75),
    mats.darkWood,
  );
  wardrobe.position.set(8.8, 1.1, -5.35);
  root.add(wardrobe);
  addPropCollider('col_wardrobe', 8.8, -5.35, 1.35, 0.8);

  // --- G. NORTH BACK GALLERY: Pillars & Crates ---
  [-4.2, 4.2].forEach((px, idx) => {
    const pillar = new THREE.Mesh(
      new THREE.BoxGeometry(0.55, WALL_H, 0.55),
      mats.wallPlaster,
    );
    pillar.position.set(px, WALL_H / 2, -9.2);
    pillar.castShadow = shadowsEnabled;
    pillar.receiveShadow = true;
    root.add(pillar);
    addPropCollider(`col_pillar_${idx}`, px, -9.2, 0.6, 0.6);
  });

  const crate = new THREE.Mesh(
    new THREE.BoxGeometry(0.9, 0.85, 0.9),
    mats.darkWood,
  );
  crate.position.set(-1.9, 0.425, -10.8);
  crate.rotation.y = 0.22;
  root.add(crate);
  addPropCollider('col_crate', -1.9, -10.8, 0.95, 0.95);

  // =========================================================================
  // 5. COLLECTIBLE KEYS (3) & BATTERIES (4)
  // =========================================================================
  const createKeyMesh = (
    id: KeyId,
    label: string,
    x: number,
    y: number,
    z: number,
    mat: THREE.Material,
    lockedInPuzzle = false,
  ) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);

    const bow = new THREE.Mesh(new THREE.TorusGeometry(0.06, 0.015, 8, 16), mat);
    bow.rotation.x = Math.PI / 2;
    bow.position.z = -0.09;
    const shaft = new THREE.Mesh(
      new THREE.CylinderGeometry(0.012, 0.012, 0.18, 8),
      mat,
    );
    shaft.rotation.x = Math.PI / 2;
    const teeth = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.012, 0.05), mat);
    teeth.position.set(0.02, 0, 0.07);

    // Subtle faint highlight aura ring so player can spot key under flashlight
    const halo = new THREE.Mesh(
      new THREE.RingGeometry(0.11, 0.13, 18),
      new THREE.MeshBasicMaterial({
        color: 0xd6b060,
        transparent: true,
        opacity: 0.35,
        side: THREE.DoubleSide,
      }),
    );
    halo.rotation.x = -Math.PI / 2;
    halo.position.y = -0.01;
    g.add(bow, shaft, teeth, halo);
    root.add(g);

    if (!lockedInPuzzle) {
      registerInteractable(g, {
        id,
        type: 'key',
        keyId: id,
        label,
        sublabel: 'Tekan [E] untuk mengambil kunci',
      });
    }

    keys.set(id, { id, mesh: g, collected: false, lockedInPuzzle });
    return g;
  };

  createKeyMesh('brass_key', 'Kunci Kuningan', -9.1, 0.91, 7.1, mats.brassMetal, false);
  const ironKeyMesh = createKeyMesh(
    'iron_key',
    'Kunci Besi Tua',
    -7.8,
    1.01,
    -3.0,
    mats.boneMat,
    true,
  );
  ironKeyMesh.visible = false; // Revealed when Puzzle Lockbox opens!
  createKeyMesh(
    'skeleton_key',
    'Kunci Tengkorak',
    9.2,
    0.75,
    -0.75,
    mats.brassMetal,
    false,
  );

  const createBatteryMesh = (id: string, x: number, y: number, z: number) => {
    const g = new THREE.Group();
    g.position.set(x, y, z);
    const body = new THREE.Mesh(
      new THREE.CylinderGeometry(0.04, 0.04, 0.14, 12),
      new THREE.MeshStandardMaterial({
        color: 0x1c4a2e,
        roughness: 0.4,
        metalness: 0.5,
      }),
    );
    body.rotation.z = Math.PI / 2;
    const cap = new THREE.Mesh(
      new THREE.CylinderGeometry(0.038, 0.038, 0.035, 12),
      mats.brassMetal,
    );
    cap.rotation.z = Math.PI / 2;
    cap.position.x = 0.085;
    g.add(body, cap);
    root.add(g);

    registerInteractable(g, {
      id,
      type: 'battery',
      label: 'Baterai Senter (+45%)',
      sublabel: 'Tekan [E] untuk mengisi daya senter',
    });
    batteries.set(id, { id, mesh: g, collected: false });
  };

  createBatteryMesh('bat_1', -7.5, 0.49, 4.0); // Living Room coffee table
  createBatteryMesh('bat_2', 9.25, 0.94, 5.2); // Kitchen counter
  createBatteryMesh('bat_3', 3.5, 0.82, -5.35); // Bedroom vanity
  createBatteryMesh('bat_4', -1.9, 0.89, -10.8); // North Gallery crate

  // =========================================================================
  // 6. LIGHTING, FLICKERING BULBS, MOONLIT WINDOWS & DUST MOTES
  // =========================================================================
  const createFlickerBulb = (
    x: number,
    y: number,
    z: number,
    color: number,
    intensity: number,
    distance: number,
  ) => {
    const cord = new THREE.Mesh(
      new THREE.CylinderGeometry(0.015, 0.015, 0.45, 6),
      mats.rustedMetal,
    );
    cord.position.set(x, WALL_H - 0.22, z);
    root.add(cord);

    const bulbMat = new THREE.MeshStandardMaterial({
      color: 0xffeedd,
      emissive: color,
      emissiveIntensity: 1.4,
      roughness: 0.2,
    });
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.08, 10, 10), bulbMat);
    bulb.position.set(x, y, z);
    root.add(bulb);

    const light = new THREE.PointLight(color, intensity, distance, 1.8);
    light.position.set(x, y - 0.08, z);
    root.add(light);

    flickerLights.push({
      light,
      bulbMat,
      baseIntensity: intensity,
      timer: 0,
      nextFlicker: 1.5 + Math.random() * 4,
      isOff: false,
    });
  };

  // Foyer dim warm sconce, Hallway flickering bulb, North Gallery eerie bulb
  createFlickerBulb(0, 2.95, 11.8, 0xffaa66, 1.35, 10);
  createFlickerBulb(0, 2.95, 1.2, 0xd8d6c2, 1.1, 10);
  createFlickerBulb(0, 2.95, -9.0, 0x99aacc, 0.9, 10);

  // Subtle moonlight peeking through exterior yard
  const moonLight = new THREE.DirectionalLight(0x5a7599, 0.42);
  moonLight.position.set(-14, 18, 26);
  root.add(moonLight);

  // Cool/Warm Hemisphere fill so pitch-black areas still show silhouette depth
  const hemi = new THREE.HemisphereLight(0x1e283b, 0x0f0b09, 0.22);
  root.add(hemi);

  // Exterior Dead Gnarled Trees (visible outside Main Door & windows)
  const treePositions = [
    [-6, 22],
    [5, 24],
    [-12, 19],
    [11, 20],
    [-15, 4],
    [15, 4],
    [-6, -18],
    [6, -18],
  ];
  treePositions.forEach(([tx, tz]) => {
    const tree = new THREE.Group();
    tree.position.set(tx, 0, tz);
    const trunk = new THREE.Mesh(
      new THREE.CylinderGeometry(0.18, 0.34, 4.5, 7),
      mats.darkWood,
    );
    trunk.position.y = 2.25;
    const branch1 = new THREE.Mesh(
      new THREE.CylinderGeometry(0.06, 0.12, 2.2, 6),
      mats.darkWood,
    );
    branch1.position.set(0.6, 3.6, 0.1);
    branch1.rotation.z = -0.65;
    const branch2 = branch1.clone();
    branch2.position.set(-0.55, 3.9, -0.2);
    branch2.rotation.z = 0.72;
    tree.add(trunk, branch1, branch2);
    root.add(tree);
  });

  // Airborne Dust Motes (Points)
  const dustCount = 260;
  const dustPositions = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPositions[i * 3] = (Math.random() - 0.5) * 19;
    dustPositions[i * 3 + 1] = 0.25 + Math.random() * 2.9;
    dustPositions[i * 3 + 2] = -11.5 + Math.random() * 26.5;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute('position', new THREE.BufferAttribute(dustPositions, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xcfc8b4,
    size: 0.055,
    map: mats.dustTex,
    transparent: true,
    opacity: 0.38,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });
  const dustPoints = new THREE.Points(dustGeo, dustMat);
  root.add(dustPoints);

  // =========================================================================
  // 7. MONSTER WAYPOINT GRAPH (Connected room centers & doorways)
  // =========================================================================
  const waypoints = new Map<string, WaypointNode>();
  const addWP = (id: string, x: number, z: number, neighbors: string[]) => {
    waypoints.set(id, { id, pos: new THREE.Vector3(x, 0, z), neighbors });
  };

  addWP('foyer', 0, 11.2, ['hall_s']);
  addWP('hall_s', 0, 5.2, ['foyer', 'hall_m', 'living_door', 'dining_door']);
  addWP('hall_m', 0, 0.5, ['hall_s', 'hall_n']);
  addWP('hall_n', 0, -4.2, ['hall_m', 'north_c', 'study_hall_door', 'bed_hall_door']);

  addWP('living_door', -2.6, 4.0, ['hall_s', 'living_c']);
  addWP('living_c', -4.0, 1.6, ['living_door', 'living_study_door']);
  addWP('living_study_door', -6.0, 0.0, ['living_c', 'study_c']);

  addWP('study_hall_door', -2.6, -3.5, ['hall_n', 'study_c']);
  addWP('study_c', -6.0, -3.2, ['living_study_door', 'study_hall_door', 'north_w']);

  addWP('dining_door', 2.6, 4.0, ['hall_s', 'dining_c']);
  addWP('dining_c', 3.8, 1.6, ['dining_door', 'dining_bed_door']);
  addWP('dining_bed_door', 6.0, 0.0, ['dining_c', 'bed_c']);

  addWP('bed_hall_door', 2.6, -3.5, ['hall_n', 'bed_c']);
  addWP('bed_c', 6.0, -3.2, ['dining_bed_door', 'bed_hall_door', 'north_e']);

  addWP('north_w', -6.0, -8.5, ['study_c', 'north_c']);
  addWP('north_c', 0, -8.8, ['hall_n', 'north_w', 'north_e']);
  addWP('north_e', 6.0, -8.5, ['bed_c', 'north_c']);

  return {
    root,
    colliders,
    raycastTargets,
    doors,
    keys,
    batteries,
    flickerLights,
    puzzleLidPivot,
    exitDoorPivot,
    exitDoorCollider,
    exitPadlocks,
    dustPoints,
    waypoints,
  };
}
