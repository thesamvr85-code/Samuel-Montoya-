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
    this.fuse = -1;
    this.shootTimer = 0;
    if (kind === 'pig' || kind === 'sheep') {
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
    } else if (kind === 'sheep') {
      this.health = 8;
      this.speed = 1.0;
      this.body = makeBoxMesh(0.85, 0.7, 0.6, 0xe8e8e8);
      this.body.position.y = 0.6;
      const head = makeBoxMesh(0.36, 0.36, 0.4, 0x3a3a3a);
      head.position.set(0.58, 0.72, 0);
      this.group.add(this.body);
      this.group.add(head);
      this.radius = 0.42;
      this.height = 1.0;
    } else if (kind === 'creeper') {
      this.health = 16;
      this.speed = 1.4;
      this.body = makeBoxMesh(0.5, 1.1, 0.3, 0x4fae4f);
      this.body.position.y = 1.0;
      const head = makeBoxMesh(0.48, 0.48, 0.48, 0x5cc25c);
      head.position.set(0, 1.75, 0);
      const legs = makeBoxMesh(0.7, 0.45, 0.5, 0x3d8f3d);
      legs.position.y = 0.22;
      this.group.add(this.body);
      this.group.add(head);
      this.group.add(legs);
      this.radius = 0.32;
      this.height = 2;
    } else {
      this.health = 20;
      this.speed = 1.8;
      const isSkeleton = kind === 'skeleton';
      const bodyColor = isSkeleton ? 0xd8d8d8 : 0x3d8f3d;
      const headColor = isSkeleton ? 0xe8e8e8 : 0x4aa04a;
      this.body = makeBoxMesh(0.55, 1.1, 0.3, bodyColor);
      this.body.position.y = 1.05;
      const head = makeBoxMesh(0.45, 0.45, 0.45, headColor);
      head.position.set(0, 1.8, 0);
      const armL = makeBoxMesh(0.16, 0.7, 0.16, bodyColor);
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

  update(dt, world, player, isNight, onAttackPlayer, hooks) {
    if (this.hurtTimer > 0) this.hurtTimer -= dt;
    let tx = 0;
    let tz = 0;
    let moving = false;
    if (this.kind === 'creeper') {
      const dx = player.x - this.group.position.x;
      const dz = player.z - this.group.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist < 2.2 && this.fuse < 0) {
        this.fuse = 1.3;
        if (hooks && hooks.hiss) hooks.hiss();
      }
      if (this.fuse >= 0) {
        this.fuse -= dt;
        const flash = Math.floor(this.fuse * 8) % 2 === 0;
        this.group.traverse(o => {
          if (o.material) o.material.color.setHex(flash ? 0xffffff : 0x4fae4f);
        });
        if (this.fuse <= 0) {
          if (hooks && hooks.explode) hooks.explode(this.group.position.x, this.group.position.y + 1, this.group.position.z, 2.6);
          this.health = 0;
          return;
        }
        return;
      }
      if (dist < 18 && dist > 0.6) {
        tx = dx / dist;
        tz = dz / dist;
        moving = true;
      }
    } else if (this.kind === 'skeleton') {
      const dx = player.x - this.group.position.x;
      const dz = player.z - this.group.position.z;
      const dist = Math.hypot(dx, dz);
      this.shootTimer -= dt;
      if (dist < 14 && this.shootTimer <= 0) {
        this.shootTimer = 2.2;
        if (hooks && hooks.shoot) hooks.shoot(this.group.position.x, this.group.position.y + 1.5, this.group.position.z, player.x, player.y + 1.2, player.z);
      }
      if (dist < 18 && dist > 3) {
        tx = dx / dist;
        tz = dz / dist;
        moving = true;
      }
    } else if (this.kind === 'zombie') {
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
    this.arrows = [];
    this.spawnTimer = 0;
    this.hooks = {};
  }

  spawnInitialPigs() {
    for (let i = 0; i < 3; i++) {
      const x = Math.floor((Math.random() - 0.5) * 24);
      const z = Math.floor((Math.random() - 0.5) * 24);
      const top = this.world.columnTop(x, z);
      if (this.world.get(x, top, z) === 1) {
        this.add(new Mob('pig', x + 0.5, top + 1.1, z + 0.5));
      }
    }
    for (let i = 0; i < 2; i++) {
      const x = Math.floor((Math.random() - 0.5) * 24);
      const z = Math.floor((Math.random() - 0.5) * 24);
      const top = this.world.columnTop(x, z);
      if (this.world.get(x, top, z) === 1) {
        this.add(new Mob('sheep', x + 0.5, top + 1.1, z + 0.5));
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

  shootArrow(x, y, z, tx, ty, tz) {
    const geo = new THREE.BoxGeometry(0.08, 0.08, 0.5);
    const mesh = new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color: 0xc8b896 }));
    const pos = new THREE.Vector3(x, y, z);
    const target = new THREE.Vector3(tx, ty, tz);
    const vel = target.sub(pos).normalize().multiplyScalar(14);
    mesh.position.copy(pos);
    mesh.lookAt(pos.clone().add(vel));
    this.scene.add(mesh);
    this.arrows.push({ mesh, vel, life: 3 });
    if (this.hooks.bow) this.hooks.bow();
  }

  updateArrows(dt, player, onHit) {
    for (const a of [...this.arrows]) {
      a.life -= dt;
      a.vel.y -= 6 * dt;
      a.mesh.position.addScaledVector(a.vel, dt);
      const p = a.mesh.position;
      if (Math.hypot(p.x - player.x, p.y - (player.y + 1), p.z - player.z) < 0.7) {
        onHit(3);
        a.life = 0;
      } else if (this.world.solid(Math.floor(p.x), Math.floor(p.y), Math.floor(p.z))) {
        a.life = 0;
      }
      if (a.life <= 0) {
        this.scene.remove(a.mesh);
        a.mesh.geometry.dispose();
        a.mesh.material.dispose();
        this.arrows.splice(this.arrows.indexOf(a), 1);
      }
    }
  }

  update(dt, player, isNight, onAttackPlayer) {
    this.spawnTimer -= dt;
    if (this.spawnTimer <= 0) {
      this.spawnTimer = 3;
      const count = k => this.list.filter(m => m.kind === k).length;
      if (isNight && count('zombie') < 4) {
        this.trySpawn('zombie', player);
      }
      if (isNight && count('creeper') < 2) {
        this.trySpawn('creeper', player);
      }
      if (isNight && count('skeleton') < 2) {
        this.trySpawn('skeleton', player);
      }
      if (!isNight && (count('pig') + count('sheep')) < 5 && Math.random() < 0.3) {
        const x = Math.floor((Math.random() - 0.5) * 26);
        const z = Math.floor((Math.random() - 0.5) * 26);
        const top = this.world.columnTop(x, z);
        if (this.world.get(x, top, z) === 1) {
          this.add(new Mob(Math.random() < 0.5 ? 'pig' : 'sheep', x + 0.5, top + 1.1, z + 0.5));
        }
      }
    }
    if (!isNight) {
      for (const m of [...this.list]) {
        if ((m.kind === 'zombie' || m.kind === 'skeleton') && Math.random() < dt * 0.25) {
          this.remove(m);
        }
      }
    }
    for (const m of [...this.list]) {
      m.update(dt, this.world, player, isNight, onAttackPlayer, this.hooks);
      if (m.health <= 0) this.remove(m);
    }
    this.updateArrows(dt, player, onAttackPlayer);
  }

  trySpawn(kind, player) {
    const ang = Math.random() * Math.PI * 2;
    const dist = 14 + Math.random() * 8;
    const x = Math.floor(player.x + Math.cos(ang) * dist);
    const z = Math.floor(player.z + Math.sin(ang) * dist);
    const top = this.world.columnTop(x, z);
    if (this.world.solid(x, top, z)) {
      this.add(new Mob(kind, x + 0.5, top + 1.1, z + 0.5));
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
