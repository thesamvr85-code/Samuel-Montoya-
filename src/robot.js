import * as THREE from 'three';

export function createRobot() {
  const g = new THREE.Group();
  const steel = new THREE.MeshLambertMaterial({ color: 0x4F4F4F, flatShading: true });
  const wood = new THREE.MeshLambertMaterial({ color: 0xA0522D, flatShading: true });
  const copper = new THREE.MeshLambertMaterial({ color: 0xB87333, flatShading: true });
  const screen = new THREE.MeshBasicMaterial({ color: 0x00FFFF });
  const box = (w, h, d, mat, x, y, z, parent) => {
    const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
    m.position.set(x, y, z);
    (parent || g).add(m);
    return m;
  };
  const legL = new THREE.Group();
  legL.position.set(-0.15, 0.55, 0);
  box(0.2, 0.55, 0.2, steel, 0, -0.27, 0, legL);
  const legR = new THREE.Group();
  legR.position.set(0.15, 0.55, 0);
  box(0.2, 0.55, 0.2, steel, 0, -0.27, 0, legR);
  box(0.55, 0.6, 0.32, steel, 0, 0.88, 0);
  box(0.34, 0.24, 0.06, screen, 0, 0.92, -0.18);
  box(0.08, 0.4, 0.08, copper, 0.2, 0.9, 0.2);
  box(0.08, 0.4, 0.08, copper, -0.2, 0.9, 0.2);
  const armL = new THREE.Group();
  armL.position.set(-0.38, 1.12, 0);
  box(0.16, 0.55, 0.18, wood, 0, -0.28, 0, armL);
  const armR = new THREE.Group();
  armR.position.set(0.38, 1.12, 0);
  box(0.16, 0.55, 0.18, wood, 0, -0.28, 0, armR);
  box(0.44, 0.36, 0.4, steel, 0, 1.4, 0);
  box(0.32, 0.18, 0.05, screen, 0, 1.42, -0.21);
  box(0.05, 0.18, 0.05, copper, 0.12, 1.66, 0);
  box(0.06, 0.06, 0.06, screen, 0.12, 1.76, 0);
  g.add(legL, legR, armL, armR);
  return { group: g, legL, legR, armL, armR, phase: 0 };
}

export function updateRobot(r, player, dt) {
  r.group.position.set(player.pos.x, player.pos.y, player.pos.z);
  r.group.rotation.y = player.yaw;
  r.group.visible = player.camDist > 1.0;
  const moving = Math.hypot(player.vel.x, player.vel.z) > 0.5;
  if (moving) r.phase += dt * 9;
  let swing = moving ? Math.sin(r.phase) * 0.55 : 0;
  if (player.flying) {
    swing = 0;
    r.legL.rotation.x = 0.35;
    r.legR.rotation.x = 0.35;
    r.armL.rotation.z = 0.5;
    r.armR.rotation.z = -0.5;
    r.armL.rotation.x = 0;
    r.armR.rotation.x = 0;
  } else {
    r.legL.rotation.x = swing;
    r.legR.rotation.x = -swing;
    r.armL.rotation.z = 0;
    r.armR.rotation.z = 0;
    r.armL.rotation.x = -swing * 0.7;
    r.armR.rotation.x = swing * 0.7;
  }
}
