import * as THREE from 'three';
import { HorrorAudioEngine } from './audio';
import { DoorController, WaypointNode } from './houseLayout';
import { PlayerStance } from './types';

export type MonsterAIState = 'dormant' | 'patrol' | 'investigate' | 'chase';

const _toPlayer = new THREE.Vector3();
const _stepDir = new THREE.Vector3();
const _rayOrigin = new THREE.Vector3();
const _rayDir = new THREE.Vector3();

export class HorrorMonster {
  public group: THREE.Group;
  public state: MonsterAIState = 'dormant';
  public headWorldTarget = new THREE.Vector3();

  private torsoPivot: THREE.Group;
  private headPivot: THREE.Group;
  private jawPivot: THREE.Group;
  private leftArmPivot: THREE.Group;
  private rightArmPivot: THREE.Group;
  private leftLegPivot: THREE.Group;
  private rightLegPivot: THREE.Group;
  private eyeMat: THREE.MeshBasicMaterial;

  private walkPhase = 0;
  private prevStepSign = 1;
  private currentPath: string[] = [];
  private targetPos = new THREE.Vector3(0, 0, -10.5);
  private investigateTimer = 0;
  private growlCooldown = 0;
  private raycaster = new THREE.Raycaster();
  private disposableGeos: THREE.BufferGeometry[] = [];
  private disposableMats: THREE.Material[] = [];

  constructor(shadowsEnabled: boolean) {
    this.group = new THREE.Group();
    this.group.position.set(0, 0, -10.5);

    const fleshMat = new THREE.MeshStandardMaterial({
      color: 0x1b1817,
      roughness: 0.78,
      metalness: 0.06,
    });
    const paleBoneMat = new THREE.MeshStandardMaterial({
      color: 0x9b9487,
      roughness: 0.48,
      metalness: 0.08,
    });
    const clawMat = new THREE.MeshStandardMaterial({
      color: 0x141010,
      roughness: 0.3,
      metalness: 0.45,
    });
    this.eyeMat = new THREE.MeshBasicMaterial({ color: 0xe62e2e });

    this.disposableMats.push(fleshMat, paleBoneMat, clawMat, this.eyeMat);

    const trackGeo = <T extends THREE.BufferGeometry>(g: T): T => {
      this.disposableGeos.push(g);
      return g;
    };

    // Pelvis / Hips (bottom-center grounded at y=0 via leg length ~1.05m)
    const pelvis = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.42, 0.2, 0.24)),
      fleshMat,
    );
    pelvis.position.y = 1.05;
    this.group.add(pelvis);

    // Legs (articulated thighs + shins)
    const buildLeg = (side: -1 | 1) => {
      const hip = new THREE.Group();
      hip.position.set(side * 0.16, 1.02, 0);
      const thigh = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.07, 0.055, 0.54, 8)),
        fleshMat,
      );
      thigh.position.y = -0.27;
      const shin = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.052, 0.038, 0.54, 8)),
        paleBoneMat,
      );
      shin.position.set(0, -0.76, -0.02);
      shin.rotation.x = 0.08;
      hip.add(thigh, shin);
      this.group.add(hip);
      return hip;
    };
    this.leftLegPivot = buildLeg(-1);
    this.rightLegPivot = buildLeg(1);

    // Torso (hunched forward)
    this.torsoPivot = new THREE.Group();
    this.torsoPivot.position.set(0, 1.12, 0);
    this.torsoPivot.rotation.x = 0.22;
    this.group.add(this.torsoPivot);

    const waist = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.18, 0.14, 0.42, 8)),
      fleshMat,
    );
    waist.position.y = 0.2;
    const chest = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.54, 0.48, 0.28)),
      fleshMat,
    );
    chest.position.y = 0.58;
    this.torsoPivot.add(waist, chest);

    // Exposed Ribcage & Spine Ridges (Horror accent detail)
    for (let r = 0; r < 4; r++) {
      const rib = new THREE.Mesh(
        trackGeo(new THREE.TorusGeometry(0.21, 0.022, 6, 12, Math.PI * 1.15)),
        paleBoneMat,
      );
      rib.position.set(0, 0.45 + r * 0.095, 0.03);
      rib.rotation.x = Math.PI / 2;
      rib.rotation.z = -Math.PI * 0.08;
      this.torsoPivot.add(rib);
    }
    for (let v = 0; v < 5; v++) {
      const vert = new THREE.Mesh(
        trackGeo(new THREE.BoxGeometry(0.06, 0.05, 0.09)),
        paleBoneMat,
      );
      vert.position.set(0, 0.22 + v * 0.13, -0.15);
      this.torsoPivot.add(vert);
    }

    // Crooked Neck & Skull Head
    this.headPivot = new THREE.Group();
    this.headPivot.position.set(0, 0.88, 0.06);
    this.torsoPivot.add(this.headPivot);

    const neck = new THREE.Mesh(
      trackGeo(new THREE.CylinderGeometry(0.065, 0.085, 0.22, 8)),
      fleshMat,
    );
    neck.position.y = 0.08;
    const cranium = new THREE.Mesh(
      trackGeo(new THREE.SphereGeometry(0.175, 12, 10)),
      paleBoneMat,
    );
    cranium.scale.set(0.88, 1.18, 1.05);
    cranium.position.set(0, 0.27, 0.03);

    // Deep dark eye sockets + glowing pinpoint pupils
    [-1, 1].forEach((side) => {
      const socket = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.044, 8, 8)),
        clawMat,
      );
      socket.position.set(side * 0.062, 0.29, 0.16);
      const eye = new THREE.Mesh(
        trackGeo(new THREE.SphereGeometry(0.017, 6, 6)),
        this.eyeMat,
      );
      eye.position.set(side * 0.062, 0.29, 0.195);
      this.headPivot.add(socket, eye);
    });

    // Hinged Jaw
    this.jawPivot = new THREE.Group();
    this.jawPivot.position.set(0, 0.19, 0.04);
    const jaw = new THREE.Mesh(
      trackGeo(new THREE.BoxGeometry(0.17, 0.09, 0.17)),
      paleBoneMat,
    );
    jaw.position.set(0, -0.04, 0.07);
    this.jawPivot.add(jaw);

    this.headPivot.add(neck, cranium, this.jawPivot);

    // Elongated Articulated Clawed Arms
    const buildArm = (side: -1 | 1) => {
      const shoulder = new THREE.Group();
      shoulder.position.set(side * 0.32, 0.76, 0);
      const upper = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.055, 0.042, 0.56, 8)),
        fleshMat,
      );
      upper.position.y = -0.28;
      const forearm = new THREE.Mesh(
        trackGeo(new THREE.CylinderGeometry(0.04, 0.028, 0.62, 8)),
        paleBoneMat,
      );
      forearm.position.set(0, -0.78, 0.14);
      forearm.rotation.x = -0.45;
      shoulder.add(upper, forearm);

      // 3 Long Claws
      for (let c = -1; c <= 1; c++) {
        const claw = new THREE.Mesh(
          trackGeo(new THREE.ConeGeometry(0.012, 0.22, 5)),
          clawMat,
        );
        claw.position.set(c * 0.028, -1.1, 0.31);
        claw.rotation.x = Math.PI * 0.78;
        shoulder.add(claw);
      }

      this.torsoPivot.add(shoulder);
      return shoulder;
    };
    this.leftArmPivot = buildArm(-1);
    this.rightArmPivot = buildArm(1);

    this.group.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        child.castShadow = shadowsEnabled;
        child.receiveShadow = true;
      }
    });
  }

  public reset(pos?: [number, number, number], state: MonsterAIState = 'dormant'): void {
    this.state = state;
    this.group.position.set(pos ? pos[0] : 0, pos ? pos[1] : 0, pos ? pos[2] : -10.5);
    this.currentPath = [];
    this.targetPos.copy(this.group.position);
    this.investigateTimer = 0;
    this.growlCooldown = 1.5;
  }

  private findClosestWaypoint(
    pos: THREE.Vector3,
    waypoints: Map<string, WaypointNode>,
  ): string {
    let bestId = 'north_c';
    let bestDist = Infinity;
    waypoints.forEach((wp, id) => {
      const d = wp.pos.distanceToSquared(pos);
      if (d < bestDist) {
        bestDist = d;
        bestId = id;
      }
    });
    return bestId;
  }

  private bfsPath(
    startId: string,
    goalId: string,
    waypoints: Map<string, WaypointNode>,
  ): string[] {
    if (startId === goalId) return [goalId];
    const queue: string[] = [startId];
    const visited = new Set<string>([startId]);
    const parent = new Map<string, string>();

    while (queue.length > 0) {
      const curr = queue.shift()!;
      const node = waypoints.get(curr);
      if (!node) continue;
      for (const next of node.neighbors) {
        if (visited.has(next)) continue;
        visited.add(next);
        parent.set(next, curr);
        if (next === goalId) {
          const path: string[] = [goalId];
          let step = goalId;
          while (parent.has(step)) {
            const p = parent.get(step)!;
            if (p === startId) break;
            path.unshift(p);
            step = p;
          }
          return path;
        }
        queue.push(next);
      }
    }
    return [goalId];
  }

  private hasLineOfSight(
    playerPos: THREE.Vector3,
    wallObjects: THREE.Object3D[],
  ): boolean {
    _rayOrigin.set(this.group.position.x, 1.55, this.group.position.z);
    _rayDir.set(
      playerPos.x - _rayOrigin.x,
      playerPos.y - 0.1 - _rayOrigin.y,
      playerPos.z - _rayOrigin.z,
    );
    const dist = _rayDir.length();
    if (dist < 0.2) return true;
    _rayDir.divideScalar(dist);

    this.raycaster.set(_rayOrigin, _rayDir);
    this.raycaster.near = 0.1;
    this.raycaster.far = dist - 0.25;
    const hits = this.raycaster.intersectObjects(wallObjects, false);
    return hits.length === 0;
  }

  public update(
    dt: number,
    elapsed: number,
    playerPos: THREE.Vector3,
    playerStance: PlayerStance,
    flashlightOn: boolean,
    keysCollected: number,
    waypoints: Map<string, WaypointNode>,
    wallMeshes: THREE.Object3D[],
    doors: Map<string, DoorController>,
    audio: HorrorAudioEngine,
  ): { distance: number; caught: boolean; dangerLevel: number } {
    const pos = this.group.position;
    _toPlayer.set(playerPos.x - pos.x, 0, playerPos.z - pos.z);
    const distance = _toPlayer.length();

    this.growlCooldown = Math.max(0, this.growlCooldown - dt);

    // Gradual Awakening: stays dormant in North Gallery for first 14s unless player rushes North
    if (this.state === 'dormant') {
      if (elapsed > 14 || playerPos.z < 5.0 || keysCollected > 0) {
        this.state = 'patrol';
        audio.playMonsterGrowl(distance, false);
        this.growlCooldown = 6;
      } else {
        // Subtle idle twitch in distance
        this.headPivot.rotation.z = Math.sin(elapsed * 2.1) * 0.12;
        this.headWorldTarget.set(pos.x, 1.9, pos.z);
        return { distance, caught: false, dangerLevel: 0 };
      }
    }

    // Detection check
    const los = distance < 17 ? this.hasLineOfSight(playerPos, wallMeshes) : false;
    let sightRange = 10.5 + keysCollected * 1.1;
    if (flashlightOn) sightRange += 4.0;
    if (playerStance === 'crouching' && !flashlightOn) sightRange = 5.8;
    if (playerStance === 'sprinting') sightRange += 3.5;

    const hearingRange = playerStance === 'sprinting' ? 10.5 : 3.2;

    if (los && distance <= sightRange) {
      if (this.state !== 'chase') {
        this.state = 'chase';
        if (this.growlCooldown <= 0) {
          audio.playMonsterGrowl(distance, true);
          this.growlCooldown = 4.5;
        }
      }
      this.targetPos.set(playerPos.x, 0, playerPos.z);
      this.currentPath = [];
      this.investigateTimer = 4.5;
    } else if (distance <= hearingRange && playerStance === 'sprinting') {
      if (this.state !== 'chase') {
        this.state = 'investigate';
        this.investigateTimer = 5.0;
        const startWp = this.findClosestWaypoint(pos, waypoints);
        const goalWp = this.findClosestWaypoint(playerPos, waypoints);
        this.currentPath = this.bfsPath(startWp, goalWp, waypoints);
      }
    } else if (this.state === 'chase') {
      // Lost sight during chase -> switch to investigate last seen spot
      this.state = 'investigate';
      const startWp = this.findClosestWaypoint(pos, waypoints);
      const goalWp = this.findClosestWaypoint(this.targetPos, waypoints);
      this.currentPath = this.bfsPath(startWp, goalWp, waypoints);
      this.investigateTimer = 5.0;
    }

    // Movement target selection
    if (this.state === 'patrol') {
      if (this.currentPath.length === 0) {
        const startWp = this.findClosestWaypoint(pos, waypoints);
        const allIds = Array.from(waypoints.keys());
        // Bias patrol slightly toward player's half of the house as keys are collected
        const pick = allIds[Math.floor(Math.random() * allIds.length)];
        this.currentPath = this.bfsPath(startWp, pick, waypoints);
      }
      if (this.growlCooldown <= 0 && distance < 15) {
        audio.playMonsterGrowl(distance, false);
        this.growlCooldown = 7 + Math.random() * 5;
      }
    } else if (this.state === 'investigate') {
      this.investigateTimer -= dt;
      if (this.investigateTimer <= 0) {
        this.state = 'patrol';
        this.currentPath = [];
      }
    }

    // Follow waypoint path if not directly chasing with LOS
    let moveTarget = this.targetPos;
    if (this.state !== 'chase' && this.currentPath.length > 0) {
      const wp = waypoints.get(this.currentPath[0]);
      if (wp) {
        moveTarget = wp.pos;
        if (pos.distanceTo(wp.pos) < 0.65) {
          this.currentPath.shift();
        }
      }
    }

    // Push open any closed interior door near monster so it can traverse rooms
    doors.forEach((door) => {
      if (!door.isOpen) {
        const doorCenterX = (door.collider.minX + door.collider.maxX) / 2;
        const doorCenterZ = (door.collider.minZ + door.collider.maxZ) / 2;
        const dDist = Math.hypot(doorCenterX - pos.x, doorCenterZ - pos.z);
        if (dDist < 1.35) {
          door.isOpen = true;
          door.targetAngle = door.openAngle;
          door.collider.enabled = false;
          audio.playDoorCreak();
        }
      }
    });

    // Move monster smoothly toward moveTarget
    const speed =
      this.state === 'chase'
        ? 3.45 + keysCollected * 0.25
        : this.state === 'investigate'
          ? 2.45 + keysCollected * 0.15
          : 1.85 + keysCollected * 0.12;

    _stepDir.set(moveTarget.x - pos.x, 0, moveTarget.z - pos.z);
    const stepLen = _stepDir.length();
    if (stepLen > 0.08) {
      _stepDir.divideScalar(stepLen);
      pos.x += _stepDir.x * speed * dt;
      pos.z += _stepDir.z * speed * dt;

      // Smoothly rotate monster to face movement direction
      const targetYaw = Math.atan2(_stepDir.x, _stepDir.z);
      let diff = targetYaw - this.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      this.group.rotation.y += diff * Math.min(1, dt * 8);
    }

    // Procedural Articulated Animation (Shambling / Lunging)
    const animSpeed = this.state === 'chase' ? 9.5 : 5.4;
    this.walkPhase += dt * animSpeed;
    const s = Math.sin(this.walkPhase);
    const c = Math.cos(this.walkPhase);

    if (Math.sign(c) !== this.prevStepSign && Math.abs(c) > 0.2) {
      this.prevStepSign = Math.sign(c);
      audio.playMonsterStep(distance);
    }

    this.leftLegPivot.rotation.x = s * 0.52;
    this.rightLegPivot.rotation.x = -s * 0.52;

    if (this.state === 'chase') {
      // Reaching claws + open screaming jaw + erratic head twitch
      this.leftArmPivot.rotation.x = -1.35 + s * 0.25;
      this.rightArmPivot.rotation.x = -1.35 - s * 0.25;
      this.jawPivot.rotation.x = 0.42 + Math.abs(s) * 0.18;
      this.headPivot.rotation.z = Math.sin(elapsed * 16) * 0.18;
      this.torsoPivot.rotation.x = 0.34;
      this.eyeMat.color.setHex(0xff1e1e);
    } else {
      this.leftArmPivot.rotation.x = -0.35 - s * 0.35;
      this.rightArmPivot.rotation.x = -0.35 + s * 0.35;
      this.jawPivot.rotation.x = 0.1;
      this.headPivot.rotation.z = Math.sin(elapsed * 2.5) * 0.14;
      this.torsoPivot.rotation.x = 0.22;
      this.eyeMat.color.setHex(0xc93a2a);
    }

    this.headWorldTarget.set(pos.x, 1.98, pos.z);

    // Danger level 0..1 for heartbeat & red vignette
    let dangerLevel = 0;
    if (this.state === 'chase') {
      dangerLevel = THREE.MathUtils.clamp(1 - distance / 14, 0.35, 1);
    } else if (distance < 10) {
      dangerLevel = THREE.MathUtils.clamp(1 - distance / 10, 0, 0.65);
    }

    const caught = distance < 1.15 && los;
    return { distance, caught, dangerLevel };
  }

  public dispose(): void {
    this.disposableGeos.forEach((g) => g.dispose());
    this.disposableMats.forEach((m) => m.dispose());
  }
}
