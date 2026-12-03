import * as THREE from 'three';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { HorrorAudioEngine } from './audio';
import { buildAbandonedHouse, HouseWorld } from './houseLayout';
import { HorrorMonster } from './monster';
import { createHouseMaterials, HouseMaterialLibrary } from './textures';
import {
  BoxCollider,
  ClueRecord,
  GameScreen,
  GameSettings,
  HudSnapshot,
  INITIAL_CLUES,
  INITIAL_KEYS,
  InteractableMeta,
  InventoryKey,
  KeyId,
  PlayerStance,
  SavedGameState,
} from './types';

export interface EngineCallbacks {
  onHudUpdate: (hud: HudSnapshot) => void;
  onScreenChange: (screen: GameScreen) => void;
  onOpenPuzzle: () => void;
  onContextLost: (lost: boolean) => void;
}

const PLAYER_RADIUS = 0.34;
const STAND_EYE_Y = 1.66;
const CROUCH_EYE_Y = 0.96;

// Pre-allocated math helpers (zero GC inside render loop)
const _forward = new THREE.Vector3();
const _right = new THREE.Vector3();
const _move = new THREE.Vector3();
const _spotTarget = new THREE.Vector3();
const _euler = new THREE.Euler(0, 0, 0, 'YXZ');

function detectSoftwareWebGL(): boolean {
  try {
    const c = document.createElement('canvas');
    const gl = c.getContext('webgl2') || c.getContext('webgl');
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

export class HorrorGameEngine {
  private container: HTMLElement;
  private callbacks: EngineCallbacks;
  public audio: HorrorAudioEngine;

  private isSoftwareGl: boolean;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private mats: HouseMaterialLibrary;
  private house: HouseWorld;
  private monster: HorrorMonster;
  private wallMeshesForLos: THREE.Object3D[] = [];

  // Player Flashlight
  private flashlight: THREE.SpotLight;
  private flashlightGlow: THREE.PointLight;
  private flashlightOn = true;
  private battery = 100;
  private stamina = 100;

  // Player State
  private playerPos = new THREE.Vector3(0, STAND_EYE_Y, 13.8);
  private yaw = 0;
  private pitch = 0;
  private currentEyeY = STAND_EYE_Y;
  private bobPhase = 0;
  private prevBobSign = 1;
  private stance: PlayerStance = 'standing';

  // Game Progression State
  private screen: GameScreen = 'menu';
  private settings: GameSettings;
  private keysState: InventoryKey[] = structuredClone(INITIAL_KEYS);
  private cluesState: ClueRecord[] = structuredClone(INITIAL_CLUES);
  private collectedBatteries = new Set<string>();
  private puzzleSolved = false;
  private exitUnlocked = false;
  private exitAnimTimer = 0;
  private jumpscareTimer = 0;
  private elapsedSeconds = 0;
  private toastText: string | null = null;
  private toastTimer = 0;
  private currentInteractable: InteractableMeta | null = null;
  private mysteryCreakTimer = 8;

  // Input State
  private keysDown = new Set<string>();
  private pointerLocked = false;
  private isMouseDragging = false;
  private lastMouseX = 0;
  private lastMouseY = 0;

  // Loop & Raycaster
  private raycaster = new THREE.Raycaster();
  private centerNDC = new THREE.Vector2(0, 0);
  private clock = new THREE.Clock();
  private frameId = 0;
  private disposed = false;
  private lastHudPush = 0;

  constructor(
    container: HTMLElement,
    settings: GameSettings,
    callbacks: EngineCallbacks,
  ) {
    this.container = container;
    this.settings = { ...settings };
    this.callbacks = callbacks;
    this.audio = new HorrorAudioEngine();
    this.audio.setVolume(settings.masterVolume);

    this.isSoftwareGl = detectSoftwareWebGL();
    this.renderer = new THREE.WebGLRenderer({
      antialias: !this.isSoftwareGl,
      powerPreference: 'high-performance',
    });
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.setPixelRatio(
      this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio, 2),
    );
    const shadowsActive = settings.shadowsEnabled && !this.isSoftwareGl;
    this.renderer.shadowMap.enabled = shadowsActive;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);

    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    container.appendChild(this.renderer.domElement);

    // Scene & Fog
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0x050608);
    this.scene.fog = new THREE.FogExp2(0x050608, 0.088);

    // Studio Environment Map (per Three.js skill for PBR metals/glass)
    const pmrem = new THREE.PMREMGenerator(this.renderer);
    this.scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    this.scene.environmentIntensity = 0.25;
    pmrem.dispose();

    // Camera
    const aspect =
      (container.clientWidth || window.innerWidth) /
      Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(72, aspect, 0.08, 70);
    this.camera.position.copy(this.playerPos);

    // Materials & House World
    const maxAniso = this.renderer.capabilities.getMaxAnisotropy();
    this.mats = createHouseMaterials(maxAniso);
    this.house = buildAbandonedHouse(this.mats, shadowsActive);
    this.scene.add(this.house.root);

    // Collect opaque wall meshes for Monster line-of-sight checks
    this.house.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        if (
          mesh.material === this.mats.wallPlaster ||
          mesh.material === this.mats.wallHallway
        ) {
          this.wallMeshesForLos.push(mesh);
        }
      }
    });

    // Monster
    this.monster = new HorrorMonster(shadowsActive);
    this.scene.add(this.monster.group);

    // Player Flashlight (SpotLight + subtle close bounce glow)
    this.flashlight = new THREE.SpotLight(
      0xfff2dc,
      7.5,
      23,
      Math.PI / 5.5,
      0.58,
      1.35,
    );
    this.flashlight.castShadow = shadowsActive;
    this.flashlight.shadow.mapSize.width = 1024;
    this.flashlight.shadow.mapSize.height = 1024;
    this.flashlight.shadow.camera.near = 0.2;
    this.flashlight.shadow.camera.far = 23;
    this.flashlight.shadow.bias = -0.0005;
    this.scene.add(this.flashlight);
    this.scene.add(this.flashlight.target);

    this.flashlightGlow = new THREE.PointLight(0xffe8c2, 0.45, 3.6, 1.8);
    this.scene.add(this.flashlightGlow);

    if (!this.isSoftwareGl) {
      this.renderer.compile(this.scene, this.camera);
    }

    this.bindEvents();
    this.pushHud(true);
    this.startLoop();
  }

  private bindEvents(): void {
    window.addEventListener('resize', this.onResize);
    window.addEventListener('keydown', this.onKeyDown);
    window.addEventListener('keyup', this.onKeyUp);
    document.addEventListener('pointerlockchange', this.onPointerLockChange);
    document.addEventListener('pointerlockerror', this.onPointerLockError);

    const canvas = this.renderer.domElement;
    canvas.addEventListener('mousedown', this.onCanvasMouseDown);
    window.addEventListener('mouseup', this.onMouseUp);
    window.addEventListener('mousemove', this.onMouseMove);
    canvas.addEventListener('webglcontextlost', this.onContextLost);
    canvas.addEventListener('webglcontextrestored', this.onContextRestored);
  }

  private onContextLost = (e: Event) => {
    e.preventDefault();
    this.callbacks.onContextLost(true);
  };

  private onContextRestored = () => {
    this.callbacks.onContextLost(false);
  };

  private onResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private onPointerLockChange = () => {
    const locked = document.pointerLockElement === this.renderer.domElement;
    this.pointerLocked = locked;
    this.pushHud(true);
  };

  private onPointerLockError = () => {
    this.pointerLocked = false;
    this.pushHud(true);
  };

  public requestLock(): void {
    try {
      const el = this.renderer.domElement;
      if (document.pointerLockElement !== el && el.requestPointerLock) {
        const res = el.requestPointerLock() as unknown as Promise<void> | undefined;
        if (res && typeof res.catch === 'function') {
          res.catch(() => {
            // Iframe fallback: drag look remains active
          });
        }
      }
    } catch {
      // Ignore restricted iframe error
    }
  }

  public releaseLock(): void {
    try {
      if (document.pointerLockElement) {
        document.exitPointerLock();
      }
    } catch {
      // ignore
    }
  }

  private onCanvasMouseDown = (e: MouseEvent) => {
    if (this.screen !== 'playing') return;
    this.audio.init();
    this.audio.startAmbient();

    if (!this.pointerLocked) {
      this.requestLock();
      this.isMouseDragging = true;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
    } else if (e.button === 0) {
      this.tryInteract();
    }
  };

  private onMouseUp = () => {
    this.isMouseDragging = false;
  };

  private onMouseMove = (e: MouseEvent) => {
    if (this.screen !== 'playing') return;
    const sens = 0.0021 * this.settings.mouseSensitivity;

    if (this.pointerLocked) {
      this.yaw -= e.movementX * sens;
      this.pitch -= e.movementY * sens;
    } else if (this.isMouseDragging) {
      const dx = e.clientX - this.lastMouseX;
      const dy = e.clientY - this.lastMouseY;
      this.lastMouseX = e.clientX;
      this.lastMouseY = e.clientY;
      this.yaw -= dx * sens * 1.25;
      this.pitch -= dy * sens * 1.25;
    } else {
      return;
    }

    const maxPitch = Math.PI * 0.45;
    this.pitch = THREE.MathUtils.clamp(this.pitch, -maxPitch, maxPitch);
  };

  private onKeyDown = (e: KeyboardEvent) => {
    if (this.screen === 'playing') {
      if (
        ['ControlLeft', 'ControlRight', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(
          e.code,
        )
      ) {
        e.preventDefault();
      }
      this.keysDown.add(e.code);

      if (e.code === 'KeyF' && !e.repeat) {
        this.flashlightOn = !this.flashlightOn;
        this.audio.playFlashlightClick();
        this.pushHud(true);
      } else if (e.code === 'KeyE' && !e.repeat) {
        this.tryInteract();
      } else if ((e.code === 'KeyP' || e.code === 'Escape') && !e.repeat) {
        this.pauseGame();
      }
    } else if (this.screen === 'paused' && (e.code === 'Escape' || e.code === 'KeyP') && !e.repeat) {
      this.resumeGame();
    }
  };

  private onKeyUp = (e: KeyboardEvent) => {
    this.keysDown.delete(e.code);
  };

  public updateSettings(next: GameSettings): void {
    this.settings = { ...next };
    this.audio.setVolume(next.masterVolume);
    const shadowsActive = next.shadowsEnabled && !this.isSoftwareGl;
    this.renderer.shadowMap.enabled = shadowsActive;
    this.flashlight.castShadow = shadowsActive;
  }

  public setScreen(screen: GameScreen): void {
    this.screen = screen;
    this.keysDown.clear();
    this.isMouseDragging = false;
    if (screen === 'playing') {
      this.audio.init();
      this.audio.startAmbient();
      this.audio.setAmbientLevel(0.28);
      this.requestLock();
    } else {
      this.releaseLock();
      this.audio.setAmbientLevel(screen === 'menu' ? 0.14 : 0.08);
    }
    this.callbacks.onScreenChange(screen);
    this.pushHud(true);
  }

  public startNewGame(): void {
    this.playerPos.set(0, STAND_EYE_Y, 13.8);
    this.yaw = 0;
    this.pitch = 0;
    this.currentEyeY = STAND_EYE_Y;
    this.battery = 100;
    this.stamina = 100;
    this.flashlightOn = true;
    this.elapsedSeconds = 0;
    this.puzzleSolved = false;
    this.exitUnlocked = false;
    this.exitAnimTimer = 0;
    this.jumpscareTimer = 0;
    this.toastText = 'Temukan 3 kunci untuk membuka pintu utama rumah.';
    this.toastTimer = 5.0;

    this.keysState = structuredClone(INITIAL_KEYS);
    this.cluesState = structuredClone(INITIAL_CLUES);
    this.collectedBatteries.clear();

    // Reset keys visuals
    this.house.keys.forEach((kv) => {
      kv.collected = false;
      if (kv.id === 'iron_key') {
        kv.lockedInPuzzle = true;
        kv.mesh.visible = false;
      } else {
        kv.mesh.visible = true;
      }
    });

    // Reset batteries visuals
    this.house.batteries.forEach((bv) => {
      bv.collected = false;
      bv.mesh.visible = true;
    });

    // Reset doors
    this.house.doors.forEach((d) => {
      d.isOpen = false;
      d.currentAngle = d.closedAngle;
      d.targetAngle = d.closedAngle;
      d.pivot.rotation.y = d.closedAngle;
      d.collider.enabled = true;
    });

    // Reset puzzle box & exit door
    this.house.puzzleLidPivot.rotation.z = 0;
    this.house.exitDoorPivot.rotation.y = 0;
    this.house.exitDoorCollider.enabled = true;
    this.house.exitPadlocks.visible = true;

    this.monster.reset([0, 0, -10.5], 'dormant');
    this.setScreen('playing');
  }

  public pauseGame(): void {
    if (this.screen === 'playing') {
      this.setScreen('paused');
    }
  }

  public resumeGame(): void {
    if (this.screen === 'paused' || this.screen === 'menu' || this.screen === 'puzzle') {
      this.setScreen('playing');
    }
  }

  public solvePuzzle(): void {
    if (this.puzzleSolved) return;
    this.puzzleSolved = true;
    this.audio.playPuzzleUnlock();
    const iron = this.house.keys.get('iron_key');
    if (iron) {
      iron.lockedInPuzzle = false;
      iron.mesh.visible = true;
      const meta: InteractableMeta = {
        id: 'iron_key',
        type: 'key',
        keyId: 'iron_key',
        label: 'Kunci Besi Tua',
        sublabel: 'Tekan [E] untuk mengambil kunci',
      };
      iron.mesh.userData.interactable = meta;
      iron.mesh.traverse((c) => {
        c.userData.interactable = meta;
      });
      this.house.raycastTargets.push(iron.mesh);
    }
    this.showToast('Peti terbuka! Ambil Kunci Besi Tua di dalamnya.');
    this.setScreen('playing');
  }

  public getSaveState(): SavedGameState {
    const openDoors: string[] = [];
    this.house.doors.forEach((d, id) => {
      if (d.isOpen) openDoors.push(id);
    });
    return {
      playerPos: [this.playerPos.x, this.currentEyeY, this.playerPos.z],
      playerYaw: this.yaw,
      playerPitch: this.pitch,
      battery: this.battery,
      flashlightOn: this.flashlightOn,
      collectedKeys: this.keysState.filter((k) => k.collected).map((k) => k.id),
      collectedBatteries: Array.from(this.collectedBatteries),
      foundClues: this.cluesState.filter((c) => c.found).map((c) => c.id),
      puzzleSolved: this.puzzleSolved,
      openDoors,
      elapsedSeconds: this.elapsedSeconds,
      monsterPos: [
        this.monster.group.position.x,
        this.monster.group.position.y,
        this.monster.group.position.z,
      ],
      monsterState: this.monster.state,
    };
  }

  public restoreSaveState(save: SavedGameState): void {
    this.startNewGame();
    this.playerPos.set(save.playerPos[0], save.playerPos[1], save.playerPos[2]);
    this.yaw = save.playerYaw;
    this.pitch = save.playerPitch;
    this.currentEyeY = save.playerPos[1];
    this.battery = save.battery;
    this.flashlightOn = save.flashlightOn;
    this.elapsedSeconds = save.elapsedSeconds;

    if (save.puzzleSolved) {
      this.puzzleSolved = true;
      this.house.puzzleLidPivot.rotation.z = Math.PI * 0.62;
      const iron = this.house.keys.get('iron_key');
      if (iron && !save.collectedKeys.includes('iron_key')) {
        iron.lockedInPuzzle = false;
        iron.mesh.visible = true;
        const meta: InteractableMeta = {
          id: 'iron_key',
          type: 'key',
          keyId: 'iron_key',
          label: 'Kunci Besi Tua',
          sublabel: 'Tekan [E] untuk mengambil kunci',
        };
        iron.mesh.userData.interactable = meta;
        iron.mesh.traverse((c) => {
          c.userData.interactable = meta;
        });
        this.house.raycastTargets.push(iron.mesh);
      }
    }

    save.collectedKeys.forEach((kid) => {
      const kEntry = this.keysState.find((k) => k.id === kid);
      if (kEntry) kEntry.collected = true;
      const kv = this.house.keys.get(kid);
      if (kv) {
        kv.collected = true;
        kv.mesh.visible = false;
      }
    });

    save.collectedBatteries.forEach((bid) => {
      this.collectedBatteries.add(bid);
      const bv = this.house.batteries.get(bid);
      if (bv) {
        bv.collected = true;
        bv.mesh.visible = false;
      }
    });

    save.foundClues.forEach((cid) => {
      const cEntry = this.cluesState.find((c) => c.id === cid);
      if (cEntry) cEntry.found = true;
    });

    save.openDoors.forEach((did) => {
      const d = this.house.doors.get(did);
      if (d) {
        d.isOpen = true;
        d.currentAngle = d.openAngle;
        d.targetAngle = d.openAngle;
        d.pivot.rotation.y = d.openAngle;
        d.collider.enabled = false;
      }
    });

    this.monster.reset(save.monsterPos, save.monsterState);
    this.toastText = 'Permainan dilanjutkan.';
    this.toastTimer = 3.0;
    this.pushHud(true);
  }

  private showToast(msg: string, duration = 4.2): void {
    this.toastText = msg;
    this.toastTimer = duration;
    this.pushHud(true);
  }

  private tryInteract(): void {
    if (!this.currentInteractable || this.exitUnlocked || this.jumpscareTimer > 0)
      return;

    const item = this.currentInteractable;

    if (item.type === 'key' && item.keyId) {
      const kv = this.house.keys.get(item.keyId);
      if (kv && !kv.collected && !kv.lockedInPuzzle) {
        kv.collected = true;
        kv.mesh.visible = false;
        const entry = this.keysState.find((k) => k.id === item.keyId);
        if (entry) entry.collected = true;
        this.audio.playItemPickup('key');
        const count = this.keysState.filter((k) => k.collected).length;
        this.showToast(
          `${item.label} ditemukan! (${count}/3 Kunci)`,
        );
      }
    } else if (item.type === 'battery') {
      const bv = this.house.batteries.get(item.id);
      if (bv && !bv.collected) {
        bv.collected = true;
        bv.mesh.visible = false;
        this.collectedBatteries.add(item.id);
        this.battery = Math.min(100, this.battery + 45);
        this.audio.playItemPickup('battery');
        this.showToast(`Baterai senter terisi (+45%). Daya: ${Math.round(this.battery)}%`);
      }
    } else if (item.type === 'door') {
      const door = this.house.doors.get(item.id);
      if (door) {
        door.isOpen = !door.isOpen;
        door.targetAngle = door.isOpen ? door.openAngle : door.closedAngle;
        door.collider.enabled = !door.isOpen;
        this.audio.playDoorCreak();
      }
    } else if (item.type === 'puzzle_box') {
      if (this.puzzleSolved) {
        this.showToast('Peti teka-teki sudah terbuka.');
      } else {
        this.audio.playPuzzleClick();
        this.setScreen('puzzle');
        this.callbacks.onOpenPuzzle();
      }
    } else if (item.type === 'clue') {
      this.audio.playItemPickup('clue');
      if (item.id === 'note_foyer') {
        this.showToast(
          'Catatan: "3 kunci untuk pintu utama. Kode peti studi ada di Jam, Cermin, Lilin, dan Goresan dinding."',
          6.5,
        );
      } else if (item.clueId) {
        const cEntry = this.cluesState.find((c) => c.id === item.clueId);
        if (cEntry) {
          cEntry.found = true;
          this.showToast(`Petunjuk Dicatat: ${cEntry.description}`, 5.5);
        }
      }
    } else if (item.type === 'exit_door') {
      const count = this.keysState.filter((k) => k.collected).length;
      if (count < 3) {
        this.audio.playDoorLocked();
        this.showToast(`Pintu Utama masih tergembok! Kumpulkan ${3 - count} kunci lagi.`);
      } else {
        // Victory!
        this.exitUnlocked = true;
        this.exitAnimTimer = 0.001;
        this.house.exitPadlocks.visible = false;
        this.house.exitDoorCollider.enabled = false;
        this.audio.playDoorCreak();
        this.audio.playEscape();
        this.showToast('Semua kunci cocok! Pintu utama terbuka!', 3.0);
      }
    }

    this.pushHud(true);
  }

  private resolveCollisions(pos: THREE.Vector3): void {
    const colliders: BoxCollider[] = this.house.colliders;
    for (let iter = 0; iter < 2; iter++) {
      for (let i = 0; i < colliders.length; i++) {
        const c = colliders[i];
        if (!c.enabled) continue;

        const closestX = Math.max(c.minX, Math.min(pos.x, c.maxX));
        const closestZ = Math.max(c.minZ, Math.min(pos.z, c.maxZ));
        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < PLAYER_RADIUS * PLAYER_RADIUS) {
          const dist = Math.sqrt(distSq);
          if (dist > 0.0001) {
            const overlap = PLAYER_RADIUS - dist;
            pos.x += (dx / dist) * overlap;
            pos.z += (dz / dist) * overlap;
          } else {
            // Inside box center fallback: push out along nearest edge
            const left = Math.abs(pos.x - c.minX);
            const right = Math.abs(c.maxX - pos.x);
            const top = Math.abs(pos.z - c.minZ);
            const bottom = Math.abs(c.maxZ - pos.z);
            const minEdge = Math.min(left, right, top, bottom);
            if (minEdge === left) pos.x = c.minX - PLAYER_RADIUS;
            else if (minEdge === right) pos.x = c.maxX + PLAYER_RADIUS;
            else if (minEdge === top) pos.z = c.minZ - PLAYER_RADIUS;
            else pos.z = c.maxZ + PLAYER_RADIUS;
          }
        }
      }
    }
  }

  private startLoop(): void {
    const afterDraw = (cb: () => void) => {
      const gl = this.renderer.getContext() as WebGL2RenderingContext;
      if (gl && typeof gl.fenceSync === 'function') {
        const sync = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0);
        gl.flush();
        const poll = () => {
          if (this.disposed) return;
          const state = sync && gl.getSyncParameter(sync, gl.SYNC_STATUS);
          if (state === gl.UNSIGNALED) {
            this.frameId = window.setTimeout(poll, 5);
          } else {
            if (sync) gl.deleteSync(sync);
            this.frameId = window.setTimeout(cb, 80);
          }
        };
        this.frameId = window.setTimeout(poll, 5);
      } else {
        this.frameId = window.setTimeout(cb, 80);
      }
    };

    const tick = () => {
      if (this.disposed) return;
      const rawDt = this.clock.getDelta();
      const dt = Math.min(rawDt, 0.08);
      const elapsed = this.clock.elapsedTime;

      this.updateScene(dt, elapsed);
      this.renderer.render(this.scene, this.camera);

      if (this.isSoftwareGl) {
        afterDraw(tick);
      } else {
        this.frameId = requestAnimationFrame(tick);
      }
    };

    if (this.isSoftwareGl) {
      this.frameId = window.setTimeout(tick, 16);
    } else {
      this.frameId = requestAnimationFrame(tick);
    }
  }

  private updateScene(dt: number, totalTime: number): void {
    // Animate flickering bulbs & airborne dust in all states
    this.house.flickerLights.forEach((fl) => {
      fl.timer += dt;
      if (fl.timer >= fl.nextFlicker) {
        fl.timer = 0;
        if (!fl.isOff && Math.random() < 0.38) {
          fl.isOff = true;
          fl.nextFlicker = 0.05 + Math.random() * 0.14;
          fl.light.intensity = fl.baseIntensity * 0.08;
          fl.bulbMat.emissiveIntensity = 0.15;
          if (this.screen === 'playing' && Math.random() < 0.45) {
            this.audio.playFlickerBuzz();
          }
        } else {
          fl.isOff = false;
          fl.nextFlicker =
            Math.random() < 0.25
              ? 0.08 + Math.random() * 0.2
              : 1.4 + Math.random() * 4.5;
          fl.light.intensity = fl.baseIntensity;
          fl.bulbMat.emissiveIntensity = 1.4;
        }
      }
    });

    // Subtle dust float
    this.house.dustPoints.rotation.y = totalTime * 0.015;
    this.house.dustPoints.position.y = Math.sin(totalTime * 0.4) * 0.08;

    // Animate door swings & puzzle box lid
    this.house.doors.forEach((door) => {
      door.currentAngle = THREE.MathUtils.damp(
        door.currentAngle,
        door.targetAngle,
        7.5,
        dt,
      );
      door.pivot.rotation.y = door.currentAngle;
    });
    if (this.puzzleSolved) {
      this.house.puzzleLidPivot.rotation.z = THREE.MathUtils.damp(
        this.house.puzzleLidPivot.rotation.z,
        Math.PI * 0.62,
        7,
        dt,
      );
    }

    // Menu Camera Atmospheric Drift
    if (this.screen === 'menu') {
      this.camera.position.set(
        Math.sin(totalTime * 0.22) * 0.9,
        1.7 + Math.sin(totalTime * 0.35) * 0.08,
        12.4 + Math.cos(totalTime * 0.18) * 1.1,
      );
      this.camera.lookAt(Math.sin(totalTime * 0.15) * 0.4, 1.55, 0);
      this.flashlight.position.copy(this.camera.position);
      this.flashlight.target.position.set(0, 1.4, 2);
      this.flashlight.intensity = 5.5;
      this.flashlightGlow.intensity = 0.3;
      return;
    }

    if (this.screen !== 'playing') {
      return;
    }

    // Jumpscare sequence when monster catches player
    if (this.jumpscareTimer > 0) {
      this.jumpscareTimer += dt;
      this.camera.lookAt(
        this.monster.headWorldTarget.x + (Math.random() - 0.5) * 0.09,
        this.monster.headWorldTarget.y + (Math.random() - 0.5) * 0.09,
        this.monster.headWorldTarget.z,
      );
      this.flashlight.position.copy(this.camera.position);
      this.flashlight.target.position.copy(this.monster.headWorldTarget);
      this.flashlight.intensity = 10;
      if (this.jumpscareTimer > 0.72) {
        this.jumpscareTimer = 0;
        this.setScreen('gameover');
      }
      return;
    }

    // Escape sequence when Main Exit Door opens
    if (this.exitUnlocked) {
      this.exitAnimTimer += dt;
      this.house.exitDoorPivot.rotation.y = THREE.MathUtils.damp(
        this.house.exitDoorPivot.rotation.y,
        -Math.PI * 0.55,
        4.5,
        dt,
      );
      this.playerPos.z += dt * 2.2;
      this.playerPos.x = THREE.MathUtils.damp(this.playerPos.x, 0, 4, dt);
      this.camera.position.set(this.playerPos.x, STAND_EYE_Y, this.playerPos.z);
      this.camera.lookAt(0, 1.5, 24);
      this.flashlight.position.copy(this.camera.position);
      this.flashlight.target.position.set(0, 1.5, 24);
      if (this.exitAnimTimer > 1.75) {
        this.exitUnlocked = false;
        this.setScreen('escaped');
      }
      return;
    }

    this.elapsedSeconds += dt;

    // Mysterious distant house creak timer
    this.mysteryCreakTimer -= dt;
    if (this.mysteryCreakTimer <= 0) {
      this.mysteryCreakTimer = 11 + Math.random() * 14;
      this.audio.playMysteryCreak();
    }

    // Toast timer
    if (this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toastText = null;
      }
    }

    // 1. Player Movement & Stance
    const crouching =
      this.keysDown.has('ControlLeft') ||
      this.keysDown.has('ControlRight') ||
      this.keysDown.has('KeyC');
    const wantsSprint =
      (this.keysDown.has('ShiftLeft') || this.keysDown.has('ShiftRight')) &&
      !crouching;

    let moveX = 0;
    let moveZ = 0;
    if (this.keysDown.has('KeyW') || this.keysDown.has('ArrowUp')) moveZ += 1;
    if (this.keysDown.has('KeyS') || this.keysDown.has('ArrowDown')) moveZ -= 1;
    if (this.keysDown.has('KeyA') || this.keysDown.has('ArrowLeft')) moveX -= 1;
    if (this.keysDown.has('KeyD') || this.keysDown.has('ArrowRight')) moveX += 1;

    const isMoving = moveX !== 0 || moveZ !== 0;

    if (wantsSprint && isMoving && this.stamina > 2) {
      this.stance = 'sprinting';
      this.stamina = Math.max(0, this.stamina - dt * 22);
    } else {
      this.stance = crouching ? 'crouching' : 'standing';
      this.stamina = Math.min(100, this.stamina + dt * (isMoving ? 10 : 18));
    }

    const speed =
      this.stance === 'crouching'
        ? 1.95
        : this.stance === 'sprinting'
          ? 5.35
          : 3.25;

    if (isMoving) {
      _forward.set(-Math.sin(this.yaw), 0, -Math.cos(this.yaw));
      _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
      _move
        .set(0, 0, 0)
        .addScaledVector(_forward, moveZ)
        .addScaledVector(_right, moveX)
        .normalize()
        .multiplyScalar(speed * dt);

      this.playerPos.x += _move.x;
      this.playerPos.z += _move.z;
      this.resolveCollisions(this.playerPos);
    }

    // 2. Smooth Crouch Eye Height + Camera Head-Bob + Footsteps
    const targetEyeY = crouching ? CROUCH_EYE_Y : STAND_EYE_Y;
    this.currentEyeY = THREE.MathUtils.damp(this.currentEyeY, targetEyeY, 10, dt);

    let bobOffsetY = 0;
    let bobOffsetX = 0;
    if (isMoving) {
      const bobFreq =
        this.stance === 'sprinting' ? 13.5 : crouching ? 6.2 : 8.8;
      const bobAmp =
        this.stance === 'sprinting' ? 0.065 : crouching ? 0.025 : 0.042;
      this.bobPhase += dt * bobFreq;
      const s = Math.sin(this.bobPhase);
      bobOffsetY = Math.abs(s) * bobAmp - bobAmp * 0.5;
      bobOffsetX = Math.cos(this.bobPhase * 0.5) * bobAmp * 0.45;

      // Trigger footstep audio at step trough
      const stepSign = Math.sign(s);
      if (stepSign !== this.prevBobSign && Math.abs(s) > 0.25) {
        this.prevBobSign = stepSign;
        if (stepSign < 0) {
          this.audio.playFootstep(this.stance);
        }
      }
    } else {
      // Subtle breathing idle sway
      bobOffsetY = Math.sin(totalTime * 1.6) * 0.008;
    }

    // Apply Camera Transform
    _euler.set(this.pitch, this.yaw, 0, 'YXZ');
    this.camera.quaternion.setFromEuler(_euler);
    _right.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw));
    this.camera.position.set(
      this.playerPos.x + _right.x * bobOffsetX,
      this.currentEyeY + bobOffsetY,
      this.playerPos.z + _right.z * bobOffsetX,
    );

    // 3. Flashlight Battery & Beam
    if (this.flashlightOn) {
      if (this.battery > 0) {
        this.battery = Math.max(0, this.battery - dt * 0.65); // ~150s full battery
      }
      let intensity = 7.6;
      if (this.battery <= 0) {
        // Emergency dim glow so screen is never completely unplayable
        intensity = 1.45;
      } else if (this.battery < 16) {
        // Low battery sputter flicker
        const sputter = Math.sin(totalTime * 29) * Math.cos(totalTime * 13);
        intensity = sputter > 0.45 ? 1.8 : 6.2;
      }
      this.flashlight.intensity = intensity;
      this.flashlightGlow.intensity = this.battery > 0 ? 0.45 : 0.14;
    } else {
      this.flashlight.intensity = 0;
      this.flashlightGlow.intensity = 0.05; // Very faint ambient close eye adaptation
    }

    // Offset flashlight slightly to player's right hand & aim forward
    this.camera.getWorldDirection(_forward);
    this.flashlight.position
      .copy(this.camera.position)
      .addScaledVector(_right, 0.14)
      .addScaledVector(_forward, 0.12);
    this.flashlight.position.y -= 0.12;
    _spotTarget.copy(this.camera.position).addScaledVector(_forward, 10);
    this.flashlight.target.position.copy(_spotTarget);
    this.flashlightGlow.position.copy(this.camera.position);

    // 4. Interaction Raycast
    this.raycaster.setFromCamera(this.centerNDC, this.camera);
    this.raycaster.near = 0.1;
    this.raycaster.far = 2.85;
    const hits = this.raycaster.intersectObjects(this.house.raycastTargets, true);
    let foundMeta: InteractableMeta | null = null;
    for (let i = 0; i < hits.length; i++) {
      const obj = hits[i].object;
      if (!obj.visible) continue;
      // Check ancestor visibility (e.g. collected key/battery group)
      let visibleChain = true;
      let p: THREE.Object3D | null = obj;
      while (p) {
        if (!p.visible) {
          visibleChain = false;
          break;
        }
        p = p.parent;
      }
      if (!visibleChain) continue;
      const meta = obj.userData.interactable as InteractableMeta | undefined;
      if (meta) {
        if (meta.type === 'puzzle_box' && this.puzzleSolved) continue;
        foundMeta = meta;
        break;
      }
    }
    this.currentInteractable = foundMeta;

    // 5. Monster AI Update
    const keysCollected = this.keysState.filter((k) => k.collected).length;
    const monsterRes = this.monster.update(
      dt,
      this.elapsedSeconds,
      this.camera.position,
      this.stance,
      this.flashlightOn,
      keysCollected,
      this.house.waypoints,
      this.wallMeshesForLos,
      this.house.doors,
      this.audio,
    );

    this.audio.tickHeartbeat(monsterRes.dangerLevel, performance.now());

    if (monsterRes.caught) {
      this.jumpscareTimer = 0.001;
      this.audio.playJumpscare();
      this.releaseLock();
    }

    // Push HUD at ~12Hz or immediately when prompt changes
    const now = performance.now();
    if (now - this.lastHudPush > 80) {
      this.lastHudPush = now;
      this.pushHud(false, monsterRes.dangerLevel);
    }
  }

  private pushHud(force: boolean, dangerLevel = 0): void {
    if (!force && this.disposed) return;

    let promptText: string | null = null;
    let promptSubtext: string | null = null;
    if (this.currentInteractable && this.screen === 'playing') {
      promptText = this.currentInteractable.label;
      if (this.currentInteractable.type === 'exit_door') {
        const count = this.keysState.filter((k) => k.collected).length;
        promptSubtext =
          count < 3
            ? `Tekan [E] — Terkunci (${count}/3 Kunci)`
            : 'Tekan [E] untuk Membuka Pintu Utama & Kabur!';
      } else {
        promptSubtext = this.currentInteractable.sublabel ?? 'Tekan [E]';
      }
    }

    this.callbacks.onHudUpdate({
      battery: this.battery,
      stamina: this.stamina,
      flashlightOn: this.flashlightOn,
      stance: this.stance,
      keys: this.keysState.map((k) => ({ ...k })),
      clues: this.cluesState.map((c) => ({ ...c })),
      puzzleSolved: this.puzzleSolved,
      batteriesCollected: this.collectedBatteries.size,
      elapsedSeconds: this.elapsedSeconds,
      promptText,
      promptSubtext,
      toastText: this.toastText,
      dangerLevel,
      monsterState: this.monster.state,
      pointerLocked: this.pointerLocked,
      isSoftwareGl: this.isSoftwareGl,
    });
  }

  public dispose(): void {
    this.disposed = true;
    cancelAnimationFrame(this.frameId);
    clearTimeout(this.frameId);

    window.removeEventListener('resize', this.onResize);
    window.removeEventListener('keydown', this.onKeyDown);
    window.removeEventListener('keyup', this.onKeyUp);
    document.removeEventListener('pointerlockchange', this.onPointerLockChange);
    document.removeEventListener('pointerlockerror', this.onPointerLockError);
    window.removeEventListener('mouseup', this.onMouseUp);
    window.removeEventListener('mousemove', this.onMouseMove);

    const canvas = this.renderer.domElement;
    canvas.removeEventListener('mousedown', this.onCanvasMouseDown);
    canvas.removeEventListener('webglcontextlost', this.onContextLost);
    canvas.removeEventListener('webglcontextrestored', this.onContextRestored);

    this.releaseLock();
    this.audio.dispose();
    this.monster.dispose();
    this.mats.dispose();
    this.house.root.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const m = obj as THREE.Mesh;
        m.geometry.dispose();
      }
    });
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
