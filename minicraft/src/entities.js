import * as THREE from 'three';

function makeBoxMesh(w, h, d, color) {
  return new THREE.Mesh(
    new THREE.BoxGeometry(w, h, d),
    new THREE.MeshBasicMaterial({ color })
  );
}

export class Mob {
  constructor(kind, x, y, z) {
    this.kind = kind;
    this.group = new THREE.Group();
    this.vel = new THREE.Vector3();
    this.yaw = Math.random() * Math.PI * 2;
    this.wanderTimer = 0;
    this.hurtTimer = 0;
    this.attackTimer = 0;
    if (kind === 'pig') {
      this.health = 10;
      this.speed = 1.2;
      this.body = makeBoxMesh(0.9, 0.55, 0.55, 0xf0a0a8);
      this.body.position.y = 0.55;
      const head = makeBoxMesh(0.42, 0.42, 0.42, 0xf7b8be);
      head.position.set(0.62, 0.62, 0);
      this.group.add(this.body);
      this.group.add(head);
      this.radius = 0.45;
      this.height = 0.9;
    } else {
      this.health = 20;
      this.speed = 1.8;
      this.body = makeBoxMesh(0.55, 1.1, 0.3, 0x3d8f3d);
      this.body.position.y = 1.05;
      const head = makeBoxMesh(0.45, 0.45, 0.45, 0x4aa04a);
      head.position.set(0, 1.8, 0);
      const armL = makeBoxMesh(0.16, 0.7, 0.16, 0x3d8f3d);
      armL.position.set(-0.36, 1.15, 0.28);
      armL.rotation.x = -1.2;
      const armR = armL.clone();
      armR.position.x = 0.36;
      this.group.add(this.body);
      this.group.add(head);
      this.group.add(armL);
      this.group.add(armR);
      this.radius = 0.32;
      this.height = 2;
    }
    this.group.position.set(x, y, z);
  }

  collides(world, px, py, pz) {
    const r = this.radius;
    for (const dx of [-r, r]) {
      for (const dz of [-r, r]) {
        for (const dy of [0, this.height * 0.5, this.height - 0.05]) {
          if (world.solid(Math.floor(px + dx), Math.floor(py + dy), Math.floor(pz + dz))) return true;
        }
      }
    }
    return false;
  }

  update(dt, world, player, isNight, onAttackPlayer) {
    if (this.hurtTimer > 0) {
      this.hurtTimer -= dt;
      this.group.traverse(o => {
        if (o.material) o.material.color.offsetHSL(0, 0, 0);
      });
    }
    let tx = 0;
    let tz = 0;
    let moving = false;
    if (this.kind === 'zombie') {
      const dx = player.x - this.group.position.x;
      const dz = player.z - this.group.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 18 && dist > 0.6) {
        tx = dx / dist;
        tz = dz / dist;
        moving = true;
      }
      this.attackTimer -= dt;
      if (dist < 1.3 && this.attackTimer <= 0) {
        this.attackTimer = 0.9;
        onAttackPlayer(2);
      }
    } else {
      this.wanderTimer -= dt;
      if (this.wanderTimer <= 0) {
        this.wanderTimer = 2 + Math.random() * 3;
        this.wanderActive = Math.random() > 0.4;
        this.yaw = Math.random() * Math.PI * 2;
      }
      if (this.wanderActive) {
        tx = Math.cos(this.yaw);
        tz = Math.sin(this.yaw);
        moving = true;
      }
    }
    if (moving) {
      const nx = this.group.position.x + tx * this.speed * dt;
      const nz = this.group.position.z + tz * this.speed * dt;
      if (!this.collides(world, nx, this.group.position.y, this.group.position.z)) {
        this.group.position.x = nx;
        this.group.position.z = nz;
      } else if (!this.collides(world, nx, this.group.position.y + 1.05, this.group.position.z) && this.onGround) {
        this.vel.y = 7;
      }
      this.group.rotation.y = Math.atan2(tz, tx) - Math.PI / 2;
    }
    this.vel.y = Math.max(-30, this.vel.y - 30 * dt);
    let ny = this.group.position.y + this.vel.y * dt;
    if (this.collides(world, this.group.position.x, ny, this.group.position.z)) {
      if (this.vel.y < 0) {
        ny = Math.floor(ny) + 1;
        if (this.collides(world, this.group.position.x, ny, this.group.position.z)) ny = this.group.position.y;
      } else {
        ny = this.group.position.y;
      }
      this.vel.y = 0;
      this.onGround = true;
    } else {
      this.onGround = false;
    }
    this.group.position.y = ny;
    if (this.group.position.y < -10) this.health = 0;
  }

  hurt(dmg, world) {
    this.health -= dmg;
    this.hurtTimer = 0.25;
    const away = new THREE.Vector3(
      this.group.position.x,
      this.group.position.y,
      this.group.position.z
    );
    if (this.kind === 'pig') {
      this.wanderActive = true;
      this.wanderTimer = 1.5;
      this.yaw = Math.random() * Math.PI * 2;
    }
    return away;
  }
}

export class Mobs {
  constructor(scene, world) {
    this.scene = scene;
    this.world = world;
    this.list = [];
    this.spawnTimer = 0;
  }

  spawnInitialPigs() {
    for (let i = 0; i < 4; i++) {
      const x = Math.floor((Math.random() - 0.5) * 24);
      const z = Math.floor((Math.random() - 0.5) * 24);
      const top = this.world.columnTop(x, z);
      if (this.world.get(x, top, z) === 1) {
        this.add(new Mob('pig', x + 0.5, top + 1.1, z + 0.5));
      }
    }
  }

  add(mob) {
    this.list.push(mob);
    this.scene.add(mob.group);
  }

  remove(mob) {
    this.scene.remove(mob.group);
    mob.group.traverse(o => {
      if (o.geometry) o.geometry.dispose();
      if (o.material) o.material.dispose();
    });
    const i = this.list.indexOf(mob);
    if (i >= 0) this.list.splice(i, 1);
  }

  update(dt, player, isNight, onAttackPlayer) {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = 3;
      const zombies = this.list.filter(m => m.kind === 'zombie').length;
      const pigs = this.list.filter(m => m.kind === 'pig').length;
      if (isNight && zombies < 5) {
        const ang = Math.random() * Math.PI * 2;
        const dist = 14 + Math.random() * 8;
        const x = Math.floor(player.x + Math.cos(ang) * dist);
        const z = Math.floor(player.z + Math.sin(ang) * dist);
        const top = this.world.columnTop(x, z);
        if (this.world.solid(x, top, z)) {
          this.add(new Mob('zombie', x + 0.5, top + 1.1, z + 0.5));
        }
      }
      if (!isNight && pigs < 4 && Math.random() < 0.3) {
        const x = Math.floor((Math.random() - 0.5) * 26);
        const z = Math.floor((Math.random() - 0.5) * 26);
        const top = this.world.columnTop(x, z);
        if (this.world.get(x, top, z) === 1) {
          this.add(new Mob('pig', x + 0.5, top + 1.1, z + 0.5));
        }
      }
    }
    if (!isNight) {
      for (const m of [...this.list]) {
        if (m.kind === 'zombie' && Math.random() < dt * 0.25) {
          this.remove(m);
        }
      }
    }
    for (const m of [...this.list]) {
      m.update(dt, this.world, player, isNight, onAttackPlayer);
      if (m.health <= 0) this.remove(m);
    }
  }

  raycastMob(origin, dir, maxDist) {
    let best = null;
    let bestT = maxDist;
    for (const m of this.list) {
      const c = new THREE.Vector3(
        m.group.position.x,
        m.group.position.y + m.height * 0.5,
        m.group.position.z
      );
      const oc = c.clone().sub(origin);
      const t = oc.dot(dir);
      if (t < 0 || t > bestT) continue;
      const closest = origin.clone().addScaledVector(dir, t);
      const perp = closest.distanceTo(c);
      if (perp < 0.75) {
        best = m;
        bestT = t;
      }
    }
    return best;
  }
}
