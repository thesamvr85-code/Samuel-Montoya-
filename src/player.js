import * as THREE from 'three';
import { WORLD_HEIGHT, BUILD_MIN, BUILD_MAX } from './world.js';

const WIDTH = 0.6;
const HEIGHT = 1.8;
const EYE = 1.62;
const SPEED = 5.2;
const FLY_SPEED = 9;
const GRAVITY = 24;
const JUMP_V = 8.6;
const CAM_DIST = 4.4;

export class Player {
  constructor(world, camera) {
    this.world = world;
    this.camera = camera;
    this.pos = new THREE.Vector3(50.5, 40, 68.5);
    this.vel = new THREE.Vector3();
    this.yaw = 0;
    this.pitch = -0.12;
    this.onGround = false;
    this.flying = false;
    this.thirdPerson = true;
    this.camDist = CAM_DIST;
    this.move = { x: 0, y: 0 };
    this.wantJump = false;
    this.wantDown = false;
    this.spawn();
  }

  spawn() {
    let y = WORLD_HEIGHT - 1;
    while (y > 0 && !this.world.isSolid(50, y - 1, 68)) y--;
    this.pos.set(50.5, y + 0.2, 68.5);
    this.vel.set(0, 0, 0);
  }

  toggleFly() {
    this.flying = !this.flying;
    if (this.flying) this.vel.y = 0;
    return this.flying;
  }

  collides(px, py, pz) {
    const half = WIDTH / 2;
    const minX = Math.floor(px - half);
    const maxX = Math.floor(px + half);
    const minY = Math.floor(py);
    const maxY = Math.floor(py + HEIGHT);
    const minZ = Math.floor(pz - half);
    const maxZ = Math.floor(pz + half);
    for (let x = minX; x <= maxX; x++) {
      for (let y = minY; y <= maxY; y++) {
        for (let z = minZ; z <= maxZ; z++) {
          if (this.world.isSolid(x, y, z)) return true;
        }
      }
    }
    return false;
  }

  update(dt) {
    const sin = Math.sin(this.yaw);
    const cos = Math.cos(this.yaw);
    let mx = this.move.x;
    let mz = this.move.y;
    const len = Math.hypot(mx, mz);
    if (len > 1) {
      mx /= len;
      mz /= len;
    }
    const speed = this.flying ? FLY_SPEED : SPEED;
    const vx = (-sin * mz + cos * mx) * speed;
    const vz = (-cos * mz - sin * mx) * speed;

    if (this.flying) {
      let vy = 0;
      if (this.wantJump) vy = FLY_SPEED * 0.8;
      if (this.wantDown) vy = -FLY_SPEED * 0.8;
      this.vel.set(vx, vy, vz);
    } else {
      this.vel.x = vx;
      this.vel.z = vz;
      this.vel.y -= GRAVITY * dt;
      if (this.wantJump && this.onGround) {
        this.vel.y = JUMP_V;
        this.onGround = false;
      }
      if (this.vel.y < -40) this.vel.y = -40;
    }

    const step = (axis, amount) => {
      if (amount === 0) return;
      const old = this.pos[axis];
      this.pos[axis] += amount;
      if (this.collides(this.pos.x, this.pos.y, this.pos.z)) {
        this.pos[axis] = old;
        if (axis === 'y') {
          if (amount < 0) this.onGround = true;
          this.vel.y = 0;
        }
      } else if (axis === 'y' && amount < 0) {
        this.onGround = false;
      }
    };

    step('y', this.vel.y * dt);
    step('x', this.vel.x * dt);
    step('z', this.vel.z * dt);

    if (this.pos.y < -20) {
      this.spawn();
      this.vel.set(0, 0, 0);
    }

    const eye = this.eyePosition();
    const dir = this.lookDirection();
    let dist = this.thirdPerson ? CAM_DIST : 0;
    if (dist > 0) {
      const back = dir.clone().negate();
      const hit = this.world.raycast(eye, back, dist + 0.5);
      if (hit) {
        const hc = new THREE.Vector3(hit.x + 0.5, hit.y + 0.5, hit.z + 0.5);
        const d = eye.distanceTo(hc);
        dist = Math.max(0.6, Math.min(dist, d - 0.45));
      }
    }
    this.camDist = dist;
    this.camera.position.copy(eye).addScaledVector(dir, -dist);
    if (dist > 0) this.camera.position.y += 0.4;
    this.camera.rotation.order = 'YXZ';
    this.camera.rotation.y = this.yaw;
    this.camera.rotation.x = this.pitch;
  }

  aimOrigin() {
    return this.thirdPerson ? this.camera.position.clone() : this.eyePosition();
  }

  eyePosition() {
    return new THREE.Vector3(this.pos.x, this.pos.y + EYE, this.pos.z);
  }

  lookDirection() {
    return new THREE.Vector3(
      -Math.sin(this.yaw) * Math.cos(this.pitch),
      Math.sin(this.pitch),
      -Math.cos(this.yaw) * Math.cos(this.pitch)
    ).normalize();
  }

  intersectsBlock(x, y, z) {
    const half = WIDTH / 2;
    return (
      x + 1 > this.pos.x - half && x < this.pos.x + half &&
      y + 1 > this.pos.y && y < this.pos.y + HEIGHT &&
      z + 1 > this.pos.z - half && z < this.pos.z + half
    );
  }

  bounds() {
    return { min: BUILD_MIN, max: BUILD_MAX, top: WORLD_HEIGHT };
  }
}
